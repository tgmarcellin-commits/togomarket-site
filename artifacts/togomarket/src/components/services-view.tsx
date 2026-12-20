import { useEffect, useState } from "react";
import {
  useGetServices,
  useGetAdminSettings,
  type Service,
} from "@workspace/api-client-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { openWhatsApp } from "@/lib/whatsapp";
import { Briefcase, MapPin, User, Building2, Wrench, Hotel, UtensilsCrossed, ShoppingCart } from "lucide-react";
import { resolveImageUrl } from "@/lib/image";
import { useSiteSettings } from "@/lib/site-settings";
import { useT } from "@/lib/i18n";
import { SmartVideo } from "@/components/smart-video";
import { ImageViewer } from "@/components/image-viewer";

const WA_ICON = (
  <svg viewBox="0 0 24 24" className="w-3.5 h-3.5 fill-white flex-shrink-0">
    <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347z" />
    <path d="M12 0C5.373 0 0 5.373 0 12c0 2.123.554 4.114 1.526 5.843L.057 23.617a.5.5 0 0 0 .611.64l5.975-1.566A11.945 11.945 0 0 0 12 24c6.627 0 12-5.373 12-12S18.627 0 12 0zm0 22c-1.885 0-3.645-.52-5.148-1.426l-.369-.221-3.821 1.001.982-3.713-.24-.381A9.944 9.944 0 0 1 2 12C2 6.477 6.477 2 12 2s10 4.477 10 10-4.477 10-10 10z" />
  </svg>
);

/* ── WhatsApp button ──────────────────────────────────────────────────────── */
function WaBtn({
  contact,
  label,
  fullWidth = false,
}: {
  contact: string;
  label: string;
  fullWidth?: boolean;
}) {
  const digits = contact.replace(/\D/g, "");
  return (
    <a
      href={`https://wa.me/${digits}`}
      target="_blank"
      rel="noopener noreferrer"
      className={`${fullWidth ? "flex w-full" : "inline-flex"} items-center justify-center gap-1.5 bg-[#25D366] hover:bg-[#1eb355] active:bg-[#17a048] text-white text-xs font-semibold px-3 py-2 rounded-lg transition-colors`}
      onClick={(e) => e.stopPropagation()}
    >
      {WA_ICON}
      <span className="truncate">{label}</span>
    </a>
  );
}

/* ── Type config ──────────────────────────────────────────────────────────── */
type ServiceType = "offer" | "seeker" | "atelier" | "hotel" | "restaurant" | "supermarket";

function typeConfig(type: string, lang: string) {
  if (type === "offer") return {
    label: lang === "fr" ? "Offre d'emploi" : "Job offer",
    icon: Building2,
    bg: "bg-blue-100 text-blue-600",
    badge: "bg-blue-100 text-blue-700",
    waLabel: lang === "fr" ? "Postuler via WhatsApp" : "Apply via WhatsApp",
  };
  if (type === "hotel") return {
    label: lang === "fr" ? "Hôtel" : "Hotel",
    icon: Hotel,
    bg: "bg-teal-100 text-teal-600",
    badge: "bg-teal-100 text-teal-700",
    waLabel: lang === "fr" ? "Contacter l'hôtel" : "Contact the hotel",
  };
  if (type === "restaurant") return {
    label: "Restaurant",
    icon: UtensilsCrossed,
    bg: "bg-rose-100 text-rose-600",
    badge: "bg-rose-100 text-rose-700",
    waLabel: lang === "fr" ? "Contacter le restaurant" : "Contact the restaurant",
  };
  if (type === "supermarket") return {
    label: lang === "fr" ? "Super marché" : "Supermarket",
    icon: ShoppingCart,
    bg: "bg-lime-100 text-lime-600",
    badge: "bg-lime-100 text-lime-700",
    waLabel: lang === "fr" ? "Contacter le super marché" : "Contact the supermarket",
  };
  if (type === "atelier") return {
    label: lang === "fr" ? "Atelier" : "Workshop",
    icon: Wrench,
    bg: "bg-purple-100 text-purple-600",
    badge: "bg-purple-100 text-purple-700",
    waLabel: lang === "fr" ? "Contacter l'atelier" : "Contact the workshop",
  };
  return {
    label: lang === "fr" ? "Cherche emploi" : "Job seeker",
    icon: User,
    bg: "bg-orange-100 text-orange-600",
    badge: "bg-orange-100 text-orange-700",
    waLabel: lang === "fr" ? "Contacter via WhatsApp" : "Contact via WhatsApp",
  };
}

