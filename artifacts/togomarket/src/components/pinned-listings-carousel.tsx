import type { ReactNode } from "react";

interface PinnedListingsCarouselProps<T extends { id: number }> {
  /** Articles épinglés (dans l'ordre d'épinglage). */
  items: readonly T[];
  /** Affiche la carte d'un article ; `key` est unique pour chaque copie. */
  renderCard: (item: T, key: string) => ReactNode;
  /** Nom accessible de la zone (lecteurs d'écran). */
  label: string;
}

/** Nombre minimal de cartes par groupe : assure qu'un groupe est toujours plus large que l'écran (boucle sans trou). */
const MIN_CARDS_PER_GROUP = 6;
/** Secondes de défilement par carte (vitesse de rotation). */
const SECONDS_PER_CARD = 3;

/**
 * Rotation en boucle vers la gauche des articles épinglés. Les autres articles de la grille restent fixes.
 *
 * Les cartes ont exactement la largeur d'une colonne de la grille (2 sur mobile, 3 sur ordinateur) : la piste contient deux
 * groupes identiques et glisse de -50 % en boucle (voir `.tm-pinned-track` dans index.css), donc sans coupure.
 * Le défilement se met en pause au survol ou au toucher, et il est remplacé par un défilement manuel
 * pour les personnes qui préfèrent réduire les animations. Avec un seul article épinglé, il n'y a rien à faire tourner.
 */
export function PinnedListingsCarousel<T extends { id: number }>({ items, renderCard, label }: PinnedListingsCarouselProps<T>) {
  if (items.length === 0) return null;

  const cardClass =
    "flex-shrink-0 w-[calc((100cqw_-_0.75rem)/2)] sm:w-[calc((100cqw_-_1rem)/2)] lg:w-[calc((100cqw_-_3rem)/3)]";
  const gapClass = "gap-3 sm:gap-4 lg:gap-6";
  const rowClass = `mb-3 sm:mb-4 lg:mb-6`;

  if (items.length < 2) {
    return (
      <div className={`@container ${rowClass}`} role="region" aria-label={label}>
        <div className={`flex ${gapClass}`}>
          {items.map((item) => (
            <div key={item.id} className={cardClass}>
              {renderCard(item, `pinned-${item.id}`)}
            </div>
          ))}
        </div>
      </div>
    );
  }

  const repeats = Math.ceil(MIN_CARDS_PER_GROUP / items.length);
  const group = Array.from({ length: repeats }, (_, copy) => items.map((item) => ({ item, copy }))).flat();
  const durationSeconds = group.length * SECONDS_PER_CARD;

  const renderGroup = (groupIndex: number) =>
    group.map(({ item, copy }) => (
      <div key={`${groupIndex}-${copy}-${item.id}`} className={cardClass}>
        {renderCard(item, `pinned-${groupIndex}-${copy}-${item.id}`)}
      </div>
    ));

  return (
    <div className={`tm-pinned-viewport @container overflow-hidden ${rowClass}`} role="region" aria-label={label}>
      <div
        className={`tm-pinned-track flex w-max pr-3 sm:pr-4 lg:pr-6 ${gapClass}`}
        style={{ ["--tm-pinned-duration" as string]: `${durationSeconds}s` }}
      >
        {renderGroup(0)}
        {/* Second groupe identique : sert uniquement à fermer la boucle sans coupure */}
        <div aria-hidden="true" className={`flex ${gapClass}`}>
          {renderGroup(1)}
        </div>
      </div>
    </div>
  );
}
