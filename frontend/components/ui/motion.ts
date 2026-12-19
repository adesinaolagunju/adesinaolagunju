"use client";

import { useEffect, useRef, useSyncExternalStore } from "react";

const QUERY = "(prefers-reduced-motion: reduce)";

function subscribe(callback: () => void) {
  if (typeof window === "undefined" || !window.matchMedia) return () => {};
  const media = window.matchMedia(QUERY);
  media.addEventListener("change", callback);
  return () => media.removeEventListener("change", callback);
}
const getSnapshot = () => typeof window !== "undefined" && !!window.matchMedia && window.matchMedia(QUERY).matches;

/**
 * True when the visitor asked their system for reduced motion. Server render and first paint assume "reduced" is
 * false only for decisions that do not change markup (scroll behaviour, animation choice), so there is no mismatch.
 */
export function useReducedMotion(): boolean {
  return useSyncExternalStore(subscribe, getSnapshot, () => false);
}

/** "smooth" normally, "auto" (instant) for reduced motion: pass to scrollTo / scrollIntoView. */
export function scrollBehaviour(): ScrollBehavior {
  return getSnapshot() ? "auto" : "smooth";
}

/**
 * Fades an element in the first time it scrolls into view. Content is visible without JavaScript and for reduced
 * motion (nothing is hidden then); the hidden state is applied only after hydration, and only below the fold.
 * Use with the `ui-reveal` class: `const ref = useReveal<HTMLDivElement>(); <div ref={ref} className="ui-reveal">`.
 */
export function useReveal<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  useEffect(() => {
    const element = ref.current;
    if (!element || getSnapshot() || typeof IntersectionObserver === "undefined") return;
    // Already on screen: leave it alone (hiding it now would flash).
    if (element.getBoundingClientRect().top < window.innerHeight) return;
    element.dataset.reveal = "pending";
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) {
        element.dataset.reveal = "shown";
        observer.disconnect();
      }
    }, { rootMargin: "0px 0px -10% 0px" });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  return ref;
}
