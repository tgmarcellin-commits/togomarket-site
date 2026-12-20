import { useState, useRef, useEffect, useCallback, useMemo } from "react";
import { decodeShopToken, encodeShopToken, buildShopUrl } from "@/lib/shop-token";
import { useQueryClient } from "@tanstack/react-query";
import { useLocation } from "wouter";
import { tiktokProfileUrl } from "@/lib/tiktok";
import { LISTINGS_PAGE_SIZE, appendListingsPage } from "@/lib/listings-pagination";
import { MarketSearchBar, type MarketSearchMode } from "@/components/market-search-bar";
import { MarketFiltersSheet } from "@/components/market-filters-sheet";
import { PinnedListingsCarousel } from "@/components/pinned-listings-carousel";
import { ImageViewer } from "@/components/image-viewer";
import { VideoTile, VideoViewer } from "@/components/video-viewer";
import { SplitPane, MaybeSplit, type RailItem } from "@/components/split-pane";
import { countActiveFilters, marketFiltersKey, type MarketFilters } from "@/lib/market-filters";
import { openWhatsApp } from "@/lib/whatsapp";
import {
  useGetListings,
  getGetListingsQueryKey,
  useGetStats,
  useGetAdminSettings,
  type VendorProfile,
  type Listing,
} from "@workspace/api-client-react";
import { Search, LogIn, UserCircle2, Settings, Link2Off, MessageCircle, AlertCircle, Link2, Copy, Check, X } from "lucide-react";
import { resolveImageUrl, isVideoMedia, resolveMediaUrl } from "@/lib/image";
import { useSiteSettings } from "@/lib/site-settings";
import { useT } from "@/lib/i18n";
import { Button } from "@/components/ui/button";
import { ListingCard } from "@/components/listing-card";
import { PublishModal } from "@/components/publish-modal";
import { OrderModal } from "@/components/order-modal";
import { loadAdminSession } from "@/pages/admin-login";
import { AuthModal } from "@/components/auth-modal";
import { InstallPrompt } from "@/components/install-prompt";
import { InstallAppBanner } from "@/components/install-app-banner";
import { AdBanner } from "@/components/ad-banner";
import { BottomNav, type NavTab } from "@/components/bottom-nav";
import { EvenementielView } from "@/components/evenementiel-view";
import { DivertissementView } from "@/components/divertissement-view";
import { ServicesView } from "@/components/services-view";
import { ProfileSettingsModal } from "@/components/profile-settings-modal";
import { AiAssistant } from "@/components/ai-assistant";
import { VendorConversations } from "@/components/vendor-conversations";
import { PushActivationBanner } from "@/components/push-activation-banner";
import { VendorSystemNotifications } from "@/components/vendor-system-notifications";
import { confirmOrRepairVendorPush, supportsVendorPush } from "@/lib/vendor-push";
import {
  BuyerInbox,
  getAllBuyerSessions,
  migrateLegacySessions,
} from "@/components/buyer-inbox";
import { loadBuyerIdentity } from "@/components/buyer-identity-prompt";
import { useToast } from "@/hooks/use-toast";
import { getSocket, joinBuyerConversationRooms } from "@/lib/socket";
import { SESSION_COOKIE_PASSWORD, vendorAuthHeaders } from "@/lib/vendor-auth";

/** Secteur ouvert dans l'onglet Stand, mémorisé pour que le rafraîchissement reste sur la même page. */
const STAND_SECTOR_KEY = "tm_stand_sector";

/** Grille d'annonces façon Marketplace : 2 colonnes sur mobile (< 1024px), 3 sur ordinateur (>= 1024px). */
const LISTING_GRID_CLASS = "grid grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4 lg:gap-6";

/** Squelette de chargement aligné sur la carte compacte (image carrée + prix + titre). */
function ListingGridSkeleton() {
  return (
    <div className={LISTING_GRID_CLASS}>
      {[1, 2, 3, 4, 5, 6].map((n) => (
        <div key={n} className="rounded-xl border bg-card overflow-hidden">
          <div className="aspect-square w-full bg-muted animate-pulse" />
          <div className="px-2.5 py-2 sm:px-3 sm:py-2.5 space-y-1.5">
            <div className="h-4 bg-muted rounded w-1/2 animate-pulse" />
            <div className="h-3.5 bg-muted rounded w-4/5 animate-pulse" />
          </div>
        </div>
      ))}
    </div>
  );
}

interface VendorInSector {
  id: number;
  firstName: string;
  lastName: string;
  shopName?: string | null;
  profilePhoto?: string | null;
}

interface TourismeCatalog {
  catalogName: string;
  description: string;
  vendorName: string;
  vendorId: number | null;
  phone: string;
  images: string[];
  createdAt: string;
}

function withOccurrenceKeys<T>(
  items: T[],
  getIdentity: (item: T) => string,
): Array<{ item: T; key: string; position: number }> {
  const occurrences = new Map<string, number>();
  return items.map((item, position) => {
    const identity = getIdentity(item);
    const occurrence = occurrences.get(identity) ?? 0;
    occurrences.set(identity, occurrence + 1);
    return {
      item,
      key: `${identity}:${occurrence}`,
      position,
    };
  });
}


const CATALOG_SECTORS = [
  { label: "Tourisme", emoji: "🌴", value: "Tourisme" },
  { label: "Divers", emoji: "📦", value: "Divers" },
  { label: "Immobilier", emoji: "🏢", value: "Immobilier" },
  { label: "Automobile", emoji: "🚗", value: "Automobile" },
  { label: "Repas", emoji: "🍽️", value: "Repas" },
  { label: "AgriMarket", emoji: "🌿", value: "AgriMarket" },
] as const;

/** Colonne de secteurs du Stand (split-pane). */
const STAND_RAIL: readonly RailItem[] = CATALOG_SECTORS.map((sec) => ({ value: sec.value, label: sec.label, emoji: sec.emoji }));

