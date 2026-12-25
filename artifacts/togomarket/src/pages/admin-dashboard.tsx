import { VendorDetailsPanel } from "@/components/vendor-details-panel";
import { BlockedPayoutsPanel } from "@/components/blocked-payouts-panel";
import { useState, useEffect, useRef } from "react";
import { waPhone } from "@/lib/wa";
import { useLocation } from "wouter";
import { useQueryClient } from "@tanstack/react-query";
import {
  useGetAdminSettings,
  useUpdateAdminSettings,
  useAdminGetPendingListings,
  useAdminApproveListing,
  useAdminDeleteListing,
  useAdminPinListing,
  useAdminGetListings,
  useAdminCreateAd,
  useAdminGetAllAds,
  useAdminDeleteAd,
  useAdminPinAd,
  useAdminGetVendors,
  useAdminActivateVendor,
  useAdminDeleteVendor,
  useAdminResetVendorPassword,
  useAdminCreateEvent,
  useAdminDeleteEvent,
  useGetEvents,
  useGetAdminContactStats,
  useAdminCreateService,
  useAdminGetAllServices,
  useAdminDeleteService,
  useAdminStorageCleanup,
  getGetListingsQueryKey,
  getGetEventsQueryKey,
  getGetServicesQueryKey,
  getGetAdminSettingsQueryKey,
  type Ad,
  type AdminListingsPage,
  type VendorProfile,
  type Event as ApiEvent,
  type Service,
  type AdminContactStat,
} from "@workspace/api-client-react";
import { loadAdminSession, clearAdminSession } from "./admin-login";
import {
  loadAdminAvailableDrivers,
  loadAdminDeliveryOrders,
  type AvailableDriver,
  type DeliveryAdminOrder,
} from "./admin-delivery-api";
import { extractVideoPoster, resolveImageUrl, resizeImageToBlob, isVideoMedia, resolveMediaUrl } from "@/lib/image";
import { uploadImageFile, uploadVideoFile } from "@/lib/upload";
import { EntertainmentAdmin } from "@/components/entertainment-admin";
import { openWhatsApp } from "@/lib/whatsapp";
import { getSocket } from "@/lib/socket";
import { ImageViewer } from "@/components/image-viewer";
import { ServicePhotosField, type ServicePhoto } from "@/components/service-photos-field";
import { SmartVideo } from "@/components/smart-video";
import { InboxMessageContent } from "@/components/inbox-message-content";
import AdminDrivers from "@/pages/admin-drivers";
import { AdminDeliverySupervisor } from "@/components/delivery-components";
import { SuperadminAccountingView } from "@/components/superadmin-accounting-view";
import { DeliveryOperationsOverview } from "@/components/delivery-operations-overview";
import { WalletsPayoutMonitoring } from "@/components/wallets-payout-monitoring";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import {
  LayoutDashboard,
  Clock,
  Users,
  Megaphone,
  Calendar,
  Briefcase,
  Settings,
  LogOut,
  CheckCircle,
  Trash2,
  KeyRound,
  Plus,
  RefreshCw,
  Eye,
  EyeOff,
  Shield,
  ShieldAlert,
  Search,
  ChevronDown,
  ChevronUp,
  Phone,
  X,
  Pin,
  MapPin,
  Tag,
  Clock3,
  ExternalLink,
  MessageSquare,
  Send,
  ArrowLeft,
  Mic,
  StopCircle,
  Paperclip,
  MoreVertical,
  Pencil,
  Truck,
  BookOpen,
  Activity,
  Wallet,
  Crown,
  Gamepad2,
} from "lucide-react";

type DashTab =
  | "stats"
  | "pending"
  | "delivery"
  | "drivers"
  | "accounting"
  | "operations"
  | "wallets"
  | "entertainment"
  | "vendors"
  | "ads"
  | "events"
  | "services"
  | "settings"
  | "accounts"
  | "inbox";

interface InboxConv {
  id: number;
  vendorId: number;
  vendorFirstName: string;
  vendorLastName: string;
  vendorPhone: string;
  updatedAt: string;
  adminUnreadCount: number;
  lastMessage: string | null;
  lastFileType: string | null;
  lastSenderType: "buyer" | "vendor" | null;
}

interface InboxMessage {
  id: number;
  conversationId: number;
  senderType: string;
  content: string | null;
  fileUrl: string | null;
  fileType: string | null;
  editedAt?: string | null;
  deletedAt?: string | null;
  createdAt: string;
}

function getDeliveryAssignmentStatusLabel(status: string): string {
  const labels: Record<string, string> = {
    pending_driver_response: "En attente de réponse",
    accepted_by_driver: "Acceptée",
    refused_by_driver: "Refusée",
    expired: "Expirée",
    cancelled_by_reassignment: "Réassignée",
    cancelled_payment_timeout: "Annulée (paiement expiré)",
  };
  return labels[status] ?? status;
}

function getInboxLastMessagePreview(conv: InboxConv): string {
  if (conv.lastMessage?.trim()) return conv.lastMessage;
  if (conv.lastFileType === "image") return "Photo";
  if (conv.lastFileType === "audio") return "Message vocal";
  if (conv.lastFileType === "pdf") return "PDF";
  return conv.lastMessage ?? "Aucun message";
}

interface AdminAccount {
  id: number;
  username: string;
  role: string;
  createdAt: string;
}

interface AdminStats {
  vendors: { total: number; paid: number; admin: number };
  ads: { total: number; paid: number; admin: number };
  events: { total: number; paid: number; admin: number };
  services: { total: number; paid: number; admin: number };
  expiringSoon: Array<{ id: number; firstName: string; lastName: string; phone: string; expiryDate: string | null }>;
}

function isStatsSection(value: unknown): value is { total: number; paid: number; admin: number } {
  if (!value || typeof value !== "object") return false;
  const section = value as Record<string, unknown>;
  return ["total", "paid", "admin"].every((key) => typeof section[key] === "number");
}

function isAdminStats(value: unknown): value is AdminStats {
  if (!value || typeof value !== "object") return false;
  const data = value as Record<string, unknown>;
  return (
    isStatsSection(data.vendors) &&
    isStatsSection(data.ads) &&
    isStatsSection(data.events) &&
    isStatsSection(data.services) &&
    Array.isArray(data.expiringSoon)
  );
}

/** Thumbnail (h-20 w-20) — détecte automatiquement les vidéos.
 *  Pour les vidéos, appelle onVideoClick(resolvedUrl) au lieu de onClick. */
function AdminMediaThumb({
  path,
  onClick,
  onVideoClick,
}: {
  path: string;
  onClick?: () => void;
  onVideoClick?: (url: string) => void;
}) {
  const [isVid, setIsVid] = useState(isVideoMedia(path));
  const handleVidClick = () => onVideoClick?.(resolveMediaUrl(path));
  if (isVid) {
    return (
      <div
        className="h-20 w-20 rounded-lg flex-shrink-0 overflow-hidden bg-black relative cursor-pointer"
        onClick={handleVidClick}
      >
        <video src={resolveMediaUrl(path)} className="w-full h-full object-cover" muted playsInline />
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
          <div className="bg-black/50 rounded-full w-8 h-8 flex items-center justify-center">
            <svg className="w-4 h-4 text-white ml-0.5" fill="currentColor" viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg>
          </div>
        </div>
      </div>
    );
  }
  return (
    <img
      src={resolveImageUrl(path)}
      alt=""
      className="h-20 w-20 object-cover rounded-lg flex-shrink-0 cursor-pointer"
      onClick={onClick}
      onError={() => setIsVid(true)}
    />
  );
}

/** Slide plein-écran dans le carousel du modal — vidéo avec controls si besoin. */
function AdminMediaSlide({ path, onClick }: { path: string; onClick?: () => void }) {
  const [isVid, setIsVid] = useState(isVideoMedia(path));
  if (isVid) {
    return (
      <div className="w-full flex-shrink-0 snap-center bg-black flex items-center justify-center max-h-72 overflow-hidden">
        <video src={resolveMediaUrl(path)} controls playsInline className="w-full max-h-72 object-contain" />
      </div>
    );
  }
  return (
    <img
      src={resolveImageUrl(path)}
      alt=""
      className="w-full flex-shrink-0 snap-center object-cover max-h-72 cursor-pointer"
      onClick={onClick}
      onError={() => setIsVid(true)}
    />
  );
}

function StatCard({ label, value, sub, color }: { label: string; value: number; sub?: string; color?: string }) {
  return (
    <div className="bg-card border rounded-xl p-4 space-y-1">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className={`text-2xl font-bold ${color ?? "text-foreground"}`}>{value}</p>
      {sub && <p className="text-xs text-muted-foreground">{sub}</p>}
    </div>
  );
}

interface VipVendor {
  vendorId: number;
  firstName: string;
  lastName: string;
  shopName: string | null;
  phone: string;
  addedAt: string;
  vipUntil: string | null;
}

/** Une expiration au-delà de ce nombre de jours = boutique VIP (expiration fixée en 2099). */
const VIP_DAYS_THRESHOLD = 20000;

