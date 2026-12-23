"use client";

/* Shown under the upload box of every audio tool: the sound as a wave you can play and click.
 * On the Trimmer and the Ringtone Maker the wave also carries the part to keep: drag its two edges (or the whole part)
 * and the Start / End / Length boxes below follow in real time. */
import { Loader2, Pause, Play } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { OptionValues } from "@/components/tools/options-form";
import { rangeKey } from "@/tools/client/shared/batch";
import { barsOf, clamp, computePeaks, dragEnd, dragMove, dragStart, formatPrecise, roundTenth, type WaveRange } from "@/lib/audio-wave";
import { AppIconButton, AppToggleButton } from "@/components/custom";
import { cn } from "@/lib/utils";
import { useOptionalI18n } from "@/context/i18n-provider";
import { useLatest } from "@/hooks/use-latest";

/** Tools whose wave carries a part to keep, and how that part is stored in the options. */
const SELECT: Record<string, { end: "end" | "length"; range: WaveRange; defaultLen?: number }> = {
  "audio-trimmer-cutter": { end: "end", range: { minLen: 0.1 } },
  "audio-ringtone-maker": { end: "length", range: { minLen: 1, maxLen: 40 }, defaultLen: 30 },
};

const BINS = 1200;
const BIG_FILE = 150 * 1024 * 1024; // a wave of anything larger would hold too much memory

type Wave = { status: "loading" } | { status: "ready"; peaks: Float32Array; duration: number } | { status: "none"; reason: string };
const cache = new WeakMap<File, Wave>();

/** Decodes the file once and keeps only its outline. */
function useWave(file: File): Wave {
  const [wave, setWave] = useState<Wave>(() => cache.get(file) ?? { status: "loading" });
  useEffect(() => {
    const hit = cache.get(file);
    if (hit) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- intentional reset/sync when the inputs change (deriving it would change timing)
      setWave(hit);
      return;
    }
    setWave({ status: "loading" });
    let alive = true;
    const done = (w: Wave) => {
      cache.set(file, w);
      if (alive) setWave(w);
    };
    if (file.size > BIG_FILE) {
      done({ status: "none", reason: "This file is too large to draw, but you can still play it and use the boxes below." });
      return () => {
        alive = false;
      };
    }
    (async () => {
      const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctx) return done({ status: "none", reason: "This browser cannot draw the sound wave." });
      const ctx = new Ctx();
      try {
        const buf = await ctx.decodeAudioData(await file.arrayBuffer());
        const channels = Array.from({ length: buf.numberOfChannels }, (_, i) => buf.getChannelData(i));
        done({ status: "ready", peaks: computePeaks(channels, BINS), duration: buf.duration });
      } catch {
        done({ status: "none", reason: "The sound wave could not be drawn, but you can still play the file and use the boxes below." });
      } finally {
        void ctx.close().catch(() => undefined);
      }
    })();
    return () => {
      alive = false;
    };
  }, [file]);
  return wave;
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

