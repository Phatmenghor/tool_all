"use client";

import { useEffect, useState } from "react";
import { useLatest } from "@/hooks/use-latest";

const keepWheel = (e: Event) => e.stopPropagation();

/* The scrolling list of a picker popover: `setList` goes on the scroll box, `setSentinel` on an element after the last row.
 * `onReachEnd` runs when the sentinel scrolls into view; `loaded` (the row count) re-arms it after each page. */
export function useOptionList(onReachEnd: () => void, loaded: number) {
  const [list, setList] = useState<HTMLDivElement | null>(null);
  const [sentinel, setSentinel] = useState<HTMLDivElement | null>(null);
  const reachRef = useLatest(onReachEnd);

  // The popover is portalled outside any open dialog, whose scroll lock cancels wheel and touch moves it hears on `document`.
  useEffect(() => {
    if (!list) return;
    list.addEventListener("wheel", keepWheel, { passive: true });
    list.addEventListener("touchmove", keepWheel, { passive: true });
    return () => {
      list.removeEventListener("wheel", keepWheel);
      list.removeEventListener("touchmove", keepWheel);
    };
  }, [list]);

  useEffect(() => {
    if (!sentinel || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver((entries) => entries.some((e) => e.isIntersecting) && reachRef.current(), { root: list });
    io.observe(sentinel);
    return () => io.disconnect();
  }, [sentinel, list, loaded, reachRef]);

  return { list, setList, setSentinel };
}
