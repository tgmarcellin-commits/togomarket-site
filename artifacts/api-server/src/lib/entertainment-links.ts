import { pgTable, serial, text, integer, boolean, timestamp } from "drizzle-orm/pg-core";
import { asc, eq, sql } from "drizzle-orm";
import { db } from "@workspace/db";

/**
 * Onglet « Divertissement » : icônes (type applications d'un téléphone) menant vers des sites de jeux ou autres.
 * Le superadmin renseigne le lien du site et l'icône ; le public voit les icônes actives, dans l'ordre choisi.
 * La table est créée automatiquement (create table if not exists) : aucune migration manuelle.
 */
export const entertainmentLinksTable = pgTable("entertainment_links", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  url: text("url").notNull(),
  icon: text("icon"),
  sortOrder: integer("sort_order").notNull().default(0),
  isActive: boolean("is_active").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export type EntertainmentLink = typeof entertainmentLinksTable.$inferSelect;

let tableReady: Promise<void> | null = null;

export function ensureEntertainmentTable(): Promise<void> {
  if (!tableReady) {
    tableReady = db
      .execute(sql`
        create table if not exists entertainment_links (
          id serial primary key,
          name text not null,
          url text not null,
          icon text,
          sort_order integer not null default 0,
          is_active boolean not null default true,
          created_at timestamptz not null default now()
        )`)
      .then(() => undefined)
      .catch((err) => {
        tableReady = null;
        throw err;
      });
  }
  return tableReady;
}

/* ───────────────────────── Validation (règles pures) ───────────────────────── */

export const MAX_NAME_LENGTH = 40;
export const MAX_URL_LENGTH = 500;
export const MAX_ICON_LENGTH = 400;

/** Seuls les liens https:// sont acceptés (jamais javascript:, data:, http: non chiffré, ni identifiants dans l'URL). */
export function normalizeExternalUrl(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > MAX_URL_LENGTH) return null;
  try {
    const url = new URL(trimmed);
    if (url.protocol !== "https:" || url.username || url.password || !url.hostname.includes(".")) return null;
    return url.toString();
  } catch {
    return null;
  }
}

export type LinkInput = { name: string; url: string; icon: string | null; isActive: boolean };

export function parseLinkInput(body: unknown): { ok: true; value: LinkInput } | { ok: false; error: string } {
  if (typeof body !== "object" || body === null || Array.isArray(body)) return { ok: false, error: "Requête invalide." };
  const { name, url, icon, isActive } = body as Record<string, unknown>;
  const cleanName = typeof name === "string" ? name.trim() : "";
  if (!cleanName || cleanName.length > MAX_NAME_LENGTH) {
    return { ok: false, error: `Nom obligatoire (${MAX_NAME_LENGTH} caractères maximum).` };
  }
  const cleanUrl = normalizeExternalUrl(url);
  if (!cleanUrl) return { ok: false, error: "Lien invalide : il doit commencer par https:// (ex : https://mon-jeu.vercel.app)." };
  let cleanIcon: string | null = null;
  if (icon !== undefined && icon !== null && icon !== "") {
    if (typeof icon !== "string" || icon.length > MAX_ICON_LENGTH || !(icon.startsWith("/") || icon.startsWith("https://"))) {
      return { ok: false, error: "Icône invalide : renvoyez l'image." };
    }
    cleanIcon = icon;
  }
  return { ok: true, value: { name: cleanName, url: cleanUrl, icon: cleanIcon, isActive: isActive !== false } };
}

/* ───────────────────────── Accès base de données ───────────────────────── */

export async function listLinks(onlyActive: boolean): Promise<EntertainmentLink[]> {
  await ensureEntertainmentTable();
  const query = db.select().from(entertainmentLinksTable);
  const rows = await (onlyActive ? query.where(eq(entertainmentLinksTable.isActive, true)) : query)
    .orderBy(asc(entertainmentLinksTable.sortOrder), asc(entertainmentLinksTable.id));
  return rows;
}

export async function createLink(input: LinkInput): Promise<EntertainmentLink> {
  await ensureEntertainmentTable();
  const [{ next }] = await db
    .select({ next: sql<number>`coalesce(max(${entertainmentLinksTable.sortOrder}), 0) + 1` })
    .from(entertainmentLinksTable);
  const [row] = await db.insert(entertainmentLinksTable).values({ ...input, sortOrder: Number(next) }).returning();
  return row;
}

export async function updateLink(id: number, input: Partial<LinkInput> & { sortOrder?: number }): Promise<EntertainmentLink | null> {
  await ensureEntertainmentTable();
  const [row] = await db.update(entertainmentLinksTable).set(input).where(eq(entertainmentLinksTable.id, id)).returning();
  return row ?? null;
}

export async function deleteLink(id: number): Promise<boolean> {
  await ensureEntertainmentTable();
  const rows = await db.delete(entertainmentLinksTable).where(eq(entertainmentLinksTable.id, id)).returning({ id: entertainmentLinksTable.id });
  return rows.length > 0;
}
