"use client";

import { useEffect } from "react";

/** Locks html/body scrolling and listens for Escape while a fullscreen overlay is open. */
export function useFullscreenOverlay(active: boolean, onExit: () => void) {
  useEffect(() => {
    if (!active) return;
    const prevHtmlOverflow = document.documentElement.style.overflow;
    const prevBodyOverflow = document.body.style.overflow;
    document.documentElement.style.overflow = "hidden";
    document.body.style.overflow = "hidden";

    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onExit();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.documentElement.style.overflow = prevHtmlOverflow;
      document.body.style.overflow = prevBodyOverflow;
      window.removeEventListener("keydown", onKey);
    };
  }, [active, onExit]);
}
