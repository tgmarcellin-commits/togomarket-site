import { randomBytes } from "node:crypto";
import { sql } from "drizzle-orm";
import { db, virtualWalletsTable } from "@workspace/db";
import { getTrialBalance, postBalancedJournalEntry, STANDARD_ACCOUNTS } from "./accounting-ledger";
import {
  createPayout,
  fetchBalances,
  FedapayPayoutError,
  payoutFeeFcfa,
  payoutModeFor,
  retrievePayout,
  startPayout,
  type FedapayBalance,
  type PayoutRecord,
} from "./fedapay-payouts";
import { logger } from "./logger";
import { adminPayoutJournalReference, ADMIN_WITHDRAW_REFERENCE_PREFIX } from "./marketplace-topup-core";

/**
 * Retrait de l'opérateur : virement FedaPay (payout) de la trésorerie Marketplace vers SON numéro Mobile Money.
 * Les frais FedaPay s'ajoutent au montant versé (ils sont prélevés sur le solde FedaPay, comme pour les retraits des
 * utilisateurs). L'écriture comptable (débit « Apports de l'opérateur » / crédit « FedaPay », montant + frais) n'est
 * passée QUE lorsque FedaPay confirme l'envoi (« sent »), au moment de la réponse ou par le webhook payout.sent.
 */

export class AdminWithdrawError extends Error {
  constructor(message: string, readonly http: number) {
    super(message);
    this.name = "AdminWithdrawError";
  }
}

export type AdminWithdrawResult = {
  status: "sent" | "processing";
  payoutId: string;
  reference: string;
  amountFcfa: number;
  feeFcfa: number;
};

const POLL_ATTEMPTS = 7;
const POLL_DELAY_MS = 2_000;
let inFlight = false; // empêche deux retraits simultanés (double clic, deux onglets) sur ce serveur

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/* ───────────────────────── Garde-fou : ne retirer que l'argent qui vous appartient ───────────────────────── */

export type Withdrawable = {
  fedapayTotalFcfa: number;
  /** Argent dû aux autres : séquestre acheteurs, soldes acheteurs, vendeurs et livreurs à payer, virements en cours. */
  owedFcfa: number;
  /** Solde FedaPay - dû aux autres (jamais négatif). La réserve du jeu, alimentée par l'opérateur, reste retirable. */
  availableFcfa: number;
};

const OWED_ACCOUNT_CODES: string[] = [
  STANDARD_ACCOUNTS.BUYER_ESCROW.code,
  STANDARD_ACCOUNTS.BUYER_WALLET_AVAILABLE.code,
  STANDARD_ACCOUNTS.SELLER_PAYABLE.code,
  STANDARD_ACCOUNTS.DRIVER_PAYABLE.code,
  STANDARD_ACCOUNTS.PENDING_PAYOUT.code,
];

const OWED_CACHE_MS = 30_000;
let owedCache: { at: number; owed: number } | null = null;

/**
 * Argent dû aux autres, calculé de deux façons indépendantes ; on retient la PLUS ÉLEVÉE pour ne jamais sous-estimer :
 *   1. grand livre : comptes de passif (séquestre, soldes acheteurs, vendeurs, livreurs, virements en cours), chacun plafonné à 0 minimum ;
 *   2. portefeuilles : disponible + séquestre + virements en cours de tous les portefeuilles.
 * Mis en cache 30 s pour l'affichage (la carte se rafraîchit seule) ; le contrôle d'un retrait recalcule toujours (fresh).
 */
async function loadOwed(fresh: boolean): Promise<{ owed: number }> {
  if (!fresh && owedCache && Date.now() - owedCache.at < OWED_CACHE_MS) return owedCache;

  const trial = await getTrialBalance();
  const ledgerOwed = trial.accounts
    .filter((account) => OWED_ACCOUNT_CODES.includes(account.code))
    .reduce((sum, account) => sum + Math.max(0, Number(account.netBalance) || 0), 0);

  const [wallets] = await db
    .select({
      balance: sql<number>`coalesce(sum(${virtualWalletsTable.balance}), 0)`,
      locked: sql<number>`coalesce(sum(${virtualWalletsTable.lockedBalance}), 0)`,
      pending: sql<number>`coalesce(sum(${virtualWalletsTable.pendingPayoutBalance}), 0)`,
    })
    .from(virtualWalletsTable);
  const walletsOwed = Number(wallets?.balance ?? 0) + Number(wallets?.locked ?? 0) + Number(wallets?.pending ?? 0);

  owedCache = { at: Date.now(), owed: Math.round(Math.max(ledgerOwed, walletsOwed)) };
  return owedCache;
}

/** Montant que l'opérateur peut retirer : solde FedaPay (tous opérateurs) - argent dû aux vendeurs, livreurs et acheteurs. */
export async function computeWithdrawable(balances: FedapayBalance[], options: { fresh?: boolean } = {}): Promise<Withdrawable> {
  const { owed } = await loadOwed(options.fresh === true);
  const fedapayTotalFcfa = balances.reduce((sum, balance) => sum + balance.amount, 0);
  return { fedapayTotalFcfa, owedFcfa: owed, availableFcfa: Math.max(0, fedapayTotalFcfa - owed) };
}

