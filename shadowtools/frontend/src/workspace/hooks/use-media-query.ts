"use client";

/* Hook that tracks a CSS media query. */
import { useEffect, useState } from "react";

/** Live match of a CSS media query. False on the server and before the first paint, so the desktop layout never flashes on a phone for long. */
export function useMediaQuery(query: string): boolean {
  const [matches, setMatches] = useState(false);
  useEffect(() => {
    if (typeof window.matchMedia !== "function") return;
    const mq = window.matchMedia(query);
    const update = () => setMatches(mq.matches);
    update();
    mq.addEventListener?.("change", update);
    return () => mq.removeEventListener?.("change", update);
  }, [query]);
  return matches;
}

/** Width below which panes become tabs (Tailwind `md`). */
export const MOBILE_QUERY = "(max-width: 767px)";
export const REDUCED_MOTION_QUERY = "(prefers-reduced-motion: reduce)";
