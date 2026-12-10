import { useState } from "react";
import { Check, ChevronDown, Copy } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { useSiteSettings } from "@/lib/site-settings";
import { useT } from "@/lib/i18n";
import { copyTextToClipboard, TIKTOK_SCRIPTS } from "@/lib/tiktok";

/**
 * Guide pliable « Comment mettre ce lien sur TikTok ? » (fermé par défaut pour ne pas encombrer
 * l'écran mobile), affiché juste sous le bloc « Lien de ma boutique ».
 */
export function TikTokGuide({ tiktokHandle }: { tiktokHandle?: string | null }) {
  const { lang } = useSiteSettings();
  const t = useT(lang);
  const { toast } = useToast();
  const [open, setOpen] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const handleCopyScript = (id: string, text: string) => {
    copyTextToClipboard(text).then((ok) => {
      if (!ok) {
        toast({ title: t.tiktokCopyFailed, description: text, variant: "destructive" });
        return;
      }
      setCopiedId(id);
      toast({ title: t.tiktokScriptCopied });
      setTimeout(() => setCopiedId((current) => (current === id ? null : current)), 2000);
    });
  };

  return (
    <div className="rounded-xl border bg-card mb-4 overflow-hidden">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-controls="tiktok-guide-panel"
        className="w-full flex items-center justify-between gap-2 px-3 py-2.5 text-left text-xs font-semibold text-foreground hover:bg-muted/60 active:bg-muted transition-colors"
      >
        <span className="min-w-0 break-words">{t.tiktokGuideToggle}</span>
        <ChevronDown className={`w-4 h-4 flex-shrink-0 text-muted-foreground transition-transform ${open ? "rotate-180" : ""}`} />
      </button>

      {open && (
        <div id="tiktok-guide-panel" className="border-t px-3 py-3 space-y-3 text-xs">
          <div>
            <p className="font-semibold text-primary mb-0.5">{t.tiktokGuideStep1Title}</p>
            <p className="text-muted-foreground">{t.tiktokGuideStep1}</p>
          </div>

          <div>
            <p className="font-semibold text-primary mb-0.5">{t.tiktokGuideStep2Title}</p>
            <div className="space-y-2 text-muted-foreground">
              <div>
                <p className="font-medium text-foreground mb-0.5">{t.tiktokGuideStep2Case1Title}</p>
                <ol className="list-decimal pl-4 space-y-0.5">
                  <li>{t.tiktokGuideStep2Case1a}</li>
                  <li>{t.tiktokGuideStep2Case1b}</li>
                  <li>{t.tiktokGuideStep2Case1c}</li>
                </ol>
              </div>
              <div>
                <p className="font-medium text-foreground mb-0.5">{t.tiktokGuideStep2Case2Title}</p>
                <ol className="list-decimal pl-4 space-y-0.5">
                  <li>{t.tiktokGuideStep2Case2a}</li>
                  <li>{t.tiktokGuideStep2Case2b}</li>
                  <li>{t.tiktokGuideStep2Case2c}</li>
                </ol>
              </div>
            </div>
          </div>

          <div className="rounded-lg border border-primary/30 bg-primary/5 p-2.5">
            <p className="font-semibold text-foreground mb-0.5">{t.tiktokHandleTipTitle}</p>
            {tiktokHandle ? (
              <p className="text-muted-foreground">
                {t.tiktokHandleActive} <span className="font-semibold text-foreground">@{tiktokHandle}</span>
              </p>
            ) : (
              <p className="text-muted-foreground">{t.tiktokHandleTip}</p>
            )}
          </div>

          <div>
            <p className="font-semibold text-primary mb-0.5">{t.tiktokGuideStep3Title}</p>
            <p className="text-muted-foreground mb-2">{t.tiktokGuideStep3}</p>
            <div className="space-y-2">
              {TIKTOK_SCRIPTS.map((script) => {
                const isCopied = copiedId === script.id;
                return (
                  <div key={script.id} className="rounded-lg bg-muted p-2.5">
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <p className="font-semibold text-foreground min-w-0 break-words">{script.title}</p>
                      <button
                        type="button"
                        onClick={() => handleCopyScript(script.id, script.text)}
                        className="flex-shrink-0 inline-flex items-center gap-1 rounded-md bg-primary text-primary-foreground px-2 py-1 text-[11px] font-semibold hover:bg-primary/90 active:scale-95 transition-all"
                      >
                        {isCopied ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                        {isCopied ? t.tiktokScriptCopiedBtn : t.tiktokCopyScript}
                      </button>
                    </div>
                    <p className="text-muted-foreground leading-relaxed">« {script.text} »</p>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
