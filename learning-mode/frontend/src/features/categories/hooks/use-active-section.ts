/* Tracks which page section (by element id) is currently in view, for the sticky group index. */
"use client";

import { useEffect, useState } from "react";

/** Returns the id of the first visible section; `ids` must be stable per render of the same list. */
export function useActiveSection(ids: readonly string[]): string {
  const [active, setActive] = useState("");
  const key = ids.join("|");
  useEffect(() => {
    const list = key ? key.split("|") : [];
    if (typeof IntersectionObserver === "undefined" || list.length === 0) return;
    const visible = new Set<string>();
    const observer = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (e.isIntersecting) visible.add(e.target.id);
          else visible.delete(e.target.id);
        }
        setActive(list.find((id) => visible.has(id)) ?? "");
      },
      { rootMargin: "-120px 0px -55% 0px" },
    );
    for (const id of list) {
      const el = document.getElementById(id);
      if (el) observer.observe(el);
    }
    return () => observer.disconnect();
  }, [key]);
  return active;
}
