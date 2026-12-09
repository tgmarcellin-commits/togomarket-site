/**
 * Normalisation du pseudo TikTok d'une boutique.
 *
 * Le pseudo est stocké SANS « @ » (ex. « kofi.shop »). La saisie du vendeur est nettoyée :
 *  - espaces (y compris internes) supprimés ;
 *  - un ou plusieurs « @ » en tête supprimés (« @@kofi » → « kofi ») ;
 *  - un lien de profil collé (« https://www.tiktok.com/@kofi?lang=fr ») est réduit à son pseudo.
 *
 * Règles TikTok : 2 à 24 caractères, lettres, chiffres, « _ » et « . », ne se termine pas par « . ».
 */

export type TiktokHandleResult =
  | { ok: true; value: string | null }
  | { ok: false };

const TIKTOK_HANDLE_REGEX = /^(?=.{2,24}$)[A-Za-z0-9_.]+(?<!\.)$/;

export function normalizeTiktokHandle(raw: unknown): TiktokHandleResult {
  if (raw === null || raw === undefined) return { ok: true, value: null };
  if (typeof raw !== "string") return { ok: false };

  let value = raw.trim();
  if (!value) return { ok: true, value: null };

  const fromUrl = value.match(/tiktok\.com\/(?:@|%40)([^/?#\s]+)/i);
  if (fromUrl) value = fromUrl[1];

  value = value.replace(/\s+/g, "").replace(/^[@＠]+/, "");
  if (!value) return { ok: true, value: null };

  return TIKTOK_HANDLE_REGEX.test(value) ? { ok: true, value } : { ok: false };
}
