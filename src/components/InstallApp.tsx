import { useEffect, useState } from "react";
import { Download, Share, SquarePlus } from "lucide-react";
import { Modal } from "./UI";

type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

function isStandalone() {
  if (typeof window === "undefined") return false;
  const displayStandalone = window.matchMedia("(display-mode: standalone)").matches || window.matchMedia("(display-mode: minimal-ui)").matches;
  const iosStandalone = (window.navigator as Navigator & { standalone?: boolean }).standalone === true;
  return displayStandalone || iosStandalone;
}

function isIOSSafari() {
  if (typeof navigator === "undefined") return false;
  const ua = navigator.userAgent;
  const ios = /iphone|ipad|ipod/i.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const otherBrowser = /CriOS|FxiOS|EdgiOS|OPiOS|DuckDuckGo|GSA/i.test(ua);
  return ios && /Safari/i.test(ua) && !otherBrowser;
}

export default function InstallApp({ compact = false }: { compact?: boolean }) {
  const [promptEvent, setPromptEvent] = useState<BeforeInstallPromptEvent | null>(null);
  const [installed, setInstalled] = useState(isStandalone);
  const [ios, setIos] = useState(isIOSSafari);
  const [iosOpen, setIosOpen] = useState(false);

  useEffect(() => {
    setInstalled(isStandalone());
    setIos(isIOSSafari());

    const onPrompt = (event: Event) => {
      event.preventDefault();
      setPromptEvent(event as BeforeInstallPromptEvent);
    };
    const onInstalled = () => {
      setInstalled(true);
      setPromptEvent(null);
    };

    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);

    const media = window.matchMedia("(display-mode: standalone)");
    const onDisplayMode = () => {
      if (isStandalone()) {
        setInstalled(true);
        setPromptEvent(null);
      }
    };
    media.addEventListener?.("change", onDisplayMode);

    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
      media.removeEventListener?.("change", onDisplayMode);
    };
  }, []);

  if (installed) return null;

  const canPrompt = Boolean(promptEvent);
  if (!canPrompt && !ios) return null;

  const handleClick = async () => {
    if (!canPrompt) {
      if (ios) setIosOpen(true);
      return;
    }
    if (!promptEvent) return;
    await promptEvent.prompt();
    const choice = await promptEvent.userChoice.catch(() => ({ outcome: "dismissed" as const }));
    setPromptEvent(null);
    if (choice.outcome === "accepted") setInstalled(true);
  };

  return (
    <>
      {compact ? (
        <button type="button" className="icon-btn -mr-1" onClick={() => void handleClick()} aria-label="Install app" title="Install app">
          <Download size={18} />
        </button>
      ) : (
        <button
          type="button"
          onClick={() => void handleClick()}
          className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-muted transition hover:bg-raised/80 hover:text-ink"
          aria-label="Install app"
        >
          <Download size={17} />
          <span>Install app</span>
        </button>
      )}

      <Modal open={iosOpen} onClose={() => setIosOpen(false)} title="Install StudyUp on iPhone" description="Add StudyUp to your Home Screen. It opens in its own window without the browser bar." size="sm">
        <ol className="space-y-3 text-sm text-ink">
          <li className="flex items-start gap-3">
            <span className="grid h-6 w-6 shrink-0 place-items-center rounded-lg bg-accent/12 text-xs font-semibold text-accent">1</span>
            <span className="flex flex-1 items-center gap-2">
              Tap the Share button <Share size={15} className="inline text-accent" aria-hidden="true" /> in Safari.
            </span>
          </li>
          <li className="flex items-start gap-3">
            <span className="grid h-6 w-6 shrink-0 place-items-center rounded-lg bg-accent/12 text-xs font-semibold text-accent">2</span>
            <span className="flex flex-1 items-center gap-2">
              Scroll and tap <strong className="font-semibold">Add to Home Screen</strong> <SquarePlus size={15} className="inline text-accent" aria-hidden="true" />.
            </span>
          </li>
          <li className="flex items-start gap-3">
            <span className="grid h-6 w-6 shrink-0 place-items-center rounded-lg bg-accent/12 text-xs font-semibold text-accent">3</span>
            <span className="flex-1">Tap <strong className="font-semibold">Add</strong>. StudyUp is now on your Home Screen.</span>
          </li>
        </ol>
        <button type="button" className="btn-primary mt-6 w-full" onClick={() => setIosOpen(false)}>
          Got it
        </button>
      </Modal>
    </>
  );
}