/** Inscrit le retrait au grand livre s'il est confirmé « sent ». Idempotent : une seule écriture par virement. */
export async function recordAdminPayoutIfSent(record: PayoutRecord): Promise<boolean> {
  if (record.status !== "sent" || record.amount <= 0) return false;
  const fee = payoutFeeFcfa(record.amount);
  const total = record.amount + fee;
  await db.transaction((tx) =>
    postBalancedJournalEntry({
      journalReference: adminPayoutJournalReference(record.id),
      legs: [{
        debitAccountCode: STANDARD_ACCOUNTS.OPERATOR_CONTRIBUTIONS.code,
        creditAccountCode: STANDARD_ACCOUNTS.FEDAPAY_CLEARING.code,
        amount: total,
        description: `Retrait de l'opérateur vers Mobile Money (virement ${record.id} : ${record.amount} FCFA + frais estimés ${fee} FCFA)`,
        metadata: { payoutId: record.id, reference: record.merchantReference, netAmount: record.amount, estimatedFee: fee },
      }],
      metadata: { source: "admin_fedapay_withdraw" },
    }, tx));
  return true;
}

function describeFailure(err: FedapayPayoutError, reference: string): AdminWithdrawError {
  switch (err.kind) {
    case "forbidden":
      return new AdminWithdrawError(
        `FedaPay refuse les virements par API pour ce compte (${err.status ?? "401/403"}). Vérifiez l'activation des payouts et les adresses IP autorisées chez FedaPay. Aucun argent n'a été envoyé.`,
        502,
      );
    case "rejected":
      return new AdminWithdrawError(`FedaPay a refusé le retrait : ${err.detail ? err.detail.slice(0, 160) : err.message}`, 422);
    default:
      return new AdminWithdrawError(
        `Réponse de FedaPay incertaine (${err.message}). Le virement a peut-être été créé : vérifiez dans le tableau de bord FedaPay (référence ${reference}) AVANT de réessayer.`,
        502,
      );
  }
}

export async function withdrawToOperator(params: {
  amountFcfa: number;
  phoneDigits: string;
  adminUsername: string;
}): Promise<AdminWithdrawResult> {
  if (inFlight) throw new AdminWithdrawError("Un retrait est déjà en cours : patientez quelques secondes.", 409);
  inFlight = true;
  const reference = `${ADMIN_WITHDRAW_REFERENCE_PREFIX}${Date.now()}-${randomBytes(3).toString("hex")}`;
  try {
    const feeFcfa = payoutFeeFcfa(params.amountFcfa);

    let mode: string;
    try {
      mode = payoutModeFor(params.phoneDigits);
    } catch (err) {
      throw new AdminWithdrawError(err instanceof Error ? err.message : "Numéro non pris en charge.", 422);
    }

    // Garde-fou : on ne retire que l'argent qui vous appartient (solde FedaPay - dû aux vendeurs, livreurs et acheteurs)
    let balances: FedapayBalance[];
    let withdrawable: Withdrawable;
    try {
      balances = await fetchBalances();
      withdrawable = await computeWithdrawable(balances, { fresh: true });
    } catch (err) {
      if (err instanceof FedapayPayoutError && err.kind === "forbidden") throw describeFailure(err, reference);
      logger.warn({ err }, "Retrait de l'opérateur : montant retirable impossible à calculer");
      throw new AdminWithdrawError(
        "Impossible de vérifier le montant retirable (soldes FedaPay ou comptabilité illisibles) : retrait bloqué par sécurité. Aucun argent n'a été envoyé.",
        503,
      );
    }
    const totalNeeded = params.amountFcfa + feeFcfa;
    if (totalNeeded > withdrawable.availableFcfa) {
      throw new AdminWithdrawError(
        `Retrait refusé : ${totalNeeded} FCFA nécessaires (montant + frais), mais seulement ${withdrawable.availableFcfa} FCFA vous appartiennent ` +
        `(solde FedaPay ${withdrawable.fedapayTotalFcfa} − dû aux vendeurs, livreurs et acheteurs ${withdrawable.owedFcfa}).`,
        422,
      );
    }
    const modeBalance = balances.find((item) => item.mode === mode);
    if (modeBalance && modeBalance.amount < totalNeeded) {
      throw new AdminWithdrawError(
        `Solde insuffisant chez FedaPay pour ${mode} : ${modeBalance.amount} FCFA disponibles, ${totalNeeded} FCFA nécessaires (montant + frais).`,
        422,
      );
    }

    let payout: PayoutRecord;
    try {
      payout = await createPayout({
        amount: params.amountFcfa,
        phoneDigits: params.phoneDigits,
        reference,
        description: "Retrait opérateur TogoMarket",
        firstName: "TogoMarket",
        lastName: "Administration",
        metadata: { source: "admin_fedapay_withdraw", admin: params.adminUsername },
      });
      await startPayout(payout.id);
    } catch (err) {
      if (err instanceof FedapayPayoutError) throw describeFailure(err, reference);
      throw err;
    }

    logger.info(
      { payoutId: payout.id, reference, amountFcfa: params.amountFcfa, phoneEnd: params.phoneDigits.slice(-3), admin: params.adminUsername },
      "Retrait de l'opérateur : virement FedaPay envoyé",
    );

    for (let attempt = 0; attempt < POLL_ATTEMPTS; attempt++) {
      await sleep(POLL_DELAY_MS);
      try {
        payout = await retrievePayout(payout.id);
      } catch {
        break; // le webhook payout.sent prendra le relais
      }
      if (payout.status === "sent" || payout.status === "failed") break;
    }

    if (payout.status === "failed") {
      throw new AdminWithdrawError("FedaPay a signalé l'échec du virement : aucun argent n'a été retiré de votre solde.", 422);
    }
    if (payout.status === "sent") {
      await recordAdminPayoutIfSent(payout);
      return { status: "sent", payoutId: payout.id, reference, amountFcfa: params.amountFcfa, feeFcfa };
    }
    return { status: "processing", payoutId: payout.id, reference, amountFcfa: params.amountFcfa, feeFcfa };
  } finally {
    inFlight = false;
  }
}
