import { useState } from "react";
import { openWhatsApp } from "@/lib/whatsapp";
import { waPhone } from "@/lib/wa";
import { resolveImageUrl, isVideoMedia, resolveMediaUrl } from "@/lib/image";
import type { Listing } from "@workspace/api-client-react";
import { useAdminDeleteListing, getGetListingsQueryKey } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { MapPin, Phone, Trash2, Clock, MessageCircle, Star, Pin, Share2, Music2 } from "lucide-react";
import { ListingReviews } from "@/components/listing-reviews";
import { useAdminPinListing } from "@workspace/api-client-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ImageViewer } from "@/components/image-viewer";
import { useSiteSettings } from "@/lib/site-settings";
import { useT } from "@/lib/i18n";
import { useToast } from "@/hooks/use-toast";
import { BuyerIdentityPrompt, loadBuyerIdentity } from "@/components/buyer-identity-prompt";
import { ChatWindow } from "@/components/chat-window";
import type { BuyerIdentity } from "@/components/buyer-identity-prompt";
import {
  storeBuyerSession,
  getBuyerSession,
  getAllBuyerSessions,
  getOrCreateBuyerKey,
  removeBuyerSession,
  BUYER_SESSION_TTL_MS,
} from "@/components/buyer-inbox";

const WHATSAPP_ICON_PATH =
  "M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z";

/** Per-listing chat session key in localStorage — keyed by vendorId+listingId, not by phone */
function chatSessionKey(vendorId: number, listingId: number) {
  return `tm_chat_${vendorId}_${listingId}`;
}
interface StoredChatSession { convId: number; buyerToken: string; expiresAt?: number }
function storeChatSession(vendorId: number, listingId: number, convId: number, buyerToken: string) {
  try {
    localStorage.setItem(chatSessionKey(vendorId, listingId), JSON.stringify({
      convId,
      buyerToken,
      expiresAt: Date.now() + BUYER_SESSION_TTL_MS,
    }));
  } catch {}
}
function loadChatSession(vendorId: number, listingId: number): StoredChatSession | null {
  try {
    const raw = localStorage.getItem(chatSessionKey(vendorId, listingId));
    if (!raw) return null;
    const stored = JSON.parse(raw) as StoredChatSession;
    const expiresAt = stored.expiresAt ?? Date.now() + BUYER_SESSION_TTL_MS;
    if (!stored.convId || !stored.buyerToken || expiresAt <= Date.now()) {
      localStorage.removeItem(chatSessionKey(vendorId, listingId));
      return null;
    }
    if (!stored.expiresAt) {
      localStorage.setItem(
        chatSessionKey(vendorId, listingId),
        JSON.stringify({ ...stored, expiresAt }),
      );
    }
    return { ...stored, expiresAt };
  } catch { return null; }
}

interface ListingCardProps {
  listing: Listing;
  isAdmin: boolean;
  adminPassword?: string;
  commissionRate: number;
  whatsappCommission: string;
  isOwn?: boolean;
  /** When provided: redirect to Messages tab instead of opening floating ChatWindow */
  onOpenInMessages?: (convId: number) => void;
  /** Ouvre directement la fiche détail (ex. lien d'article partagé /?listing=ID). */
  defaultOpen?: boolean;
}

const sectorColors: Record<string, string> = {
  AgriMarket: "bg-primary text-primary-foreground",
  Immobilier: "bg-blue-500 text-white",
  Automobile: "bg-accent text-accent-foreground",
  Divers: "bg-secondary text-secondary-foreground",
};

/**
 * Carte d'annonce de la grille (façon Marketplace) : image, prix et début du titre sur une seule ligne.
 * Toute la carte est cliquable et ouvre la fiche détail (photos, description, avis, boutons d'action).
 */
