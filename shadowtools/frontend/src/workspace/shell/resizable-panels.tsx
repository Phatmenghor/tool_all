"use client";

/* Two panes with a draggable divider. Mouse, touch and keyboard (arrows, Home, End, Enter resets). Own build: no extra dependency. */
import { useCallback, useRef, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import { cn } from "@/lib/utils";
import { MAX_SPLIT, MIN_SPLIT } from "../state/workspace-slice";

interface Props {
  first: ReactNode;
  second: ReactNode;
  /** Percent of the container the first pane takes. */
  split: number;
  onSplit: (percent: number) => void;
  /** true = first above second. */
  stacked: boolean;
  label: string;
  className?: string;
}

const STEP = 2;
const BIG_STEP = 10;

/** Two panels split by a draggable divider. */
export function ResizablePanels({ first, second, split, onSplit, stacked, label, className }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const clamp = (n: number) => Math.min(MAX_SPLIT, Math.max(MIN_SPLIT, n));

  const move = useCallback(
    (clientX: number, clientY: number) => {
      const el = box.current;
      if (!el) return;
      const r = el.getBoundingClientRect();
      const pct = stacked ? ((clientY - r.top) / r.height) * 100 : ((clientX - r.left) / r.width) * 100;
      onSplit(clamp(pct));
    },
    [onSplit, stacked],
  );

  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    const target = e.currentTarget;
    target.setPointerCapture(e.pointerId);
    const onMove = (ev: globalThis.PointerEvent) => move(ev.clientX, ev.clientY);
    const stop = () => {
      target.removeEventListener("pointermove", onMove);
      target.removeEventListener("pointerup", stop);
      target.removeEventListener("pointercancel", stop);
      document.body.style.userSelect = "";
    };
    document.body.style.userSelect = "none";
    target.addEventListener("pointermove", onMove);
    target.addEventListener("pointerup", stop);
    target.addEventListener("pointercancel", stop);
  };

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const dec = stacked ? "ArrowUp" : "ArrowLeft";
    const inc = stacked ? "ArrowDown" : "ArrowRight";
    const step = e.shiftKey ? BIG_STEP : STEP;
    if (e.key === dec) onSplit(clamp(split - step));
    else if (e.key === inc) onSplit(clamp(split + step));
    else if (e.key === "Home") onSplit(MIN_SPLIT);
    else if (e.key === "End") onSplit(MAX_SPLIT);
    else if (e.key === "Enter") onSplit(50);
    else return;
    e.preventDefault();
  };

  return (
    <div
      ref={box}
      className={cn("flex min-h-0 min-w-0 flex-1", stacked ? "flex-col" : "flex-row", className)}
      data-testid="resizable-panels"
    >
      <div className="relative min-h-0 min-w-0 overflow-hidden" style={{ flexBasis: `${split}%`, flexGrow: 0, flexShrink: 0 }}>
        {first}
      </div>
      <div
        role="separator"
        tabIndex={0}
        aria-label={label}
        aria-orientation={stacked ? "horizontal" : "vertical"}
        aria-valuemin={MIN_SPLIT}
        aria-valuemax={MAX_SPLIT}
        aria-valuenow={Math.round(split)}
        onPointerDown={onPointerDown}
        onDoubleClick={() => onSplit(50)}
        onKeyDown={onKeyDown}
        data-testid="panel-divider"
        className={cn(
          "group relative z-[2] shrink-0 touch-none bg-border/70 outline-none transition-colors hover:bg-primary/50 focus-visible:bg-primary motion-reduce:transition-none",
          stacked ? "h-1.5 cursor-row-resize" : "w-1.5 cursor-col-resize",
        )}
      >
        <span
          aria-hidden="true"
          className={cn(
            "absolute rounded-full bg-muted-foreground/40 group-hover:bg-primary-foreground/70",
            stacked
              ? "left-1/2 top-1/2 h-0.5 w-8 -translate-x-1/2 -translate-y-1/2"
              : "left-1/2 top-1/2 h-8 w-0.5 -translate-x-1/2 -translate-y-1/2",
          )}
        />
      </div>
      <div className="relative min-h-0 min-w-0 flex-1 overflow-hidden">{second}</div>
    </div>
  );
}
