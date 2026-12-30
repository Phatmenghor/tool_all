/* Video tools that re-wrap or re-encode one video with the media library: format converter, compressor, trimmer,
 * resizer, audio extractor, mute and rotate. Each engine mirrors the options of the server tool it replaces. */
import { choice } from "../shared/report";
import { animateClip, type EdgeAnimation, type TransitionKind } from "./compose";
import type { ReportEngine } from "../shared/report";
import {
  convert,
  ensureAudioEncoder,
  fmtTime,
  loadMedia,
  needFiles,
  num,
  openVideo,
  outFile,
  parseTime,
  qualityOf,
  sameContainer,
  sizeLabel,
  stem,
  videoError,
  MAX_SIDE,
} from "./common";
import { runtimeT } from "@/i18n/runtime";

const heightOf = (v: unknown, source: number): number | undefined => {
  const h = num(v, 0);
  return h > 0 && h < source ? Math.round(h / 2) * 2 : undefined;
};
const even = (n: number) => Math.max(16, Math.round(n / 2) * 2);

/** Nothing was asked to change: hand back the original, so no quality is lost to re-encoding. */
const unchanged = (file: File) =>
  outFile(file, file.name, { note: "Nothing to change, so this is your original file", size: sizeLabel(file.size) });

export const videoFormatConverter: ReportEngine = async ({ options: o, files, onProgress }) => {
  const [file] = needFiles(files, 1, 1);
  const mb = await loadMedia();
  const info = await openVideo(mb, file);
  const to = choice(o, "to", ["mp4", "webm", "mov", "mkv", "m4v", "ts"] as const, "mp4");
  const height = heightOf(o.height, info.height);
  const fps = num(o.fps, 0);
  const blob = await convert(
    mb,
    file,
    to,
    {
      video: {
        quality: qualityOf(mb, o.quality),
        ...(height ? { height } : {}),
        ...(fps > 0 ? { frameRate: fps } : {}),
        forceTranscode: (to === "m4v" ? "mp4" : to) === info.container || !!height || fps > 0,
      },
      audio: {
        discard: choice(o, "audio", ["keep", "remove"] as const, "keep") === "remove" || !info.hasAudio,
        quality: qualityOf(mb, o.quality),
      },
    },
    onProgress,
  );
  return outFile(blob, `${stem(file.name)}.${to}`, {
    format: to.toUpperCase(),
    size: sizeLabel(blob.size),
    resolution: `${height ? Math.round((info.width * height) / info.height) : info.width} x ${height ?? info.height}`,
  });
};

const PRESET_MB: Record<string, number> = { discord: 10, whatsapp: 16, email: 20, web: 5 };
const LADDER = [2160, 1440, 1080, 720, 480, 360, 240];

