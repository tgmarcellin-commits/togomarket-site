import { Router, type IRouter } from "express";
import { and, asc, desc, eq, gte, inArray, sql } from "drizzle-orm";
import { db, vendorsTable, listingsTable, publishCodesTable, deliveryAuditLogsTable } from "@workspace/db";
import { isSuperAdmin } from "../lib/admin-auth";
import { ensureAppliedTable } from "../lib/fedapay-applied";
import { ensureVipTable, vipVendorsTable } from "../lib/vip-vendors";

const router: IRouter = Router();
const DAY = 24 * 60 * 60 * 1000;

// POST /api/admin/boutiques/list — numéros des boutiques pour le menu déroulant
router.post("/admin/boutiques/list", async (req, res): Promise<void> => {
  if (!await isSuperAdmin(String(req.body?.password ?? ""))) {
    res.status(403).json({ error: "Forbidden" });
    return;
  }
  try {
    const rows = await db
      .select({ id: vendorsTable.id, firstName: vendorsTable.firstName, lastName: vendorsTable.lastName, shopName: vendorsTable.shopName })
      .from(vendorsTable)
      .orderBy(asc(vendorsTable.id));
    res.json(rows);
  } catch (err) {
    req.log.error({ err }, "Failed to list shops");
    res.status(500).json({ error: "Erreur interne" });
  }
});

// POST /api/admin/boutiques/details — fiche d'une boutique + abonnements des 12 derniers mois
router.post("/admin/boutiques/details", async (req, res): Promise<void> => {
  if (!await isSuperAdmin(String(req.body?.password ?? ""))) {
    res.status(403).json({ error: "Forbidden" });
    return;
  }
  const vendorId = Number(req.body?.vendorId);
  if (!Number.isInteger(vendorId) || vendorId <= 0) {
    res.status(400).json({ error: "Numéro de boutique invalide" });
    return;
  }
  try {
    const [v] = await db.select().from(vendorsTable).where(eq(vendorsTable.id, vendorId)).limit(1);
    if (!v) {
      res.status(404).json({ error: "Boutique introuvable" });
      return;
    }
    const since = new Date();
    since.setFullYear(since.getFullYear() - 1);

    const [counts] = await db
      .select({
        total: sql<number>`cast(count(*) as int)`,
        approved: sql<number>`cast(count(*) filter (where ${listingsTable.approved}) as int)`,
      })
      .from(listingsTable)
      .where(eq(listingsTable.phone, v.phone));

    type Sub = { type: string; start: string; end: string | null };
    const subs: Sub[] = [];
    const add = (type: string, start: Date, end: Date | null) =>
      subs.push({ type, start: start.toISOString(), end: end?.toISOString() ?? null });

    // Essai gratuit accordé à l'inscription
    if (v.createdAt >= since) add("Essai gratuit (inscription)", v.createdAt, new Date(v.createdAt.getTime() + 30 * DAY));

    // Paiements FedaPay (+30 jours chacun)
    await ensureAppliedTable();
    const paid = await db.execute(sql`
      select applied_at from fedapay_applied_transactions
      where entity_type = 'vendor' and entity_id = ${vendorId} and applied_at >= ${since.toISOString()}`);
    for (const row of paid.rows as Array<{ applied_at: string | Date }>) {
      add("Paiement FedaPay (+30 jours)", new Date(row.applied_at), null);
    }

    // Activations et codes générés par l'administration
    const codes = await db
      .select()
      .from(publishCodesTable)
      .where(and(eq(publishCodesTable.vendorId, vendorId), gte(publishCodesTable.startDate, since)))
      .orderBy(desc(publishCodesTable.startDate));
    for (const c of codes) add("Activation / code admin", c.startDate, c.endDate);

    // Validations manuelles et jours offerts (journalisés à partir de cette mise à jour)
    const logs = await db
      .select()
      .from(deliveryAuditLogsTable)
      .where(and(
        inArray(deliveryAuditLogsTable.action, ["vendor_subscription_admin", "vendor_subscription_gift"]),
        gte(deliveryAuditLogsTable.createdAt, since),
      ));
    for (const log of logs) {
      const meta = (log.metadata ?? {}) as { vendorId?: number; vendorIds?: number[]; days?: number };
      if (meta.vendorId !== vendorId && !meta.vendorIds?.includes(vendorId)) continue;
      add(log.action === "vendor_subscription_gift" ? `Jours offerts (+${meta.days})` : "Validation manuelle admin (30 jours)", log.createdAt, null);
    }

    await ensureVipTable();
    const [vip] = await db.select().from(vipVendorsTable).where(eq(vipVendorsTable.vendorId, vendorId)).limit(1);
    if (vip) add(vip.vipUntil ? "Statut VIP" : "Statut VIP illimité", vip.createdAt, vip.vipUntil);

    subs.sort((a, b) => b.start.localeCompare(a.start));
    res.json({
      id: v.id,
      firstName: v.firstName,
      lastName: v.lastName,
      shopName: v.shopName,
      phone: v.phone,
      createdAt: v.createdAt.toISOString(),
      expiryDate: v.expiryDate?.toISOString() ?? null,
      listings: counts,
      subscriptions: subs,
    });
  } catch (err) {
    req.log.error({ err, vendorId }, "Failed to load shop details");
    res.status(500).json({ error: "Erreur interne" });
  }
});

export default router;
