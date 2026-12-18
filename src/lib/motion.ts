import { useEffect, useLayoutEffect, useRef, useState } from "react";
import gsap from "gsap";

const useIsoLayoutEffect = typeof window !== "undefined" ? useLayoutEffect : useEffect;

/**
 * Motion helpers built from the gsap-motion skill's choreography rules:
 * one timeline, absolute beat positions, power3.out entrances, transform-origin
 * left on progress bars, and a full stop when reduced motion is requested.
 */
export function useReducedMotion() {
  const [reduced, setReduced] = useState(() => {
    if (typeof window === "undefined") return false;
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  });

  useEffect(() => {
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    const onChange = () => setReduced(query.matches);
    query.addEventListener("change", onChange);
    return () => query.removeEventListener("change", onChange);
  }, []);

  return reduced;
}

/**
 * Plays a short entrance timeline for page headers, cards and charts.
 * Only elements marked with data-motion are touched, so controls never move
 * while the user is interacting with them.
 */
export function usePageMotion<T extends HTMLElement = HTMLDivElement>() {
  const scope = useRef<T>(null);
  const reduced = useReducedMotion();

  useIsoLayoutEffect(() => {
    const root = scope.current;
    if (!root || reduced) return;

    const ctx = gsap.context(() => {
      const header = root.querySelectorAll<HTMLElement>("[data-motion='header']");
      const items = root.querySelectorAll<HTMLElement>("[data-motion='item']");
      const chart = root.querySelectorAll<HTMLElement>("[data-motion='chart']");
      const tl = gsap.timeline({ defaults: { ease: "power3.out" } });

      if (header.length) {
        tl.fromTo(header, { y: 12, opacity: 0 }, { y: 0, opacity: 1, duration: 0.42, stagger: 0.06, clearProps: "transform,opacity" }, 0);
      }
      if (items.length) {
        tl.fromTo(items, { y: 16, opacity: 0 }, { y: 0, opacity: 1, duration: 0.48, stagger: 0.05, clearProps: "transform,opacity" }, 0.08);
      }
      if (chart.length) {
        tl.fromTo(
          chart,
          { opacity: 0, scale: 0.985 },
          { opacity: 1, scale: 1, duration: 0.55, transformOrigin: "50% 100%", clearProps: "transform,opacity" },
          0.16,
        );
      }
    }, root);

    return () => ctx.revert();
  }, [reduced]);

  return scope;
}

/** Animated stat counter for dashboard and goal cards. */
export function useCountUp(target: number, options: { decimals?: number; prefix?: string; suffix?: string; duration?: number } = {}) {
  const { decimals = 0, prefix = "", suffix = "", duration = 0.9 } = options;
  const ref = useRef<HTMLSpanElement>(null);
  const reduced = useReducedMotion();

  useIsoLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const format = (value: number) =>
      `${prefix}${value.toLocaleString(undefined, { minimumFractionDigits: decimals, maximumFractionDigits: decimals })}${suffix}`;
    if (reduced) {
      el.textContent = format(target);
      return;
    }
    const state = { value: 0 };
    const tween = gsap.to(state, {
      value: target,
      duration,
      ease: "power2.out",
      onUpdate: () => {
        el.textContent = format(state.value);
      },
      onComplete: () => {
        el.textContent = format(target);
      },
    });
    return () => {
      tween.kill();
    };
  }, [target, decimals, prefix, suffix, duration, reduced]);

  return ref;
}

/** Removes all active GSAP tweens for an element. Used when a modal closes. */
export function killTweens(target: gsap.TweenTarget) {
  gsap.killTweensOf(target);
}
