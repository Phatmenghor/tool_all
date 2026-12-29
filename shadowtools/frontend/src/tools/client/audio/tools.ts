/* The eight Audio Tools. Each one reads the file into numbers, applies the change in dsp.ts and writes the result. */
import { ClientToolError, FileOut, choice } from "../shared/report";
import type { ReportEngine } from "../shared/report";
import { num, parseTime } from "../video/common";
import { needAudioFiles, readingNote, tx } from "./kh";
import { MAX_AUDIO_S, decodeFile, encodePcm, extOf, lengthLabel, outName, sizeLabel, type AudioExt } from "./codec";
import {
  changeSpeed,
  denoise,
  fade,
  frames,
  gain,
  highpass,
  join,
  limit,
  loudnessLufs,
  lowpass,
  normalizePeak,
  peakOf,
  resamplePcm,
  seconds,
  slice,
  withChannels,
  type DenoiseLevel,
  type Pcm,
} from "./dsp";
import { runtimeT } from "@/i18n/runtime";

const err = (code: string, message: string) => new ClientToolError(code, message);
const ALL_EXT = ["mp3", "wav", "flac", "ogg", "m4a", "opus", "aac"] as const;
const FILE = (files: File[] | undefined) => needAudioFiles(files, 1, 1)[0];
const kbpsOf = (v: unknown, def = 192) => Math.min(320, Math.max(8, Math.round(num(v, def))));
const dbLabel = (v: number) => (Number.isFinite(v) ? `${v.toFixed(1)}` : tx("silent"));

/** The "Save as" choice: a format name, or "same" to keep the input's own format. */
function pickExt(value: unknown, file: File): AudioExt {
  const v = String(value ?? "same");
  return (v === "same" ? (extOf(file.name) ?? "mp3") : v) as AudioExt;
}

export const audioConverter: ReportEngine = async ({ options: o, files, onProgress }) => {
  const file = FILE(files);
  const to = choice(o, "to", ALL_EXT, "mp3") as AudioExt;
  let pcm = await decodeFile(file);
  const ch = num(o.channels, 0);
  if (ch === 1 || ch === 2) pcm = withChannels(pcm, ch);
  const sr = num(o.samplerate, 0);
  if (sr > 0) pcm = resamplePcm(pcm, sr);
  const blob = await encodePcm(pcm, to, kbpsOf(o.bitrate), onProgress);
  return fileOut(blob, outName(file.name, "-converted", to), {
    format: to.toUpperCase(),
    length: lengthLabel(pcm),
    rate: `${pcm.rate} Hz`,
    channels: pcm.ch.length,
    size: sizeLabel(blob.size),
  });
};

export const audioTrimmer: ReportEngine = async ({ options: o, files, onProgress }) => {
  const file = FILE(files);
  const to = pickExt(o.to, file);
  const pcm = await decodeFile(file);
  const dur = seconds(pcm);
  const start = parseTime(o.start, tx("Start time"), 0) ?? 0;
  const end = Math.min(parseTime(o.end, tx("End time"), null) ?? dur, dur);
  if (start >= dur) throw err("INVALID_RANGE", runtimeT("engineErrors.audio.theStartTimeIsAfterThe", { lengthLabel: lengthLabel(pcm) }));
  if (end <= start) throw err("INVALID_RANGE", runtimeT("engineErrors.audio.theEndMustBeAfterThe", { lengthLabel: lengthLabel(pcm) }));
  const fin = num(o.fade_in ?? o.fade, 0),
    fout = num(o.fade_out ?? o.fade, 0);
  if (fin + fout > end - start)
    throw err(
      "FADE_TOO_LONG",
      runtimeT("engineErrors.audio.theFadesSTogetherAreLonger", { fin: fin + fout, end: (end - start).toFixed(2) }),
    );
  const out = fade(slice(pcm, start, end), fin, fout);
  const blob = await encodePcm(out, to, 192, onProgress);
  return fileOut(blob, outName(file.name, "-trimmed", to), {
    from: start.toFixed(1) + " s",
    to: end.toFixed(1) + " s",
    length: lengthLabel(out),
    size: sizeLabel(blob.size),
  });
};

