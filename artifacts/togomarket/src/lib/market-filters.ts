/**
 * Filtres avancés du Market Place (catégorie, prix, localisation).
 * Ils sont envoyés à l'API (`sector`, `minPrice`, `maxPrice`, `location`) : le filtrage se fait côté serveur,
 * donc la pagination à 24 articles reste exacte.
 */

export interface MarketFilters {
  /** Catégorie (secteur) : AgriMarket, Immobilier, Automobile, Divers, Repas. */
  sector?: string;
  /** Prix minimum affiché, en FCFA. */
  minPrice?: number;
  /** Prix maximum affiché, en FCFA. */
  maxPrice?: number;
  /** Ville ou pays. */
  location?: string;
}

export interface MarketFiltersDraft {
  sector?: string;
  minPrice?: string | number;
  maxPrice?: string | number;
  location?: string;
}

export const EMPTY_MARKET_FILTERS: MarketFilters = {};

function parsePrice(value: string | number | undefined): number | undefined {
  if (value === undefined || value === null || value === "") return undefined;
  const digits = typeof value === "number" ? String(Math.trunc(value)) : value.replace(/[^\d]/g, "");
  if (!digits) return undefined;
  const parsed = Number(digits);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : undefined;
}

/** Nettoie une saisie : prix en chiffres (espaces tolérés), minimum/maximum remis dans l'ordre, textes nettoyés. */
export function normalizeMarketFilters(draft: MarketFiltersDraft): MarketFilters {
  let minPrice = parsePrice(draft.minPrice);
  let maxPrice = parsePrice(draft.maxPrice);
  if (minPrice !== undefined && maxPrice !== undefined && minPrice > maxPrice) {
    [minPrice, maxPrice] = [maxPrice, minPrice];
  }
  const sector = draft.sector?.trim() || undefined;
  const location = draft.location?.replace(/\s+/g, " ").trim().slice(0, 60) || undefined;

  const filters: MarketFilters = {};
  if (sector) filters.sector = sector;
  if (minPrice !== undefined) filters.minPrice = minPrice;
  if (maxPrice !== undefined) filters.maxPrice = maxPrice;
  if (location) filters.location = location;
  return filters;
}

export function countActiveFilters(filters: MarketFilters): number {
  return [filters.sector, filters.minPrice, filters.maxPrice, filters.location].filter(
    (value) => value !== undefined && value !== "",
  ).length;
}

/** Clé stable (dépendance d'effet) : change uniquement quand un filtre change vraiment. */
export function marketFiltersKey(filters: MarketFilters): string {
  return JSON.stringify([filters.sector ?? "", filters.minPrice ?? "", filters.maxPrice ?? "", filters.location ?? ""]);
}
