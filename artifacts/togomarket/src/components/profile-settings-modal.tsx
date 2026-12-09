import { useState, useRef, useEffect } from "react";
import {
  useVendorUpdateProfile,
  useVendorUpdateName,
  useVendorChangePassword,
  type VendorProfile,
} from "@workspace/api-client-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useToast } from "@/hooks/use-toast";
import { resizeImageToBlob, resolveImageUrl } from "@/lib/image";
import { uploadImageFile } from "@/lib/upload";
import { vendorAuthHeaders } from "@/lib/vendor-auth";
import {
  UserCircle2,
  Camera,
  Eye,
  EyeOff,
  LogOut,
  ShieldCheck,
  CheckSquare,
  Store,
  Settings,
  ChevronRight,
  ChevronLeft,
  UserCog,
  Mail,
} from "lucide-react";
import { useSiteSettings } from "@/lib/site-settings";
import { useT } from "@/lib/i18n";
import { cleanTiktokInput, isValidTiktokHandle } from "@/lib/tiktok";
import { BoutiqueView } from "@/components/boutique-view";

const PRIVACY_POLICY_FR = `TogoMarket collecte et utilise vos informations personnelles (nom, prénom, numéro de téléphone et photo de profil) dans le seul but de gérer votre compte, afficher vos annonces et faciliter la mise en relation avec les acheteurs sur la plateforme.

Vos données ne seront jamais vendues ni partagées avec des tiers à des fins commerciales. Elles sont conservées de manière sécurisée et utilisées uniquement dans le cadre des services TogoMarket. Si vous utilisez la livraison, votre position GPS est demandée à la validation du prix (effacée automatiquement après 24 heures) et n'est transmise au livreur, avec votre nom et votre numéro de téléphone, qu'après le paiement de la course.

Vous pouvez demander la suppression de votre compte et de vos données à tout moment en contactant l'administrateur via WhatsApp. Politique complète : togomarket.site/privacy.html`;

const PRIVACY_POLICY_EN = `TogoMarket collects and uses your personal information (name, first name, phone number and profile photo) solely for the purpose of managing your account, displaying your listings and facilitating contact with buyers on the platform.

Your data will never be sold or shared with third parties for commercial purposes. It is kept securely and used only within the scope of TogoMarket services. If you use delivery, your GPS location is requested when the price is confirmed (automatically erased after 24 hours) and is only passed to the driver, with your name and phone number, after the delivery is paid.

You can request the deletion of your account and data at any time by contacting the administrator via WhatsApp. Full policy: togomarket.site/privacy.html`;

type ProfileScreen = "menu" | "boutique" | "parametres" | "info" | "securite";

interface ProfileSettingsModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  vendor: VendorProfile;
  vendorPassword: string;
  onVendorUpdate: (vendor: VendorProfile, newPassword?: string) => void;
  onLogout: () => void;
}

