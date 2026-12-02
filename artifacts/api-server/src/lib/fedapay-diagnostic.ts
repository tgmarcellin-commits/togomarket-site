/**
 * Diagnostic des erreurs d'authentification FedaPay (compte Marketplace).
 * Utilisé uniquement quand la lecture des soldes échoue, pour afficher dans l'administration (superadmin) :
 * l'IP de sortie réellement vue par FedaPay, une empreinte MASQUÉE des clés (début + fin), et le résultat de
 * deux appels de test (transactions et soldes). Aucune clé complète n'est jamais renvoyée.
 */
import { fedapayHeaders } from "./fedapay-headers";

function mask(value: string): string {
  return value ? `${value.slice(0, 8)}…${value.slice(-4)} (${value.length} car.)` : "(vide)";
}

async function probe(label: string, url: string, key: string): Promise<string> {
  try {
    const res = await fetch(url, { headers: fedapayHeaders(key), signal: AbortSignal.timeout(10_000) });
    const text = (await res.text().catch(() => "")).trim();
    const server = res.headers.get("server") ?? "?";
    const kind = text.startsWith("{") || text.startsWith("[") ? "réponse JSON de l'API FedaPay" : "réponse non-JSON (page de protection ?)";
    return `${label} : HTTP ${res.status} — ${kind} — serveur ${server} — ${text.slice(0, 90).replace(/\s+/g, " ")}`;
  } catch (err) {
    return `${label} : échec réseau — ${err instanceof Error ? err.message : String(err)}`;
  }
}

export async function diagnoseFedapayMarketplace(): Promise<string[]> {
  const rawSecret = process.env.FEDAPAY_MARKETPLACE_SECRET_KEY ?? "";
  const secret = rawSecret.trim();
  const publicKey = (process.env.FEDAPAY_MARKETPLACE_PUBLIC_KEY ?? "").trim();
  const live = publicKey.startsWith("pk_live") || secret.startsWith("sk_live");
  const base = live ? "https://api.fedapay.com/v1" : "https://sandbox-api.fedapay.com/v1";
  const lines: string[] = [];

  lines.push(`Clé secrète : ${mask(secret)}`);
  lines.push(`Clé publique : ${mask(publicKey)}`);
  lines.push(`Serveur FedaPay utilisé : ${live ? "LIVE (api.fedapay.com)" : "SANDBOX (sandbox-api.fedapay.com)"}`);
  if (rawSecret !== secret) lines.push("⚠ La clé secrète contient des espaces ou retours à la ligne autour de la valeur.");
  if (/\s/.test(secret)) lines.push("⚠ La clé secrète contient un espace ou un retour à la ligne à l'intérieur.");
  if (/^["']|["']$/.test(secret)) lines.push("⚠ La clé secrète est entourée de guillemets.");
  if (/^bearer/i.test(secret)) lines.push("⚠ La clé secrète commence par « Bearer » : retirez ce mot.");
  if (secret && !/^sk_(live|sandbox)_/.test(secret)) lines.push("⚠ La clé secrète ne commence ni par sk_live_ ni par sk_sandbox_.");
  if (publicKey.startsWith("pk_live") !== secret.startsWith("sk_live")) lines.push("⚠ Les clés publique et secrète ne sont pas du même mode (live / sandbox).");

  try {
    const res = await fetch("https://api.ipify.org?format=json", { signal: AbortSignal.timeout(5_000) });
    const json = (await res.json()) as { ip?: string };
    lines.push(`IP de sortie du serveur : ${json.ip ?? "inconnue"}`);
  } catch {
    lines.push("IP de sortie du serveur : lecture impossible");
  }

  if (secret) {
    lines.push(await probe("Test transactions", `${base}/transactions/search?per_page=1`, secret));
    lines.push(await probe("Test virements", `${base}/payouts?per_page=1`, secret));
    lines.push(await probe("Test soldes", `${base}/balances`, secret));
  }
  return lines;
}
