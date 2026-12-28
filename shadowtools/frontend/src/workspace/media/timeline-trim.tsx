"use client";

/* The studio timeline: a ruler, a strip of video pictures and/or the sound wave, a playhead you can drag, and (for trim tools)
 * a part to keep with draggable in / out handles, a bar to slide the whole part, and optional fade handles. */
import { Loader2 } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { barsOf, dragEnd, dragMove, dragStart, type WaveRange } from "@/lib/audio-wave";
import { cn } from "@/lib/utils";
import type { MediaT } from "./media-i18n";
import { clamp, clockLabel, roundTenth, tickStep } from "./media-utils";
import type { WaveData } from "./waveform-data";
import { useLatest } from "@/hooks/use-latest";

interface TimelineRange extends WaveRange {
  start: number;
  end: number;
}

export interface TimelineFade {
  inSec: number;
  outSec: number;
  onChange: (inSec: number, outSec: number) => void;
}

interface Props {
  t: MediaT;
  duration: number;
  now: number;
  onSeek: (t: number) => void;
  range?: TimelineRange | null;
  onRange?: (start: number, end: number) => void;
  wave: WaveData;
  thumbs?: string[];
  /** Linear gain applied to the drawn wave, so a volume change can be seen. */
  gain?: number;
  fade?: TimelineFade | null;
  disabled?: boolean;
  /** Video: pictures on top, a thin wave under them. Audio: one tall wave. */
  video?: boolean;
  className?: string;
}

function Bars({ peaks, width, gain = 1, className }: { peaks: Float32Array; width: number; gain?: number; className?: string }) {
  const count = Math.max(40, Math.floor(width / 4));
  const d = useMemo(
    () =>
      barsOf(peaks, count)
        .map((h, i) => {
          const half = Math.max(1.5, Math.min(1, h * gain) * 46);
          return `M${i + 0.5} ${50 - half}V${50 + half}`;
        })
        .join(""),
    [peaks, count, gain],
  );
  return (
    <svg viewBox={`0 0 ${count} 100`} preserveAspectRatio="none" className={cn("absolute inset-0 h-full w-full", className)} aria-hidden>
      <path d={d} fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

function useWidth(ref: React.RefObject<HTMLElement | null>) {
  const [w, setW] = useState(600);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const read = () => setW(Math.max(120, Math.round(el.getBoundingClientRect().width)));
    read();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(read);
    ro.observe(el);
    return () => ro.disconnect();
  }, [ref]);
  return w;
}

