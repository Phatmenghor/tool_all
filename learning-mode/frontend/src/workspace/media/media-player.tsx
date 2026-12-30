"use client";

/* The player stage: the picture (or a live sound meter for audio), transport controls and the timeline.
 * Options that can be heard or seen without processing the file (speed, volume, high-pass filter, rotation, crop shape) are applied to the player. */
import { Loader2, Music2, Pause, Play, Repeat, Volume2, VolumeX } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";
import type { TrimConfig } from "./media-config";
import type { MediaT } from "./media-i18n";
import { clamp, clockLabel } from "./media-utils";
import { TimelineTrim, type TimelineFade } from "./timeline-trim";
import { useFilmstrip } from "./timeline-filmstrip";
import { useWaveform } from "./waveform-data";
import { AppToggleButton, AppSlider, AppIconButton, AppImage, AppInput } from "@/components/custom";
import { useOptionalI18n } from "@/context/i18n-provider";
import { playbackMessages } from "./playback-messages";
import { useLatest } from "@/hooks/use-latest";

export interface PreviewEffects {
  speed: number;
  keepPitch: boolean;
  gainDb: number;
  highpassHz: number;
  muted: boolean;
  /** degrees clockwise, 0 / 90 / 180 / 270 */
  rotate: number;
  flipH: boolean;
  flipV: boolean;
  crop: { ratio: number; fit: "crop" | "pad" | "stretch" } | null;
}

export const NO_EFFECTS: PreviewEffects = {
  speed: 1,
  keepPitch: true,
  gainDb: 0,
  highpassHz: 0,
  muted: false,
  rotate: 0,
  flipH: false,
  flipV: false,
  crop: null,
};

export interface StageSource {
  url: string;
  kind: "audio" | "video" | "image";
  name: string;
  blob: Blob;
}

export interface MediaInfo {
  duration?: number;
  width?: number;
  height?: number;
  sampleRate?: number;
  channels?: number;
}

interface Props {
  t: MediaT;
  source: StageSource;
  /** The source the visitor uploaded (trim handles and effects apply) rather than a result. */
  original: boolean;
  effects: PreviewEffects;
  trim?: TrimConfig;
  range?: { start: number; end: number } | null;
  onRange?: (start: number, end: number) => void;
  fade?: TimelineFade | null;
  disabled?: boolean;
  onInfo?: (info: MediaInfo) => void;
  /** Called once the length is known, so the trim boxes can be read against it. */
  onDuration?: (d: number) => void;
}

type Graph = { ctx: AudioContext; hp: BiquadFilterNode; gain: GainNode; analyser: AnalyserNode };
const GRAPHS = new WeakMap<HTMLMediaElement, Graph>();

function ensureGraph(el: HTMLMediaElement): Graph | null {
  const hit = GRAPHS.get(el);
  if (hit) return hit;
  const Ctx =
    typeof window !== "undefined"
      ? (window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext)
      : undefined;
  if (!Ctx) return null;
  try {
    const ctx = new Ctx();
    const src = ctx.createMediaElementSource(el);
    const hp = ctx.createBiquadFilter();
    hp.type = "highpass";
    hp.frequency.value = 10;
    const gain = ctx.createGain();
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 128;
    analyser.smoothingTimeConstant = 0.8;
    src.connect(hp);
    hp.connect(gain);
    gain.connect(analyser);
    analyser.connect(ctx.destination);
    const g = { ctx, hp, gain, analyser };
    GRAPHS.set(el, g);
    return g;
  } catch {
    return null;
  }
}

function useBox(ref: React.RefObject<HTMLElement | null>) {
  const [box, setBox] = useState({ w: 0, h: 0 });
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const read = () => setBox({ w: Math.round(el.clientWidth), h: Math.round(el.clientHeight) });
    read();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(read);
    ro.observe(el);
    return () => ro.disconnect();
  }, [ref]);
  return box;
}