export const videoCompressor: ReportEngine = async ({ options: o, files, onProgress }) => {
  const [file] = needFiles(files, 1, 1);
  const mb = await loadMedia();
  const info = await openVideo(mb, file);
  const mode = choice(o, "mode", ["quality", "target"] as const, "target");
  const audioBps = info.hasAudio ? num(o.audio_kbps, 96) * 1000 : 0;
  const audio = info.hasAudio ? { bitrate: audioBps } : { discard: true };
  if (mode === "quality") {
    const height = heightOf(o.height, info.height);
    const blob = await convert(
      mb,
      file,
      "mp4",
      { video: { quality: qualityOf(mb, o.quality), ...(height ? { height } : {}), forceTranscode: true }, audio },
      onProgress,
    );
    return outFile(blob, `${stem(file.name)}-compressed.mp4`, {
      before: sizeLabel(file.size),
      after: sizeLabel(blob.size),
      saved: `${Math.max(0, Math.round((1 - blob.size / file.size) * 100))}%`,
    });
  }
  const preset = String(o.preset ?? "custom");
  const targetMb = preset in PRESET_MB ? PRESET_MB[preset] : num(o.target_mb, 5);
  const budgetBytes = targetMb * 1024 * 1024 * 0.94;
  let videoBps = (budgetBytes * 8) / info.duration - audioBps;
  if (videoBps < 40_000) {
    throw videoError(
      "TARGET_TOO_SMALL",
      runtimeT("engineErrors.video.mbIsTooSmallForSeconds", { targetMb, round: Math.round(info.duration) }),
    );
  }
  // never ask for more than the video already uses: a bigger target must not make the file bigger
  videoBps = Math.min(videoBps, Math.max(40_000, ((file.size * 8) / info.duration - audioBps) * 0.9));
  // pick the largest height whose bits-per-pixel stays watchable at this bitrate, unless the user chose a height
  const fps = 30;
  const wanted = num(o.height, 0);
  const aspect = info.width / info.height;
  const height =
    wanted > 0 ? heightOf(wanted, info.height) : (LADDER.find((h) => h <= info.height && videoBps / (h * aspect * h * fps) >= 0.06) ?? 240);
  let finalHeight = height && height < info.height ? height : undefined;
  let blob: Blob | null = null;
  // fit the target, and never come out bigger than the video that went in
  const limit = Math.min(targetMb * 1024 * 1024, file.size);
  for (let attempt = 0; attempt < 3; attempt++) {
    blob = await convert(
      mb,
      file,
      "mp4",
      { video: { bitrate: Math.round(videoBps), ...(finalHeight ? { height: finalHeight } : {}), forceTranscode: true }, audio },
      (p) => onProgress?.(Math.round((attempt * 100 + p) / 3), `pass ${attempt + 1}`),
    );
    if (blob.size <= limit) break;
    videoBps *= ((limit * 0.94) / blob.size) * 0.92; // overshot: lower the bitrate and encode again
    // far over means the encoder cannot go that low at this picture size, so shrink the picture unless the user chose it
    if (wanted <= 0 && blob.size > limit * 1.25) finalHeight = LADDER.find((h) => h < (finalHeight ?? info.height)) ?? finalHeight;
  }
  const done = blob as Blob;
  return outFile(done, `${stem(file.name)}-${targetMb}mb.mp4`, {
    target: `${targetMb} MB`,
    result: sizeLabel(done.size),
    fits: done.size <= targetMb * 1024 * 1024 ? "yes" : "no",
    ...(done.size > file.size ? { note: "This video is already very small, so re-encoding could not shrink it" } : {}),
    resolution: `${finalHeight ? Math.round(finalHeight * aspect) : info.width} x ${finalHeight ?? info.height}`,
  });
};

const ANIMATIONS: string[] = ["fade", "dip", "slide_left", "slide_right", "slide_up", "slide_down", "wipe", "circle", "zoom"];

/** The "animation at the start / end" choices; `undefined` for a plain edge. */
function edgesOf(o: Record<string, unknown>): { intro?: EdgeAnimation; outro?: EdgeAnimation } {
  const seconds = Math.min(Math.max(num(o.anim_s, 0.5), 0.2), 3);
  const edge = (name: "intro" | "outro") => {
    const kind = String(o[name] ?? "none");
    return ANIMATIONS.includes(kind) ? { kind: kind as TransitionKind, seconds } : undefined;
  };
  return { intro: edge("intro"), outro: edge("outro") };
}

/** The "Save as" choice: a container name, or "same" to keep the video's own. */
function pickExt(value: unknown, container: Parameters<typeof sameContainer>[0]) {
  const v = String(value ?? "same");
  return (["mp4", "webm", "mov", "mkv"].includes(v) ? v : sameContainer(container)) as ReturnType<typeof sameContainer>;
}

export const videoTrimmer: ReportEngine = async ({ options: o, files, onProgress }) => {
  const [file] = needFiles(files, 1, 1);
  const mb = await loadMedia();
  const info = await openVideo(mb, file);
  const start = parseTime(o.start, "Start time", 0) ?? 0;
  const end = parseTime(o.end, "End time", null);
  if (start >= info.duration)
    throw videoError("INVALID_RANGE", runtimeT("engineErrors.video.theStartTimeIsAfterThe", { fmtTime: fmtTime(info.duration) }));
  if (end !== null && end <= start) throw videoError("INVALID_RANGE", runtimeT("engineErrors.video.theEndTimeMustBeAfter"));
  const exact = choice(o, "mode", ["fast", "accurate"] as const, "accurate") === "accurate";
  const ext = pickExt(o.to, info.container);
  const { intro, outro } = edgesOf(o);
  const to = Math.min(end ?? info.duration, info.duration);
  // an animated start or end needs every picture redrawn, so it goes through the frame-by-frame builder
  const blob =
    intro || outro
      ? await animateClip(file, start, to, { intro, outro, quality: o.quality, ext, onProgress })
      : await convert(
          mb,
          file,
          ext,
          {
            trim: { start, ...(end !== null ? { end: Math.min(end, info.duration) } : {}) },
            video: { quality: qualityOf(mb, o.quality), forceTranscode: exact },
            audio: { discard: !info.hasAudio },
          },
          onProgress,
        );
  return outFile(blob, `${stem(file.name)}-trimmed.${ext}`, {
    from: fmtTime(start),
    to: fmtTime(to),
    ...(intro || outro ? { start: intro?.kind ?? "none", end: outro?.kind ?? "none" } : {}),
    size: sizeLabel(blob.size),
  });
};

