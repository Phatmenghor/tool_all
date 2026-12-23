/* Tracks which page section (by element id) is currently in view, for the sticky group index. */
"use client";

import { useEffect, useState } from "react";

/** Returns the id of the first visible section; `ids` must be stable per render of the same list. */
export function useActiveSection(ids: readonly string[]): string {
  const [active, setActive] = useState("");
  const key = ids.join("|");
  useEffect(() => {
    if (typeof IntersectionObserver === "undefined" || ids.length === 0) return;
    const visible = new Set<string>();
    const observer = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (e.isIntersecting) visible.add(e.target.id);
          else visible.delete(e.target.id);
        }
        setActive(ids.find((id) => visible.has(id)) ?? "");
      },
      { rootMargin: "-120px 0px -55% 0px" },
    );
    for (const id of ids) {
      const el = document.getElementById(id);
      if (el) observer.observe(el);
    }
    return () => observer.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `key` is the stable identity of `ids`
  }, [key]);
  return active;
}
