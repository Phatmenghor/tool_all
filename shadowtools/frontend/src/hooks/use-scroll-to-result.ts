"use client";

import { useEffect, useRef } from "react";

/**
 * Smoothly scrolls the referenced element into view when `active` turns true (a tool finished and its
 * result is on screen). Honours prefers-reduced-motion; safe where scrollIntoView is missing (jsdom).
 */
export function useScrollToResult<T extends HTMLElement = HTMLDivElement>(active: boolean) {
  const ref = useRef<T | null>(null);
  useEffect(() => {
    if (!active) return;
    const el = ref.current;
    if (!el || typeof el.scrollIntoView !== "function") return;
    const reduce = typeof window !== "undefined" && typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    // wait a frame so the result has been laid out before measuring
    const id = window.requestAnimationFrame(() => el.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" }));
    return () => window.cancelAnimationFrame(id);
  }, [active]);
  return ref;
}