/** "16:9", "4:5" or "2.39:1" -> [width, height]; null when it is not a usable ratio. */
function parseRatio(text: string): [number, number] | null {
  const m = /^\s*(\d+(?:\.\d+)?)\s*[:x/]\s*(\d+(?:\.\d+)?)\s*$/i.exec(text);
  if (!m) return null;
  const w = Number(m[1]),
    h = Number(m[2]);
  return w > 0 && h > 0 && w / h <= 10 && h / w <= 10 ? [w, h] : null;
}

export const videoResizer: ReportEngine = async ({ options: o, files, onProgress }) => {
  const [file] = needFiles(files, 1, 1);
  const mb = await loadMedia();
  const info = await openVideo(mb, file);
  const ratio = String(o.ratio ?? "original");
  const fit = choice(o, "fit", ["crop", "pad", "stretch"] as const, "crop");
  const picked = ratio === "custom" ? parseRatio(String(o.custom_ratio ?? "")) : ratio === "original" ? null : parseRatio(ratio);
  if (ratio === "custom" && !picked) throw videoError("INVALID_RATIO", runtimeT("engineErrors.video.typeTheCustomRatioAsWidth"));
  const keepShape = ratio === "original" || !picked;
  const aspect = keepShape ? info.width / info.height : picked![0] / picked![1];
  // "1080p" means the shorter side is 1080 pixels, so a tall 9:16 video at 1080p is 1080 x 1920
  const R = num(o.height, 0);
  const short = R > 0 ? R : keepShape ? Math.min(info.width, info.height) : Math.min(Math.min(info.width, info.height), 1080);
  let width = aspect >= 1 ? even(short * aspect) : even(short);
  let height = aspect >= 1 ? even(short) : even(short / aspect);
  let capped = false;
  if (Math.max(width, height) > MAX_SIDE) {
    const k = MAX_SIDE / Math.max(width, height);
    width = even(width * k);
    height = even(height * k);
    capped = true;
  }
  if (width < 16 || height < 16) throw videoError("INVALID_SIZE", runtimeT("engineErrors.video.theResultWouldBeXSizes", { width, height }));
  const bar = /^#?[0-9a-f]{6}$/i.test(String(o.bar_color ?? "").trim()) ? `#${String(o.bar_color).trim().replace("#", "")}` : "#000000";
  const common = { quality: qualityOf(mb, o.quality), forceTranscode: true };
  let video: Record<string, unknown>;
  if (fit === "pad" && !keepShape && bar.toLowerCase() !== "#000000") {
    // coloured bars: draw each frame inside a canvas filled with the chosen colour
    const canvas = new OffscreenCanvas(width, height);
    const ctx = canvas.getContext("2d")!;
    video = {
      ...common,
      processedWidth: width,
      processedHeight: height,
      process: (s: {
        displayWidth: number;
        displayHeight: number;
        draw: (c: OffscreenCanvasRenderingContext2D, x: number, y: number, w: number, h: number) => void;
      }) => {
        const k = Math.min(width / s.displayWidth, height / s.displayHeight);
        const w = Math.round(s.displayWidth * k);
        const h = Math.round(s.displayHeight * k);
        ctx.fillStyle = bar;
        ctx.fillRect(0, 0, width, height);
        s.draw(ctx, Math.round((width - w) / 2), Math.round((height - h) / 2), w, h);
        return canvas;
      },
    };
  } else {
    video = { ...common, width, height, fit: fit === "crop" ? "cover" : fit === "pad" ? "contain" : "fill" };
  }
  const ext = sameContainer(info.container);
  const blob = await convert(mb, file, ext, { video, audio: { discard: !info.hasAudio } } as never, onProgress);
  return outFile(blob, `${stem(file.name)}-${width}x${height}.${ext}`, {
    size: `${width} x ${height}`,
    fit,
    ...(capped ? { note: `Limited to ${MAX_SIDE} pixels on the long side` } : {}),
    file: sizeLabel(blob.size),
  });
};