/* Médaillons colorés qui chevauchent le bord supérieur de chaque carte de catégorie */
const SERVICE_MEDALLION: Record<ServiceType, string> = {
  offer: "from-amber-300 to-orange-500",
  atelier: "from-violet-300 to-purple-500",
  seeker: "from-sky-300 to-blue-600",
  hotel: "from-orange-300 to-red-400",
  restaurant: "from-rose-300 to-red-400",
  supermarket: "from-lime-300 to-green-600",
};

/* ── Catalog categories ───────────────────────────────────────────────────── */
const SERVICE_CATEGORIES: {
  type: ServiceType;
  labelFr: string;
  labelEn: string;
  emoji: string;
  descFr: string;
  descEn: string;
  colorBg: string;
  colorText: string;
}[] = [
  {
    type: "offer",
    labelFr: "Offres",
    labelEn: "Jobs",
    emoji: "💼",
    descFr: "Postes à pourvoir",
    descEn: "Job openings",
    colorBg: "bg-blue-50 hover:bg-blue-100 border-blue-200 hover:border-blue-400",
    colorText: "text-blue-700",
  },
  {
    type: "atelier",
    labelFr: "Atelier",
    labelEn: "Workshop",
    emoji: "🛠️",
    descFr: "Ateliers & formations",
    descEn: "Workshops & training",
    colorBg: "bg-purple-50 hover:bg-purple-100 border-purple-200 hover:border-purple-400",
    colorText: "text-purple-700",
  },
  {
    type: "seeker",
    labelFr: "Chercheur",
    labelEn: "Seeker",
    emoji: "👤",
    descFr: "Demandeurs d'emploi",
    descEn: "Job seekers",
    colorBg: "bg-orange-50 hover:bg-orange-100 border-orange-200 hover:border-orange-400",
    colorText: "text-orange-700",
  },
  // Deuxième ligne : établissements
  {
    type: "hotel",
    labelFr: "Hôtel",
    labelEn: "Hotel",
    emoji: "🏨",
    descFr: "Hôtels & hébergement",
    descEn: "Hotels & lodging",
    colorBg: "bg-teal-50 hover:bg-teal-100 border-teal-200 hover:border-teal-400",
    colorText: "text-teal-700",
  },
  {
    type: "restaurant",
    labelFr: "Restaurant",
    labelEn: "Restaurant",
    emoji: "🍽️",
    descFr: "Restaurants & maquis",
    descEn: "Restaurants",
    colorBg: "bg-rose-50 hover:bg-rose-100 border-rose-200 hover:border-rose-400",
    colorText: "text-rose-700",
  },
  {
    type: "supermarket",
    labelFr: "Super marché",
    labelEn: "Supermarket",
    emoji: "🛒",
    descFr: "Super marchés & boutiques",
    descEn: "Supermarkets & shops",
    colorBg: "bg-lime-50 hover:bg-lime-100 border-lime-200 hover:border-lime-400",
    colorText: "text-lime-700",
  },
];

