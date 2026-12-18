import { flushSync } from "react-dom";

type ViewTransitionDocument = Document & {
  startViewTransition?: (callback: () => void | Promise<void>) => { finished: Promise<void> };
};

function prefersReducedMotion() {
  return typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export function supportsViewTransitions() {
  return typeof document !== "undefined" && typeof (document as ViewTransitionDocument).startViewTransition === "function";
}

/**
 * Wraps React Router history changes in the browser View Transitions API when
 * it is supported. Browsers without it use the GSAP page transition instead.
 */
export function installViewTransitions() {
  if (!supportsViewTransitions()) return;
  const doc = document as ViewTransitionDocument;
  const methods = ["pushState", "replaceState"] as const;

  for (const method of methods) {
    const original = window.history[method];
    window.history[method] = function (this: History, ...args: Parameters<History["pushState"]>) {
      if (prefersReducedMotion()) {
        original.apply(this, args);
        return;
      }
      doc.startViewTransition!(() => {
        flushSync(() => {
          original.apply(this, args);
        });
      });
    } as History["pushState"];
  }
}
