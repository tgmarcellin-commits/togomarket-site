/**
 * Métadonnées (titre, description, Open Graph, canonique) de la page publique /guide-tiktok.
 *
 * Les robots des réseaux sociaux et des plateformes publicitaires n'exécutent pas le JavaScript :
 * le serveur injecte donc ces balises directement dans le index.html de l'application (SPA).
 * Le React de la page applique les mêmes valeurs côté navigateur (pages/guide-tiktok.tsx).
 */

export const GUIDE_TIKTOK_SITE_URL = "https://www.togomarket.site";
export const GUIDE_TIKTOK_URL = `${GUIDE_TIKTOK_SITE_URL}/guide-tiktok`;
export const GUIDE_TIKTOK_TITLE = "À propos de TogoMarket, Lier TikTok & Créer votre compte";
export const GUIDE_TIKTOK_DESCRIPTION =
  "Découvrez les services de TogoMarket, comment relier votre boutique à TikTok et comment créer votre compte en quelques étapes.";

const HTML_ESCAPES: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
const esc = (value: string) => value.replace(/[&<>"']/g, (c) => HTML_ESCAPES[c]);

/** Balises remplacées : on les retire du index.html d'origine avant d'ajouter l'ensemble complet. */
const REPLACED_META =
  /<meta\s+(?:property|name)=["'](?:description|og:title|og:description|og:type|og:url|og:image|og:site_name|twitter:card|twitter:title|twitter:description|twitter:image)["'][^>]*>\s*/gi;
const CANONICAL_LINK = /<link\s[^>]*rel=["']canonical["'][^>]*>\s*/gi;

export function injectGuideTiktokMeta(html: string): string {
  const tags = [
    `<meta name="description" content="${esc(GUIDE_TIKTOK_DESCRIPTION)}" />`,
    `<link id="canonical-link" rel="canonical" href="${esc(GUIDE_TIKTOK_URL)}" />`,
    `<meta property="og:type" content="website" />`,
    `<meta property="og:site_name" content="TogoMarket" />`,
    `<meta property="og:title" content="${esc(GUIDE_TIKTOK_TITLE)}" />`,
    `<meta property="og:description" content="${esc(GUIDE_TIKTOK_DESCRIPTION)}" />`,
    `<meta property="og:url" content="${esc(GUIDE_TIKTOK_URL)}" />`,
    `<meta property="og:image" content="${esc(`${GUIDE_TIKTOK_SITE_URL}/opengraph.jpg`)}" />`,
    `<meta name="twitter:card" content="summary_large_image" />`,
    `<meta name="twitter:title" content="${esc(GUIDE_TIKTOK_TITLE)}" />`,
    `<meta name="twitter:description" content="${esc(GUIDE_TIKTOK_DESCRIPTION)}" />`,
    `<meta name="twitter:image" content="${esc(`${GUIDE_TIKTOK_SITE_URL}/opengraph.jpg`)}" />`,
  ].join("\n    ");

  return html
    .replace(/<title>[\s\S]*?<\/title>/i, `<title>${esc(GUIDE_TIKTOK_TITLE)}</title>`)
    .replace(REPLACED_META, "")
    .replace(CANONICAL_LINK, "")
    .replace(/<\/head>/i, `    ${tags}\n  </head>`);
}