export const audioMerger: ReportEngine = async ({ options: o, files, onProgress }) => {
  const list = needAudioFiles(files, 2, 20);
  const to = choice(o, "to", ALL_EXT, "mp3") as AudioExt;
  const cf = Math.max(0, Math.min(10, num(o.crossfade, 0)));
  const clips: Pcm[] = [];
  let total = 0;
  for (let i = 0; i < list.length; i++) {
    const c = await decodeFile(list[i], MAX_AUDIO_S - total);
    total += seconds(c);
    onProgress?.(Math.round(((i + 1) / list.length) * 45), readingNote(i + 1, list.length));
    clips.push(c);
  }
  const rate = clips[0].rate;
  const nch = clips.some((c) => c.ch.length > 1) ? 2 : 1;
  const same = clips.map((c) => withChannels(resamplePcm(c, rate), nch as 1 | 2));
  same.forEach((c, i) => {
    if (cf > 0 && seconds(c) < cf * 2)
      throw err("CROSSFADE_TOO_LONG", runtimeT("engineErrors.audio.trackIsTooShortForA", { i: i + 1, cf }));
  });
  const merged = join(same, cf);
  const blob = await encodePcm(merged, to, kbpsOf(o.bitrate), (p) => onProgress?.(45 + Math.round(p * 0.55), tx("saving")));
  return fileOut(blob, `merged.${to}`, {
    tracks: list.length,
    length: lengthLabel(merged),
    crossfade: `${cf} s`,
    size: sizeLabel(blob.size),
  });
};

const PRESETS: Record<string, { kbps: number; mono: boolean; rate: number }> = {
  voice: { kbps: 32, mono: true, rate: 22050 },
  small: { kbps: 64, mono: false, rate: 44100 },
  standard: { kbps: 128, mono: false, rate: 44100 },
  high: { kbps: 192, mono: false, rate: 44100 },
};

export const audioCompressor: ReportEngine = async ({ options: o, files, onProgress }) => {
  const file = FILE(files);
  const to = choice(o, "to", ["mp3", "ogg", "opus", "m4a"] as const, "mp3") as AudioExt;
  let pcm = await decodeFile(file);
  const dur = seconds(pcm);
  let kbps: number, mono: boolean, rate: number;
  if (o.mode === "target" || o.preset === "target") {
    const targetMb = num(o.target_mb, 1);
    kbps = Math.floor((targetMb * 1024 * 1024 * 8 * 0.95) / dur / 1000);
    if (kbps < 8)
      throw err("TARGET_TOO_SMALL", runtimeT("engineErrors.audio.mbIsTooSmallForMinutes", { targetMb, dur: (dur / 60).toFixed(1) }));
    kbps = Math.min(320, kbps);
    mono = kbps <= 40;
    rate = kbps < 48 ? 22050 : 44100;
  } else {
    ({ kbps, mono, rate } = PRESETS[String(o.preset ?? "small")] ?? PRESETS.small);
  }
  if (mono) pcm = withChannels(pcm, 1);
  if (pcm.rate > rate) pcm = resamplePcm(pcm, rate);
  const blob = await encodePcm(pcm, to, kbps, onProgress);
  return fileOut(blob, outName(file.name, "-small", to), {
    bitrate: `${kbps} kbps`,
    before: sizeLabel(file.size),
    after: sizeLabel(blob.size),
    saved: `${Math.max(0, Math.round((1 - blob.size / file.size) * 100))}%`,
  });
};

export const audioVolume: ReportEngine = async ({ options: o, files, onProgress }) => {
  const file = FILE(files);
  const to = pickExt(o.to, file);
  const pcm = await decodeFile(file);
  const mode = choice(o, "mode", ["gain", "loudnorm", "peak"] as const, "gain");
  if (mode === "gain" && num(o.gain_db, 0) === 0 && to === extOf(file.name)) return unchanged(file);
  const before = loudnessLufs(pcm);
  let out: Pcm;
  if (mode === "gain") {
    const g = num(o.gain_db, 0);
    out = gain(pcm, g);
    if (o.limit !== false && o.limit !== "false" && g > 0) out = limit(out, 0.97);
  } else if (mode === "loudnorm") {
    if (!Number.isFinite(before)) throw err("SILENT_AUDIO", runtimeT("engineErrors.audio.theAudioIsSilentSoIt"));
    out = limit(gain(pcm, num(o.target_lufs, -16) - before), 10 ** (-1.5 / 20)); // keep peaks 1.5 dB under full scale
  } else {
    if (peakOf(pcm) === 0) throw err("SILENT_AUDIO", runtimeT("engineErrors.audio.theAudioIsSilentSoIt"));
    out = normalizePeak(pcm, num(o.peak_db, -1));
  }
  const blob = await encodePcm(out, to, 192, onProgress);
  return fileOut(blob, outName(file.name, mode === "gain" ? "-volume" : "-normalized", to), {
    loudnessBefore: `${dbLabel(before)} LUFS`,
    loudnessAfter: `${dbLabel(loudnessLufs(out))} LUFS`,
    peak: `${(20 * Math.log10(peakOf(out) || 1e-9)).toFixed(1)} dBFS`,
    size: sizeLabel(blob.size),
  });
};

