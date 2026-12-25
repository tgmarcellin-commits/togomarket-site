import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";

type Item = { id: number; ownerType: string; ownerId: number; phone: string; amount: number; toSend: number; createdAt: string; held: boolean };

const fcfa = (n: number) => `${n.toLocaleString("fr-FR")} FCFA`;
const who: Record<string, string> = { seller: "Vendeur", driver: "Livreur", buyer: "Acheteur" };

export function BlockedPayoutsPanel({ adminCode }: { adminCode: string }) {
  const [items, setItems] = useState<Item[]>([]);
  const [reachable, setReachable] = useState(true);
  const [error, setError] = useState("");
  const [current, setCurrent] = useState<Item | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [reference, setReference] = useState("");
  const [busy, setBusy] = useState(false);

  const post = useCallback(async (path: string, body: object = {}) => {
    const res = await fetch(`/api/admin/blocked-payouts/${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ password: adminCode, ...body }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || "Opération impossible");
    return data;
  }, [adminCode]);

  const load = useCallback(async () => {
    try {
      const data = await post("list");
      setItems(data.items);
      setReachable(data.fedapayReachable);
    } catch (err) {
      setError((err as Error).message);
    }
  }, [post]);

  useEffect(() => {
    void load();
    const timer = setInterval(() => void load(), 60_000);
    return () => clearInterval(timer);
  }, [load]);

  const run = async (action: "hold" | "release" | "validate", item: Item) => {
    setBusy(true);
    setError("");
    try {
      await post(action, { ticketId: item.id, reference });
      if (action === "hold") setCurrent(item);
      else setCurrent(null);
      setConfirming(false);
      setReference("");
    } catch (err) {
      setError((err as Error).message);
      setCurrent(null);
    } finally {
      setBusy(false);
      await load();
    }
  };

  return (
    <div className="border rounded-xl bg-card p-4 space-y-3">
      <div>
        <p className="font-semibold text-sm">Retraits bloqués depuis plus de 2 jours ({items.length})</p>
        <p className="text-xs text-muted-foreground">
          {reachable ? "FedaPay répond : le traitement automatique reste prioritaire." : "FedaPay est injoignable : paiement manuel possible."}
        </p>
      </div>
      {error && <p className="text-sm text-destructive">{error}</p>}
      {items.map((t) => (
        <div key={t.id} className="flex items-center justify-between gap-2 border rounded-lg px-3 py-2">
          <div className="text-sm">
            <p className="font-medium">#{t.id} · {fcfa(t.toSend)}</p>
            <p className="text-xs text-muted-foreground">
              {who[t.ownerType] ?? t.ownerType} N°{t.ownerId} · {new Date(t.createdAt).toLocaleDateString("fr-FR")}
              {t.held ? " · paiement manuel en cours" : ""}
            </p>
          </div>
          <Button size="sm" className="h-8 text-xs" disabled={busy || (reachable && !t.held)} onClick={() => void run("hold", t)}>
            Voir les détails
          </Button>
        </div>
      ))}

      <Dialog open={current !== null} onOpenChange={(open) => { if (!open) { setCurrent(null); setConfirming(false); } }}>
        <DialogContent>
          {current && (
            <>
              <DialogHeader>
                <DialogTitle>{confirming ? "Confirmer la validation" : `Retrait #${current.id}`}</DialogTitle>
                <DialogDescription>
                  {confirming
                    ? `Confirmez-vous avoir envoyé ${fcfa(current.toSend)} au ${current.phone} ? Cette action est définitive.`
                    : "Vérifiez d'abord dans FedaPay et dans votre Mobile Money que ce retrait n'a pas déjà été envoyé."}
                </DialogDescription>
              </DialogHeader>
              <div className="rounded-lg border p-3 text-sm space-y-1">
                <p>Numéro : <strong className="text-base select-all">{current.phone}</strong></p>
                <p>Montant à envoyer : <strong className="text-base">{fcfa(current.toSend)}</strong></p>
                <p className="text-xs text-muted-foreground">Demandé : {fcfa(current.amount)} (frais déduits)</p>
              </div>
              {confirming ? (
                <>
                  <Button disabled={busy} onClick={() => void run("validate", current)}>Oui, confirmer la validation</Button>
                  <Button variant="outline" disabled={busy} onClick={() => setConfirming(false)}>Retour</Button>
                </>
              ) : (
                <>
                  <Input placeholder="Référence Mobile Money (facultatif)" value={reference} onChange={(e) => setReference(e.target.value)} />
                  <Button disabled={busy} onClick={() => setConfirming(true)}>Valider le paiement</Button>
                  <Button variant="outline" disabled={busy} onClick={() => void run("release", current)}>
                    Je n'ai rien envoyé, annuler
                  </Button>
                </>
              )}
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
