"use client";

/* Counts one open of a tool, once, without ever slowing the page down. */
import { useEffect } from "react";
import { trackToolOpen } from "./track-open";

/**
 * Call once per tool page. The request goes out after the page is visible and idle, so a prefetched or background tab never counts
 * and the tool never waits for it. Pass `enabled: false` for admin previews.
 */
export function useToolOpenTracking(slug: string, enabled = true): void {
  useEffect(() => {
    if (!enabled || !slug) return;
    let cancelled = false;
    let idle: number | undefined;
    let timer: ReturnType<typeof setTimeout> | undefined;

    const send = () => {
      if (cancelled) return;
      const ric = (window as unknown as { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number }).requestIdleCallback;
      if (ric) idle = ric(() => !cancelled && trackToolOpen(slug), { timeout: 2000 });
      else timer = setTimeout(() => !cancelled && trackToolOpen(slug), 300);
    };
    const onVisible = () => {
      if (document.visibilityState === "visible") {
        document.removeEventListener("visibilitychange", onVisible);
        send();
      }
    };

    if (document.visibilityState === "visible") send();
    else document.addEventListener("visibilitychange", onVisible);

    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", onVisible);
      if (timer) clearTimeout(timer);
      const cic = (window as unknown as { cancelIdleCallback?: (n: number) => void }).cancelIdleCallback;
      if (idle !== undefined && cic) cic(idle);
    };
  }, [slug, enabled]);
}
