"use client";

import { useEffect, useLayoutEffect } from "react";

const useIsoLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;

/** Set by browser Back/Forward so the browser's own scroll restoration is left alone. */
let lastPopState = 0;
if (typeof window !== "undefined") {
  window.addEventListener("popstate", () => {
    lastPopState = Date.now();
  });
}

/** After mount, keep re-asserting the top of the page for this long unless the user starts interacting. */
const GUARD_MS = 600;
const RECHECK_AT = [50, 150, 300, GUARD_MS];

/**
 * Makes a freshly opened tool page start at the very top (y = 0).
 *
 * Next.js already scrolls to the top on a Link navigation, but it skips that when the new page's first element is
 * "in view", and it cannot stop trackpad momentum scrolling or late layout changes from moving the page a moment later.
 * This component (mounted on the tool page and on its loading skeletons) resets the scroll on mount and re-checks a few
 * times during the first 600 ms. It stops as soon as the user presses, touches or types, never runs for a #hash link,
 * and never runs for Back/Forward (the browser restores the previous position there).
 */
export function ScrollToTop() {
  useIsoLayoutEffect(() => {
    // a link to a section of the page (#errors, ?tab=docs) scrolls there instead
    if (window.location.hash || new URLSearchParams(window.location.search).has("tab")) return;
    if (Date.now() - lastPopState < 1500) return;

    const toTop = () => window.scrollTo({ top: 0, left: 0, behavior: "instant" });
    toTop();

    let cancelled = false;
    const cancel = () => {
      cancelled = true;
    };
    const events = ["pointerdown", "touchstart", "keydown"] as const;
    events.forEach((e) => window.addEventListener(e, cancel, { passive: true, once: true }));

    const timers = RECHECK_AT.map((ms) =>
      window.setTimeout(() => {
        if (!cancelled && window.scrollY > 0) toTop();
      }, ms),
    );
    return () => {
      timers.forEach(window.clearTimeout);
      events.forEach((e) => window.removeEventListener(e, cancel));
    };
  }, []);

  return null;
}