type AudioExt = "mp3" | "wav" | "flac" | "ogg" | "opus" | "m4a";
const AUDIO_CODEC: Record<AudioExt, string> = { mp3: "mp3", wav: "pcm-s16", flac: "flac", ogg: "opus", opus: "opus", m4a: "aac" };

export const videoToAudio: ReportEngine = async ({ options: o, files, onProgress }) => {
  const [file] = needFiles(files, 1, 1);
  const mb = await loadMedia();
  const info = await openVideo(mb, file, false);
  if (!info.hasAudio) throw videoError("NO_AUDIO", runtimeT("engineErrors.video.thisVideoHasNoAudioTrack"));
  const to = choice(o, "to", ["mp3", "wav", "flac", "ogg", "opus", "m4a"] as const, "mp3") as AudioExt;
  if (to === "mp3" || to === "flac") await ensureAudioEncoder(to);
  const channels = num(o.channels, 0);
  const rate = num(o.sample_rate, 0);
  const from = parseTime(o.start, "Start time", 0) ?? 0;
  const until = parseTime(o.end, "End time", null);
  if (from >= info.duration)
    throw videoError("INVALID_RANGE", runtimeT("engineErrors.video.theStartTimeIsAfterThe", { fmtTime: fmtTime(info.duration) }));
  if (until !== null && until <= from) throw videoError("INVALID_RANGE", runtimeT("engineErrors.video.theEndTimeMustBeAfter"));
  const end = Math.min(until ?? info.duration, info.duration);
  const lossless = to === "wav" || to === "flac";
  const blob = await convert(
    mb,
    file,
    to === "m4a" ? ("m4a" as never) : to,
    {
      video: { discard: true },
      ...(from > 0 || until !== null ? { trim: { start: from, ...(until !== null ? { end } : {}) } } : {}),
      audio: {
        codec: AUDIO_CODEC[to],
        ...(lossless ? {} : { bitrate: num(o.bitrate, 192) * 1000 }),
        ...(channels > 0 ? { numberOfChannels: channels } : {}),
        ...(rate > 0 ? { sampleRate: rate } : {}),
        forceTranscode: true,
      },
    } as never,
    onProgress,
  );
  return outFile(blob, `${stem(file.name)}.${to}`, {
    format: to.toUpperCase(),
    size: sizeLabel(blob.size),
    length: fmtTime(end - from),
  });
};

export const videoMute: ReportEngine = async ({ options: o, files, onProgress }) => {
  const [file] = needFiles(files, 1, 1);
  const mb = await loadMedia();
  const info = await openVideo(mb, file);
  if (!info.hasAudio) throw videoError("NO_AUDIO", runtimeT("engineErrors.video.thisVideoAlreadyHasNoAudio"));
  const ext = pickExt(o.to, info.container);
  const blob = await convert(mb, file, ext, { audio: { discard: true } }, onProgress);
  return outFile(blob, `${stem(file.name)}-muted.${ext}`, { picture: "unchanged", size: sizeLabel(blob.size) });
};

export const videoRotate: ReportEngine = async ({ options: o, files, onProgress }) => {
  const [file] = needFiles(files, 1, 1);
  const mb = await loadMedia();
  const info = await openVideo(mb, file);
  const turn = { "0": 0, "90cw": 90, "90ccw": 270, "180": 180 }[String(o.rotate ?? "0")] ?? 0;
  const flip = choice(o, "flip", ["none", "h", "v", "both"] as const, "none");
  if (turn === 0 && flip === "none") return unchanged(file);
  // the library can mirror sideways only: up/down is a half turn plus a sideways mirror
  const extra = flip === "v" || flip === "both" ? 180 : 0;
  const rotate = ((turn + extra) % 360) as 0 | 90 | 180 | 270;
  const ext = pickExt(o.to, info.container);
  const blob = await convert(
    mb,
    file,
    ext,
    {
      video: {
        rotate,
        flip: flip === "h" || flip === "v",
        allowTransformationMetadata: false,
        quality: qualityOf(mb, o.quality),
        forceTranscode: true,
      },
      audio: { discard: !info.hasAudio },
    },
    onProgress,
  );
  return outFile(blob, `${stem(file.name)}-rotated.${ext}`, {
    rotate: String(o.rotate ?? "90cw"),
    mirror: flip,
    size: sizeLabel(blob.size),
  });
};
