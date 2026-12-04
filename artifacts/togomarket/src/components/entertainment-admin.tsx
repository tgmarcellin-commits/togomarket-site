import { useCallback, useEffect, useState } from "react";
import { ArrowDown, ArrowUp, Gamepad2, Pencil, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useToast } from "@/hooks/use-toast";
import { resolveImageUrl } from "@/lib/image";
import { uploadImageFile } from "@/lib/upload";

type AdminLink = { id: number; name: string; url: string; icon: string | null; isActive: boolean; sortOrder: number };

/** Recadre l'image en carré et la réduit à 256 px en PNG (transparence conservée) : léger et net sur un écran de téléphone. */
async function toSquarePng(file: File, size = 256): Promise<Blob> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error("Image illisible"));
      image.src = objectUrl;
    });
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Image illisible");
    const side = Math.min(img.width, img.height);
    ctx.drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, size, size);
    return await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("Conversion impossible"))), "image/png"),
    );
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export function EntertainmentAdmin({ adminCode }: { adminCode: string }) {
  const { toast } = useToast();
  const [links, setLinks] = useState<AdminLink[]>([]);
  const [loading, setLoading] = useState(true);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [name, setName] = useState("");
  const [url, setUrl] = useState("");
  const [icon, setIcon] = useState<string | null>(null);
  const [isActive, setIsActive] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);

  const call = useCallback(async (path: string, body: Record<string, unknown>) => {
    const response = await fetch(path, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ password: adminCode, ...body }),
    });
    const data = await response.json().catch(() => null) as { error?: string } | AdminLink[] | null;
    if (!response.ok) throw new Error(data && !Array.isArray(data) && data.error ? data.error : "Opération impossible.");
    return data;
  }, [adminCode]);

  const load = useCallback(async () => {
    try {
      setLinks((await call("/api/admin/entertainment/list", {})) as AdminLink[]);
    } catch (err) {
      toast({ title: "Chargement impossible", description: err instanceof Error ? err.message : undefined, variant: "destructive" });
    } finally {
      setLoading(false);
    }
  }, [call, toast]);

  useEffect(() => { void load(); }, [load]);

  const resetForm = () => {
    setEditingId(null);
    setName("");
    setUrl("");
    setIcon(null);
    setIsActive(true);
  };

  const startEdit = (link: AdminLink) => {
    setEditingId(link.id);
    setName(link.name);
    setUrl(link.url);
    setIcon(link.icon);
    setIsActive(link.isActive);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleIconFile = async (file: File | undefined) => {
    if (!file) return;
    setUploading(true);
    try {
      const png = await toSquarePng(file);
      setIcon(await uploadImageFile(png, "icon.png", { adminCode }));
    } catch (err) {
      toast({ title: "Icône non envoyée", description: err instanceof Error ? err.message : undefined, variant: "destructive" });
    } finally {
      setUploading(false);
    }
  };

  const save = async () => {
    if (!name.trim()) return toast({ title: "Donnez un nom à l'icône", variant: "destructive" });
    if (!url.trim().startsWith("https://")) return toast({ title: "Le lien doit commencer par https://", variant: "destructive" });
    setSaving(true);
    try {
      await call("/api/admin/entertainment/save", { id: editingId ?? undefined, name, url, icon, isActive });
      toast({ title: editingId ? "Icône modifiée" : "Icône ajoutée" });
      resetForm();
      await load();
    } catch (err) {
      toast({ title: "Enregistrement impossible", description: err instanceof Error ? err.message : undefined, variant: "destructive" });
    } finally {
      setSaving(false);
    }
  };

  const remove = async (link: AdminLink) => {
    if (!window.confirm(`Supprimer « ${link.name} » ?`)) return;
    try {
      await call("/api/admin/entertainment/delete", { id: link.id });
      if (editingId === link.id) resetForm();
      await load();
    } catch (err) {
      toast({ title: "Suppression impossible", description: err instanceof Error ? err.message : undefined, variant: "destructive" });
    }
  };

  const toggleActive = async (link: AdminLink) => {
    try {
      await call("/api/admin/entertainment/save", { id: link.id, name: link.name, url: link.url, icon: link.icon, isActive: !link.isActive });
      await load();
    } catch (err) {
      toast({ title: "Modification impossible", description: err instanceof Error ? err.message : undefined, variant: "destructive" });
    }
  };

  const move = async (index: number, direction: -1 | 1) => {
    const a = links[index];
    const b = links[index + direction];
    if (!a || !b) return;
    try {
      await call("/api/admin/entertainment/save", { id: a.id, name: a.name, url: a.url, icon: a.icon, isActive: a.isActive, sortOrder: b.sortOrder });
      await call("/api/admin/entertainment/save", { id: b.id, name: b.name, url: b.url, icon: b.icon, isActive: b.isActive, sortOrder: a.sortOrder });
      await load();
    } catch (err) {
      toast({ title: "Déplacement impossible", description: err instanceof Error ? err.message : undefined, variant: "destructive" });
    }
  };

  return (
    <section className="space-y-4" data-testid="entertainment-admin">
      <div>
        <h2 className="text-lg font-bold flex items-center gap-2">
          <Gamepad2 className="w-5 h-5 text-primary" aria-hidden="true" />
          Divertissement
        </h2>
        <p className="text-sm text-muted-foreground">
          Chaque icône apparaît dans l'onglet « Divertissement » de TogoMarket et ouvre le site renseigné.
        </p>
      </div>

      <div className="rounded-xl border bg-card p-4 space-y-3">
        <h3 className="text-sm font-semibold">{editingId ? "Modifier l'icône" : "Ajouter une icône"}</h3>
        <Input value={name} onChange={(e) => setName(e.target.value.slice(0, 40))} placeholder="Nom (ex : Quiz Togo)" />
        <Input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="Lien du site (ex : https://mon-jeu.vercel.app)" inputMode="url" autoCapitalize="none" />
        <div className="flex items-center gap-3">
          <div className="w-14 h-14 rounded-2xl border bg-muted overflow-hidden flex items-center justify-center flex-shrink-0">
            {icon ? <img src={resolveImageUrl(icon)} alt="" className="w-full h-full object-cover" /> : <Gamepad2 className="w-6 h-6 text-muted-foreground" aria-hidden="true" />}
          </div>
          <label className="text-sm">
            <span className="block text-xs text-muted-foreground mb-1">Icône (image PNG, carrée de préférence)</span>
            <input type="file" accept="image/png,image/jpeg,image/webp" disabled={uploading} onChange={(e) => { void handleIconFile(e.target.files?.[0]); e.target.value = ""; }} />
            {uploading && <span className="block text-xs text-muted-foreground mt-1">Envoi…</span>}
          </label>
        </div>
        <label className="flex items-center gap-2 text-sm cursor-pointer">
          <input type="checkbox" checked={isActive} onChange={(e) => setIsActive(e.target.checked)} />
          Visible par le public
        </label>
        <div className="flex gap-2">
          <Button onClick={() => void save()} disabled={saving || uploading}>{saving ? "Enregistrement…" : editingId ? "Enregistrer" : "Ajouter"}</Button>
          {editingId && <Button variant="outline" onClick={resetForm}>Annuler</Button>}
        </div>
      </div>

      <div className="space-y-2">
        {loading && <p className="text-sm text-muted-foreground">Chargement…</p>}
        {!loading && links.length === 0 && <p className="text-sm text-muted-foreground">Aucune icône pour le moment.</p>}
        {links.map((link, index) => (
          <div key={link.id} className="flex items-center gap-3 rounded-xl border bg-card p-3" data-testid={`entertainment-admin-row-${link.id}`}>
            <div className="w-12 h-12 rounded-xl border bg-muted overflow-hidden flex items-center justify-center flex-shrink-0">
              {link.icon ? <img src={resolveImageUrl(link.icon)} alt="" className="w-full h-full object-cover" /> : <Gamepad2 className="w-5 h-5 text-muted-foreground" aria-hidden="true" />}
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold truncate">{link.name}</p>
              <p className="text-[11px] text-muted-foreground truncate">{link.url}</p>
              <label className="mt-1 flex items-center gap-1.5 text-[11px] cursor-pointer">
                <input type="checkbox" checked={link.isActive} onChange={() => void toggleActive(link)} />
                {link.isActive ? "Visible" : "Masquée"}
              </label>
            </div>
            <div className="flex items-center gap-1 flex-shrink-0">
              <Button size="icon" variant="ghost" aria-label="Monter" disabled={index === 0} onClick={() => void move(index, -1)}><ArrowUp className="w-4 h-4" /></Button>
              <Button size="icon" variant="ghost" aria-label="Descendre" disabled={index === links.length - 1} onClick={() => void move(index, 1)}><ArrowDown className="w-4 h-4" /></Button>
              <Button size="icon" variant="ghost" aria-label="Modifier" onClick={() => startEdit(link)}><Pencil className="w-4 h-4" /></Button>
              <Button size="icon" variant="ghost" aria-label="Supprimer" onClick={() => void remove(link)}><Trash2 className="w-4 h-4 text-destructive" /></Button>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
