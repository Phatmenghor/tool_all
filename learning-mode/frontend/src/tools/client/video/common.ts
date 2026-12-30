/* Shared helpers for the browser video tools: loads the media library on demand, opens a file, runs a
 * conversion with progress, and turns library problems into short messages a person can act on. */
import { ClientToolError, FileOut } from "../shared/report";
import { runtimeT } from "@/i18n/runtime";
import { localizeSummary, vk } from "./kh";

export type Mb = typeof import("mediabunny");
type MbInput = InstanceType<Mb["Input"]>;

/** Same limits the server tools had: 20 minutes and 4096 x 4096 pixels. */
export const MAX_DURATION_S = 1200;
export const MAX_SIDE = 4096;

const err = (code: string, message: string) => new ClientToolError(code, vk(message));

let mediaLib: Promise<Mb> | null = null;
let mp3Ready = false;
let flacReady = false;

/** Loads the media library once; refuses early in browsers that cannot encode video. */
export async function loadMedia(): Promise<Mb> {
  if (typeof globalThis.VideoEncoder === "undefined" || typeof globalThis.AudioEncoder === "undefined") {
    throw err("UNSUPPORTED_BROWSER", runtimeT("engineErrors.video.thisBrowserCannotProcessVideoUse"));
  }
  mediaLib ??= import("mediabunny");
  return mediaLib;
}

/** MP3 and FLAC need a small extra encoder, downloaded only when that format is chosen. */
export async function ensureAudioEncoder(kind: "mp3" | "flac"): Promise<void> {
  try {
    if (kind === "mp3" && !mp3Ready) {
      (await import("@mediabunny/mp3-encoder")).registerMp3Encoder();
      mp3Ready = true;
    }
    if (kind === "flac" && !flacReady) {
      (await import("@mediabunny/flac-encoder")).registerFlacEncoder();
      flacReady = true;
    }
  } catch {
    throw err("ENCODER_UNAVAILABLE", runtimeT("engineErrors.shared.audioEncoderUnavailable", { kind: kind.toUpperCase() }));
  }
}

export const stem = (name: string) => name.replace(/\.[^.]+$/, "") || "video";

/** "90", "1:30" or "1:02:03.5" -> seconds. Empty gives `fallback`. */
export function parseTime(raw: unknown, label: string, fallback: number | null): number | null {
  const s = String(raw ?? "").trim();
  if (!s) return fallback;
  const parts = s.split(":");
  if (parts.length > 3 || parts.some((p) => !/^\d+(\.\d+)?$/.test(p.trim()))) {
    throw err("INVALID_TIME", runtimeT("engineErrors.video.mustLookLike90130", { label: vk(label) }));
  }
  return parts.reduce((acc, p) => acc * 60 + Number(p), 0);
}

export const fmtTime = (s: number) => {
  const tenths = Math.round(s * 10);
  const minutes = Math.floor(tenths / 600);
  const seconds = (tenths % 600) / 10;
  return `${minutes}:${seconds.toFixed(1).padStart(4, "0")}`;
};

export const num = (v: unknown, def: number) => {
  const n = Number(v);
  return Number.isFinite(n) && String(v ?? "").trim() !== "" ? n : def;
};

export const qualityOf = (mb: Mb, name: unknown) =>
  name === "high" ? mb.QUALITY_HIGH : name === "low" ? mb.QUALITY_LOW : mb.QUALITY_MEDIUM;

/** Makes sure exactly the expected number of files was given and they look like video. */
export function needFiles(files: File[] | undefined, min: number, max: number, label = "video"): File[] {
  const list = files ?? [];
  if (list.length < min || list.length > max) {
    throw err(
      "WRONG_FILE_COUNT",
      min === max ? `Upload ${min} ${label} file${min > 1 ? "s" : ""}.` : `Upload ${min} to ${max} ${label} files.`,
    );
  }
  return list;
}

export interface VideoInfo {
  input: MbInput;
  duration: number;
  width: number;
  height: number;
  hasAudio: boolean;
  container: "mp4" | "mov" | "mkv" | "webm" | "ts" | "other";
}