export default function Home() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [, navigate] = useLocation();
  const { lang, setLang } = useSiteSettings();
  const t = useT(lang);
  const [search, setSearch] = useState("");
  const [searchInput, setSearchInput] = useState("");
  const [sector, setSector] = useState<string | undefined>(undefined);
  const [activeTab, setActiveTab] = useState<NavTab>(
    () => (sessionStorage.getItem("tm_active_tab") as NavTab | null) ?? "marketplace"
  );
  const [tabRefreshKey, setTabRefreshKey] = useState(0);
  const [shopNumber, setShopNumber] = useState<number | undefined>(undefined);
  const [shopLinkExpired, setShopLinkExpired] = useState(false);
  const [standShopLinkCopied, setStandShopLinkCopied] = useState(false);
  // Article ouvert via un lien de partage (?listing=ID, provenant de /a/ID)
  const [sharedListing, setSharedListing] = useState<Listing | null>(null);
  const [referredBy, setReferredBy] = useState<number | undefined>(undefined);
  const [catalogSector, setCatalogSector] = useState<string | null>(null);
  const standRestoreRef = useRef(false);
  const [storedStandSector] = useState<string | null>(() => {
    try {
      return sessionStorage.getItem(STAND_SECTOR_KEY);
    } catch {
      return null;
    }
  });
  const [catalogVendors, setCatalogVendors] = useState<VendorInSector[]>([]);
  const [catalogLoading, setCatalogLoading] = useState(false);
  const [catalogShopSearch, setCatalogShopSearch] = useState("");
  const [tourismeCatalogs, setTourismeCatalogs] = useState<TourismeCatalog[]>([]);
  const [tourismeCatalogsLoading, setTourismeCatalogsLoading] = useState(false);
  const [selectedTourismeCatalog, setSelectedTourismeCatalog] = useState<number | null>(null);
  // Visionneuse plein écran d'une photo du catalogue Tourisme (flèche de retour + glissement gauche/droite)
  const [tourismeViewer, setTourismeViewer] = useState<{ images: string[]; index: number } | null>(null);
  // Lecteur vidéo plein écran d'un catalogue Tourisme (flèche de retour vers le catalogue)
  const [tourismeVideoViewer, setTourismeVideoViewer] = useState<{ videos: string[]; index: number } | null>(null);
  const [shopSearchInput, setShopSearchInput] = useState("");
  // Barre de recherche universelle du Market Place : mode actif (articles / boutiques) et filtres avancés
  const [searchMode, setSearchMode] = useState<MarketSearchMode>("article");
  const [marketFilters, setMarketFilters] = useState<MarketFilters>({});
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const marketFiltersSignature = marketFiltersKey(marketFilters);

  const handleDeleteTourismeCatalog = async (catalog: TourismeCatalog) => {
    let pwd = loadAdminSession()?.code ?? "";
    if (!pwd) {
      const entered = window.prompt("Mot de passe administrateur :");
      if (!entered) return;
      pwd = entered;
    }
    const msg = lang === "fr"
      ? `Supprimer définitivement le catalogue « ${catalog.catalogName} » ?`
      : `Permanently delete catalog "${catalog.catalogName}"?`;
    if (!confirm(msg)) return;
    try {
      const res = await fetch("/api/admin/tourisme/delete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password: pwd, phone: catalog.phone, catalogName: catalog.catalogName }),
      });
      if (!res.ok) {
        alert(lang === "fr" ? "Échec de la suppression (mot de passe ou catalogue invalide)." : "Deletion failed (invalid password or catalog).");
        return;
      }
      setTourismeCatalogs((prev) => prev.filter((c) => !(c.phone === catalog.phone && c.catalogName === catalog.catalogName)));
      setSelectedTourismeCatalog(null);
    } catch {
      alert(lang === "fr" ? "Erreur réseau lors de la suppression." : "Network error during deletion.");
    }
  };

  const logoClickCount = useRef(0);
  const logoClickTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const handleLogoClick = () => {
    setActiveTab("stand");
    setSector(undefined);
    setSearch("");
    setSearchInput("");
    setCatalogSector(null);
    setCatalogVendors([]);
    setTourismeCatalogs([]);
    setSelectedTourismeCatalog(null);
    setShopNumber(undefined);

    logoClickCount.current += 1;
    if (logoClickTimer.current) clearTimeout(logoClickTimer.current);
    if (logoClickCount.current >= 4) {
      logoClickCount.current = 0;
      setQuickMode((prev) => !prev);
    } else {
      logoClickTimer.current = setTimeout(() => {
        logoClickCount.current = 0;
      }, 2000);
    }
  };

  const [isPublishModalOpen, setIsPublishModalOpen] = useState(false);
  const [isOrderModalOpen, setIsOrderModalOpen] = useState(false);
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  const [authInitialScreen, setAuthInitialScreen] = useState<"choice" | "register">("choice");
  const [isProfileModalOpen, setIsProfileModalOpen] = useState(false);
  const [quickMode, setQuickMode] = useState(false);

  const [vendor, setVendor] = useState<VendorProfile | null>(null);
  const [vendorPassword, setVendorPassword] = useState("");
  const [convsUnread, setConvsUnread] = useState(0);
  const [buyerConvsUnread, setBuyerConvsUnread] = useState(0);
  const [systemNotifsUnread, setSystemNotifsUnread] = useState(0);
  const pushNudgeCheckInFlight = useRef(false);
  const buyerUnreadRequestRef = useRef(0);
  const vendorUnreadRequestRef = useRef(0);
  const messagesUnread = convsUnread + buyerConvsUnread + systemNotifsUnread;

  // Buyer inbox state
  const [pendingConvId, setPendingConvId] = useState<number | null>(null);
  const buyerIdentity = loadBuyerIdentity();
  const activeBuyerIdentity = buyerIdentity ?? (vendor
    ? {
        name: `${vendor.firstName} ${vendor.lastName}`.trim() || vendor.shopName || "Vendeur",
        phone: vendor.phone,
      }
    : null);

  // Compte vendeur expiré : isPublished=false OU expiryDate dans le passé
  const isVendorExpired = vendor
    ? !(vendor.isPublished && (!vendor.expiryDate || new Date(vendor.expiryDate) > new Date()))
    : false;

  /** Redirect to Messages tab and auto-open a specific conversation */
  const handleOpenInMessages = useCallback((convId: number) => {
    sessionStorage.setItem("tm_active_tab", "messages");
    setActiveTab("messages");
    setPendingConvId(convId);
  }, []);

  // Deep-link depuis une notification push ──────────────────────────────────
  // Chemin 1 : app fermée → SW ouvre /?tab=messages&conv=123 → parse l'URL au montage
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const tabParam = params.get("tab");
    const convParam = params.get("conv");
    if (tabParam === "messages" && convParam) {
      const convId = parseInt(convParam, 10);
      if (!isNaN(convId)) {
        handleOpenInMessages(convId);
        // Nettoyer l'URL sans recharger la page
        window.history.replaceState({}, "", window.location.pathname);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []); // Une seule fois au montage

  // Lien d'inscription (/?signup=1), utilisé par la page publique /guide-tiktok : ouvre « Créer un compte ».
  useEffect(() => {
    const url = new URL(window.location.href);
    if (url.searchParams.get("signup") !== "1") return;
    setAuthInitialScreen("register");
    setIsAuthModalOpen(true);
    url.searchParams.delete("signup");
    window.history.replaceState({}, "", `${url.pathname}${url.search}${url.hash}`);
  }, []);

  // Chemin 2 : app déjà ouverte → SW envoie un postMessage type="open_conversation"
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    const handleSWMessage = (event: MessageEvent) => {
      if (event.data?.type === "open_conversation") {
        const convId = Number(event.data.conversationId);
        if (convId) handleOpenInMessages(convId);
      }
    };
    navigator.serviceWorker.addEventListener("message", handleSWMessage);
    return () => {
      navigator.serviceWorker.removeEventListener("message", handleSWMessage);
    };
  }, [handleOpenInMessages]);

  // ── Badge "Messages" : compter les non-lus dès l'arrivée sur la plateforme,
  //    sans attendre que l'onglet Messages soit ouvert ────────────────────────
  useEffect(() => {
    if (!vendor) {
      setConvsUnread(0);
      setSystemNotifsUnread(0);
      return;
    }
    const headers = vendorAuthHeaders(vendor.phone, vendorPassword);
    let cancelled = false;
    const fetchUnreadCounts = async () => {
      const requestSequence = ++vendorUnreadRequestRef.current;
      try {
        const [convRes, notifRes] = await Promise.all([
          fetch("/api/vendor/conversations", { headers, credentials: "include" }),
          fetch("/api/vendor/notifications", { headers, credentials: "include" }),
        ]);
        const [conversations, notifications] = await Promise.all([
          convRes.ok
            ? convRes.json() as Promise<{ vendorUnreadCount: number }[]>
            : Promise.resolve(null),
          notifRes.ok
            ? notifRes.json() as Promise<{ isRead: boolean }[]>
            : Promise.resolve(null),
        ]);
        if (cancelled || requestSequence !== vendorUnreadRequestRef.current) return;
        if (conversations) {
          setConvsUnread(
            conversations.reduce((sum, conversation) => sum + (conversation.vendorUnreadCount || 0), 0),
          );
        }
        if (notifications) {
          setSystemNotifsUnread(notifications.filter((notification) => !notification.isRead).length);
        }
      } catch {
        // silencieux : le badge se mettra à jour à la prochaine occasion
      }
    };
    // Mise à jour en temps réel quand un nouveau message arrive
    const socket = getSocket();
    socket.connect();
    const showPushNudgeIfNeeded = async (notification?: { title?: string; body?: string }) => {
      if (pushNudgeCheckInFlight.current) return;
      if (!supportsVendorPush()) return;
      const lastShownAt = Number(sessionStorage.getItem("tm_push_nudge_toast_at") ?? "0");
      if (Date.now() - lastShownAt < 24 * 60 * 60 * 1000) return;
      pushNudgeCheckInFlight.current = true;
      try {
        const active = await confirmOrRepairVendorPush({
          phone: vendor.phone,
          password: vendorPassword,
        });
        if (active) return;
        sessionStorage.setItem("tm_push_nudge_toast_at", String(Date.now()));
        toast({
          title: notification?.title ?? (lang === "fr" ? "Activez les notifications" : "Activate notifications"),
          description: notification?.body ?? (lang === "fr"
            ? "Un client vient de vous écrire. Ouvrez Messages pour activer les notifications instantanées."
            : "A customer just messaged you. Open Messages to enable instant notifications."),
        });
      } catch {
        // The persistent reminder remains available in Messages.
      } finally {
        pushNudgeCheckInFlight.current = false;
      }
    };
    const authenticate = () => {
      if (vendorPassword !== SESSION_COOKIE_PASSWORD) {
        socket.emit("auth", { phone: vendor.phone, password: vendorPassword });
      }
      fetchUnreadCounts();
    };
    authenticate();
    const handler = () => {
      fetchUnreadCounts();
      void showPushNudgeIfNeeded();
    };
    const systemNotificationHandler = (notification?: { title?: string; body?: string }) => {
      fetchUnreadCounts();
      void showPushNudgeIfNeeded(notification);
    };
    socket.on("new_message", handler);
    socket.on("messages_read", fetchUnreadCounts);
    socket.on("vendor_system_notification", systemNotificationHandler);
    socket.on("auth_ok", fetchUnreadCounts);
    socket.on("connect", authenticate);
    socket.on("reconnect", authenticate);
    return () => {
      cancelled = true;
      socket.off("new_message", handler);
      socket.off("messages_read", fetchUnreadCounts);
      socket.off("vendor_system_notification", systemNotificationHandler);
      socket.off("auth_ok", fetchUnreadCounts);
      socket.off("connect", authenticate);
      socket.off("reconnect", authenticate);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [vendor?.phone, vendorPassword, lang, toast]);

  // Keep the buyer side of the Messages badge live even before the Messages
  // tab is opened. Each browser-held token is validated independently by the API.
  useEffect(() => {
    let cancelled = false;
    const socket = getSocket();
    migrateLegacySessions();

    const fetchBuyerUnreadCounts = async () => {
      const requestSequence = ++buyerUnreadRequestRef.current;
      const sessions = getAllBuyerSessions();
      if (sessions.length === 0) {
        if (!cancelled) setBuyerConvsUnread(0);
        return;
      }

      try {
        socket.connect();
        await joinBuyerConversationRooms(socket, sessions);
        if (cancelled || requestSequence !== buyerUnreadRequestRef.current) return;

        const response = await fetch("/api/conversations/buyer-list", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ buyerTokens: sessions.map((session) => session.buyerToken) }),
        });
        if (!response.ok || cancelled || requestSequence !== buyerUnreadRequestRef.current) return;

        type BuyerUnreadConversation = {
          id: number;
          buyerToken: string;
          buyerUnreadCount: number;
        };
        type BuyerUnreadPayload =
          | BuyerUnreadConversation[]
          | { conversations: BuyerUnreadConversation[]; invalidTokens: string[] };
        const payload = await response.json() as BuyerUnreadPayload;
        const conversations = Array.isArray(payload) ? payload : payload.conversations;
        if (cancelled || requestSequence !== buyerUnreadRequestRef.current) return;

        setBuyerConvsUnread(
          conversations.reduce(
            (sum, conversation) => sum + (conversation.buyerUnreadCount || 0),
            0,
          ),
        );
      } catch {
        // The next socket event or reconnect will retry without blocking the app.
      }
    };

    const sync = () => { void fetchBuyerUnreadCounts(); };
    socket.connect();
    sync();
    socket.on("new_message", sync);
    socket.on("messages_read", sync);
    socket.on("connect", sync);
    socket.on("reconnect", sync);
    return () => {
      cancelled = true;
      socket.off("new_message", sync);
      socket.off("messages_read", sync);
      socket.off("connect", sync);
      socket.off("reconnect", sync);
    };
  }, []);

  const [page, setPage] = useState(1);
  const [loadedListings, setLoadedListings] = useState<Listing[]>([]);
  const seenDataRef = useRef<typeof pageData>(undefined);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/vendors/session", { credentials: "include" })
      .then(async (res) => {
        if (res.status === 401 || !res.ok) return null;
        return res.json() as Promise<VendorProfile>;
      })
      .then((restored) => {
        if (!cancelled && restored) {
          setVendor(restored);
          setVendorPassword(SESSION_COOKIE_PASSWORD);
        }
      })
      .catch(() => {});
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Lien de partage d'un article (?listing=ID) : ouvre directement l'article pour discuter avec le vendeur.
  // L'article reste affiché même si la page est rechargée ou si l'application vient d'être installée :
  // - le paramètre ?listing=ID reste dans l'adresse tant que l'article n'est pas fermé ;
  // - l'identifiant est aussi gardé en mémoire (30 min) car l'application installée s'ouvre sur « / » sans ce paramètre.
  useEffect(() => {
    const PENDING_KEY = "tm_pending_listing";
    const PENDING_TTL_MS = 30 * 60 * 1000;
    let listingId = Number(new URLSearchParams(window.location.search).get("listing"));
    if (Number.isInteger(listingId) && listingId > 0) {
      try { localStorage.setItem(PENDING_KEY, JSON.stringify({ id: listingId, ts: Date.now() })); } catch {}
    } else {
      listingId = 0;
      try {
        const pending = JSON.parse(localStorage.getItem(PENDING_KEY) ?? "null") as { id: number; ts: number } | null;
        if (pending && Number.isInteger(pending.id) && pending.id > 0 && Date.now() - pending.ts < PENDING_TTL_MS) {
          listingId = pending.id;
        } else if (pending) {
          localStorage.removeItem(PENDING_KEY);
        }
      } catch {}
    }
    if (!listingId) return;
    fetch(`/api/listings/${listingId}`)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error("not found"))))
      .then((item: Listing) => setSharedListing(item))
      .catch(() => {
        try { localStorage.removeItem(PENDING_KEY); } catch {}
        toast({
          title: lang === "fr" ? "Article indisponible" : "Item unavailable",
          description: lang === "fr" ? "Cet article n'existe plus ou n'est plus en ligne." : "This item no longer exists or is no longer online.",
          variant: "destructive",
        });
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /** Ferme l'article partagé et oublie le lien (adresse + mémoire) pour qu'il ne se rouvre plus. */
  const closeSharedListing = () => {
    setSharedListing(null);
    try { localStorage.removeItem("tm_pending_listing"); } catch {}
    const url = new URL(window.location.href);
    if (url.searchParams.has("listing")) {
      url.searchParams.delete("listing");
      window.history.replaceState({}, "", url.pathname + url.search + url.hash);
    }
  };

  // Échap ferme le calque de l'article partagé (la fiche détail gère son propre Échap).
  useEffect(() => {
    if (!sharedListing) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeSharedListing();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sharedListing]);

  // URL canonique (SEO) : une seule balise <link rel="canonical"> dans le <head>, mise à jour selon la vue active.
  // Évite le signalement « Page en double sans URL canonique » de Google Search Console.
  // Les liens entrants ?shopNumber=, ?shop= et ?listing= ne sont pas modifiés : seule la balise change.
  useEffect(() => {
    const CANONICAL_ORIGIN = "https://www.togomarket.site";
    const href = sharedListing?.id
      ? `${CANONICAL_ORIGIN}/?listing=${sharedListing.id}`
      : shopNumber
        ? `${CANONICAL_ORIGIN}/?shopNumber=${shopNumber}`
        : `${CANONICAL_ORIGIN}/`;
    let link =
      document.head.querySelector<HTMLLinkElement>("#canonical-link") ??
      document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    if (!link) {
      link = document.createElement("link");
      link.rel = "canonical";
      document.head.appendChild(link);
    }
    link.id = "canonical-link";
    link.href = href;
  }, [sharedListing?.id, shopNumber]);

  // Détecter le retour depuis FedaPay (?payment=success) et afficher un toast
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const paymentStatus = params.get("payment");
    if (paymentStatus) {
      if (paymentStatus === "success") {
        toast({
          title: "Paiement confirmé ✅",
          description: "Votre paiement a bien été reçu. Votre boutique/annonce est maintenant active. Reconnectez-vous pour voir les changements.",
        });
      } else if (paymentStatus === "not_approved") {
        toast({
          title: "Paiement non abouti",
          description: "Le paiement n'a pas été finalisé. Réessayez ou contactez le support.",
          variant: "destructive",
        });
      } else if (paymentStatus === "error" || paymentStatus === "verify_error") {
        toast({
          title: "Erreur de vérification",
          description: "Votre paiement a peut-être été effectué. Contactez le support WhatsApp pour confirmation.",
          variant: "destructive",
        });
      }
      // Nettoyer l'URL sans recharger la page
      const cleanUrl = window.location.pathname;
      window.history.replaceState({}, "", cleanUrl);
    }
  }, [toast]);

  // ── STAND : un rafraîchissement du navigateur ramène sur LA MÊME page (liste d'un secteur ou boutique),
  //    et non sur la grille des catalogues. La boutique est restaurée par l'URL (?shop=…), le secteur par la session.
  //    Cet effet est volontairement placé AVANT celui des liens de boutique : celui-ci doit avoir le dernier mot.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const opensShop = params.has("shop") || params.has("shopNumber");
    if ((activeTab === "stand" || opensShop) && storedStandSector && !params.has("listing")) {
      standRestoreRef.current = true; // évite que la sélection par défaut (Tourisme) n'écrase le secteur restauré
      void handleCatalogClick(storedStandSector);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    try {
      if (catalogSector) sessionStorage.setItem(STAND_SECTOR_KEY, catalogSector);
      else sessionStorage.removeItem(STAND_SECTOR_KEY);
    } catch {
      // stockage de session indisponible : on garde seulement l'état en mémoire
    }
  }, [catalogSector]);

  // Split-pane : un secteur est toujours affiché dans l'onglet Stand. Sans secteur ni boutique ouverts,
  // on active Tourisme par défaut (sauf recherche en cours, lien de boutique / d'article ou restauration de session).
  useEffect(() => {
    if (standRestoreRef.current) {
      standRestoreRef.current = false;
      return;
    }
    if (activeTab !== "stand" || catalogSector || shopNumber || search || shopLinkExpired) return;
    const params = new URLSearchParams(window.location.search);
    if (params.has("shop") || params.has("shopNumber") || params.has("listing")) return;
    void handleCatalogClick("Tourisme");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTab, catalogSector, shopNumber, search, shopLinkExpired]);

  // L'adresse reflète la boutique affichée dans l'onglet Stand (?shop=…) : rafraîchir, partager ou revenir
  // au navigateur garde la même boutique. Elle est retirée quand on quitte la boutique ou l'onglet Stand.
  const prevUrlShopRef = useRef<number | undefined>(undefined);
  useEffect(() => {
    const urlShop = activeTab === "stand" ? shopNumber : undefined;
    const previous = prevUrlShopRef.current;
    prevUrlShopRef.current = urlShop;
    if (urlShop === previous) return;
    const url = new URL(window.location.href);
    if (urlShop) {
      url.searchParams.set("shop", encodeShopToken(urlShop));
      url.searchParams.delete("shopNumber");
    } else if (previous) {
      url.searchParams.delete("shop");
      url.searchParams.delete("shopNumber");
    } else {
      return;
    }
    window.history.replaceState({}, "", `${url.pathname}${url.search}${url.hash}`);
  }, [shopNumber, activeTab]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const shopToken = params.get("shop");
    const legacyNum = params.get("shopNumber");
    // Un lien de boutique doit ouvrir l'onglet Stand (où s'affichent les articles de la boutique),
    // et non l'onglet Marketplace ouvert par défaut ou mémorisé en session.
    if (shopToken || legacyNum) {
      sessionStorage.setItem("tm_active_tab", "stand");
      setActiveTab("stand");
    }
    if (shopToken) {
      const parsed = decodeShopToken(shopToken);
      if (parsed) {
        fetch(`/api/vendors/shop-status?vendorId=${parsed.vendorId}`)
          .then((r) => r.json())
          .then((status: { active: boolean; exists: boolean }) => {
            if (status.active) {
              setShopNumber(parsed.vendorId);
            } else {
              setShopLinkExpired(true);
            }
          })
          .catch(() => {
            setShopNumber(parsed.vendorId);
          });
      } else {
        setShopLinkExpired(true);
      }
    } else if (legacyNum) {
      const id = parseInt(legacyNum, 10);
      if (!isNaN(id) && id > 0) {
        setShopNumber(id);
      }
    }

    const refParam = params.get("ref");
    if (refParam) {
      const id = parseInt(refParam, 10);
      if (!isNaN(id) && id > 0) {
        setReferredBy(id);
      }
    }
  }, []);

  const { data: pageData, isLoading, isFetching } = useGetListings(
    { search, sector, page, limit: LISTINGS_PAGE_SIZE, shopNumber },
    { query: { queryKey: getGetListingsQueryKey({ search, sector, page, limit: LISTINGS_PAGE_SIZE, shopNumber }) } }
  );

  // ── Market Place tab : liste paginée de tous les articles ──
  const [mpPage, setMpPage] = useState(1);
  const [mpListings, setMpListings] = useState<Listing[]>([]);
  const [mpHasMore, setMpHasMore] = useState(false);
  const mpSeenRef = useRef<unknown>(undefined);
  const { data: mpPageData, isLoading: mpLoading, isFetching: mpFetching } = useGetListings(
    { page: mpPage, limit: LISTINGS_PAGE_SIZE, search, ...marketFilters },
    { query: { queryKey: getGetListingsQueryKey({ page: mpPage, limit: LISTINGS_PAGE_SIZE, search, ...marketFilters }) } }
  );
  const { data: stats } = useGetStats();
  const { data: settings } = useGetAdminSettings();
  const commissionRate = settings?.commissionRate ?? 2;
  const whatsappCommission = settings?.whatsappCommission ?? "22870703131";
  const whatsappOrders = settings?.whatsappOrders ?? "22870703131";
  const whatsappValidation = settings?.whatsappValidation ?? "22870703131";

  useEffect(() => {
    setPage(1);
    setLoadedListings([]);
    seenDataRef.current = undefined;
  }, [search, sector, shopNumber]);

  useEffect(() => {
    if (!mpPageData || mpPageData === mpSeenRef.current) return;
    mpSeenRef.current = mpPageData;
    setMpHasMore(mpPageData.hasMore ?? false);
    if (mpPageData.page === 1) {
      setMpListings(mpPageData.items);
    } else {
      setMpListings((prev) => appendListingsPage(prev, mpPageData.items));
    }
  }, [mpPageData]);

  // Reset uniquement au changement de recherche ou de filtres (pas au changement d'onglet)
  useEffect(() => {
    setMpPage(1);
    setMpListings([]);
    mpSeenRef.current = undefined;
  }, [search, marketFiltersSignature]);

  // Au retour sur l'onglet marketplace : repeupler depuis le cache si données déjà disponibles
  useEffect(() => {
    if (activeTab !== "marketplace") return;
    if (mpPageData && mpSeenRef.current !== mpPageData) {
      mpSeenRef.current = mpPageData;
      setMpHasMore(mpPageData.hasMore ?? false);
      setMpListings(mpPageData.items);
    }
  }, [activeTab]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!pageData || pageData === seenDataRef.current) return;
    seenDataRef.current = pageData;
    if (pageData.page === 1) {
      setLoadedListings(pageData.items);
    } else {
      setLoadedListings((prev) => appendListingsPage(prev, pageData.items));
    }
  }, [pageData]);

  const handleLoadMore = useCallback(() => {
    setPage((p) => p + 1);
  }, []);

  const sortedListings = useMemo(() => loadedListings, [loadedListings]);

  // Nouvel appui sur « Stand » : actualise uniquement la page affichée (boutique ou liste du secteur), sans quitter cette page.
  const refreshStandPage = () => {
    window.scrollTo({ top: 0, behavior: "smooth" });
    if (shopNumber) {
      setPage(1);
      void queryClient.invalidateQueries({ queryKey: ["/api/listings"] });
    } else if (catalogSector) {
      void handleCatalogClick(catalogSector);
    }
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setSearch(searchInput.trim());
    setShopNumber(undefined);
  };

  // Recherche d'article en temps réel sur le Market Place (0,45 s après la dernière frappe) ; Entrée valide aussitôt.
  useEffect(() => {
    if (activeTab !== "marketplace") return;
    const query = searchInput.trim();
    if (query === search) return;
    const timer = setTimeout(() => setSearch(query), 450);
    return () => clearTimeout(timer);
  }, [searchInput, search, activeTab]);

  // Recherche de boutique par son numéro : ouvre la vitrine (?shop=…) comme avant.
  const handleShopSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const num = parseInt(shopSearchInput.trim(), 10);
    if (isNaN(num) || num <= 0) {
      toast({
        title: lang === "fr" ? "Entrez le numéro de la boutique (ex. 109)" : "Enter the shop number (e.g. 109)",
        variant: "destructive",
      });
      return;
    }
    setShopNumber(num);
    setCatalogSector(null);
    setCatalogVendors([]);
    setSearch("");
    setSearchInput("");
    setShopSearchInput("");
    setSearchMode("article");
    setSearchOpen(false);
    setActiveTab("stand");
  };

  // Bouton flottant de recherche : la zone de recherche remplace la bannière publicitaire en haut.
  const openSearch = () => {
    setSearchOpen(true);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  // Fermeture : retour à l'affichage normal (bannière publicitaire + tous les articles, sans recherche ni filtres).
  const closeSearch = () => {
    setSearchOpen(false);
    setFiltersOpen(false);
    setSearchInput("");
    setSearch("");
    setShopSearchInput("");
    setSearchMode("article");
    setMarketFilters({});
  };

  // Market Place : les articles épinglés tournent en boucle vers la gauche, les autres restent figés dans la grille.
  // Pendant une recherche ou avec des filtres, la liste reste stable (pas de rotation).
  const rotatePinned = !search && countActiveFilters(marketFilters) === 0;
  const pinnedMpListings = rotatePinned ? mpListings.filter((l) => l.pinned) : [];
  const fixedMpListings = rotatePinned ? mpListings.filter((l) => !l.pinned) : mpListings;
  const renderMarketCard = (listing: Listing, key: string) => (
    <ListingCard
      key={key}
      listing={listing}
      isAdmin={quickMode}
      adminPassword={quickMode ? (loadAdminSession()?.code ?? "") : ""}
      commissionRate={commissionRate}
      whatsappCommission={whatsappCommission}
      isOwn={vendor ? listing.phone === vendor.phone : false}
      onOpenInMessages={handleOpenInMessages}
    />
  );

  // Badges Articles / Boutiques : chaque mode a sa propre saisie ; en changer repart d'un affichage Market Place propre.
  const handleSearchModeChange = (mode: MarketSearchMode) => {
    setSearchMode(mode);
    if (mode === "boutique") {
      setSearchInput("");
      setSearch("");
    } else {
      setShopSearchInput("");
    }
  };

  const handleCatalogClick = async (sec: string) => {
    setCatalogSector(sec);
    setCatalogVendors([]);
    setCatalogLoading(true);
    setCatalogShopSearch("");
    setShopNumber(undefined);
    setSearch("");
    setSearchInput("");
    setSector(undefined);
    setSelectedTourismeCatalog(null);
    setTourismeCatalogs([]);

    if (sec === "Tourisme") {
      setCatalogLoading(false);
      setTourismeCatalogsLoading(true);
      try {
        const res = await fetch("/api/listings/tourisme");
        if (res.ok) {
          const data = await res.json() as TourismeCatalog[];
          setTourismeCatalogs(data);
        }
      } catch {
        // Laisse vide
      } finally {
        setTourismeCatalogsLoading(false);
      }
      return;
    }

    try {
      const res = await fetch(`/api/vendors/sector/${sec}`);
      if (res.ok) {
        const data = await res.json() as VendorInSector[];
        setCatalogVendors(data);
      }
    } catch {
      // Laisse la liste vide
    } finally {
      setCatalogLoading(false);
    }
  };

  const handleLoginSuccess = (v: VendorProfile, pwd: string) => {
    setVendor(v);
    setVendorPassword(pwd);
  };

  const handleLogout = async () => {
    try {
      await fetch("/api/vendors/logout", { method: "POST", credentials: "include" });
    } catch {
      // Clear local UI even when the network is unavailable.
    } finally {
    setVendor(null);
    setVendorPassword("");
    setConvsUnread(0);
    setSystemNotifsUnread(0);
    getSocket().disconnect();
    toast({ title: "Déconnecté", description: "À bientôt !" });
    setActiveTab("stand");
    }
  };

  const handleVendorUpdate = (updated: VendorProfile, newPassword?: string) => {
    setVendor(updated);
    const pwd = newPassword ?? vendorPassword;
    setVendorPassword(pwd);
    if (newPassword) {
      const socket = getSocket();
      socket.disconnect();
      socket.connect();
    }
  };

  return (
    <div className="min-h-[100dvh] flex flex-col bg-background pb-[72px] lg:pb-[104px]">
      <InstallPrompt suppressed={sharedListing !== null} />

      {quickMode && (
        <div className="bg-amber-500 text-white text-center py-1 text-xs font-bold uppercase tracking-widest flex items-center justify-center gap-2">
          <span>🔍 Mode Consultation — numéros visibles</span>
          <button onClick={() => setQuickMode(false)} className="ml-2 underline opacity-80 hover:opacity-100">Désactiver</button>
        </div>
      )}

      {/* Sticky Navbar */}
      <header className="sticky top-0 z-50 w-full border-b bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60 shadow-sm">
        <div className="container mx-auto px-4 h-16 flex items-center justify-between">
          <div
            className="flex items-center gap-2 cursor-pointer"
            onClick={handleLogoClick}
          >
            <img src="/logo.jpg" alt="TogoMarket" className="h-9 w-9 rounded-lg object-cover flex-shrink-0" />
            <span className="font-bold text-2xl tracking-tight">
              <span className="text-foreground">Togo</span>
              <span className="text-primary">Market</span>
            </span>
          </div>

          {/* Auth / Publish buttons */}
          <div className="flex items-center gap-1.5">
            {/* Lang toggle */}
            <button
              onClick={() => setLang(lang === "fr" ? "en" : "fr")}
              className="text-[11px] font-bold px-1.5 py-0.5 rounded-full border border-border hover:bg-muted transition-colors text-muted-foreground hover:text-foreground"
            >
              {lang === "fr" ? "EN" : "FR"}
            </button>
            {vendor ? (
              <>
                <Button
                  onClick={() => setIsPublishModalOpen(true)}
                  className="bg-primary hover:bg-primary/90 rounded-full font-semibold px-3 sm:px-5 text-sm"
                >
                  {t.publish}
                </Button>

                {/* Profile avatar → opens ProfileSettingsModal */}
                <button
                  onClick={() => setIsProfileModalOpen(true)}
                  className="relative group rounded-full border-2 border-primary/30 overflow-hidden w-9 h-9 flex-shrink-0 hover:border-primary transition-colors"
                  title="Paramètres du profil"
                >
                  {vendor.profilePhoto ? (
                    <img
                      src={resolveImageUrl(vendor.profilePhoto)}
                      alt={vendor.firstName}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full bg-muted flex items-center justify-center">
                      <UserCircle2 className="w-6 h-6 text-muted-foreground" />
                    </div>
                  )}
                  <div className="absolute inset-0 bg-black/40 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                    <Settings className="w-3.5 h-3.5 text-white" />
                  </div>
                </button>
              </>
            ) : (
              <Button
                onClick={() => setIsAuthModalOpen(true)}
                variant="outline"
                className="rounded-full font-semibold px-3 sm:px-5 gap-1.5 text-sm"
              >
                <LogIn className="w-4 h-4" />
                {t.login}
              </Button>
            )}
          </div>
        </div>
      </header>

      {/* ── STAND TAB ─────────────────────────────────────────────────── */}
      {activeTab === "stand" && (
        <>
          {/* ── CONTENU DYNAMIQUE : catalogue / liste boutiques / articles ── */}
          {shopLinkExpired ? (
            <main className="container mx-auto px-4 py-8 flex-grow">
              <div className="flex flex-col items-center justify-center py-24 text-center gap-6">
                <div className="inline-flex items-center justify-center w-16 h-16 rounded-full bg-destructive/10">
                  <Link2Off className="w-8 h-8 text-destructive" />
                </div>
                <div>
                  <h3 className="text-xl font-semibold mb-2">{t.shopExpiredTitle}</h3>
                  <p className="text-muted-foreground max-w-sm mx-auto text-sm">{t.shopExpiredMsg}</p>
                </div>
                <Button onClick={() => setShopLinkExpired(false)} className="rounded-full px-8 bg-violet-600 hover:bg-violet-700 text-white border-0">
                  {t.goToMarketplace}
                </Button>
              </div>
            </main>

          ) : !catalogSector && !shopNumber ? (
            /* ── GRILLE DES CATALOGUES (vue par défaut) ── */
            <main className={search ? "mx-auto w-full max-w-[1240px] px-4 sm:px-6 lg:px-8 py-6 flex-grow" : "flex-grow"}>
              {search ? (
                /* Résultats de recherche */
                <>
                  <div className="flex items-center gap-2 mb-4">
                    <button
                      onClick={() => { setSearch(""); setSearchInput(""); }}
                      className="text-sm text-muted-foreground hover:text-foreground flex items-center gap-1 transition-colors"
                    >
                      ← {lang === "fr" ? "Retour au catalogue" : "Back to catalogue"}
                    </button>
                    <span className="text-sm text-muted-foreground">· "{search}"</span>
                  </div>
                  {isLoading ? (
                    <ListingGridSkeleton />
                  ) : sortedListings.length > 0 ? (
                    <>
                      <div className={LISTING_GRID_CLASS}>
                        {sortedListings.map(listing => (
                          <ListingCard key={listing.id} listing={listing} isAdmin={quickMode} adminPassword={quickMode ? (loadAdminSession()?.code ?? "") : ""} commissionRate={commissionRate} whatsappCommission={whatsappCommission} isOwn={vendor ? listing.phone === vendor.phone : false} onOpenInMessages={handleOpenInMessages} />
                        ))}
                      </div>
                      {pageData?.hasMore && (
                        <div className="flex justify-center mt-10">
                          <Button variant="outline" onClick={handleLoadMore} disabled={isFetching} className="rounded-full px-8 font-semibold">
                            {isFetching ? t.loading : t.loadMore}
                          </Button>
                        </div>
                      )}
                    </>
                  ) : (
                    <div className="text-center py-20">
                      <Search className="w-10 h-10 text-muted-foreground mx-auto mb-3" />
                      <p className="text-muted-foreground">{lang === "fr" ? "Aucun résultat pour cette recherche." : "No results for this search."}</p>
                    </div>
                  )}
                </>
              ) : (
                /* Split-pane : secteurs à gauche, contenu du secteur à droite (Tourisme chargé par défaut) */
                <SplitPane items={STAND_RAIL} active="Tourisme" onSelect={handleCatalogClick} ariaLabel={lang === "fr" ? "Secteurs" : "Sectors"}>
                  <div className="grid grid-cols-2 gap-2.5 px-2.5 py-3">
                    {[1, 2, 3, 4].map((n) => (
                      <div key={n} className="rounded-2xl border bg-card aspect-[4/5] animate-pulse" />
                    ))}
                  </div>
                </SplitPane>
              )}
            </main>

          ) : catalogSector === "Tourisme" && !shopNumber ? (
            /* ── VUE CATALOGUES TOURISME ── */
            <>
              {selectedTourismeCatalog !== null && (
              <div className="sticky top-0 z-20 bg-background/95 backdrop-blur-sm border-b border-border/60 px-4 py-2.5 flex items-center gap-3">
                <button
                  onClick={() => {
                    if (selectedTourismeCatalog !== null) {
                      setSelectedTourismeCatalog(null);
                    } else {
                      setCatalogSector(null); setTourismeCatalogs([]); setSelectedTourismeCatalog(null);
                      setSector(undefined); setShopNumber(undefined);
                    }
                  }}
                  className="flex items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-foreground active:scale-95 transition-all"
                >
                  <span className="text-base">←</span>
                  <span>{selectedTourismeCatalog !== null ? (lang === "fr" ? "Retour aux catalogues" : "Back to catalogs") : (lang === "fr" ? "Retour aux secteurs" : "Back to sectors")}</span>
                </button>
                <span className="text-muted-foreground/40">|</span>
                <h2 className="text-sm font-bold flex items-center gap-1.5 truncate">
                  <span>🌴</span>
                  <span>{selectedTourismeCatalog !== null ? tourismeCatalogs[selectedTourismeCatalog]?.catalogName : "Tourisme"}</span>
                </h2>
              </div>
              )}

              <MaybeSplit split={selectedTourismeCatalog === null} items={STAND_RAIL} active="Tourisme" onSelect={handleCatalogClick} ariaLabel={lang === "fr" ? "Secteurs" : "Sectors"}>
              <main className={selectedTourismeCatalog === null ? "px-2.5 py-3" : "container mx-auto px-4 py-6 flex-grow"}>
                {selectedTourismeCatalog !== null ? (
                  /* ── GALERIE DU CATALOGUE SÉLECTIONNÉ ── */
                  (() => {
                    const catalog = tourismeCatalogs[selectedTourismeCatalog];
                    if (!catalog) return null;
                    return (
                      <div className="space-y-4">
                        {catalog.description && catalog.description !== "Catalogue Tourisme" && (
                          <p className="text-sm text-muted-foreground leading-relaxed">{catalog.description}</p>
                        )}
                        <p className="text-xs text-muted-foreground font-medium">
                          {lang === "fr" ? "Vendeur" : "Seller"} : <span className="text-foreground">{catalog.vendorName}</span>
                        </p>
                        {(() => {
                          // Photos : défilent vers la gauche. Vidéos : grille de 2 par ligne en dessous.
                          const photos = catalog.images.filter((m) => !isVideoMedia(m));
                          const videos = catalog.images.filter((m) => isVideoMedia(m));
                          if (photos.length === 0 && videos.length === 0) {
                            return (
                              <div className="text-center py-16 text-muted-foreground text-sm">
                                {lang === "fr" ? "Aucun média dans ce catalogue." : "No media in this catalog."}
                              </div>
                            );
                          }
                          return (
                            <>
                              {photos.length > 0 && (
                                <PinnedListingsCarousel
                                  items={photos.map((img, index) => ({ id: index, img }))}
                                  label={lang === "fr" ? "Photos du catalogue" : "Catalog photos"}
                                  renderCard={({ id, img }, key) => (
                                    <button
                                      key={key}
                                      type="button"
                                      onClick={() => setTourismeViewer({ images: photos, index: id })}
                                      className="block w-full"
                                    >
                                      <img
                                        src={resolveImageUrl(img)}
                                        alt={`${catalog.catalogName} ${id + 1}`}
                                        className="w-full aspect-square rounded-xl object-cover hover:opacity-90 transition-opacity"
                                      />
                                    </button>
                                  )}
                                />
                              )}
                              {videos.length > 0 && (
                                <div className="space-y-3">
                                  <h3 className="text-sm font-semibold">{lang === "fr" ? "Vidéos" : "Videos"}</h3>
                                  <div className="grid grid-cols-2 gap-3 sm:gap-4">
                                    {videos.map((video, index) => (
                                      <VideoTile
                                        key={`${index}-${video}`}
                                        video={video}
                                        onOpen={() => setTourismeVideoViewer({ videos, index })}
                                      />
                                    ))}
                                  </div>
                                </div>
                              )}
                            </>
                          );
                        })()}
                        {tourismeVideoViewer && (
                          <VideoViewer
                            videos={tourismeVideoViewer.videos}
                            startIndex={tourismeVideoViewer.index}
                            onClose={() => setTourismeVideoViewer(null)}
                          />
                        )}
                        {tourismeViewer && (
                          <ImageViewer
                            images={tourismeViewer.images}
                            startIndex={tourismeViewer.index}
                            onClose={() => setTourismeViewer(null)}
                            showBackButton
                            fit="contain"
                          />
                        )}
                      </div>
                    );
                  })()
                ) : (
                  /* ── GRILLE DES CATALOGUES ── */
                  tourismeCatalogsLoading ? (
                    <div className="grid grid-cols-2 gap-2.5">
                      {[1, 2, 3, 4].map((n) => (
                        <div key={n} className="rounded-2xl overflow-hidden border bg-card">
                          <div className="aspect-video bg-muted animate-pulse" />
                          <div className="p-3 space-y-2">
                            <div className="h-4 bg-muted rounded animate-pulse w-3/4" />
                            <div className="h-3 bg-muted rounded animate-pulse w-1/2" />
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : tourismeCatalogs.length === 0 ? (
                    <div className="text-center py-20">
                      <span className="text-5xl block mb-4">🌴</span>
                      <p className="text-muted-foreground text-sm max-w-xs mx-auto">
                        {lang === "fr" ? "Aucun catalogue Tourisme disponible pour le moment." : "No Tourisme catalog available yet."}
                      </p>
                    </div>
                  ) : (
                    <div className="grid grid-cols-2 gap-2.5">
                      {withOccurrenceKeys(
                        tourismeCatalogs,
                        (catalog) => `${catalog.phone}:${catalog.catalogName}:${catalog.createdAt}`,
                      ).map(({ item: catalog, key, position }) => (
                        <div key={key} className="relative">
                        <button
                          onClick={() => setSelectedTourismeCatalog(position)}
                          className="group w-full text-left rounded-2xl overflow-hidden border bg-card hover:border-primary/50 hover:shadow-md active:scale-95 transition-all"
                        >
                          <div className="aspect-video bg-muted relative overflow-hidden">
                            {catalog.images[0] ? (
                              isVideoMedia(catalog.images[0]) ? (
                                <div className="w-full h-full flex items-center justify-center bg-black relative">
                                  <video
                                    src={resolveMediaUrl(catalog.images[0])}
                                    className="w-full h-full object-cover"
                                    muted
                                    playsInline
                                  />
                                  {/* Play icon overlay so the user knows it's a video */}
                                  <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                                    <div className="bg-black/50 rounded-full w-10 h-10 flex items-center justify-center">
                                      <svg className="w-5 h-5 text-white ml-0.5" fill="currentColor" viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg>
                                    </div>
                                  </div>
                                </div>
                              ) : (
                                <img
                                  src={resolveImageUrl(catalog.images[0])}
                                  alt={catalog.catalogName}
                                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                                />
                              )
                            ) : (
                              <div className="w-full h-full flex items-center justify-center text-3xl">🌴</div>
                            )}
                            <div className="absolute bottom-1 right-1 bg-black/60 text-white text-[9px] font-medium px-1.5 py-0.5 rounded-full">
                              {catalog.images.length} {lang === "fr" ? "photo" : "photo"}{catalog.images.length > 1 ? "s" : ""}
                            </div>
                          </div>
                          <div className="p-3">
                            <p className="font-semibold text-sm text-foreground line-clamp-1">{catalog.catalogName}</p>
                            <p className="text-xs text-muted-foreground line-clamp-1 mt-0.5">{catalog.vendorName}</p>
                          </div>
                        </button>
                        {quickMode && (
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              handleDeleteTourismeCatalog(catalog);
                            }}
                            className="absolute top-2 left-2 z-10 bg-red-600 hover:bg-red-700 text-white text-[11px] font-bold px-2.5 py-1.5 rounded-full shadow-lg"
                          >
                            {lang === "fr" ? "Supprimer" : "Delete"}
                          </button>
                        )}
                        </div>
                      ))}
                    </div>
                  )
                )}
              </main>
              </MaybeSplit>
            </>

          ) : catalogSector && !shopNumber ? (
            /* ── LISTE DES BOUTIQUES DU SECTEUR ── */
            <SplitPane items={STAND_RAIL} active={catalogSector} onSelect={handleCatalogClick} ariaLabel={lang === "fr" ? "Secteurs" : "Sectors"}>
            <main className="px-2.5 py-3">
              {/* Barre de recherche boutique */}
              {!catalogLoading && (
                <div className="relative mb-5">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground pointer-events-none" />
                  <input
                    type="text"
                    placeholder={lang === "fr" ? "Rechercher une boutique…" : "Search a shop…"}
                    value={catalogShopSearch}
                    onChange={(e) => setCatalogShopSearch(e.target.value)}
                    className="w-full pl-9 pr-4 h-10 rounded-full border border-border bg-card text-sm focus:outline-none focus:ring-2 focus:ring-primary/40 placeholder:text-muted-foreground"
                  />
                  {catalogShopSearch && (
                    <button
                      onClick={() => setCatalogShopSearch("")}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground text-base leading-none"
                    >
                      ✕
                    </button>
                  )}
                </div>
              )}
              {catalogLoading ? (
                <div className="grid grid-cols-2 gap-2.5">
                  {[1, 2, 3, 4, 5, 6].map(n => <div key={n} className="aspect-square bg-muted rounded-2xl animate-pulse" />)}
                </div>
              ) : (() => {
                const filtered = catalogShopSearch.trim()
                  ? catalogVendors.filter(v =>
                      (v.shopName ?? "Boutique").toLowerCase().includes(catalogShopSearch.toLowerCase()) ||
                      String(v.id).includes(catalogShopSearch.trim())
                    )
                  : catalogVendors;
                return filtered.length > 0 ? (
                <div className="grid grid-cols-2 gap-2.5">
                  {filtered.map((v) => (
                    <button
                      key={v.id}
                      onClick={() => { setSector(catalogSector ?? undefined); setShopNumber(v.id); }}
                      className="group flex flex-col items-center gap-1.5 p-3 bg-card rounded-2xl border border-border hover:border-primary/50 hover:shadow-md active:scale-95 transition-all"
                    >
                      <div
                        className="w-14 h-14 rounded-full border-2 border-border group-hover:border-primary/40 transition-colors flex-shrink-0 bg-muted flex items-center justify-center"
                        style={v.profilePhoto ? {
                          backgroundImage: `url(${resolveImageUrl(v.profilePhoto)})`,
                          backgroundSize: "cover",
                          backgroundPosition: "center",
                        } : undefined}
                      >
                        {!v.profilePhoto && <UserCircle2 className="w-8 h-8 text-muted-foreground" />}
                      </div>
                      <span className="text-xs font-semibold text-foreground leading-tight text-center line-clamp-2 w-full">
                        {v.shopName || "Boutique"}
                      </span>
                      <span className="text-[10px] text-muted-foreground font-medium bg-muted/80 px-2 py-0.5 rounded-full">
                        N°{v.id}
                      </span>
                    </button>
                  ))}
                </div>
              ) : (
                <div className="text-center py-20">
                  <div className="inline-flex items-center justify-center w-16 h-16 rounded-full bg-muted mb-4">
                    <Search className="w-8 h-8 text-muted-foreground" />
                  </div>
                  <p className="text-muted-foreground text-sm max-w-xs mx-auto">
                    {catalogShopSearch.trim()
                      ? (lang === "fr" ? "Aucune boutique correspond à cette recherche." : "No shop matches this search.")
                      : (lang === "fr" ? "Aucune boutique disponible dans ce secteur pour le moment." : "No shops available in this sector yet.")}
                  </p>
                </div>
              );
              })()}
            </main>
            </SplitPane>

          ) : shopNumber ? (
            /* ── ARTICLES DE LA BOUTIQUE SÉLECTIONNÉE ── */
            <>
              <div className="sticky top-0 z-20 bg-background/95 backdrop-blur-sm border-b border-border/60 px-4 py-2.5 flex flex-wrap items-center gap-x-3 gap-y-2">
                <button
                  onClick={() => setShopNumber(undefined)}
                  className="flex items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-foreground active:scale-95 transition-all"
                >
                  <span className="text-base">←</span>
                  <span>{lang === "fr" ? "Retour aux boutiques" : "Back to shops"}</span>
                </button>
                {pageData?.vendorName && (
                  <>
                    <span className="text-muted-foreground/40">|</span>
                    <span className="text-sm font-bold truncate">{pageData.vendorName}</span>
                    <span className="flex-shrink-0 text-xs bg-primary text-primary-foreground font-bold px-2.5 py-0.5 rounded-full">N°{shopNumber}</span>
                    {/* Badge TikTok : profil officiel du vendeur, affiché seulement si un @pseudo est renseigné */}
                    {(() => {
                      const tiktokUrl = tiktokProfileUrl(pageData?.vendorTiktok);
                      if (!tiktokUrl) return null;
                      return (
                        <a
                          href={tiktokUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          title={t.tiktokBadgeTitle}
                          aria-label={`${t.tiktokBadgeTitle} : @${pageData?.vendorTiktok}`}
                          className="flex-shrink-0 inline-flex max-w-full items-center gap-1 rounded-full bg-black px-2.5 py-0.5 text-xs font-semibold text-white hover:bg-neutral-800 active:scale-95 transition-all"
                        >
                          <svg viewBox="0 0 24 24" className="w-3 h-3 fill-white flex-shrink-0" aria-hidden="true"><path d="M12.525.02c1.31-.02 2.61-.01 3.91-.02.08 1.53.63 3.09 1.75 4.17 1.12 1.11 2.7 1.62 4.24 1.79v4.03c-1.44-.05-2.89-.35-4.2-.97-.57-.26-1.1-.59-1.62-.93-.01 2.92.01 5.84-.02 8.75-.08 1.4-.54 2.79-1.35 3.94-1.31 1.92-3.58 3.17-5.91 3.21-1.43.08-2.86-.31-4.08-1.03-2.02-1.19-3.44-3.37-3.65-5.71-.02-.5-.03-1-.01-1.49.18-1.9 1.12-3.72 2.58-4.96 1.66-1.44 3.98-2.13 6.15-1.72.02 1.48-.04 2.96-.04 4.44-.99-.32-2.15-.23-3.02.37-.63.41-1.11 1.04-1.36 1.75-.21.51-.15 1.07-.14 1.61.24 1.64 1.82 3.02 3.5 2.87 1.12-.01 2.19-.66 2.77-1.61.19-.33.4-.67.41-1.06.1-1.79.06-3.57.07-5.36.01-4.03-.01-8.05.02-12.07z"/></svg>
                          <span className="truncate">@{pageData?.vendorTiktok}</span>
                        </a>
                      );
                    })()}
                    {/* Lien de la boutique (même lien que « Ma boutique »), juste après le prénom */}
                    {(() => {
                      const standShopUrl = buildShopUrl(shopNumber!);
                      const handleCopyStandShopLink = async () => {
                        try {
                          if (navigator.clipboard?.writeText) {
                            await navigator.clipboard.writeText(standShopUrl);
                          } else {
                            const ta = document.createElement("textarea");
                            ta.value = standShopUrl;
                            ta.style.position = "fixed";
                            ta.style.opacity = "0";
                            document.body.appendChild(ta);
                            ta.select();
                            document.execCommand("copy");
                            document.body.removeChild(ta);
                          }
                          setStandShopLinkCopied(true);
                          toast({ title: t.shopLinkCopied });
                          setTimeout(() => setStandShopLinkCopied(false), 2000);
                        } catch {
                          toast({ title: lang === "fr" ? "Copie impossible" : "Could not copy", variant: "destructive" });
                        }
                      };
                      return (
                        <div className="basis-full min-w-0 flex items-start gap-2 rounded-lg bg-muted px-2 py-1.5">
                          <Link2 className="w-3.5 h-3.5 mt-0.5 flex-shrink-0 text-primary" />
                          <p className="flex-1 min-w-0 text-xs text-muted-foreground font-mono break-all whitespace-normal">
                            {standShopUrl}
                          </p>
                          <button
                            type="button"
                            onClick={handleCopyStandShopLink}
                            aria-label={lang === "fr" ? "Copier le lien de la boutique" : "Copy shop link"}
                            title={lang === "fr" ? "Copier le lien" : "Copy link"}
                            className="flex-shrink-0 w-7 h-7 rounded-md bg-primary text-primary-foreground flex items-center justify-center hover:bg-primary/90 active:scale-95 transition-all"
                          >
                            {standShopLinkCopied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                          </button>
                        </div>
                      );
                    })()}
                  </>
                )}
              </div>
            <main className="mx-auto w-full max-w-[1240px] px-4 sm:px-6 lg:px-8 py-6 flex-grow">
              {isLoading ? (
                <ListingGridSkeleton />
              ) : sortedListings.length > 0 ? (
                <>
                  <div className={LISTING_GRID_CLASS}>
                    {sortedListings.map(listing => (
                      <ListingCard key={listing.id} listing={listing} isAdmin={quickMode} adminPassword={quickMode ? (loadAdminSession()?.code ?? "") : ""} commissionRate={commissionRate} whatsappCommission={whatsappCommission} isOwn={vendor ? listing.phone === vendor.phone : false} onOpenInMessages={handleOpenInMessages} />
                    ))}
                  </div>
                  {pageData?.hasMore && (
                    <div className="flex justify-center mt-10">
                      <Button variant="outline" onClick={handleLoadMore} disabled={isFetching} className="rounded-full px-8 font-semibold">
                        {isFetching ? t.loading : t.loadMore}
                      </Button>
                    </div>
                  )}
                </>
              ) : (
                <div className="text-center py-20">
                  <div className="inline-flex items-center justify-center w-16 h-16 rounded-full bg-muted mb-4">
                    <Search className="w-8 h-8 text-muted-foreground" />
                  </div>
                  <h3 className="text-xl font-semibold mb-2">
                    {pageData?.vendorName
                      ? (lang === "fr" ? `Boutique N°${shopNumber}` : `Shop #${shopNumber}`)
                      : t.noShop}
                  </h3>
                  <p className="text-muted-foreground max-w-sm mx-auto text-sm">
                    {pageData?.vendorName
                      ? (lang === "fr" ? "Cette boutique n'a pas encore d'annonces publiées." : "This shop has no published listings yet.")
                      : (lang === "fr" ? `Aucune boutique N°${shopNumber}.` : `No shop #${shopNumber}.`)}
                  </p>
                </div>
              )}
            </main>
            </>
          ) : null}

          {/* Footer */}
          <footer className="mt-auto border-t bg-card py-8">
            <div className="container mx-auto px-4 text-center space-y-3">
              <p className="text-muted-foreground text-sm">
                © 2026 TogoMarket. Tous droits réservés.
              </p>
              <button
                onClick={() => openWhatsApp(`https://wa.me/22870703131?text=${encodeURIComponent("Bonjour, je souhaite contacter l'administrateur de TogoMarket.")}`)}
                className="inline-flex items-center gap-2 bg-green-500 hover:bg-green-600 text-white text-sm font-semibold px-5 py-2.5 rounded-full transition-colors shadow-sm"
              >
                <svg viewBox="0 0 24 24" className="w-4 h-4 fill-current" xmlns="http://www.w3.org/2000/svg">
                  <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z"/>
                </svg>
                Contacter l'Administrateur
              </button>
            </div>
          </footer>
        </>
      )}

      {/* ── MARKET PLACE TAB ──────────────────────────────────────────── */}
      {activeTab === "marketplace" && (
        <>
          {searchOpen ? (
            <MarketSearchBar
              lang={lang}
              mode={searchMode}
              onModeChange={handleSearchModeChange}
              value={searchMode === "article" ? searchInput : shopSearchInput}
              onValueChange={searchMode === "article" ? setSearchInput : setShopSearchInput}
              onSubmit={searchMode === "article" ? handleSearchSubmit : handleShopSearchSubmit}
              onClear={() => {
                if (searchMode === "article") {
                  setSearchInput("");
                  setSearch("");
                } else {
                  setShopSearchInput("");
                }
              }}
              activeFilterCount={countActiveFilters(marketFilters)}
              onOpenFilters={() => setFiltersOpen(true)}
              onClose={closeSearch}
              onAbout={() => navigate("/guide-tiktok")}
            />
          ) : (
            <>
              <AdBanner />
              {/* Bouton flottant de recherche : à droite, sous la publicité, puis collé sous l'en-tête au défilement */}
              <div className="pointer-events-none sticky top-16 z-30 h-0">
                <div className="relative mx-auto w-full max-w-[1240px]">
                  <button
                    type="button"
                    onClick={openSearch}
                    aria-label={lang === "fr" ? "Rechercher" : "Search"}
                    className="pointer-events-auto absolute right-3 top-3 flex h-10 items-center gap-2 rounded-full border-[1.5px] border-primary bg-white px-4 text-sm font-semibold leading-none text-primary shadow-md transition-all hover:bg-primary/5 active:scale-95 sm:right-6 lg:right-8"
                  >
                    <Search className="h-5 w-5 flex-shrink-0" />
                    <span>{lang === "fr" ? "Rechercher" : "Search"}</span>
                  </button>
                </div>
              </div>
            </>
          )}
          <MarketFiltersSheet
            open={filtersOpen}
            onOpenChange={setFiltersOpen}
            lang={lang}
            filters={marketFilters}
            sectors={CATALOG_SECTORS.filter((item) => item.value !== "Tourisme")}
            onApply={setMarketFilters}
          />
          <main className="mx-auto w-full max-w-[1240px] px-4 sm:px-6 lg:px-8 py-6 flex-grow">
          {search ? (
            <div className="flex items-center gap-2 mb-4">
              <button
                onClick={() => { setSearch(""); setSearchInput(""); }}
                className="text-sm text-muted-foreground hover:text-foreground flex items-center gap-1 transition-colors"
              >
                ← {lang === "fr" ? "Retour aux articles" : "Back to listings"}
              </button>
              <span className="text-sm font-medium">« {search} »</span>
            </div>
          ) : (
            <h2 className="text-lg font-bold mb-5">{lang === "fr" ? "Tous les articles" : "All listings"}</h2>
          )}
          {mpLoading && mpPage === 1 ? (
            <ListingGridSkeleton />
          ) : mpListings.length > 0 ? (
            <>
              <PinnedListingsCarousel
                items={pinnedMpListings}
                renderCard={renderMarketCard}
                label={lang === "fr" ? "Articles épinglés" : "Pinned listings"}
              />
              {fixedMpListings.length > 0 && (
                <div className={LISTING_GRID_CLASS}>
                  {fixedMpListings.map((listing) => renderMarketCard(listing, String(listing.id)))}
                </div>
              )}
              {mpHasMore && (
                <div className="flex justify-center mt-10">
                  <Button
                    variant="outline"
                    onClick={() => setMpPage((p) => p + 1)}
                    disabled={mpFetching}
                    className="rounded-full px-8 font-semibold"
                  >
                    {mpFetching ? t.loading : t.loadMore}
                  </Button>
                </div>
              )}
            </>
          ) : (
            <div className="text-center py-20">
              <p className="text-muted-foreground text-sm">{t.noListings}</p>
            </div>
          )}
        </main>
        </>
      )}

      {/* ── ÉVÉNEMENTIEL TAB ─────────────────────────────────────────── */}
      {activeTab === "evenementiel" && <EvenementielView />}

      {/* ── DIVERTISSEMENT TAB ───────────────────────────────────────── */}
      {activeTab === "divertissement" && <DivertissementView />}

      {/* ── SERVICES TAB ─────────────────────────────────────────────── */}
      {activeTab === "services" && <ServicesView />}

      {/* ── ARTICLE INTROUVABLE TAB ──────────────────────────────────── */}
      {activeTab === "introuvable" && (
        <div className="flex flex-col items-center justify-center py-16 px-6 text-center flex-grow">
          <div className="w-20 h-20 rounded-full bg-secondary/10 flex items-center justify-center mb-6">
            <svg className="w-10 h-10 text-secondary" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/>
            </svg>
          </div>
          <h2 className="text-2xl font-bold mb-3">{t.introuvableTitle}</h2>
          <p className="text-muted-foreground mb-8 max-w-xs leading-relaxed">
            {t.introuvableDesc}
          </p>
          <Button
            onClick={() => setIsOrderModalOpen(true)}
            className="h-14 px-10 text-base font-bold rounded-2xl shadow-xl bg-secondary hover:bg-secondary/90 text-white"
          >
            {t.orderNow}
          </Button>
          <p className="text-xs text-muted-foreground mt-6 max-w-xs">
            {t.introuvableNote}
          </p>
        </div>
      )}

      {/* ── MESSAGES TAB ──────────────────────────────────────────────── */}
      {activeTab === "messages" && (
        <main className="container mx-auto px-4 py-6 flex-grow">
          {vendor ? (
            /* ── Onglet vendeur (+ section acheteur si identifié) ───── */
            <>
              {isVendorExpired ? (
                /* Compte expiré : boîte de réception vendeur bloquée */
                <div className="flex flex-col items-center justify-center py-16 text-center gap-4 rounded-2xl border border-destructive/20 bg-destructive/5 p-8 mb-6">
                  <AlertCircle className="w-12 h-12 text-destructive/50" />
                  <h3 className="text-base font-semibold text-foreground">
                    {lang === "fr" ? "Compte expiré" : "Account expired"}
                  </h3>
                  <p className="text-sm text-muted-foreground max-w-xs leading-relaxed">
                    {lang === "fr"
                      ? "Votre boutique est expirée. Renouvelez votre abonnement pour accéder à vos messages et recevoir des clients."
                      : "Your shop has expired. Renew your subscription to access messages and receive customers."}
                  </p>
                </div>
              ) : (
                <>
                  <PushActivationBanner
                    vendor={vendor}
                    vendorPassword={vendorPassword}
                    onActivated={() => setTabRefreshKey((key) => key + 1)}
                  />
                  <VendorSystemNotifications
                    key={tabRefreshKey}
                    vendor={vendor}
                    vendorPassword={vendorPassword}
                    onUnreadChange={setSystemNotifsUnread}
                  />
                  <VendorConversations
                    key={tabRefreshKey}
                    vendor={vendor}
                    vendorPassword={vendorPassword}
                    onUnreadChange={setConvsUnread}
                  />
                </>
              )}
              {/* ── Section acheteur : visible même si le compte vendeur est expiré ── */}
              {activeBuyerIdentity && (
                <div className="mt-8 pt-6 border-t">
                  <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-4">
                    {lang === "fr" ? "Mes achats" : "My purchases"}
                  </p>
                  <BuyerInbox
                    key={`buyer-${tabRefreshKey}`}
                    identity={activeBuyerIdentity}
                    pendingConvId={pendingConvId}
                    onClearPending={() => setPendingConvId(null)}
                  />
                </div>
              )}
            </>
          ) : buyerIdentity ? (
            /* ── Onglet acheteur identifié ──────────────────────────── */
            <BuyerInbox
              key={tabRefreshKey}
              identity={buyerIdentity}
              pendingConvId={pendingConvId}
              onClearPending={() => setPendingConvId(null)}
            />
          ) : (
            /* ── Ni vendeur ni acheteur : inviter à s'identifier ─────── */
            <div className="flex flex-col items-center justify-center py-24 text-center gap-4">
              <MessageCircle className="w-14 h-14 text-muted-foreground/40" />
              <h3 className="text-lg font-semibold">
                {lang === "fr" ? "Vos messages" : "Your messages"}
              </h3>
              <p className="text-sm text-muted-foreground max-w-xs">
                {lang === "fr"
                  ? "Cliquez sur « Discuter » sur n'importe quel article pour démarrer une conversation, ou connectez-vous à votre compte vendeur."
                  : "Tap \"Contact seller\" on any listing to start a conversation, or log in to your vendor account."}
              </p>
              <Button
                className="rounded-full px-8 mt-2"
                onClick={() => setIsAuthModalOpen(true)}
              >
                {t.login}
              </Button>
            </div>
          )}
        </main>
      )}

      {/* ── AI ASSISTANT ──────────────────────────────────────────────── */}
      <AiAssistant lang={lang} supportWhatsApp={whatsappValidation} />

      {/* ── BOTTOM NAVIGATION ─────────────────────────────────────────── */}
      <BottomNav
        activeTab={activeTab}
        onTabChange={(tab) => {
          sessionStorage.setItem("tm_active_tab", tab);
          if (tab === activeTab) {
            // Retaper l'onglet actif → rafraîchir son contenu (Stand : uniquement la page affichée)
            if (tab === "stand") refreshStandPage();
            else setTabRefreshKey((k) => k + 1);
          } else {
            setActiveTab(tab);
          }
        }}
        messagesUnread={messagesUnread}
      />

      {/* ── MODALS ────────────────────────────────────────────────────── */}
      <PublishModal
        open={isPublishModalOpen}
        onOpenChange={setIsPublishModalOpen}
        vendor={vendor}
        vendorPassword={vendorPassword}
        onNeedLogin={() => setIsAuthModalOpen(true)}
        onVendorRefresh={(updated) => {
          setVendor(updated);
        }}
      />
      <OrderModal open={isOrderModalOpen} onOpenChange={setIsOrderModalOpen} whatsappOrders={whatsappOrders} />
      {/*
        Article partagé (/?listing=ID). Volontairement SANS Dialog Radix : la fiche détail (ImageViewer) s'ouvre par-dessus
        via un portail, et le verrouillage de défilement d'un Dialog bloquait le défilement de son panneau
        (description, avis) sur mobile. Ce calque simple n'a pas ce verrou.
      */}
      {sharedListing && (
        <div
          className="fixed inset-0 z-50 flex items-start sm:items-center justify-center overflow-y-auto bg-black/80 p-3"
          role="dialog"
          aria-modal="true"
          aria-label={sharedListing.name}
          onClick={closeSharedListing}
        >
          <div className="relative w-full max-w-md space-y-3 my-auto" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              onClick={closeSharedListing}
              aria-label="Fermer"
              className="absolute -top-1 -right-1 z-30 rounded-full bg-white p-1.5 text-foreground shadow-lg"
            >
              <X className="w-4 h-4" />
            </button>
            {/* Proposé seulement si TogoMarket n'est pas déjà installée sur ce téléphone */}
            <InstallAppBanner />
            <ListingCard
              listing={sharedListing}
              isAdmin={false}
              commissionRate={commissionRate}
              whatsappCommission={whatsappCommission}
              isOwn={vendor ? sharedListing.phone === vendor.phone : false}
              onOpenInMessages={(convId) => { closeSharedListing(); handleOpenInMessages(convId); }}
              defaultOpen
            />
          </div>
        </div>
      )}

      <AuthModal
        open={isAuthModalOpen}
        onOpenChange={(open) => {
          setIsAuthModalOpen(open);
          if (!open) setAuthInitialScreen("choice");
        }}
        initialScreen={authInitialScreen}
        onLoginSuccess={handleLoginSuccess}
        referredBy={referredBy}
      />
      {vendor && (
        <ProfileSettingsModal
          open={isProfileModalOpen}
          onOpenChange={setIsProfileModalOpen}
          vendor={vendor}
          vendorPassword={vendorPassword}
          onVendorUpdate={handleVendorUpdate}
          onLogout={handleLogout}
        />
      )}
    </div>
  );
}
