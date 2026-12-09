import { useEffect, useState } from "react";
import { Download, MoreVertical, PlusSquare, Share, SquareCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useT } from "@/lib/i18n";
import { Modal } from "./Modal";

type InstallEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };
let deferred: InstallEvent | null = null;
const listeners = new Set<() => void>();
if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    deferred = e as InstallEvent;
    listeners.forEach((l) => l());
  });
  window.addEventListener("appinstalled", () => {
    deferred = null;
    listeners.forEach((l) => l());
  });
}

type Platform = "ios-safari" | "ios-other" | "android" | "samsung" | "firefox" | "desktop";
function detect(): Platform {
  const ua = navigator.userAgent;
  const ios = /iPad|iPhone|iPod/.test(ua) || (ua.includes("Mac") && navigator.maxTouchPoints > 1);
  if (ios) return /CriOS|FxiOS|EdgiOS|OPiOS/.test(ua) ? "ios-other" : "ios-safari";
  if (/SamsungBrowser/.test(ua)) return "samsung";
  if (/Firefox/.test(ua)) return "firefox";
  if (/Android/.test(ua)) return "android";
  return "desktop";
}

export function InstallButton({ variant = "outline", className }: { variant?: "outline" | "default" | "secondary"; className?: string }) {
  const t = useT();
  const [installed, setInstalled] = useState(false);
  const [open, setOpen] = useState(false);
  const [platform, setPlatform] = useState<Platform>("desktop");
  const [, tick] = useState(0);

  useEffect(() => {
    const standalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      (navigator as Navigator & { standalone?: boolean }).standalone === true;
    setInstalled(standalone);
    setPlatform(detect());
    const l = () => tick((n) => n + 1);
    listeners.add(l);
    const done = () => setInstalled(true);
    window.addEventListener("appinstalled", done);
    return () => {
      listeners.delete(l);
      window.removeEventListener("appinstalled", done);
    };
  }, []);

  if (installed) return null;

  const onClick = async () => {
    if (deferred) {
      const ev = deferred;
      await ev.prompt();
      const choice = await ev.userChoice;
      if (choice.outcome === "accepted") deferred = null;
      return;
    }
    setOpen(true);
  };

  const steps: { icon: typeof Share; text: string }[] =
    platform === "ios-safari"
      ? [
          { icon: Share, text: t("Tap the Share button.", "Touchez le bouton Partager.") },
          { icon: PlusSquare, text: t('Tap "Add to Home Screen".', "Touchez « Sur l'écran d'accueil ».") },
          { icon: SquareCheck, text: t('Tap "Add".', "Touchez « Ajouter ».") },
        ]
      : platform === "ios-other"
        ? [
            { icon: Share, text: t("Open this page in Safari first.", "Ouvrez d'abord cette page dans Safari.") },
            { icon: Share, text: t("In Safari, tap the Share button.", "Dans Safari, touchez le bouton Partager.") },
            { icon: PlusSquare, text: t('Tap "Add to Home Screen", then "Add".', "Touchez « Sur l'écran d'accueil », puis « Ajouter ».") },
          ]
        : platform === "android"
          ? [
              { icon: MoreVertical, text: t("Tap the ⋮ menu in Chrome.", "Touchez le menu ⋮ de Chrome.") },
              { icon: PlusSquare, text: t('Tap "Install app" or "Add to Home screen".', "Touchez « Installer l'application » ou « Ajouter à l'écran d'accueil ».") },
              { icon: SquareCheck, text: t('Tap "Install".', "Touchez « Installer ».") },
            ]
          : platform === "samsung"
            ? [
                { icon: MoreVertical, text: t("Tap the ☰ menu in Samsung Internet.", "Touchez le menu ☰ de Samsung Internet.") },
                { icon: PlusSquare, text: t('Tap "Add page to", then "Home screen".', "Touchez « Ajouter la page à », puis « Écran d'accueil ».") },
                { icon: SquareCheck, text: t('Tap "Add".', "Touchez « Ajouter ».") },
              ]
            : platform === "firefox"
              ? [
                  { icon: MoreVertical, text: t("On Android, tap the ⋮ menu in Firefox.", "Sur Android, touchez le menu ⋮ de Firefox.") },
                  { icon: PlusSquare, text: t('Tap "Install" or "Add to Home screen".', "Touchez « Installer » ou « Ajouter à l'écran d'accueil ».") },
                  { icon: SquareCheck, text: t("On a computer, open Vitals in Chrome or Edge to install it.", "Sur ordinateur, ouvrez Vitals dans Chrome ou Edge pour l'installer.") },
                ]
              : [
                  { icon: Download, text: t("Click the install icon at the right of the address bar.", "Cliquez sur l'icône d'installation à droite de la barre d'adresse.") },
                  { icon: MoreVertical, text: t('Or open the ⋮ menu and choose "Install Vitals".', "Ou ouvrez le menu ⋮ et choisissez « Installer Vitals ».") },
                  { icon: SquareCheck, text: t('Confirm with "Install".', "Confirmez avec « Installer ».") },
                ];

  return (
    <>
      <Button type="button" variant={variant} className={className} onClick={onClick}>
        <Download className="h-4 w-4" aria-hidden="true" />
        {t("Download the app", "Télécharger l'application")}
      </Button>
      <Modal
        open={open}
        onOpenChange={setOpen}
        title={t("Install Vitals", "Installer Vitals")}
        description={t("Add Vitals to your device in three steps.", "Ajoutez Vitals à votre appareil en trois étapes.")}
        footer={<Button onClick={() => setOpen(false)}>{t("Got it", "Compris")}</Button>}
      >
        <ol className="space-y-3">
          {steps.map((s, i) => (
            <li key={i} className="flex items-center gap-3 rounded-lg border p-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-accent text-accent-foreground">
                <s.icon className="h-5 w-5" aria-hidden="true" />
              </span>
              <span className="text-sm">
                <span className="font-semibold tabular-nums">{i + 1}. </span>
                {s.text}
              </span>
            </li>
          ))}
        </ol>
        <p className="mt-4 text-sm text-muted-foreground">
          {t("Then open Vitals from your home screen.", "Ouvrez ensuite Vitals depuis votre écran d'accueil.")}
        </p>
      </Modal>
    </>
  );
}
