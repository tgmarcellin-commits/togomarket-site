import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { resolveImageUrl } from "@/lib/image";
import { X, ChevronLeft, ChevronRight, ArrowLeft } from "lucide-react";

interface ImageViewerProps {
  images: string[];
  startIndex: number;
  onClose: () => void;
  /** Panneau optionnel affiché sous les photos (titre, description, avis…). */
  footer?: React.ReactNode;
  /** Affiche une flèche de retour en haut à gauche (ferme la visionneuse et revient à la page précédente). */
  showBackButton?: boolean;
  /** Cadrage de la photo : « cover » (par défaut, recadrée) ou « contain » (photo entière visible). */
  fit?: "cover" | "contain";
}

export function ImageViewer({ images, startIndex, onClose, footer, showBackButton = false, fit = "cover" }: ImageViewerProps) {
  const [current, setCurrent] = useState(startIndex);
  const touchStart = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (images.length === 0) return;
      if (e.key === "ArrowRight") setCurrent((c) => (c + 1) % images.length);
      if (e.key === "ArrowLeft") setCurrent((c) => (c - 1 + images.length) % images.length);
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [images.length, onClose]);

  const prev = () => setCurrent((c) => (c - 1 + images.length) % images.length);
  const next = () => setCurrent((c) => (c + 1) % images.length);

  // Glissement du doigt : vers la gauche = photo suivante, vers la droite = photo précédente.
  const handleTouchStart = (e: React.TouchEvent) => {
    touchStart.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
  };
  const handleTouchEnd = (e: React.TouchEvent) => {
    const start = touchStart.current;
    touchStart.current = null;
    if (!start || images.length < 2) return;
    const dx = e.changedTouches[0].clientX - start.x;
    const dy = e.changedTouches[0].clientY - start.y;
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy)) {
      if (dx < 0) next();
      else prev();
    }
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[100] bg-black/95 flex flex-col items-center justify-center pointer-events-auto"
      onClick={onClose}
    >
      {/* Flèche de retour */}
      {showBackButton && (
        <button
          aria-label="Retour"
          className="absolute top-4 left-4 text-white bg-white/10 hover:bg-white/25 rounded-full p-2 transition-colors z-10"
          onClick={onClose}
        >
          <ArrowLeft className="w-6 h-6" />
        </button>
      )}

      {/* Bouton fermer */}
      <button
        className="absolute top-4 right-4 text-white bg-white/10 hover:bg-white/25 rounded-full p-2 transition-colors z-10"
        onClick={onClose}
      >
        <X className="w-6 h-6" />
      </button>

      {/* Compteur */}
      {images.length > 1 && (
        <div className="absolute top-4 left-1/2 -translate-x-1/2 text-white/70 text-sm font-medium z-10">
          {current + 1} / {images.length}
        </div>
      )}

      {/* Image principale */}
      <div
        className={`relative w-full flex items-center justify-center px-3 sm:px-10 ${footer ? "flex-1 min-h-0 pt-12" : "h-full"}`}
        onClick={(e) => e.stopPropagation()}
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
      >
        <div className="relative w-full max-w-[1100px] aspect-[4/3] overflow-hidden rounded-xl bg-black/10 shadow-2xl">
          {images.length > 0 ? (
            <img
              src={resolveImageUrl(images[current])}
              alt={`Photo ${current + 1}`}
              draggable={false}
              className={`h-full w-full select-none ${fit === "contain" ? "object-contain" : "object-cover"}`}
            />
          ) : (
            <div className="h-full w-full flex items-center justify-center text-sm text-white/60">Aucune photo</div>
          )}
        </div>

        {/* Navigation */}
        {images.length > 1 && (
          <>
            <button
              onClick={prev}
              className="absolute left-2 text-white bg-white/10 hover:bg-white/25 rounded-full p-2.5 transition-colors"
            >
              <ChevronLeft className="w-6 h-6" />
            </button>
            <button
              onClick={next}
              className="absolute right-2 text-white bg-white/10 hover:bg-white/25 rounded-full p-2.5 transition-colors"
            >
              <ChevronRight className="w-6 h-6" />
            </button>
          </>
        )}
      </div>

      {/* Miniatures */}
      {images.length > 1 && (
        <div
          className={`flex gap-2 px-4 ${footer ? "py-2 justify-center flex-shrink-0" : "absolute bottom-4"}`}
          onClick={(e) => e.stopPropagation()}
        >
          {images.map((img, i) => (
            <button
              key={i}
              onClick={() => setCurrent(i)}
              className={`w-12 h-12 rounded-md overflow-hidden border-2 transition-all flex-shrink-0 ${
                i === current ? "border-white scale-110" : "border-white/30 opacity-60"
              }`}
            >
              <img src={resolveImageUrl(img)} alt="" className="w-full h-full object-cover" />
            </button>
          ))}
        </div>
      )}

      {/* Panneau bas : titre, description, avis… */}
      {footer && (
        <div
          className="w-full max-h-[45vh] overflow-y-auto overscroll-contain bg-black/80 border-t border-white/10 px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] flex-shrink-0 [-webkit-overflow-scrolling:touch]"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="max-w-2xl mx-auto">{footer}</div>
        </div>
      )}
    </div>,
    document.body
  );
}
