/* ChipScroller: one horizontal row of chips (give each chip the `ui-chip` class) with previous/next buttons.
 * Scrolling stays native (touch, trackpad, keyboard); the selected chip is only brought into view, never selected. */
"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useOptionalI18n } from "@/context/i18n-provider";
import { cn } from "@/lib/utils";

const FADE = 28;
const SLOT = "size-10 shrink-0 coarse:size-11";
const ARROW =
  "grid place-items-center rounded-full border border-border bg-card text-secondary-foreground transition-colors hover:border-border-hover hover:text-title";

const motion = (): ScrollBehavior => (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth");

export function ChipScroller({
  children,
  selectedKey,
  label,
  className,
}: {
  children: React.ReactNode;
  /** Value of the `data-chip-key` of the selected chip; without it, the aria-current / aria-pressed chip is used. */
  selectedKey?: string;
  /** Accessible name of the row. */
  label: string;
  className?: string;
}) {
  const { t } = useOptionalI18n();
  const scroller = useRef<HTMLDivElement>(null);
  const track = useRef<HTMLDivElement>(null);
  const previous = useRef<HTMLButtonElement>(null);
  const next = useRef<HTMLButtonElement>(null);
  const shown = useRef<HTMLElement | null>(null);
  const [more, setMore] = useState({ before: false, after: false });

  const measure = useCallback(() => {
    const el = scroller.current;
    if (!el) return;
    const before = el.scrollLeft > 1;
    const after = el.scrollWidth - el.clientWidth - el.scrollLeft > 1;
    setMore((m) => (m.before === before && m.after === after ? m : { before, after }));
  }, []);

  useEffect(() => {
    const frame = requestAnimationFrame(measure);
    if (typeof ResizeObserver === "undefined") return () => cancelAnimationFrame(frame);
    const observer = new ResizeObserver(measure);
    if (scroller.current) observer.observe(scroller.current);
    if (track.current) observer.observe(track.current);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
    };
  }, [measure]);

  // runs after every render, but only moves when another chip became the selected one, so manual scrolling is kept
  useEffect(() => {
    const el = scroller.current;
    if (!el || !el.clientWidth) return;
    const chip =
      (selectedKey !== undefined
        ? Array.from(el.querySelectorAll<HTMLElement>("[data-chip-key]")).find((c) => c.dataset.chipKey === selectedKey)
        : undefined) ?? el.querySelector<HTMLElement>('[aria-current]:not([aria-current="false"]), [aria-pressed="true"]');
    if (!chip || chip === shown.current) return;
    const behavior: ScrollBehavior = shown.current ? motion() : "auto";
    shown.current = chip;
    const box = el.getBoundingClientRect();
    const rect = chip.getBoundingClientRect();
    const start = rect.left - box.left - FADE;
    const end = rect.right - box.right + FADE;
    const left = start < 0 ? start : end > 0 ? Math.min(end, start) : 0;
    if (left) el.scrollBy?.({ left, behavior });
  });

  // a button that hides at the end must not drop keyboard focus
  useEffect(() => {
    const active = document.activeElement;
    if (!more.before && active === previous.current) (more.after ? next.current : scroller.current)?.focus();
    if (!more.after && active === next.current) (more.before ? previous.current : scroller.current)?.focus();
  }, [more]);

  const step = (direction: 1 | -1) => {
    const el = scroller.current;
    el?.scrollBy?.({ left: direction * Math.max(el.clientWidth * 0.8, 120), behavior: motion() });
  };

  const mask =
    more.before || more.after
      ? `linear-gradient(to right, ${more.before ? "transparent" : "#000"}, #000 ${FADE}px, #000 calc(100% - ${FADE}px), ${more.after ? "transparent" : "#000"})`
      : undefined;

  return (
    <div className={cn("flex w-full min-w-0 items-center gap-1", className)}>
      <button
        ref={previous}
        type="button"
        onClick={() => step(-1)}
        aria-label={t("sharedUi.scrollPrevious")}
        className={cn(SLOT, ARROW, !more.before && "invisible")}
      >
        <ChevronLeft className="size-4" aria-hidden="true" />
      </button>
      <div
        ref={scroller}
        role="group"
        aria-label={label}
        tabIndex={more.before || more.after ? 0 : -1}
        onScroll={measure}
        style={{ maskImage: mask, WebkitMaskImage: mask }}
        className="scrollbar-hide min-w-0 flex-1 overflow-x-auto overscroll-x-contain p-1"
      >
        <div ref={track} className="flex w-max items-center gap-2">
          {children}
        </div>
      </div>
      <button
        ref={next}
        type="button"
        onClick={() => step(1)}
        aria-label={t("sharedUi.scrollNext")}
        className={cn(SLOT, ARROW, !more.after && "invisible")}
      >
        <ChevronRight className="size-4" aria-hidden="true" />
      </button>
    </div>
  );
}
