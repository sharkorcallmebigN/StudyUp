import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { AlertCircle, CheckCircle2, Info, Loader2, LockKeyhole, X, type LucideIcon } from "lucide-react";
import gsap from "gsap";
import { cn } from "../lib/utils";
import { useReducedMotion } from "../lib/motion";

/* ------------------------------------------------------------------ */
/* Brand                                                               */
/* ------------------------------------------------------------------ */

export function Logo({ compact = false }: { compact?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2.5">
      <span className="relative grid h-9 w-9 shrink-0 place-items-center overflow-hidden rounded-xl bg-gradient-to-br from-[#9b86ff] via-[#7357f5] to-[#3f8cff] text-white shadow-[0_8px_24px_-8px_rgba(115,87,245,0.95)]">
        <span className="absolute inset-0 bg-[radial-gradient(circle_at_30%_20%,rgba(255,255,255,0.4),transparent_55%)]" />
        <LockKeyhole size={18} strokeWidth={2.4} className="relative" />
      </span>
      {!compact && <span className="text-lg font-bold tracking-tight text-ink">StudyUp</span>}
    </span>
  );
}

/* ------------------------------------------------------------------ */
/* Page header                                                         */
/* ------------------------------------------------------------------ */

export function PageHeader({
  title,
  subtitle,
  eyebrow,
  actions,
  leading,
}: {
  title: string;
  subtitle?: string;
  eyebrow?: string;
  actions?: ReactNode;
  leading?: ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between" data-motion="header">
      <div className="flex min-w-0 items-start gap-4">
        {leading && <div className="shrink-0">{leading}</div>}
        <div className="min-w-0">
          {eyebrow && <p className="eyebrow mb-1.5">{eyebrow}</p>}
          <h1 className="text-2xl font-bold tracking-tight text-ink sm:text-[28px]">{title}</h1>
          {subtitle && <p className="mt-1 max-w-2xl text-sm leading-relaxed text-muted">{subtitle}</p>}
        </div>
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Buttons with built-in busy state                                     */
/* ------------------------------------------------------------------ */

export function Spinner({ size = 16, className }: { size?: number; className?: string }) {
  return <Loader2 size={size} className={cn("animate-spin", className)} aria-hidden="true" />;
}

/* ------------------------------------------------------------------ */
/* Progress bar and ring                                               */
/* ------------------------------------------------------------------ */

export function ProgressBar({
  value,
  color = "#7a5cf5",
  className,
  height = 8,
  label,
}: {
  value: number;
  color?: string;
  className?: string;
  height?: number;
  label?: string;
}) {
  const pct = Math.max(0, Math.min(100, value));
  const innerRef = useRef<HTMLDivElement>(null);
  const reduced = useReducedMotion();

  useLayoutEffect(() => {
    const el = innerRef.current;
    if (!el) return;
    if (reduced) {
      gsap.set(el, { scaleX: 1, clearProps: "transform" });
      return;
    }
    const tween = gsap.fromTo(el, { scaleX: 0 }, { scaleX: 1, duration: 0.8, ease: "power3.out", delay: 0.08, clearProps: "transform" });
    return () => {
      tween.kill();
    };
  }, [pct, reduced]);

  return (
    <div
      className={cn("relative w-full overflow-hidden rounded-full bg-raised", className)}
      style={{ height }}
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(pct)}
      aria-label={label ?? "Progress"}
    >
      <div
        ref={innerRef}
        className="absolute inset-y-0 left-0 origin-left rounded-full transition-[width] duration-500"
        style={{ width: `${pct}%`, backgroundColor: color, transform: "scaleX(0)" }}
      />
    </div>
  );
}

export function ProgressRing({
  value,
  size = 132,
  stroke = 10,
  color = "#7a5cf5",
  trackClassName = "text-line/70",
  label,
  sublabel,
}: {
  value: number;
  size?: number;
  stroke?: number;
  color?: string;
  trackClassName?: string;
  label?: ReactNode;
  sublabel?: string;
}) {
  const pct = Math.max(0, Math.min(100, value));
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (pct / 100) * circumference;
  const circleRef = useRef<SVGCircleElement>(null);
  const reduced = useReducedMotion();

  useLayoutEffect(() => {
    const el = circleRef.current;
    if (!el) return;
    if (reduced) {
      gsap.set(el, { strokeDashoffset: offset });
      return;
    }
    const tween = gsap.fromTo(el, { strokeDashoffset: circumference }, { strokeDashoffset: offset, duration: 1.05, ease: "power3.out", delay: 0.1 });
    return () => {
      tween.kill();
    };
  }, [offset, circumference, reduced]);

  return (
    <div className="relative inline-grid shrink-0 place-items-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(pct)} aria-label="Goal progress">
        <circle cx={size / 2} cy={size / 2} r={radius} fill="none" stroke="currentColor" strokeWidth={stroke} className={trackClassName} />
        <circle
          ref={circleRef}
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={color}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={circumference}
        />
      </svg>
      <div className="absolute inset-0 grid place-items-center text-center">
        <div>
          {label !== undefined && <div className="text-xl font-bold leading-none tracking-tight text-ink">{label}</div>}
          {sublabel && <div className="mt-1 text-[11px] font-medium text-muted">{sublabel}</div>}
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Modal and confirmation dialog                                       */
/* ------------------------------------------------------------------ */

const MODAL_SIZES = { sm: "max-w-md", md: "max-w-lg", lg: "max-w-2xl" } as const;

export function Modal({
  open,
  onClose,
  title,
  description,
  children,
  size = "md",
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children: ReactNode;
  size?: keyof typeof MODAL_SIZES;
}) {
  const titleId = useId();
  const descriptionId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!open) return;
    const previous = document.activeElement as HTMLElement | null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const focusTimer = window.setTimeout(() => panelRef.current?.focus(), 0);

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        onCloseRef.current();
        return;
      }
      if (event.key !== "Tab" || !panelRef.current) return;
      const focusable = Array.from(
        panelRef.current.querySelectorAll<HTMLElement>(
          'button:not([disabled]), [href], input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
        ),
      ).filter((el) => el.offsetParent !== null);
      if (focusable.length === 0) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener("keydown", onKeyDown);
    return () => {
      window.clearTimeout(focusTimer);
      document.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = previousOverflow;
      previous?.focus?.();
    };
  }, [open]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center overflow-y-auto bg-black/60 p-0 backdrop-blur-sm animate-fade-in sm:items-center sm:p-4"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onCloseRef.current();
      }}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={description ? descriptionId : undefined}
        tabIndex={-1}
        className={cn(
          "relative max-h-[92vh] w-full overflow-y-auto rounded-t-3xl border border-line bg-panel p-5 shadow-2xl outline-none animate-scale-in sm:rounded-2xl sm:p-6",
          MODAL_SIZES[size],
        )}
      >
        <div className="mb-5 flex items-start justify-between gap-4">
          <div className="min-w-0">
            <h2 id={titleId} className="text-lg font-semibold tracking-tight text-ink">
              {title}
            </h2>
            {description && (
              <p id={descriptionId} className="mt-1 text-sm leading-relaxed text-muted">
                {description}
              </p>
            )}
          </div>
          <button type="button" onClick={() => onCloseRef.current()} className="icon-btn -mr-1 -mt-1" aria-label="Close dialog">
            <X size={18} />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function ConfirmDialog({
  open,
  onClose,
  onConfirm,
  title,
  message,
  confirmLabel = "Delete",
  busyLabel = "Deleting…",
}: {
  open: boolean;
  onClose: () => void;
  onConfirm: () => Promise<void> | void;
  title: string;
  message: string;
  confirmLabel?: string;
  busyLabel?: string;
}) {
  const [busy, setBusy] = useState(false);
  const handleConfirm = async () => {
    setBusy(true);
    try {
      await onConfirm();
      onClose();
    } catch {
      // The caller shows the error toast. Keep the dialog open so the user can retry.
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal open={open} onClose={() => !busy && onClose()} title={title} size="sm">
      <p className="text-sm leading-relaxed text-muted">{message}</p>
      <div className="mt-6 flex justify-end gap-2">
        <button type="button" className="btn-secondary" onClick={onClose} disabled={busy}>
          Cancel
        </button>
        <button type="button" className="btn-danger" onClick={handleConfirm} disabled={busy}>
          {busy && <Spinner size={15} />}
          {busy ? busyLabel : confirmLabel}
        </button>
      </div>
    </Modal>
  );
}

/* ------------------------------------------------------------------ */
/* Empty and error states                                              */
/* ------------------------------------------------------------------ */

export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
  compact = false,
}: {
  icon: LucideIcon;
  title: string;
  description: string;
  action?: ReactNode;
  compact?: boolean;
}) {
  return (
    <div className={cn("flex flex-col items-center justify-center rounded-2xl border border-dashed border-line bg-raised/35 px-5 text-center", compact ? "py-7" : "py-12")}>
      <div className="grid h-11 w-11 place-items-center rounded-2xl bg-accent/10 text-accent">
        <Icon size={20} />
      </div>
      <h3 className="mt-3 text-sm font-semibold text-ink">{title}</h3>
      <p className="mt-1 max-w-sm text-sm leading-relaxed text-muted">{description}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function InlineError({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div role="alert" className="flex flex-col gap-3 rounded-2xl border border-bad/25 bg-bad/10 p-4 text-sm text-bad sm:flex-row sm:items-center sm:justify-between">
      <div className="flex items-start gap-2.5">
        <AlertCircle size={18} className="mt-0.5 shrink-0" />
        <p>{message}</p>
      </div>
      {onRetry && (
        <button type="button" onClick={onRetry} className="btn-secondary shrink-0 border-bad/25 text-bad hover:border-bad/50">
          Try again
        </button>
      )}
    </div>
  );
}

export function FullScreenLoader({ label = "Loading your workspace…" }: { label?: string }) {
  return (
    <div className="grid min-h-screen place-items-center bg-canvas px-4">
      <div className="flex flex-col items-center gap-4 text-center">
        <div className="relative">
          <span className="absolute inset-0 rounded-2xl bg-accent/40 blur-xl animate-breathe" />
          <span className="relative animate-pulse">
            <Logo />
          </span>
        </div>
        <p className="text-sm text-muted">{label}</p>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Simple, safe Markdown renderer for assistant replies                */
/* ------------------------------------------------------------------ */

function inlineMarkdown(text: string, keyPrefix: string): ReactNode[] {
  const parts = text.split(/(\*\*[^*]+\*\*|_[^_]+_|`[^`]+`)/g).filter(Boolean);
  return parts.map((part, index) => {
    const key = `${keyPrefix}-${index}`;
    if (part.startsWith("**") && part.endsWith("**")) return <strong key={key} className="font-semibold text-ink">{part.slice(2, -2)}</strong>;
    if (part.startsWith("_") && part.endsWith("_")) return <em key={key} className="text-muted">{part.slice(1, -1)}</em>;
    if (part.startsWith("`") && part.endsWith("`")) return <code key={key} className="rounded bg-raised px-1 py-0.5 font-mono text-[0.85em] text-ink">{part.slice(1, -1)}</code>;
    return <span key={key}>{part}</span>;
  });
}

export function SimpleMarkdown({ content }: { content: string }) {
  const lines = content.replace(/\r\n/g, "\n").split("\n");
  const blocks: ReactNode[] = [];
  let list: string[] = [];
  const flushList = (key: string) => {
    if (list.length === 0) return;
    blocks.push(
      <ul key={key} className="my-2 space-y-1.5 pl-1">
        {list.map((item, i) => (
          <li key={i} className="flex gap-2.5">
            <span className="mt-[9px] h-1.5 w-1.5 shrink-0 rounded-full bg-accent" />
            <span>{inlineMarkdown(item, `${key}-${i}`)}</span>
          </li>
        ))}
      </ul>,
    );
    list = [];
  };

  lines.forEach((raw, index) => {
    const line = raw.trim();
    if (!line) {
      flushList(`list-${index}`);
      return;
    }
    const bullet = line.match(/^[-*]\s+(.*)$/);
    const numbered = line.match(/^\d+\.\s+(.*)$/);
    if (bullet) {
      list.push(bullet[1]);
      return;
    }
    flushList(`list-${index}`);
    if (numbered) {
      blocks.push(
        <p key={`num-${index}`} className="my-1.5 flex gap-2.5">
          <span className="grid h-5 w-5 shrink-0 place-items-center rounded-md bg-accent/12 text-[11px] font-semibold text-accent">{line.match(/^\d+/)?.[0]}</span>
          <span>{inlineMarkdown(numbered[1], `num-${index}`)}</span>
        </p>,
      );
      return;
    }
    const heading = line.match(/^#{1,4}\s+(.*)$/);
    if (heading) {
      blocks.push(
        <p key={`h-${index}`} className="mb-1 mt-2 font-semibold text-ink">
          {inlineMarkdown(heading[1], `h-${index}`)}
        </p>,
      );
      return;
    }
    blocks.push(
      <p key={`p-${index}`} className="my-1.5 leading-relaxed">
        {inlineMarkdown(line, `p-${index}`)}
      </p>,
    );
  });
  flushList("list-end");

  return <div className="text-sm leading-relaxed text-ink/90">{blocks}</div>;
}

/* ------------------------------------------------------------------ */
/* Toast icons                                                         */
/* ------------------------------------------------------------------ */

export function ToastIcon({ type }: { type: "success" | "error" | "info" }) {
  if (type === "success") return <CheckCircle2 size={17} className="text-good" />;
  if (type === "error") return <AlertCircle size={17} className="text-bad" />;
  return <Info size={17} className="text-sky" />;
}
