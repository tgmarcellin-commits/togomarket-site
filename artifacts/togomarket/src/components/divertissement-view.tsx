import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Gamepad2 } from "lucide-react";
import { GameChallengeCard } from "@/components/game-challenge-card";
import { resolveImageUrl } from "@/lib/image";
import { useSiteSettings } from "@/lib/site-settings";

type EntertainmentLink = { id: number; name: string; url: string; icon: string | null };

async function fetchLinks(): Promise<EntertainmentLink[]> {
  const response = await fetch("/api/entertainment");
  if (!response.ok) throw new Error("Chargement impossible");
  return response.json() as Promise<EntertainmentLink[]>;
}

const TILE_COLORS = ["bg-emerald-500", "bg-blue-500", "bg-orange-500", "bg-pink-500", "bg-violet-500", "bg-teal-500", "bg-red-500", "bg-amber-500"];

/** Une icône d'application : appuyer dessus ouvre le site dans un nouvel onglet. */
function AppIcon({ link }: { link: EntertainmentLink }) {
  const [broken, setBroken] = useState(false);
  const showImage = Boolean(link.icon) && !broken;
  return (
    <a
      href={link.url}
      target="_blank"
      rel="noopener noreferrer"
      className="group flex flex-col items-center gap-1.5"
      aria-label={link.name}
      data-testid={`entertainment-link-${link.id}`}
    >
      <div className="w-16 h-16 rounded-2xl overflow-hidden border bg-card shadow-md flex items-center justify-center transition-transform group-hover:scale-105 group-active:scale-95">
        {showImage ? (
          <img
            src={resolveImageUrl(link.icon as string)}
            alt=""
            className="w-full h-full object-cover"
            loading="lazy"
            onError={() => setBroken(true)}
          />
        ) : (
          <div className={`w-full h-full flex items-center justify-center text-white text-2xl font-bold ${TILE_COLORS[link.id % TILE_COLORS.length]}`}>
            {link.name.charAt(0).toUpperCase()}
          </div>
        )}
      </div>
      <span className="text-[11px] font-medium text-center leading-tight line-clamp-2 max-w-[76px]">{link.name}</span>
    </a>
  );
}

export function DivertissementView() {
  const { lang } = useSiteSettings();
  const en = lang === "en";
  const { data, isLoading, isError } = useQuery({ queryKey: ["entertainment-links"], queryFn: fetchLinks, staleTime: 60_000 });

  return (
    <div className="container mx-auto px-4 py-6 max-w-2xl">
      <div className="flex items-center gap-2 mb-1">
        <Gamepad2 className="w-5 h-5 text-primary" aria-hidden="true" />
        <h2 className="text-xl font-bold">{en ? "Entertainment" : "Divertissement"}</h2>
      </div>
      <p className="text-sm text-muted-foreground mb-6">
        {en ? "Games and fun. Tap an icon to open it." : "Jeux et loisirs. Appuyez sur une icône pour l'ouvrir."}
      </p>

      {isLoading && <p className="text-sm text-muted-foreground">{en ? "Loading…" : "Chargement…"}</p>}
      {isError && <p className="text-sm text-destructive">{en ? "Could not load. Try again later." : "Chargement impossible. Réessayez plus tard."}</p>}

      {data && data.length === 0 && (
        <div className="flex flex-col items-center justify-center text-center py-16 text-muted-foreground">
          <Gamepad2 className="w-10 h-10 mb-3 opacity-40" aria-hidden="true" />
          <p className="text-sm">{en ? "Coming soon." : "Bientôt disponible."}</p>
        </div>
      )}

      {data && data.length > 0 && (
        <>
          <div className="grid grid-cols-4 gap-x-3 gap-y-6 justify-items-center">
            {data.map((link) => <AppIcon key={link.id} link={link} />)}
          </div>
          <p className="mt-8 text-[11px] text-center text-muted-foreground">
            {en ? "These links open websites outside TogoMarket." : "Ces liens ouvrent des sites extérieurs à TogoMarket."}
          </p>
        </>
      )}

      {/* Bloc « Divertissement · Challenge mensuel » : déplacé depuis l'onglet Services, sans modification */}
      <div className="mt-6">
        <GameChallengeCard />
      </div>
    </div>
  );
}
