import { useRef, type FormEvent } from "react";
import { ArrowRight, Info, SearchIcon, ShoppingBag, SlidersHorizontal, Store, X } from "lucide-react";

export type MarketSearchMode = "article" | "boutique";

interface MarketSearchBarProps {
  lang: "fr" | "en";
  /** Mode actif : recherche d'articles ou de boutique (par numéro). */
  mode: MarketSearchMode;
  onModeChange: (mode: MarketSearchMode) => void;
  /** Texte saisi pour le mode actif. */
  value: string;
  onValueChange: (value: string) => void;
  onSubmit: (event: FormEvent) => void;
  /** Efface la saisie du mode actif et revient à l'affichage normal du Market Place. */
  onClear: () => void;
  /** Nombre de filtres avancés appliqués (pastille sur l'icône de filtres). */
  activeFilterCount: number;
  onOpenFilters: () => void;
  /** Ferme la zone de recherche et revient à l'affichage normal (bannière publicitaire + articles). */
  onClose: () => void;
  /** Ouvre la page « À propos de TogoMarket, Lier TikTok & Créer votre compte ». */
  onAbout: () => void;
}

const BADGE_BASE =
  "flex h-11 min-w-0 items-center justify-center gap-1.5 rounded-full px-2 text-[13px] font-semibold shadow-sm transition-all active:scale-95 sm:gap-2 sm:px-4 sm:text-sm";

/**
 * Zone du haut du Market Place :
 *  1. barre de recherche universelle (loupe, saisie dynamique, icône de filtres avancés) ;
 *  2. trois badges d'accès rapide : Articles, Boutiques, À propos.
 * Le fond reprend le gris du bandeau défilant.
 */
export function MarketSearchBar({
  lang,
  mode,
  onModeChange,
  value,
  onValueChange,
  onSubmit,
  onClear,
  activeFilterCount,
  onOpenFilters,
  onClose,
  onAbout,
}: MarketSearchBarProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const fr = lang === "fr";
  const isShopMode = mode === "boutique";

  const selectMode = (next: MarketSearchMode) => {
    if (next !== mode) onModeChange(next);
    inputRef.current?.focus();
  };

  const modeBadgeClass = (active: boolean) =>
    `${BADGE_BASE} border-2 ${
      active ? "border-primary bg-card text-primary" : "border-transparent bg-card/70 text-foreground/80 hover:bg-card"
    }`;

  return (
    <section aria-label={fr ? "Recherche et informations" : "Search and information"} className="w-full border-b-4 border-gray-500 bg-gray-200 dark:border-border dark:bg-muted">
      {/* Titre de page pour les moteurs de recherche et les lecteurs d'écran */}
      <h1 className="sr-only">{fr ? "TogoMarket — Le marché qui vient à vous" : "TogoMarket — The market that comes to you"}</h1>

      <div className="mx-auto w-full max-w-[1240px] space-y-3 px-3 py-3 sm:px-6 lg:px-8">
        {/* Fermeture de la zone de recherche */}
        <div className="-mb-1 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            aria-label={fr ? "Fermer la recherche" : "Close search"}
            className="flex h-9 w-9 items-center justify-center rounded-full bg-card text-foreground shadow-sm hover:bg-card/80 active:scale-90"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* 1 — Barre de recherche universelle */}
        <form role="search" onSubmit={onSubmit} className="flex h-14 items-center gap-2 rounded-2xl border bg-card px-4 shadow-sm focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/20">
          <SearchIcon className="h-5 w-5 flex-shrink-0 text-muted-foreground" aria-hidden="true" />
          <input
            ref={inputRef}
            autoFocus
            type="text"
            inputMode={isShopMode ? "numeric" : "text"}
            enterKeyHint={isShopMode ? "go" : "search"}
            autoComplete="off"
            autoCapitalize="none"
            value={value}
            onChange={(e) => onValueChange(isShopMode ? e.target.value.replace(/\D/g, "").slice(0, 9) : e.target.value)}
            aria-label={
              isShopMode
                ? fr ? "Rechercher une boutique par son numéro" : "Search a shop by its number"
                : fr ? "Rechercher un article, une boutique" : "Search for an item, a shop"
            }
            placeholder={
              isShopMode
                ? fr ? "N° de la boutique (ex. 109)" : "Shop number (e.g. 109)"
                : fr ? "Rechercher un article, une boutique..." : "Search for an item, a shop..."
            }
            className="h-full min-w-0 flex-1 bg-transparent text-base text-foreground placeholder:text-muted-foreground focus:outline-none"
          />

          {value && (
            <button
              type="button"
              onClick={() => {
                onClear();
                inputRef.current?.focus();
              }}
              aria-label={fr ? "Effacer la recherche et revenir au Market Place" : "Clear search and go back to the Marketplace"}
              className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground active:scale-90"
            >
              <X className="h-4 w-4" />
            </button>
          )}
          {isShopMode && value && (
            <button
              type="submit"
              aria-label={fr ? "Ouvrir cette boutique" : "Open this shop"}
              className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full bg-accent text-accent-foreground hover:bg-accent/90 active:scale-90"
            >
              <ArrowRight className="h-4 w-4" />
            </button>
          )}

          <button
            type="button"
            onClick={onOpenFilters}
            aria-label={
              activeFilterCount > 0
                ? fr ? `Filtres avancés (${activeFilterCount} actif${activeFilterCount > 1 ? "s" : ""})` : `Advanced filters (${activeFilterCount} active)`
                : fr ? "Filtres avancés" : "Advanced filters"
            }
            className="relative flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-full text-primary hover:bg-primary/10 active:scale-90"
          >
            <SlidersHorizontal className="h-5 w-5" />
            {activeFilterCount > 0 && (
              <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-bold leading-none text-primary-foreground">
                {activeFilterCount}
              </span>
            )}
          </button>
        </form>

        {/* 2 — Accès rapide */}
        <div className="grid grid-cols-3 gap-2 sm:gap-3">
          <button type="button" onClick={() => selectMode("article")} aria-pressed={!isShopMode} className={modeBadgeClass(!isShopMode)}>
            <ShoppingBag className="h-4 w-4 flex-shrink-0" />
            <span className="truncate">{fr ? "Articles" : "Items"}</span>
          </button>
          <button type="button" onClick={() => selectMode("boutique")} aria-pressed={isShopMode} className={modeBadgeClass(isShopMode)}>
            <Store className="h-4 w-4 flex-shrink-0" />
            <span className="truncate">{fr ? "Boutiques" : "Shops"}</span>
          </button>
          <button
            type="button"
            onClick={onAbout}
            aria-label={
              fr
                ? "À propos de TogoMarket : services, guide TikTok et création de compte"
                : "About TogoMarket: services, TikTok guide and account creation"
            }
            className={`${BADGE_BASE} border-2 border-primary bg-primary text-primary-foreground hover:bg-primary/90`}
          >
            <Info className="h-4 w-4 flex-shrink-0" />
            <span className="truncate">{fr ? "À propos" : "About"}</span>
          </button>
        </div>
      </div>
    </section>
  );
}
