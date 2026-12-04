import { Router, type IRouter } from "express";
import { isSuperAdmin } from "../lib/admin-auth";
import { createLink, deleteLink, listLinks, parseLinkInput, updateLink } from "../lib/entertainment-links";

const router: IRouter = Router();

function parseId(value: unknown): number | null {
  const n = Number(value);
  return Number.isInteger(n) && n > 0 ? n : null;
}

const publicShape = (row: { id: number; name: string; url: string; icon: string | null }) => ({
  id: row.id, name: row.name, url: row.url, icon: row.icon,
});

// GET /api/entertainment — icônes actives de l'onglet « Divertissement » (public)
router.get("/entertainment", async (req, res): Promise<void> => {
  try {
    const rows = await listLinks(true);
    res.json(rows.map(publicShape));
  } catch (err) {
    req.log.error({ err }, "Failed to list entertainment links");
    res.status(500).json({ error: "Erreur interne" });
  }
});

// POST /api/admin/entertainment/list — toutes les icônes, actives ou non (superadmin)
router.post("/admin/entertainment/list", async (req, res): Promise<void> => {
  if (!await isSuperAdmin(String(req.body?.password ?? ""))) {
    res.status(403).json({ error: "Forbidden" });
    return;
  }
  try {
    const rows = await listLinks(false);
    res.json(rows.map((row) => ({ ...publicShape(row), isActive: row.isActive, sortOrder: row.sortOrder })));
  } catch (err) {
    req.log.error({ err }, "Failed to list entertainment links (admin)");
    res.status(500).json({ error: "Erreur interne" });
  }
});

// POST /api/admin/entertainment/save — crée (sans id) ou modifie (avec id) une icône (superadmin)
router.post("/admin/entertainment/save", async (req, res): Promise<void> => {
  if (!await isSuperAdmin(String(req.body?.password ?? ""))) {
    res.status(403).json({ error: "Forbidden" });
    return;
  }
  const parsed = parseLinkInput(req.body);
  if (!parsed.ok) {
    res.status(400).json({ error: parsed.error });
    return;
  }
  const hasId = req.body?.id !== undefined && req.body?.id !== null;
  const id = hasId ? parseId(req.body.id) : null;
  if (hasId && !id) {
    res.status(400).json({ error: "Identifiant invalide" });
    return;
  }
  const rawOrder = req.body?.sortOrder;
  const sortOrder = Number.isInteger(rawOrder) ? Number(rawOrder) : undefined;
  try {
    if (id) {
      const row = await updateLink(id, { ...parsed.value, ...(sortOrder !== undefined ? { sortOrder } : {}) });
      if (!row) {
        res.status(404).json({ error: "Icône introuvable" });
        return;
      }
      res.json({ success: true, id: row.id });
      return;
    }
    const row = await createLink(parsed.value);
    res.status(201).json({ success: true, id: row.id });
  } catch (err) {
    req.log.error({ err }, "Failed to save entertainment link");
    res.status(500).json({ error: "Erreur interne" });
  }
});

// POST /api/admin/entertainment/delete — supprime une icône (superadmin)
router.post("/admin/entertainment/delete", async (req, res): Promise<void> => {
  if (!await isSuperAdmin(String(req.body?.password ?? ""))) {
    res.status(403).json({ error: "Forbidden" });
    return;
  }
  const id = parseId(req.body?.id);
  if (!id) {
    res.status(400).json({ error: "Identifiant invalide" });
    return;
  }
  try {
    const removed = await deleteLink(id);
    if (!removed) {
      res.status(404).json({ error: "Icône introuvable" });
      return;
    }
    res.json({ success: true });
  } catch (err) {
    req.log.error({ err }, "Failed to delete entertainment link");
    res.status(500).json({ error: "Erreur interne" });
  }
});

export default router;
