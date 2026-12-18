import { useRef, useState } from "react";
import { Loader2, Plus, X } from "lucide-react";
import { resizeImageToBlob } from "@/lib/image";
import { uploadImageFile } from "@/lib/upload";
import { useToast } from "@/hooks/use-toast";

/** Nombre maximal de photos d'un catalogue Service (la première sert de couverture). */
export const MAX_SERVICE_PHOTOS = 3;

export interface ServicePhoto {
  /** Chemin enregistré en base (envoyé à l'API). */
  path: string;
  /** Aperçu local affiché dans le formulaire. */
  preview: string;
}

interface ServicePhotosFieldProps {
  photos: ServicePhoto[];
  onChange: (photos: ServicePhoto[]) => void;
  /** Mot de passe admin / sous-admin, nécessaire à l'envoi des photos. */
  adminCode: string;
}

/** Sélecteur de photos (3 maximum) pour la création d'un service. */
export function ServicePhotosField({ photos, onChange, adminCode }: ServicePhotosFieldProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const photosRef = useRef(photos);
  photosRef.current = photos;
  const [uploading, setUploading] = useState(false);
  const { toast } = useToast();

  const handleFiles = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    e.target.value = "";
    const free = MAX_SERVICE_PHOTOS - photosRef.current.length;
    if (files.length === 0 || free <= 0) return;
    if (files.length > free) {
      toast({ title: `${MAX_SERVICE_PHOTOS} photos maximum par catalogue` });
    }
    setUploading(true);
    const added: ServicePhoto[] = [];
    for (const file of files.slice(0, free)) {
      try {
        const { blob, dataUrl } = await resizeImageToBlob(file);
        const path = await uploadImageFile(blob, file.name, { adminCode });
        added.push({ path, preview: dataUrl });
      } catch {
        toast({ title: "Échec de l'envoi de la photo", variant: "destructive" });
      }
    }
    setUploading(false);
    if (added.length > 0) {
      onChange([...photosRef.current, ...added].slice(0, MAX_SERVICE_PHOTOS));
    }
  };

  return (
    <div className="space-y-1">
      <p className="text-xs text-muted-foreground">
        📷 Photos ({photos.length}/{MAX_SERVICE_PHOTOS}) — la première est la couverture du catalogue
      </p>
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        multiple
        className="hidden"
        onChange={handleFiles}
      />
      <div className="flex gap-2 flex-wrap">
        {photos.map((photo, index) => (
          <div key={photo.path} className="relative w-16 h-16">
            <img src={photo.preview} alt={`Photo ${index + 1}`} className="w-full h-full object-cover rounded-md border" />
            {index === 0 && (
              <span className="absolute bottom-0 left-0 right-0 bg-black/60 text-white text-[9px] text-center rounded-b-md">
                Couverture
              </span>
            )}
            <button
              type="button"
              aria-label="Retirer la photo"
              className="absolute top-0.5 right-0.5 bg-black/60 text-white rounded-full w-4 h-4 flex items-center justify-center"
              onClick={() => onChange(photos.filter((p) => p.path !== photo.path))}
            >
              <X className="w-3 h-3" />
            </button>
          </div>
        ))}
        {photos.length < MAX_SERVICE_PHOTOS && (
          <button
            type="button"
            disabled={uploading}
            onClick={() => inputRef.current?.click()}
            className="w-16 h-16 border-2 border-dashed border-border rounded-md text-muted-foreground hover:bg-muted transition-colors flex items-center justify-center disabled:opacity-60"
          >
            {uploading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-5 h-5" />}
          </button>
        )}
      </div>
    </div>
  );
}
