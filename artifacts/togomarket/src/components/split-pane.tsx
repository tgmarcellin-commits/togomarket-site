/**
 * Disposition « split-pane » des onglets Stand et Services :
 * colonne de catégories à gauche (fixe, ~104 px) + panneau de contenu à droite (défilement indépendant).
 * - Le conteneur occupe exactement l'espace entre l'en-tête (64 px) et la barre du bas (72 px / 104 px sur grand écran).
 * - Aucun z-index : le bouton flottant vert (z élevé) reste toujours au-dessus du contenu.
 * - `min-w-0` + `overflow-y-auto` : aucun débordement horizontal, même à 360 px.
 */
import type { ReactNode } from "react";

export interface RailItem {
  value: string;
  label: string;
  emoji: string;
  /** Petite ligne sous le titre (ex. « 3 annonces »). */
  sub?: string;
}

interface SplitPaneProps {
  items: readonly RailItem[];
  active: string | null;
  onSelect: (value: string) => void;
  children: ReactNode;
  ariaLabel?: string;
  /** Prend la hauteur restante d'un parent flex (au lieu de calculer la hauteur écran) : sert quand une zone d'action est placée en dessous. */
  fill?: boolean;
}

export function SplitPane({ items, active, onSelect, children, ariaLabel, fill = false }: SplitPaneProps) {
  return (
    <div
      className={`flex w-full overflow-hidden ${
        fill ? "flex-1 min-h-0" : "h-[calc(100dvh-8.5rem)] lg:h-[calc(100dvh-10rem)] min-h-[22rem]"
      }`}
    >
      <nav
        aria-label={ariaLabel}
        className="w-[6.5rem] sm:w-36 shrink-0 overflow-y-auto overscroll-contain border-r border-border/60 bg-muted/30 px-2 py-2 flex flex-col gap-1.5"
      >
        {items.map((item) => {
          const isActive = item.value === active;
          return (
            <button
              key={item.value}
              type="button"
              onClick={() => onSelect(item.value)}
              aria-current={isActive ? "true" : undefined}
              className={`relative w-full flex-1 basis-0 min-h-[3.75rem] max-h-28 flex flex-col items-center justify-center gap-0.5 rounded-2xl border px-1 py-1.5 text-center transition-all active:scale-95 ${
                isActive
                  ? "bg-emerald-100/90 border-emerald-300 text-emerald-900 shadow-sm"
                  : "bg-card border-border/70 text-foreground hover:bg-muted/60"
              }`}
            >
              <span className="text-xl leading-none" aria-hidden="true">
                {item.emoji}
              </span>
              <span className="text-[12px] font-semibold leading-tight break-words max-w-full">{item.label}</span>
              {item.sub && (
                <span className={`text-[10px] leading-tight ${isActive ? "text-emerald-800/80" : "text-muted-foreground"}`}>
                  {item.sub}
                </span>
              )}
              {/* Indicateur : flèche pointant vers le panneau de droite */}
              {isActive && (
                <span
                  aria-hidden="true"
                  className="absolute -right-[7px] top-1/2 -translate-y-1/2 h-3 w-3 rotate-45 border-r border-t border-emerald-300 bg-emerald-100"
                />
              )}
            </button>
          );
        })}
      </nav>
      <div className="min-w-0 flex-1 overflow-y-auto overscroll-contain">{children}</div>
    </div>
  );
}

/** Applique le split-pane seulement quand `split` est vrai (sinon affiche les enfants tels quels, pleine largeur). */
export function MaybeSplit({ split, children, ...rest }: SplitPaneProps & { split: boolean }) {
  if (!split) return <>{children}</>;
  return <SplitPane {...rest}>{children}</SplitPane>;
}
