import { useEffect, useState } from "react";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { EMPTY_MARKET_FILTERS, normalizeMarketFilters, type MarketFilters } from "@/lib/market-filters";

export interface MarketFilterSector {
  label: string;
  emoji: string;
  value: string;
}

interface MarketFiltersSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  lang: "fr" | "en";
  /** Filtres actuellement appliqués au Market Place. */
  filters: MarketFilters;
  /** Catégories proposées. */
  sectors: readonly MarketFilterSector[];
  onApply: (filters: MarketFilters) => void;
}

const INPUT_CLASS =
  "h-11 w-full rounded-xl border-2 border-input bg-background px-3 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20";

/** Formate une saisie de prix avec des espaces (« 50000 » → « 50 000 »). */
function formatPriceInput(value: string): string {
  const digits = value.replace(/\D/g, "").slice(0, 10);
  return digits.replace(/\B(?=(\d{3})+(?!\d))/g, " ");
}

/**
 * Filtres avancés du Market Place : catégorie, prix (FCFA) et localisation.
 * Les modifications restent un brouillon tant que l'on n'appuie pas sur « Appliquer ».
 */
export function MarketFiltersSheet({ open, onOpenChange, lang, filters, sectors, onApply }: MarketFiltersSheetProps) {
  const fr = lang === "fr";
  const [sector, setSector] = useState<string | undefined>(filters.sector);
  const [minPrice, setMinPrice] = useState("");
  const [maxPrice, setMaxPrice] = useState("");
  const [location, setLocation] = useState("");

  // À chaque ouverture, le brouillon repart des filtres réellement appliqués.
  useEffect(() => {
    if (!open) return;
    setSector(filters.sector);
    setMinPrice(filters.minPrice !== undefined ? formatPriceInput(String(filters.minPrice)) : "");
    setMaxPrice(filters.maxPrice !== undefined ? formatPriceInput(String(filters.maxPrice)) : "");
    setLocation(filters.location ?? "");
  }, [open, filters]);

  const apply = () => {
    onApply(normalizeMarketFilters({ sector, minPrice, maxPrice, location }));
    onOpenChange(false);
  };

  const reset = () => {
    setSector(undefined);
    setMinPrice("");
    setMaxPrice("");
    setLocation("");
    onApply(EMPTY_MARKET_FILTERS);
    onOpenChange(false);
  };

  const chipClass = (selected: boolean) =>
    `inline-flex items-center gap-1.5 rounded-full border-2 px-3 py-1.5 text-sm font-medium transition-colors active:scale-95 ${
      selected ? "border-primary bg-primary text-primary-foreground" : "border-input bg-background text-foreground hover:bg-muted"
    }`;

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="bottom" className="mx-auto max-h-[88dvh] w-full max-w-[640px] overflow-y-auto rounded-t-2xl px-4 pb-6">
        <SheetHeader className="text-left">
          <SheetTitle>{fr ? "Filtres avancés" : "Advanced filters"}</SheetTitle>
          <SheetDescription>
            {fr ? "Affinez les articles du Market Place par catégorie, prix et localisation." : "Refine Marketplace items by category, price and location."}
          </SheetDescription>
        </SheetHeader>

        <div className="mt-4 space-y-5">
          <div>
            <p className="mb-2 text-sm font-semibold text-foreground">{fr ? "Catégorie" : "Category"}</p>
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={() => setSector(undefined)} className={chipClass(sector === undefined)}>
                {fr ? "Toutes" : "All"}
              </button>
              {sectors.map((item) => (
                <button key={item.value} type="button" onClick={() => setSector(item.value)} className={chipClass(sector === item.value)}>
                  <span aria-hidden="true">{item.emoji}</span>
                  {item.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <p className="mb-2 text-sm font-semibold text-foreground">{fr ? "Prix (FCFA)" : "Price (FCFA)"}</p>
            <div className="grid grid-cols-2 gap-3">
              <input
                type="text"
                inputMode="numeric"
                autoComplete="off"
                value={minPrice}
                onChange={(e) => setMinPrice(formatPriceInput(e.target.value))}
                placeholder={fr ? "Minimum" : "Minimum"}
                aria-label={fr ? "Prix minimum en FCFA" : "Minimum price in FCFA"}
                className={INPUT_CLASS}
              />
              <input
                type="text"
                inputMode="numeric"
                autoComplete="off"
                value={maxPrice}
                onChange={(e) => setMaxPrice(formatPriceInput(e.target.value))}
                placeholder={fr ? "Maximum" : "Maximum"}
                aria-label={fr ? "Prix maximum en FCFA" : "Maximum price in FCFA"}
                className={INPUT_CLASS}
              />
            </div>
          </div>

          <div>
            <label htmlFor="market-filter-location" className="mb-2 block text-sm font-semibold text-foreground">
              {fr ? "Localisation" : "Location"}
            </label>
            <input
              id="market-filter-location"
              type="text"
              autoComplete="off"
              value={location}
              onChange={(e) => setLocation(e.target.value.slice(0, 60))}
              placeholder={fr ? "Ville ou pays (ex. Lomé)" : "City or country (e.g. Lomé)"}
              className={INPUT_CLASS}
            />
          </div>
        </div>

        <div className="mt-6 grid grid-cols-2 gap-3">
          <Button type="button" variant="outline" onClick={reset} className="h-11 rounded-xl">
            {fr ? "Réinitialiser" : "Reset"}
          </Button>
          <Button type="button" onClick={apply} className="h-11 rounded-xl">
            {fr ? "Appliquer" : "Apply"}
          </Button>
        </div>
      </SheetContent>
    </Sheet>
  );
}
