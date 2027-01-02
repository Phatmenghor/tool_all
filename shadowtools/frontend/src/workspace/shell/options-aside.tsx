"use client";

/* The options column beside the panes: its own scroll, and a left edge that drags (or takes the arrow keys) to change its width. */
import { useRef, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";

const MIN = 240;
const MAX = 520;
export const OPTIONS_WIDTH = 288;
const STEP = 16;

interface Props {
  label: string;
  resizeLabel: string;
  /** Undefined until dragged. */
  width?: number;
  onWidth: (width: number | undefined) => void;
  children: ReactNode;
}

export function OptionsAside({ label, resizeLabel, width = OPTIONS_WIDTH, onWidth, children }: Props) {
  const aside = useRef<HTMLElement>(null);
  // input and result always keep at least half of the frame
  const resize = (next: number) => {
    const frame = aside.current?.parentElement?.clientWidth;
    const max = Math.max(MIN, Math.min(MAX, frame ? frame / 2 : MAX));
    onWidth(Math.round(Math.min(max, Math.max(MIN, next))));
  };
  const onKeyDown = (e: KeyboardEvent) => {
    // the edge is on the left, so moving it left makes the column wider
    const next = { ArrowLeft: width + STEP, ArrowRight: width - STEP, Home: MIN, End: MAX }[e.key];
    if (next === undefined) return;
    e.preventDefault();
    resize(next);
  };
  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (!e.currentTarget.hasPointerCapture?.(e.pointerId) || !aside.current) return;
    resize(aside.current.getBoundingClientRect().right - e.clientX);
  };

  return (
    <aside ref={aside} aria-label={label} className="flex min-h-0 max-w-[50%] shrink-0" style={{ width }}>
      <div
        role="separator"
        tabIndex={0}
        aria-orientation="vertical"
        aria-label={resizeLabel}
        aria-valuemin={MIN}
        aria-valuemax={MAX}
        aria-valuenow={width}
        title={resizeLabel}
        className="group/edge flex w-2 shrink-0 cursor-col-resize touch-none select-none justify-center border-l border-border/60 outline-none"
        onKeyDown={onKeyDown}
        onPointerDown={(e) => {
          if (e.button) return;
          e.preventDefault();
          e.currentTarget.focus();
          e.currentTarget.setPointerCapture?.(e.pointerId);
        }}
        onPointerMove={onPointerMove}
        onDoubleClick={() => onWidth(undefined)}
      >
        <span
          aria-hidden="true"
          className="h-full w-0.5 transition-colors group-hover/edge:bg-primary group-focus-visible/edge:bg-primary group-active/edge:bg-primary"
        />
      </div>
      <div className="min-w-0 flex-1 overflow-y-auto overscroll-contain">{children}</div>
    </aside>
  );
}
