/**
 * Alimentation du compte FedaPay « Marketplace » par l'opérateur (bouton de l'administration) : règles pures,
 * sans accès à la base ni au réseau, pour pouvoir les tester seules.
 */

/** Type d'entité placé dans les métadonnées de la transaction FedaPay : distingue une alimentation d'un paiement de course. */
export const TOPUP_ENTITY_TYPE = "marketplace_topup";

export const MIN_TOPUP_FCFA = 500;
export const MAX_TOPUP_FCFA = 5_000_000;

/**
 *  - reserve  : fonds destinés à couvrir les achats payés avec le solde 10défis (alimente aussi la réserve TogoMarket) ;
 *  - treasury : trésorerie générale chez FedaPay (retraits des livreurs, vendeurs et acheteurs).
 */
export type TopupTarget = "reserve" | "treasury";

export function isTopupTarget(value: unknown): value is TopupTarget {
  return value === "reserve" || value === "treasury";
}

export type TopupInput = { amountFcfa: number; target: TopupTarget };

export function parseTopupInput(body: unknown): { ok: true; value: TopupInput } | { ok: false; error: string } {
  if (typeof body !== "object" || body === null || Array.isArray(body)) return { ok: false, error: "Requête invalide." };
  const { amountFcfa, target } = body as Record<string, unknown>;
  if (typeof amountFcfa !== "number" || !Number.isInteger(amountFcfa)) {
    return { ok: false, error: "Montant invalide : saisissez un nombre entier de FCFA." };
  }
  if (amountFcfa < MIN_TOPUP_FCFA || amountFcfa > MAX_TOPUP_FCFA) {
    return { ok: false, error: `Le montant doit être compris entre ${MIN_TOPUP_FCFA} et ${MAX_TOPUP_FCFA} FCFA.` };
  }
  if (!isTopupTarget(target)) return { ok: false, error: "Choisissez la destination : réserve du jeu ou trésorerie FedaPay." };
  return { ok: true, value: { amountFcfa, target } };
}

/** Référence comptable d'une alimentation de trésorerie : unique par transaction FedaPay (jamais enregistrée deux fois). */
export function treasuryJournalReference(transactionId: string): string {
  return `MARKETPLACE_TOPUP_${transactionId}`;
}

/** Destination d'une alimentation retrouvée dans le grand livre, d'après la référence de son journal. */
export function targetFromJournalReference(reference: string): { target: TopupTarget; transactionId: string } | null {
  if (reference.startsWith("MARKETPLACE_TOPUP_")) return { target: "treasury", transactionId: reference.slice("MARKETPLACE_TOPUP_".length) };
  if (reference.startsWith("GAME_RESERVE_TOPUP_")) return { target: "reserve", transactionId: reference.slice("GAME_RESERVE_TOPUP_".length) };
  return null;
}

/* ───────────────────────── Retrait de l'opérateur (trésorerie FedaPay -> son Mobile Money) ───────────────────────── */

export const MIN_WITHDRAW_FCFA = 500;
export const MAX_WITHDRAW_FCFA = 500_000;

/** Préfixe de la référence marchand d'un retrait de l'opérateur : le distingue des retraits des utilisateurs (TM-WD-). */
export const ADMIN_WITHDRAW_REFERENCE_PREFIX = "TM-ADMIN-WD-";

/** Référence comptable d'un retrait de l'opérateur : unique par virement FedaPay (jamais enregistrée deux fois). */
export function adminPayoutJournalReference(payoutId: string): string {
  return `ADMIN_PAYOUT_${payoutId}`;
}

/** Numéro togolais saisi (8 chiffres, +228…, 00228…) -> « 228XXXXXXXX », ou null s'il est invalide. */
export function normalizeTogoPhone(raw: string): string | null {
  let digits = raw.replace(/\D/g, "");
  if (digits.startsWith("00228")) digits = digits.slice(2);
  if (digits.length === 8) digits = `228${digits}`;
  return /^228\d{8}$/.test(digits) ? digits : null;
}

export type WithdrawInput = { amountFcfa: number; phoneDigits: string };

export function parseWithdrawInput(body: unknown): { ok: true; value: WithdrawInput } | { ok: false; error: string } {
  if (typeof body !== "object" || body === null || Array.isArray(body)) return { ok: false, error: "Requête invalide." };
  const { amountFcfa, phone } = body as Record<string, unknown>;
  if (typeof amountFcfa !== "number" || !Number.isInteger(amountFcfa)) {
    return { ok: false, error: "Montant invalide : saisissez un nombre entier de FCFA." };
  }
  if (amountFcfa < MIN_WITHDRAW_FCFA || amountFcfa > MAX_WITHDRAW_FCFA) {
    return { ok: false, error: `Le montant doit être compris entre ${MIN_WITHDRAW_FCFA} et ${MAX_WITHDRAW_FCFA} FCFA.` };
  }
  const phoneDigits = typeof phone === "string" ? normalizeTogoPhone(phone) : null;
  if (!phoneDigits) return { ok: false, error: "Numéro invalide : saisissez un numéro Mobile Money togolais (8 chiffres)." };
  return { ok: true, value: { amountFcfa, phoneDigits } };
}
