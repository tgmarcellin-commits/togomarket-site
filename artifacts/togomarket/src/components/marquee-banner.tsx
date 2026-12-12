interface MarqueeBannerProps {
  /** Texte qui défile (ex. « Le marché qui vient à vous »). */
  text: string;
  /** Nom de marque placé entre deux répétitions du texte. */
  brand?: string;
}

/**
 * Bandeau gris clair à défilement horizontal continu et sans coupure.
 * Deux groupes identiques sont placés bout à bout et la piste glisse de -50 % en boucle (voir `.tm-marquee-track`
 * dans index.css) ; le défilement est désactivé pour les personnes qui préfèrent réduire les animations.
 */
export function MarqueeBanner({ text, brand = "TogoMarket" }: MarqueeBannerProps) {
  const group = Array.from({ length: 8 }, (_, index) => (
    <span key={index} className="flex items-center">
      <span className="px-4">{text}</span>
      <span aria-hidden="true">•</span>
      <span className="px-4">{brand}</span>
      <span aria-hidden="true">•</span>
    </span>
  ));

  return (
    <div role="presentation" className="w-full overflow-hidden bg-gray-200 text-gray-600 dark:bg-muted dark:text-muted-foreground">
      <div className="tm-marquee-track flex w-max whitespace-nowrap py-2 text-xs font-bold uppercase tracking-wider sm:text-sm">
        <div aria-hidden="true" className="flex flex-shrink-0">{group}</div>
        <div aria-hidden="true" className="flex flex-shrink-0">{group}</div>
      </div>
    </div>
  );
}
