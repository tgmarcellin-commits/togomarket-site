import { useRef, type FormEvent } from "react";
import { ArrowRight, Info, SearchIcon, Store, X } from "lucide-react";
import { useIsDesktop } from "@/hooks/use-media-query";

interface MarketSearchBarProps {
  lang: "fr" | "en";
  /** Recherche d'articles (filtre le Market Place). */
  articleValue: string;
  onArticleChange: (value: string) => void;
  onArticleSubmit: (event: FormEvent) => void;
  /** Efface la recherche d'articles et revient à la vue Market Place normale. */
  onArticleClear: () => void;
  /** Recherche de boutique par son numéro. */
  shopValue: string;
  onShopChange: (value: string) => void;
  onShopSubmit: (event: FormEvent) => void;
  onShopClear: () => void;
  /** Ouvre la page « À propos de TogoMarket, Lier TikTok & Créer votre compte ». */
  onAbout: () => void;
}

const FIELD_CLASS =
  "h-11 w-full rounded-full border-2 border-primary/30 bg-card text-sm text-foreground placeholder:text-muted-foreground shadow-sm transition-colors focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20";
const LABEL_CLASS = "mb-1 block truncate px-1 text-[11px] font-semibold leading-none text-foreground/70";
const CELL_CLASS = "flex-1 min-w-0 transition-[flex-grow] duration-200 focus-within:flex-[2.2]";

/**
 * Barre du haut du Market Place : 3 zones côte à côte, chacune avec une indication claire au-dessus.
 *  1. Recherche « Article »  2. Recherche « Boutique » (par numéro)  3. Bouton « À propos ».
 * Ce sont de vrais champs de saisie : un appui ouvre directement le clavier. Le champ actif s'élargit.
 */
export function MarketSearchBar({
  lang,
  articleValue,
  onArticleChange,
  onArticleSubmit,
  onArticleClear,
  shopValue,
  onShopChange,
  onShopSubmit,
  onShopClear,
  onAbout,
}: MarketSearchBarProps) {
  const isDesktop = useIsDesktop();
  const articleRef = useRef<HTMLInputElement>(null);
  const shopRef = useRef<HTMLInputElement>(null);
  const fr = lang === "fr";

  return (
    <section aria-label={fr ? "Recherche et informations" : "Search and information"} className="w-full border-b bg-gray-200 dark:bg-muted">
      {/* Titre de page pour les moteurs de recherche et les lecteurs d'écran (l'ancien titre du bandeau image) */}
      <h1 className="sr-only">{fr ? "TogoMarket — Le marché qui vient à vous" : "TogoMarket — The market that comes to you"}</h1>

      <div className="mx-auto flex w-full max-w-[1240px] items-end gap-2 px-3 py-2.5 sm:gap-3 sm:px-6 lg:px-8">
        {/* 1 — Recherche d'article */}
        <form role="search" onSubmit={onArticleSubmit} className={CELL_CLASS}>
          <label htmlFor="market-search-article" className={LABEL_CLASS}>
            {fr ? "Chercher un article" : "Find an item"}
          </label>
          <div className="relative">
            <SearchIcon className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-primary" />
            <input
              ref={articleRef}
              id="market-search-article"
              type="text"
              enterKeyHint="search"
              autoComplete="off"
              autoCapitalize="none"
              value={articleValue}
              onChange={(e) => onArticleChange(e.target.value)}
              placeholder={isDesktop ? (fr ? "Rechercher un article..." : "Search for an item...") : fr ? "Rechercher..." : "Search..."}
              className={`${FIELD_CLASS} pl-9 ${articleValue ? "pr-9" : "pr-3"}`}
            />
            {articleValue && (
              <button
                type="button"
                onClick={() => {
                  onArticleClear();
                  articleRef.current?.focus();
                }}
                aria-label={fr ? "Effacer la recherche d'article et revenir au Market Place" : "Clear item search and go back to the Marketplace"}
                className="absolute right-1.5 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground active:scale-90"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
        </form>

        {/* 2 — Recherche de boutique (par numéro) */}
        <form role="search" onSubmit={onShopSubmit} className={CELL_CLASS}>
          <label htmlFor="market-search-shop" className={LABEL_CLASS}>
            {fr ? "Chercher une boutique" : "Find a shop"}
          </label>
          <div className="relative">
            <Store className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-primary" />
            <input
              ref={shopRef}
              id="market-search-shop"
              type="text"
              inputMode="numeric"
              pattern="[0-9]*"
              enterKeyHint="go"
              autoComplete="off"
              value={shopValue}
              onChange={(e) => onShopChange(e.target.value.replace(/\D/g, "").slice(0, 9))}
              placeholder={isDesktop ? (fr ? "Rechercher une boutique (N°)..." : "Search a shop (No.)...") : fr ? "N° boutique" : "Shop No."}
              className={`${FIELD_CLASS} pl-9 ${shopValue ? "pr-[3.75rem]" : "pr-3"}`}
            />
            {shopValue && (
              <div className="absolute right-1.5 top-1/2 flex -translate-y-1/2 items-center gap-0.5">
                <button
                  type="button"
                  onClick={() => {
                    onShopClear();
                    shopRef.current?.focus();
                  }}
                  aria-label={fr ? "Effacer la recherche de boutique et revenir au Market Place" : "Clear shop search and go back to the Marketplace"}
                  className="flex h-7 w-7 items-center justify-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground active:scale-90"
                >
                  <X className="h-4 w-4" />
                </button>
                <button
                  type="submit"
                  aria-label={fr ? "Ouvrir cette boutique" : "Open this shop"}
                  className="flex h-7 w-7 items-center justify-center rounded-full bg-accent text-accent-foreground hover:bg-accent/90 active:scale-90"
                >
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            )}
          </div>
        </form>

        {/* 3 — À propos */}
        <div className="flex-none">
          <span className={`${LABEL_CLASS} text-center`}>{fr ? "En savoir plus" : "Learn more"}</span>
          <button
            type="button"
            onClick={onAbout}
            aria-label={
              fr
                ? "À propos de TogoMarket : services, guide TikTok et création de compte"
                : "About TogoMarket: services, TikTok guide and account creation"
            }
            className="flex h-11 min-w-[56px] flex-col items-center justify-center gap-0.5 rounded-full bg-primary px-2 text-[10px] font-semibold leading-none text-primary-foreground shadow-sm transition-all hover:bg-primary/90 active:scale-95 sm:min-w-[120px] sm:flex-row sm:gap-2 sm:px-4 sm:text-sm"
          >
            <Info className="h-4 w-4 flex-shrink-0" />
            <span>{fr ? "À propos" : "About"}</span>
          </button>
        </div>
      </div>
    </section>
  );
}
