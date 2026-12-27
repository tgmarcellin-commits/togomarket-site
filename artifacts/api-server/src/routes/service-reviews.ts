import { Router, type IRouter } from "express";
import { desc, eq, sql } from "drizzle-orm";
import { pgTable, serial, integer, text, timestamp } from "drizzle-orm/pg-core";
import { randomBytes } from "node:crypto";
import { db, servicesTable } from "@workspace/db";
import { normalizePhone } from "../lib/phone";
import { isSuperAdmin } from "../lib/admin-auth";

/**
 * Notes et commentaires des livreurs (annonces de services de type « seeker »).
 * La table est créée automatiquement : aucune migration manuelle.
 */
const T = pgTable("service_reviews", {
  id: serial("id").primaryKey(),
  serviceId: integer("service_id").notNull(),
  buyerName: text("buyer_name").notNull(),
  buyerPhone: text("buyer_phone").notNull(),
  rating: integer("rating").notNull(),
  comment: text("comment").notNull().default(""),
  editToken: text("edit_token").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

let ready: Promise<void> | null = null;
function ensureTable(): Promise<void> {
  ready ??= db
    .execute(sql`
      create table if not exists service_reviews (
        id serial primary key,
        service_id integer not null references services(id) on delete cascade,
        buyer_name text not null,
        buyer_phone text not null,
        rating integer not null check (rating between 1 and 5),
        comment text not null default '',
        edit_token text not null,
        created_at timestamptz not null default now()
      )`)
    .then(() => undefined)
    .catch((err) => {
      ready = null;
      throw err;
    });
  return ready;
}

const toPublic = (r: typeof T.$inferSelect) => ({
  id: r.id,
  buyerName: r.buyerName,
  rating: r.rating,
  comment: r.comment,
  createdAt: r.createdAt.toISOString(),
});

const validRating = (n: number) => Number.isInteger(n) && n >= 1 && n <= 5;
const validId = (n: number) => Number.isInteger(n) && n > 0;

const router: IRouter = Router();

router.get("/services/:serviceId/reviews", async (req, res): Promise<void> => {
  const serviceId = Number(req.params.serviceId);
  if (!validId(serviceId)) {
    res.status(400).json({ error: "Identifiant invalide" });
    return;
  }
  await ensureTable();
  const items = await db.select().from(T).where(eq(T.serviceId, serviceId)).orderBy(desc(T.createdAt));
  const count = items.length;
  const avgRating = count ? Math.round((items.reduce((s, r) => s + r.rating, 0) / count) * 10) / 10 : null;
  res.json({ items: items.map(toPublic), avgRating, count });
});

router.post("/services/:serviceId/reviews", async (req, res): Promise<void> => {
  const serviceId = Number(req.params.serviceId);
  const buyerName = String(req.body?.buyerName ?? "").trim().slice(0, 80);
  const buyerPhone = normalizePhone(String(req.body?.buyerPhone ?? ""));
  const rating = Number(req.body?.rating);
  const comment = String(req.body?.comment ?? "").trim();
  if (!validId(serviceId) || buyerName.length < 2 || buyerPhone.length < 8 || !validRating(rating) || comment.length > 1000) {
    res.status(400).json({ error: "Nom, numéro et note (1 à 5) requis" });
    return;
  }
  const [service] = await db
    .select({ type: servicesTable.type })
    .from(servicesTable)
    .where(eq(servicesTable.id, serviceId))
    .limit(1);
  if (!service || service.type !== "seeker") {
    res.status(404).json({ error: "Livreur introuvable" });
    return;
  }
  await ensureTable();
  const editToken = randomBytes(24).toString("hex");
  const [review] = await db.insert(T).values({ serviceId, buyerName, buyerPhone, rating, comment, editToken }).returning();
  res.status(201).json({ review: toPublic(review), editToken });
});

router.post("/service-reviews/update", async (req, res): Promise<void> => {
  const id = Number(req.body?.id);
  const editToken = String(req.body?.editToken ?? "");
  const rating = Number(req.body?.rating);
  const comment = String(req.body?.comment ?? "").trim();
  if (!validId(id) || !editToken || !validRating(rating) || comment.length > 1000) {
    res.status(400).json({ error: "Demande invalide" });
    return;
  }
  await ensureTable();
  const [row] = await db.select().from(T).where(eq(T.id, id)).limit(1);
  if (!row || row.editToken !== editToken) {
    res.status(403).json({ error: "Vous ne pouvez pas modifier cet avis." });
    return;
  }
  const [updated] = await db.update(T).set({ rating, comment }).where(eq(T.id, id)).returning();
  res.json(toPublic(updated));
});

router.post("/service-reviews/delete", async (req, res): Promise<void> => {
  const id = Number(req.body?.id);
  const editToken = String(req.body?.editToken ?? "");
  const password = String(req.body?.password ?? "");
  if (!validId(id)) {
    res.status(400).json({ error: "Identifiant invalide" });
    return;
  }
  await ensureTable();
  const [row] = await db.select().from(T).where(eq(T.id, id)).limit(1);
  const isAuthor = Boolean(row && editToken && row.editToken === editToken);
  if (!row || (!isAuthor && !(password && await isSuperAdmin(password)))) {
    res.status(403).json({ error: "Vous ne pouvez pas supprimer cet avis." });
    return;
  }
  await db.delete(T).where(eq(T.id, id));
  res.json({ success: true });
});

export default router;
