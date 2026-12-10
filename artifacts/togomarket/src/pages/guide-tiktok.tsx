import { useEffect, useState, type ReactNode } from "react";
import { useLocation } from "wouter";
import { ArrowLeft, Check, Copy, LayoutGrid, MessageCircle, Phone, Store, UserPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import { copyTextToClipboard, TIKTOK_PAGE_SCRIPTS } from "@/lib/tiktok";

const SITE_URL = "https://www.togomarket.site";
const PAGE_URL = `${SITE_URL}/guide-tiktok`;
const PAGE_TITLE = "À propos de TogoMarket, Lier TikTok & Créer votre compte";
const PAGE_DESCRIPTION =
  "Découvrez les services de TogoMarket, comment relier votre boutique à TikTok et comment créer votre compte en quelques étapes.";
const SHOP_LINK_EXAMPLE = `${SITE_URL}/?shop=MTA5`;

/**
 * Métadonnées de la page (titre, description, Open Graph, canonique) pendant qu'elle est affichée.
 * Les valeurs d'origine sont restaurées au démontage (la page d'accueil gère ensuite sa propre balise canonique).
 * Pour les robots qui n'exécutent pas le JavaScript, le serveur injecte les mêmes balises (routes/guide-tiktok.ts).
 */
function usePageMeta() {
  useEffect(() => {
    const restores: Array<() => void> = [];

    const previousTitle = document.title;
    document.title = PAGE_TITLE;
    restores.push(() => {
      document.title = previousTitle;
    });

    const upsertMeta = (attr: "name" | "property", key: string, content: string) => {
      let el = document.head.querySelector<HTMLMetaElement>(`meta[${attr}="${key}"]`);
      const created = !el;
      const previous = el?.content ?? "";
      if (!el) {
        el = document.createElement("meta");
        el.setAttribute(attr, key);
        document.head.appendChild(el);
      }
      el.content = content;
      restores.push(() => {
        if (created) el?.remove();
        else if (el) el.content = previous;
      });
    };

    upsertMeta("name", "description", PAGE_DESCRIPTION);
    upsertMeta("property", "og:title", PAGE_TITLE);
    upsertMeta("property", "og:description", PAGE_DESCRIPTION);
    upsertMeta("property", "og:type", "website");
    upsertMeta("property", "og:url", PAGE_URL);
    upsertMeta("property", "og:image", `${SITE_URL}/opengraph.jpg`);
    upsertMeta("name", "twitter:title", PAGE_TITLE);
    upsertMeta("name", "twitter:description", PAGE_DESCRIPTION);

    let link =
      document.head.querySelector<HTMLLinkElement>("#canonical-link") ??
      document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    const linkCreated = !link;
    const previousHref = link?.href ?? "";
    if (!link) {
      link = document.createElement("link");
      link.rel = "canonical";
      link.id = "canonical-link";
      document.head.appendChild(link);
    }
    link.href = PAGE_URL;
    restores.push(() => {
      if (linkCreated) link?.remove();
      else if (link) link.href = previousHref;
    });

    return () => restores.reverse().forEach((restore) => restore());
  }, []);
}

function TikTokIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <path d="M12.525.02c1.31-.02 2.61-.01 3.91-.02.08 1.53.63 3.09 1.75 4.17 1.12 1.11 2.7 1.62 4.24 1.79v4.03c-1.44-.05-2.89-.35-4.2-.97-.57-.26-1.1-.59-1.62-.93-.01 2.92.01 5.84-.02 8.75-.08 1.4-.54 2.79-1.35 3.94-1.31 1.92-3.58 3.17-5.91 3.21-1.43.08-2.86-.31-4.08-1.03-2.02-1.19-3.44-3.37-3.65-5.71-.02-.5-.03-1-.01-1.49.18-1.9 1.12-3.72 2.58-4.96 1.66-1.44 3.98-2.13 6.15-1.72.02 1.48-.04 2.96-.04 4.44-.99-.32-2.15-.23-3.02.37-.63.41-1.11 1.04-1.36 1.75-.21.51-.15 1.07-.14 1.61.24 1.64 1.82 3.02 3.5 2.87 1.12-.01 2.19-.66 2.77-1.61.19-.33.4-.67.41-1.06.1-1.79.06-3.57.07-5.36.01-4.03-.01-8.05.02-12.07z" />
    </svg>
  );
}

function Section({ title, icon, children }: { title: string; icon?: ReactNode; children: ReactNode }) {
  return (
    <section className="bg-card border rounded-2xl p-5 space-y-3">
      <h2 className="font-bold text-lg text-primary flex items-center gap-2">
        {icon}
        {title}
      </h2>
      <div className="space-y-3 text-sm leading-relaxed text-muted-foreground">{children}</div>
    </section>
  );
}

function NumberedSteps({ items }: { items: ReactNode[] }) {
  return (
    <ol className="space-y-2">
      {items.map((item, index) => (
        <li key={index} className="flex gap-2.5">
          <span className="flex-shrink-0 w-5 h-5 mt-0.5 rounded-full bg-primary text-primary-foreground text-[11px] font-bold flex items-center justify-center">
            {index + 1}
          </span>
          <span className="min-w-0">{item}</span>
        </li>
      ))}
    </ol>
  );
}

