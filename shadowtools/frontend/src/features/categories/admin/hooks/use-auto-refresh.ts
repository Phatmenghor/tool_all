/* Runs a load on mount, whenever it changes, every `intervalMs` while the tab is visible, and on demand. */
"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/** `load` resolves to false when nothing could be read, so "updated" is not moved forward. */
export function useAutoRefresh(load: () => Promise<boolean>, intervalMs: number) {
  const [paused, setPaused] = useState(false);
  const [busy, setBusy] = useState(false);
  const [updatedAt, setUpdatedAt] = useState<number | null>(null);
  const latest = useRef(0);
  const inFlight = useRef(false);
  const startedAt = useRef(0);

  const refresh = useCallback(async () => {
    const run = ++latest.current;
    inFlight.current = true;
    startedAt.current = Date.now();
    setBusy(true);
    const ok = await load();
    if (run !== latest.current) return;
    inFlight.current = false;
    setBusy(false);
    if (ok) setUpdatedAt(Date.now());
  }, [load]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  useEffect(() => {
    if (paused) return;
    const tick = () => {
      if (document.visibilityState === "visible" && !inFlight.current) void refresh();
    };
    // coming back to the tab reads at once, unless the figures are still recent
    const onVisible = () => {
      if (Date.now() - startedAt.current >= intervalMs) tick();
    };
    const timer = window.setInterval(tick, intervalMs);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [paused, refresh, intervalMs]);

  return { refresh, busy, updatedAt, paused, setPaused };
}