/* ── Service card (catalogue : photo de couverture + début du titre) ─────── */
function ServiceCard({ service, lang }: { service: Service; lang: string }) {
  const [open, setOpen] = useState(false);
  const cfg = typeConfig(service.type, lang);
  const Icon = cfg.icon;
  const expiresAt = new Date(service.expiresAt);
  // Catalogue de 3 photos maximum ; la première est la couverture. Les anciens services n'ont qu'une photo.
  const photos = service.images && service.images.length > 0 ? service.images : service.image ? [service.image] : [];
  const cover = photos[0];
  const expiryLabel = expiresAt.toLocaleDateString(lang === "fr" ? "fr-FR" : "en-US", {
    day: "numeric", month: "long", year: "numeric",
  });

  return (
    <>
      {/* Carte catalogue : couverture + début du titre en bas */}
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="group w-full text-left rounded-xl border bg-card shadow-sm overflow-hidden hover:shadow-md active:scale-[0.98] transition-all focus:outline-none"
        aria-label={service.title}
      >
        <div className="relative aspect-square bg-muted overflow-hidden">
          {cover ? (
            <img
              src={resolveImageUrl(cover)}
              alt={service.title}
              className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
            />
          ) : (
            <div className={`w-full h-full flex items-center justify-center ${cfg.bg}`}>
              <Icon className="w-10 h-10 opacity-50" />
            </div>
          )}
          {photos.length > 1 && (
            <span className="absolute bottom-1 right-1 bg-black/60 text-white text-[10px] font-medium px-1.5 py-0.5 rounded-full">
              {photos.length} photos
            </span>
          )}
        </div>
        <div className="px-2.5 py-2 sm:px-3 sm:py-2.5">
          <h3 className="truncate text-sm font-medium leading-snug text-foreground/90" title={service.title}>
            {service.title}
          </h3>
        </div>
      </button>

      {/* Détails : photos au premier plan, détails en bas (comme l'ouverture d'un article) */}
      {open && photos.length > 0 && (
        <ImageViewer
          images={photos}
          startIndex={0}
          onClose={() => setOpen(false)}
          showBackButton
          fit="contain"
          footer={
            <div className="space-y-2.5">
              <h3 className="text-white font-bold text-base break-words">{service.title}</h3>
              <span className={`inline-block text-xs font-bold px-2.5 py-1 rounded-full ${cfg.badge}`}>
                {cfg.label}
              </span>
              {service.videoPath && (
                <SmartVideo
                  src={resolveImageUrl(service.videoPath)}
                  mode="player"
                  autoPoster
                  className="w-full rounded-lg"
                  style={{ maxHeight: 224 }}
                />
              )}
              <p className="text-sm leading-relaxed whitespace-pre-wrap text-white/85">{service.description}</p>
              <div className="flex items-center gap-2 text-sm text-white/70 border-t border-white/10 pt-2">
                <MapPin className="w-4 h-4 text-primary flex-shrink-0" />
                <span>{service.quartier}, {service.ville}</span>
              </div>
              <div className="text-xs text-white/50">
                {lang === "fr" ? "Expire le" : "Expires"} {expiryLabel}
              </div>
              <WaBtn contact={service.contact} label={cfg.waLabel} fullWidth />
            </div>
          }
        />
      )}

      {/* Service sans photo : fenêtre de détails classique */}
      <Dialog open={open && photos.length === 0} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-[420px] max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="pr-6">{service.title}</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            {service.videoPath && (
              <SmartVideo
                src={resolveImageUrl(service.videoPath)}
                mode="player"
                autoPoster
                className="w-full rounded-lg"
                style={{ maxHeight: 224 }}
              />
            )}
            <span className={`inline-block text-xs font-bold px-2.5 py-1 rounded-full ${cfg.badge}`}>
              {cfg.label}
            </span>
            <p className="text-sm leading-relaxed whitespace-pre-wrap">{service.description}</p>
            <div className="flex items-center gap-2 text-sm text-muted-foreground border-t pt-2">
              <MapPin className="w-4 h-4 text-primary flex-shrink-0" />
              <span>{service.quartier}, {service.ville}</span>
            </div>
            <div className="text-xs text-muted-foreground">
              {lang === "fr" ? "Expire le" : "Expires"} {expiryLabel}
            </div>
            <WaBtn contact={service.contact} label={cfg.waLabel} fullWidth />
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}

/* ── Soumettre une annonce : catégorie + description, puis envoi sur WhatsApp ─ */
function SubmitServiceDialog({
  open,
  onOpenChange,
  whatsapp,
  lang,
  defaultType,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  whatsapp: string;
  lang: string;
  defaultType: ServiceType | null;
}) {
  const fr = lang === "fr";
  const [category, setCategory] = useState<ServiceType | null>(defaultType);
  const [description, setDescription] = useState("");

  // À chaque ouverture : on repart d'un formulaire propre (catégorie en cours présélectionnée).
  useEffect(() => {
    if (open) {
      setCategory(defaultType);
      setDescription("");
    }
  }, [open, defaultType]);

  const canSend = category !== null && description.trim().length > 0;

  const handleSend = () => {
    const cat = SERVICE_CATEGORIES.find((c) => c.type === category);
    if (!cat || !canSend) return;
    const message = fr
      ? `🔍 Bonjour TogoMarket, je souhaite soumettre une annonce de service.\n\n📂 Catégorie : ${cat.labelFr}\n📝 Description :\n${description.trim()}`
      : `🔍 Hello TogoMarket, I'd like to submit a service listing.\n\n📂 Category: ${cat.labelEn}\n📝 Description:\n${description.trim()}`;
    openWhatsApp(`https://wa.me/${whatsapp.replace(/\D/g, "")}?text=${encodeURIComponent(message)}`);
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[440px] max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{fr ? "Soumettre une annonce" : "Submit a listing"}</DialogTitle>
          <DialogDescription>
            {fr
              ? "Choisissez la catégorie et décrivez votre annonce. Elle sera envoyée sur WhatsApp à l'équipe TogoMarket."
              : "Choose the category and describe your listing. It will be sent to the TogoMarket team on WhatsApp."}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div>
            <p className="text-sm font-medium mb-2">{fr ? "Catégorie du service" : "Service category"}</p>
            <div className="grid grid-cols-3 gap-2">
              {SERVICE_CATEGORIES.map((cat) => (
                <button
                  key={cat.type}
                  type="button"
                  onClick={() => setCategory(cat.type)}
                  className={`flex flex-col items-center justify-center gap-1 rounded-xl border-2 px-1 py-2 text-xs font-semibold text-center leading-tight transition-colors ${
                    category === cat.type
                      ? "border-primary bg-primary/10 text-primary"
                      : "border-border bg-background hover:bg-muted"
                  }`}
                >
                  <span className="text-xl">{cat.emoji}</span>
                  {fr ? cat.labelFr : cat.labelEn}
                </button>
              ))}
            </div>
          </div>

          <div>
            <p className="text-sm font-medium mb-2">{fr ? "Description de l'annonce" : "Listing description"}</p>
            <Textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={5}
              placeholder={
                fr
                  ? "Décrivez votre annonce : nom, détails, quartier / ville, contact..."
                  : "Describe your listing: name, details, area / city, contact..."
              }
            />
          </div>

          <button
            type="button"
            onClick={handleSend}
            disabled={!canSend}
            className="flex w-full items-center justify-center gap-2 bg-[#25D366] hover:bg-[#1eb355] disabled:opacity-50 disabled:hover:bg-[#25D366] text-white text-sm font-semibold px-4 py-2.5 rounded-lg transition-colors"
          >
            {WA_ICON}
            {fr ? "Envoyer" : "Send"}
          </button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

/* ── Main component ───────────────────────────────────────────────────────── */
export function ServicesView() {
  const { lang } = useSiteSettings();
  const t = useT(lang);
  const { data: services, isLoading } = useGetServices();
  const { data: settings } = useGetAdminSettings();
  const [activeType, setActiveType] = useState<ServiceType | null>(null);
  const [submitOpen, setSubmitOpen] = useState(false);
  const whatsappServices = settings?.whatsappServices ?? "22870703131";

  const filtered = activeType ? (services ?? []).filter((s) => s.type === activeType) : [];

  const activeCat = SERVICE_CATEGORIES.find((c) => c.type === activeType);

  const SubmitCta = () => (
    <div className="mt-4 mb-24 rounded-3xl border border-white/70 bg-gradient-to-br from-emerald-100/80 via-white/70 to-emerald-50/80 p-4 text-center shadow-[0_10px_30px_-12px_rgba(16,120,60,0.35)] backdrop-blur-md">
      <span className="mx-auto mb-2 flex h-10 w-10 items-center justify-center rounded-full bg-primary text-white shadow-md">
        <Briefcase className="w-5 h-5" />
      </span>
      <p className="text-sm font-bold mb-0.5">{t.submitServiceCta}</p>
      <p className="text-xs text-muted-foreground mb-3">{t.submitServiceDesc}</p>
      <button
        type="button"
        onClick={() => setSubmitOpen(true)}
        className="inline-flex items-center gap-2 bg-[#25D366] hover:bg-[#1eb355] text-white text-sm font-semibold px-5 py-2.5 rounded-xl shadow-md transition-colors"
      >
        <svg viewBox="0 0 24 24" className="w-4 h-4 fill-white flex-shrink-0">
          <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347z" />
          <path d="M12 0C5.373 0 0 5.373 0 12c0 2.123.554 4.114 1.526 5.843L.057 23.617a.5.5 0 0 0 .611.64l5.975-1.566A11.945 11.945 0 0 0 12 24c6.627 0 12-5.373 12-12S18.627 0 12 0zm0 22c-1.885 0-3.645-.52-5.148-1.426l-.369-.221-3.821 1.001.982-3.713-.24-.381A9.944 9.944 0 0 1 2 12C2 6.477 6.477 2 12 2s10 4.477 10 10-4.477 10-10 10z" />
        </svg>
        {t.submitServiceCta}
      </button>
    </div>
  );

  const submitDialog = (
    <SubmitServiceDialog
      open={submitOpen}
      onOpenChange={setSubmitOpen}
      whatsapp={whatsappServices}
      lang={lang}
      defaultType={activeType}
    />
  );

  /* ── Loading skeleton ───────────────────────────────────────────────────── */
  if (isLoading) {
    return (
      <div className="container mx-auto px-4 py-6 max-w-2xl grid grid-cols-2 sm:grid-cols-3 gap-3 sm:gap-4">
        {[1, 2, 3, 4].map((n) => (
          <div key={n} className="rounded-xl border bg-card aspect-[4/5] animate-pulse" />
        ))}
      </div>
    );
  }

  /* ── Category list view ─────────────────────────────────────────────────── */
  if (activeType && activeCat) {
    return (
      <>
        {/* Sticky header */}
        <div className="sticky top-0 z-20 bg-background/95 backdrop-blur-sm border-b border-border/60 px-4 py-2.5 flex items-center gap-3">
          <button
            onClick={() => setActiveType(null)}
            className="flex items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-foreground active:scale-95 transition-all"
          >
            <span className="text-base">←</span>
            <span>{lang === "fr" ? "Retour aux catégories" : "Back to categories"}</span>
          </button>
          <span className="text-muted-foreground/40">|</span>
          <h2 className="text-sm font-bold flex items-center gap-1.5 truncate">
            <span>{activeCat.emoji}</span>
            <span>{lang === "fr" ? activeCat.labelFr : activeCat.labelEn}</span>
          </h2>
        </div>

        <div className="container mx-auto px-4 py-6 max-w-2xl">
          {filtered.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-20 text-center">
              <div className="w-16 h-16 bg-muted rounded-full flex items-center justify-center mb-4">
                <Briefcase className="w-8 h-8 text-muted-foreground" />
              </div>
              <p className="text-sm text-muted-foreground mb-4">{t.noServices}</p>
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 sm:gap-4">
              {filtered.map((s) => (
                <ServiceCard key={s.id} service={s} lang={lang} />
              ))}
            </div>
          )}
          <SubmitCta />
        </div>
        {submitDialog}
      </>
    );
  }

  /* ── Catalog grid (default view) ────────────────────────────────────────── */
  return (
    <div className="container mx-auto px-4 py-6 max-w-2xl">
      <p className="text-center text-sm text-muted-foreground mb-3 font-medium">
        {lang === "fr" ? "Choisissez une catégorie" : "Choose a category"}
      </p>

      <div className="grid grid-cols-3 auto-rows-fr gap-x-3 gap-y-8 mt-8 mb-5">
        {SERVICE_CATEGORIES.map((cat) => {
          const count = (services ?? []).filter((s) => s.type === cat.type).length;
          return (
            <button
              key={cat.type}
              onClick={() => setActiveType(cat.type)}
              className={`group relative h-full min-h-[6.5rem] rounded-2xl border flex flex-col items-center justify-end gap-1.5 px-1 pb-2.5 pt-8 transition-all shadow-sm hover:shadow-md active:scale-95 ${cat.colorBg}`}
            >
              {/* Médaillon qui déborde du bord supérieur */}
              <span
                className={`absolute -top-6 left-1/2 -translate-x-1/2 flex h-12 w-12 items-center justify-center rounded-full bg-gradient-to-br ${SERVICE_MEDALLION[cat.type]} text-2xl shadow-md ring-4 ring-white/80 group-hover:scale-105 transition-transform`}
              >
                {cat.emoji}
              </span>
              <p className={`font-bold text-sm leading-tight px-1 text-center ${cat.colorText}`}>
                {lang === "fr" ? cat.labelFr : cat.labelEn}
              </p>
              <span className="text-[11px] text-muted-foreground font-medium bg-white/70 px-2 py-0.5 rounded-full whitespace-nowrap">
                {count} {lang === "fr" ? "annonce" + (count !== 1 ? "s" : "") : count !== 1 ? "listings" : "listing"}
              </span>
            </button>
          );
        })}
      </div>

      <SubmitCta />
      {submitDialog}
    </div>
  );
}
