import { Router, type IRouter } from "express";
import { and, asc, eq, inArray, like, lt, or } from "drizzle-orm";
import { db, deliveryWithdrawalTicketsTable, deliveryAuditLogsTable } from "@workspace/db";
import { verifyAdminCode } from "../lib/admin-auth";
import { payoutNetAmount } from "../lib/fedapay-payouts";
import { applyPayoutResult, getFedapayWithdrawalCapacity, MANUAL_HOLD_PREFIX } from "../lib/wallet-payouts";

/**
 * Retraits bloqués depuis plus de 2 jours, à payer à la main quand FedaPay est injoignable.
 *   hold     : réserve le retrait AVANT l'envoi d'argent (le rapprochement automatique ne le touche plus)
 *   release  : rien n'a été envoyé, le retrait reprend son traitement automatique
 *   validate : l'argent a été envoyé à la main, le retrait est clos définitivement
 */
const router: IRouter = Router();
const T = deliveryWithdrawalTicketsTable;
const TWO_DAYS = 2 * 24 * 60 * 60 * 1000;

async function superAdminName(password: unknown): Promise<string | null> {
  const admin = await verifyAdminCode(String(password ?? ""));
  return admin?.role === "superadmin" ? admin.username : null;
}

router.post("/admin/blocked-payouts/list", async (req, res): Promise<void> => {
  if (!await superAdminName(req.body?.password)) {
    res.status(403).json({ error: "Forbidden" });
    return;
  }
  try {
    const capacity = await getFedapayWithdrawalCapacity(true);
    const rows = await db
      .select()
      .from(T)
      .where(and(
        inArray(T.status, ["withdrawal_reserved", "withdrawal_review_required"]),
        or(lt(T.createdAt, new Date(Date.now() - TWO_DAYS)), like(T.reviewReason, `${MANUAL_HOLD_PREFIX}%`)),
      ))
      .orderBy(asc(T.createdAt))
      .limit(100);
    res.json({
      fedapayReachable: capacity.reachable,
      items: rows.map((t) => ({
        id: t.id,
        ownerType: t.ownerType,
        ownerId: t.ownerId,
        phone: t.phoneNumber,
        amount: Number(t.amount),
        toSend: payoutNetAmount(Number(t.amount)),
        createdAt: t.createdAt.toISOString(),
        held: Boolean(t.reviewReason?.startsWith(MANUAL_HOLD_PREFIX)),
      })),
    });
  } catch (err) {
    req.log.error({ err }, "Failed to list blocked payouts");
    res.status(500).json({ error: "Erreur interne" });
  }
});

router.post("/admin/blocked-payouts/:action", async (req, res): Promise<void> => {
  const admin = await superAdminName(req.body?.password);
  if (!admin) {
    res.status(403).json({ error: "Forbidden" });
    return;
  }
  const action = req.params.action;
  const ticketId = Number(req.body?.ticketId);
  if (!["hold", "release", "validate"].includes(action) || !Number.isInteger(ticketId) || ticketId <= 0) {
    res.status(400).json({ error: "Demande invalide" });
    return;
  }
  try {
    const [ticket] = await db.select().from(T).where(eq(T.id, ticketId)).limit(1);
    if (!ticket || !["withdrawal_reserved", "withdrawal_review_required"].includes(ticket.status)) {
      res.status(409).json({ error: "Ce retrait est déjà réglé ou annulé : n'envoyez rien." });
      return;
    }
    const held = Boolean(ticket.reviewReason?.startsWith(MANUAL_HOLD_PREFIX));
    // Changement atomique : refusé si le ticket a bougé entre-temps
    const unchanged = and(eq(T.id, ticketId), eq(T.status, ticket.status));

    if (action === "hold") {
      if (!held) {
        if (ticket.createdAt.getTime() > Date.now() - TWO_DAYS) {
          res.status(409).json({ error: "Ce retrait a moins de 2 jours." });
          return;
        }
        if ((await getFedapayWithdrawalCapacity(true)).reachable) {
          res.status(409).json({ error: "FedaPay répond de nouveau : laissez le traitement automatique agir." });
          return;
        }
        const [claimed] = await db
          .update(T)
          .set({
            status: "withdrawal_review_required",
            reviewReason: `${MANUAL_HOLD_PREFIX}|${ticket.status}|${ticket.reviewReason ?? ""}`,
            updatedAt: new Date(),
          })
          .where(unchanged)
          .returning({ id: T.id });
        if (!claimed) {
          res.status(409).json({ error: "Ce retrait vient de changer : actualisez la liste." });
          return;
        }
      }
    } else if (!held) {
      res.status(409).json({ error: "Ouvrez d'abord les détails de ce retrait." });
      return;
    } else if (action === "release") {
      const [, previous, ...reason] = (ticket.reviewReason ?? "").split("|");
      await db
        .update(T)
        .set({
          status: previous === "withdrawal_reserved" ? "withdrawal_reserved" : "withdrawal_review_required",
          reviewReason: reason.join("|") || null,
          updatedAt: new Date(),
        })
        .where(unchanged);
    } else {
      const reference = String(req.body?.reference ?? "").trim().slice(0, 80);
      const result = await applyPayoutResult({ ticketId, outcome: "sent", manual: { admin, reference } });
      if (result !== "applied") {
        res.status(409).json({ error: "Ce retrait était déjà réglé. Vérifiez qu'il n'a pas été payé deux fois." });
        return;
      }
    }
    await db.insert(deliveryAuditLogsTable).values({
      actorType: "superadmin",
      actorId: admin,
      action: `withdrawal_manual_${action}`,
      metadata: { ticketId, amount: ticket.amount },
    });
    res.json({ success: true });
  } catch (err) {
    req.log.error({ err, ticketId, action }, "Manual payout action failed");
    res.status(500).json({ error: "Erreur interne" });
  }
});

export default router;