/** Live level bars for sound. */
function SoundMeter({ analyser, playing }: { analyser: AnalyserNode | null; playing: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = canvas.current;
    if (!c) return;
    const ctx = c.getContext("2d");
    if (!ctx) return;
    const data = new Uint8Array(analyser?.frequencyBinCount ?? 64);
    let raf = 0;
    const draw = () => {
      const w = c.width,
        h = c.height;
      ctx.clearRect(0, 0, w, h);
      if (analyser && playing) analyser.getByteFrequencyData(data);
      else data.fill(0);
      const n = 40;
      const bw = w / n;
      ctx.fillStyle = getComputedStyle(c).color; // text-primary, follows the theme
      for (let i = 0; i < n; i++) {
        const v = data[Math.floor((i / n) * data.length * 0.75)] / 255;
        const bh = Math.max(3, v * h);
        ctx.fillRect(i * bw + 2, (h - bh) / 2, Math.max(2, bw - 4), bh);
      }
      if (playing) raf = requestAnimationFrame(draw);
    };
    draw();
    return () => cancelAnimationFrame(raf);
  }, [analyser, playing]);
  return (
    <canvas ref={canvas} width={480} height={120} className="h-24 w-full max-w-md text-primary" aria-hidden data-testid="sound-meter" />
  );
}

