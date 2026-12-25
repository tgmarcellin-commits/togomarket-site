import { useState } from "react";
import { ChevronDown, ChevronUp, Store } from "lucide-react";

type ShopOption = { id: number; firstName: string; lastName: string; shopName: string | null };
type ShopDetails = ShopOption & {
  phone: string;
  createdAt: string;
  expiryDate: string | null;
  listings: { total: number; approved: number };
  subscriptions: Array<{ type: string; start: string; end: string | null }>;
};

const date = (value: string) => new Date(value).toLocaleDateString("fr-FR");

async function post<T>(url: string, body: object): Promise<T> {
  const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || "Chargement impossible");
  return data as T;
}

export function VendorDetailsPanel({ adminCode }: { adminCode: string }) {
  const [open, setOpen] = useState(false);
  const [shops, setShops] = useState<ShopOption[]>([]);
  const [selected, setSelected] = useState("");
  const [shop, setShop] = useState<ShopDetails | null>(null);
  const [message, setMessage] = useState("");

  const toggle = async () => {
    setOpen(!open);
    if (open) return;
    setMessage("Chargement…");
    try {
      setShops(await post<ShopOption[]>("/api/admin/boutiques/list", { password: adminCode }));
      setMessage("");
    } catch (err) {
      setMessage((err as Error).message);
    }
  };

  const select = async (value: string) => {
    setSelected(value);
    setShop(null);
    if (!value) return;
    setMessage("Chargement…");
    try {
      setShop(await post<ShopDetails>("/api/admin/boutiques/details", { password: adminCode, vendorId: Number(value) }));
      setMessage("");
    } catch (err) {
      setMessage((err as Error).message);
    }
  };

  const Chevron = open ? ChevronUp : ChevronDown;

  return (
    <div className="border rounded-xl overflow-hidden bg-card">
      <button type="button" onClick={() => void toggle()} aria-expanded={open}
        className="w-full flex items-center justify-between gap-2 px-4 py-3 text-left hover:bg-muted/40">
        <span className="flex items-center gap-2">
          <Store className="w-4 h-4 text-primary" />
          <span className="text-sm font-semibold">Détails d'une boutique</span>
        </span>
        <Chevron className="w-4 h-4 text-muted-foreground" />
      </button>
      {open && (
        <div className="px-4 pb-4 pt-3 space-y-3 border-t">
          <select value={selected} onChange={(e) => void select(e.target.value)} aria-label="Numéro de la boutique"
            className="w-full h-9 border rounded-md px-2 text-sm bg-card">
            <option value="">Choisir le numéro d'une boutique</option>
            {shops.map((s) => (
              <option key={s.id} value={s.id}>N°{s.id} : {s.shopName || `${s.firstName} ${s.lastName}`}</option>
            ))}
          </select>
          {message && <p className="text-sm text-muted-foreground">{message}</p>}
          {shop && (
            <>
              <dl className="grid grid-cols-2 gap-y-1 text-sm">
                <dt className="text-muted-foreground">Nom et prénom</dt><dd>{shop.lastName} {shop.firstName}</dd>
                <dt className="text-muted-foreground">Téléphone</dt><dd>{shop.phone}</dd>
                <dt className="text-muted-foreground">Compte créé le</dt><dd>{date(shop.createdAt)}</dd>
                <dt className="text-muted-foreground">Articles postés</dt><dd>{shop.listings.total} (dont {shop.listings.approved} approuvés)</dd>
                <dt className="text-muted-foreground">Expiration</dt><dd>{shop.expiryDate ? date(shop.expiryDate) : "Aucune"}</dd>
              </dl>
              <p className="text-sm font-semibold">Abonnements des 12 derniers mois ({shop.subscriptions.length})</p>
              {shop.subscriptions.length === 0 && <p className="text-sm text-muted-foreground">Aucun abonnement enregistré.</p>}
              {shop.subscriptions.map((s, i) => (
                <div key={i} className="border rounded-lg px-3 py-2 text-sm">
                  <p className="font-medium">{s.type}</p>
                  <p className="text-xs text-muted-foreground">Le {date(s.start)}{s.end ? `, jusqu'au ${date(s.end)}` : ""}</p>
                </div>
              ))}
            </>
          )}
        </div>
      )}
    </div>
  );
}
