/**
 * Outils TikTok de TogoMarket : pseudo de boutique, lien de profil, copie presse-papiers,
 * et scripts vidéo du guide « Comment vendre sur TikTok ? ».
 */

export const TIKTOK_HOME_URL = "https://www.tiktok.com";

const MAX_HANDLE_LENGTH = 24;

/**
 * Nettoyage « à la frappe » du champ « TikTok (@pseudo) » :
 * retire les espaces et les « @ » en double/en tête, extrait le pseudo d'un lien de profil collé,
 * ne garde que lettres, chiffres, « _ » et « . ». Le résultat n'a jamais de « @ ».
 */
export function cleanTiktokInput(raw: string): string {
  let value = (raw ?? "").trim();
  const fromUrl = value.match(/tiktok\.com\/(?:@|%40)([^/?#\s]+)/i);
  if (fromUrl) value = fromUrl[1];
  return value
    .replace(/\s+/g, "")
    .replace(/^[@＠]+/, "")
    .replace(/[^A-Za-z0-9_.]/g, "")
    .slice(0, MAX_HANDLE_LENGTH);
}

/** Règles TikTok : 2 à 24 caractères, ne se termine pas par un point. Vide = valide (champ facultatif). */
export function isValidTiktokHandle(handle: string): boolean {
  if (!handle) return true;
  return /^(?=.{2,24}$)[A-Za-z0-9_.]+$/.test(handle) && !handle.endsWith(".");
}

/** Lien du profil TikTok officiel (`https://www.tiktok.com/@pseudo`), ou null si pseudo absent/invalide. */
export function tiktokProfileUrl(handle: string | null | undefined): string | null {
  const clean = cleanTiktokInput(handle ?? "");
  if (!clean || !isValidTiktokHandle(clean)) return null;
  return `${TIKTOK_HOME_URL}/@${clean}`;
}

function legacyCopy(text: string): boolean {
  try {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.setAttribute("readonly", "");
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    ta.setSelectionRange(0, text.length);
    const ok = document.execCommand("copy");
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}

/**
 * Copie un texte dans le presse-papiers. À appeler directement dans un gestionnaire de clic :
 * l'écriture est lancée de façon synchrone (nécessaire sur mobile), avec repli `execCommand`.
 */
export function copyTextToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      return navigator.clipboard.writeText(text).then(() => true, () => legacyCopy(text));
    }
  } catch {
    /* repli ci-dessous */
  }
  return Promise.resolve(legacyCopy(text));
}

export interface TiktokScript {
  id: string;
  title: string;
  text: string;
}

/**
 * Scripts vidéo (15 s) de la page publique /guide-tiktok.
 * Formulés sans affirmation catégorique sur le paiement : ils invitent à consulter la boutique
 * et à contacter directement le vendeur via les coordonnées qu'il a choisies.
 */
export const TIKTOK_PAGE_SCRIPTS: readonly TiktokScript[] = [
  {
    id: "stop-dm",
    title: "Script 1 (Stop aux DM)",
    text: "Arrête de demander le prix en commentaire ! Tous mes articles sont disponibles avec les infos et les prix sur ma boutique TogoMarket. Clique sur le lien dans ma bio pour voir le catalogue et me contacter facilement !",
  },
  {
    id: "demo-produit",
    title: "Script 2 (Démonstration produit)",
    text: "Tu veux voir à quoi ressemble vraiment ce produit ? Regarde les détails... Sur ma boutique TogoMarket, tu retrouves les photos, les infos du produit et mes coordonnées pour échanger directement. Va dans ma bio et ouvre ma boutique !",
  },
  {
    id: "nouvel-arrivage",
    title: "Script 3 (Nouvel arrivage)",
    text: "Nouvel arrivage disponible ! J'ai mis mes articles en ligne sur ma boutique TogoMarket pour que tu puisses consulter l'offre et me joindre rapidement. Clique sur le lien en bio et visite ma boutique dès maintenant !",
  },
];

/**
 * Scripts du guide « Ma Boutique » : les mêmes que ceux de la page publique /guide-tiktok
 * (une seule source, pour que les deux restent toujours identiques).
 */
export const TIKTOK_SCRIPTS: readonly TiktokScript[] = TIKTOK_PAGE_SCRIPTS;