/** The outline as one path of upright bars (stroke is kept at a fixed pixel width however wide the box is). */
function Bars({ peaks, width, className }: { peaks: Float32Array; width: number; className?: string }) {
  const count = Math.max(40, Math.floor(width / 4));
  const d = useMemo(
    () =>
      barsOf(peaks, count)
        .map((h, i) => {
          const half = Math.max(1.5, h * 46);
          return `M${i + 0.5} ${50 - half}V${50 + half}`;
        })
        .join(""),
    [peaks, count],
  );
  return (
    <svg viewBox={`0 0 ${count} 100`} preserveAspectRatio="none" className={cn("absolute inset-0 h-full w-full", className)} aria-hidden>
      <path d={d} fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

interface PlayerProps {
  file: File;
  slug: string;
  values: OptionValues;
  onChange: (v: OptionValues) => void;
  disabled?: boolean;
  compact?: boolean;
  /** show the file name above the wave (when several are listed) */
  title?: string;
  /** where this file was left last time (seconds) and where to report it when the player goes away */
  /** several files on a trim tool: each keeps its own part, stored in the "ranges" option */
  perFile?: boolean;
  resumeAt?: number;
  onLeave?: (seconds: number) => void;
}

function WavePlayer({ file, slug, values, onChange, disabled, compact, title, perFile, resumeAt = 0, onLeave }: PlayerProps) {
  const sel = SELECT[slug];
  const wave = useWave(file);
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    const u = URL.createObjectURL(file);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- intentional reset/sync when the inputs change (deriving it would change timing)
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [file]);

  const audioRef = useRef<HTMLAudioElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const width = useWidth(trackRef);
  const [metaDur, setMetaDur] = useState(0);
  const [now, setNow] = useState(resumeAt);
  const nowRef = useLatest(now);
  const leave = useLatest(onLeave);
  // each file keeps its own place: leaving it stops the sound and remembers the playhead
  useEffect(
    () => () => {
      audioRef.current?.pause();
      leave.current?.(nowRef.current);
    },
    [leave, nowRef],
  );
  const [playing, setPlaying] = useState(false);
  const raf = useRef(0);

  const dur = wave.status === "ready" ? wave.duration : metaDur;

  // the part to keep, read from the option boxes (so typing in them moves the handles too)
  const startRaw = parseTime(values.start);
  const start = dur ? clamp(Number.isFinite(startRaw) ? startRaw : 0, 0, Math.max(0, dur - 0.1)) : 0;
  let end = dur;
  if (sel && dur) {
    if (sel.end === "end") {
      const e = parseTime(values.end);
      end = Number.isFinite(e) && e > start ? Math.min(e, dur) : dur;
    } else {
      const len = Number(values.length);
      const want = Number.isFinite(len) && len > 0 ? len : (sel.defaultLen ?? dur);
      end = Math.min(start + Math.min(want, sel.range.maxLen ?? want), dur);
    }
  }
  const from = sel ? start : 0;
  const to = sel ? end : dur;
  const pct = (x: number) => (dur ? clamp((x / dur) * 100, 0, 100) : 0);

  // the options are one template for all files: speed and volume are heard while playing
  const speed = slug === "audio-speed-pitch-changer" ? clamp(Number(values.speed) || 1, 0.25, 4) : 1;
  const gainDb = slug === "audio-volume-normalizer-booster" && values.mode !== "loudnorm" ? clamp(Number(values.gain_db) || 0, -20, 20) : 0;
  useEffect(() => {
    const a = audioRef.current;
    if (!a) return;
    a.playbackRate = speed;
    a.volume = clamp(Math.pow(10, Math.min(0, gainDb) / 20), 0, 1);
  }, [speed, gainDb, url]);

  const latest = useLatest({ values, onChange, dur, start, end });

  // Each file keeps its own part. A file that was never touched starts from the whole sound; the boxes show the open file's part.
  const rKey = rangeKey(file);
  const readRanges = (v: OptionValues): Record<string, Record<string, unknown>> => {
    try {
      return typeof v.ranges === "string" && v.ranges ? JSON.parse(v.ranges) : {};
    } catch {
      return {};
    }
  };
  const first = useRef(true);
  useEffect(() => {
    if (!perFile || !sel) return;
    const all = readRanges(latest.current.values);
    const mine = all[rKey];
    if (mine || Object.keys(all).length)
      latest.current.onChange({ ...latest.current.values, start: "", end: "", length: "", ...(mine ?? {}) } as OptionValues);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const boxes = `${values.start ?? ""}|${values.end ?? ""}|${values.length ?? ""}`;
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    if (!perFile || !sel) return;
    const v = latest.current.values;
    const all = readRanges(v);
    const entry = { start: v.start ?? "", end: v.end ?? "", length: v.length ?? "" };
    if (JSON.stringify(all[rKey]) === JSON.stringify(entry)) return;
    latest.current.onChange({ ...v, ranges: JSON.stringify({ ...all, [rKey]: entry }) });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [boxes]);

  const emit = useCallback(
    (s: number, e: number) => {
      if (!sel) return;
      const { values: v, onChange: cb, dur: d } = latest.current;
      const next: OptionValues = { ...v, start: formatPrecise(s) };
      if (sel.end === "end") next.end = e >= d - 0.05 ? "" : formatPrecise(e);
      else next.length = roundTenth(e - s);
      cb(next);
    },
    [sel, latest],
  );

  // ── playing the kept part ──
  const stopLoop = () => cancelAnimationFrame(raf.current);
  const tick = useCallback(() => {
    const a = audioRef.current;
    if (!a) return;
    setNow(a.currentTime);
    const { end: stop } = latest.current;
    if (a.currentTime >= stop - 0.02) {
      a.pause();
      setPlaying(false);
      return;
    }
    // eslint-disable-next-line react-hooks/immutability -- setter/loop is used only from callbacks that run after render
    raf.current = requestAnimationFrame(tick);
  }, [latest]);
  useEffect(() => () => cancelAnimationFrame(raf.current), []);

  const toggle = () => {
    const a = audioRef.current;
    if (!a) return;
    if (!a.paused) {
      a.pause();
      stopLoop();
      setPlaying(false);
      return;
    }
    if (a.currentTime < from - 0.01 || a.currentTime >= to - 0.05) a.currentTime = from;
    void a
      .play()
      .then(() => {
        setPlaying(true);
        stopLoop();
        raf.current = requestAnimationFrame(tick);
      })
      .catch(() => setPlaying(false));
  };
  const seekTo = (t: number) => {
    const a = audioRef.current;
    if (!a || !dur) return;
    a.currentTime = clamp(t, 0, dur);
    setNow(a.currentTime);
  };

  // ── dragging ──
  const timeAt = (clientX: number) => {
    const r = trackRef.current?.getBoundingClientRect();
    return r && r.width ? clamp((clientX - r.left) / r.width, 0, 1) * latest.current.dur : 0;
  };
  const drag = useRef<{ mode: "start" | "end" | "move"; grab: number } | null>(null);
  const dragged = useRef(false); // a drag ends with a click on the wave: that click must not move the playhead
  const begin = (mode: "start" | "end" | "move") => (e: React.PointerEvent) => {
    if (disabled || !sel || !dur) return;
    e.stopPropagation();
    e.currentTarget.setPointerCapture?.(e.pointerId);
    dragged.current = false;
    // eslint-disable-next-line react-hooks/refs -- ref is read in an event/async handler, never to render
    drag.current = { mode, grab: timeAt(e.clientX) - latest.current.start };
  };
  const move = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d || !sel) return;
    const { start: s, end: en, dur: total } = latest.current;
    const t = timeAt(e.clientX);
    const [ns, ne] =
      d.mode === "start"
        ? dragStart(t, en, sel.range)
        : d.mode === "end"
          ? dragEnd(t, s, total, sel.range)
          : dragMove(t - d.grab, s, en, total);
    dragged.current = true;
    emit(ns, ne);
  };
  const finish = () => {
    drag.current = null;
  };
  const key = (mode: "start" | "end") => (e: React.KeyboardEvent) => {
    if (disabled || !sel || (e.key !== "ArrowLeft" && e.key !== "ArrowRight")) return;
    e.preventDefault();
    const step = (e.shiftKey ? 1 : 0.1) * (e.key === "ArrowLeft" ? -1 : 1);
    const { start: s, end: en, dur: total } = latest.current;
    const [ns, ne] = mode === "start" ? dragStart(s + step, en, sel.range) : dragEnd(en + step, s, total, sel.range);
    emit(ns, ne);
  };

  const onTrackClick = (e: React.MouseEvent) => {
    if (dragged.current) {
      dragged.current = false;
      return;
    }
    seekTo(timeAt(e.clientX));
  };

  const ready = wave.status === "ready";
  const height = compact ? "h-16" : "h-28";
  return (
    <div className={cn("rounded-2xl border border-border/60 bg-muted/20", compact ? "p-2.5" : "p-3 sm:p-4")} data-testid="audio-wave">
      <audio
        ref={audioRef}
        src={url ?? undefined}
        preload="metadata"
        onLoadedMetadata={(e) => {
          setMetaDur(e.currentTarget.duration || 0);
          if (resumeAt > 0) e.currentTarget.currentTime = resumeAt;
        }}
        onEnded={() => {
          setPlaying(false);
          stopLoop();
        }}
        onPause={() => setPlaying(false)}
        className="hidden"
      />
      <div className="mb-2 flex items-center gap-3">
        <AppIconButton
          bare
          onClick={toggle}
          disabled={disabled || !dur}
          label={playing ? "Pause" : sel ? "Play the part to keep" : "Play"}
          className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-primary text-primary-foreground shadow-sm transition hover:opacity-90 disabled:opacity-50"
          data-testid="wave-play"
        >
          {playing ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4 translate-x-px" />}
        </AppIconButton>
        <div className="min-w-0 flex-1">
          {title && <p className="truncate text-xs font-medium text-foreground">{title}</p>}
          <p className="text-xs tabular-nums text-muted-foreground" data-testid="wave-time">
            {formatPrecise(now)} / {dur ? formatPrecise(dur) : "–"}
          </p>
        </div>
        {sel && dur > 0 && (
          <p className="hidden shrink-0 text-xs tabular-nums text-muted-foreground sm:block" data-testid="wave-range">
            <span className="font-medium text-foreground">{formatPrecise(start)}</span> –{" "}
            <span className="font-medium text-foreground">{formatPrecise(end)}</span> · keep {roundTenth(end - start)} s
          </p>
        )}
      </div>

      <div
        ref={trackRef}
        role="presentation"
        onClick={onTrackClick}
        className={cn(
          "relative w-full touch-none select-none overflow-hidden rounded-xl bg-background/70",
          height,
          !disabled && "cursor-pointer",
        )}
        data-testid="wave-track"
      >
        {wave.status === "loading" && (
          <div className="absolute inset-0 grid place-items-center text-xs text-muted-foreground">
            <span className="inline-flex items-center gap-1.5">
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              Reading the sound…
            </span>
          </div>
        )}
        {wave.status === "none" && <div className="absolute inset-x-0 top-1/2 h-0.5 -translate-y-1/2 bg-muted-foreground/30" />}
        {ready && (
          <>
            <Bars peaks={wave.peaks} width={width} className="text-muted-foreground/40" />
            <div className="absolute inset-0" style={{ clipPath: `inset(0 ${100 - pct(sel ? to : now)}% 0 ${pct(sel ? from : 0)}%)` }}>
              <Bars peaks={wave.peaks} width={width} className="text-primary" />
            </div>
          </>
        )}
        {sel && dur > 0 && (
          <>
            <div className="pointer-events-none absolute inset-y-0 left-0 bg-background/55" style={{ width: `${pct(from)}%` }} />
            <div className="pointer-events-none absolute inset-y-0 right-0 bg-background/55" style={{ width: `${100 - pct(to)}%` }} />
            <div
              role="presentation"
              onPointerDown={begin("move")}
              onPointerMove={move}
              onPointerUp={finish}
              onPointerCancel={finish}
              className={cn("absolute inset-y-0 border-y-2 border-primary/70", !disabled && "cursor-grab active:cursor-grabbing")}
              style={{ left: `${pct(from)}%`, width: `${Math.max(0.5, pct(to) - pct(from))}%` }}
              data-testid="wave-region"
            />
            {(["start", "end"] as const).map((mode) => (
              <div
                key={mode}
                role="slider"
                tabIndex={disabled ? -1 : 0}
                aria-label={mode === "start" ? "Start of the part to keep" : "End of the part to keep"}
                aria-valuemin={0}
                aria-valuemax={Math.round(dur * 10) / 10}
                aria-valuenow={mode === "start" ? start : end}
                aria-valuetext={formatPrecise(mode === "start" ? start : end)}
                onPointerDown={begin(mode)}
                onPointerMove={move}
                onPointerUp={finish}
                onPointerCancel={finish}
                onKeyDown={key(mode)}
                className={cn(
                  "group absolute inset-y-0 z-10 flex w-4 items-center outline-none",
                  mode === "start" ? "justify-start" : "justify-end",
                  !disabled && "cursor-ew-resize",
                )}
                style={{ left: `calc(${pct(mode === "start" ? from : to)}% - ${mode === "start" ? 0 : 16}px)` }}
                data-testid={`wave-handle-${mode}`}
              >
                <span
                  className={cn(
                    "flex h-10 w-3 items-center justify-center gap-px rounded-md bg-primary shadow-md ring-offset-background transition group-focus-visible:ring-2 group-focus-visible:ring-ring group-focus-visible:ring-offset-2",
                    mode === "start" ? "rounded-r-none" : "rounded-l-none",
                  )}
                >
                  <span className="h-4 w-px bg-primary-foreground/80" />
                  <span className="h-4 w-px bg-primary-foreground/80" />
                </span>
              </div>
            ))}
          </>
        )}
        {dur > 0 && (playing || now > 0) && (
          <div className="pointer-events-none absolute inset-y-0 z-20 w-0.5 bg-foreground shadow" style={{ left: `${pct(now)}%` }} />
        )}
      </div>

      {wave.status === "none" && <p className="mt-2 text-[11px] text-muted-foreground">{wave.reason}</p>}
      {!compact && ready && (
        <p className="mt-2 text-[11px] text-muted-foreground">
          {sel
            ? "Drag the two edges (or the whole part) to choose what to keep. Click the wave to move the playhead."
            : "Click the wave to jump to a moment, and press play to listen."}
        </p>
      )}
    </div>
  );
}

function parseTime(v: unknown): number {
  const t = String(v ?? "").trim();
  if (!t) return NaN;
  const parts = t.split(":").map(Number);
  return parts.some((n) => !Number.isFinite(n)) ? NaN : parts.reduce((a, n) => a * 60 + n, 0);
}

interface Props {
  slug: string;
  files: File[];
  values: OptionValues;
  onChange: (v: OptionValues) => void;
  disabled?: boolean;
}

/** Audio waveform helper to pick the trim range. */
export function AudioWaveAssist({ slug, files, values, onChange, disabled }: Props) {
  const { t } = useOptionalI18n();
  const [active, setActive] = useState(0);
  const places = useRef(new WeakMap<File, number>());
  if (!files.length) return null;
  // the Merger plays every clip in the order it will be joined
  if (slug === "audio-merger-joiner") {
    return (
      <div className="space-y-2" data-testid="audio-wave-list">
        {files.map((f, i) => (
          <WavePlayer
            key={`${f.name}-${f.size}-${i}`}
            file={f}
            slug={slug}
            values={values}
            onChange={onChange}
            disabled={disabled}
            compact
            title={`${i + 1}. ${f.name}`}
          />
        ))}
      </div>
    );
  }
  const file = files[Math.min(active, files.length - 1)];
  return (
    <div className="space-y-2">
      {files.length > 1 && (
        <div className="flex flex-wrap items-center gap-1.5" data-testid="audio-wave-files">
          {files.map((f, i) => (
            <AppToggleButton
              key={`${f.name}-${i}`}
              active={i === Math.min(active, files.length - 1)}
              onClick={() => setActive(i)}
              className="max-w-[14rem] truncate rounded-full border px-3 py-1 text-xs transition"
              activeClassName="border-primary bg-primary/10 text-foreground"
              inactiveClassName="border-border/60 text-muted-foreground hover:text-foreground"
            >
              {f.name}
            </AppToggleButton>
          ))}
        </div>
      )}
      <WavePlayer
        key={`${file.name}-${file.size}`}
        file={file}
        slug={slug}
        values={values}
        onChange={onChange}
        disabled={disabled}
        perFile={files.length > 1}
        // eslint-disable-next-line react-hooks/refs -- ref is read in an event/async handler, never to render
        resumeAt={places.current.get(file) ?? 0}
        onLeave={(t) => places.current.set(file, t)}
      />
      {files.length > 1 && SELECT[slug] && <p className="text-[11px] text-muted-foreground">{t("toolUi.eachFilePart")}</p>}
    </div>
  );
}
