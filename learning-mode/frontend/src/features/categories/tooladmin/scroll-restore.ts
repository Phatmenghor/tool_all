import { useEffect } from "react";

const SCROLL_KEY = "admin.tools.scroll";

export function rememberScroll() {
  window.sessionStorage.setItem(SCROLL_KEY, String(window.scrollY));
}

/** Back from a tool page: return to where the list was. */
export function useRestoreScroll(loading: boolean, rows: number) {
  useEffect(() => {
    const saved = window.sessionStorage.getItem(SCROLL_KEY);
    if (saved === null || loading || !rows) return;
    window.sessionStorage.removeItem(SCROLL_KEY);
    window.requestAnimationFrame(() => window.scrollTo({ top: Number(saved) }));
  }, [loading, rows]);
}