/** Opens a file and reads what the tools need to know about it. */
export async function openVideo(mb: Mb, file: File, needVideo = true): Promise<VideoInfo> {
  const input = new mb.Input({ source: new mb.BlobSource(file), formats: mb.ALL_FORMATS });
  let format;
  try {
    format = await input.getFormat();
  } catch {
    throw err("INVALID_FILE", runtimeT("engineErrors.video.isNotAVideoThisBrowser", { file: file.name }));
  }
  const vt = await input.getPrimaryVideoTrack();
  const at = await input.getPrimaryAudioTrack();
  if (needVideo && !vt) throw err("NO_VIDEO", runtimeT("engineErrors.video.hasNoVideoPicture", { file: file.name }));
  if (vt && !(await vt.canDecode()))
    throw err(
      "UNSUPPORTED_CODEC",
      runtimeT("engineErrors.video.thisBrowserCannotReadThePicture", { vt: vt.codec ?? "video", file: file.name }),
    );
  const duration = await input.computeDuration();
  if (duration > MAX_DURATION_S)
    throw err(
      "MEDIA_TOO_LONG",
      runtimeT("engineErrors.video.isMinutesLongTheLimitIs", {
        file: file.name,
        duration: (duration / 60).toFixed(1),
        MAX_DURATION_S: MAX_DURATION_S / 60,
      }),
    );
  const width = vt?.displayWidth ?? 0;
  const height = vt?.displayHeight ?? 0;
  if (width > MAX_SIDE || height > MAX_SIDE)
    throw err("MEDIA_TOO_BIG", runtimeT("engineErrors.video.isXTheLimitIsX", { file: file.name, width, height, MAX_SIDE }));
  const name = format.name.toLowerCase();
  const container = name.includes("webm")
    ? "webm"
    : name.includes("matroska")
      ? "mkv"
      : name.includes("quicktime")
        ? "mov"
        : name.includes("mp4")
          ? "mp4"
          : name.includes("transport")
            ? "ts"
            : "other";
  return { input, duration, width, height, hasAudio: !!at, container };
}

export type ContainerName = "mp4" | "mov" | "mkv" | "webm";
const MIME: Record<string, string> = {
  mp4: "video/mp4",
  mov: "video/quicktime",
  mkv: "video/x-matroska",
  webm: "video/webm",
  m4v: "video/x-m4v",
  ts: "video/mp2t",
  m4a: "audio/mp4",
  mp3: "audio/mpeg",
  wav: "audio/wav",
  flac: "audio/flac",
  ogg: "audio/ogg",
  opus: "audio/ogg",
  gif: "image/gif",
};
export const mimeOf = (ext: string) => MIME[ext] ?? "application/octet-stream";

/** Output format object for a container name. */
export function outputFormat(mb: Mb, ext: ContainerName | "m4v" | "ts" | "m4a" | "mp3" | "wav" | "flac" | "ogg" | "opus") {
  switch (ext) {
    case "webm":
      return new mb.WebMOutputFormat();
    case "mkv":
      return new mb.MkvOutputFormat();
    case "mov":
      return new mb.MovOutputFormat();
    case "ts":
      return new mb.MpegTsOutputFormat();
    case "mp3":
      return new mb.Mp3OutputFormat();
    case "wav":
      return new mb.WavOutputFormat();
    case "flac":
      return new mb.FlacOutputFormat();
    case "ogg":
    case "opus":
      return new mb.OggOutputFormat();
    default:
      return new mb.Mp4OutputFormat();
  }
}

/** The container to write when the tool should keep the picture's original container. */
export const sameContainer = (c: VideoInfo["container"]): ContainerName => (c === "webm" || c === "mkv" || c === "mov" ? c : "mp4");

type ConvOpts = Omit<NonNullable<Parameters<Mb["Conversion"]["init"]>[0]>, "input" | "output">;

const REASONS: Record<string, string> = {
  undecodable_source_codec: "this browser cannot read it",
  unknown_source_codec: "its format is not known",
  no_encodable_target_codec: "this browser cannot write it in the chosen format",
};

/** Runs one conversion to memory and returns the finished file. */
export async function convert(
  mb: Mb,
  file: File,
  ext: Parameters<typeof outputFormat>[1],
  opts: ConvOpts,
  onProgress?: (pct: number, detail?: string) => void,
): Promise<Blob> {
  const input = new mb.Input({ source: new mb.BlobSource(file), formats: mb.ALL_FORMATS });
  const output = new mb.Output({ format: outputFormat(mb, ext), target: new mb.BufferTarget() });
  const conv = await mb.Conversion.init({
    input,
    output,
    ...opts,
    onProgress: (p: number) => onProgress?.(Math.min(98, Math.round(p * 100))),
  } as Parameters<Mb["Conversion"]["init"]>[0]);
  if (!conv.isValid) {
    const why = conv.discardedTracks.map((d) => REASONS[d.reason] ?? d.reason).join(", ");
    throw err("CONVERSION_FAILED", `This video cannot be converted here${why ? `: ${why}` : ""}.`);
  }
  await conv.execute();
  const buf = output.target.buffer;
  if (!buf) throw err("CONVERSION_FAILED", runtimeT("engineErrors.video.theConversionProducedNoFile"));
  return new Blob([buf], { type: mimeOf(ext) });
}

export const outFile = (blob: Blob, name: string, summary: Record<string, unknown>) => new FileOut(blob, name, localizeSummary(summary));
export const sizeLabel = (bytes: number) =>
  bytes >= 1048576 ? `${(bytes / 1048576).toFixed(2)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;
export { err as videoError };
