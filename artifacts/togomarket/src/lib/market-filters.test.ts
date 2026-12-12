import assert from "node:assert/strict";
import test from "node:test";
import { countActiveFilters, marketFiltersKey, normalizeMarketFilters } from "./market-filters";

test("filtres vides : aucun filtre actif", () => {
  assert.deepEqual(normalizeMarketFilters({}), {});
  assert.equal(countActiveFilters({}), 0);
});

test("prix : espaces tolérés, minimum et maximum remis dans l'ordre", () => {
  assert.deepEqual(normalizeMarketFilters({ minPrice: "50 000", maxPrice: "10000" }), { minPrice: 10000, maxPrice: 50000 });
  assert.deepEqual(normalizeMarketFilters({ minPrice: "abc" }), {});
});

test("catégorie et localisation nettoyées", () => {
  const filters = normalizeMarketFilters({ sector: " Divers ", location: "  Lomé   Togo " });
  assert.deepEqual(filters, { sector: "Divers", location: "Lomé Togo" });
  assert.equal(countActiveFilters(filters), 2);
});

test("la clé change seulement quand un filtre change", () => {
  const a = normalizeMarketFilters({ sector: "Divers", minPrice: 100 });
  const b = normalizeMarketFilters({ sector: "Divers", minPrice: "100" });
  assert.equal(marketFiltersKey(a), marketFiltersKey(b));
  assert.notEqual(marketFiltersKey(a), marketFiltersKey({ sector: "Divers" }));
});