export function ProfileSettingsModal({
  open,
  onOpenChange,
  vendor,
  vendorPassword,
  onVendorUpdate,
  onLogout,
}: ProfileSettingsModalProps) {
  const { lang } = useSiteSettings();
  const t = useT(lang);
  const { toast } = useToast();
  const photoInputRef = useRef<HTMLInputElement>(null);
  const updateProfile = useVendorUpdateProfile();
  const updateName = useVendorUpdateName();
  const changePassword = useVendorChangePassword();

  const [screen, setScreen] = useState<ProfileScreen>("menu");

  const [firstName, setFirstName] = useState(vendor.firstName);
  const [lastName, setLastName] = useState(vendor.lastName);
  const [shopName, setShopName] = useState(vendor.shopName ?? "");
  const [tiktokHandle, setTiktokHandle] = useState(cleanTiktokInput(vendor.tiktokHandle ?? ""));
  const [isUploadingPhoto, setIsUploadingPhoto] = useState(false);
  const [showPrivacy, setShowPrivacy] = useState(false);
  const [showCGU, setShowCGU] = useState(false);

  const [oldPwd, setOldPwd] = useState("");
  const [newPwd, setNewPwd] = useState("");
  const [confirmPwd, setConfirmPwd] = useState("");
  const [showOldPwd, setShowOldPwd] = useState(false);
  const [showNewPwd, setShowNewPwd] = useState(false);
  const [showConfirmPwd, setShowConfirmPwd] = useState(false);

  const [confirmNameOpen, setConfirmNameOpen] = useState(false);
  const [confirmPwdOpen, setConfirmPwdOpen] = useState(false);
  const [confirmLogoutOpen, setConfirmLogoutOpen] = useState(false);

  const privacyPolicy = lang === "fr" ? PRIVACY_POLICY_FR : PRIVACY_POLICY_EN;
  const isFr = lang === "fr";

  // E-mail du compte (connexion par e-mail + réinitialisation automatique du mot de passe)
  const [accountEmail, setAccountEmail] = useState<string | null>(null);
  const [emailLoaded, setEmailLoaded] = useState(false);
  const [emailEditing, setEmailEditing] = useState(false);
  const [emailStep, setEmailStep] = useState<"input" | "otp">("input");
  const [emailInput, setEmailInput] = useState("");
  const [emailOtp, setEmailOtp] = useState("");
  const [emailOtpSent, setEmailOtpSent] = useState(true);
  const [emailPhoneMasked, setEmailPhoneMasked] = useState("");
  const [emailBusy, setEmailBusy] = useState(false);

  useEffect(() => {
    if (!open || screen !== "info") return undefined;
    let cancelled = false;
    fetch("/api/vendors/profile/email", {
      headers: vendorAuthHeaders(vendor.phone, vendorPassword),
      credentials: "include",
    })
      .then(async (response) => (response.ok ? ((await response.json()) as { email?: string | null }) : null))
      .then((data) => {
        if (cancelled) return;
        setAccountEmail(data?.email ?? null);
        setEmailLoaded(true);
      })
      .catch(() => {
        if (!cancelled) setEmailLoaded(true);
      });
    return () => { cancelled = true; };
  }, [open, screen, vendor.phone, vendorPassword]);

  const resetEmailForm = () => {
    setEmailEditing(false);
    setEmailStep("input");
    setEmailInput("");
    setEmailOtp("");
    setEmailOtpSent(true);
    setEmailPhoneMasked("");
  };

  const emailApi = async <T extends object,>(path: string, body: unknown): Promise<{ ok: boolean; data: T & { error?: string } }> => {
    const response = await fetch(`/api/vendors/profile/email/${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...vendorAuthHeaders(vendor.phone, vendorPassword) },
      credentials: "include",
      body: JSON.stringify(body),
    });
    const data = (await response.json().catch(() => ({}))) as T & { error?: string };
    return { ok: response.ok, data };
  };

  const handleEmailRequest = async () => {
    const email = emailInput.trim();
    if (!email) {
      toast({ title: isFr ? "Saisissez votre adresse e-mail" : "Enter your e-mail address", variant: "destructive" });
      return;
    }
    setEmailBusy(true);
    try {
      const { ok, data } = await emailApi<{ sent?: boolean; phoneMasked?: string }>("request", { email });
      if (!ok) {
        toast({ title: data.error ?? t.updateError, variant: "destructive" });
        return;
      }
      setEmailOtpSent(data.sent !== false);
      setEmailPhoneMasked(data.phoneMasked ?? "");
      setEmailOtp("");
      setEmailStep("otp");
    } catch {
      toast({ title: t.updateError, variant: "destructive" });
    } finally {
      setEmailBusy(false);
    }
  };

  const handleEmailVerify = async () => {
    if (emailOtp.trim().length < 6) {
      toast({ title: isFr ? "Entrez le code à 6 chiffres" : "Enter the 6-digit code", variant: "destructive" });
      return;
    }
    setEmailBusy(true);
    try {
      const { ok, data } = await emailApi<{ email?: string }>("verify", { email: emailInput.trim(), code: emailOtp.trim() });
      if (!ok) {
        toast({ title: data.error ?? t.updateError, variant: "destructive" });
        return;
      }
      setAccountEmail(data.email ?? emailInput.trim().toLowerCase());
      resetEmailForm();
      toast({ title: isFr ? "E-mail enregistré ✅" : "E-mail saved ✅" });
    } catch {
      toast({ title: t.updateError, variant: "destructive" });
    } finally {
      setEmailBusy(false);
    }
  };

  const handlePhotoChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = "";
    setIsUploadingPhoto(true);
    try {
      const { blob } = await resizeImageToBlob(file);
      const objectPath = await uploadImageFile(blob, file.name, {
        vendorPhone: vendor.phone,
        vendorPassword,
      });
      updateProfile.mutate(
        { data: { phone: vendor.phone, password: vendorPassword, profilePhoto: objectPath } },
        {
          onSuccess: (updated) => {
            onVendorUpdate(updated);
            toast({ title: t.photoUpdated });
          },
          onError: () => toast({ title: t.updateError, variant: "destructive" }),
          onSettled: () => setIsUploadingPhoto(false),
        }
      );
    } catch {
      toast({ title: t.imageReadError, variant: "destructive" });
      setIsUploadingPhoto(false);
    }
  };

  const handleSaveName = () => {
    if (!firstName.trim() || !lastName.trim()) {
      toast({ title: t.nameRequired, variant: "destructive" });
      return;
    }
    if (!isValidTiktokHandle(tiktokHandle)) {
      toast({ title: t.tiktokInvalid, variant: "destructive" });
      return;
    }
    updateName.mutate(
      { data: { phone: vendor.phone, password: vendorPassword, firstName: firstName.trim(), lastName: lastName.trim(), shopName: shopName.trim() || null, tiktokHandle: tiktokHandle || null } },
      {
        onSuccess: (updated) => {
          setConfirmNameOpen(false);
          onVendorUpdate(updated);
          toast({ title: t.nameUpdated });
        },
        onError: () => toast({ title: t.updateError, variant: "destructive" }),
      }
    );
  };

  const handleChangePassword = () => {
    if (!oldPwd || !newPwd || !confirmPwd) {
      toast({ title: t.allFieldsRequired, variant: "destructive" });
      return;
    }
    if (newPwd !== confirmPwd) {
      toast({ title: t.passwordsDontMatch, variant: "destructive" });
      return;
    }
    if (newPwd.length < 6) {
      toast({ title: t.min6Chars, variant: "destructive" });
      return;
    }
    changePassword.mutate(
      { data: { phone: vendor.phone, oldPassword: oldPwd, newPassword: newPwd } },
      {
        onSuccess: () => {
          setConfirmPwdOpen(false);
          onVendorUpdate(vendor, newPwd);
          setOldPwd("");
          setNewPwd("");
          setConfirmPwd("");
          toast({ title: t.passwordChanged });
        },
        onError: (err: unknown) => {
          const msg = (err as { message?: string })?.message ?? "";
          if (msg.includes("401") || msg.toLowerCase().includes("incorrect")) {
            toast({ title: t.oldPasswordWrong, variant: "destructive" });
          } else {
            toast({ title: t.updateError, variant: "destructive" });
          }
          setConfirmPwdOpen(false);
        },
      }
    );
  };

  const handleOpenChange = (val: boolean) => {
    if (!val) {
      setScreen("menu");
      resetEmailForm();
    }
    onOpenChange(val);
  };

  const screenTitle: Record<ProfileScreen, string> = {
    menu: t.profileSettings,
    boutique: t.myShopMenu,
    parametres: t.settingsMenu,
    info: t.personalInfo,
    securite: t.security,
  };

  return (
    <>
      <Dialog open={open} onOpenChange={handleOpenChange}>
        <DialogContent className="box-border w-[calc(100vw-1rem)] max-w-[420px] max-h-[90vh] overflow-y-auto overflow-x-hidden">
          <DialogHeader>
            <div className="flex items-center gap-2">
              {screen !== "menu" && (
                <button
                  onClick={() => setScreen(screen === "info" || screen === "securite" ? "parametres" : "menu")}
                  className="text-muted-foreground hover:text-foreground -ml-1"
                  title={screen === "info" || screen === "securite" ? t.backToSettings : t.backToMenu}
                >
                  <ChevronLeft className="w-5 h-5" />
                </button>
              )}
              <DialogTitle>{screenTitle[screen]}</DialogTitle>
            </div>
            <DialogDescription className="sr-only">
              {lang === "fr"
                ? "Gérez votre boutique, vos informations personnelles et votre sécurité."
                : "Manage your shop, personal information, and security."}
            </DialogDescription>
          </DialogHeader>

          {/* ── MENU PRINCIPAL ─────────────────────────────────────── */}
          {screen === "menu" && (
            <div className="space-y-3 pb-2">
              <div className="flex flex-col items-center gap-2 pb-2">
                <div className="rounded-full border-2 border-primary/30 overflow-hidden w-16 h-16">
                  {vendor.profilePhoto ? (
                    <img src={resolveImageUrl(vendor.profilePhoto)} alt={vendor.firstName} className="w-full h-full object-cover" />
                  ) : (
                    <div className="w-full h-full bg-muted flex items-center justify-center">
                      <UserCircle2 className="w-8 h-8 text-muted-foreground" />
                    </div>
                  )}
                </div>
                <p className="font-semibold text-sm">{vendor.firstName} {vendor.lastName}</p>
              </div>

              <button
                onClick={() => setScreen("boutique")}
                className="w-full flex items-center gap-3 rounded-xl border bg-card p-4 hover:bg-muted/60 transition-colors text-left"
              >
                <div className="w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center flex-shrink-0">
                  <Store className="w-5 h-5 text-primary" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="font-semibold text-sm">{t.myShopMenu}</p>
                  <p className="text-xs text-muted-foreground">{t.myShopMenuDesc}</p>
                </div>
                <ChevronRight className="w-4 h-4 text-muted-foreground flex-shrink-0" />
              </button>

              <button
                onClick={() => setScreen("parametres")}
                className="w-full flex items-center gap-3 rounded-xl border bg-card p-4 hover:bg-muted/60 transition-colors text-left"
              >
                <div className="w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center flex-shrink-0">
                  <Settings className="w-5 h-5 text-primary" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="font-semibold text-sm">{t.settingsMenu}</p>
                  <p className="text-xs text-muted-foreground">{t.settingsMenuDesc}</p>
                </div>
                <ChevronRight className="w-4 h-4 text-muted-foreground flex-shrink-0" />
              </button>
            </div>
          )}

          {/* ── MA BOUTIQUE ────────────────────────────────────────── */}
          {screen === "boutique" && (
            <div className="min-w-0 -mx-6 -mb-6">
              <BoutiqueView vendor={vendor} vendorPassword={vendorPassword} onNeedLogin={() => {}} />
            </div>
          )}

          {/* ── PARAMÈTRES (sous-menu) ─────────────────────────────── */}
          {screen === "parametres" && (
            <div className="space-y-3 pb-2">
              <button
                onClick={() => setScreen("info")}
                className="w-full flex items-center gap-3 rounded-xl border bg-card p-4 hover:bg-muted/60 transition-colors text-left"
              >
                <div className="w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center flex-shrink-0">
                  <UserCog className="w-5 h-5 text-primary" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="font-semibold text-sm">{t.personalInfo}</p>
                </div>
                <ChevronRight className="w-4 h-4 text-muted-foreground flex-shrink-0" />
              </button>

              <button
                onClick={() => setScreen("securite")}
                className="w-full flex items-center gap-3 rounded-xl border bg-card p-4 hover:bg-muted/60 transition-colors text-left"
              >
                <div className="w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center flex-shrink-0">
                  <ShieldCheck className="w-5 h-5 text-primary" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="font-semibold text-sm">{t.security}</p>
                </div>
                <ChevronRight className="w-4 h-4 text-muted-foreground flex-shrink-0" />
              </button>

              {/* Privacy Policy */}
              <div className="border-t pt-4">
                <button
                  className="flex items-start gap-2 w-full text-left"
                  onClick={() => setShowPrivacy(!showPrivacy)}
                >
                  <CheckSquare className="w-4 h-4 text-primary mt-0.5 flex-shrink-0" />
                  <span className="text-xs text-muted-foreground underline">{t.privacyAccepted}</span>
                </button>
                {showPrivacy && (
                  <div className="mt-2 p-3 bg-muted rounded-lg text-xs text-muted-foreground leading-relaxed whitespace-pre-wrap">
                    {privacyPolicy}
                    <a
                      href="https://togomarket.site/privacy.html"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="block mt-2 text-primary underline"
                    >
                      {t.viewFullPrivacyShort}
                    </a>
                  </div>
                )}
              </div>

              {/* CGU */}
              <div className="border-t pt-4">
                <button
                  className="flex items-start gap-2 w-full text-left"
                  onClick={() => setShowCGU(!showCGU)}
                >
                  <CheckSquare className="w-4 h-4 text-primary mt-0.5 flex-shrink-0" />
                  <span className="text-xs text-muted-foreground underline">
                    Conditions Générales d'Utilisation acceptées
                  </span>
                </button>
                {showCGU && (
                  <div className="mt-2 p-3 bg-muted rounded-lg text-xs text-muted-foreground leading-relaxed space-y-2">
                    <p>L'accès aux fonctionnalités de vente est soumis à un abonnement de <strong>1 000 FCFA/mois</strong>. Les frais de transaction FedaPay sont à la charge du vendeur. Tout nouveau compte bénéficie de <strong>30 jours d'essai gratuits</strong>.</p>
                    <a
                      href="/cgu"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="block text-primary underline font-medium"
                    >
                      Consulter les CGU complètes →
                    </a>
                  </div>
                )}
              </div>

              {/* Logout */}
              <div className="border-t pt-4">
                <Button
                  variant="destructive"
                  className="w-full gap-2"
                  onClick={() => setConfirmLogoutOpen(true)}
                >
                  <LogOut className="w-4 h-4" />
                  {t.logout}
                </Button>
              </div>
            </div>
          )}

          {/* ── INFORMATIONS PERSONNELLES ──────────────────────────── */}
          {screen === "info" && (
            <div className="space-y-6 pb-2">
              <div className="flex flex-col items-center gap-2">
                <input ref={photoInputRef} type="file" accept="image/*" className="hidden" onChange={handlePhotoChange} />
                <button
                  onClick={() => photoInputRef.current?.click()}
                  disabled={isUploadingPhoto}
                  className="relative group rounded-full border-2 border-primary/30 overflow-hidden w-20 h-20 hover:border-primary transition-colors disabled:opacity-60"
                >
                  {vendor.profilePhoto ? (
                    <img src={resolveImageUrl(vendor.profilePhoto)} alt={vendor.firstName} className="w-full h-full object-cover" />
                  ) : (
                    <div className="w-full h-full bg-muted flex items-center justify-center">
                      <UserCircle2 className="w-10 h-10 text-muted-foreground" />
                    </div>
                  )}
                  <div className="absolute inset-0 bg-black/40 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                    {isUploadingPhoto ? (
                      <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                    ) : (
                      <Camera className="w-5 h-5 text-white" />
                    )}
                  </div>
                </button>
                <p className="text-xs text-muted-foreground">{t.tapToChangePhoto}</p>
              </div>

              <div className="space-y-3">
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="text-xs font-medium mb-1 block">{t.firstName}</label>
                    <Input value={firstName} onChange={(e) => setFirstName(e.target.value)} />
                  </div>
                  <div>
                    <label className="text-xs font-medium mb-1 block">{t.lastName}</label>
                    <Input value={lastName} onChange={(e) => setLastName(e.target.value)} />
                  </div>
                </div>
                <div>
                  <label className="text-xs font-medium mb-1 block">Nom de la boutique</label>
                  <Input
                    value={shopName}
                    onChange={(e) => setShopName(e.target.value)}
                    placeholder="Ex: Chez Kofi, Boutique Mode..."
                  />
                  <p className="text-xs text-muted-foreground mt-1">Affiché dans le catalogue MarketPlace. Si vide, votre prénom sera utilisé.</p>
                </div>
                <div>
                  <label className="text-xs font-medium mb-1 block">{t.tiktokFieldLabel}</label>
                  <div className="relative">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground pointer-events-none">@</span>
                    <Input
                      value={tiktokHandle}
                      onChange={(e) => setTiktokHandle(cleanTiktokInput(e.target.value))}
                      placeholder="monpseudo"
                      className="pl-7"
                      inputMode="text"
                      autoCapitalize="none"
                      autoCorrect="off"
                      spellCheck={false}
                      maxLength={120}
                    />
                  </div>
                  <p className="text-xs text-muted-foreground mt-1">{t.tiktokFieldHint}</p>
                </div>
                <div>
                  <label className="text-xs font-medium mb-1 block text-muted-foreground">{t.phoneReadonly}</label>
                  <Input value={vendor.phone} readOnly className="bg-muted text-muted-foreground" />
                </div>
                <Button
                  size="sm"
                  variant="outline"
                  className="w-full"
                  onClick={() => {
                    if (!firstName.trim() || !lastName.trim()) {
                      toast({ title: t.nameRequired, variant: "destructive" });
                      return;
                    }
                    if (!isValidTiktokHandle(tiktokHandle)) {
                      toast({ title: t.tiktokInvalid, variant: "destructive" });
                      return;
                    }
                    if (
                      firstName.trim() === vendor.firstName &&
                      lastName.trim() === vendor.lastName &&
                      (shopName.trim() || null) === (vendor.shopName ?? null) &&
                      (tiktokHandle || null) === (cleanTiktokInput(vendor.tiktokHandle ?? "") || null)
                    ) {
                      toast({ title: t.noChangesDetected });
                      return;
                    }
                    setConfirmNameOpen(true);
                  }}
                >
                  {t.saveChanges}
                </Button>
              </div>

              {/* Adresse e-mail du compte */}
              <div className="border-t pt-4 space-y-3">
                <div>
                  <label className="text-xs font-medium mb-1 block">{isFr ? "Adresse e-mail" : "E-mail address"}</label>
                  <Input
                    value={emailLoaded ? (accountEmail ?? "") : "…"}
                    readOnly
                    placeholder={isFr ? "Aucun e-mail associé" : "No e-mail linked"}
                    className="bg-muted text-muted-foreground"
                  />
                  <p className="text-xs text-muted-foreground mt-1">
                    {isFr
                      ? "Permet de vous connecter avec votre e-mail et de réinitialiser automatiquement votre mot de passe."
                      : "Lets you sign in with your e-mail and automatically reset your password."}
                  </p>
                </div>

                {!emailEditing && (
                  <Button size="sm" variant="outline" className="w-full gap-2" onClick={() => setEmailEditing(true)}>
                    <Mail className="w-4 h-4" />
                    {accountEmail
                      ? (isFr ? "Modifier mon e-mail" : "Change my e-mail")
                      : (isFr ? "Ajouter mon e-mail" : "Add my e-mail")}
                  </Button>
                )}

                {emailEditing && emailStep === "input" && (
                  <div className="space-y-2">
                    <Input
                      type="email"
                      autoComplete="email"
                      autoCapitalize="none"
                      placeholder={isFr ? "vous@exemple.com" : "you@example.com"}
                      value={emailInput}
                      onChange={(e) => setEmailInput(e.target.value)}
                      onKeyDown={(e) => { if (e.key === "Enter") handleEmailRequest(); }}
                    />
                    <p className="text-xs text-muted-foreground">
                      {isFr
                        ? "Un code de vérification sera envoyé sur votre numéro de téléphone."
                        : "A verification code will be sent to your phone number."}
                    </p>
                    <div className="flex gap-2">
                      <Button size="sm" variant="outline" className="flex-1" onClick={resetEmailForm} disabled={emailBusy}>
                        {t.cancel}
                      </Button>
                      <Button size="sm" className="flex-1" onClick={handleEmailRequest} disabled={emailBusy}>
                        {emailBusy ? (isFr ? "Envoi…" : "Sending…") : (isFr ? "Continuer" : "Continue")}
                      </Button>
                    </div>
                  </div>
                )}

                {emailEditing && emailStep === "otp" && (
                  <div className="space-y-2">
                    <p className="text-xs text-muted-foreground">
                      {emailOtpSent
                        ? (isFr
                            ? `Entrez le code à 6 chiffres envoyé sur votre numéro ${emailPhoneMasked}.`
                            : `Enter the 6-digit code sent to your number ${emailPhoneMasked}.`)
                        : (isFr
                            ? "Le code a été enregistré, mais l'envoi automatique a échoué. Contactez l'administrateur."
                            : "The code was saved, but automatic delivery failed. Contact the administrator.")}
                    </p>
                    <input
                      type="text"
                      inputMode="numeric"
                      pattern="[0-9]*"
                      maxLength={6}
                      placeholder="000000"
                      value={emailOtp}
                      onChange={(e) => setEmailOtp(e.target.value.replace(/\D/g, "").slice(0, 6))}
                      onKeyDown={(e) => { if (e.key === "Enter") handleEmailVerify(); }}
                      className="w-full border rounded-lg px-4 py-2 text-center text-2xl font-mono tracking-widest focus:outline-none focus:ring-2 focus:ring-primary"
                      autoFocus
                    />
                    <div className="flex gap-2">
                      <Button size="sm" variant="outline" className="flex-1" onClick={resetEmailForm} disabled={emailBusy}>
                        {t.cancel}
                      </Button>
                      <Button size="sm" className="flex-1" onClick={handleEmailVerify} disabled={emailBusy || emailOtp.trim().length < 6}>
                        {emailBusy ? (isFr ? "Vérification…" : "Verifying…") : (isFr ? "Vérifier" : "Verify")}
                      </Button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ── SÉCURITÉ ────────────────────────────────────────────── */}
          {screen === "securite" && (
            <div className="space-y-3 pb-2">
              <div>
                <label className="text-xs font-medium mb-1 block">{t.oldPassword}</label>
                <div className="relative">
                  <Input
                    type={showOldPwd ? "text" : "password"}
                    value={oldPwd}
                    onChange={(e) => setOldPwd(e.target.value)}
                    className="pr-10"
                    placeholder="••••••"
                  />
                  <button type="button" onClick={() => setShowOldPwd((v) => !v)} className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground">
                    {showOldPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>
              <div>
                <label className="text-xs font-medium mb-1 block">{t.newPassword}</label>
                <div className="relative">
                  <Input
                    type={showNewPwd ? "text" : "password"}
                    value={newPwd}
                    onChange={(e) => setNewPwd(e.target.value)}
                    className="pr-10"
                    placeholder={t.minChars}
                  />
                  <button type="button" onClick={() => setShowNewPwd((v) => !v)} className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground">
                    {showNewPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>
              <div>
                <label className="text-xs font-medium mb-1 block">{t.confirmNewPassword}</label>
                <div className="relative">
                  <Input
                    type={showConfirmPwd ? "text" : "password"}
                    value={confirmPwd}
                    onChange={(e) => setConfirmPwd(e.target.value)}
                    className="pr-10"
                    placeholder={t.repeatPassword}
                  />
                  <button type="button" onClick={() => setShowConfirmPwd((v) => !v)} className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground">
                    {showConfirmPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>
              <Button
                size="sm"
                variant="outline"
                className="w-full"
                onClick={() => {
                  if (!oldPwd || !newPwd || !confirmPwd) {
                    toast({ title: t.allFieldsRequired, variant: "destructive" });
                    return;
                  }
                  if (newPwd !== confirmPwd) {
                    toast({ title: t.passwordsDontMatch, variant: "destructive" });
                    return;
                  }
                  if (newPwd.length < 6) {
                    toast({ title: t.min6Chars, variant: "destructive" });
                    return;
                  }
                  setConfirmPwdOpen(true);
                }}
              >
                {t.changePassword}
              </Button>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Confirm name change */}
      <Dialog open={confirmNameOpen} onOpenChange={setConfirmNameOpen}>
        <DialogContent className="sm:max-w-[340px]">
          <DialogHeader><DialogTitle>{t.confirmChangesTitle}</DialogTitle></DialogHeader>
          <DialogDescription>
            {t.confirmNameDesc(`${firstName.trim()} ${lastName.trim()}`)}
          </DialogDescription>
          <div className="flex gap-2 justify-end">
            <Button variant="outline" onClick={() => setConfirmNameOpen(false)}>{t.cancel}</Button>
            <Button onClick={handleSaveName} disabled={updateName.isPending}>
              {updateName.isPending ? t.saving : t.confirm}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Confirm password change */}
      <Dialog open={confirmPwdOpen} onOpenChange={setConfirmPwdOpen}>
        <DialogContent className="sm:max-w-[340px]">
          <DialogHeader><DialogTitle>{t.confirmChangeTitle}</DialogTitle></DialogHeader>
          <DialogDescription>{t.confirmPwdDesc}</DialogDescription>
          <div className="flex gap-2 justify-end">
            <Button variant="outline" onClick={() => setConfirmPwdOpen(false)}>{t.cancel}</Button>
            <Button onClick={handleChangePassword} disabled={changePassword.isPending}>
              {changePassword.isPending ? t.modifying : t.confirm}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Confirm logout */}
      <Dialog open={confirmLogoutOpen} onOpenChange={setConfirmLogoutOpen}>
        <DialogContent className="sm:max-w-[340px]">
          <DialogHeader><DialogTitle>{t.logoutTitle}</DialogTitle></DialogHeader>
          <DialogDescription>{t.logoutDesc}</DialogDescription>
          <div className="flex gap-2 justify-end">
            <Button variant="outline" onClick={() => setConfirmLogoutOpen(false)}>{t.cancel}</Button>
            <Button variant="destructive" onClick={() => { setConfirmLogoutOpen(false); onOpenChange(false); onLogout(); }}>
              {t.logout}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
