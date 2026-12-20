import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ArrowLeft, ChevronLeft, ChevronRight, Play, X } from "lucide-react";
import { resolveMediaUrl } from "@/lib/image";
import { getVideoPoster } from "@/lib/video-poster";

/* ── Vignette de vidéo : image de couverture + bouton lecture ────────────── */
export function VideoTile({ video, onOpen }: { video: string; onOpen: () => void }) {
  const src = resolveMediaUrl(video);
  const [poster, setPoster] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    getVideoPoster(src).then((url) => {
      if (!cancelled) setPoster(url);
    });
    return () => {
      cancelled = true;
    };
  }, [src]);

  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label="Lire la vidéo"
      className="relative block w-full aspect-square overflow-hidden rounded-xl bg-black active:scale-[0.98] transition-transform"
    >
      {poster && <img src={poster} alt="" className="absolute inset-0 h-full w-full object-cover" />}
      <span className="absolute inset-0 flex items-center justify-center">
        <span className="flex h-12 w-12 items-center justify-center rounded-full bg-black/55 text-white">
          <Play className="ml-0.5 h-6 w-6 fill-white" />
        </span>
      </span>
    </button>
  );
}

/* ── Lecteur plein écran (même esprit que la visionneuse d'images) ───────── */
interface VideoViewerProps {
  videos: string[];
  startIndex: number;
  onClose: () => void;
}

export function VideoViewer({ videos, startIndex, onClose }: VideoViewerProps) {
  const [current, setCurrent] = useState(startIndex);
  const touchStart = useRef<{ x: number; y: number } | null>(null);

  const prev = () => setCurrent((c) => (c - 1 + videos.length) % videos.length);
  const next = () => setCurrent((c) => (c + 1) % videos.length);

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (videos.length < 2) return;
      if (e.key === "ArrowRight") setCurrent((c) => (c + 1) % videos.length);
      if (e.key === "ArrowLeft") setCurrent((c) => (c - 1 + videos.length) % videos.length);
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [videos.length, onClose]);

  // Glissement sur les bords seulement : le centre appartient aux commandes de la vidéo.
  const handleTouchStart = (e: React.TouchEvent) => {
    touchStart.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
  };
  const handleTouchEnd = (e: React.TouchEvent) => {
    const start = touchStart.current;
    touchStart.current = null;
    if (!start || videos.length < 2) return;
    const dx = e.changedTouches[0].clientX - start.x;
    const dy = e.changedTouches[0].clientY - start.y;
    if (Math.abs(dx) > 70 && Math.abs(dx) > Math.abs(dy) * 1.5) {
      if (dx < 0) next();
      else prev();
    }
  };

  return createPortal(
    <div className="fixed inset-0 z-[100] flex flex-col items-center justify-center bg-black pointer-events-auto">
      {/* Flèche de retour vers le catalogue */}
      <button
        aria-label="Retour"
        className="absolute left-4 top-4 z-10 rounded-full bg-white/10 p-2 text-white transition-colors hover:bg-white/25"
        onClick={onClose}
      >
        <ArrowLeft className="h-6 w-6" />
      </button>

      {/* Quitter */}
      <button
        aria-label="Fermer"
        className="absolute right-4 top-4 z-10 rounded-full bg-white/10 p-2 text-white transition-colors hover:bg-white/25"
        onClick={onClose}
      >
        <X className="h-6 w-6" />
      </button>

      {videos.length > 1 && (
        <span className="absolute left-1/2 top-5 z-10 -translate-x-1/2 text-sm font-medium text-white/80">
          {current + 1} / {videos.length}
        </span>
      )}

      <div
        className="relative flex h-full w-full items-center justify-center px-0 py-16"
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
      >
        <video
          key={videos[current]}
          src={resolveMediaUrl(videos[current])}
          controls
          autoPlay
          playsInline
          className="max-h-full max-w-full"
        />
        {videos.length > 1 && (
          <>
            <button
              aria-label="Vidéo précédente"
              className="absolute left-2 top-1/2 hidden -translate-y-1/2 rounded-full bg-white/10 p-2 text-white hover:bg-white/25 sm:block"
              onClick={prev}
            >
              <ChevronLeft className="h-6 w-6" />
            </button>
            <button
              aria-label="Vidéo suivante"
              className="absolute right-2 top-1/2 hidden -translate-y-1/2 rounded-full bg-white/10 p-2 text-white hover:bg-white/25 sm:block"
              onClick={next}
            >
              <ChevronRight className="h-6 w-6" />
            </button>
          </>
        )}
      </div>
    </div>,
    document.body,
  );
}
