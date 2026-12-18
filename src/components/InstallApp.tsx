import { useEffect, useState, type ReactNode } from "react";
import { CheckCircle2, Download, MoreVertical, Monitor, Share, Smartphone, SquarePlus } from "lucide-react";
import { Modal } from "./UI";
import { cn } from "../lib/utils";

type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

type Variant = "sidebar" | "compact" | "header";
type Platform = "computer" | "android" | "ios";

function isStandalone() {
  if (typeof window === "undefined") return false;
  const displayStandalone = window.matchMedia("(display-mode: standalone)").matches || window.matchMedia("(display-mode: minimal-ui)").matches;
  const iosStandalone = (window.navigator as Navigator & { standalone?: boolean }).standalone === true;
  return displayStandalone || iosStandalone;
}

function detectPlatform(): Platform {
  if (typeof navigator === "undefined") return "computer";
  const ua = navigator.userAgent;
  const ios = /iphone|ipad|ipod/i.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  if (ios) return "ios";
  if (/android/i.test(ua)) return "android";
  return "computer";
}

const STEP_BADGE = "grid h-6 w-6 shrink-0 place-items-center rounded-lg bg-accent/12 text-xs font-semibold text-accent";

function Steps({ items }: { items: ReactNode[] }) {
  return (
    <ol className="space-y-2.5 text-sm leading-relaxed text-ink">
      {items.map((item, index) => (
        <li key={index} className="flex items-start gap-3">
          <span className={STEP_BADGE}>{index + 1}</span>
          <span className="flex-1">{item}</span>
        </li>
      ))}
    </ol>
  );
}

function GuideCard({ icon, title, steps, current }: { icon: ReactNode; title: string; steps: ReactNode[]; current: boolean }) {
  return (
    <section className={cn("rounded-2xl border p-4", current ? "border-accent/40 bg-accent/[0.06]" : "border-line bg-raised/40")}>
      <div className="mb-3 flex items-center gap-2.5">
        <span className={cn("grid h-8 w-8 shrink-0 place-items-center rounded-xl", current ? "bg-accent/15 text-accent" : "bg-raised text-muted")}>{icon}</span>
        <h3 className="flex-1 text-sm font-semibold text-ink">{title}</h3>
        {current && <span className="chip border-accent/30 bg-accent/10 text-accent">This device</span>}
      </div>
      <Steps items={steps} />
    </section>
  );
}

export default function InstallApp({ variant = "sidebar" }: { variant?: Variant }) {
  const [promptEvent, setPromptEvent] = useState<BeforeInstallPromptEvent | null>(null);
  const [installed, setInstalled] = useState(isStandalone);
  const [platform, setPlatform] = useState<Platform>("computer");
  const [helpOpen, setHelpOpen] = useState(false);

  useEffect(() => {
    setInstalled(isStandalone());
    setPlatform(detectPlatform());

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

  if (installed) {
    if (variant === "compact") return null;
    return (
      <span className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-muted" aria-label="StudyUp is installed">
        <CheckCircle2 size={17} className="text-good" />
        <span>Installed</span>
      </span>
    );
  }

  const handleClick = async () => {
    if (!promptEvent) {
      setHelpOpen(true);
      return;
    }
    try {
      await promptEvent.prompt();
      const choice = await promptEvent.userChoice.catch(() => ({ outcome: "dismissed" as const }));
      setPromptEvent(null);
      if (choice.outcome === "accepted") setInstalled(true);
    } catch {
      setPromptEvent(null);
      setHelpOpen(true);
    }
  };

  const buttonClass =
    variant === "compact"
      ? "inline-flex h-9 items-center gap-1.5 rounded-xl border border-line bg-raised/50 px-2.5 text-sm font-medium text-ink transition hover:border-accent/40 hover:bg-raised active:scale-95"
      : variant === "header"
        ? "inline-flex items-center gap-2 rounded-xl border border-line bg-panel/70 px-3 py-2 text-sm font-medium text-ink shadow-card transition hover:border-accent/40 hover:bg-raised active:scale-95"
        : "flex w-full items-center gap-3 rounded-xl border border-line bg-raised/50 px-3 py-2.5 text-sm font-medium text-ink transition hover:border-accent/40 hover:bg-raised active:scale-[0.98]";

  const iconSize = variant === "sidebar" ? 17 : 16;

  const guides: { key: Platform; icon: ReactNode; title: string; steps: ReactNode[] }[] = [
    {
      key: "computer",
      icon: <Monitor size={16} />,
      title: "Chrome or Edge on a computer",
      steps: [
        <>
          Click the install icon <Download size={14} className="inline text-accent" aria-hidden="true" /> at the right of the address bar.
        </>,
        <>
          Or open the menu <MoreVertical size={14} className="inline text-accent" aria-hidden="true" />, then <strong className="font-semibold">Cast, save and share</strong> (Chrome) or <strong className="font-semibold">Apps</strong> (Edge), then{" "}
          <strong className="font-semibold">Install this site as an app</strong>.
        </>,
        <>
          Click <strong className="font-semibold">Install</strong>.
        </>,
      ],
    },
    {
      key: "android",
      icon: <Smartphone size={16} />,
      title: "Chrome on Android",
      steps: [
        <>
          Open the menu <MoreVertical size={14} className="inline text-accent" aria-hidden="true" />.
        </>,
        <>
          Tap <strong className="font-semibold">Install app</strong> or <strong className="font-semibold">Add to Home screen</strong>.
        </>,
        <>
          Tap <strong className="font-semibold">Install</strong> or <strong className="font-semibold">Add</strong>.
        </>,
      ],
    },
    {
      key: "ios",
      icon: <Share size={16} />,
      title: "Safari on iPhone or iPad",
      steps: [
        <>
          Tap the Share button <Share size={14} className="inline text-accent" aria-hidden="true" />.
        </>,
        <>
          Scroll and tap <strong className="font-semibold">Add to Home Screen</strong> <SquarePlus size={14} className="inline text-accent" aria-hidden="true" />.
        </>,
        <>
          Tap <strong className="font-semibold">Add</strong>.
        </>,
      ],
    },
  ];

  return (
    <>
      {variant === "compact" ? (
        <button type="button" className={buttonClass} onClick={() => void handleClick()} aria-label="Install app" title="Install app">
          <Download size={iconSize} className="text-accent" />
          <span className="hidden sm:inline">Install app</span>
        </button>
      ) : (
        <button type="button" className={buttonClass} onClick={() => void handleClick()} aria-label="Install app">
          <Download size={iconSize} className="shrink-0 text-accent" />
          <span>Install app</span>
        </button>
      )}

      <Modal
        open={helpOpen}
        onClose={() => setHelpOpen(false)}
        title="Install StudyUp"
        description="Add StudyUp to your device for a full-screen app with its own icon."
        size="sm"
      >
        <div className="space-y-3">
          {[...guides].sort((a, b) => Number(b.key === platform) - Number(a.key === platform)).map((guide) => (
            <GuideCard key={guide.key} icon={guide.icon} title={guide.title} steps={guide.steps} current={guide.key === platform} />
          ))}
        </div>
        <button type="button" className="btn-primary mt-6 w-full" onClick={() => setHelpOpen(false)}>
          Got it
        </button>
      </Modal>
    </>
  );
}
