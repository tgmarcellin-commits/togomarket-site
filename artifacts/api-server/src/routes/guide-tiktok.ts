import { readFile } from "node:fs/promises";
import path from "node:path";
import { Router, type IRouter } from "express";
import { injectGuideTiktokMeta } from "../lib/guide-tiktok-meta";

/**
 * Page publique « guide TikTok » : GET /guide-tiktok (et /?page=guide-tiktok).
 *
 * Sert le index.html de l'application avec les métadonnées de la page (Open Graph, canonique) déjà injectées,
 * pour les aperçus de lien et la vérification des publicités. L'application React reprend ensuite la main
 * côté navigateur. En cas d'erreur de lecture, on laisse le repli SPA habituel répondre (jamais de 404).
 */
export function createGuideTiktokRouter(frontendDistPath: string): IRouter {
  const router: IRouter = Router();
  const indexPath = path.resolve(frontendDistPath, "index.html");

  const serve = async (_req: unknown, res: import("express").Response, next: import("express").NextFunction) => {
    try {
      const html = await readFile(indexPath, "utf8");
      res.status(200).type("html").set("Cache-Control", "public, max-age=300").send(injectGuideTiktokMeta(html));
    } catch {
      next();
    }
  };

  router.get(["/guide-tiktok", "/guide-tiktok/"], serve);
  router.get("/", (req, res, next) => {
    if (req.query.page === "guide-tiktok") void serve(req, res, next);
    else next();
  });

  return router;
}
