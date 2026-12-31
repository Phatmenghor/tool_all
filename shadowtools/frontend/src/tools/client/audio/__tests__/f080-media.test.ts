import * as nodeBuffer from "node:buffer";
import { execFileSync, spawnSync } from "node:child_process";
import { afterAll, expect, it, vi } from "vitest";
import { AUDIO_ENGINES } from "../index";
import { FileOut } from "../../shared/report";

// Planar storage only. Mediabunny performs the actual decoding and encoding.
class Planar {
  length: number;
  numberOfChannels: number;
  sampleRate: number;
  data: Float32Array[];
  constructor(o: AudioBufferOptions) {
    this.length = o.length;
    this.numberOfChannels = o.numberOfChannels ?? 1;
    this.sampleRate = o.sampleRate;
    this.data = Array.from({ length: this.numberOfChannels }, () => new Float32Array(o.length));
  }
  get duration() {
    return this.length / this.sampleRate;
  }
  getChannelData(i: number) {
    return this.data[i];
  }
  copyFromChannel(a: Float32Array, i: number, p = 0) {
    a.set(this.data[i].subarray(p, p + a.length));
  }
  copyToChannel(a: Float32Array, i: number, p = 0) {
    this.data[i].set(a, p);
  }
}
vi.stubGlobal("File", nodeBuffer.File);
vi.stubGlobal("Blob", nodeBuffer.Blob);
vi.stubGlobal("AudioBuffer", Planar);
vi.stubGlobal(
  "AudioEncoder",
  class {
    static async isConfigSupported() {
      return { supported: false };
    }
  },
);
afterAll(() => vi.unstubAllGlobals());
const ff = (input: Buffer, args: string[]) => execFileSync("ffmpeg", ["-v", "error", ...args, "pipe:1"], { input });
const fixture = (level: number) =>
  new File([new Uint8Array(ff(Buffer.alloc(0), ["-f", "lavfi", "-i", "aevalsrc=" + level + ":s=44100:d=2", "-f", "wav"]))], "a.wav");
const hasMedia = ["ffmpeg", "ffprobe"].every((bin) => spawnSync(bin, ["-version"]).status === 0);
const cases: [string, Record<string, string>, number, number, number][] = [
  ["audio-format-converter", { channels: "2" }, 176400, 0.25, 0.25],
  ["audio-trimmer-cutter", { start: "0.5", end: "1.5" }, 44100, 0.25, 0.25],
  ["audio-merger-joiner", {}, 176400, 0.25, -0.25],
  ["audio-volume-normalizer-booster", { gain_db: "6.0206" }, 88200, 0.5, 0.5],
  ["audio-speed-pitch-changer", { speed: "2", pitch: "change" }, 44100, 0.25, 0.25],
  ["audio-noise-reduction-highpass-filter", { denoise: "off", highpass: "100" }, 88200, 0, 0],
  ["audio-compressor-size-reducer", { to: "mp3", preset: "voice" }, 44100, 0.25, 0.25],
  ["audio-ringtone-maker", { to: "mp3", length: "1", fade: "0" }, 44100, 0.25, 0.25],
];
for (const [slug, options, count, first, last] of cases)
  it.skipIf(!hasMedia)(slug, async () => {
    const files = [fixture(0.25)];
    if (slug.includes("merger")) files.push(fixture(-0.25));
    const out = (await AUDIO_ENGINES[slug]({ files, text: "", options: { to: "wav", ...options } })) as FileOut;
    const bytes = Buffer.from(await out.blob.arrayBuffer());
    const raw = ff(bytes, ["-f", options.to ?? "wav", "-i", "pipe:0", "-f", "f32le"]);
    expect(Math.abs(raw.length / 4 - count)).toBeLessThan(options.to ? 2305 : 1);
    expect(raw.readFloatLE(40000)).toBeCloseTo(first, options.to ? 1 : 3);
    expect(raw.readFloatLE(raw.length - 40000)).toBeCloseTo(last, options.to ? 1 : 3);
  });
