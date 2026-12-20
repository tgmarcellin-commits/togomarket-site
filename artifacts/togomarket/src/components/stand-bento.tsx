/**
 * Onglet « Stand » : catégories en mise en page Bento (cartes asymétriques, dégradés pastel).
 * - Tourisme et AgriMarket : cartes pleine largeur avec médaillon illustré (SVG léger, 0 octet réseau en plus).
 * - Divers, Immobilier, Automobile, Repas : grille 2 colonnes avec icône sur disque teinté.
 * Les couleurs sont des variables CSS (--b1 / --b2 / --bd) posées sur chaque carte.
 */
import type { CSSProperties } from "react";

interface StandBentoProps {
  lang: string;
  onSelect: (sector: string) => void;
}

type Tone = { from: string; to: string; border: string };

const TONES: Record<string, Tone> = {
  // Pastels très doux, dans l'esprit des cartes de l'onglet Services
  Tourisme: { from: "#fffaf0", to: "#fdf0d6", border: "#f7e4b8" },
  Divers: { from: "#fff7f2", to: "#fbe8dc", border: "#f6d9c9" },
  Immobilier: { from: "#f5f8fc", to: "#e5edf6", border: "#d5e0ee" },
  Automobile: { from: "#fff5f3", to: "#fde3dd", border: "#f7cfc7" },
  Repas: { from: "#fffcee", to: "#fdf3d2", border: "#f7e8b9" },
  AgriMarket: { from: "#f4faed", to: "#e2f2d6", border: "#d0e9bf" },
};

const toneStyle = (key: string): CSSProperties =>
  ({
    "--b1": TONES[key].from,
    "--b2": TONES[key].to,
    "--bd": TONES[key].border,
  }) as CSSProperties;

const CARD =
  "relative overflow-hidden rounded-[22px] border text-left shadow-[0_4px_14px_-8px_rgba(60,60,40,0.2)] " +
  "bg-[linear-gradient(135deg,var(--b1),var(--b2))] border-[color:var(--bd)] " +
  "transition-transform duration-150 active:scale-[0.98] hover:shadow-[0_8px_20px_-8px_rgba(60,60,40,0.28)]";

/* ── Médaillons illustrés (SVG vectoriel, quelques centaines d'octets) ───── */
function BeachMedallion() {
  return (
    <svg viewBox="0 0 96 96" className="w-full h-full" aria-hidden="true">
      <defs>
        <clipPath id="tm-med-beach">
          <rect width="96" height="96" rx="30" />
        </clipPath>
        <linearGradient id="tm-med-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#74c0ec" />
          <stop offset="1" stopColor="#e3f3fb" />
        </linearGradient>
      </defs>
      <g clipPath="url(#tm-med-beach)">
        <rect width="96" height="96" fill="url(#tm-med-sky)" />
        <circle cx="74" cy="24" r="9" fill="#ffe08a" opacity=".95" />
        <ellipse cx="26" cy="20" rx="14" ry="5" fill="#fff" opacity=".85" />
        <rect y="52" width="96" height="16" fill="#3fb1c6" />
        <path d="M0 58q12-5 24 0t24 0t24 0t24 0V68H0z" fill="#7fd4df" />
        <path d="M0 64q34-9 96 5V96H0z" fill="#f3d79f" />
        <path d="M38 88C40 70 45 54 54 38" stroke="#8b5a2b" strokeWidth="4.5" fill="none" strokeLinecap="round" />
        <path d="M54 38C44 28 32 30 25 40c10-5 20-5 29-2z" fill="#2f9e4f" />
        <path d="M54 38C48 26 38 20 28 22c9 4 17 9 26 16z" fill="#3cb55c" />
        <path d="M54 38C58 26 68 20 78 24c-9 3-16 8-24 14z" fill="#2f9e4f" />
        <path d="M54 38C64 30 76 32 84 42c-10-5-20-5-30-4z" fill="#3cb55c" />
        <path d="M54 38C52 28 54 18 60 12c0 9-2 17-6 26z" fill="#2a8c46" />
      </g>
    </svg>
  );
}