export const audioSpeedPitch: ReportEngine = async ({ options: o, files, onProgress }) => {
  const file = FILE(files);
  const to = pickExt(o.to, file);
  const speed = num(o.speed, 1);
  if (speed < 0.5 || speed > 2) throw err("INVALID_NUMBER", runtimeT("engineErrors.audio.speedMustBeBetween05"));
  const pcm = await decodeFile(file); // read first, so a broken file is never handed back as "nothing to change"
  if (speed === 1 && to === extOf(file.name)) return unchanged(file);
  const keep = choice(o, "pitch", ["keep", "change"] as const, "keep") === "keep";
  const out = changeSpeed(pcm, speed, keep);
  const blob = await encodePcm(out, to, 192, onProgress);
  return fileOut(blob, outName(file.name, `-${speed}x`, to), {
    speed: `${speed}x`,
    pitch: keep ? tx("kept") : tx("changes with speed"),
    length: lengthLabel(out),
    size: sizeLabel(blob.size),
  });
};

export const audioRingtone: ReportEngine = async ({ options: o, files, onProgress }) => {
  const file = FILE(files);
  const to = choice(o, "to", ["m4r", "mp3", "ogg"] as const, "m4r") as AudioExt;
  const pcm = await decodeFile(file);
  const dur = seconds(pcm);
  const start = parseTime(o.start, tx("Start time"), 0) ?? 0;
  if (start >= dur - 0.2)
    throw err("INVALID_RANGE", runtimeT("engineErrors.audio.theStartIsPastTheEnd", { lengthLabel: lengthLabel(pcm) }));
  const len = Math.min(Math.max(1, num(o.length, 30)), 40, dur - start);
  const f = Math.min(num(o.fade, 1), len / 2);
  const out = fade(slice(pcm, start, start + len), f, f);
  const blob = await encodePcm(out, to, 128, onProgress);
  return fileOut(blob, outName(file.name, "-ringtone", to), {
    length: `${len.toFixed(1)} s`,
    from: `${start.toFixed(1)} s`,
    size: sizeLabel(blob.size),
  });
};

export const audioNoiseReduction: ReportEngine = async ({ options: o, files, onProgress }) => {
  const file = FILE(files);
  const to = pickExt(o.to, file);
  const hp = num(o.highpass, 80),
    lp = num(o.lowpass, 0);
  const level = String(o.denoise ?? "light");
  if (lp > 0 && hp >= lp && hp > 0) throw err("INVALID_RANGE", runtimeT("engineErrors.audio.theLowPassFrequencyMustBe"));
  if (hp <= 0 && lp <= 0 && level === "off") throw err("NO_FILTER", runtimeT("engineErrors.audio.turnOnAtLeastOneOf"));
  let pcm = await decodeFile(file);
  onProgress?.(15, tx("filtering"));
  if (hp > 0) pcm = highpass(pcm, hp);
  if (lp > 0) pcm = lowpass(pcm, lp);
  if (level === "light" || level === "medium" || level === "strong") {
    pcm = await denoise(pcm, level as DenoiseLevel, async (d) => {
      onProgress?.(15 + Math.round(d * 70), tx("reducing hiss"));
      await new Promise((r) => setTimeout(r, 0));
    });
  }
  const blob = await encodePcm(pcm, to, 192, (p) => onProgress?.(85 + Math.round(p * 0.13), tx("saving")));
  return fileOut(blob, outName(file.name, "-cleaned", to), {
    highpass: hp > 0 ? `${hp} Hz` : tx("off"),
    lowpass: lp > 0 ? `${lp} Hz` : tx("off"),
    hissReduction: tx(level),
    frames: frames(pcm),
    size: sizeLabel(blob.size),
  });
};

/** Nothing was asked to change: hand back the original, so no quality is lost to re-encoding. */
const unchanged = (file: File) =>
  fileOut(file, file.name, { note: tx("Nothing to change, so this is your original file"), size: sizeLabel(file.size) });

function fileOut(blob: Blob, name: string, summary: Record<string, unknown>) {
  return new FileOut(blob, name, summary);
}