export function ListingCard({ listing, isAdmin, adminPassword, commissionRate, whatsappCommission, isOwn, onOpenInMessages, defaultOpen = false }: ListingCardProps) {
  const { lang } = useSiteSettings();
  const { toast } = useToast();
  const t = useT(lang);
  const queryClient = useQueryClient();
  const deleteMutation = useAdminDeleteListing();
  const pinMutation = useAdminPinListing();
  const [pinnedState, setPinnedState] = useState<boolean>(listing.pinned ?? false);
  const [viewerOpen, setViewerOpen] = useState(defaultOpen);
  const [viewerIndex, setViewerIndex] = useState(0);
  const [identityPromptOpen, setIdentityPromptOpen] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);
  const [conversationId, setConversationId] = useState<number | null>(null);
  const [buyerIdentity, setBuyerIdentity] = useState<BuyerIdentity | null>(null);
  const [buyerToken, setBuyerToken] = useState<string | null>(null);
  const [chatLoading, setChatLoading] = useState(false);
  const [shareLoading, setShareLoading] = useState(false);
  const [avgRating, setAvgRating] = useState<number | null>(listing.avgRating ?? null);
  const [reviewCount, setReviewCount] = useState<number>(listing.reviewCount ?? 0);

  /** La fiche détail (plein écran) est fermée pendant la discussion : l'erreur s'affiche donc en notification. */
  const notifyChatError = (message: string | null) => {
    if (message) toast({ title: message, variant: "destructive" });
  };

  const dateLocale = lang === "fr" ? "fr-FR" : "en-US";

  function formatDate(iso: string) {
    return new Intl.DateTimeFormat(dateLocale, {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    }).format(new Date(iso));
  }

  const openViewer = (index: number) => {
    setViewerIndex(index);
    setViewerOpen(true);
  };

  const handleDelete = () => {
    if (!isAdmin) return;
    let pwd = adminPassword;
    if (!pwd) {
      const entered = window.prompt("Mot de passe administrateur :");
      if (!entered) return;
      pwd = entered;
    }
    if (confirm(t.deleteListingTitle)) {
      deleteMutation.mutate(
        { data: { id: listing.id, password: pwd } },
        {
          onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: getGetListingsQueryKey() });
          },
        }
      );
    }
  };

  const handlePin = () => {
    if (!isAdmin) return;
    let pwd = adminPassword;
    if (!pwd) {
      const entered = window.prompt("Mot de passe administrateur :");
      if (!entered) return;
      pwd = entered;
    }
    pinMutation.mutate(
      { data: { id: listing.id, password: pwd } },
      {
        onSuccess: (updated) => {
          setPinnedState(updated.pinned ?? false);
          queryClient.invalidateQueries({ queryKey: getGetListingsQueryKey() });
        },
      }
    );
  };

  const handleReport = () => {
    // Lien /a/:id : sa page fournit l'aperçu WhatsApp (image, titre, prix de l'article) puis ouvre l'article
    const reportUrl = `${window.location.origin}/a/${listing.id}`;
    const message = lang === "fr"
      ? `🚨 Signalement d'article sur TogoMarket\n\nTitre: ${listing.name}\nPrix: ${new Intl.NumberFormat("fr-FR").format(listing.price)} FCFA\nLocalisation: ${listing.location}\nSecteur: ${listing.sector}\nLien: ${reportUrl}`
      : `🚨 Item report on TogoMarket\n\nTitle: ${listing.name}\nPrice: ${new Intl.NumberFormat("fr-FR").format(listing.price)} FCFA\nLocation: ${listing.location}\nSector: ${listing.sector}\nLink: ${reportUrl}`;
    openWhatsApp(`https://wa.me/${whatsappCommission}?text=${encodeURIComponent(message)}`);
  };

  /**
   * Partage de l'article sur WhatsApp : image + titre + prix + heure + lieu, avec un lien
   * sous l'image qui ouvre directement l'article sur TogoMarket (page /a/:id).
   * 1) Mobile : partage natif avec l'image en fichier (WhatsApp affiche l'image, le texte en légende).
   * 2) Repli : lien wa.me avec le même texte ; l'aperçu du lien (image, titre, prix) vient des balises OG de /a/:id.
   */
  const handleShareWhatsApp = async () => {
    if (shareLoading) return;
    setShareLoading(true);
    const shareUrl = `${window.location.origin}/a/${listing.id}`;
    const shownPrice = new Intl.NumberFormat("fr-FR").format(listing.promoPrice ?? listing.price);
    const text = [
      `🛍️ *${listing.name}*`,
      `🏷️ ${shownPrice} FCFA`,
      ...(listing.createdAt ? [`🕒 ${formatDate(listing.createdAt)}`] : []),
      `📍 ${listing.location} — ${listing.country ?? "Togo"}`,
      "",
      lang === "fr" ? "👉 Voir l'article et discuter avec le vendeur :" : "👉 View the item and chat with the seller:",
      shareUrl,
    ].join("\n");

    try {
      const firstImage = listing.images?.find((img) => !isVideoMedia(img));
      if (firstImage && typeof navigator.share === "function" && typeof navigator.canShare === "function") {
        const resp = await fetch(resolveImageUrl(firstImage));
        if (resp.ok) {
          const blob = await resp.blob();
          const ext = blob.type.includes("png") ? "png" : blob.type.includes("webp") ? "webp" : "jpg";
          const file = new File([blob], `togomarket-${listing.id}.${ext}`, { type: blob.type || "image/jpeg" });
          if (navigator.canShare({ files: [file] })) {
            await navigator.share({ files: [file], text });
            return;
          }
        }
      }
    } catch (err) {
      // L'utilisateur a fermé la fenêtre de partage : on s'arrête là.
      if (err instanceof DOMException && err.name === "AbortError") {
        setShareLoading(false);
        return;
      }
      // Autre erreur (image inaccessible, partage non supporté…) : repli wa.me ci-dessous.
    }
    try {
      openWhatsApp(`https://wa.me/?text=${encodeURIComponent(text)}`);
    } finally {
      setShareLoading(false);
    }
  };

  /** Create or resume a conversation then open it (floating window or redirect). */
  const startChat = async (identity: BuyerIdentity | null) => {
    if (chatLoading) return;
    setBuyerIdentity(identity);
    setChatLoading(true);
    notifyChatError(null);

    const vid = listing.vendorId ?? 0;
    const lid = listing.id;
    const stored = vid ? getBuyerSession(vid, lid) ?? loadChatSession(vid, lid) : null;

    try {
      const res = await fetch("/api/conversations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          vendorId: vid,
          buyerName: identity?.name,
          buyerPhone: identity?.phone,
          buyerKey: identity ? getOrCreateBuyerKey(identity) : undefined,
          conversationId: stored?.convId,
          resumeBuyerToken: stored?.buyerToken,
          knownBuyerTokens: getAllBuyerSessions()
            .filter((session) => session.vendorId === vid)
            .map((session) => session.buyerToken),
          listingTitle: listing.name,
          listingId: lid,
        }),
      });
      const payload = await res.json().catch(() => null) as {
        id?: number;
        buyerToken?: string;
        error?: string;
        message?: string;
      } | null;
      if (!res.ok || !payload?.id || !payload.buyerToken) {
        const requireBuyerIdentity = !identity && (
          payload?.error === "buyer identity required" ||
          payload?.error === "buyerKey required"
        );
        if (requireBuyerIdentity) {
          setIdentityPromptOpen(true);
          return;
        }
        const fallback = lang === "fr"
          ? "Impossible d’ouvrir la discussion. Réessayez."
          : "Unable to open the conversation. Please try again.";
        notifyChatError(payload?.message ?? fallback);
        return;
      }

      const conv = { id: payload.id, buyerToken: payload.buyerToken };
      if (vid) {
        storeBuyerSession({
          convId: conv.id,
          buyerToken: conv.buyerToken,
          vendorId: vid,
          listingId: lid,
          listingTitle: listing.name,
        });
      }
      setViewerOpen(false);
      if (onOpenInMessages) {
        onOpenInMessages(conv.id);
      } else {
        setConversationId(conv.id);
        setBuyerToken(conv.buyerToken);
        setChatOpen(true);
      }
    } catch {
      notifyChatError(lang === "fr"
        ? "La connexion a échoué. Vérifiez votre réseau puis réessayez."
        : "Connection failed. Check your network and try again.");
    } finally {
      setChatLoading(false);
    }
  };

  const handleContactVendor = () => {
    // La fiche détail (z-100) passerait devant la fenêtre d'identité et le chat : on la ferme d'abord.
    setViewerOpen(false);
    const existingIdentity = loadBuyerIdentity();
    if (existingIdentity) {
      startChat(existingIdentity);
      return;
    }

    setIdentityPromptOpen(true);
  };

  const handleIdentityConfirm = (identity: BuyerIdentity) => {
    setIdentityPromptOpen(false);
    startChat(identity);
  };

  const vendorDisplayName = listing.sector || "Vendeur";
  const listingImage = listing.images?.find((image) => !isVideoMedia(image)) ?? null;
  const firstVideo = listingImage ? null : (listing.images?.[0] ?? null);

  const priceFormatter = new Intl.NumberFormat("fr-FR");
  const shownPriceLabel = `${priceFormatter.format(listing.promoPrice ?? listing.price)} FCFA`;
  const sellerWhatsApp = waPhone(listing.phone ?? "");
  const vendorTiktok = (listing as typeof listing & { vendorTiktok?: string | null }).vendorTiktok;

  /**
   * « Discuter sur WhatsApp » : ouvre WhatsApp directement vers le numéro du vendeur, avec un message déjà rempli
   * qui précise que l'acheteur le contacte depuis TogoMarket (et à quel sujet).
   */
  const handleChatOnWhatsApp = () => {
    if (!sellerWhatsApp) return;
    const listingUrl = `${window.location.origin}/a/${listing.id}`;
    const message = lang === "fr"
      ? `Bonjour, je vous contacte depuis TogoMarket au sujet de votre article « ${listing.name} » (${shownPriceLabel}).\nLien de l'article : ${listingUrl}`
      : `Hello, I'm contacting you from TogoMarket about your item "${listing.name}" (${shownPriceLabel}).\nItem link: ${listingUrl}`;
    openWhatsApp(`https://wa.me/${sellerWhatsApp}?text=${encodeURIComponent(message)}`);
  };

  const openFromKeyboard = (event: React.KeyboardEvent) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      openViewer(0);
    }
  };

  return (
    <>
    <div
      role="button"
      tabIndex={0}
      onClick={() => openViewer(0)}
      onKeyDown={openFromKeyboard}
      aria-label={`${t.openListing} : ${listing.name}, ${shownPriceLabel}`}
      className="group block w-full min-w-0 cursor-pointer overflow-hidden rounded-xl border bg-card text-card-foreground shadow-sm transition-all hover:shadow-md active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
    >
      <div className="relative aspect-square w-full overflow-hidden bg-muted">
        {listingImage ? (
          <img
            src={resolveImageUrl(listingImage)}
            alt={listing.name}
            loading="lazy"
            decoding="async"
            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
          />
        ) : firstVideo ? (
          <video
            src={`${resolveMediaUrl(firstVideo)}#t=0.1`}
            muted
            playsInline
            preload="metadata"
            className="h-full w-full object-cover pointer-events-none"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center px-2 text-center text-xs text-muted-foreground">
            {t.noImage}
          </div>
        )}
        {/* Pseudo TikTok du vendeur : petit bandeau dans le coin, le clic ouvre son compte TikTok */}
        {vendorTiktok && (
          <a
            href={`https://www.tiktok.com/@${encodeURIComponent(vendorTiktok)}`}
            target="_blank"
            rel="noopener noreferrer"
            onClick={(e) => e.stopPropagation()}
            onKeyDown={(e) => e.stopPropagation()}
            aria-label={`@${vendorTiktok} : TikTok`}
            className="absolute left-1.5 top-1.5 z-10 flex max-w-[75%] items-center gap-1 rounded-full bg-black/55 px-2 py-0.5 text-[11px] font-semibold leading-4 text-white backdrop-blur-sm active:bg-black/75"
          >
            <Music2 className="h-3 w-3 shrink-0" />
            <span className="truncate">@{vendorTiktok}</span>
          </a>
        )}
      </div>

      <div className="min-w-0 px-2.5 py-2 sm:px-3 sm:py-2.5">
        <div className={`truncate text-sm font-bold leading-tight sm:text-base ${listing.promoPrice != null ? "text-red-600" : "text-primary"}`}>
          {shownPriceLabel}
        </div>
        <h3 className="mt-0.5 truncate text-sm font-medium leading-snug text-foreground/90" title={listing.name}>
          {listing.name}
        </h3>
      </div>
    </div>

    {viewerOpen && (
      <ImageViewer
        images={listing.images ?? []}
        startIndex={viewerIndex}
        onClose={() => setViewerOpen(false)}
        footer={
          <div className="space-y-3">
            <div>
              <h3 className="text-white font-bold text-base break-words">{listing.name}</h3>
              <div className="flex items-baseline gap-2 mt-0.5">
                {listing.promoPrice != null ? (
                  <>
                    <span className="text-red-400 font-bold text-sm">{priceFormatter.format(listing.promoPrice)} FCFA</span>
                    <span className="text-white/50 text-xs line-through">{priceFormatter.format(listing.price)} FCFA</span>
                    <span className="text-[10px] bg-red-100 text-red-700 rounded-full px-1.5 py-0.5 font-bold">PROMO</span>
                  </>
                ) : (
                  <span className="text-white font-semibold text-sm">{priceFormatter.format(listing.price)} FCFA</span>
                )}
              </div>
            </div>

            {/* Boutons d'action : WhatsApp direct vers le vendeur, messagerie TogoMarket, partage de l'annonce */}
            <div className="space-y-2">
              {sellerWhatsApp && (
                <button
                  type="button"
                  onClick={handleChatOnWhatsApp}
                  className="w-full h-11 rounded-lg bg-[#25D366] hover:bg-[#1eb355] text-white text-sm font-semibold flex items-center justify-center gap-2 shadow-sm active:scale-[0.98] transition-all"
                >
                  <svg viewBox="0 0 24 24" className="w-5 h-5 fill-white" aria-hidden="true">
                    <path d={WHATSAPP_ICON_PATH} />
                  </svg>
                  {t.chatOnWhatsApp}
                </button>
              )}
              <div className="flex gap-2">
                <Button
                  onClick={handleContactVendor}
                  disabled={chatLoading}
                  className="flex-1 min-w-0 h-11 bg-accent hover:bg-accent/90 text-accent-foreground text-sm gap-2"
                >
                  <MessageCircle className="w-4 h-4 flex-shrink-0" />
                  <span className="truncate">{chatLoading ? (lang === "fr" ? "Ouverture…" : "Opening…") : t.chatOnTogoMarket}</span>
                </Button>
                <button
                  type="button"
                  onClick={handleShareWhatsApp}
                  disabled={shareLoading}
                  title={t.shareListingHint}
                  aria-label={t.shareListingHint}
                  className="flex-shrink-0 h-11 px-4 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold flex items-center justify-center gap-1.5 shadow-sm active:scale-95 disabled:opacity-60 transition-all"
                >
                  <Share2 className="w-4 h-4" />
                  {t.shareListing}
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs text-white/70">
              <Badge className={`border-none ${sectorColors[listing.sector] || "bg-gray-500"}`}>{listing.sector}</Badge>
              {isOwn && <Badge className="border-none bg-white/90 text-foreground text-[10px] font-bold">{t.myListing}</Badge>}
              {pinnedState && (
                <span className="inline-flex items-center gap-1 text-red-300">
                  <Pin className="w-3.5 h-3.5 fill-red-300" /> Annonce épinglée
                </span>
              )}
              {avgRating != null && reviewCount > 0 && (
                <span className="inline-flex items-center gap-1">
                  <Star className="w-3.5 h-3.5 fill-yellow-400 text-yellow-400" />
                  {avgRating.toFixed(1)} · {reviewCount}
                </span>
              )}
              <span className="inline-flex items-center gap-1">
                <MapPin className="w-3.5 h-3.5 flex-shrink-0" />
                {listing.location} — {listing.country ?? "Togo"}
              </span>
              {listing.createdAt && (
                <span className="inline-flex items-center gap-1">
                  <Clock className="w-3.5 h-3.5 flex-shrink-0" />
                  {formatDate(listing.createdAt)}
                </span>
              )}
            </div>

            {listing.description && (
              <p className="text-white/80 text-xs whitespace-pre-wrap break-words">{listing.description}</p>
            )}

            <div className="text-[10px] text-red-300 font-medium uppercase tracking-wider text-center bg-red-500/15 py-1.5 rounded">
              {t.warningNoPay}
            </div>

            <button
              type="button"
              onClick={handleReport}
              className="text-[11px] font-medium text-red-300 hover:text-red-200 underline underline-offset-2"
            >
              {t.reportListing}
            </button>

            {isAdmin && (
              <div className="pt-3 border-t border-white/15 space-y-2">
                <div className="flex items-center text-sm font-medium text-white">
                  <Phone className="w-4 h-4 mr-2 text-white/60" />
                  {listing.phone || t.notSpecified}
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    variant={pinnedState ? "default" : "outline"}
                    size="sm"
                    onClick={handlePin}
                    disabled={pinMutation.isPending}
                    className={pinnedState ? "bg-red-600 hover:bg-red-700 text-white border-0 flex-1" : "flex-1 border-red-300 text-red-600 hover:bg-red-50"}
                  >
                    <Pin className={`w-4 h-4 mr-1 ${pinnedState ? "fill-white" : ""}`} />
                    {pinnedState ? "Désépingler" : "Épingler en tête"}
                  </Button>
                  <Button variant="destructive" size="sm" onClick={handleDelete} disabled={deleteMutation.isPending}>
                    <Trash2 className="w-4 h-4 mr-1" />
                    {t.delete}
                  </Button>
                </div>
              </div>
            )}

            <ListingReviews
              listingId={listing.id}
              isAdmin={isAdmin}
              adminPassword={adminPassword}
              onStatsChange={(avg, count) => { setAvgRating(avg); setReviewCount(count); }}
            />
          </div>
        }
      />
    )}

    <BuyerIdentityPrompt
      open={identityPromptOpen}
      onOpenChange={setIdentityPromptOpen}
      onConfirm={handleIdentityConfirm}
      defaultName={loadBuyerIdentity()?.name ?? ""}
      defaultPhone={loadBuyerIdentity()?.phone ?? ""}
    />

    {chatOpen && conversationId !== null && buyerIdentity && buyerToken && (
      <ChatWindow
        open={chatOpen}
        onOpenChange={setChatOpen}
        conversationId={conversationId}
        buyerIdentity={buyerIdentity}
        vendorName={vendorDisplayName}
        listingTitle={listing.name}
        listingImage={listingImage}
        auth={{ kind: "buyer", buyerToken }}
        showAssignDriver
        onConversationDeleted={() => {
          const vid = listing.vendorId ?? 0;
          if (vid) {
            try { localStorage.removeItem(`tm_chat_${vid}_${listing.id}`); } catch {}
          }
          removeBuyerSession(conversationId ?? 0);
          setConversationId(null);
          setBuyerToken(null);
          setChatOpen(false);
        }}
        onConversationUnavailable={() => {
          const vid = listing.vendorId ?? 0;
          if (vid) {
            try { localStorage.removeItem(chatSessionKey(vid, listing.id)); } catch {}
          }
          removeBuyerSession(conversationId ?? 0);
        }}
      />
    )}
    </>
  );
}