function AgriMedallion() {
  return (
    <svg viewBox="0 0 96 96" className="w-full h-full" aria-hidden="true">
      <defs>
        <clipPath id="tm-med-agri">
          <rect width="96" height="96" rx="30" />
        </clipPath>
        <linearGradient id="tm-med-agri-bg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#f1f8e4" />
          <stop offset="1" stopColor="#c6e4aa" />
        </linearGradient>
      </defs>
      <g clipPath="url(#tm-med-agri)">
        <rect width="96" height="96" fill="url(#tm-med-agri-bg)" />
        <path d="M48 70C26 66 14 46 18 24c18 2 30 16 30 46z" fill="#4fa64a" />
        <path d="M48 70C70 66 82 46 78 24c-18 2-30 16-30 46z" fill="#6cbf5a" />
        <path d="M48 66C38 52 38 34 48 16c10 18 10 36 0 50z" fill="#3f9440" />
        <path d="M48 70C26 66 14 46 18 24" stroke="#2f7d35" strokeWidth="1.5" fill="none" opacity=".5" />
        <ellipse cx="40" cy="84" rx="20" ry="9" fill="#a9733e" transform="rotate(-18 40 84)" />
        <ellipse cx="62" cy="86" rx="9" ry="6" fill="#f3ead2" />
      </g>
    </svg>
  );
}

/* ── Carte pleine largeur (Tourisme / AgriMarket) ─────────────────────────── */
function WideCard({
  sector,
  title,
  badge,
  medallion,
  onSelect,
  reserveRight = false,
}: {
  sector: string;
  title: string;
  badge?: string;
  medallion: React.ReactNode;
  onSelect: (sector: string) => void;
  /** Laisse de la place pour le bouton flottant vert en bas à droite. */
  reserveRight?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={() => onSelect(sector)}
      style={toneStyle(sector)}
      className={`${CARD} w-full flex items-center gap-3 p-3 ${reserveRight ? "pr-16" : ""}`}
    >
      <span className="block w-16 h-16 shrink-0 rounded-[20px] overflow-hidden shadow-md ring-2 ring-white/60">
        {medallion}
      </span>
      <span className="min-w-0 flex flex-col items-start gap-1">
        {badge && (
          <span className="inline-flex items-center gap-1 rounded-full bg-white/55 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800">
            <span aria-hidden="true">🌴</span>
            {badge}
          </span>
        )}
        <span className="text-xl sm:text-2xl font-extrabold leading-tight text-slate-800 break-words">{title}</span>
      </span>
    </button>
  );
}

/* ── Carte compacte (grille 2 colonnes) ───────────────────────────────────── */
function TileCard({
  sector,
  title,
  emoji,
  onSelect,
}: {
  sector: string;
  title: string;
  emoji: string;
  onSelect: (sector: string) => void;
}) {
  return (
    <button
      type="button"
      onClick={() => onSelect(sector)}
      style={toneStyle(sector)}
      className={`${CARD} min-h-[6.75rem] flex flex-col items-center justify-center gap-1.5 p-3`}
    >
      <span className="flex w-14 h-14 items-center justify-center rounded-full bg-white/70 text-3xl leading-none shadow-sm">
        {emoji}
      </span>
      <span className="text-base font-bold text-slate-800 leading-tight text-center">{title}</span>
    </button>
  );
}

export function StandBento({ lang, onSelect }: StandBentoProps) {
  const fr = lang === "fr";
  return (
    <div className="space-y-3">
      <WideCard
        sector="Tourisme"
        title="Tourisme"
        badge={fr ? "Populaire" : "Popular"}
        medallion={<BeachMedallion />}
        onSelect={onSelect}
      />
      <div className="grid grid-cols-2 gap-3">
        <TileCard sector="Divers" title="Divers" emoji="📦" onSelect={onSelect} />
        <TileCard sector="Immobilier" title="Immobilier" emoji="🏢" onSelect={onSelect} />
        <TileCard sector="Automobile" title="Automobile" emoji="🚗" onSelect={onSelect} />
        <TileCard sector="Repas" title="Repas" emoji="🍽️" onSelect={onSelect} />
      </div>
      <WideCard sector="AgriMarket" title="AgriMarket" medallion={<AgriMedallion />} onSelect={onSelect} reserveRight />
    </div>
  );
}
