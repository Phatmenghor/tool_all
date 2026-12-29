/* Small pure helpers for the media studio (kept apart from the components so they can be tested without a browser). */
import type { OptionValues } from "@/components/tools/options-form";
import { clamp, formatPrecise, roundTenth } from "@/lib/audio-wave";
import { rangeKey } from "@/tools/client/shared/batch";
import type { TrimConfig } from "./media-config";

export { clamp, formatPrecise, roundTenth, rangeKey };

/** "90", "1:30", "0:01:30.5" -> seconds; NaN for anything else (or empty). */
function parseClock(v: unknown): number {
  const t = String(v ?? "").trim();
  if (!t) return NaN;
  const parts = t.split(":");
  if (parts.length > 3 || parts.some((p) => !/^\d+(\.\d+)?$/.test(p.trim()))) return NaN;
  return parts.reduce((a, p) => a * 60 + Number(p), 0);
}

export interface TrimRange {
  start: number;
  end: number;
}

/** The part to keep, as the option boxes currently describe it (the whole file when they are empty). */
export function rangeFromValues(cfg: TrimConfig, values: OptionValues, dur: number): TrimRange {
  if (!dur) return { start: 0, end: 0 };
  const s = parseClock(values.start);
  const start = clamp(Number.isFinite(s) ? s : 0, 0, Math.max(0, dur - cfg.minLen));
  let end = dur;
  if (cfg.end === "end") {
    const e = parseClock(values.end);
    if (Number.isFinite(e) && e > start) end = Math.min(e, dur);
  } else {
    const len = Number(values[cfg.end]);
    const want = Number.isFinite(len) && len > 0 ? len : (cfg.defaultLen ?? dur);
    end = Math.min(start + Math.min(want, cfg.maxLen ?? want), dur);
  }
  return { start, end };
}

/** The option boxes for a part to keep. */
export function valuesFromRange(cfg: TrimConfig, values: OptionValues, start: number, end: number, dur: number): OptionValues {
  const next: OptionValues = { ...values, start: formatPrecise(start) };
  if (cfg.end === "end") next.end = end >= dur - 0.05 ? "" : formatPrecise(end);
  else next[cfg.end] = roundTenth(end - start);
  return next;
}

/** Per-file parts for a trim tool that was given several files: options.ranges is JSON {"name|size": {start, end, length, duration}}. */
export type RangeMap = Record<string, Record<string, unknown>>;
/** Reads the saved trim ranges from the option values. */
export function readRanges(values: OptionValues): RangeMap {
  try {
    const parsed = typeof values.ranges === "string" && values.ranges ? JSON.parse(values.ranges) : {};
    return parsed && typeof parsed === "object" ? (parsed as RangeMap) : {};
  } catch {
    return {};
  }
}
const BOXES = ["start", "end", "length", "duration"] as const;
const boxesOf = (v: OptionValues) => Object.fromEntries(BOXES.map((k) => [k, v[k] ?? ""]));

/** Remembers the open file's boxes in `ranges` (only when several files are loaded). */
export function withRanges(values: OptionValues, file: { name: string; size: number } | undefined, many: boolean): OptionValues {
  if (!many || !file) return values;
  const all = readRanges(values);
  const entry = boxesOf(values);
  if (JSON.stringify(all[rangeKey(file)]) === JSON.stringify(entry)) return values;
  return { ...values, ranges: JSON.stringify({ ...all, [rangeKey(file)]: entry }) };
}

/** Switches the boxes to another file's own part (a file nobody touched starts from the whole sound). */
export function switchRangeFile(
  values: OptionValues,
  from: { name: string; size: number } | undefined,
  to: { name: string; size: number },
): OptionValues {
  const saved = withRanges(values, from, true);
  const all = readRanges(saved);
  const mine = all[rangeKey(to)];
  const blank = { start: "", end: "", length: "", duration: "" };
  return { ...saved, ...blank, ...(mine ?? {}) } as OptionValues;
}

/** Ticks for the ruler: the smallest "nice" step that leaves at most `max` labels. */
export function tickStep(duration: number, max: number): number {
  const steps = [0.5, 1, 2, 5, 10, 15, 30, 60, 120, 300, 600, 900, 1800, 3600];
  for (const s of steps) if (duration / s <= max) return s;
  return 3600;
}

/** Formats seconds as m:ss. */
export const clockLabel = (sec: number) => formatPrecise(Math.max(0, sec));

/** "5:7", "2.39:1" -> width / height, or null. */
export function ratioOf(text: string): number | null {
  const m = /^\s*(\d+(?:\.\d+)?)\s*[:xX/]\s*(\d+(?:\.\d+)?)\s*$/.exec(text);
  if (!m) return null;
  const w = Number(m[1]),
    h = Number(m[2]);
  return w > 0 && h > 0 ? w / h : null;
}

/** Tells audio from video by MIME type. */
export function mediaKindOfMime(mime: string, name = ""): "audio" | "video" | "image" | null {
  const m = mime.toLowerCase();
  if (m.startsWith("audio/")) return "audio";
  if (m.startsWith("video/")) return "video";
  if (m.startsWith("image/")) return "image";
  const ext = name.split(".").pop()?.toLowerCase() ?? "";
  if (["mp3", "wav", "flac", "ogg", "opus", "m4a", "m4r", "aac", "wma"].includes(ext)) return "audio";
  if (["mp4", "mov", "mkv", "webm", "m4v", "ts", "avi"].includes(ext)) return "video";
  if (["gif", "png", "jpg", "jpeg", "webp"].includes(ext)) return "image";
  return null;
}

/** "1.2 MB" -> compare: how the new size differs from the old, as a whole percent. */
export function sizeDelta(before: number, after: number): { kind: "smaller" | "larger" | "same"; pct: number } {
  if (before <= 0) return { kind: "same", pct: 0 };
  const pct = Math.round((Math.abs(after - before) / before) * 100);
  if (pct === 0) return { kind: "same", pct: 0 };
  return { kind: after < before ? "smaller" : "larger", pct };
}

/** Adds up the sizes of files. */
export function sumSizes(files: { size: number }[]): number {
  return files.reduce((n, f) => n + f.size, 0);
}

/** Turns a summary key such as "loudnessBefore" into "Loudness before". */
export function labelOfKey(key: string): string {
  if (/[\u1780-\u17FF]/.test(key)) return key; // already Khmer: no case to change
  const spaced = key
    .replace(/([A-Z])/g, " $1")
    .replace(/[_-]+/g, " ")
    .trim()
    .toLowerCase();
  return spaced.charAt(0).toUpperCase() + spaced.slice(1);
}
