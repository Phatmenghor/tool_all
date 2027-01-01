"use client";

/* The draggable divider between the endpoint list and the preview (wide screens only). */
import { useSyncExternalStore, type KeyboardEvent, type PointerEvent, type RefObject } from "react";

const KEY = "free-api-list-width";
const DEFAULT = 24;
const MIN = 16;
const MAX = 36;
/** What the preview keeps, plus the divider itself. */
const REST = 24.75;
const STEP = 16;

// undefined until the user resizes: then it wins, so resizing still works when storage is blocked
let chosen: number | null | undefined;
const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

function read(): number | null {
  if (chosen !== undefined) return chosen;
  try {
    return Number(window.localStorage.getItem(KEY)) || null;
  } catch {
    return null;
  }
}

function save(width: number | null) {
  chosen = width;
  try {
    if (width === null) window.localStorage.removeItem(KEY);
    else window.localStorage.setItem(KEY, String(width));
  } catch {
    // the width then lasts until the page is reloaded
  }
  listeners.forEach((listener) => listener());
}

/** The saved width in px (null: the default) and the grid track that keeps it within bounds. */
export function useListWidth() {
  // the server renders the default, so hydration always matches
  const width = useSyncExternalStore(subscribe, read, () => null);
  const track = `clamp(${MIN}rem, ${width === null ? `${DEFAULT}rem` : `${width}px`}, min(${MAX}rem, 100% - ${REST}rem))`;
  return { width, track };
}

interface Props {
  width: number | null;
  /** The list being resized. */
  list: RefObject<HTMLDivElement | null>;
  label: string;
}

export default function ListResizer({ width, list, label }: Props) {
  const rem = () => parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;

  function resize(next: number) {
    const unit = rem();
    const container = list.current?.parentElement?.clientWidth;
    const max = Math.max(MIN * unit, Math.min(MAX * unit, container ? container - REST * unit : Infinity));
    save(Math.round(Math.min(max, Math.max(MIN * unit, next))));
  }

  function onKeyDown(e: KeyboardEvent) {
    const current = list.current?.offsetWidth || width || DEFAULT * rem();
    const next = { ArrowLeft: current - STEP, ArrowRight: current + STEP, Home: MIN * rem(), End: MAX * rem() }[e.key];
    if (next === undefined) return;
    e.preventDefault();
    resize(next);
  }

  function onPointerMove(e: PointerEvent<HTMLDivElement>) {
    if (!e.currentTarget.hasPointerCapture?.(e.pointerId) || !list.current) return;
    resize(e.clientX - list.current.getBoundingClientRect().left);
  }

  return (
    <div
      role="separator"
      tabIndex={0}
      aria-orientation="vertical"
      aria-label={label}
      aria-valuemin={MIN * 16}
      aria-valuemax={MAX * 16}
      aria-valuenow={Math.min(MAX * 16, Math.max(MIN * 16, width ?? DEFAULT * 16))}
      title={label}
      className="group/resize sticky top-[calc(var(--header-height)+0.75rem)] hidden h-[calc(100dvh-var(--header-height)-1.5rem)] cursor-col-resize touch-none select-none justify-center self-start outline-none lg:flex"
      onKeyDown={onKeyDown}
      onPointerDown={(e) => {
        if (e.button) return;
        e.preventDefault();
        e.currentTarget.focus();
        e.currentTarget.setPointerCapture?.(e.pointerId);
      }}
      onPointerMove={onPointerMove}
      onDoubleClick={() => save(null)}
    >
      <span
        className="h-full w-0.5 rounded-full bg-border transition-colors group-hover/resize:bg-primary group-focus-visible/resize:bg-primary group-active/resize:bg-primary"
        aria-hidden="true"
      />
    </div>
  );
}