export default function AdminDashboard() {
  const [, navigate] = useLocation();
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const session = loadAdminSession();
  const isSuperAdmin = session?.role === "superadmin";

  useEffect(() => {
    if (!session) {
      navigate("/admin-login");
    }
  }, []);

  if (!session) return null;

  const password = session.code;

  const initialTab = (): DashTab => {
    if (!session) return "stats";
    // Restricted roles are always sent to their designated tab
    if (session.role === "admin_pub") return "ads";
    if (session.role === "admin_event") return "events";
    if (session.role === "admin_service") return "services";
    if (session.role === "admin_stats") return "stats";
    // Superadmin / full admin: restore the last tab the user was on before refresh
    const saved = sessionStorage.getItem("tm_admin_tab") as DashTab | null;
    const valid: DashTab[] = ["stats", "pending", "delivery", "drivers", "vendors", "ads", "events", "services", "settings", "accounts", "inbox"];
    if (saved && valid.includes(saved)) return saved;
    return "stats";
  };
  const [tab, setTab] = useState<DashTab>(initialTab);

  // Persist active tab so a page refresh lands on the same tab
  useEffect(() => {
    sessionStorage.setItem("tm_admin_tab", tab);
  }, [tab]);
  const [vendorSearch, setVendorSearch] = useState("");
  const [broadcastMsg, setBroadcastMsg] = useState("");
  const [broadcastLoading, setBroadcastLoading] = useState(false);
  const [broadcastResult, setBroadcastResult] = useState<{ sent: number } | "forbidden" | "error" | null>(null);

  // ── ZONE VIP (boutiques qui n'expirent plus) ─────────────────
  const [vipOpen, setVipOpen] = useState(false);
  const [vipList, setVipList] = useState<VipVendor[]>([]);
  const [vipLoading, setVipLoading] = useState(false);
  const [vipInput, setVipInput] = useState("");
  const [vipDuration, setVipDuration] = useState<"unlimited" | "1y">("unlimited");
  const [vipBusy, setVipBusy] = useState(false);

  const loadVipVendors = async () => {
    setVipLoading(true);
    try {
      const res = await fetch("/api/admin/vip-vendors/list", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      });
      if (!res.ok) throw new Error("list failed");
      setVipList((await res.json()) as VipVendor[]);
    } catch {
      toast({ title: "Impossible de charger la liste VIP", variant: "destructive" });
    } finally {
      setVipLoading(false);
    }
  };

  const handleToggleVip = () => {
    const next = !vipOpen;
    setVipOpen(next);
    if (next) loadVipVendors();
  };

  const handleAddVip = async () => {
    const vendorId = Number(vipInput.trim());
    if (!Number.isInteger(vendorId) || vendorId <= 0) {
      toast({ title: "Numéro de boutique invalide", variant: "destructive" });
      return;
    }
    setVipBusy(true);
    try {
      const res = await fetch("/api/admin/vip-vendors/add", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password, vendorId, years: vipDuration === "1y" ? 1 : null }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        toast({ title: data.error ?? "Erreur lors de l'ajout", variant: "destructive" });
        return;
      }
      toast({ title: `Boutique N°${vendorId} ajoutée à la liste VIP` });
      setVipInput("");
      await loadVipVendors();
      loadVendors();
    } catch {
      toast({ title: "Erreur lors de l'ajout", variant: "destructive" });
    } finally {
      setVipBusy(false);
    }
  };

  const handleRemoveVip = async (v: VipVendor) => {
    if (!confirm(`Retirer la boutique N°${v.vendorId} (${v.firstName} ${v.lastName}) de la liste VIP ?\n\nSon abonnement pourra de nouveau expirer.`)) return;
    setVipBusy(true);
    try {
      const res = await fetch("/api/admin/vip-vendors/remove", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password, vendorId: v.vendorId }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        toast({ title: data.error ?? "Erreur lors de la suppression", variant: "destructive" });
        return;
      }
      toast({ title: `Boutique N°${v.vendorId} retirée de la liste VIP` });
      await loadVipVendors();
      loadVendors();
    } catch {
      toast({ title: "Erreur lors de la suppression", variant: "destructive" });
    } finally {
      setVipBusy(false);
    }
  };
  // ── Menus déroulants de l'onglet Vendeurs (repliés par défaut) ──
  const [broadcastOpen, setBroadcastOpen] = useState(false);
  const [giftOpen, setGiftOpen] = useState(false);

  // ── ZONE PERMANENTE DES PUBLICITÉS (publicités qui n'expirent plus) ──
  const [adPermOpen, setAdPermOpen] = useState(false);
  const [adPermInput, setAdPermInput] = useState("");
  const [adPermBusy, setAdPermBusy] = useState(false);
  /** Une publicité dont la date de fin est repoussée à 2099 est « permanente ». */
  const isPermanentAd = (ad: Ad) => new Date(ad.endDate).getFullYear() >= 2099;

  const handleSetAdPermanent = async (adId: number, permanent: boolean) => {
    setAdPermBusy(true);
    try {
      const res = await fetch("/api/admin/ads/permanent", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password, id: adId, permanent }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        toast({ title: data.error ?? "Erreur", variant: "destructive" });
        return;
      }
      toast({ title: permanent ? `Publicité N°${adId} ajoutée à la zone permanente` : `Publicité N°${adId} retirée de la zone permanente` });
      if (permanent) setAdPermInput("");
      loadAds();
    } catch {
      toast({ title: "Erreur réseau", variant: "destructive" });
    } finally {
      setAdPermBusy(false);
    }
  };

  const handleAddAdPermanent = () => {
    const adId = Number(adPermInput.trim());
    if (!Number.isInteger(adId) || adId <= 0) return;
    if (!allAds.some((a) => a.id === adId)) {
      toast({ title: `Aucune publicité N°${adId}`, variant: "destructive" });
      return;
    }
    void handleSetAdPermanent(adId, true);
  };

  const handleRemoveAdPermanent = (ad: Ad) => {
    if (!confirm(`Retirer la publicité N°${ad.id} (${ad.advertiserName}) de la zone permanente ?\n\nElle expirera de nouveau dans 30 jours. (Pour la supprimer définitivement, utilisez la corbeille de la liste des publicités.)`)) return;
    void handleSetAdPermanent(ad.id, false);
  };

  // ── ZONE PERMANENTE (services qui n'expirent plus) ───────────
  const [permOpen, setPermOpen] = useState(false);
  const [permInput, setPermInput] = useState("");
  const [permBusy, setPermBusy] = useState(false);
  /** Un service dont l'expiration est repoussée à 2099 est « permanent ». */
  const isPermanentService = (s: Service) => new Date(s.expiresAt).getFullYear() >= 2099;

  const handleSetPermanent = async (serviceId: number, permanent: boolean) => {
    setPermBusy(true);
    try {
      const res = await fetch("/api/admin/services/permanent", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password, id: serviceId, permanent }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        toast({ title: data.error ?? "Erreur", variant: "destructive" });
        return;
      }
      toast({ title: permanent ? `Service N°${serviceId} ajouté à la zone permanente` : `Service N°${serviceId} retiré de la zone permanente` });
      if (permanent) setPermInput("");
      loadServices();
    } catch {
      toast({ title: "Erreur réseau", variant: "destructive" });
    } finally {
      setPermBusy(false);
    }
  };

  const handleAddPermanent = () => {
    const serviceId = Number(permInput.trim());
    if (!Number.isInteger(serviceId) || serviceId <= 0) return;
    if (!allServices.some((s) => s.id === serviceId)) {
      toast({ title: `Aucun service N°${serviceId}`, variant: "destructive" });
      return;
    }
    void handleSetPermanent(serviceId, true);
  };

  const handleRemovePermanent = (s: Service) => {
    if (!confirm(`Retirer le service N°${s.id} (${s.title}) de la zone permanente ?\n\nIl expirera de nouveau dans 30 jours. (Pour le supprimer définitivement, utilisez la corbeille de la liste des services.)`)) return;
    void handleSetPermanent(s.id, false);
  };

  // ── OFFRIR DES JOURS À TOUTES LES BOUTIQUES ───────────────────
  const [giftDays, setGiftDays] = useState("");
  const [giftIncludeExpired, setGiftIncludeExpired] = useState(false);
  const [giftBusy, setGiftBusy] = useState(false);

  const handleGiftDays = async () => {
    const days = Number(giftDays.trim());
    if (!Number.isInteger(days) || days < 1 || days > 365) {
      toast({ title: "Nombre de jours invalide (1 à 365)", variant: "destructive" });
      return;
    }
    const scope = giftIncludeExpired
      ? "toutes les boutiques publiées (hors VIP), y compris celles déjà expirées"
      : "toutes les boutiques actives (hors VIP)";
    if (!confirm(`Offrir ${days} jour${days > 1 ? "s" : ""} à ${scope} ?\n\nCette action est immédiate et ne peut pas être annulée automatiquement.`)) return;
    setGiftBusy(true);
    try {
      const res = await fetch("/api/admin/vendors/extend-all", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password, days, includeExpired: giftIncludeExpired }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string; count?: number };
      if (!res.ok) {
        toast({ title: data.error ?? "Erreur lors de la prolongation", variant: "destructive" });
        return;
      }
      toast({ title: `${days} jour${days > 1 ? "s" : ""} offert${days > 1 ? "s" : ""} à ${data.count ?? 0} boutique${(data.count ?? 0) > 1 ? "s" : ""}` });
      setGiftDays("");
      loadVendors();
    } catch {
      toast({ title: "Erreur lors de la prolongation", variant: "destructive" });
    } finally {
      setGiftBusy(false);
    }
  };
  const [viewerImages, setViewerImages] = useState<string[]>([]);
  const [viewerIndex, setViewerIndex] = useState(0);
  const [videoPlayerUrl, setVideoPlayerUrl] = useState<string | null>(null);
  const [deliveryOrders, setDeliveryOrders] = useState<DeliveryAdminOrder[]>([]);
  const [deliveryOrdersLoading, setDeliveryOrdersLoading] = useState(false);
  const [availableDrivers, setAvailableDrivers] = useState<AvailableDriver[]>([]);
  const [availableDriversLoading, setAvailableDriversLoading] = useState(false);
  const [selectedDriverByOrder, setSelectedDriverByOrder] = useState<Record<number, string>>({});
  const [assigningOrderId, setAssigningOrderId] = useState<number | null>(null);

  // ── INBOX ────────────────────────────────────────────────────
  const [inboxConvs, setInboxConvs] = useState<InboxConv[]>([]);
  const [inboxLoading, setInboxLoading] = useState(false);
  const [selectedInboxConv, setSelectedInboxConv] = useState<InboxConv | null>(null);
  const [inboxMessages, setInboxMessages] = useState<InboxMessage[]>([]);
  const [inboxMsgsLoading, setInboxMsgsLoading] = useState(false);
  const [inboxReply, setInboxReply] = useState("");
  const [inboxReplying, setInboxReplying] = useState(false);
  const [inboxMenuMsgId, setInboxMenuMsgId] = useState<number | null>(null);
  const [inboxMenuPos, setInboxMenuPos] = useState<{ top: number; right: number } | null>(null);
  const [inboxEditingId, setInboxEditingId] = useState<number | null>(null);
  const [inboxEditContent, setInboxEditContent] = useState("");
  const [inboxHiddenMsgIds, setInboxHiddenMsgIds] = useState<Set<number>>(new Set());
  const [inboxUploading, setInboxUploading] = useState(false);
  const [inboxIsRecording, setInboxIsRecording] = useState(false);
  const [inboxRecordingDuration, setInboxRecordingDuration] = useState(0);
  const inboxBottomRef = useRef<HTMLDivElement>(null);
  const selectedInboxConvIdRef = useRef<number | null>(null);
  const adminTabRef = useRef<DashTab>(tab);
  const inboxListRequestRef = useRef(0);
  const inboxThreadRequestRef = useRef(0);
  const inboxConversationsRef = useRef<InboxConv[]>([]);
  const inboxReceivedMessageIdsRef = useRef(new Set<number>());
  const inboxLatestMessageIdByConversationRef = useRef(new Map<number, number>());
  const inboxFileInputRef = useRef<HTMLInputElement>(null);
  const inboxMediaRecorderRef = useRef<MediaRecorder | null>(null);
  const inboxAudioChunksRef = useRef<Blob[]>([]);
  const inboxRecordingTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const longPressTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const totalInboxUnread = inboxConvs.reduce((s, c) => s + c.adminUnreadCount, 0);
  inboxConversationsRef.current = inboxConvs;
  selectedInboxConvIdRef.current = selectedInboxConv?.id ?? null;
  adminTabRef.current = tab;

  async function loadInbox(showLoading = true) {
    const requestId = ++inboxListRequestRef.current;
    if (showLoading) setInboxLoading(true);
    try {
      const res = await fetch("/api/admin/broadcast-inbox", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      });
      if (!res.ok) return;
      const data = await res.json() as { conversations: InboxConv[] };
      if (requestId === inboxListRequestRef.current) {
        setInboxConvs((current) => {
          const currentById = new Map(current.map((conversation) => [conversation.id, conversation]));
          const merged = (data.conversations ?? []).map((conversation) => {
            const live = currentById.get(conversation.id);
            return live && new Date(live.updatedAt).getTime() > new Date(conversation.updatedAt).getTime()
              ? live
              : conversation;
          });
          current.forEach((conversation) => {
            if (!merged.some((candidate) => candidate.id === conversation.id)) merged.push(conversation);
          });
          return merged.sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
        });
      }
    } finally {
      if (requestId === inboxListRequestRef.current) {
        setInboxLoading(false);
      }
    }
  }

  async function loadInboxMessages(convId: number) {
    const requestId = ++inboxThreadRequestRef.current;
    const res = await fetch(`/api/admin/broadcast-inbox/${convId}/messages`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ password }),
    });
    if (!res.ok) return;
    const data = await res.json() as { messages: InboxMessage[] };
    if (requestId === inboxThreadRequestRef.current) {
      setInboxMessages((current) => {
        const merged = new Map<number, InboxMessage>();
        (data.messages ?? []).forEach((message) => merged.set(message.id, message));
        current.forEach((message) => {
          const serverMessage = merged.get(message.id);
          merged.set(message.id, serverMessage ? { ...message, ...serverMessage } : message);
        });
        return [...merged.values()].sort((a, b) =>
          new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime() || a.id - b.id
        );
      });
    }
  }

  async function openInboxConv(conv: InboxConv) {
    // Pousse une entrée d'historique fictive pour que le bouton ← Android
    // revienne à la liste plutôt que de quitter le panneau admin.
    history.pushState({ inboxThread: conv.id }, "", window.location.href);
    setSelectedInboxConv(conv);
    setInboxMsgsLoading(true);
    setInboxMessages([]);
    setInboxHiddenMsgIds(new Set());
    try {
      await Promise.all([
        loadInboxMessages(conv.id),
        // Mark as read
        fetch(`/api/admin/broadcast-inbox/${conv.id}/read`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ password }),
        }),
      ]);
      // Update local unread count to 0
      setInboxConvs(prev => prev.map(c => c.id === conv.id ? { ...c, adminUnreadCount: 0 } : c));
    } finally {
      setInboxMsgsLoading(false);
      setTimeout(() => inboxBottomRef.current?.scrollIntoView({ behavior: "smooth" }), 100);
    }
  }

  // ── Inbox audio recording ─────────────────────────────────────
  async function startInboxRecording() {
    if (inboxUploading || inboxReplying || !selectedInboxConv) return;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimeType = MediaRecorder.isTypeSupported("audio/webm") ? "audio/webm" : "";
      const mediaRecorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
      inboxMediaRecorderRef.current = mediaRecorder;
      inboxAudioChunksRef.current = [];
      mediaRecorder.ondataavailable = (e) => { if (e.data.size > 0) inboxAudioChunksRef.current.push(e.data); };
      mediaRecorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const actualMime = mediaRecorder.mimeType || "audio/webm";
        const blob = new Blob(inboxAudioChunksRef.current, { type: actualMime });
        const ext = actualMime.includes("ogg") ? "ogg" : actualMime.includes("mp4") ? "mp4" : "webm";
        await uploadInboxFile(blob, `audio.${ext}`);
      };
      mediaRecorder.start(250);
      setInboxIsRecording(true);
      setInboxRecordingDuration(0);
      inboxRecordingTimerRef.current = setInterval(() => setInboxRecordingDuration((d) => d + 1), 1000);
    } catch { /* microphone access denied */ }
  }

  function stopInboxRecording() {
    if (inboxMediaRecorderRef.current && inboxIsRecording) {
      inboxMediaRecorderRef.current.stop();
      if (inboxRecordingTimerRef.current) { clearInterval(inboxRecordingTimerRef.current); inboxRecordingTimerRef.current = null; }
      setInboxIsRecording(false);
      setInboxRecordingDuration(0);
    }
  }

  // ── Inbox file / audio upload ─────────────────────────────────
  async function uploadInboxFile(fileOrBlob: File | Blob, filename?: string) {
    if (!selectedInboxConv) return;
    setInboxUploading(true);
    try {
      const form = new FormData();
      form.append("password", password);
      form.append("file", fileOrBlob, filename ?? (fileOrBlob as File).name);
      const res = await fetch(`/api/admin/broadcast-inbox/${selectedInboxConv.id}/upload`, { method: "POST", body: form });
      if (!res.ok) { toast({ title: "Erreur", description: "Impossible d'envoyer le fichier.", variant: "destructive" }); return; }
      const data = await res.json() as { message: InboxMessage };
      setInboxMessages((prev) => prev.some((m) => m.id === data.message.id) ? prev : [...prev, data.message]);
      setInboxConvs((prev) => prev.map((c) => c.id === selectedInboxConv.id
        ? {
            ...c,
            updatedAt: new Date().toISOString(),
            lastMessage: null,
            lastFileType: data.message.fileType,
            lastSenderType: "buyer" as const,
          } : c)
        .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()));
      setTimeout(() => inboxBottomRef.current?.scrollIntoView({ behavior: "smooth" }), 100);
    } finally { setInboxUploading(false); }
  }

  async function handleInboxFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = "";
    const allowed = ["image/jpeg", "image/jpg", "image/png", "application/pdf"];
    if (!allowed.includes(file.type)) { toast({ title: "Format non supporté", description: "Utilisez JPEG, PNG ou PDF.", variant: "destructive" }); return; }
    await uploadInboxFile(file);
  }

  async function editInboxMessage() {
    if (!selectedInboxConv || !inboxEditingId || !inboxEditContent.trim()) return;
    try {
      const res = await fetch(`/api/admin/broadcast-inbox/${selectedInboxConv.id}/messages/${inboxEditingId}/edit`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password, content: inboxEditContent.trim() }),
      });
      if (!res.ok) { toast({ title: "Erreur", description: "Impossible de modifier le message.", variant: "destructive" }); return; }
      const data = await res.json() as { content: string; editedAt: string };
      setInboxMessages((prev) => prev.map((m) => m.id === inboxEditingId ? { ...m, content: data.content, editedAt: data.editedAt } : m));
    } finally {
      setInboxEditingId(null);
      setInboxEditContent("");
    }
  }

  async function deleteInboxMessage(msgId: number) {
    if (!selectedInboxConv) return;
    setInboxMenuMsgId(null);
    setInboxMenuPos(null);
    const res = await fetch(`/api/admin/broadcast-inbox/${selectedInboxConv.id}/messages/${msgId}/delete`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ password }),
    });
    if (!res.ok) { toast({ title: "Erreur", description: "Impossible de supprimer le message.", variant: "destructive" }); return; }
    setInboxMessages((prev) => prev.map((m) => m.id === msgId ? { ...m, deletedAt: new Date().toISOString() } : m));
  }

  function deleteInboxMessageForMe(msgId: number) {
    setInboxMenuMsgId(null);
    setInboxMenuPos(null);
    setInboxHiddenMsgIds((prev) => new Set([...prev, msgId]));
  }

  async function sendInboxReply() {
    if (!selectedInboxConv || !inboxReply.trim()) return;
    setInboxReplying(true);
    try {
      const res = await fetch(`/api/admin/broadcast-inbox/${selectedInboxConv.id}/reply`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password, content: inboxReply.trim() }),
      });
      if (!res.ok) { toast({ title: "Erreur", description: "Impossible d'envoyer le message.", variant: "destructive" }); return; }
      const data = await res.json() as { message: InboxMessage };
      setInboxMessages(prev => [...prev, data.message]);
      setInboxReply("");
      // Update conversation list
      setInboxConvs(prev => prev.map(c => c.id === selectedInboxConv.id
        ? {
            ...c,
            updatedAt: new Date().toISOString(),
            lastMessage: inboxReply.trim(),
            lastFileType: null,
            lastSenderType: "buyer" as const,
          }
        : c
      ).sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()));
      setTimeout(() => inboxBottomRef.current?.scrollIntoView({ behavior: "smooth" }), 100);
    } finally {
      setInboxReplying(false);
    }
  }

  useEffect(() => {
    if (tab === "inbox" && inboxConvs.length === 0 && !inboxLoading) {
      loadInbox();
    }
  }, [tab]);

  // Keep the broadcast inbox fresh while the admin dashboard is open.
  // Re-authenticate after every reconnect so the server can restore the room.
  useEffect(() => {
    if (!isSuperAdmin) return;

    const socket = getSocket();
    const authenticate = () => socket.emit("admin_auth", { password });
    const handleAdminAuth = () => {
      if (adminTabRef.current !== "inbox") return;
      void loadInbox(false);
      const conversationId = selectedInboxConvIdRef.current;
      if (conversationId) void loadInboxMessages(conversationId);
    };
    const handleNewMessage = async (payload: {
      conversationId?: number;
      message?: InboxMessage;
      conversation?: { updatedAt: string; adminUnreadCount: number };
    }) => {
      const conversationId = payload?.conversationId;
      const message = payload?.message;
      if (!conversationId || !message) return;
      if (inboxReceivedMessageIdsRef.current.has(message.id)) return;
      inboxReceivedMessageIdsRef.current.add(message.id);
      const latestMessageId = inboxLatestMessageIdByConversationRef.current.get(conversationId) ?? 0;
      if (message.id <= latestMessageId) return;
      inboxLatestMessageIdByConversationRef.current.set(conversationId, message.id);

      if (adminTabRef.current === "inbox" && selectedInboxConvIdRef.current === conversationId) {
        setInboxMessages((current) =>
          current.some((existing) => existing.id === message.id)
            ? current
            : [...current, message],
        );
        setInboxConvs((current) => current
          .map((conversation) => conversation.id === conversationId
            ? {
                ...conversation,
                updatedAt: payload.conversation?.updatedAt ?? message.createdAt,
                adminUnreadCount: 0,
                lastMessage: message.content,
                lastFileType: message.fileType,
                lastSenderType: message.senderType as "buyer" | "vendor",
              }
            : conversation)
          .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()));
        const readRes = await fetch(`/api/admin/broadcast-inbox/${conversationId}/read`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ password }),
        });
        if (readRes.ok) {
          setInboxConvs((prev) => prev.map((conv) => conv.id === conversationId
            ? { ...conv, adminUnreadCount: 0 }
            : conv));
        }
        setTimeout(() => inboxBottomRef.current?.scrollIntoView({ behavior: "smooth" }), 100);
        return;
      }
      const foundConversation = inboxConversationsRef.current.some(
        (conversation) => conversation.id === conversationId,
      );
      setInboxConvs((current) => {
        if (!foundConversation) return current;
        return current
          .map((conversation) => conversation.id === conversationId
            ? {
                ...conversation,
                updatedAt: payload.conversation?.updatedAt ?? message.createdAt,
                adminUnreadCount: payload.conversation?.adminUnreadCount
                  ?? (conversation.adminUnreadCount + (message.senderType === "vendor" ? 1 : 0)),
                lastMessage: message.content,
                lastFileType: message.fileType,
                lastSenderType: message.senderType as "buyer" | "vendor",
              }
            : conversation)
          .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
      });
      if (!foundConversation) {
        await loadInbox(false);
      }
    };
    const handleNewMessageEvent = (payload: {
      conversationId?: number;
      message?: InboxMessage;
      conversation?: { updatedAt: string; adminUnreadCount: number };
    }) => {
      void handleNewMessage(payload);
    };

    socket.on("connect", authenticate);
    socket.on("admin_auth_ok", handleAdminAuth);
    socket.on("new_message", handleNewMessageEvent);
    if (socket.connected) authenticate();

    return () => {
      socket.off("connect", authenticate);
      socket.off("admin_auth_ok", handleAdminAuth);
      socket.off("new_message", handleNewMessageEvent);
      if (socket.connected) socket.emit("admin_leave");
    };
  }, [isSuperAdmin, password]);

  // ── Bouton ← Android dans la vue thread inbox ─────────────────
  // Quand l'admin ouvre un thread, openInboxConv() pousse une entrée
  // d'historique. Ce listener intercepte le popstate et revient à la
  // liste au lieu de quitter le panneau admin.
  useEffect(() => {
    if (!selectedInboxConv) return;
    const handlePopState = () => {
      setSelectedInboxConv(null);
      setInboxMessages([]);
      setInboxMenuMsgId(null);
      setInboxMenuPos(null);
    };
    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, [selectedInboxConv]);

  const [stats, setStats] = useState<AdminStats | null>(null);
  const [statsLoading, setStatsLoading] = useState(false);
  const [statsError, setStatsError] = useState<string | null>(null);
  const [statsDateFrom, setStatsDateFrom] = useState("");
  const [statsDateTo, setStatsDateTo] = useState("");
  const statsRequestRef = useRef(0);
  const statsSessionFailedRef = useRef(false);

  const [pendingListings, setPendingListings] = useState<NonNullable<ReturnType<typeof useAdminGetPendingListings>["data"]>>([]);
  const [pendingLoading, setPendingLoading] = useState(false);
  type PendingListing = NonNullable<ReturnType<typeof useAdminGetPendingListings>["data"]>[number];
  const [selectedPendingListing, setSelectedPendingListing] = useState<PendingListing | null>(null);
  const [publishedListingsData, setPublishedListingsData] = useState<AdminListingsPage | null>(null);
  const [publishedListingsPage, setPublishedListingsPage] = useState(1);
  const [publishedListingsSearch, setPublishedListingsSearch] = useState("");
  const [appliedPublishedListingsSearch, setAppliedPublishedListingsSearch] = useState("");

  const [vendors, setVendors] = useState<VendorProfile[]>([]);
  const [vendorsLoading, setVendorsLoading] = useState(false);
  const [contactStats, setContactStats] = useState<AdminContactStat[]>([]);

  const [allAds, setAllAds] = useState<Ad[]>([]);
  const [adsLoading, setAdsLoading] = useState(false);
  const [showAdForm, setShowAdForm] = useState(false);
  const [playingAdId, setPlayingAdId] = useState<number | null>(null);
  const [adForm, setAdForm] = useState({ advertiserName: "", advertiserPhone: "", videoPath: "", videoName: "", image: "", imageName: "" });
  const adVideoRef = useRef<HTMLInputElement>(null);
  const adImageRef = useRef<HTMLInputElement>(null);

  const [allEvents, setAllEvents] = useState<ApiEvent[]>([]);
  const [eventsLoading, setEventsLoading] = useState(false);
  const [showEventForm, setShowEventForm] = useState(false);
  const [eventForm, setEventForm] = useState({ title: "", description: "", date: "", time: "", endDate: "", endTime: "", location: "", whatsappPhone: "", ticketPrice: "", ticketLink: "", flyerImage: "", flyerPreview: "", videoPath: "", videoName: "" });
  const eventFlyerRef = useRef<HTMLInputElement>(null);
  const eventVideoRef = useRef<HTMLInputElement>(null);

  const [allServices, setAllServices] = useState<Service[]>([]);
  const [servicesLoading, setServicesLoading] = useState(false);
  const [showServiceForm, setShowServiceForm] = useState(false);
  const [serviceForm, setServiceForm] = useState({ type: "offer" as "offer" | "seeker" | "atelier" | "hotel" | "restaurant" | "supermarket", title: "", description: "", contact: "", quartier: "", ville: "", image: "", imagePreview: "", videoPath: "", videoName: "" });
  const [servicePhotos, setServicePhotos] = useState<ServicePhoto[]>([]);
  const serviceVideoRef = useRef<HTMLInputElement>(null);

  const [vendorWhatsappLoading, setVendorWhatsappLoading] = useState<number | null>(null);
  const [expandedVendorId, setExpandedVendorId] = useState<number | null>(null);
  const [resetPwdVendor, setResetPwdVendor] = useState<{ id: number; phone: string; name: string } | null>(null);
  const [resetPwdInput, setResetPwdInput] = useState("");

  const [accounts, setAccounts] = useState<AdminAccount[]>([]);
  const [accountsLoading, setAccountsLoading] = useState(false);
  const [showNewAccountForm, setShowNewAccountForm] = useState(false);
  const [newAccount, setNewAccount] = useState({ username: "", role: "admin_pub", code: "" });

  const [confirm30Vendor, setConfirm30Vendor] = useState<{ id: number; name: string } | null>(null);
  const [confirm30Loading, setConfirm30Loading] = useState(false);
  const [confirmPublishItem, setConfirmPublishItem] = useState<{
    type: "ad" | "event" | "service";
    id: number;
    title: string;
    action?: "publish" | "renew";
  } | null>(null);
  const [confirmPublishLoading, setConfirmPublishLoading] = useState(false);

  const [paymentLinkDialog, setPaymentLinkDialog] = useState<{
    entityType: "ad" | "event" | "service";
    entityId: number;
    customerName: string;
    customerPhone: string;
  } | null>(null);
  const [paymentLinkLoading, setPaymentLinkLoading] = useState(false);
  const [eventPhoneSaving, setEventPhoneSaving] = useState<number | null>(null);
  const [eventPhoneDrafts, setEventPhoneDrafts] = useState<Record<number, string>>({});

  const [settingsForm, setSettingsForm] = useState({
    whatsappCommission: "",
    whatsappOrders: "",
    whatsappAds: "",
    whatsappServices: "",
    commissionRate: "5",
    otpProvider: "WHATSAPP" as "WHATSAPP" | "TECHSOFT" | "MANUAL",
    whatsappValidation: "",
    adVideoPlaybackMode: "AUTOPLAY" as "AUTOPLAY" | "ECONOMICAL",
  });

  const pendingMutation = useAdminGetPendingListings();
  const approveListing = useAdminApproveListing();
  const deleteListing = useAdminDeleteListing();
  const pinListing = useAdminPinListing();
  const getPublishedListings = useAdminGetListings();
  const getVendors = useAdminGetVendors();
  const activateVendor = useAdminActivateVendor();

  const deleteVendor = useAdminDeleteVendor();
  const resetVendorPassword = useAdminResetVendorPassword();
  const createAd = useAdminCreateAd();
  const getAllAds = useAdminGetAllAds();
  const deleteAd = useAdminDeleteAd();
  const createEvent = useAdminCreateEvent();
  const deleteEvent = useAdminDeleteEvent();
  const getEventsQuery = useGetEvents();
  const getContactStats = useGetAdminContactStats();
  const createService = useAdminCreateService();
  const getAllServicesQuery = useAdminGetAllServices();
  const deleteService = useAdminDeleteService();
  const storageCleanup = useAdminStorageCleanup();
  const updateSettings = useUpdateAdminSettings();
  const { data: settingsData, refetch: refetchSettings } = useGetAdminSettings();

  useEffect(() => {
    if (settingsData) {
      setSettingsForm((f) => ({
        ...f,
        whatsappCommission: settingsData.whatsappCommission ?? "",
        whatsappOrders: settingsData.whatsappOrders ?? "",
        whatsappAds: settingsData.whatsappAds ?? "",
        whatsappServices: settingsData.whatsappServices ?? "",
        commissionRate: String(settingsData.commissionRate ?? 5),
        otpProvider: settingsData.otpProvider ?? "WHATSAPP",
        whatsappValidation: settingsData.whatsappValidation ?? "",
        adVideoPlaybackMode: settingsData.adVideoPlaybackMode ?? "AUTOPLAY",
      }));
    }
  }, [settingsData]);

  const loadStats = async (from?: string, to?: string) => {
    if (statsSessionFailedRef.current) return;

    const requestId = ++statsRequestRef.current;
    setStatsLoading(true);
    setStatsError(null);
    const dateFrom = from !== undefined ? from : statsDateFrom;
    const dateTo = to !== undefined ? to : statsDateTo;
    try {
      const response = await fetch("/api/admin/stats", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: password, dateFrom: dateFrom || undefined, dateTo: dateTo || undefined }),
      });
      const data = await response.json().catch(() => null);

      // Do not let an older request log out a newer, already completed session.
      if (requestId !== statsRequestRef.current) return;

      if (response.status === 401 || response.status === 403) {
        statsSessionFailedRef.current = true;
        clearAdminSession();
        setStats(null);
        setStatsError("Votre session administrateur a expiré. Veuillez vous reconnecter.");
        toast({
          title: "Session admin expirée",
          description: "Veuillez vous reconnecter pour continuer.",
          variant: "destructive",
        });
        navigate("/admin-login");
        return;
      }

      if (!response.ok || !isAdminStats(data)) {
        throw new Error("Les statistiques sont momentanément indisponibles.");
      }

      setStats(data);
      setStatsError(null);
    } catch (err: unknown) {
      if (requestId !== statsRequestRef.current) return;
      setStats(null);
      setStatsError(err instanceof Error ? err.message : "Les statistiques sont momentanément indisponibles.");
    } finally {
      if (requestId === statsRequestRef.current) {
        setStatsLoading(false);
      }
    }
  };

  const applyQuickRange = (preset: "today" | "week" | "month" | "year" | "all") => {
    const now = new Date();
    const pad = (n: number) => String(n).padStart(2, "0");
    const fmt = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
    const today = fmt(now);
    if (preset === "today") {
      setStatsDateFrom(today); setStatsDateTo(today); loadStats(today, today);
    } else if (preset === "week") {
      const start = new Date(now); start.setDate(now.getDate() - now.getDay() + 1);
      const from = fmt(start); setStatsDateFrom(from); setStatsDateTo(today); loadStats(from, today);
    } else if (preset === "month") {
      const from = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-01`;
      setStatsDateFrom(from); setStatsDateTo(today); loadStats(from, today);
    } else if (preset === "year") {
      const from = `${now.getFullYear()}-01-01`;
      setStatsDateFrom(from); setStatsDateTo(today); loadStats(from, today);
    } else {
      setStatsDateFrom(""); setStatsDateTo(""); loadStats("", "");
    }
  };

  const loadPending = () => {
    setPendingLoading(true);
    pendingMutation.mutate(
      { data: { password } },
      {
        onSuccess: (d) => { setPendingListings(d); setPendingLoading(false); },
        onError: () => setPendingLoading(false),
      }
    );
  };

  const loadPublishedListings = (
    page = publishedListingsPage,
    search = appliedPublishedListingsSearch,
  ) => {
    getPublishedListings.mutate(
      {
        data: {
          password,
          page,
          limit: 20,
          ...(search ? { search } : {}),
        },
      },
      {
        onSuccess: (data) => {
          setPublishedListingsData(data);
          setPublishedListingsPage(data.page);
        },
        onError: () => toast({
          title: "Erreur",
          description: "Impossible de charger les annonces publiées.",
          variant: "destructive",
        }),
      },
    );
  };

  const loadVendors = () => {
    setVendorsLoading(true);
    getVendors.mutate(
      { data: { password } },
      {
        onSuccess: (d) => { setVendors(d); setVendorsLoading(false); },
        onError: () => setVendorsLoading(false),
      }
    );
    getContactStats.mutate(
      { data: { password } },
      { onSuccess: (d) => setContactStats(d) }
    );
  };

  const loadAds = () => {
    setAdsLoading(true);
    getAllAds.mutate(
      { data: { password } },
      {
        onSuccess: (d) => { setAllAds(d); setAdsLoading(false); },
        onError: () => setAdsLoading(false),
      }
    );
  };

  const loadEvents = () => {
    setEventsLoading(true);
    fetch("/api/admin/events/all", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ password }),
    })
      .then((r) => r.json())
      .then((d) => { setAllEvents(Array.isArray(d) ? d : []); setEventsLoading(false); })
      .catch(() => setEventsLoading(false));
  };

  const loadServices = () => {
    setServicesLoading(true);
    getAllServicesQuery.mutate(
      { data: { password } },
      {
        onSuccess: (d) => { setAllServices(d); setServicesLoading(false); },
        onError: () => setServicesLoading(false),
      }
    );
  };

  const loadAccounts = () => {
    setAccountsLoading(true);
    fetch("/api/admin/accounts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code: password }),
    })
      .then((r) => r.json())
      .then((d) => { setAccounts(Array.isArray(d) ? d : []); setAccountsLoading(false); })
      .catch(() => setAccountsLoading(false));
  };

  const loadDeliveryOrders = async () => {
    setDeliveryOrdersLoading(true);
    try {
      setDeliveryOrders(await loadAdminDeliveryOrders(password));
    } catch {
      toast({ title: "Erreur", description: "Impossible de charger les commandes livraison.", variant: "destructive" });
    } finally {
      setDeliveryOrdersLoading(false);
    }
  };

  const loadAvailableDrivers = async () => {
    setAvailableDriversLoading(true);
    try {
      setAvailableDrivers(await loadAdminAvailableDrivers(password));
    } catch {
      toast({ title: "Erreur", description: "Impossible de charger les livreurs disponibles.", variant: "destructive" });
    } finally {
      setAvailableDriversLoading(false);
    }
  };

  const loadDeliveryDashboard = async () => {
    await Promise.all([loadDeliveryOrders(), loadAvailableDrivers()]);
  };

  useEffect(() => {
    if (isSuperAdmin) {
      loadStats();
      loadPending();
    } else {
      if (session.role === "admin_pub") loadAds();
      else if (session.role === "admin_event") loadEvents();
      else if (session.role === "admin_service") loadServices();
      else if (session.role === "admin_stats") loadStats();
    }
  }, []);

  const handleTabChange = (t: DashTab) => {
    setTab(t);
    if (t === "stats") loadStats();
    if (t === "pending") {
      loadPending();
      loadPublishedListings(1, appliedPublishedListingsSearch);
    }
    if (t === "delivery") void loadDeliveryDashboard();
    if (t === "drivers") void loadDeliveryDashboard();
    if (t === "vendors") loadVendors();
    if (t === "ads") loadAds();
    if (t === "events") loadEvents();
    if (t === "services") loadServices();
    if (t === "accounts") loadAccounts();
    if (t === "inbox") loadInbox();
  };

  const handleAssignDriver = async (order: DeliveryAdminOrder) => {
    const selectedDriverId = Number(selectedDriverByOrder[order.id] ?? "");
    if (!Number.isInteger(selectedDriverId) || selectedDriverId <= 0) {
      toast({ title: "Livreur requis", description: "Sélectionnez un livreur avant de confirmer.", variant: "destructive" });
      return;
    }
    setAssigningOrderId(order.id);
    try {
      const res = await fetch("/api/delivery/assignments", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-admin-code": password,
        },
        body: JSON.stringify({
          orderId: order.id,
          driverId: selectedDriverId,
        }),
      });
      const data = await res.json().catch(() => null) as { error?: string } | null;
      if (!res.ok) {
        toast({ title: "Erreur", description: data?.error ?? "Impossible d'assigner le livreur.", variant: "destructive" });
        return;
      }
      toast({ title: "Livreur assigné", description: "La demande a bien été envoyée au livreur." });
      await loadDeliveryDashboard();
    } finally {
      setAssigningOrderId(null);
    }
  };

  const handleApprove = (id: number) => {
    approveListing.mutate(
      { data: { password, id } },
      {
        onSuccess: () => {
          toast({ title: "Annonce approuvée !" });
          queryClient.invalidateQueries({ queryKey: getGetListingsQueryKey() });
          loadPending();
        },
        onError: () => toast({ title: "Erreur", variant: "destructive" }),
      }
    );
  };

  const handleDeleteListing = (id: number) => {
    if (!window.confirm("Supprimer définitivement cette publication ? Cette action est irréversible.")) {
      return;
    }
    deleteListing.mutate(
      { data: { password, id } },
      {
        onSuccess: () => {
          toast({ title: "Annonce supprimée" });
          queryClient.invalidateQueries({ queryKey: getGetListingsQueryKey() });
          loadPending();
          loadPublishedListings(publishedListingsPage, appliedPublishedListingsSearch);
        },
        onError: () => toast({ title: "Erreur", variant: "destructive" }),
      }
    );
  };

  const handlePinListing = (id: number) => {
    pinListing.mutate(
      { data: { password, id } },
      {
        onSuccess: (updated) => {
          toast({
            title: updated.pinned ? "Annonce épinglée" : "Annonce désépinglée",
          });
          queryClient.invalidateQueries({ queryKey: getGetListingsQueryKey() });
          loadPublishedListings(publishedListingsPage, appliedPublishedListingsSearch);
        },
        onError: () => toast({ title: "Erreur", description: "Impossible de modifier l'épinglage.", variant: "destructive" }),
      },
    );
  };

  const handleActivateVendor = (vendorId: number) => {
    activateVendor.mutate(
      { data: { password, vendorId } },
      {
        onSuccess: () => {
          toast({ title: "Vendeur activé" });
          loadVendors();
        },
        onError: () => toast({ title: "Erreur lors de l'activation", variant: "destructive" }),
      }
    );
  };

  const handleDeleteVendor = (vendorId: number) => {
    deleteVendor.mutate(
      { data: { password, vendorId } },
      {
        onSuccess: () => {
          toast({ title: "Vendeur supprimé" });
          loadVendors();
        },
        onError: () => toast({ title: "Erreur", variant: "destructive" }),
      }
    );
  };

  const handleResetPassword = (vendorPhone: string, newPassword: string) => {
    if (newPassword.length < 6) { toast({ title: "Minimum 6 caractères", variant: "destructive" }); return; }
    resetVendorPassword.mutate(
      { data: { password, vendorPhone, newPassword } },
      {
        onSuccess: () => {
          toast({ title: "Mot de passe réinitialisé" });
          setResetPwdVendor(null);
          setResetPwdInput("");
        },
        onError: () => toast({ title: "Erreur", variant: "destructive" }),
      }
    );
  };

  const handleForcePublishVendor = () => {
    if (!confirm30Vendor) return;
    setConfirm30Loading(true);
    fetch("/api/admin/vendors/force-publish", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code: password, vendorId: confirm30Vendor.id }),
    })
      .then((r) => r.json())
      .then(() => { toast({ title: "Boutique réactivée 30 jours" }); setConfirm30Vendor(null); loadVendors(); })
      .catch(() => toast({ title: "Erreur", variant: "destructive" }))
      .finally(() => setConfirm30Loading(false));
  };

  const handleForcePublishItem = () => {
    if (!confirmPublishItem) return;
    const item = confirmPublishItem;
    setConfirmPublishLoading(true);
    const endpoint = item.type === "ad"
      ? "/api/admin/ads/force-publish"
      : item.type === "event"
      ? "/api/admin/events/force-publish"
      : "/api/admin/services/force-publish";
    fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code: password, id: item.id }),
    })
      .then(async (r) => {
        const result = await r.json().catch(() => ({})) as { error?: string };
        if (!r.ok) throw new Error(result.error || "Opération refusée");
        return result;
      })
      .then(() => {
        toast({
          title: item.action === "renew"
            ? "Service renouvelé gratuitement pour 30 jours ✅"
            : "Publié avec succès",
        });
        setConfirmPublishItem(null);
        if (item.type === "ad") loadAds();
        else if (item.type === "event") loadEvents();
        else loadServices();
      })
      .catch((err: unknown) => toast({
        title: "Opération impossible",
        description: err instanceof Error ? err.message : "Opération refusée",
        variant: "destructive",
      }))
      .finally(() => setConfirmPublishLoading(false));
  };

  const handleVendorWhatsApp = async (vendorId: number, firstName: string, phone: string) => {
    setVendorWhatsappLoading(vendorId);
    try {
      const r = await fetch("/api/fedapay/create-transaction", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          entityType: "vendor",
          entityId: vendorId,
          customerName: firstName,
          ownerCredential: password,
          actor: "admin",
        }),
      });
      const data = await r.json() as { widgetUrl?: string; error?: string };
      if (!r.ok || !data.widgetUrl) {
        toast({ title: "Erreur génération lien", description: data.error ?? "Impossible de créer le lien", variant: "destructive" });
        return;
      }
      const msg = `Bonjour ${firstName} ! 👋\n\nVotre abonnement TogoMarket arrive à expiration.\n\nRenouvelez facilement en ligne pour 1 000 FCFA/mois :\n${data.widgetUrl}\n\nMerci de votre confiance !`;
      openWhatsApp(`https://wa.me/${waPhone(phone)}?text=${encodeURIComponent(msg)}`);
    } catch {
      toast({ title: "Erreur réseau", variant: "destructive" });
    } finally {
      setVendorWhatsappLoading(null);
    }
  };

  // Envoie un lien de renouvellement WhatsApp (URL stable qui crée la transaction FedaPay au clic)
  const handleSendRenewalWhatsApp = async (
    entityType: "ad" | "event" | "service",
    entityId: number,
    name: string,
    phone: string,
  ) => {
    const entityLabel = entityType === "ad" ? "publicité" : entityType === "event" ? "événement" : "service";
    const response = await fetch("/api/fedapay/create-transaction", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        entityType,
        entityId,
        customerName: name,
        ownerCredential: password,
      }),
    });
    const data = await response.json() as { widgetUrl?: string; error?: string };
    if (!response.ok || !data.widgetUrl) {
      toast({ title: "Lien non créé", description: data.error ?? "Impossible de créer le paiement", variant: "destructive" });
      return;
    }
    const renewalUrl = data.widgetUrl;
    const msg = `Bonjour ${name} ! 👋\n\nVotre ${entityLabel} TogoMarket a expiré.\n\nRenouvelez facilement pour 1 000 FCFA/mois en cliquant sur ce lien :\n${renewalUrl}\n\nMerci de votre confiance ! 🙏`;
    const waNumber = waPhone(phone);
    if (waNumber.length >= 8) {
      openWhatsApp(`https://wa.me/${waNumber}?text=${encodeURIComponent(msg)}`);
    } else {
      // Pas de numéro valide : copie le lien dans le presse-papier et notifie
      navigator.clipboard.writeText(renewalUrl).catch(() => {});
      toast({ title: "Lien copié", description: "Partagez ce lien au propriétaire : " + renewalUrl });
    }
  };

  const handleSendPaymentLink = async () => {
    if (!paymentLinkDialog) return;
    setPaymentLinkLoading(true);
    try {
      const res = await fetch("/api/fedapay/create-transaction", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          entityType: paymentLinkDialog.entityType,
          entityId: paymentLinkDialog.entityId,
          customerName: paymentLinkDialog.customerName,
          ownerCredential: password,
        }),
      });
      if (!res.ok) {
        const err = await res.json() as { error?: string };
        toast({ title: "Erreur", description: err.error ?? "Impossible de créer le lien de paiement", variant: "destructive" });
        return;
      }
      const data = await res.json() as { widgetUrl?: string };
      const link = data.widgetUrl ?? "";
      if (!link) {
        toast({ title: "Erreur", description: "Lien de paiement introuvable dans la réponse", variant: "destructive" });
        return;
      }
      const msg = `Bonjour ${paymentLinkDialog.customerName},\n\nVoici votre lien de paiement TogoMarket (1 000 FCFA) :\n${link}\n\nMerci de procéder au paiement pour valider votre annonce sur TogoMarket.`;
      // Sans numéro, WhatsApp s'ouvre avec le message prêt et vous choisissez le contact
      const waNum = waPhone(paymentLinkDialog.customerPhone);
      openWhatsApp(`https://wa.me/${waNum.length >= 8 ? waNum : ""}?text=${encodeURIComponent(msg)}`);
      setPaymentLinkDialog(null);
    } catch {
      toast({ title: "Erreur réseau", variant: "destructive" });
    } finally {
      setPaymentLinkLoading(false);
    }
  };


  const [adVideoStatus, setAdVideoStatus] = useState<"idle" | "compressing" | "uploading">("idle");
  const handleAdImageChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = "";
    if (adForm.videoPath) {
      toast({ title: "Choisissez un flyer ou une vidéo, pas les deux", variant: "destructive" });
      return;
    }
    setAdVideoStatus("uploading");
    try {
      const objectPath = await uploadImageFile(file, file.name, { adminCode: password });
      setAdForm((f) => ({ ...f, image: objectPath, imageName: file.name }));
    } catch {
      toast({ title: "Erreur flyer", variant: "destructive" });
    } finally {
      setAdVideoStatus("idle");
    }
  };

  const handleAdVideoChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = "";
    if (adForm.image && !adForm.videoPath) {
      toast({ title: "Choisissez un flyer ou une vidéo, pas les deux", variant: "destructive" });
      return;
    }
    setAdVideoStatus("uploading");
    try {
      const posterBlob = await extractVideoPoster(file);
      const [objectPath, posterPath] = await Promise.all([
        uploadVideoFile(file, { adminCode: password }, (s) => setAdVideoStatus(s)),
        uploadImageFile(posterBlob, `${file.name.replace(/\.[^/.]+$/, "")}-poster.jpg`, { adminCode: password }),
      ]);
      setAdForm((f) => ({ ...f, videoPath: objectPath, videoName: file.name, image: posterPath, imageName: "" }));
    } catch {
      toast({ title: "Erreur vidéo", variant: "destructive" });
    } finally {
      setAdVideoStatus("idle");
    }
  };

  const handleCreateAd = () => {
    if (!adForm.advertiserPhone.trim() || (!adForm.videoPath && !adForm.image)) {
      toast({ title: "Flyer ou vidéo et numéro WhatsApp requis", variant: "destructive" });
      return;
    }
    createAd.mutate(
      { data: { password, advertiserName: adForm.advertiserName || adForm.advertiserPhone, advertiserPhone: adForm.advertiserPhone, message: "", image: adForm.image || undefined, videoPath: adForm.videoPath || undefined } },
      {
        onSuccess: () => {
          toast({ title: "Publicité créée !" });
          setAdForm({ advertiserName: "", advertiserPhone: "", videoPath: "", videoName: "", image: "", imageName: "" });
          setShowAdForm(false);
          loadAds();
        },
        onError: () => toast({ title: "Erreur", variant: "destructive" }),
      }
    );
  };

  const pinAd = useAdminPinAd();

  const handleRenewAdFree = async (id: number, name: string) => {
    if (!confirm(`Renouveler gratuitement la publicité de ${name} pour 30 jours ?`)) return;
    try {
      const res = await fetch("/api/admin/ads/force-publish", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: password, id }),
      });
      if (!res.ok) throw new Error();
      toast({ title: "Publicité renouvelée pour 30 jours ✅" });
      loadAds();
    } catch {
      toast({ title: "Erreur lors du renouvellement", variant: "destructive" });
    }
  };

  const handleDeleteAd = (id: number) => {
    deleteAd.mutate(
      { data: { id, password } },
      {
        onSuccess: () => { toast({ title: "Publicité supprimée" }); loadAds(); },
        onError: () => toast({ title: "Erreur", variant: "destructive" }),
      }
    );
  };

  const handlePinAd = (id: number) => {
    pinAd.mutate(
      { data: { id, password } },
      {
        onSuccess: (ad) => {
          toast({ title: ad.isPinned ? "Publicité épinglée 📌" : "Publicité désépinglée" });
          loadAds();
        },
        onError: (err: Error) => toast({ title: err?.message ?? "Erreur", variant: "destructive" }),
      }
    );
  };

  const handleEventFlyerChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = "";
    try {
      const { blob, dataUrl } = await resizeImageToBlob(file);
      const objectPath = await uploadImageFile(blob, file.name, { adminCode: password });
      setEventForm((f) => ({ ...f, flyerImage: objectPath, flyerPreview: dataUrl }));
    } catch {
      toast({ title: "Impossible de lire l'image", variant: "destructive" });
    }
  };

  const [eventVideoStatus, setEventVideoStatus] = useState<"idle" | "compressing" | "uploading">("idle");
  const handleEventVideoChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = "";
    setEventVideoStatus("uploading");
    try {
      const objectPath = await uploadVideoFile(file, { adminCode: password }, (s) => setEventVideoStatus(s));
      setEventForm((f) => ({ ...f, videoPath: objectPath, videoName: file.name }));
    } catch {
      toast({ title: "Erreur vidéo", variant: "destructive" });
    } finally {
      setEventVideoStatus("idle");
    }
  };

  const handleCreateEvent = () => {
    if (!eventForm.title || !eventForm.description || !eventForm.date || !eventForm.location || !eventForm.whatsappPhone.trim()) {
      toast({ title: "Titre, description, date, lieu et numéro WhatsApp sont requis", variant: "destructive" });
      return;
    }
    // Combine date + heure en ISO string (heure locale)
    const startISO = eventForm.time ? `${eventForm.date}T${eventForm.time}` : eventForm.date;
    const endISO = eventForm.endDate
      ? eventForm.endTime ? `${eventForm.endDate}T${eventForm.endTime}` : eventForm.endDate
      : undefined;

    createEvent.mutate(
      {
        data: {
          password,
          title: eventForm.title,
          description: eventForm.description,
          date: startISO,
          endDate: endISO,
          location: eventForm.location,
          whatsappPhone: eventForm.whatsappPhone.trim(),
          ticketPrice: eventForm.ticketPrice || undefined,
          ticketLink: eventForm.ticketLink || undefined,
          flyerImage: eventForm.flyerImage || undefined,
          videoPath: eventForm.videoPath || undefined,
        }
      },
      {
        onSuccess: () => {
          toast({ title: "Événement créé !" });
          setShowEventForm(false);
          setEventForm({ title: "", description: "", date: "", time: "", endDate: "", endTime: "", location: "", whatsappPhone: "", ticketPrice: "", ticketLink: "", flyerImage: "", flyerPreview: "", videoPath: "", videoName: "" });
          queryClient.invalidateQueries({ queryKey: getGetEventsQueryKey() });
          loadEvents();
        },
        onError: () => toast({ title: "Erreur", variant: "destructive" }),
      }
    );
  };

  const handleUpdateEventWhatsapp = async (eventId: number, fallbackPhone: string | null | undefined) => {
    const whatsappPhone = (eventPhoneDrafts[eventId] ?? fallbackPhone ?? "").trim();
    if (whatsappPhone.length < 8) {
      toast({ title: "Numéro WhatsApp invalide", variant: "destructive" });
      return;
    }
    setEventPhoneSaving(eventId);
    try {
      const response = await fetch("/api/admin/events/whatsapp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password, id: eventId, whatsappPhone }),
      });
      const data = await response.json() as { error?: string; whatsappPhone?: string | null };
      if (!response.ok) {
        throw new Error(data.error ?? "Impossible d'enregistrer le numéro");
      }
      setEventPhoneDrafts((drafts) => ({ ...drafts, [eventId]: data.whatsappPhone ?? whatsappPhone }));
      setAllEvents((events) => events.map((event) => event.id === eventId ? { ...event, whatsappPhone: data.whatsappPhone ?? whatsappPhone } : event));
      toast({ title: "Numéro WhatsApp enregistré" });
    } catch (err) {
      toast({ title: "Erreur", description: err instanceof Error ? err.message : "Impossible d'enregistrer le numéro", variant: "destructive" });
    } finally {
      setEventPhoneSaving(null);
    }
  };

  const handleDeleteEvent = (id: number) => {
    deleteEvent.mutate(
      { data: { password, id } },
      {
        onSuccess: () => {
          toast({ title: "Événement supprimé" });
          queryClient.invalidateQueries({ queryKey: getGetEventsQueryKey() });
          loadEvents();
        },
        onError: () => toast({ title: "Erreur", variant: "destructive" }),
      }
    );
  };

  const [serviceVideoStatus, setServiceVideoStatus] = useState<"idle" | "compressing" | "uploading">("idle");
  const handleServiceVideoChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = "";
    setServiceVideoStatus("uploading");
    try {
      const objectPath = await uploadVideoFile(file, { adminCode: password }, (s) => setServiceVideoStatus(s));
      setServiceForm((f) => ({ ...f, videoPath: objectPath, videoName: file.name }));
    } catch {
      toast({ title: "Erreur vidéo", variant: "destructive" });
    } finally {
      setServiceVideoStatus("idle");
    }
  };

  const handleCreateService = () => {
    if (!serviceForm.title || !serviceForm.description || !serviceForm.contact) {
      toast({ title: "Titre, description et contact requis", variant: "destructive" });
      return;
    }
    createService.mutate(
      {
        data: {
          password,
          type: serviceForm.type,
          title: serviceForm.title,
          description: serviceForm.description,
          contact: serviceForm.contact,
          quartier: serviceForm.quartier,
          ville: serviceForm.ville,
          image: servicePhotos[0]?.path,
          images: servicePhotos.map((ph) => ph.path),
          videoPath: serviceForm.videoPath || undefined,
        }
      },
      {
        onSuccess: () => {
          toast({ title: "Service créé !" });
          setShowServiceForm(false);
          setServicePhotos([]);
          setServiceForm({ type: "offer", title: "", description: "", contact: "", quartier: "", ville: "", image: "", imagePreview: "", videoPath: "", videoName: "" });
          queryClient.invalidateQueries({ queryKey: getGetServicesQueryKey() });
          loadServices();
        },
        onError: () => toast({ title: "Erreur", variant: "destructive" }),
      }
    );
  };

  const handleDeleteService = (id: number) => {
    deleteService.mutate(
      { data: { id, password } },
      {
        onSuccess: () => {
          toast({ title: "Service supprimé" });
          queryClient.invalidateQueries({ queryKey: getGetServicesQueryKey() });
          loadServices();
        },
        onError: () => toast({ title: "Erreur", variant: "destructive" }),
      }
    );
  };

  const handleSaveSettings = () => {
    updateSettings.mutate(
      {
        data: {
          password,
          commissionRate: parseFloat(settingsForm.commissionRate),
          whatsappCommission: settingsForm.whatsappCommission,
          whatsappOrders: settingsForm.whatsappOrders,
          whatsappAds: settingsForm.whatsappAds || undefined,
          whatsappServices: settingsForm.whatsappServices || undefined,
          otpProvider: settingsForm.otpProvider,
          whatsappValidation: settingsForm.whatsappValidation,
          adVideoPlaybackMode: settingsForm.adVideoPlaybackMode,
        }
      },
      {
        onSuccess: () => {
          toast({ title: "Paramètres sauvegardés !" });
          refetchSettings();
          queryClient.invalidateQueries({ queryKey: getGetAdminSettingsQueryKey() });
        },
        onError: () => toast({ title: "Erreur lors de la sauvegarde", variant: "destructive" }),
      }
    );
  };

  const handleCreateAccount = async () => {
    if (!newAccount.username.trim() || !newAccount.code.trim()) {
      toast({ title: "Nom et code requis", variant: "destructive" });
      return;
    }
    try {
      const res = await fetch("/api/admin/accounts/create", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: password, username: newAccount.username, role: newAccount.role, newCode: newAccount.code }),
      });
      if (!res.ok) throw new Error();
      toast({ title: "Compte créé !" });
      setNewAccount({ username: "", role: "admin_pub", code: "" });
      setShowNewAccountForm(false);
      loadAccounts();
    } catch {
      toast({ title: "Erreur lors de la création", variant: "destructive" });
    }
  };

  const handleDeleteAccount = async (accountId: number) => {
    try {
      const res = await fetch("/api/admin/accounts/delete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: password, accountId }),
      });
      if (!res.ok) throw new Error();
      toast({ title: "Compte supprimé" });
      loadAccounts();
    } catch {
      toast({ title: "Erreur", variant: "destructive" });
    }
  };

  const handleLogout = () => {
    clearAdminSession();
    navigate("/");
  };

  const filteredVendors = vendors.filter((v) => {
    if (!vendorSearch.trim()) return true;
    const q = vendorSearch.toLowerCase();
    return (
      v.firstName.toLowerCase().includes(q) ||
      v.lastName.toLowerCase().includes(q) ||
      v.phone.includes(q) ||
      String(v.id).includes(q)
    );
  });

  const publishedListings = publishedListingsData?.items ?? [];
  const pinnedListings = publishedListingsData?.pinnedItems ?? [];

  const role = session?.role ?? "";

  const tabs: Array<{ key: DashTab; label: string; icon: React.ReactNode; roles?: string[] }> = [
    { key: "stats", label: "Statistiques", icon: <LayoutDashboard className="w-4 h-4" />, roles: ["superadmin", "admin_stats", "admin_pub", "admin_event", "admin_service"] },
    { key: "pending", label: "En attente", icon: <Clock className="w-4 h-4" />, roles: ["superadmin"] },
    { key: "delivery", label: "Livraisons", icon: <Truck className="w-4 h-4" />, roles: ["superadmin"] },
    { key: "drivers", label: "Livreurs", icon: <Truck className="w-4 h-4" />, roles: ["superadmin"] },
    { key: "accounting", label: "Comptabilité", icon: <BookOpen className="w-4 h-4" />, roles: ["superadmin"] },
    { key: "operations", label: "Opérations", icon: <Activity className="w-4 h-4" />, roles: ["superadmin"] },
    { key: "wallets", label: "Portefeuilles", icon: <Wallet className="w-4 h-4" />, roles: ["superadmin"] },
    { key: "entertainment", label: "Divertissement", icon: <Gamepad2 className="w-4 h-4" />, roles: ["superadmin"] },
    { key: "vendors", label: "Vendeurs", icon: <Users className="w-4 h-4" />, roles: ["superadmin"] },
    { key: "ads", label: "Publicités", icon: <Megaphone className="w-4 h-4" />, roles: ["superadmin", "admin_pub"] },
    { key: "events", label: "Événements", icon: <Calendar className="w-4 h-4" />, roles: ["superadmin", "admin_event"] },
    { key: "services", label: "Services", icon: <Briefcase className="w-4 h-4" />, roles: ["superadmin", "admin_service"] },
    { key: "settings", label: "Paramètres", icon: <Settings className="w-4 h-4" />, roles: ["superadmin"] },
    { key: "accounts", label: "Comptes", icon: <Shield className="w-4 h-4" />, roles: ["superadmin"] },
    { key: "inbox", label: "Messages", icon: <MessageSquare className="w-4 h-4" />, roles: ["superadmin"] },
  ];

  const visibleTabs = tabs.filter((t) => !t.roles || t.roles.includes(role));

  return (
    <div className="min-h-[100dvh] flex flex-col bg-muted/30">
      {/* Header */}
      <header className="sticky top-0 z-50 bg-background border-b shadow-sm">
        <div className="max-w-7xl mx-auto px-4 h-14 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-primary/10 flex items-center justify-center">
              <Shield className="w-4 h-4 text-primary" />
            </div>
            <div>
              <p className="font-bold text-sm leading-none">Administration</p>
              <p className="text-xs text-muted-foreground leading-none mt-0.5">
                {session.role === "superadmin" ? "Superadmin" : "Admin"} — {session.code.length > 3 ? "●".repeat(session.code.length) : "●●●●"}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={() => navigate("/")} className="text-xs h-8">
              Marketplace
            </Button>
            <Button variant="ghost" size="sm" onClick={handleLogout} className="text-xs h-8 text-destructive hover:text-destructive">
              <LogOut className="w-3.5 h-3.5 mr-1.5" />
              Déconnexion
            </Button>
          </div>
        </div>
        {/* Tabs */}
        <div className="max-w-7xl mx-auto px-4 overflow-x-auto">
          <div className="flex gap-0.5 pb-0 min-w-max">
            {visibleTabs.map((t) => (
              <button
                key={t.key}
                onClick={() => handleTabChange(t.key)}
                className={`flex items-center gap-1.5 px-3 py-2 text-xs font-medium border-b-2 transition-colors whitespace-nowrap ${
                  tab === t.key
                    ? "border-primary text-primary"
                    : "border-transparent text-muted-foreground hover:text-foreground"
                }`}
              >
                {t.icon}
                {t.label}
                {t.key === "pending" && pendingListings.length > 0 && (
                  <span className="ml-1 bg-destructive text-destructive-foreground text-[10px] font-bold rounded-full px-1.5 py-0.5 leading-none">
                    {pendingListings.length}
                  </span>
                )}
                {t.key === "inbox" && totalInboxUnread > 0 && (
                  <span className="ml-1 bg-primary text-primary-foreground text-[10px] font-bold rounded-full px-1.5 py-0.5 leading-none">
                    {totalInboxUnread}
                  </span>
                )}
              </button>
            ))}
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-7xl mx-auto w-full px-4 py-6 space-y-6">

        {/* ── STATISTIQUES ─────────────────────────────────────── */}
        {tab === "stats" && (
          <div className="space-y-6">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold">Vue d'ensemble</h2>
              <Button variant="outline" size="sm" onClick={() => loadStats()} disabled={statsLoading}>
                <RefreshCw className={`w-3.5 h-3.5 mr-1.5 ${statsLoading ? "animate-spin" : ""}`} />
                Actualiser
              </Button>
            </div>

            {/* ── FILTRE PAR PÉRIODE ── */}
            <div className="bg-card border rounded-xl p-4 space-y-3">
              <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Filtrer par période</p>
              <div className="flex flex-wrap gap-2">
                {(["today", "week", "month", "year", "all"] as const).map((preset) => {
                  const labels = { today: "Aujourd'hui", week: "Cette semaine", month: "Ce mois", year: "Cette année", all: "Tout afficher" };
                  return (
                    <button
                      key={preset}
                      onClick={() => applyQuickRange(preset)}
                      className="px-3 py-1.5 text-xs rounded-full border font-medium transition-colors hover:bg-primary hover:text-primary-foreground hover:border-primary"
                    >
                      {labels[preset]}
                    </button>
                  );
                })}
              </div>
              <div className="flex flex-col sm:flex-row gap-2 items-end">
                <div className="flex-1 space-y-1">
                  <label className="text-xs text-muted-foreground">Du</label>
                  <input
                    type="date"
                    value={statsDateFrom}
                    onChange={(e) => setStatsDateFrom(e.target.value)}
                    className="w-full border rounded-md px-3 py-2 text-sm bg-background"
                  />
                </div>
                <div className="flex-1 space-y-1">
                  <label className="text-xs text-muted-foreground">Au</label>
                  <input
                    type="date"
                    value={statsDateTo}
                    onChange={(e) => setStatsDateTo(e.target.value)}
                    className="w-full border rounded-md px-3 py-2 text-sm bg-background"
                  />
                </div>
                <Button size="sm" onClick={() => loadStats()} disabled={statsLoading} className="shrink-0">
                  Appliquer
                </Button>
              </div>
              {(statsDateFrom || statsDateTo) && (
                <p className="text-xs text-muted-foreground">
                  Période sélectionnée : {statsDateFrom ? new Date(statsDateFrom).toLocaleDateString("fr-FR") : "…"} → {statsDateTo ? new Date(statsDateTo).toLocaleDateString("fr-FR") : "…"}
                </p>
              )}
            </div>
            {stats ? (
              <>
                <div className="grid grid-cols-3 gap-3">
                  <StatCard label="Vendeurs total" value={stats.vendors.total} sub={`${stats.vendors.paid} via FedaPay`} color="text-primary" />
                  <StatCard label="Via FedaPay" value={stats.vendors.paid} sub="paiement confirmé" />
                  <StatCard label="Validés admin" value={stats.vendors.admin} sub="par l'admin" />
                </div>
                <div className="grid grid-cols-3 gap-3">
                  <StatCard label="Publicités total" value={stats.ads.total} sub={`${stats.ads.paid} via FedaPay`} color="text-primary" />
                  <StatCard label="Via FedaPay" value={stats.ads.paid} sub="paiement confirmé" />
                  <StatCard label="Via Admin" value={stats.ads.admin} sub="ajouté par l'admin" />
                </div>
                <div className="grid grid-cols-3 gap-3">
                  <StatCard label="Événements total" value={stats.events.total} sub={`${stats.events.paid} via FedaPay`} color="text-primary" />
                  <StatCard label="Via FedaPay" value={stats.events.paid} sub="paiement confirmé" />
                  <StatCard label="Via Admin" value={stats.events.admin} sub="ajouté par l'admin" />
                </div>
                <div className="grid grid-cols-3 gap-3">
                  <StatCard label="Services total" value={stats.services.total} sub={`${stats.services.paid} via FedaPay`} color="text-primary" />
                  <StatCard label="Via FedaPay" value={stats.services.paid} sub="paiement confirmé" />
                  <StatCard label="Via Admin" value={stats.services.admin} sub="ajouté par l'admin" />
                </div>
                {stats.expiringSoon.length > 0 && (
                  <div className="bg-amber-50 border border-amber-200 rounded-xl p-4">
                    <h3 className="text-sm font-semibold text-amber-800 mb-3 flex items-center gap-2">
                      <ShieldAlert className="w-4 h-4" />
                      {stats.expiringSoon.length} boutique(s) expirent dans 3 jours
                    </h3>
                    <div className="space-y-2">
                      {stats.expiringSoon.map((v) => (
                        <div key={v.id} className="flex items-center justify-between text-sm bg-white rounded-lg px-3 py-2 border border-amber-100">
                          <span className="font-medium">{v.firstName} {v.lastName}</span>
                          <div className="flex items-center gap-2">
                            <span className="text-xs text-muted-foreground">{v.phone}</span>
                            <button
                              onClick={() => openWhatsApp(`https://wa.me/${waPhone(v.phone)}?text=${encodeURIComponent(`Bonjour ${v.firstName}, votre abonnement TogoMarket expire bientôt. Renouvelez pour 1 000 FCFA.`)}`)}
                              className="text-xs bg-green-500 text-white rounded-full px-2 py-0.5 hover:bg-green-600"
                            >
                              WhatsApp
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
                <div className="bg-card border rounded-xl p-4">
                  <h3 className="text-sm font-semibold mb-3">Nettoyage du stockage</h3>
                  <p className="text-xs text-muted-foreground mb-3">Supprime les fichiers images orphelins non liés à une annonce.</p>
                  <Button
                    variant="outline"
                    size="sm"
                    className="text-destructive border-destructive/30 hover:bg-destructive/10"
                    onClick={() => {
                      storageCleanup.mutate(
                        { data: { password } },
                        {
                          onSuccess: (r) => toast({ title: "Nettoyage terminé", description: `${r.deleted} fichier(s) supprimé(s).` }),
                          onError: () => toast({ title: "Erreur lors du nettoyage", variant: "destructive" }),
                        }
                      );
                    }}
                    disabled={storageCleanup.isPending}
                  >
                    <RefreshCw className={`w-3.5 h-3.5 mr-2 ${storageCleanup.isPending ? "animate-spin" : ""}`} />
                    {storageCleanup.isPending ? "Nettoyage en cours…" : "Nettoyer les orphelins"}
                  </Button>
                </div>
              </>
            ) : statsLoading ? (
              <div className="flex items-center justify-center py-20">
                <RefreshCw className="w-6 h-6 animate-spin text-muted-foreground" />
              </div>
            ) : (
              <p className="text-center text-muted-foreground py-10">
                {statsError ?? "Cliquez sur Actualiser pour charger les stats."}
              </p>
            )}
          </div>
        )}

        {/* ── ANNONCES EN ATTENTE ───────────────────────────────── */}
        {tab === "pending" && (
          <div className="space-y-6">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold">Annonces en attente ({pendingListings.length})</h2>
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  loadPending();
                  loadPublishedListings(publishedListingsPage, appliedPublishedListingsSearch);
                }}
                disabled={pendingLoading || getPublishedListings.isPending}
              >
                <RefreshCw className={`w-3.5 h-3.5 mr-1.5 ${pendingLoading || getPublishedListings.isPending ? "animate-spin" : ""}`} />
                Actualiser
              </Button>
            </div>

            {/* ── ANNONCES ÉPINGLÉES ── */}
            <section className="rounded-xl border border-amber-200 bg-amber-50/50 p-4 space-y-3">
              <div className="flex items-center gap-2">
                <Pin className="w-4 h-4 text-amber-600 fill-amber-500" />
                <h3 className="font-semibold">Annonces épinglées ({pinnedListings.length})</h3>
              </div>
              {getPublishedListings.isPending && !publishedListingsData ? (
                <div className="flex justify-center py-8">
                  <RefreshCw className="w-5 h-5 animate-spin text-muted-foreground" />
                </div>
              ) : getPublishedListings.isError && !publishedListingsData ? (
                <p className="text-sm text-destructive">Impossible de charger les annonces publiées.</p>
              ) : pinnedListings.length === 0 ? (
                <p className="text-sm text-muted-foreground">Aucune annonce n'est actuellement épinglée.</p>
              ) : (
                <div className="grid gap-3 md:grid-cols-2">
                  {pinnedListings.map((listing) => (
                    <div key={listing.id} className="flex items-center gap-3 rounded-lg border border-amber-200 bg-background p-3">
                      {listing.images?.[0] && (
                        <AdminMediaThumb
                          path={listing.images[0]}
                          onClick={() => {
                            setViewerImages(listing.images.filter((path) => !isVideoMedia(path) && !path.startsWith("v:")));
                            setViewerIndex(0);
                          }}
                          onVideoClick={(url) => setVideoPlayerUrl(url)}
                        />
                      )}
                      <div className="min-w-0 flex-1">
                        <p className="font-semibold truncate">{listing.name}</p>
                        <p className="text-sm text-muted-foreground truncate">
                          {listing.price.toLocaleString("fr-FR")} FCFA · {listing.sector}
                        </p>
                      </div>
                      <div className="flex flex-shrink-0 flex-col gap-2">
                        <Button
                          variant="outline"
                          size="sm"
                          className="border-amber-300 text-amber-700 hover:bg-amber-100"
                          onClick={() => handlePinListing(listing.id)}
                          disabled={pinListing.isPending || deleteListing.isPending}
                        >
                          <Pin className="w-3.5 h-3.5 mr-1 fill-amber-500" />
                          Désépingler
                        </Button>
                        <Button
                          variant="destructive"
                          size="sm"
                          onClick={() => handleDeleteListing(listing.id)}
                          disabled={deleteListing.isPending || pinListing.isPending}
                        >
                          <Trash2 className="w-3.5 h-3.5 mr-1" />
                          Supprimer
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* ── ANNONCES PUBLIÉES ── */}
            <section className="rounded-xl border bg-card p-4 space-y-3">
              <div className="flex items-center justify-between gap-3">
                <h3 className="font-semibold">Annonces publiées ({publishedListingsData?.total ?? 0})</h3>
                {getPublishedListings.isPending && publishedListingsData && (
                  <RefreshCw className="w-4 h-4 animate-spin text-muted-foreground" />
                )}
              </div>
              <form
                className="flex flex-col gap-2 sm:flex-row"
                onSubmit={(event) => {
                  event.preventDefault();
                  const search = publishedListingsSearch.trim();
                  setAppliedPublishedListingsSearch(search);
                  loadPublishedListings(1, search);
                }}
              >
                <div className="relative flex-1">
                  <Search className="absolute left-3 top-1/2 w-4 h-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    value={publishedListingsSearch}
                    onChange={(event) => setPublishedListingsSearch(event.target.value)}
                    placeholder="Rechercher par titre, téléphone, secteur ou lieu"
                    className="pl-9"
                  />
                </div>
                <Button type="submit" variant="outline" disabled={getPublishedListings.isPending}>
                  Rechercher
                </Button>
              </form>
              {getPublishedListings.isPending && !publishedListingsData ? (
                <div className="flex justify-center py-8">
                  <RefreshCw className="w-5 h-5 animate-spin text-muted-foreground" />
                </div>
              ) : getPublishedListings.isError && !publishedListingsData ? (
                <p className="text-sm text-destructive">Impossible de charger les annonces publiées.</p>
              ) : publishedListings.length === 0 ? (
                <p className="text-sm text-muted-foreground">Aucune annonce publiée.</p>
              ) : (
                <div className="space-y-2">
                  {publishedListings.map((listing) => (
                    <div key={listing.id} className="flex items-center gap-3 rounded-lg border p-3">
                      {listing.images?.[0] && (
                        <AdminMediaThumb
                          path={listing.images[0]}
                          onClick={() => {
                            setViewerImages(listing.images.filter((path) => !isVideoMedia(path) && !path.startsWith("v:")));
                            setViewerIndex(0);
                          }}
                          onVideoClick={(url) => setVideoPlayerUrl(url)}
                        />
                      )}
                      <div className="min-w-0 flex-1">
                        <p className="font-semibold truncate">{listing.name}</p>
                        <p className="text-sm text-muted-foreground truncate">
                          {listing.price.toLocaleString("fr-FR")} FCFA · {listing.sector} · {listing.location}
                        </p>
                        {listing.phone && (
                          <p className="text-xs text-muted-foreground mt-1">
                            <Phone className="w-3 h-3 inline mr-1" />
                            {listing.phone}
                          </p>
                        )}
                      </div>
                      <div className="flex flex-shrink-0 flex-col gap-2">
                        <Button
                          variant={listing.pinned ? "default" : "outline"}
                          size="sm"
                          onClick={() => handlePinListing(listing.id)}
                          disabled={pinListing.isPending || deleteListing.isPending}
                          className={listing.pinned ? "bg-amber-500 hover:bg-amber-600 text-white" : ""}
                        >
                          <Pin className={`w-3.5 h-3.5 mr-1 ${listing.pinned ? "fill-white" : ""}`} />
                          {listing.pinned ? "Désépingler" : "Épingler"}
                        </Button>
                        <Button
                          variant="destructive"
                          size="sm"
                          onClick={() => handleDeleteListing(listing.id)}
                          disabled={deleteListing.isPending || pinListing.isPending}
                        >
                          <Trash2 className="w-3.5 h-3.5 mr-1" />
                          Supprimer
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
              {publishedListingsData && publishedListingsData.total > 0 && (
                <div className="flex flex-col items-center justify-between gap-2 border-t pt-3 sm:flex-row">
                  <p className="text-sm text-muted-foreground">
                    Page {publishedListingsData.page} · {publishedListingsData.total} annonce(s)
                  </p>
                  <div className="flex gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => loadPublishedListings(
                        publishedListingsPage - 1,
                        appliedPublishedListingsSearch,
                      )}
                      disabled={publishedListingsPage <= 1 || getPublishedListings.isPending}
                    >
                      Précédent
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => loadPublishedListings(
                        publishedListingsPage + 1,
                        appliedPublishedListingsSearch,
                      )}
                      disabled={!publishedListingsData.hasMore || getPublishedListings.isPending}
                    >
                      Suivant
                    </Button>
                  </div>
                </div>
              )}
            </section>

            {pendingLoading ? (
              <div className="flex justify-center py-16"><RefreshCw className="w-6 h-6 animate-spin text-muted-foreground" /></div>
            ) : pendingListings.length === 0 ? (
              <div className="text-center py-16 text-muted-foreground">
                <CheckCircle className="w-12 h-12 mx-auto mb-3 text-green-500 opacity-50" />
                <p className="font-medium">Aucune annonce en attente</p>
              </div>
            ) : (
              <>
              <div className="space-y-3">
                {pendingListings.map((listing) => (
                  <div
                    key={listing.id}
                    className="bg-card border rounded-xl p-4 space-y-3 cursor-pointer hover:border-primary/50 hover:shadow-md transition-all"
                    onClick={() => setSelectedPendingListing(listing)}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 mb-0.5">
                          <p className="font-semibold truncate">{listing.name}</p>
                          <ExternalLink className="w-3.5 h-3.5 text-muted-foreground flex-shrink-0" />
                        </div>
                        <p className="text-sm text-muted-foreground">{listing.price.toLocaleString("fr-FR")} FCFA · {listing.sector} · {listing.location}</p>
                        <p className="text-xs text-muted-foreground mt-1">
                          <Phone className="w-3 h-3 inline mr-1" />
                          {listing.phone}
                        </p>
                      </div>
                      <div className="flex gap-2 flex-shrink-0" onClick={(e) => e.stopPropagation()}>
                        <Button size="sm" className="h-8 bg-green-600 hover:bg-green-700" onClick={() => handleApprove(listing.id)}>
                          <CheckCircle className="w-3.5 h-3.5 mr-1" />
                          Approuver
                        </Button>
                        <Button size="sm" variant="destructive" className="h-8" onClick={() => handleDeleteListing(listing.id)}>
                          <Trash2 className="w-3.5 h-3.5" />
                        </Button>
                      </div>
                    </div>
                    {listing.images && listing.images.length > 0 && (
                      <div className="flex gap-2 overflow-x-auto" onClick={(e) => e.stopPropagation()}>
                        {listing.images.map((img, i) => (
                          <AdminMediaThumb
                            key={i}
                            path={img}
                            onClick={() => { setViewerImages(listing.images.filter(p => !isVideoMedia(p) && !p.startsWith("v:"))); setViewerIndex(0); }}
                            onVideoClick={(url) => setVideoPlayerUrl(url)}
                          />
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>

              {/* ── MODAL DÉTAIL ANNONCE EN ATTENTE ── */}
              <Dialog open={!!selectedPendingListing} onOpenChange={(o) => { if (!o) setSelectedPendingListing(null); }}>
                <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto p-0">
                  {/* Images */}
                  {selectedPendingListing?.images && selectedPendingListing.images.length > 0 && (
                    <div className="relative">
                      <div className="flex overflow-x-auto snap-x snap-mandatory">
                        {selectedPendingListing.images.map((img, i) => (
                          <AdminMediaSlide
                            key={i}
                            path={img}
                            onClick={() => { setViewerImages(selectedPendingListing.images); setViewerIndex(i); }}
                          />
                        ))}
                      </div>
                      {selectedPendingListing.images.length > 1 && (
                        <div className="absolute bottom-2 left-0 right-0 flex justify-center gap-1">
                          {selectedPendingListing.images.map((_, i) => (
                            <span key={i} className="w-1.5 h-1.5 rounded-full bg-white/70" />
                          ))}
                        </div>
                      )}
                      <div className="absolute top-2 right-2 bg-black/50 text-white text-xs px-2 py-1 rounded-full">
                        {selectedPendingListing.images.length} photo{selectedPendingListing.images.length > 1 ? "s" : ""}
                      </div>
                    </div>
                  )}

                  <div className="p-5 space-y-4">
                    <DialogHeader>
                      <DialogTitle className="text-xl leading-tight">{selectedPendingListing?.name}</DialogTitle>
                    </DialogHeader>

                    {/* Prix */}
                    <p className="text-2xl font-bold text-primary">
                      {selectedPendingListing?.price.toLocaleString("fr-FR")} FCFA
                    </p>

                    {/* Détails en grille */}
                    <div className="grid grid-cols-2 gap-3 text-sm">
                      <div className="flex items-start gap-2">
                        <Tag className="w-4 h-4 flex-shrink-0 mt-0.5 text-muted-foreground" />
                        <div>
                          <p className="text-[11px] uppercase tracking-wide font-medium text-muted-foreground/70">Secteur</p>
                          <p className="font-semibold">{selectedPendingListing?.sector}</p>
                        </div>
                      </div>
                      <div className="flex items-start gap-2">
                        <MapPin className="w-4 h-4 flex-shrink-0 mt-0.5 text-muted-foreground" />
                        <div>
                          <p className="text-[11px] uppercase tracking-wide font-medium text-muted-foreground/70">Localisation</p>
                          <p className="font-semibold">
                            {selectedPendingListing?.location}
                            {selectedPendingListing?.country && selectedPendingListing.country !== "Togo" ? ` — ${selectedPendingListing.country}` : ""}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-start gap-2">
                        <Phone className="w-4 h-4 flex-shrink-0 mt-0.5 text-muted-foreground" />
                        <div>
                          <p className="text-[11px] uppercase tracking-wide font-medium text-muted-foreground/70">Téléphone vendeur</p>
                          <p className="font-semibold">{selectedPendingListing?.phone}</p>
                        </div>
                      </div>
                      <div className="flex items-start gap-2">
                        <Clock3 className="w-4 h-4 flex-shrink-0 mt-0.5 text-muted-foreground" />
                        <div>
                          <p className="text-[11px] uppercase tracking-wide font-medium text-muted-foreground/70">Soumise le</p>
                          <p className="font-semibold">
                            {selectedPendingListing && new Date(selectedPendingListing.createdAt).toLocaleString("fr-FR", { day: "2-digit", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit" })}
                          </p>
                        </div>
                      </div>
                    </div>

                    <div className="text-xs text-muted-foreground">
                      <span className="bg-muted px-2 py-0.5 rounded-full">ID #{selectedPendingListing?.id}</span>
                    </div>

                    {/* Actions */}
                    <DialogFooter className="flex gap-2 pt-2 sm:flex-row flex-col">
                      <Button
                        variant="destructive"
                        className="flex-1"
                        onClick={() => { if (selectedPendingListing) { handleDeleteListing(selectedPendingListing.id); setSelectedPendingListing(null); } }}
                      >
                        <Trash2 className="w-4 h-4 mr-2" />
                        Supprimer
                      </Button>
                      <Button
                        className="flex-1 bg-green-600 hover:bg-green-700"
                        onClick={() => { if (selectedPendingListing) { handleApprove(selectedPendingListing.id); setSelectedPendingListing(null); } }}
                      >
                        <CheckCircle className="w-4 h-4 mr-2" />
                        Approuver
                      </Button>
                    </DialogFooter>
                  </div>
                </DialogContent>
              </Dialog>
              </>
            )}
          </div>
        )}

        {/* ── LIVRAISONS ───────────────────────────────────────── */}
        {tab === "delivery" && isSuperAdmin && (
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-bold">Livraisons ({deliveryOrders.length})</h2>
                <p className="text-sm text-muted-foreground">
                  Assignez un livreur aux commandes et suivez leur état.
                </p>
              </div>
              <Button variant="outline" size="sm" onClick={() => { void loadDeliveryDashboard(); }} disabled={deliveryOrdersLoading || availableDriversLoading}>
                <RefreshCw className={`w-3.5 h-3.5 mr-1.5 ${(deliveryOrdersLoading || availableDriversLoading) ? "animate-spin" : ""}`} />
                Actualiser
              </Button>
            </div>

            <div className="rounded-xl border bg-card p-4">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="font-semibold text-sm">Livreurs disponibles</p>
                  <p className="text-xs text-muted-foreground">Ces profils peuvent être sélectionnés pour une nouvelle commande.</p>
                </div>
                <span className="text-sm font-semibold text-primary">{availableDrivers.length}</span>
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                {availableDrivers.length === 0 ? (
                  <span className="text-sm text-muted-foreground">Aucun livreur disponible actuellement.</span>
                ) : availableDrivers.map((driver) => (
                  <span key={driver.id} className="inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs font-medium bg-primary/5 border-primary/20 text-primary">
                    {driver.firstName} {driver.lastName}
                  </span>
                ))}
              </div>
            </div>

            {deliveryOrdersLoading ? (
              <div className="flex justify-center py-16"><RefreshCw className="w-6 h-6 animate-spin text-muted-foreground" /></div>
            ) : deliveryOrders.length === 0 ? (
              <div className="rounded-xl border bg-card p-8 text-center text-muted-foreground">
                <Truck className="w-10 h-10 mx-auto mb-3 opacity-30" />
                <p>Aucune commande livraison enregistrée.</p>
              </div>
            ) : (
              <div className="space-y-3">
                {deliveryOrders.map((order) => {
                  const hasPendingResponse = order.assignment?.acceptanceStatus === "pending_driver_response";
                  const isAccepted = order.assignment?.acceptanceStatus === "accepted_by_driver";
                  const currentDriverLabel = order.assignment?.driver
                    ? `${order.assignment.driver.firstName} ${order.assignment.driver.lastName}`
                    : "—";
                  return (
                    <div key={order.id} className="rounded-xl border bg-card p-4 space-y-4">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="space-y-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <h3 className="font-semibold">Commande #{order.id}</h3>
                            <span className="text-xs rounded-full px-2 py-0.5 bg-muted text-muted-foreground">{order.status}</span>
                            {order.assignment && (
                              <span className={`text-xs rounded-full px-2 py-0.5 font-medium ${
                                isAccepted ? "bg-green-100 text-green-700" : "bg-amber-100 text-amber-700"
                              }`}>
                                {getDeliveryAssignmentStatusLabel(order.assignment.acceptanceStatus)}
                              </span>
                            )}
                          </div>
                          <p className="text-sm text-muted-foreground">{order.firstName} {order.lastName} — {order.phone}</p>
                        </div>
                        <div className="text-sm text-muted-foreground">
                          {new Date(order.createdAt).toLocaleString("fr-FR")}
                        </div>
                      </div>

                      <div className="grid gap-3 md:grid-cols-3 text-sm">
                        <div className="rounded-lg border bg-muted/20 p-3">
                          <p className="text-xs uppercase tracking-wide text-muted-foreground">Description</p>
                          <p className="mt-1 font-medium text-foreground whitespace-pre-wrap">{order.description}</p>
                        </div>
                        <div className="rounded-lg border bg-muted/20 p-3">
                          <p className="text-xs uppercase tracking-wide text-muted-foreground">Montants</p>
                          <p className="mt-1 text-foreground">Article: <span className="font-medium">{new Intl.NumberFormat("fr-FR").format(order.articlePriceLocked)} FCFA</span></p>
                          <p className="text-foreground">Transport: <span className="font-medium">{order.transportFeeLocked != null ? `${new Intl.NumberFormat("fr-FR").format(order.transportFeeLocked)} FCFA` : "—"}</span></p>
                          <p className="text-foreground">Distance: <span className="font-medium">{order.distanceLockedKm != null ? `${order.distanceLockedKm} km` : "—"}</span></p>
                        </div>
                        <div className="rounded-lg border bg-muted/20 p-3">
                          <p className="text-xs uppercase tracking-wide text-muted-foreground">Livreur actuel</p>
                          <p className="mt-1 font-medium text-foreground">{currentDriverLabel}</p>
                          <p className="text-foreground">{order.assignment?.driver?.phone ?? "—"}</p>
                          {order.assignment?.assignmentExpiresAt && (
                            <p className="text-xs text-muted-foreground mt-1">Expiration: {new Date(order.assignment.assignmentExpiresAt).toLocaleString("fr-FR")}</p>
                          )}
                        </div>
                      </div>

                      {isAccepted && order.assignment && (
                        <AdminDeliverySupervisor
                          deliveryJobId={order.assignment.id}
                          orderStatus={order.status}
                          adminCode={password}
                        />
                      )}

                      <div className="flex flex-col gap-2 md:flex-row md:items-center">
                        <div className="flex-1 space-y-1">
                          {isAccepted || hasPendingResponse ? (
                            <>
                              <p className="text-xs font-medium text-muted-foreground">Livreur assigné</p>
                              <div className="h-10 w-full rounded-md border bg-muted/20 px-3 text-sm flex items-center">
                                {currentDriverLabel}
                              </div>
                            </>
                          ) : (
                            <>
                              <label htmlFor={`delivery-driver-${order.id}`} className="text-xs font-medium text-muted-foreground">
                                Livreur disponible
                              </label>
                              <select
                                id={`delivery-driver-${order.id}`}
                                className="h-10 w-full rounded-md border bg-background px-3 text-sm"
                                aria-label={`Livreur pour la commande ${order.id}`}
                                value={selectedDriverByOrder[order.id] ?? ""}
                                onChange={(event) => setSelectedDriverByOrder((current) => ({ ...current, [order.id]: event.target.value }))}
                                disabled={availableDriversLoading || assigningOrderId !== null}
                              >
                                <option value="">Choisir un livreur disponible…</option>
                                {availableDrivers.map((driver) => (
                                  <option key={driver.id} value={String(driver.id)}>
                                    {driver.firstName} {driver.lastName} — {driver.phone}
                                  </option>
                                ))}
                              </select>
                            </>
                          )}
                        </div>
                        <Button
                          onClick={() => { void handleAssignDriver(order); }}
                          disabled={isAccepted || hasPendingResponse || assigningOrderId !== null || !selectedDriverByOrder[order.id]}
                        >
                          {assigningOrderId === order.id ? <RefreshCw className="w-4 h-4 mr-1.5 animate-spin" /> : <Truck className="w-4 h-4 mr-1.5" />}
                          {order.assignment && !isAccepted && !hasPendingResponse ? "Réassigner le livreur" : "Assigner le livreur"}
                        </Button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {tab === "drivers" && isSuperAdmin && (
          <AdminDrivers adminCode={password} isSuperAdmin={isSuperAdmin} orders={deliveryOrders} />
        )}

        {tab === "accounting" && isSuperAdmin && (
          <SuperadminAccountingView adminCode={password} />
        )}

        {tab === "operations" && isSuperAdmin && (
          <div className="space-y-6">
            <BlockedPayoutsPanel adminCode={password} />
            <DeliveryOperationsOverview adminCode={password} />
          </div>
        )}

        {tab === "wallets" && isSuperAdmin && (
          <WalletsPayoutMonitoring adminCode={password} />
        )}

        {tab === "entertainment" && isSuperAdmin && (
          <EntertainmentAdmin adminCode={password} />
        )}

        {/* ── VENDEURS ─────────────────────────────────────────── */}
        {tab === "vendors" && (
          <div className="space-y-4">
            {isSuperAdmin && (
              <div className="border border-primary/20 rounded-xl overflow-hidden bg-primary/5">
                <button
                  type="button"
                  onClick={() => setBroadcastOpen((v) => !v)}
                  className="w-full flex items-center justify-between gap-2 px-4 py-3 text-left hover:bg-primary/10 transition-colors"
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <Megaphone className="w-4 h-4 text-primary flex-shrink-0" />
                    <span className="text-sm font-semibold text-primary">Message à tous les vendeurs</span>
                  </span>
                  {broadcastOpen ? <ChevronUp className="w-4 h-4 text-primary flex-shrink-0" /> : <ChevronDown className="w-4 h-4 text-primary flex-shrink-0" />}
                </button>
                {broadcastOpen && (
                <div className="px-4 pb-4 pt-3 space-y-3 border-t border-primary/10">
                  <p className="text-sm text-muted-foreground">
                    Ce message sera envoyé à <strong>tous les vendeurs vérifiés</strong> dans leur onglet Messages, sous le nom <strong>TogoMarket</strong>.
                  </p>
                  <textarea
                    className="w-full border rounded-lg px-3 py-2 text-sm resize-none focus:outline-none focus:ring-2 focus:ring-primary/40 bg-card"
                    rows={4}
                    placeholder="Rédigez votre message de diffusion ici…"
                    value={broadcastMsg}
                    onChange={(e) => { setBroadcastMsg(e.target.value); setBroadcastResult(null); }}
                    maxLength={1000}
                  />
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs text-muted-foreground">{broadcastMsg.length}/1000</span>
                    <Button
                      size="sm"
                      className="h-8 text-xs gap-1.5"
                      disabled={!broadcastMsg.trim() || broadcastLoading}
                      onClick={async () => {
                        setBroadcastLoading(true);
                        setBroadcastResult(null);
                        try {
                          const res = await fetch("/api/admin/broadcast-message", {
                            method: "POST",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({ password, message: broadcastMsg.trim() }),
                          });
                          if (res.status === 403) { setBroadcastResult("forbidden"); return; }
                          if (!res.ok) { setBroadcastResult("error"); return; }
                          const data = await res.json() as { sent: number };
                          setBroadcastResult({ sent: data.sent });
                          setBroadcastMsg("");
                        } catch { setBroadcastResult("error"); }
                        finally { setBroadcastLoading(false); }
                      }}
                    >
                      <Megaphone className="w-3.5 h-3.5" />
                      {broadcastLoading ? "Envoi en cours…" : "Envoyer à tous"}
                    </Button>
                  </div>
                  {broadcastResult === "forbidden" && (
                    <p className="text-xs text-destructive font-medium">Non autorisé — réservé au superadmin.</p>
                  )}
                  {broadcastResult === "error" && (
                    <p className="text-xs text-destructive font-medium">Erreur lors de l'envoi. Le message a peut-être déjà été remis à une partie des vendeurs : vérifiez dans l'onglet Messages d'un vendeur avant de réessayer, pour éviter les doublons.</p>
                  )}
                  {broadcastResult !== null && broadcastResult !== "forbidden" && broadcastResult !== "error" && (
                    <p className="text-xs text-green-700 font-medium">
                      ✓ Envoi lancé vers {broadcastResult.sent} vendeur{broadcastResult.sent > 1 ? "s" : ""}. La livraison se poursuit en arrière-plan (quelques minutes).
                    </p>
                  )}
                </div>
                )}
              </div>
            )}
            {isSuperAdmin && <VendorDetailsPanel adminCode={password} />}
            {isSuperAdmin && (
              <div className="border border-amber-300 rounded-xl overflow-hidden bg-amber-50/50">
                <button
                  type="button"
                  onClick={handleToggleVip}
                  className="w-full flex items-center justify-between gap-2 px-4 py-3 text-left hover:bg-amber-50 transition-colors"
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <Crown className="w-4 h-4 text-amber-600 flex-shrink-0" />
                    <span className="text-sm font-semibold text-amber-800">Zone VIP — boutiques sans expiration</span>
                  </span>
                  {vipOpen ? <ChevronUp className="w-4 h-4 text-amber-700 flex-shrink-0" /> : <ChevronDown className="w-4 h-4 text-amber-700 flex-shrink-0" />}
                </button>
                {vipOpen && (
                  <div className="px-4 pb-4 pt-3 space-y-3 border-t border-amber-200">
                    <p className="text-sm text-muted-foreground">
                      Saisissez le <strong>numéro d'une boutique</strong> pour qu'elle n'expire plus. Retirée de la liste, elle retrouve une expiration normale.
                    </p>
                    <div className="flex items-center gap-2">
                      <Input
                        className="bg-card"
                        inputMode="numeric"
                        placeholder="N° de la boutique (ex : 12)"
                        value={vipInput}
                        onChange={(e) => setVipInput(e.target.value.replace(/\D/g, ""))}
                        onKeyDown={(e) => { if (e.key === "Enter" && vipInput.trim() && !vipBusy) handleAddVip(); }}
                      />
                    </div>
                    <div className="flex items-center gap-2">
                      <select
                        className="flex-1 min-w-0 h-9 border rounded-md px-2 text-sm bg-card focus:outline-none focus:ring-2 focus:ring-primary/40"
                        value={vipDuration}
                        onChange={(e) => setVipDuration(e.target.value as "unlimited" | "1y")}
                      >
                        <option value="unlimited">Illimitée (n'expire jamais)</option>
                        <option value="1y">1 an</option>
                      </select>
                      <Button
                        size="sm"
                        className="h-9 text-xs gap-1.5 flex-shrink-0"
                        disabled={!vipInput.trim() || vipBusy}
                        onClick={handleAddVip}
                      >
                        <Crown className="w-3.5 h-3.5" />
                        Ajouter
                      </Button>
                    </div>
                    <div className="space-y-2">
                      <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                        Boutiques VIP ({vipList.length})
                      </p>
                      {vipLoading ? (
                        <div className="flex justify-center py-4"><RefreshCw className="w-4 h-4 animate-spin text-muted-foreground" /></div>
                      ) : vipList.length === 0 ? (
                        <p className="text-sm text-muted-foreground py-2">Aucune boutique VIP pour l'instant.</p>
                      ) : (
                        vipList.map((v) => (
                          <div key={v.vendorId} className="flex items-center justify-between gap-2 bg-card border rounded-lg px-3 py-2">
                            <div className="min-w-0">
                              <p className="text-sm font-semibold truncate">
                                {v.firstName} {v.lastName}
                                <span className="text-muted-foreground font-normal text-xs ml-2">N°{v.vendorId}</span>
                              </p>
                              <p className="text-xs text-muted-foreground truncate">
                                {v.phone} · {v.vipUntil
                                  ? `${new Date(v.vipUntil) <= new Date() ? "Terminé le" : "Jusqu'au"} ${new Date(v.vipUntil).toLocaleDateString("fr-FR")}`
                                  : "Illimitée"}
                              </p>
                            </div>
                            <Button
                              size="sm"
                              variant="ghost"
                              className="h-8 w-8 p-0 text-destructive flex-shrink-0"
                              disabled={vipBusy}
                              aria-label={`Retirer la boutique N°${v.vendorId} de la liste VIP`}
                              onClick={() => handleRemoveVip(v)}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </Button>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}
            {isSuperAdmin && (
              <div className="border rounded-xl overflow-hidden bg-card">
                <button
                  type="button"
                  onClick={() => setGiftOpen((v) => !v)}
                  className="w-full flex items-center justify-between gap-2 px-4 py-3 text-left hover:bg-muted/40 transition-colors"
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <Calendar className="w-4 h-4 text-primary flex-shrink-0" />
                    <span className="text-sm font-semibold">Offrir des jours à toutes les boutiques</span>
                  </span>
                  {giftOpen ? <ChevronUp className="w-4 h-4 text-muted-foreground flex-shrink-0" /> : <ChevronDown className="w-4 h-4 text-muted-foreground flex-shrink-0" />}
                </button>
                {giftOpen && (
                <div className="px-4 pb-4 pt-3 space-y-3 border-t">
                <p className="text-sm text-muted-foreground">
                  Ajoute ce nombre de jours à la date d'expiration de <strong>toutes les boutiques actives</strong>. Les boutiques VIP ne sont pas concernées.
                </p>
                <div className="flex items-center gap-2">
                  <Input
                    className="bg-card"
                    inputMode="numeric"
                    placeholder="Nombre de jours (ex : 7)"
                    value={giftDays}
                    onChange={(e) => setGiftDays(e.target.value.replace(/\D/g, "").slice(0, 3))}
                    onKeyDown={(e) => { if (e.key === "Enter" && giftDays.trim() && !giftBusy) handleGiftDays(); }}
                  />
                  <Button
                    size="sm"
                    className="h-9 text-xs gap-1.5 flex-shrink-0"
                    disabled={!giftDays.trim() || giftBusy}
                    onClick={handleGiftDays}
                  >
                    <Calendar className="w-3.5 h-3.5" />
                    {giftBusy ? "En cours…" : "Offrir"}
                  </Button>
                </div>
                <label className="flex items-center gap-2 text-xs text-muted-foreground cursor-pointer">
                  <input
                    type="checkbox"
                    checked={giftIncludeExpired}
                    onChange={(e) => setGiftIncludeExpired(e.target.checked)}
                  />
                  Inclure aussi les boutiques déjà expirées (elles repartent d'aujourd'hui)
                </label>
                </div>
                )}
              </div>
            )}
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-lg font-bold">Vendeurs ({vendors.length})</h2>
              <div className="flex items-center gap-2">
                <Button variant="outline" size="sm" onClick={loadVendors} disabled={vendorsLoading}>
                  <RefreshCw className={`w-3.5 h-3.5 mr-1.5 ${vendorsLoading ? "animate-spin" : ""}`} />
                  Actualiser
                </Button>
              </div>
            </div>
            <div className="relative">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
              <Input
                className="pl-9"
                placeholder="Rechercher par nom, téléphone ou n° boutique…"
                value={vendorSearch}
                onChange={(e) => setVendorSearch(e.target.value)}
              />
            </div>
            {vendorsLoading ? (
              <div className="flex justify-center py-16"><RefreshCw className="w-6 h-6 animate-spin text-muted-foreground" /></div>
            ) : filteredVendors.length === 0 ? (
              <div className="text-center py-16 text-muted-foreground">
                <Users className="w-12 h-12 mx-auto mb-3 opacity-30" />
                <p>Aucun vendeur trouvé</p>
              </div>
            ) : (
              <div className="space-y-2">
                {filteredVendors.map((v) => {
                  const stat = contactStats.find((s) => s.vendorPhone === v.phone);
                  const isExpanded = expandedVendorId === v.id;
                  const daysLeft = v.daysUntilExpiry ?? null;
                  const expired = daysLeft !== null && daysLeft <= 0;
                  const expiringSoon = daysLeft !== null && daysLeft > 0 && daysLeft <= 3;

                  return (
                    <div key={v.id} className={`bg-card border rounded-xl overflow-hidden ${expired ? "border-red-200 bg-red-50/30" : expiringSoon ? "border-amber-200 bg-amber-50/30" : ""}`}>
                      <button
                        className="w-full flex items-center justify-between gap-3 p-3 hover:bg-muted/30 transition-colors text-left"
                        onClick={() => setExpandedVendorId(isExpanded ? null : v.id)}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="w-9 h-9 rounded-full bg-primary/10 flex items-center justify-center flex-shrink-0 text-primary font-bold text-sm">
                            {v.firstName.charAt(0)}{v.lastName.charAt(0)}
                          </div>
                          <div className="min-w-0">
                            <p className="font-semibold text-sm">
                              {v.firstName} {v.lastName}
                              <span className="text-muted-foreground font-normal text-xs ml-2">N°{v.id}</span>
                            </p>
                            <p className="text-xs text-muted-foreground">{v.phone}</p>
                          </div>
                        </div>
                        <div className="flex items-center gap-2 flex-shrink-0">
                          {expired && <span className="text-xs bg-red-100 text-red-700 rounded-full px-2 py-0.5 font-medium">Expiré</span>}
                          {expiringSoon && <span className="text-xs bg-amber-100 text-amber-700 rounded-full px-2 py-0.5 font-medium">{daysLeft}j</span>}
                          {!expired && !expiringSoon && daysLeft !== null && (
                            daysLeft > VIP_DAYS_THRESHOLD
                              ? <span className="text-xs bg-amber-100 text-amber-700 rounded-full px-2 py-0.5 font-medium">VIP</span>
                              : <span className="text-xs bg-green-100 text-green-700 rounded-full px-2 py-0.5 font-medium">{daysLeft}j</span>
                          )}
                          <span className={`text-xs rounded-full px-2 py-0.5 font-medium ${v.isPublished ? "bg-green-100 text-green-700" : "bg-gray-100 text-gray-500"}`}>
                            {v.isPublished ? "Actif" : "Inactif"}
                          </span>
                          {isExpanded ? <ChevronUp className="w-4 h-4 text-muted-foreground" /> : <ChevronDown className="w-4 h-4 text-muted-foreground" />}
                        </div>
                      </button>

                      {isExpanded && (
                        <div className="border-t px-3 pb-3 pt-3 space-y-3">
                          <div className="grid grid-cols-2 gap-2 text-xs">
                            <div><span className="text-muted-foreground">Statut paiement : </span><span className="font-medium">{v.paymentStatus ?? "—"}</span></div>
                            <div><span className="text-muted-foreground">Validation : </span><span className="font-medium">{v.validationMethod ?? "—"}</span></div>
                            <div><span className="text-muted-foreground">Expiration : </span><span className="font-medium">{v.expiryDate ? new Date(v.expiryDate).toLocaleDateString("fr-FR") : "—"}</span></div>
                            <div><span className="text-muted-foreground">Contacts débloqués : </span><span className="font-medium">{stat?.count ?? 0}</span></div>
                          </div>
                          <div className="flex flex-wrap gap-2">
                            {!v.verified && (
                              <Button size="sm" className="h-7 text-xs bg-primary hover:bg-primary/90" onClick={() => handleActivateVendor(v.id)}>
                                <CheckCircle className="w-3 h-3 mr-1" />
                                Activer
                              </Button>
                            )}
                            {isSuperAdmin && (
                              <Button size="sm" variant="outline" className="h-7 text-xs border-blue-300 text-blue-700 hover:bg-blue-50" onClick={() => setConfirm30Vendor({ id: v.id, name: `${v.firstName} ${v.lastName}` })}>
                                <RefreshCw className="w-3 h-3 mr-1" />
                                +30 jours
                              </Button>
                            )}
                            <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => {
                              setResetPwdVendor({ id: v.id, phone: v.phone, name: `${v.firstName} ${v.lastName}` });
                              setResetPwdInput("");
                            }}>
                              <KeyRound className="w-3 h-3 mr-1" />
                              Réinit. mot de passe
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              disabled={vendorWhatsappLoading === v.id}
                              className={`h-7 text-xs ${
                                expired
                                  ? "border-red-400 text-red-600 hover:bg-red-50"
                                  : expiringSoon
                                  ? "border-amber-400 text-amber-700 hover:bg-amber-50"
                                  : "border-green-400 text-green-700 hover:bg-green-50"
                              }`}
                              onClick={() => handleVendorWhatsApp(v.id, v.firstName, v.phone)}
                            >
                              {vendorWhatsappLoading === v.id ? (
                                <RefreshCw className="w-3 h-3 mr-1 animate-spin" />
                              ) : (
                                <Phone className="w-3 h-3 mr-1" />
                              )}
                              WhatsApp
                            </Button>
                            {isSuperAdmin && (
                              <Button
                                size="sm"
                                variant="destructive"
                                className="h-7 text-xs"
                                onClick={() => { if (confirm(`Supprimer définitivement ${v.firstName} ${v.lastName} ?`)) handleDeleteVendor(v.id); }}
                              >
                                <Trash2 className="w-3 h-3 mr-1" />
                                Supprimer
                              </Button>
                            )}
                          </div>
                          {resetPwdVendor?.id === v.id && (
                            <div className="bg-blue-50 border border-blue-200 rounded-lg p-3 space-y-2">
                              <p className="text-xs font-semibold text-blue-800">Nouveau mot de passe pour {resetPwdVendor.name}</p>
                              <Input
                                className="h-8 text-sm"
                                placeholder="Min. 6 caractères"
                                value={resetPwdInput}
                                onChange={(e) => setResetPwdInput(e.target.value)}
                              />
                              <div className="flex gap-2">
                                <Button size="sm" className="flex-1 h-7 text-xs bg-blue-600 hover:bg-blue-700 text-white"
                                  onClick={() => handleResetPassword(resetPwdVendor.phone, resetPwdInput)}
                                  disabled={resetPwdInput.length < 6 || resetVendorPassword.isPending}
                                >
                                  {resetVendorPassword.isPending ? "…" : "Confirmer"}
                                </Button>
                                <Button size="sm" variant="outline" className="flex-1 h-7 text-xs" onClick={() => { setResetPwdVendor(null); setResetPwdInput(""); }}>
                                  Annuler
                                </Button>
                              </div>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* ── PUBLICITÉS ───────────────────────────────────────── */}
        {tab === "ads" && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold">Publicités ({allAds.length})</h2>
              <div className="flex gap-2">
                <Button variant="outline" size="sm" onClick={loadAds} disabled={adsLoading}>
                  <RefreshCw className={`w-3.5 h-3.5 ${adsLoading ? "animate-spin" : ""}`} />
                </Button>
                <Button size="sm" onClick={() => setShowAdForm((v) => !v)}>
                  <Plus className="w-3.5 h-3.5 mr-1.5" />
                  Nouvelle publicité
                </Button>
              </div>
            </div>
            {showAdForm && (
              <div className="bg-card border rounded-xl p-4 space-y-3">
                <h3 className="font-semibold text-sm">Nouvelle publicité</h3>
                <Input
                  placeholder="Nom de l'entreprise (optionnel)"
                  value={adForm.advertiserName}
                  onChange={(e) => setAdForm((f) => ({ ...f, advertiserName: e.target.value }))}
                />
                <Input
                  placeholder="Numéro WhatsApp *"
                  value={adForm.advertiserPhone}
                  onChange={(e) => setAdForm((f) => ({ ...f, advertiserPhone: e.target.value }))}
                />
                <div className="flex items-center gap-3 flex-wrap">
                  <input type="file" accept="image/*" ref={adImageRef} className="hidden" onChange={handleAdImageChange} disabled={adVideoStatus !== "idle" || !!adForm.videoPath} />
                  <input type="file" accept="video/*" ref={adVideoRef} className="hidden" onChange={handleAdVideoChange} disabled={adVideoStatus !== "idle" || (!!adForm.image && !adForm.videoPath)} />
                  <Button variant="outline" size="sm" onClick={() => adImageRef.current?.click()} disabled={adVideoStatus !== "idle" || !!adForm.videoPath}>
                    {adForm.imageName ? "🖼️ Flyer ✓" : "🖼️ Ajouter un flyer"}
                  </Button>
                  <Button variant="outline" size="sm" onClick={() => adVideoRef.current?.click()} disabled={adVideoStatus !== "idle" || (!!adForm.image && !adForm.videoPath)}>
                    {adVideoStatus === "compressing" ? "⏳ Compression..." : adVideoStatus === "uploading" ? "⬆️ Envoi..." : adForm.videoName ? "🎬 Vidéo ✓" : "🎬 Ajouter la vidéo *"}
                  </Button>
                  {adForm.imageName && !adForm.videoPath && <span className="text-xs text-muted-foreground truncate max-w-[160px]">✅ {adForm.imageName}</span>}
                  {adForm.videoName && <span className="text-xs text-muted-foreground truncate max-w-[160px]">✅ {adForm.videoName}</span>}
                </div>
                <p className="text-xs text-muted-foreground">Ajoutez soit un flyer, soit une vidéo. Une vidéo peut aussi avoir son poster généré automatiquement.</p>
                <div className="flex gap-2">
                  <Button size="sm" onClick={handleCreateAd} disabled={createAd.isPending || adVideoStatus !== "idle"}>
                    {createAd.isPending ? "Création…" : "Créer"}
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => setShowAdForm(false)}>Annuler</Button>
                </div>
              </div>
            )}
            {isSuperAdmin && (
              <div className="border border-amber-300 rounded-xl overflow-hidden bg-amber-50/50">
                <button
                  type="button"
                  onClick={() => setAdPermOpen((v) => !v)}
                  className="w-full flex items-center justify-between gap-2 px-4 py-3 text-left hover:bg-amber-50 transition-colors"
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <Crown className="w-4 h-4 text-amber-600 flex-shrink-0" />
                    <span className="text-sm font-semibold text-amber-800">Zone permanente — publicités sans expiration</span>
                  </span>
                  {adPermOpen ? <ChevronUp className="w-4 h-4 text-amber-700 flex-shrink-0" /> : <ChevronDown className="w-4 h-4 text-amber-700 flex-shrink-0" />}
                </button>
                {adPermOpen && (
                  <div className="px-4 pb-4 pt-3 space-y-3 border-t border-amber-200">
                    <p className="text-sm text-muted-foreground">
                      Saisissez le <strong>numéro d'une publicité</strong> (N° affiché dans la liste) pour qu'elle ne disparaisse plus. Elle reste affichée jusqu'à sa suppression.
                    </p>
                    <div className="flex items-center gap-2">
                      <Input
                        className="bg-card"
                        inputMode="numeric"
                        placeholder="N° de la publicité (ex : 12)"
                        value={adPermInput}
                        onChange={(e) => setAdPermInput(e.target.value.replace(/\D/g, ""))}
                        onKeyDown={(e) => { if (e.key === "Enter" && adPermInput.trim() && !adPermBusy) handleAddAdPermanent(); }}
                      />
                      <Button
                        size="sm"
                        className="h-9 text-xs gap-1.5 flex-shrink-0"
                        disabled={!adPermInput.trim() || adPermBusy}
                        onClick={handleAddAdPermanent}
                      >
                        <Crown className="w-3.5 h-3.5" />
                        Ajouter
                      </Button>
                    </div>
                    <div className="space-y-2">
                      <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                        Publicités permanentes ({allAds.filter(isPermanentAd).length})
                      </p>
                      {allAds.filter(isPermanentAd).length === 0 ? (
                        <p className="text-sm text-muted-foreground py-2">Aucune publicité permanente pour l'instant.</p>
                      ) : (
                        allAds.filter(isPermanentAd).map((ad) => (
                          <div key={ad.id} className="flex items-center justify-between gap-2 bg-card border rounded-lg px-3 py-2">
                            <div className="min-w-0">
                              <p className="text-sm font-semibold truncate">
                                {ad.advertiserName}
                                <span className="text-muted-foreground font-normal text-xs ml-2">N°{ad.id}</span>
                              </p>
                              <p className="text-xs text-muted-foreground truncate">
                                {ad.advertiserPhone} · Illimitée{!ad.isPublished ? " · En attente" : ""}
                              </p>
                            </div>
                            <Button
                              size="sm"
                              variant="ghost"
                              className="h-8 w-8 p-0 text-destructive flex-shrink-0"
                              disabled={adPermBusy}
                              aria-label={`Retirer la publicité N°${ad.id} de la zone permanente`}
                              onClick={() => handleRemoveAdPermanent(ad)}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </Button>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}
            {adsLoading ? (
              <div className="flex justify-center py-16"><RefreshCw className="w-6 h-6 animate-spin text-muted-foreground" /></div>
            ) : allAds.length === 0 ? (
              <div className="text-center py-16 text-muted-foreground">
                <Megaphone className="w-12 h-12 mx-auto mb-3 opacity-30" />
                <p>Aucune publicité</p>
              </div>
            ) : (
              <div className="space-y-2">
                {allAds.map((ad) => {
                  const active = new Date(ad.endDate) > new Date();
                  return (
                    <div key={ad.id} className={`bg-card border rounded-xl p-3 flex flex-col gap-2 ${!active ? "border-red-200 bg-red-50/30" : ""}`}>
                      <div className="flex items-center gap-3">
                      {ad.videoPath ? (
                        <button
                          type="button"
                          className="w-14 h-14 rounded-lg bg-black flex items-center justify-center flex-shrink-0 overflow-hidden relative group"
                          onClick={() => setPlayingAdId(playingAdId === ad.id ? null : ad.id)}
                          title={playingAdId === ad.id ? "Fermer" : "Lire la vidéo"}
                        >
                          <span className="text-2xl">🎬</span>
                          <div className="absolute inset-0 bg-white/10 opacity-0 group-hover:opacity-100 transition-opacity rounded-lg flex items-center justify-center">
                            <span className="text-white text-xs font-bold">{playingAdId === ad.id ? "✕" : "▶"}</span>
                          </div>
                        </button>
                      ) : ad.image ? (
                        <img src={resolveImageUrl(ad.image)} alt="" className="w-14 h-14 rounded-lg object-cover flex-shrink-0" />
                      ) : null}
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <p className="font-semibold text-sm truncate">{ad.advertiserName}</p>
                          <span className="text-[10px] text-muted-foreground shrink-0">N°{ad.id}</span>
                          {isPermanentAd(ad) && <span className="text-[10px] bg-amber-100 text-amber-700 rounded-full px-2 py-0.5 font-semibold shrink-0">👑 Permanent</span>}
                          {!active && <span className="text-[10px] bg-red-100 text-red-700 rounded-full px-2 py-0.5 font-semibold shrink-0">⏰ Expiré</span>}
                          {active && ad.isPublished && <span className="text-[10px] bg-green-100 text-green-700 rounded-full px-2 py-0.5 font-semibold shrink-0">Actif</span>}
                          {!ad.isPublished && active && <span className="text-[10px] bg-yellow-100 text-yellow-700 rounded-full px-2 py-0.5 font-semibold shrink-0">En attente</span>}
                        </div>
                        <p className="text-xs text-muted-foreground">{ad.advertiserPhone}</p>
                        <p className="text-xs text-muted-foreground">
                          {isPermanentAd(ad) ? "Sans expiration" : `Exp. : ${new Date(ad.endDate).toLocaleDateString("fr-FR")}`}
                        </p>
                      </div>
                      <div className="flex gap-2 flex-shrink-0 flex-wrap justify-end">
                        {isSuperAdmin && !active && (
                          <Button size="sm" variant="outline" className="h-7 text-xs border-orange-400 text-orange-700 hover:bg-orange-50" onClick={() => handleRenewAdFree(ad.id, ad.advertiserName)}>
                            🔄 Renouveler
                          </Button>
                        )}
                        {isSuperAdmin && !ad.isPublished && active && (
                          <Button size="sm" variant="outline" className="h-7 text-xs border-green-400 text-green-700 hover:bg-green-50" onClick={() => setConfirmPublishItem({ type: "ad", id: ad.id, title: ad.advertiserName })}>
                            <CheckCircle className="w-3 h-3 mr-1" />
                            Valider
                          </Button>
                        )}
                        <Button
                          size="sm"
                          variant="ghost"
                          className={`h-8 w-8 p-0 ${ad.isPinned ? "text-red-500 hover:text-red-600" : "text-gray-300 hover:text-gray-400"}`}
                          title={ad.isPinned ? "Désépingler" : "Épingler (max 5 par catégorie)"}
                          onClick={() => handlePinAd(ad.id)}
                        >
                          <Pin className="w-3.5 h-3.5" />
                        </Button>
                        <Button size="sm" variant="ghost" className="h-8 w-8 p-0 text-green-600" title="Envoyer lien de paiement initial" onClick={() => setPaymentLinkDialog({ entityType: "ad", entityId: ad.id, customerName: ad.advertiserName, customerPhone: ad.advertiserPhone })}>
                          📲
                        </Button>
                        <Button size="sm" variant="ghost" className="h-8 w-8 p-0 text-destructive" onClick={() => { if (confirm("Supprimer cette publicité ?")) handleDeleteAd(ad.id); }}>
                          <Trash2 className="w-3.5 h-3.5" />
                        </Button>
                      </div>
                      </div>{/* fin ligne */}
                      {playingAdId === ad.id && ad.videoPath && (
                        <video
                          src={resolveImageUrl(ad.videoPath)}
                          controls
                          autoPlay
                          playsInline
                          className="w-full rounded-lg bg-black max-h-52 object-contain"
                        />
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* ── ÉVÉNEMENTS ───────────────────────────────────────── */}
        {tab === "events" && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold">Événements ({allEvents.length})</h2>
              <div className="flex gap-2">
                <Button variant="outline" size="sm" onClick={loadEvents} disabled={eventsLoading}>
                  <RefreshCw className={`w-3.5 h-3.5 ${eventsLoading ? "animate-spin" : ""}`} />
                </Button>
                <Button size="sm" onClick={() => setShowEventForm((v) => !v)}>
                  <Plus className="w-3.5 h-3.5 mr-1.5" />
                  Nouvel événement
                </Button>
              </div>
            </div>
            {showEventForm && (
              <div className="bg-card border rounded-xl p-4 space-y-3">
                <h3 className="font-semibold text-sm">Nouvel événement</h3>
                <div className="grid grid-cols-2 gap-3">
                  <Input placeholder="Titre *" value={eventForm.title} onChange={(e) => setEventForm((f) => ({ ...f, title: e.target.value }))} className="col-span-2" />
                  <div className="col-span-2 space-y-1">
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Début *</p>
                    <div className="grid grid-cols-2 gap-3">
                      <Input type="date" value={eventForm.date} onChange={(e) => setEventForm((f) => ({ ...f, date: e.target.value }))} />
                      <Input type="time" value={eventForm.time} onChange={(e) => setEventForm((f) => ({ ...f, time: e.target.value }))} />
                    </div>
                  </div>
                  <div className="col-span-2 space-y-1">
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Fin <span className="font-normal normal-case">(si multi-jours)</span></p>
                    <div className="grid grid-cols-2 gap-3">
                      <Input type="date" value={eventForm.endDate} onChange={(e) => setEventForm((f) => ({ ...f, endDate: e.target.value }))} />
                      <Input type="time" value={eventForm.endTime} onChange={(e) => setEventForm((f) => ({ ...f, endTime: e.target.value }))} />
                    </div>
                  </div>
                  <Input placeholder="Lieu *" value={eventForm.location} onChange={(e) => setEventForm((f) => ({ ...f, location: e.target.value }))} />
                  <Input placeholder="Numéro WhatsApp *" value={eventForm.whatsappPhone} onChange={(e) => setEventForm((f) => ({ ...f, whatsappPhone: e.target.value }))} />
                  <Input placeholder="Prix billet" value={eventForm.ticketPrice} onChange={(e) => setEventForm((f) => ({ ...f, ticketPrice: e.target.value }))} />
                  <Input placeholder="Lien billets" value={eventForm.ticketLink} onChange={(e) => setEventForm((f) => ({ ...f, ticketLink: e.target.value }))} className="col-span-2" />
                </div>
                <textarea
                  className="w-full border rounded-md px-3 py-2 text-sm min-h-[80px] resize-none"
                  placeholder="Description *"
                  value={eventForm.description}
                  onChange={(e) => setEventForm((f) => ({ ...f, description: e.target.value }))}
                />
                <div className="flex items-center gap-3 flex-wrap">
                  <input type="file" accept="image/*" ref={eventFlyerRef} className="hidden" onChange={handleEventFlyerChange} />
                  <input type="file" accept="video/*" ref={eventVideoRef} className="hidden" onChange={handleEventVideoChange} disabled={eventVideoStatus !== "idle"} />
                  <Button variant="outline" size="sm" onClick={() => eventFlyerRef.current?.click()}>Flyer</Button>
                  <Button variant="outline" size="sm" onClick={() => eventVideoRef.current?.click()} disabled={eventVideoStatus !== "idle"}>
                    {eventVideoStatus === "compressing" ? "⏳ Compression..." : eventVideoStatus === "uploading" ? "⬆️ Envoi..." : eventForm.videoName ? "🎬 Vidéo ✓" : "🎬 Vidéo"}
                  </Button>
                  {eventForm.flyerPreview && <img src={eventForm.flyerPreview} alt="" className="h-12 w-12 rounded-lg object-cover" />}
                  {eventForm.videoName && <span className="text-xs text-muted-foreground truncate max-w-[120px]">✅ {eventForm.videoName}</span>}
                </div>
                <div className="flex gap-2">
                  <Button size="sm" onClick={handleCreateEvent} disabled={createEvent.isPending}>
                    {createEvent.isPending ? "Création…" : "Créer"}
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => setShowEventForm(false)}>Annuler</Button>
                </div>
              </div>
            )}
            {eventsLoading ? (
              <div className="flex justify-center py-16"><RefreshCw className="w-6 h-6 animate-spin text-muted-foreground" /></div>
            ) : allEvents.length === 0 ? (
              <div className="text-center py-16 text-muted-foreground">
                <Calendar className="w-12 h-12 mx-auto mb-3 opacity-30" />
                <p>Aucun événement</p>
              </div>
            ) : (
              <div className="space-y-2">
                {allEvents.map((ev) => (
                  <div key={ev.id} className="bg-card border rounded-xl p-3 flex items-center gap-3">
                    {(ev.flyerImage || ev.videoPath) && (
                      <div className="relative w-14 h-14 flex-shrink-0 rounded-lg overflow-hidden bg-black/10">
                        {ev.videoPath
                          ? <SmartVideo src={resolveImageUrl(ev.videoPath)} mode="thumbnail" className="w-full h-full" />
                          : <img src={resolveImageUrl(ev.flyerImage!)} alt="" className="w-full h-full object-cover" />}
                        {ev.flyerImage && ev.videoPath && (
                          <span className="absolute top-0.5 left-0.5 bg-black/60 rounded text-white text-[9px] px-1">🎬</span>
                        )}
                      </div>
                    )}
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <p className="font-semibold text-sm truncate">{ev.title}</p>
                        {(() => { const d = new Date((ev as ApiEvent & { endDate?: string | null }).endDate || ev.date); d.setHours(24, 0, 0, 0); return d.getTime() <= Date.now(); })()
                          ? <span className="text-[10px] bg-gray-200 text-gray-600 rounded-full px-2 py-0.5 font-semibold shrink-0">Passé</span>
                          : ev.isPublished
                          ? <span className="text-[10px] bg-green-100 text-green-700 rounded-full px-2 py-0.5 font-semibold shrink-0">Publié</span>
                          : <span className="text-[10px] bg-yellow-100 text-yellow-700 rounded-full px-2 py-0.5 font-semibold shrink-0">En attente</span>}
                      </div>
                      <p className="text-xs text-muted-foreground">
                        {ev.location} · {new Date(ev.date).toLocaleString("fr-FR", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" })}
                        {(ev as ApiEvent & { endDate?: string | null }).endDate
                          ? ` → ${new Date((ev as ApiEvent & { endDate?: string | null }).endDate!).toLocaleString("fr-FR", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" })}`
                          : ""}
                      </p>
                      <div className="mt-2 rounded-lg border border-border/70 bg-muted/20 p-2">
                        <span className="mb-1.5 block text-xs font-semibold text-foreground/80">WhatsApp :</span>
                        <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2">
                          <Input
                            type="tel"
                            inputMode="tel"
                            autoComplete="tel"
                            value={eventPhoneDrafts[ev.id] ?? ev.whatsappPhone ?? ""}
                            onChange={(e) => setEventPhoneDrafts((drafts) => ({ ...drafts, [ev.id]: e.target.value }))}
                            placeholder="Numéro WhatsApp"
                            className="h-9 min-w-0 w-full bg-background px-2.5 text-sm font-medium text-foreground caret-foreground placeholder:text-muted-foreground"
                          />
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-9 px-2.5 text-xs shrink-0"
                            disabled={eventPhoneSaving === ev.id}
                            onClick={() => handleUpdateEventWhatsapp(ev.id, ev.whatsappPhone)}
                          >
                            {eventPhoneSaving === ev.id ? "…" : "Enregistrer"}
                          </Button>
                        </div>
                      </div>
                    </div>
                    <div className="flex gap-2 flex-shrink-0">
                      {isSuperAdmin && !ev.isPublished && (
                        <Button size="sm" variant="outline" className="h-7 text-xs border-green-400 text-green-700 hover:bg-green-50" onClick={() => setConfirmPublishItem({ type: "event", id: ev.id, title: ev.title })}>
                          <CheckCircle className="w-3 h-3 mr-1" />
                          Valider
                        </Button>
                      )}
                      <Button
                        size="sm"
                        variant="ghost"
                        className="h-8 w-8 p-0 text-green-600"
                        title={ev.whatsappPhone ? "Envoyer lien de paiement via WhatsApp" : "Numéro WhatsApp non renseigné"}
                        disabled={!ev.whatsappPhone}
                        onClick={() => setPaymentLinkDialog({
                          entityType: "event",
                          entityId: ev.id,
                          customerName: ev.title,
                          customerPhone: ev.whatsappPhone ?? "",
                        })}
                      >
                        📲
                      </Button>
                      <Button size="sm" variant="ghost" className="h-8 w-8 p-0 text-destructive" onClick={() => { if (confirm("Supprimer cet événement ?")) handleDeleteEvent(ev.id); }}>
                        <Trash2 className="w-3.5 h-3.5" />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* ── SERVICES ─────────────────────────────────────────── */}
        {tab === "services" && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold">Services ({allServices.length})</h2>
              <div className="flex gap-2">
                <Button variant="outline" size="sm" onClick={loadServices} disabled={servicesLoading}>
                  <RefreshCw className={`w-3.5 h-3.5 ${servicesLoading ? "animate-spin" : ""}`} />
                </Button>
                <Button size="sm" onClick={() => setShowServiceForm((v) => !v)}>
                  <Plus className="w-3.5 h-3.5 mr-1.5" />
                  Nouveau service
                </Button>
              </div>
            </div>
            {showServiceForm && (
              <div className="bg-card border rounded-xl p-4 space-y-3">
                <h3 className="font-semibold text-sm">Nouveau service</h3>
                <div className="grid grid-cols-2 gap-3">
                  <select
                    className="border rounded-md px-3 py-2 text-sm"
                    value={serviceForm.type}
                    onChange={(e) => setServiceForm((f) => ({ ...f, type: e.target.value as "offer" | "seeker" | "atelier" | "hotel" | "restaurant" | "supermarket" }))}
                  >
                    <option value="offer">Offre d'emploi</option>
                    <option value="seeker">Demande d'emploi</option>
                    <option value="atelier">Atelier</option>
                    <option value="hotel">Hôtel</option>
                    <option value="restaurant">Restaurant</option>
                    <option value="supermarket">Supermarché</option>
                  </select>
                  <Input placeholder="Titre *" value={serviceForm.title} onChange={(e) => setServiceForm((f) => ({ ...f, title: e.target.value }))} />
                  <Input placeholder="Contact *" value={serviceForm.contact} onChange={(e) => setServiceForm((f) => ({ ...f, contact: e.target.value }))} />
                  <Input placeholder="Quartier" value={serviceForm.quartier} onChange={(e) => setServiceForm((f) => ({ ...f, quartier: e.target.value }))} />
                  <Input placeholder="Ville" value={serviceForm.ville} onChange={(e) => setServiceForm((f) => ({ ...f, ville: e.target.value }))} />
                </div>
                <textarea
                  className="w-full border rounded-md px-3 py-2 text-sm min-h-[80px] resize-none"
                  placeholder="Description *"
                  value={serviceForm.description}
                  onChange={(e) => setServiceForm((f) => ({ ...f, description: e.target.value }))}
                />
                <ServicePhotosField photos={servicePhotos} onChange={setServicePhotos} adminCode={password} />
                <div className="flex items-center gap-3 flex-wrap">
                  <input type="file" accept="video/*" ref={serviceVideoRef} className="hidden" onChange={handleServiceVideoChange} disabled={serviceVideoStatus !== "idle"} />
                  <Button variant="outline" size="sm" onClick={() => serviceVideoRef.current?.click()} disabled={serviceVideoStatus !== "idle"}>
                    {serviceVideoStatus === "compressing" ? "⏳ Compression..." : serviceVideoStatus === "uploading" ? "⬆️ Envoi..." : serviceForm.videoName ? "🎬 Vidéo ✓" : "🎬 Vidéo"}
                  </Button>
                  {serviceForm.videoName && <span className="text-xs text-muted-foreground truncate max-w-[120px]">✅ {serviceForm.videoName}</span>}
                </div>
                <div className="flex gap-2">
                  <Button size="sm" onClick={handleCreateService} disabled={createService.isPending}>
                    {createService.isPending ? "Création…" : "Créer"}
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => setShowServiceForm(false)}>Annuler</Button>
                </div>
              </div>
            )}
            {isSuperAdmin && (
              <div className="border border-amber-300 rounded-xl overflow-hidden bg-amber-50/50">
                <button
                  type="button"
                  onClick={() => setPermOpen((v) => !v)}
                  className="w-full flex items-center justify-between gap-2 px-4 py-3 text-left hover:bg-amber-50 transition-colors"
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <Crown className="w-4 h-4 text-amber-600 flex-shrink-0" />
                    <span className="text-sm font-semibold text-amber-800">Zone permanente — services sans expiration</span>
                  </span>
                  {permOpen ? <ChevronUp className="w-4 h-4 text-amber-700 flex-shrink-0" /> : <ChevronDown className="w-4 h-4 text-amber-700 flex-shrink-0" />}
                </button>
                {permOpen && (
                  <div className="px-4 pb-4 pt-3 space-y-3 border-t border-amber-200">
                    <p className="text-sm text-muted-foreground">
                      Saisissez le <strong>numéro d'un service</strong> (N° affiché dans la liste) pour qu'il ne disparaisse plus après 30 jours. Il reste visible jusqu'à sa suppression.
                    </p>
                    <div className="flex items-center gap-2">
                      <Input
                        className="bg-card"
                        inputMode="numeric"
                        placeholder="N° du service (ex : 12)"
                        value={permInput}
                        onChange={(e) => setPermInput(e.target.value.replace(/\D/g, ""))}
                        onKeyDown={(e) => { if (e.key === "Enter" && permInput.trim() && !permBusy) handleAddPermanent(); }}
                      />
                      <Button
                        size="sm"
                        className="h-9 text-xs gap-1.5 flex-shrink-0"
                        disabled={!permInput.trim() || permBusy}
                        onClick={handleAddPermanent}
                      >
                        <Crown className="w-3.5 h-3.5" />
                        Ajouter
                      </Button>
                    </div>
                    <div className="space-y-2">
                      <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                        Services permanents ({allServices.filter(isPermanentService).length})
                      </p>
                      {allServices.filter(isPermanentService).length === 0 ? (
                        <p className="text-sm text-muted-foreground py-2">Aucun service permanent pour l'instant.</p>
                      ) : (
                        allServices.filter(isPermanentService).map((s) => (
                          <div key={s.id} className="flex items-center justify-between gap-2 bg-card border rounded-lg px-3 py-2">
                            <div className="min-w-0">
                              <p className="text-sm font-semibold truncate">
                                {s.title}
                                <span className="text-muted-foreground font-normal text-xs ml-2">N°{s.id}</span>
                              </p>
                              <p className="text-xs text-muted-foreground truncate">
                                {s.type} · {s.ville ?? s.quartier ?? ""} · Illimité{!s.isPublished ? " · En attente" : ""}
                              </p>
                            </div>
                            <Button
                              size="sm"
                              variant="ghost"
                              className="h-8 w-8 p-0 text-destructive flex-shrink-0"
                              disabled={permBusy}
                              aria-label={`Retirer le service N°${s.id} de la zone permanente`}
                              onClick={() => handleRemovePermanent(s)}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </Button>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}
            {servicesLoading ? (
              <div className="flex justify-center py-16"><RefreshCw className="w-6 h-6 animate-spin text-muted-foreground" /></div>
            ) : allServices.length === 0 ? (
              <div className="text-center py-16 text-muted-foreground">
                <Briefcase className="w-12 h-12 mx-auto mb-3 opacity-30" />
                <p>Aucun service</p>
              </div>
            ) : (
              <div className="space-y-2">
                {allServices.map((s) => {
                  const svcExpired = new Date(s.expiresAt) < new Date();
                  const svcActive = s.isPublished && !svcExpired;
                  return (
                  <div key={s.id} className={`bg-card border rounded-xl p-3 flex items-center gap-3 ${svcExpired ? "border-red-200 bg-red-50/30" : ""}`}>
                    {(s.image || s.videoPath) && (
                      <div className="relative w-14 h-14 flex-shrink-0 rounded-lg overflow-hidden bg-black/10">
                        {s.videoPath
                          ? <SmartVideo src={resolveImageUrl(s.videoPath)} mode="thumbnail" className="w-full h-full" />
                          : <img src={resolveImageUrl(s.image!)} alt="" className="w-full h-full object-cover" />}
                        {s.image && s.videoPath && (
                          <span className="absolute top-0.5 left-0.5 bg-black/60 rounded text-white text-[9px] px-1">🎬</span>
                        )}
                      </div>
                    )}
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <p className="font-semibold text-sm truncate">{s.title}</p>
                        <span className="text-[10px] text-muted-foreground shrink-0">N°{s.id}</span>
                        {isPermanentService(s) && <span className="text-[10px] bg-amber-100 text-amber-700 rounded-full px-2 py-0.5 font-semibold shrink-0">👑 Permanent</span>}
                        {svcExpired && <span className="text-[10px] bg-red-100 text-red-700 rounded-full px-2 py-0.5 font-semibold shrink-0">⏰ Expiré</span>}
                        {svcActive && <span className="text-[10px] bg-green-100 text-green-700 rounded-full px-2 py-0.5 font-semibold shrink-0">Actif</span>}
                        {!s.isPublished && !svcExpired && <span className="text-[10px] bg-yellow-100 text-yellow-700 rounded-full px-2 py-0.5 font-semibold shrink-0">En attente</span>}
                      </div>
                      <p className="text-xs text-muted-foreground">{s.type} · {s.ville ?? s.quartier ?? ""}</p>
                      <p className="text-xs text-muted-foreground">{isPermanentService(s) ? "Sans expiration" : `Exp. : ${new Date(s.expiresAt).toLocaleDateString("fr-FR")}`}</p>
                    </div>
                    <div className="flex gap-2 flex-shrink-0 flex-wrap justify-end">
                      {svcExpired && (isSuperAdmin ? (
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-7 text-xs border-green-400 text-green-700 hover:bg-green-50"
                          onClick={() => setConfirmPublishItem({ type: "service", id: s.id, title: s.title, action: "renew" })}
                        >
                          🔄 +30 jours
                        </Button>
                      ) : (
                        <Button size="sm" variant="outline" className="h-7 text-xs border-orange-400 text-orange-700 hover:bg-orange-50" onClick={() => handleSendRenewalWhatsApp("service", s.id, s.title, s.contact ?? "")}>
                          🔄 Renouveler
                        </Button>
                      ))}
                       {isSuperAdmin && !s.isPublished && !svcExpired && (
                        <Button size="sm" variant="outline" className="h-7 text-xs border-green-400 text-green-700 hover:bg-green-50" onClick={() => setConfirmPublishItem({ type: "service", id: s.id, title: s.title })}>
                          <CheckCircle className="w-3 h-3 mr-1" />
                          Valider
                        </Button>
                      )}
                      <Button size="sm" variant="ghost" className="h-8 w-8 p-0 text-green-600" title="Envoyer lien de paiement initial" onClick={() => setPaymentLinkDialog({ entityType: "service", entityId: s.id, customerName: s.title, customerPhone: s.contact ?? "" })}>
                        📲
                      </Button>
                      <Button size="sm" variant="ghost" className="h-8 w-8 p-0 text-destructive" onClick={() => { if (confirm("Supprimer ce service ?")) handleDeleteService(s.id); }}>
                        <Trash2 className="w-3.5 h-3.5" />
                      </Button>
                    </div>
                  </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* ── PARAMÈTRES ───────────────────────────────────────── */}
        {tab === "settings" && (
          <div className="space-y-4 max-w-lg">
            <h2 className="text-lg font-bold">Paramètres</h2>
            <div className="bg-card border rounded-xl p-4 space-y-4">
              <div>
                <label className="text-sm font-medium block mb-1.5">Taux de commission (%)</label>
                <select
                  className="border rounded-md px-3 py-2 text-sm w-full"
                  value={settingsForm.commissionRate}
                  onChange={(e) => setSettingsForm((f) => ({ ...f, commissionRate: e.target.value }))}
                >
                  {[0, 2, 3, 4, 5].map((r) => (
                    <option key={r} value={r}>{r}%{r === 0 ? " (Gratuit)" : ""}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-sm font-medium block mb-1.5">WhatsApp commissions</label>
                <Input placeholder="22870703131" value={settingsForm.whatsappCommission} onChange={(e) => setSettingsForm((f) => ({ ...f, whatsappCommission: e.target.value }))} />
              </div>
              <div>
                <label className="text-sm font-medium block mb-1.5">WhatsApp commandes</label>
                <Input placeholder="22870703131" value={settingsForm.whatsappOrders} onChange={(e) => setSettingsForm((f) => ({ ...f, whatsappOrders: e.target.value }))} />
              </div>
              <div>
                <label className="text-sm font-medium block mb-1.5">WhatsApp publicités</label>
                <Input placeholder="22870703131" value={settingsForm.whatsappAds} onChange={(e) => setSettingsForm((f) => ({ ...f, whatsappAds: e.target.value }))} />
              </div>
              <div>
                <label className="text-sm font-medium block mb-1.5">WhatsApp services</label>
                <Input placeholder="22870703131" value={settingsForm.whatsappServices} onChange={(e) => setSettingsForm((f) => ({ ...f, whatsappServices: e.target.value }))} />
              </div>
              <div>
                <label className="text-sm font-medium block mb-1.5">Fournisseur OTP</label>
                <select
                  className="border rounded-md px-3 py-2 text-sm w-full"
                  value={settingsForm.otpProvider}
                  onChange={(e) => setSettingsForm((f) => ({ ...f, otpProvider: e.target.value as typeof f.otpProvider }))}
                >
                  <option value="WHATSAPP">WhatsApp Business</option>
                  <option value="TECHSOFT">Techsoft (SMS)</option>
                  <option value="MANUAL">Activation manuelle</option>
                </select>
                <p className="text-xs text-muted-foreground mt-1">Les identifiants Techsoft sont configurés dans les Secrets Replit.</p>
              </div>
              <div>
                <label className="text-sm font-medium block mb-1.5">WhatsApp validations et support</label>
                <Input placeholder="22870703131" value={settingsForm.whatsappValidation} onChange={(e) => setSettingsForm((f) => ({ ...f, whatsappValidation: e.target.value }))} />
                <p className="text-xs text-muted-foreground mt-1">Reçoit les demandes d'activation manuelle et sert de contact support.</p>
              </div>
              {isSuperAdmin && (
                <div className="rounded-lg border border-primary/20 bg-primary/5 p-3">
                  <label className="text-sm font-semibold block mb-1.5">Lecture des vidéos publicitaires</label>
                  <select
                    className="border rounded-md px-3 py-2 text-sm w-full bg-background"
                    value={settingsForm.adVideoPlaybackMode}
                    onChange={(e) => setSettingsForm((f) => ({
                      ...f,
                      adVideoPlaybackMode: e.target.value as typeof f.adVideoPlaybackMode,
                    }))}
                  >
                    <option value="AUTOPLAY">Lecture automatique</option>
                    <option value="ECONOMICAL">Lecture économique / manuelle</option>
                  </select>
                  <p className="text-xs text-muted-foreground mt-1.5">
                    En mode économique, les vidéos ne sont téléchargées et lues qu’après un clic au centre.
                  </p>
                </div>
              )}
              <Button onClick={handleSaveSettings} disabled={updateSettings.isPending}>
                {updateSettings.isPending ? "Sauvegarde…" : "Sauvegarder"}
              </Button>
            </div>
          </div>
        )}

        {/* ── COMPTES ADMIN (superadmin uniquement) ────────────── */}
        {tab === "accounts" && isSuperAdmin && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold">Comptes admin ({accounts.length})</h2>
              <div className="flex gap-2">
                <Button variant="outline" size="sm" onClick={loadAccounts} disabled={accountsLoading}>
                  <RefreshCw className={`w-3.5 h-3.5 ${accountsLoading ? "animate-spin" : ""}`} />
                </Button>
                <Button size="sm" onClick={() => setShowNewAccountForm((v) => !v)}>
                  <Plus className="w-3.5 h-3.5 mr-1.5" />
                  Nouveau compte
                </Button>
              </div>
            </div>
            {showNewAccountForm && (
              <div className="bg-card border rounded-xl p-4 space-y-3">
                <h3 className="font-semibold text-sm">Nouveau compte admin</h3>
                <div className="grid grid-cols-2 gap-3">
                  <Input placeholder="Nom d'utilisateur *" value={newAccount.username} onChange={(e) => setNewAccount((a) => ({ ...a, username: e.target.value }))} />
                  <Input placeholder="Code d'accès *" type="password" value={newAccount.code} onChange={(e) => setNewAccount((a) => ({ ...a, code: e.target.value }))} />
                  <select
                    className="border rounded-md px-3 py-2 text-sm col-span-2"
                    value={newAccount.role}
                    onChange={(e) => setNewAccount((a) => ({ ...a, role: e.target.value }))}
                  >
                    <option value="admin_pub">Admin Publicités</option>
                    <option value="admin_event">Admin Événements</option>
                    <option value="admin_service">Admin Services</option>
                    <option value="admin_stats">Admin Statistiques</option>
                  </select>
                </div>
                <div className="flex gap-2">
                  <Button size="sm" onClick={handleCreateAccount}>Créer</Button>
                  <Button size="sm" variant="ghost" onClick={() => setShowNewAccountForm(false)}>Annuler</Button>
                </div>
              </div>
            )}
            {accountsLoading ? (
              <div className="flex justify-center py-16"><RefreshCw className="w-6 h-6 animate-spin text-muted-foreground" /></div>
            ) : accounts.length === 0 ? (
              <div className="text-center py-16 text-muted-foreground">
                <Shield className="w-12 h-12 mx-auto mb-3 opacity-30" />
                <p>Aucun compte admin</p>
              </div>
            ) : (
              <div className="space-y-2">
                {accounts.map((acc) => (
                  <div key={acc.id} className="bg-card border rounded-xl p-3 flex items-center gap-3">
                    <div className="w-9 h-9 rounded-full bg-primary/10 flex items-center justify-center flex-shrink-0">
                      <Shield className="w-4 h-4 text-primary" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="font-semibold text-sm">{acc.username}</p>
                      <p className="text-xs text-muted-foreground">{acc.role} · créé le {new Date(acc.createdAt).toLocaleDateString("fr-FR")}</p>
                    </div>
                    {acc.id !== 1 && (
                      <Button size="sm" variant="ghost" className="h-8 w-8 p-0 text-destructive flex-shrink-0"
                        onClick={() => { if (confirm(`Supprimer le compte "${acc.username}" ?`)) handleDeleteAccount(acc.id); }}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </Button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* ── BOÎTE DE RÉCEPTION (INBOX) ───────────────────────── */}
        {tab === "inbox" && (
          <div className="space-y-4">
            {selectedInboxConv ? (
              /* ── THREAD D'UNE CONVERSATION ── */
              <div className="flex flex-col h-[calc(100dvh-160px)]">
                {/* Header conversation */}
                <div className="flex items-center gap-3 pb-3 border-b">
                  <Button variant="ghost" size="sm" className="h-8 w-8 p-0" onClick={() => { setSelectedInboxConv(null); setInboxMessages([]); }}>
                    <ArrowLeft className="w-4 h-4" />
                  </Button>
                  <div className="w-9 h-9 rounded-full bg-primary/10 flex items-center justify-center flex-shrink-0">
                    <span className="text-sm font-bold text-primary">{selectedInboxConv.vendorFirstName[0]}</span>
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="font-semibold text-sm truncate">{selectedInboxConv.vendorFirstName} {selectedInboxConv.vendorLastName}</p>
                    <p className="text-xs text-muted-foreground">{selectedInboxConv.vendorPhone}</p>
                  </div>
                  <button onClick={() => openInboxConv(selectedInboxConv)} className="text-xs text-muted-foreground hover:text-foreground flex items-center gap-1">
                    <RefreshCw className="w-3 h-3" />
                  </button>
                </div>

                {/* Messages */}
                <div className="flex-1 overflow-y-auto py-3 space-y-2">
                  {inboxMsgsLoading ? (
                    <div className="flex justify-center py-8"><RefreshCw className="w-5 h-5 animate-spin text-muted-foreground" /></div>
                  ) : inboxMessages.length === 0 ? (
                    <div className="text-center py-12 text-muted-foreground text-sm">Aucun message dans cette conversation.</div>
                  ) : (
                    inboxMessages.map((msg) => {
                      if (msg.deletedAt) return null;
                      if (inboxHiddenMsgIds.has(msg.id)) return null;
                      const isAdmin = msg.senderType === "buyer";
                      const isEditing = inboxEditingId === msg.id;
                      const menuOpen = inboxMenuMsgId === msg.id;
                      const fileSrc = msg.fileUrl ? resolveImageUrl(msg.fileUrl) : null;

                      return (
                        <div key={msg.id} className={`flex ${isAdmin ? "justify-end" : "justify-start"}`}>
                          {/* Bubble + menu button wrapper */}
                          <div className={`relative group max-w-[80%] flex items-end gap-1 ${isAdmin ? "flex-row-reverse" : "flex-row"}`}>

                            {/* ⋮ menu button — visible hover desktop / long-press mobile */}
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                if (menuOpen) { setInboxMenuMsgId(null); setInboxMenuPos(null); }
                                else {
                                  const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
                                  const menuH = 110;
                                  const top = r.top > menuH + 60 ? r.top - menuH - 6 : r.bottom + 6;
                                  setInboxMenuPos({ top, right: Math.max(8, Math.min(window.innerWidth - r.right, window.innerWidth - 186)) });
                                  setInboxMenuMsgId(msg.id);
                                }
                              }}
                              className="flex-shrink-0 mb-1 transition-opacity w-6 h-6 rounded-full flex items-center justify-center hover:bg-muted text-black dark:text-white"
                            >
                              <MoreVertical className="w-3.5 h-3.5" />
                            </button>

                            <div
                              className="relative"
                              onTouchStart={(e) => {
                                e.preventDefault();
                                const el = e.currentTarget as HTMLElement;
                                longPressTimer.current = setTimeout(() => {
                                  const r = el.getBoundingClientRect();
                                  const menuH = 110;
                                  const top = r.top > menuH + 60 ? r.top - menuH - 6 : r.bottom + 6;
                                  setInboxMenuPos({ top, right: Math.max(8, Math.min(window.innerWidth - r.right, window.innerWidth - 186)) });
                                  setInboxMenuMsgId(msg.id);
                                }, 600);
                              }}
                              onTouchEnd={() => { if (longPressTimer.current) clearTimeout(longPressTimer.current); }}
                              onTouchMove={() => { if (longPressTimer.current) clearTimeout(longPressTimer.current); }}
                              onTouchCancel={() => { if (longPressTimer.current) clearTimeout(longPressTimer.current); }}
                              onMouseDown={(e) => {
                                const el = e.currentTarget as HTMLElement;
                                longPressTimer.current = setTimeout(() => {
                                  const r = el.getBoundingClientRect();
                                  const menuH = 110;
                                  const top = r.top > menuH + 60 ? r.top - menuH - 6 : r.bottom + 6;
                                  setInboxMenuPos({ top, right: Math.max(8, Math.min(window.innerWidth - r.right, window.innerWidth - 186)) });
                                  setInboxMenuMsgId(msg.id);
                                }, 600);
                              }}
                              onMouseUp={() => { if (longPressTimer.current) clearTimeout(longPressTimer.current); }}
                              onMouseLeave={() => { if (longPressTimer.current) clearTimeout(longPressTimer.current); }}
                              onContextMenu={(e) => e.preventDefault()}
                            >
                              <div className={`rounded-2xl text-sm overflow-hidden select-none ${
                                isAdmin
                                  ? "bg-primary text-primary-foreground rounded-br-sm"
                                  : "bg-muted text-foreground rounded-bl-sm"
                              }`}>
                                {/* Sender label */}
                                <p className={`text-[10px] font-semibold px-3 pt-2 ${isAdmin ? "opacity-70" : "opacity-60"}`}>
                                  {isAdmin ? "TogoMarket" : "Vendeur"}
                                </p>

                                {/* Mode édition inline */}
                                {isEditing ? (
                                  <div className="px-3 pb-2 space-y-1.5">
                                    <textarea
                                      autoFocus
                                      className="w-full border border-primary-foreground/30 rounded-lg px-2 py-1.5 text-sm bg-primary-foreground/10 text-primary-foreground placeholder:text-primary-foreground/50 resize-none focus:outline-none min-h-[60px]"
                                      value={inboxEditContent}
                                      onChange={(e) => setInboxEditContent(e.target.value)}
                                      onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); editInboxMessage(); } if (e.key === "Escape") { setInboxEditingId(null); } }}
                                    />
                                    <div className="flex gap-1.5">
                                      <button onClick={editInboxMessage} className="text-[11px] font-semibold bg-primary-foreground/20 hover:bg-primary-foreground/30 rounded px-2 py-0.5">Enregistrer</button>
                                      <button onClick={() => setInboxEditingId(null)} className="text-[11px] opacity-70 hover:opacity-100 rounded px-2 py-0.5">Annuler</button>
                                    </div>
                                  </div>
                                ) : (
                                  <>
                                    <InboxMessageContent
                                      message={msg}
                                      fileSrc={fileSrc}
                                      onImageOpen={(e) => e.stopPropagation()}
                                    />
                                    {/* Modifié */}
                                    {msg.editedAt && <p className={`text-[10px] pb-0.5 px-3 opacity-60 ${isAdmin ? "text-right" : ""}`}>Modifié</p>}
                                  </>
                                )}

                                <p className={`text-[10px] pb-2 px-3 ${isAdmin ? "text-primary-foreground/60 text-right" : "text-muted-foreground"}`}>
                                  {new Date(msg.createdAt).toLocaleString("fr-FR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}
                                </p>
                              </div>

                            </div>
                          </div>
                        </div>
                      );
                    })
                  )}
                  <div ref={inboxBottomRef} />
                </div>

                {/* Zone de réponse */}
                <div className="pt-3 border-t space-y-2">
                  {/* Barre d'enregistrement */}
                  {inboxIsRecording && (
                    <div className="flex items-center gap-3 bg-destructive/10 border border-destructive/30 rounded-xl px-3 py-2">
                      <span className="w-2 h-2 rounded-full bg-destructive animate-pulse flex-shrink-0" />
                      <span className="text-sm font-medium text-destructive flex-1">
                        Enregistrement… {String(Math.floor(inboxRecordingDuration / 60)).padStart(2, "0")}:{String(inboxRecordingDuration % 60).padStart(2, "0")}
                      </span>
                      <Button size="sm" variant="destructive" className="h-8 gap-1.5" onClick={stopInboxRecording}>
                        <StopCircle className="w-4 h-4" />
                        Arrêter
                      </Button>
                    </div>
                  )}

                  {/* Input fichier caché */}
                  <input
                    ref={inboxFileInputRef}
                    type="file"
                    accept="image/jpeg,image/jpg,image/png,application/pdf"
                    className="hidden"
                    onChange={handleInboxFileChange}
                  />

                  {/* Ligne d'envoi */}
                  {!inboxIsRecording && (
                    <div className="flex gap-2 items-end">
                      {/* Bouton fichier */}
                      <Button
                        variant="ghost"
                        size="sm"
                        className="h-10 w-10 p-0 flex-shrink-0 text-muted-foreground hover:text-foreground"
                        disabled={inboxUploading}
                        onClick={() => inboxFileInputRef.current?.click()}
                        title="Joindre une image ou un PDF"
                      >
                        {inboxUploading ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Paperclip className="w-4 h-4" />}
                      </Button>
                      {/* Bouton micro */}
                      <Button
                        variant="ghost"
                        size="sm"
                        className="h-10 w-10 p-0 flex-shrink-0 text-muted-foreground hover:text-primary"
                        disabled={inboxUploading || inboxReplying}
                        onClick={startInboxRecording}
                        title="Envoyer un message vocal"
                      >
                        <Mic className="w-4 h-4" />
                      </Button>
                      <textarea
                        className="flex-1 border rounded-xl px-3 py-2 text-sm resize-none focus:outline-none focus:ring-2 focus:ring-primary/40 min-h-[42px] max-h-32"
                        placeholder="Répondre en tant que TogoMarket…"
                        value={inboxReply}
                        rows={1}
                        onChange={(e) => setInboxReply(e.target.value)}
                        onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); sendInboxReply(); } }}
                      />
                      <Button
                        size="sm"
                        className="h-10 w-10 p-0 flex-shrink-0"
                        disabled={!inboxReply.trim() || inboxReplying}
                        onClick={sendInboxReply}
                      >
                        {inboxReplying ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                      </Button>
                    </div>
                  )}
                </div>
              </div>
            ) : (
              /* ── LISTE DES CONVERSATIONS ── */
              <>
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="text-lg font-bold">Boîte de réception</h2>
                    <p className="text-xs text-muted-foreground mt-0.5">Réponses des vendeurs aux messages de diffusion</p>
                  </div>
                  <Button variant="outline" size="sm" onClick={() => { void loadInbox(); }} disabled={inboxLoading}>
                    <RefreshCw className={`w-3.5 h-3.5 mr-1.5 ${inboxLoading ? "animate-spin" : ""}`} />
                    Actualiser
                  </Button>
                </div>

                {inboxLoading ? (
                  <div className="space-y-3">
                    {[1, 2, 3].map(n => (
                      <div key={n} className="bg-card border rounded-xl p-4 flex gap-3 animate-pulse">
                        <div className="w-10 h-10 rounded-full bg-muted flex-shrink-0" />
                        <div className="flex-1 space-y-2">
                          <div className="h-3 bg-muted rounded w-1/3" />
                          <div className="h-3 bg-muted rounded w-2/3" />
                        </div>
                      </div>
                    ))}
                  </div>
                ) : inboxConvs.length === 0 ? (
                  <div className="text-center py-20">
                    <MessageSquare className="w-12 h-12 mx-auto mb-3 text-muted-foreground opacity-30" />
                    <p className="text-muted-foreground text-sm">Aucune réponse de vendeur pour l'instant.</p>
                    <p className="text-xs text-muted-foreground mt-1">Les vendeurs qui répondent à vos diffusions apparaîtront ici.</p>
                  </div>
                ) : (
                  <div className="space-y-2">
                    {inboxConvs.map((conv) => (
                      <button
                        key={conv.id}
                        className="w-full text-left bg-card border rounded-xl p-4 flex gap-3 hover:border-primary/50 hover:shadow-sm active:scale-[0.99] transition-all"
                        onClick={() => openInboxConv(conv)}
                      >
                        <div className="w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center flex-shrink-0">
                          <span className="text-sm font-bold text-primary">{conv.vendorFirstName[0]}</span>
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center justify-between gap-2">
                            <p className="font-semibold text-sm truncate">{conv.vendorFirstName} {conv.vendorLastName}</p>
                            <span className="text-[10px] text-muted-foreground flex-shrink-0">
                              {new Date(conv.updatedAt).toLocaleDateString("fr-FR", { day: "2-digit", month: "2-digit" })}
                            </span>
                          </div>
                          <p className="text-xs text-muted-foreground truncate mt-0.5">
                            {conv.lastSenderType === "buyer" && <span className="text-primary font-medium">Vous : </span>}
                            {getInboxLastMessagePreview(conv)}
                          </p>
                          <p className="text-[10px] text-muted-foreground mt-0.5">{conv.vendorPhone}</p>
                        </div>
                        {conv.adminUnreadCount > 0 && (
                          <div className="flex-shrink-0 self-center">
                            <span className="bg-primary text-primary-foreground text-[10px] font-bold rounded-full px-1.5 py-0.5 leading-none">
                              {conv.adminUnreadCount}
                            </span>
                          </div>
                        )}
                      </button>
                    ))}
                  </div>
                )}
              </>
            )}
          </div>
        )}

      </main>

      {/* ── MENU CONTEXTUEL INBOX (position fixe, en dehors de la chaîne touch) ── */}
      {inboxMenuMsgId !== null && inboxMenuPos && (() => {
        const menuMsg = inboxMessages.find((m) => m.id === inboxMenuMsgId);
        if (!menuMsg || menuMsg.deletedAt) return null;
        const isAdminMsg = menuMsg.senderType === "buyer";
        const closeInboxMenu = () => { setInboxMenuMsgId(null); setInboxMenuPos(null); };
        return (
          <>
            {/* Fond transparent : tap dehors = fermeture */}
            <div className="fixed inset-0 z-40" onTouchStart={closeInboxMenu} onClick={closeInboxMenu} />
            <div
              style={{ position: "fixed", top: inboxMenuPos.top, right: inboxMenuPos.right, zIndex: 9999 }}
              className="bg-popover border rounded-xl shadow-xl py-1 min-w-[170px]"
              onTouchStart={(e) => e.stopPropagation()}
              onClick={(e) => e.stopPropagation()}
            >
              {isAdminMsg && !menuMsg.fileUrl && (
                <button
                  className="w-full text-left flex items-center gap-2 px-4 py-3 text-sm hover:bg-muted transition-colors"
                  onClick={() => { closeInboxMenu(); setInboxEditingId(menuMsg.id); setInboxEditContent(menuMsg.content ?? ""); }}
                >
                  <Pencil className="w-4 h-4" />
                  Modifier
                </button>
              )}
              <button
                className="w-full text-left flex items-center gap-2 px-4 py-3 text-sm hover:bg-muted transition-colors"
                onClick={() => deleteInboxMessageForMe(menuMsg.id)}
              >
                <Trash2 className="w-4 h-4 text-muted-foreground" />
                Supprimer pour moi
              </button>
              <button
                className="w-full text-left flex items-center gap-2 px-4 py-3 text-sm text-destructive hover:bg-destructive/10 transition-colors"
                onClick={() => { closeInboxMenu(); deleteInboxMessage(menuMsg.id); }}
              >
                <Trash2 className="w-4 h-4" />
                Supprimer pour tous
              </button>
            </div>
          </>
        );
      })()}

      {viewerImages.length > 0 && (
        <ImageViewer
          images={viewerImages}
          startIndex={viewerIndex}
          onClose={() => setViewerImages([])}
        />
      )}

      {/* ── LECTEUR VIDÉO ──────────────────────────────────────── */}
      <Dialog open={!!videoPlayerUrl} onOpenChange={(o) => { if (!o) setVideoPlayerUrl(null); }}>
        <DialogContent className="max-w-lg p-2 bg-black border-black">
          {videoPlayerUrl && (
            <video
              key={videoPlayerUrl}
              src={videoPlayerUrl}
              controls
              autoPlay
              playsInline
              className="w-full max-h-[70vh] rounded-lg"
            />
          )}
        </DialogContent>
      </Dialog>

      {/* ── CONFIRMATION +30 JOURS ────────────────────────────── */}
      <Dialog open={!!confirm30Vendor} onOpenChange={(v) => { if (!v) setConfirm30Vendor(null); }}>
        <DialogContent className="sm:max-w-[380px]">
          <DialogHeader>
            <DialogTitle>Confirmer +30 jours</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground">
            Réactiver la boutique de <strong>{confirm30Vendor?.name}</strong> pour 30 jours supplémentaires ?
          </p>
          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setConfirm30Vendor(null)} disabled={confirm30Loading}>
              Annuler
            </Button>
            <Button onClick={handleForcePublishVendor} disabled={confirm30Loading} className="bg-blue-600 hover:bg-blue-700 text-white">
              {confirm30Loading ? "En cours…" : "Confirmer +30 jours"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── CONFIRMATION VALIDATION PUBLICITÉ/ÉVÉNEMENT/SERVICE ── */}
      <Dialog open={!!confirmPublishItem} onOpenChange={(v) => { if (!v) setConfirmPublishItem(null); }}>
        <DialogContent className="sm:max-w-[380px]">
          <DialogHeader>
            <DialogTitle>
              {confirmPublishItem?.action === "renew"
                ? "Confirmer le renouvellement gratuit"
                : "Confirmer la publication"}
            </DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground">
            {confirmPublishItem?.action === "renew" ? (
              <>Ajouter gratuitement 30 jours au service <strong>« {confirmPublishItem.title} »</strong>, sans paiement FedaPay ?</>
            ) : (
              <>
                Valider et publier <strong>« {confirmPublishItem?.title} »</strong> ?
                {confirmPublishItem?.type === "ad" && " La publicité sera active 30 jours."}
                {confirmPublishItem?.type === "service" && " Le service sera actif 30 jours."}
              </>
            )}
          </p>
          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setConfirmPublishItem(null)} disabled={confirmPublishLoading}>
              Annuler
            </Button>
            <Button onClick={handleForcePublishItem} disabled={confirmPublishLoading} className="bg-green-600 hover:bg-green-700 text-white">
              {confirmPublishLoading
                ? confirmPublishItem?.action === "renew" ? "Renouvellement…" : "Publication…"
                : confirmPublishItem?.action === "renew" ? "Ajouter 30 jours" : "Valider et publier"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── LIEN DE PAIEMENT FEDAPAY ───────────────────────────── */}
      <Dialog open={!!paymentLinkDialog} onOpenChange={(v) => { if (!v) setPaymentLinkDialog(null); }}>
        <DialogContent className="sm:max-w-[380px]">
          <DialogHeader>
            <DialogTitle>Envoyer lien de paiement (1 000 FCFA)</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <p className="text-sm text-muted-foreground">
              Générez un lien FedaPay et envoyez-le au client via WhatsApp.
            </p>
            <div>
              <label className="text-xs font-medium text-muted-foreground block mb-1">Nom du client</label>
              <Input
                value={paymentLinkDialog?.customerName ?? ""}
                onChange={(e) => setPaymentLinkDialog((d) => d ? { ...d, customerName: e.target.value } : d)}
                placeholder="Nom du client"
              />
            </div>
          </div>
          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setPaymentLinkDialog(null)} disabled={paymentLinkLoading}>
              Annuler
            </Button>
            <Button
              onClick={handleSendPaymentLink}
              disabled={paymentLinkLoading || !paymentLinkDialog?.customerName}
              className="bg-green-600 hover:bg-green-700 text-white"
            >
              {paymentLinkLoading ? "Génération…" : "Générer & Envoyer via WhatsApp"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
