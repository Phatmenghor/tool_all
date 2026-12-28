import { execFileSync } from "node:child_process";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { mediaBrowserEnabled, openMediaBrowser } from "../../video/__tests__/a07-browser-harness.mjs";

const rate = 16000;
const duration = 2;

// A stereo PCM fixture with one octave between channels. Every 100 ms window has whole cycles.
function tone(name, leftHz = 200, rightHz = 400) {
  const frames = duration * rate;
  const bytes = Buffer.alloc(44 + frames * 4);
  bytes.write("RIFF");
  bytes.writeUInt32LE(bytes.length - 8, 4);
  bytes.write("WAVEfmt ", 8);
  bytes.writeUInt32LE(16, 16);
  bytes.writeUInt16LE(1, 20);
  bytes.writeUInt16LE(2, 22);
  bytes.writeUInt32LE(rate, 24);
  bytes.writeUInt32LE(rate * 4, 28);
  bytes.writeUInt16LE(4, 32);
  bytes.writeUInt16LE(16, 34);
  bytes.write("data", 36);
  bytes.writeUInt32LE(frames * 4, 40);
  for (let i = 0; i < frames; i++) {
    bytes.writeInt16LE(Math.round(8192 * Math.sin(2 * Math.PI * i * leftHz / rate)), 44 + i * 4);
    bytes.writeInt16LE(Math.round(8192 * Math.sin(2 * Math.PI * i * rightHz / rate)), 46 + i * 4);
  }
  return { name, bytes, type: "audio/wav" };
}

// Decode channel zero independently, at the fixture rate, to compare the output signal.
function samples(bytes) {
  const raw = execFileSync("ffmpeg", ["-v", "error", "-i", "pipe:0", "-af", "pan=mono|c0=c0",
    "-ar", String(rate), "-f", "f32le", "pipe:1"], { input: bytes });
  return Float32Array.from({ length: raw.length / 4 }, (_, i) => raw.readFloatLE(i * 4));
}

function amplitude(signal, hz, start = 0.5) {
  let real = 0, imag = 0;
  const n = rate / 10;
  for (let i = 0; i < n; i++) {
    const value = signal[Math.round(start * rate) + i];
    const angle = 2 * Math.PI * hz * i / rate;
    real += value * Math.cos(angle);
    imag += value * Math.sin(angle);
  }
  return 2 * Math.hypot(real, imag) / n;
}

describe.skipIf(!mediaBrowserEnabled)("A07 audio file outputs", () => {
  let browser;
  const first = tone("first.wav");
  beforeAll(async () => { browser = await openMediaBrowser("audio"); }, 60000);
  afterAll(async () => { await browser?.close(); });

  it("audio-format-converter mixes stereo to equal-amplitude mono components", async () => {
    const bytes = await browser.run("audio-format-converter", { to: "wav", channels: 1 }, [first]);
    const mono = samples(bytes);
    expect(mono.length).toBe(rate * duration);
    expect(amplitude(mono, 200)).toBeCloseTo(0.125, 3);
    expect(amplitude(mono, 400)).toBeCloseTo(0.125, 3);
  });

  it("audio-trimmer-cutter retains exactly the selected samples", async () => {
    const cut = samples(await browser.run("audio-trimmer-cutter", { start: 0.25, end: 1, to: "wav" }, [first]));
    expect(cut.length).toBe(rate * 0.75);
    const original = samples(first.bytes).subarray(rate / 4, rate);
    expect(cut.every((v, i) => Math.abs(v - original[i]) <= 1 / 32768)).toBe(true);
  });

  it("audio-merger-joiner preserves clip order and total length", async () => {
    const joined = samples(await browser.run("audio-merger-joiner", { to: "wav" }, [first, tone("second.wav", 800, 1000)]));
    expect(joined.length).toBe(rate * duration * 2);
    expect(amplitude(joined, 200)).toBeCloseTo(0.25, 3);
    expect(amplitude(joined, 800, 2.5)).toBeCloseTo(0.25, 3);
  });

  it("audio-compressor-size-reducer encodes a smaller mono voice clip", async () => {
    const bytes = await browser.run("audio-compressor-size-reducer", { to: "mp3", preset: "voice" }, [first]);
    const probe = JSON.parse(execFileSync("ffprobe", ["-v", "error", "-show_entries", "stream=codec_name,channels",
      "-of", "json", "pipe:0"], { input: bytes, encoding: "utf8" }));
    expect(probe.streams).toEqual([{ codec_name: "mp3", channels: 1 }]);
    expect(bytes.length).toBeLessThan(first.bytes.length / 4);
    const decoded = samples(bytes);
    expect(decoded.length / rate).toBeCloseTo(duration, 0);
    expect(amplitude(decoded, 200)).toBeGreaterThan(0.07);
  }, 60000);

  it("audio-volume-normalizer-booster doubles sample amplitude at +6.0206 dB", async () => {
    const boosted = samples(await browser.run("audio-volume-normalizer-booster", { to: "wav", gain_db: 6.0206 }, [first]));
    expect(amplitude(boosted, 200)).toBeCloseTo(0.5, 3);
  });

  it("audio-speed-pitch-changer doubles frequency and halves duration", async () => {
    const fast = samples(await browser.run("audio-speed-pitch-changer", { speed: 2, pitch: "change", to: "wav" }, [first]));
    expect(fast.length).toBe(rate);
    expect(amplitude(fast, 400)).toBeCloseTo(0.25, 2);
    expect(amplitude(fast, 200)).toBeLessThan(0.001);
  });

  it("audio-ringtone-maker writes a one-second clip with faded ends", async () => {
    const ring = samples(await browser.run("audio-ringtone-maker", { start: 0.5, length: 1, fade: 0.35, to: "mp3" }, [first]));
    expect(Math.abs(ring.length / rate - 1)).toBeLessThan(0.15);
    const middle = amplitude(ring, 200, 0.5);
    expect(middle).toBeGreaterThan(0.18);
    expect(amplitude(ring, 200, 0)).toBeLessThan(middle * 0.55);
    expect(amplitude(ring, 200, ring.length / rate - 0.1)).toBeLessThan(middle * 0.55);
  }, 60000);

  it("audio-noise-reduction-highpass-filter attenuates bass and passes treble", async () => {
    const clean = async hz => samples(await browser.run("audio-noise-reduction-highpass-filter",
      { to: "wav", highpass: 800, denoise: "off" }, [tone("input.wav", hz, hz)]));
    expect(amplitude(await clean(100), 100)).toBeLessThan(0.01);
    expect(amplitude(await clean(2400), 2400)).toBeGreaterThan(0.23);
  });
});