export default function GuideTikTok() {
  usePageMeta();
  const [, navigate] = useLocation();
  const { toast } = useToast();
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Ouvre l'application sur l'écran « Créer un compte » (la page d'accueil lit ?signup=1).
  const goToSignup = () => navigate("/?signup=1");

  const handleCopy = (id: string, text: string) => {
    copyTextToClipboard(text).then((ok) => {
      if (!ok) {
        toast({ title: "Copie impossible. Copiez ce texte manuellement :", description: text, variant: "destructive" });
        return;
      }
      setCopiedId(id);
      toast({ title: "Script copié !" });
      setTimeout(() => setCopiedId((current) => (current === id ? null : current)), 2000);
    });
  };

  return (
    <div className="min-h-[100dvh] bg-background">
      <header className="sticky top-0 z-50 border-b bg-background/95 backdrop-blur shadow-sm">
        <div className="container mx-auto px-3 h-14 flex items-center justify-between gap-2 max-w-2xl">
          <a
            href={SITE_URL}
            className="flex items-center gap-1.5 text-muted-foreground hover:text-foreground transition-colors min-w-0"
            aria-label="Retour au site TogoMarket"
          >
            <ArrowLeft className="w-5 h-5 flex-shrink-0" />
            <span className="font-bold text-sm text-foreground truncate">TogoMarket</span>
          </a>
          <Button size="sm" className="h-9 gap-1.5 rounded-full flex-shrink-0" onClick={goToSignup}>
            <UserPlus className="w-4 h-4" />
            Créer un compte
          </Button>
        </div>
      </header>

      <main className="container mx-auto px-4 py-6 max-w-2xl space-y-5">
        <div className="text-center space-y-2 pb-1">
          <h1 className="text-2xl font-bold leading-tight">À propos de TogoMarket, Lier TikTok &amp; Créer votre compte</h1>
          <p className="text-sm text-muted-foreground">{PAGE_DESCRIPTION}</p>
        </div>

        <Section title="À propos de TogoMarket" icon={<Store className="w-5 h-5" />}>
          <p>
            TogoMarket est une place de marché en ligne et une application web progressive (PWA) conçue pour connecter
            acheteurs et vendeurs autour de boutiques dédiées, d'annonces et de services. Elle s'utilise depuis le navigateur
            du téléphone et peut aussi être ajoutée à l'écran d'accueil.
          </p>
          <ul className="space-y-2">
            <li className="flex gap-2.5">
              <LayoutGrid className="w-4 h-4 mt-0.5 flex-shrink-0 text-primary" />
              <span>
                <strong className="text-foreground">Boutiques et annonces :</strong> chaque vendeur présente ses articles
                dans une vitrine, avec un lien dédié à sa boutique qu'il peut partager.
              </span>
            </li>
            <li className="flex gap-2.5">
              <MessageCircle className="w-4 h-4 mt-0.5 flex-shrink-0 text-primary" />
              <span>
                <strong className="text-foreground">Messagerie :</strong> acheteurs et vendeurs peuvent échanger directement
                sur la plateforme.
              </span>
            </li>
            <li className="flex gap-2.5">
              <Phone className="w-4 h-4 mt-0.5 flex-shrink-0 text-primary" />
              <span>
                <strong className="text-foreground">Liberté de contact :</strong> vendeurs et acheteurs restent libres
                d'utiliser leurs propres moyens (téléphone, WhatsApp, réseaux sociaux, etc.) pour organiser leurs échanges et
                convenir ensemble des modalités de leur transaction.
              </span>
            </li>
            <li className="flex gap-2.5">
              <LayoutGrid className="w-4 h-4 mt-0.5 flex-shrink-0 text-primary" />
              <span>
                <strong className="text-foreground">Rubriques et services :</strong> accès aux différentes rubriques et aux
                services proposés sur la plateforme depuis l'application.
              </span>
            </li>
          </ul>
        </Section>

        <Section title="Partie 1 — Lier votre boutique à TikTok" icon={<TikTokIcon className="w-5 h-5 fill-current" />}>
          <p>
            Votre lien de boutique ressemble à <span className="font-mono text-foreground break-all">{SHOP_LINK_EXAMPLE}</span>.
            Vous le retrouvez dans l'application, dans <strong className="text-foreground">Ma Boutique</strong>, bloc «&nbsp;Lien de
            ma boutique&nbsp;» (bouton Copier, ou bouton TikTok qui copie le lien puis ouvre TikTok).
          </p>

          <div className="rounded-xl bg-muted p-3 space-y-2">
            <h3 className="font-semibold text-foreground">Cas A — Vous avez 1&nbsp;000 abonnés ou plus</h3>
            <NumberedSteps
              items={[
                <>Sur TikTok, allez dans <strong className="text-foreground">Profil &gt; Modifier le profil &gt; Liens &gt; Site Internet</strong>.</>,
                <>Collez le lien exact de votre boutique TogoMarket (<span className="font-mono break-all">{SITE_URL}/?shop=…</span>, tel que copié depuis « Ma Boutique »).</>,
                <>Enregistrez : le lien apparaît en lien cliquable juste sous votre bio.</>,
              ]}
            />
          </div>

          <div className="rounded-xl bg-muted p-3 space-y-2">
            <h3 className="font-semibold text-foreground">Cas B — Vous avez moins de 1&nbsp;000 abonnés</h3>
            <p className="text-xs">L'option « Liens » n'apparaît pas encore sur votre profil. Voici comment faire malgré tout :</p>
            <NumberedSteps
              items={[
                <>Collez le lien de votre boutique, accompagné de votre code boutique (le numéro de boutique indiqué dans « Ma Boutique »), dans <strong className="text-foreground">Modifier le profil &gt; Biographie</strong>.</>,
                <>Sous chacune de vos vidéos, postez le lien de votre boutique en commentaire, puis appuyez longuement dessus pour l'<strong className="text-foreground">épingler en haut</strong>.</>,
                <>Dans vos vidéos, invitez vos abonnés à aller sur <strong className="text-foreground">togomarket.site</strong> et à chercher le nom ou le code de votre boutique.</>,
              ]}
            />
          </div>

          <div className="rounded-xl border border-primary/30 bg-primary/5 p-3 space-y-1">
            <h3 className="font-semibold text-foreground">💡 Inspirez confiance : ajoutez votre @pseudo TikTok</h3>
            <p>
              Dans l'application, ouvrez <strong className="text-foreground">Paramètres &gt; Informations personnelles</strong> et
              renseignez le champ <strong className="text-foreground">« TikTok (@pseudo) »</strong>. Votre pseudo s'affichera sur
              la vitrine publique de votre boutique sous forme de badge cliquable vers votre profil TikTok officiel : vos abonnés
              et les acheteurs venus de TikTok voient que la boutique est bien la vôtre, ce qui les rassure.
            </p>
          </div>

          <div className="space-y-2 pt-1">
            <h3 className="font-semibold text-foreground">3 scripts vidéo de 15 secondes</h3>
            <p className="text-xs">Copiez un script, adaptez-le à votre produit et lisez-le face caméra.</p>
            {TIKTOK_PAGE_SCRIPTS.map((script) => {
              const isCopied = copiedId === script.id;
              return (
                <div key={script.id} className="rounded-xl border bg-background p-3">
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <p className="font-semibold text-foreground min-w-0 break-words">{script.title}</p>
                    <button
                      type="button"
                      onClick={() => handleCopy(script.id, script.text)}
                      className={`flex-shrink-0 inline-flex items-center gap-1 rounded-md px-2.5 py-1.5 text-xs font-semibold transition-all active:scale-95 ${
                        isCopied ? "bg-green-600 text-white" : "bg-primary text-primary-foreground hover:bg-primary/90"
                      }`}
                    >
                      {isCopied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                      {isCopied ? "Copié !" : "Copier"}
                    </button>
                  </div>
                  <p>« {script.text} »</p>
                </div>
              );
            })}
          </div>
        </Section>

        <Section title="Partie 2 — Créer votre compte sur TogoMarket" icon={<UserPlus className="w-5 h-5" />}>
          <p>Nouveau sur TogoMarket ? Voici les étapes pour démarrer :</p>
          <NumberedSteps
            items={[
              <>Appuyez sur <strong className="text-foreground">« Créer mon compte sur TogoMarket »</strong> ci-dessous.</>,
              <>Renseignez vos informations (prénom, nom, nom de boutique si vous en avez une, numéro de téléphone, mot de passe) et acceptez les conditions d'utilisation.</>,
              <>Validez votre numéro en suivant la méthode de vérification proposée à l'écran.</>,
              <>Configurez votre boutique ou publiez vos annonces. Selon l'état de votre compte, une activation peut être nécessaire : suivez les indications affichées dans l'application.</>,
              <>Dans <strong className="text-foreground">Paramètres &gt; Informations personnelles</strong>, ajoutez votre <strong className="text-foreground">@pseudo TikTok</strong> : il s'affichera sur votre vitrine publique et inspirera davantage confiance à vos visiteurs.</>,
              <>Partagez le lien de votre boutique (WhatsApp, TikTok, réseaux sociaux) et échangez avec vos acheteurs, ou avec les vendeurs si vous achetez, par les moyens de contact qui vous conviennent.</>,
            ]}
          />
          <Button className="w-full h-12 gap-2 text-base rounded-xl" onClick={goToSignup}>
            <UserPlus className="w-5 h-5" />
            Créer mon compte sur TogoMarket
          </Button>
        </Section>

        <footer className="text-center text-xs text-muted-foreground space-y-1 pb-6">
          <p>
            <a href={SITE_URL} className="underline">Retour à TogoMarket</a>
            {" · "}
            <a href="/cgu" className="underline">Conditions d'utilisation</a>
          </p>
        </footer>
      </main>
    </div>
  );
}
