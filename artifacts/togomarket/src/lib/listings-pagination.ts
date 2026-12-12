/**
 * Pagination des grilles d'annonces (stand, recherche, boutique, Market Place).
 *
 * 24 articles par page = 12 lignes de 2 colonnes sur mobile ou 8 lignes de 3 colonnes sur ordinateur :
 * la dernière ligne est toujours complète. Le client envoie explicitement `limit` et l'API calcule
 * `offset = (page - 1) * limit` avec cette même valeur, donc « Voir plus » ne saute ni ne répète aucun article.
 */
export const LISTINGS_PAGE_SIZE = 24;

/**
 * Ajoute une page à la liste déjà chargée sans jamais créer de doublon : si une annonce arrive deux fois
 * (publication ou épinglage entre deux pages, rechargement de cache…), la version déjà affichée est remplacée
 * par la plus récente, à sa place d'origine.
 */
export function appendListingsPage<T extends { id: number }>(previous: readonly T[], incoming: readonly T[]): T[] {
  const incomingById = new Map(incoming.map((item) => [item.id, item]));
  const merged = previous.map((item) => incomingById.get(item.id) ?? item);
  const known = new Set(previous.map((item) => item.id));
  for (const item of incoming) {
    if (!known.has(item.id)) {
      known.add(item.id);
      merged.push(item);
    }
  }
  return merged;
}