/** Player stage with the waveform or video frame. */
export function MediaStage({ t, source, original, effects, trim, range, onRange, fade, disabled, onInfo, onDuration }: Props) {
  const { locale } = useOptionalI18n();
  const playback = playbackMessages[locale];
  const mediaRef = useRef<HTMLMediaElement | null>(null);
  const stageBox = useRef<HTMLDivElement>(null);
  const box = useBox(stageBox);
  const isImage = source.kind === "image";
  const isVideo = source.kind === "video";

  const [metaDur, setMetaDur] = useState(0);
  const [natural, setNatural] = useState({ w: 0, h: 0 });
  const [now, setNow] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [loop, setLoop] = useState(false);
  const [volume, setVolume] = useState(1);
  const [userMuted, setUserMuted] = useState(false);
  const [broken, setBroken] = useState(false);
  const [analyser, setAnalyser] = useState<AnalyserNode | null>(null);
  const raf = useRef(0);

  const wave = useWaveform(source.blob, !isImage && (source.kind === "audio" || source.blob.size < 80 * 1024 * 1024));
  const dur = metaDur > 0 ? metaDur : wave.status === "ready" ? wave.duration : 0;
  const thumbs = useFilmstrip(source.url, dur, 12, isVideo && source.blob.size < 400 * 1024 * 1024);

  const latest = useLatest({ range, loop, onDuration });

  // A new source starts from the beginning.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- intentional reset/sync when the inputs change (deriving it would change timing)
    setMetaDur(0);
    setNatural({ w: 0, h: 0 });
    setNow(0);
    setPlaying(false);
    setBroken(false);
  }, [source.url]);

  useEffect(() => {
    if (dur > 0) latest.current.onDuration?.(dur);
    onInfo?.({ duration: dur || undefined });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dur]);
  const waveInfo = wave.status === "ready" ? wave : null;
  useEffect(() => {
    if (waveInfo) onInfo?.({ sampleRate: waveInfo.sampleRate, channels: waveInfo.channels });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [waveInfo]);
  useEffect(() => {
    if (natural.w) onInfo?.({ width: natural.w, height: natural.h });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [natural.w, natural.h]);

  const fx = original ? effects : NO_EFFECTS;

  // Anything that can be heard or seen live goes straight to the element.
  useEffect(() => {
    const el = mediaRef.current;
    if (!el) return;
    el.playbackRate = clamp(fx.speed, 0.0625, 16);
    const pitch = el as HTMLMediaElement & { preservesPitch?: boolean; mozPreservesPitch?: boolean; webkitPreservesPitch?: boolean };
    pitch.preservesPitch = pitch.mozPreservesPitch = pitch.webkitPreservesPitch = fx.keepPitch;
    el.muted = userMuted || fx.muted;
    el.volume = volume;
    const g = GRAPHS.get(el);
    if (g) {
      g.gain.gain.value = 10 ** (fx.gainDb / 20);
      g.hp.frequency.value = fx.highpassHz > 0 ? fx.highpassHz : 10;
    }
  }, [fx.speed, fx.keepPitch, fx.muted, fx.gainDb, fx.highpassHz, userMuted, volume, source.url, analyser]);

  const stopLoop = () => cancelAnimationFrame(raf.current);
  const tick = useCallback(() => {
    const el = mediaRef.current;
    if (!el) return;
    setNow(el.currentTime);
    const { range: r, loop: again } = latest.current;
    if (r && el.currentTime >= r.end - 0.02) {
      if (again) {
        el.currentTime = r.start;
      } else {
        el.pause();
        setPlaying(false);
        return;
      }
    }
    // eslint-disable-next-line react-hooks/immutability -- setter/loop is used only from callbacks that run after render
    raf.current = requestAnimationFrame(tick);
  }, [latest]);
  useEffect(() => () => cancelAnimationFrame(raf.current), []);
  useEffect(() => {
    const el = mediaRef.current;
    return () => el?.pause();
  }, []);

  const toggle = useCallback(() => {
    const el = mediaRef.current;
    if (!el || isImage) return;
    if (!el.paused) {
      el.pause();
      stopLoop();
      setPlaying(false);
      return;
    }
    const r = latest.current.range;
    if (r && (el.currentTime < r.start - 0.01 || el.currentTime >= r.end - 0.05)) el.currentTime = r.start;
    else if (!r && dur && el.currentTime >= dur - 0.05) el.currentTime = 0;
    const needGraph = source.kind === "audio" || fx.gainDb !== 0 || fx.highpassHz > 0;
    if (needGraph) {
      const g = ensureGraph(el);
      if (g) {
        void g.ctx.resume();
        g.gain.gain.value = 10 ** (fx.gainDb / 20);
        g.hp.frequency.value = fx.highpassHz > 0 ? fx.highpassHz : 10;
        setAnalyser(g.analyser);
      }
    }
    void el
      .play()
      .then(() => {
        setPlaying(true);
        stopLoop();
        raf.current = requestAnimationFrame(tick);
      })
      .catch(() => setPlaying(false));
  }, [dur, fx.gainDb, fx.highpassHz, isImage, source.kind, tick, latest]);

  const seek = useCallback(
    (tm: number) => {
      const el = mediaRef.current;
      if (!el || !dur) return;
      el.currentTime = clamp(tm, 0, dur);
      setNow(el.currentTime);
    },
    [dur],
  );

  const onKey = (e: React.KeyboardEvent) => {
    if (e.key !== " " || (e.target as HTMLElement).closest("button,input,[role=slider],select,textarea")) return;
    e.preventDefault();
    toggle();
  };

  // A selection that only covers the part to keep when the visitor can still change it.
  const trimmable = original && Boolean(trim) && Boolean(range) && dur > 0;
  const tRange = trimmable && trim && range ? { start: range.start, end: range.end, minLen: trim.minLen, maxLen: trim.maxLen } : null;
  const tFade: TimelineFade | null = trimmable && fade ? fade : null;
  const gainScale = original && effects.gainDb !== 0 ? 10 ** (effects.gainDb / 20) : 1;
  const activeRange = trimmable ? range : null;

  const commonMedia = {
    src: source.url,
    preload: "metadata" as const,
    onLoadedMetadata: (e: React.SyntheticEvent<HTMLMediaElement>) => {
      const el = e.currentTarget;
      if (Number.isFinite(el.duration)) setMetaDur(el.duration);
      if (el instanceof HTMLVideoElement) setNatural({ w: el.videoWidth, h: el.videoHeight });
    },
    onTimeUpdate: (e: React.SyntheticEvent<HTMLMediaElement>) => setNow(e.currentTarget.currentTime),
    onEnded: () => {
      setPlaying(false);
      stopLoop();
    },
    onPause: () => setPlaying(false),
    onError: () => setBroken(true),
    loop: loop && !activeRange,
  };

  // Where the picture sits: rotated / mirrored for the rotate tool, cut to a shape for the resizer, otherwise as it is.
  const rot90 = fx.rotate % 180 !== 0;
  const nat = natural.w && natural.h ? natural : { w: 16, h: 9 };
  let frame: React.CSSProperties = { width: "100%", height: "100%" };
  let videoStyle: React.CSSProperties = {};
  let videoClass = "h-full w-full object-contain";
  if (isVideo && box.w && box.h) {
    if (fx.crop) {
      const w = Math.min(box.w, box.h * fx.crop.ratio);
      frame = { width: w, height: w / fx.crop.ratio };
      videoClass = cn("h-full w-full", fx.crop.fit === "crop" ? "object-cover" : fx.crop.fit === "pad" ? "object-contain" : "object-fill");
    } else if (fx.rotate || fx.flipH || fx.flipV) {
      const dw = rot90 ? nat.h : nat.w,
        dh = rot90 ? nat.w : nat.h;
      const s = Math.min(box.w / dw, box.h / dh);
      frame = { width: nat.w * s, height: nat.h * s };
      videoStyle = {
        transform: `scale(${fx.flipH ? -1 : 1}, ${fx.flipV ? -1 : 1}) rotate(${fx.rotate}deg)`,
        transition: "transform 200ms",
      };
      videoClass = "h-full w-full object-fill";
    }
  }
  const shown = dur ? Math.min(now, dur) : now;
  const seekEnd = Math.ceil(dur * 10) / 10;
  const mutedNow = userMuted || (original && effects.muted);

  return (
    <div
      className="flex min-h-0 flex-1 flex-col gap-2 text-foreground"
      tabIndex={0}
      onKeyDown={onKey}
      data-testid="media-stage"
      aria-label={t("openedFile", { name: source.name })}
    >
      <div
        ref={stageBox}
        className="relative flex min-h-[180px] flex-1 items-center justify-center overflow-hidden rounded-2xl border border-border bg-muted"
        data-testid="stage-view"
      >
        {isImage ? (
          <AppImage local src={source.url} alt={source.name} className="max-h-full max-w-full object-contain" data-testid="stage-image" />
        ) : isVideo ? (
          <div className={cn("relative overflow-hidden", fx.crop && "ring-1 ring-ring")} style={frame}>
            <video
              key="video"
              ref={mediaRef as React.RefObject<HTMLVideoElement>}
              {...commonMedia}
              playsInline
              onClick={toggle}
              className={cn("cursor-pointer bg-muted", videoClass)}
              style={videoStyle}
              data-testid="stage-video"
            />
          </div>
        ) : (
          <div className="flex flex-col items-center gap-3 px-4 text-center">
            <audio
              key="audio"
              ref={mediaRef as React.RefObject<HTMLAudioElement>}
              {...commonMedia}
              className="hidden"
              data-testid="stage-audio"
            />
            <div className="grid h-14 w-14 place-items-center rounded-2xl bg-secondary">
              <Music2 className="h-6 w-6 text-muted-foreground" aria-hidden />
            </div>
            <SoundMeter analyser={analyser} playing={playing} />
            <p className="max-w-full truncate text-sm font-medium text-foreground" title={source.name}>
              {source.name}
            </p>
          </div>
        )}
        {broken && (
          <p className="absolute inset-x-3 bottom-3 rounded-lg bg-popover/90 px-3 py-2 text-center text-xs text-warning" role="status">
            {t("previewFailed")}
          </p>
        )}
        {!isImage && !dur && !broken && (
          <Loader2 className="absolute right-3 top-3 h-4 w-4 animate-spin text-muted-foreground" aria-hidden />
        )}
      </div>

      {!isImage && (
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 rounded-xl bg-card px-2.5 py-1.5" data-testid="transport">
          <AppIconButton
            bare
            label={playing ? t("pause") : activeRange ? t("playSelection") : t("play")}
            onClick={toggle}
            disabled={disabled || !dur}
            className="grid h-[var(--control-md)] w-[var(--control-md)] shrink-0 place-items-center rounded-full bg-primary text-primary-foreground transition hover:bg-primary/90 disabled:opacity-40"
            data-testid="stage-play"
          >
            {playing ? <Pause className="h-4 w-4" aria-hidden /> : <Play className="h-4 w-4 translate-x-px" aria-hidden />}
          </AppIconButton>
          <p className="min-w-0 whitespace-nowrap text-xs tabular-nums text-muted-foreground" data-testid="stage-time">
            {clockLabel(shown)} <span className="text-muted-foreground">/ {dur ? clockLabel(dur) : "–"}</span>
          </p>
          {activeRange && (
            <p className="ml-1 hidden truncate text-xs tabular-nums text-muted-foreground sm:block" data-testid="stage-range">
              {t("keep")} <span className="font-medium text-foreground">{clockLabel(activeRange.start)}</span> –{" "}
              <span className="font-medium text-foreground">{clockLabel(activeRange.end)}</span> ·{" "}
              {clockLabel(activeRange.end - activeRange.start)}
            </p>
          )}
          <div className="ml-auto flex items-center gap-1.5">
            <AppToggleButton
              type="button"
              onClick={() => setLoop((v) => !v)}
              active={loop}
              aria-label={t("loop")}
              title={t("loop")}
              className={cn(
                "grid h-8 w-8 place-items-center rounded-lg transition",
                loop ? "bg-selected text-selected-foreground" : "text-muted-foreground hover:bg-accent hover:text-foreground",
              )}
              data-testid="stage-loop"
            >
              <Repeat className="h-4 w-4" aria-hidden />
            </AppToggleButton>
            <AppToggleButton
              type="button"
              onClick={() => setUserMuted((v) => !v)}
              active={userMuted}
              aria-label={userMuted ? t("unmute") : t("mute")}
              title={userMuted ? t("unmute") : t("mute")}
              className="grid h-8 w-8 place-items-center rounded-lg text-muted-foreground transition hover:bg-accent hover:text-foreground"
              data-testid="stage-mute"
            >
              {mutedNow ? <VolumeX className="h-4 w-4" aria-hidden /> : <Volume2 className="h-4 w-4" aria-hidden />}
            </AppToggleButton>
            <AppSlider
              min={0}
              max={1}
              step={0.05}
              value={userMuted ? 0 : volume}
              onValueChange={(v) => {
                setVolume(v);
                setUserMuted(false);
              }}
              aria-label={t("volume")}
              className="hidden sm:inline-flex"
              inputClassName="h-1 w-20 accent-primary"
            />
          </div>
          <AppInput
            type="range"
            min={0}
            max={seekEnd}
            step={0.1}
            value={shown === dur ? seekEnd : Math.floor(shown * 10) / 10}
            onChange={(e) => seek(e.currentTarget.valueAsNumber)}
            disabled={disabled || !dur || broken}
            aria-label={playback.seek}
            aria-valuetext={dur ? playback.position(clockLabel(shown), clockLabel(dur)) : undefined}
            className="ui-hit-target h-5 w-full cursor-pointer border-0 bg-transparent p-0 accent-primary disabled:cursor-not-allowed"
          />
        </div>
      )}

      {!isImage && (
        <TimelineTrim
          t={t}
          duration={dur}
          now={shown}
          onSeek={seek}
          range={tRange}
          onRange={onRange}
          wave={wave}
          thumbs={thumbs}
          gain={gainScale}
          fade={tFade}
          disabled={disabled}
          video={isVideo}
        />
      )}
      {!isImage && wave.status === "none" && (
        <p className="text-xs text-muted-foreground">{wave.reason === "too-big" ? t("waveTooBig") : t("waveFailed")}</p>
      )}
      {!isImage && dur > 0 && (
        <p className="text-xs text-muted-foreground">
          {trimmable ? (isVideo ? t("trimHintVideo") : t("trimHintAudio")) : isVideo ? t("seekHintVideo") : t("seekHintAudio")}
        </p>
      )}
    </div>
  );
}
