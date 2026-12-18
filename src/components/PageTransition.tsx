import { useLayoutEffect, useRef, type ReactNode } from "react";
import gsap from "gsap";
import { useReducedMotion } from "../lib/motion";
import { supportsViewTransitions } from "../lib/viewTransition";

/**
 * Soft page change motion. Uses the CSS View Transitions animation when the
 * browser supports it, and GSAP otherwise. Runs in about 260 ms.
 */
export default function PageTransition({ pathname, children }: { pathname: string; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const reduced = useReducedMotion();

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || reduced || supportsViewTransitions()) return;
    const tween = gsap.fromTo(
      el,
      { opacity: 0, y: 10 },
      { opacity: 1, y: 0, duration: 0.26, ease: "power2.out", clearProps: "opacity,transform" },
    );
    return () => {
      tween.kill();
    };
  }, [pathname, reduced]);

  return <div ref={ref}>{children}</div>;
}
