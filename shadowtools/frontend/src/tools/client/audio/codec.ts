/* Reading sound files into numbers and writing numbers back to MP3, WAV, FLAC, OGG, OPUS, M4A, AAC or M4R,
 * using the browser's own audio decoders and encoders through the media library. */
import { ClientToolError } from "../shared/report";
import { ensureAudioEncoder } from "../video/common";
import { resamplePcm, seconds, type Pcm } from "./dsp";
import { runtimeT } from "@/i18n/runtime";

export type AudioExt = "mp3" | "wav" | "flac" | "ogg" | "opus" | "m4a" | "aac" | "m4r";
export const MAX_AUDIO_S = 1800; // 30 minutes: the whole sound is held in memory
const err = (code: string, message: string) => new ClientToolError(code, message);

const MIME: Record<AudioExt, string> = {
  mp3: "audio/mpeg",
  wav: "audio/wav",
  flac: "audio/flac",
  ogg: "audio/ogg",
  opus: "audio/ogg",
  m4a: "audio/mp4",
  aac: "audio/aac",
  m4r: "audio/mp4",
};
const CODEC: Record<AudioExt, string> = {
  mp3: "mp3",
  wav: "pcm-s16",
  flac: "flac",
  ogg: "opus",
  opus: "opus",
  m4a: "aac",
  aac: "aac",
  m4r: "aac",
};
const OPUS_RATES = [48000, 24000, 16000, 12000, 8000];
const MP3_RATES = [48000, 44100, 32000, 24000, 22050, 16000, 12000, 11025, 8000];

export const stem = (name: string) => name.replace(/\.[^.]+$/, "") || "audio";

/** The format a file is in, going by its name; `null` when it is not one the tools write. */
export function extOf(name: string): AudioExt | null {
  const e = name.toLowerCase().split(".").pop() ?? "";
  return ["mp3", "wav", "flac", "ogg", "opus", "m4a", "aac"].includes(e) ? (e as AudioExt) : e === "mp4" ? "m4a" : null;
}

export async function loadAudioLib() {
  if (typeof globalThis.AudioEncoder === "undefined" || typeof globalThis.AudioBuffer === "undefined") {
    throw err("UNSUPPORTED_BROWSER", runtimeT("engineErrors.audio.thisBrowserCannotProcessAudioUse"));
  }
  return import("mediabunny");
}

/** Decodes a whole file to up to two channels of floating point samples. */
export async function decodeFile(file: File, maxSeconds = MAX_AUDIO_S): Promise<Pcm> {
  const mb = await loadAudioLib();
  const input = new mb.Input({ source: new mb.BlobSource(file), formats: mb.ALL_FORMATS });
  try {
    await input.getFormat();
  } catch {
    throw err("INVALID_FILE", runtimeT("engineErrors.audio.isNotAnAudioFileThis", { file: file.name }));
  }
  const track = await input.getPrimaryAudioTrack();
  if (!track) throw err("NO_AUDIO", runtimeT("engineErrors.audio.hasNoSound", { file: file.name }));
  if (!(await track.canDecode()))
    throw err(
      "UNSUPPORTED_CODEC",
      runtimeT("engineErrors.audio.thisBrowserCannotReadTheSound", { track: track.codec ?? "audio", file: file.name }),
    );
  const dur = await input.computeDuration();
  if (dur > maxSeconds)
    throw err(
      "MEDIA_TOO_LONG",
      runtimeT("engineErrors.audio.isMinutesLongTheLimitIs", { file: file.name, dur: (dur / 60).toFixed(1), maxSeconds: maxSeconds / 60 }),
    );
  const sink = new mb.AudioBufferSink(track);
  const parts: Float32Array[][] = [[], []];
  let rate = track.sampleRate;
  let total = 0;
  for await (const wb of sink.buffers()) {
    rate = wb.buffer.sampleRate;
    const l = wb.buffer.getChannelData(0).slice();
    const r = wb.buffer.numberOfChannels > 1 ? wb.buffer.getChannelData(1).slice() : null;
    parts[0].push(l);
    parts[1].push(r ?? new Float32Array(0));
    total += l.length;
  }
  if (!total) throw err("INVALID_MEDIA", runtimeT("engineErrors.audio.hasNoSoundSamples", { file: file.name }));
  const stereo = track.numberOfChannels > 1;
  const join = (list: Float32Array[]) => {
    const x = new Float32Array(total);
    let p = 0;
    for (const a of list) {
      x.set(a, p);
      p += a.length;
    }
    return x;
  };
  return { rate, ch: stereo ? [join(parts[0]), join(parts[1])] : [join(parts[0])] };
}

/** Writes sound to a file in the chosen format. `kbps` applies to the lossy ones. */
export async function encodePcm(pcm: Pcm, ext: AudioExt, kbps: number, onProgress?: (pct: number, detail?: string) => void): Promise<Blob> {
  const mb = await loadAudioLib();
  if (ext === "mp3" || ext === "flac") await ensureAudioEncoder(ext);
  let src = pcm;
  const allowed = ext === "opus" || ext === "ogg" ? OPUS_RATES : ext === "mp3" ? MP3_RATES : null;
  if (allowed && !allowed.includes(src.rate)) src = resamplePcm(src, ext === "mp3" ? 44100 : 48000);
  const format =
    ext === "mp3"
      ? new mb.Mp3OutputFormat()
      : ext === "wav"
        ? new mb.WavOutputFormat()
        : ext === "flac"
          ? new mb.FlacOutputFormat()
          : ext === "ogg" || ext === "opus"
            ? new mb.OggOutputFormat()
            : ext === "aac"
              ? new mb.AdtsOutputFormat()
              : new mb.Mp4OutputFormat();
  const output = new mb.Output({ format, target: new mb.BufferTarget() });
  const lossless = ext === "wav" || ext === "flac";
  const source = new mb.AudioBufferSource({ codec: CODEC[ext] as never, ...(lossless ? {} : { bitrate: Math.max(8, kbps) * 1000 }) });
  output.addAudioTrack(source);
  await output.start();
  const n = src.ch[0].length;
  const step = src.rate; // one second at a time
  for (let at = 0; at < n; at += step) {
    const len = Math.min(step, n - at);
    const buf = new AudioBuffer({ length: len, numberOfChannels: src.ch.length, sampleRate: src.rate });
    src.ch.forEach((c, i) => buf.copyToChannel(c.subarray(at, at + len) as Float32Array<ArrayBuffer>, i));
    await source.add(buf);
    onProgress?.(Math.min(98, Math.round(((at + len) / n) * 100)), "saving");
  }
  await output.finalize();
  const bytes = output.target.buffer;
  if (!bytes || !bytes.byteLength) throw err("ENCODE_FAILED", runtimeT("engineErrors.audio.theSoundCouldNotBeSaved"));
  return new Blob([bytes], { type: MIME[ext] });
}

export const outName = (base: string, suffix: string, ext: AudioExt) => `${stem(base)}${suffix}.${ext}`;
export const lengthLabel = (p: Pcm) => {
  const s = seconds(p);
  const m = Math.floor(s / 60);
  return `${m}:${(s - m * 60).toFixed(1).padStart(4, "0")}`;
};
export const sizeLabel = (bytes: number) =>
  bytes >= 1048576 ? `${(bytes / 1048576).toFixed(2)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;
