"use client";

/* Before / after slider drawn inside the stage: both images share one box, the "after" one is revealed to the right of the handle. */
import { useRef } from "react";
import { cn } from "@/lib/utils";

interface Props {
  beforeUrl: string;
  afterUrl: string;
  /** 0-100: where the handle sits. */
  position: number;
  onPosition: (pct: number) => void;
  /** Stage scale, so the handle keeps a constant on-screen size. */
  scale: number;
  beforeLabel: string;
  afterLabel: string;
  pixelated?: boolean;
}

/** Before and after slider for the image preview. */
export function ImageCompare({ beforeUrl, afterUrl, position, onPosition, scale, beforeLabel, afterLabel, pixelated }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const move = (clientX: number) => {
    const r = box.current?.getBoundingClientRect();
    if (!r || r.width === 0) return;
    onPosition(Math.max(0, Math.min(100, ((clientX - r.left) / r.width) * 100)));
  };
  const inv = 1 / Math.max(scale, 0.001);
  const img = cn("absolute inset-0 h-full w-full object-contain", pixelated && "[image-rendering:pixelated]");
  return (
    <div ref={box} className="absolute inset-0" data-testid="image-compare">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={beforeUrl} alt={beforeLabel} draggable={false} className={img} />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={afterUrl} alt={afterLabel} draggable={false} className={img} style={{ clipPath: `inset(0 0 0 ${position}%)` }} />
      <span
        style={{ transform: `scale(${inv})`, transformOrigin: "top left" }}
        className="pointer-events-none absolute left-2 top-2 rounded bg-black/65 px-1.5 py-0.5 text-[11px] font-medium text-white"
      >
        {beforeLabel}
      </span>
      <span
        style={{ transform: `scale(${inv})`, transformOrigin: "top right" }}
        className="pointer-events-none absolute right-2 top-2 rounded bg-primary/90 px-1.5 py-0.5 text-[11px] font-medium text-primary-foreground"
      >
        {afterLabel}
      </span>
      <div
        data-stage-nopan
        role="slider"
        tabIndex={0}
        aria-label={`${beforeLabel} / ${afterLabel}`}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(position)}
        data-testid="compare-handle"
        className="absolute top-0 h-full cursor-ew-resize touch-none outline-none"
        style={{ left: `${position}%`, width: 44 * inv, marginLeft: -22 * inv }}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          move(e.clientX);
        }}
        onPointerMove={(e) => {
          if (e.currentTarget.hasPointerCapture(e.pointerId)) move(e.clientX);
        }}
        onKeyDown={(e) => {
          if (e.key === "ArrowLeft") onPosition(Math.max(0, position - 2));
          else if (e.key === "ArrowRight") onPosition(Math.min(100, position + 2));
          else return;
          e.preventDefault();
        }}
      >
        <span
          className="absolute left-1/2 top-0 h-full -translate-x-1/2 bg-white shadow-[0_0_0_1px_rgba(0,0,0,0.45)]"
          style={{ width: Math.max(1, 2 * inv) }}
        />
        <span
          className="absolute left-1/2 top-1/2 flex items-center justify-center rounded-full border border-black/30 bg-white text-[10px] font-bold text-zinc-800 shadow-lg"
          style={{ width: 30, height: 30, transform: `translate(-50%, -50%) scale(${inv})` }}
          aria-hidden="true"
        >
          ◂▸
        </span>
      </div>
    </div>
  );
}