/** Timeline with draggable trim handles. */
export function TimelineTrim({
  t,
  duration,
  now,
  onSeek,
  range,
  onRange,
  wave,
  thumbs = [],
  gain = 1,
  fade,
  disabled,
  video,
  className,
}: Props) {
  const track = useRef<HTMLDivElement>(null);
  const width = useWidth(track);
  const dur = duration > 0 ? duration : 0;
  const pct = (x: number) => (dur ? clamp((x / dur) * 100, 0, 100) : 0);
  const latest = useLatest({ range, dur, fade, onRange, onSeek });

  const timeAt = useCallback(
    (clientX: number) => {
      const r = track.current?.getBoundingClientRect();
      return r && r.width ? clamp((clientX - r.left) / r.width, 0, 1) * latest.current.dur : 0;
    },
    [latest],
  );

  type Drag = { mode: "start" | "end" | "move" | "fin" | "fout" | "scrub"; grab: number };
  const drag = useRef<Drag | null>(null);
  const [active, setActive] = useState<Drag["mode"] | null>(null);

  const begin = (mode: Drag["mode"]) => (e: React.PointerEvent) => {
    if (disabled || !dur) return;
    if (mode !== "scrub") e.stopPropagation();
    e.currentTarget.setPointerCapture?.(e.pointerId);
    const r = latest.current.range;
    // eslint-disable-next-line react-hooks/refs -- ref is read in an event/async handler, never to render
    drag.current = { mode, grab: mode === "move" && r ? timeAt(e.clientX) - r.start : 0 };
    setActive(mode);
    if (mode === "scrub") latest.current.onSeek(timeAt(e.clientX));
  };

  const move = useCallback(
    (e: React.PointerEvent) => {
      const d = drag.current;
      if (!d) return;
      const { range: r, dur: total, fade: f, onRange: set, onSeek: seek } = latest.current;
      const tm = timeAt(e.clientX);
      if (d.mode === "scrub") return seek(tm);
      if (!r || !set) return;
      if (d.mode === "start") return set(...dragStart(tm, r.end, r));
      if (d.mode === "end") return set(...dragEnd(tm, r.start, total, r));
      if (d.mode === "move") return set(...dragMove(tm - d.grab, r.start, r.end, total));
      if (f) {
        const len = r.end - r.start;
        if (d.mode === "fin") f.onChange(clamp(roundTenth(tm - r.start), 0, Math.max(0, len - f.outSec)), f.outSec);
        else f.onChange(f.inSec, clamp(roundTenth(r.end - tm), 0, Math.max(0, len - f.inSec)));
      }
    },
    [latest, timeAt],
  );
  const finish = () => {
    drag.current = null;
    setActive(null);
  };

  const key = (mode: "start" | "end") => (e: React.KeyboardEvent) => {
    const r = latest.current.range;
    if (disabled || !r || !latest.current.onRange || (e.key !== "ArrowLeft" && e.key !== "ArrowRight")) return;
    e.preventDefault();
    const step = (e.shiftKey ? 1 : 0.1) * (e.key === "ArrowLeft" ? -1 : 1);
    latest.current.onRange(
      ...(mode === "start" ? dragStart(r.start + step, r.end, r) : dragEnd(r.end + step, r.start, latest.current.dur, r)),
    );
  };

  const ticks = useMemo(() => {
    if (!dur) return [] as number[];
    const step = tickStep(dur, Math.max(3, Math.floor(width / 70)));
    const out: number[] = [];
    for (let x = 0; x <= dur + 1e-6; x += step) out.push(x);
    return out;
  }, [dur, width]);

  const from = range ? range.start : 0;
  const to = range ? range.end : dur;
  const ready = wave.status === "ready";
  const showThumbs = thumbs.length > 0;
  const laneH = video ? "h-24 sm:h-28" : "h-32 sm:h-40";

  return (
    <div className={cn("select-none", className)} data-testid="timeline">
      <div className="relative h-5 overflow-hidden text-[10px] tabular-nums text-muted-foreground" aria-hidden>
        {ticks.map((x) => (
          <span key={x} className="absolute top-0 h-full border-l border-border pl-1 leading-5" style={{ left: `${pct(x)}%` }}>
            {clockLabel(x)}
          </span>
        ))}
      </div>
      <div
        ref={track}
        role="presentation"
        onPointerDown={begin("scrub")}
        onPointerMove={move}
        onPointerUp={finish}
        onPointerCancel={finish}
        className={cn(
          "relative w-full touch-none overflow-hidden rounded-lg bg-card ring-1 ring-border",
          laneH,
          !disabled && "cursor-pointer",
        )}
        data-testid="timeline-track"
      >
        {showThumbs && (
          <div className="pointer-events-none absolute inset-x-0 top-0 flex h-[58%]" aria-hidden>
            {thumbs.map((src, i) => (
              <div key={i} className="h-full flex-1 bg-cover bg-center opacity-80" style={{ backgroundImage: `url(${src})` }} />
            ))}
          </div>
        )}
        {wave.status === "loading" && (
          <div className="pointer-events-none absolute inset-0 grid place-items-center text-xs text-muted-foreground">
            <span className="inline-flex items-center gap-1.5">
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />
              {t("readingSound")}
            </span>
          </div>
        )}
        {ready && (
          <div className={cn("pointer-events-none absolute inset-x-0 bottom-0", showThumbs ? "h-[42%]" : "h-full")}>
            <Bars peaks={wave.peaks} width={width} gain={gain} className="text-muted-foreground" />
            <div className="absolute inset-0" style={{ clipPath: `inset(0 ${100 - pct(range ? to : now)}% 0 ${pct(range ? from : 0)}%)` }}>
              <Bars peaks={wave.peaks} width={width} gain={gain} className="text-primary" />
            </div>
          </div>
        )}
        {!ready && wave.status !== "loading" && !showThumbs && (
          <div className="pointer-events-none absolute inset-x-0 top-1/2 h-0.5 -translate-y-1/2 bg-border" />
        )}

        {range && dur > 0 && (
          <>
            <div className="pointer-events-none absolute inset-y-0 left-0 bg-background/70" style={{ width: `${pct(from)}%` }} />
            <div className="pointer-events-none absolute inset-y-0 right-0 bg-background/70" style={{ width: `${100 - pct(to)}%` }} />
            <div
              className="pointer-events-none absolute inset-y-0 border-y-2 border-primary"
              style={{ left: `${pct(from)}%`, width: `${Math.max(0.4, pct(to) - pct(from))}%` }}
              data-testid="timeline-region"
            />
            {fade && fade.inSec > 0 && (
              <div
                className="pointer-events-none absolute inset-y-0 bg-background/70"
                style={{ left: `${pct(from)}%`, width: `${pct(from + fade.inSec) - pct(from)}%`, clipPath: "polygon(0 0, 100% 0, 0 100%)" }}
                data-testid="fade-in-shape"
              />
            )}
            {fade && fade.outSec > 0 && (
              <div
                className="pointer-events-none absolute inset-y-0 bg-background/70"
                style={{
                  left: `${pct(to - fade.outSec)}%`,
                  width: `${pct(to) - pct(to - fade.outSec)}%`,
                  clipPath: "polygon(0 0, 100% 0, 100% 100%)",
                }}
                data-testid="fade-out-shape"
              />
            )}
            <div
              role="presentation"
              title={t("moveSelection")}
              onPointerDown={begin("move")}
              onPointerMove={move}
              onPointerUp={finish}
              onPointerCancel={finish}
              className={cn(
                "absolute top-0 z-10 flex h-3.5 items-center justify-center rounded-b-md bg-primary",
                !disabled && (active === "move" ? "cursor-grabbing" : "cursor-grab"),
              )}
              style={{ left: `calc(${pct(from)}% + 10px)`, width: `max(8px, calc(${pct(to) - pct(from)}% - 20px))` }}
              data-testid="timeline-move"
            >
              <span className="h-0.5 w-6 rounded bg-primary-foreground/70" />
            </div>
            {(["start", "end"] as const).map((mode) => (
              <div
                key={mode}
                role="slider"
                tabIndex={disabled ? -1 : 0}
                aria-label={mode === "start" ? t("startHandle") : t("endHandle")}
                aria-valuemin={0}
                aria-valuemax={Math.round(dur * 10) / 10}
                aria-valuenow={mode === "start" ? range.start : range.end}
                aria-valuetext={clockLabel(mode === "start" ? range.start : range.end)}
                onPointerDown={begin(mode)}
                onPointerMove={move}
                onPointerUp={finish}
                onPointerCancel={finish}
                onKeyDown={key(mode)}
                className={cn(
                  "group absolute inset-y-0 z-20 flex w-5 items-center outline-none",
                  mode === "start" ? "justify-start" : "justify-end",
                  !disabled && "cursor-ew-resize",
                )}
                style={{ left: `calc(${pct(mode === "start" ? from : to)}% - ${mode === "start" ? 0 : 20}px)` }}
                data-testid={`timeline-handle-${mode}`}
              >
                <span
                  className={cn(
                    "flex h-full w-3 items-center justify-center bg-primary transition group-focus-visible:ring-2 group-focus-visible:ring-ring",
                    mode === "start" ? "rounded-l-md" : "rounded-r-md",
                    active === mode && "bg-primary/80",
                  )}
                >
                  <span className="h-5 w-0.5 rounded bg-primary-foreground/70" />
                </span>
              </div>
            ))}
            {fade && (
              <>
                <FadeKnob
                  label={t("fadeIn")}
                  x={pct(from + fade.inSec)}
                  onDown={begin("fin")}
                  onMove={move}
                  onUp={finish}
                  disabled={disabled}
                  testId="fade-in-handle"
                />
                <FadeKnob
                  label={t("fadeOut")}
                  x={pct(to - fade.outSec)}
                  onDown={begin("fout")}
                  onMove={move}
                  onUp={finish}
                  disabled={disabled}
                  testId="fade-out-handle"
                />
              </>
            )}
          </>
        )}
        {dur > 0 && (
          <div
            className="pointer-events-none absolute inset-y-0 z-30 w-0.5 bg-foreground ring-1 ring-background"
            style={{ left: `${pct(now)}%` }}
            data-testid="timeline-playhead"
          >
            <span className="absolute -top-0.5 left-1/2 h-2.5 w-2.5 -translate-x-1/2 rotate-45 rounded-[2px] bg-foreground" />
          </div>
        )}
      </div>
    </div>
  );
}

function FadeKnob({
  label,
  x,
  onDown,
  onMove,
  onUp,
  disabled,
  testId,
}: {
  label: string;
  x: number;
  onDown: (e: React.PointerEvent) => void;
  onMove: (e: React.PointerEvent) => void;
  onUp: () => void;
  disabled?: boolean;
  testId: string;
}) {
  return (
    <div
      role="presentation"
      title={label}
      onPointerDown={onDown}
      onPointerMove={onMove}
      onPointerUp={onUp}
      onPointerCancel={onUp}
      className={cn("absolute top-5 z-20 -ml-2.5 grid h-5 w-5 place-items-center", !disabled && "cursor-ew-resize")}
      style={{ left: `${x}%` }}
      data-testid={testId}
    >
      <span className="h-3 w-3 rounded-full border-2 border-background bg-info" />
    </div>
  );
}
