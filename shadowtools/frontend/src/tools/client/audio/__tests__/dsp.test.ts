import { describe, expect, it } from "vitest";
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
  type Pcm,
} from "../dsp";

const RATE = 48000;
const tone = (hz: number, s: number, amp = 0.5, rate = RATE): Pcm => ({
  rate,
  ch: [Float32Array.from({ length: Math.round(rate * s) }, (_, i) => amp * Math.sin((2 * Math.PI * hz * i) / rate))],
});
const rms = (c: Float32Array, a = 0, b = c.length) => {
  let s = 0;
  for (let i = a; i < b; i++) s += c[i] * c[i];
  return Math.sqrt(s / (b - a));
};
const dbfs = (x: number) => 20 * Math.log10(x);

describe("audio dsp", () => {
  it("slices by time", () => {
    const p = slice(tone(440, 2), 0.5, 1.5);
    expect(seconds(p)).toBeCloseTo(1, 3);
  });
  it("fades the ends but not the middle", () => {
    const p = fade(tone(440, 2), 0.5, 0.5);
    expect(Math.abs(p.ch[0][0])).toBeLessThan(0.001);
    expect(Math.abs(p.ch[0][frames(p) - 1])).toBeLessThan(0.001);
    expect(rms(p.ch[0], RATE * 0.8, RATE * 1.2)).toBeGreaterThan(0.3);
  });
  it("changes the volume by decibels and normalises the peak", () => {
    expect(peakOf(gain(tone(440, 1, 0.25), 6))).toBeCloseTo(0.5, 2);
    expect(dbfs(peakOf(normalizePeak(tone(440, 1, 0.1), -1)))).toBeCloseTo(-1, 1);
  });
  it("measures loudness like EBU R128 (a -20 dBFS 1 kHz tone is about -23 LUFS)", () => {
    expect(loudnessLufs(tone(1000, 5, 0.1))).toBeGreaterThan(-23.4);
    expect(loudnessLufs(tone(1000, 5, 0.1))).toBeLessThan(-22.6);
    expect(loudnessLufs({ rate: RATE, ch: [new Float32Array(RATE * 3)] })).toBe(-Infinity);
    const stereo = { rate: RATE, ch: [tone(1000, 4, 0.1).ch[0], tone(1000, 4, 0.1).ch[0]] };
    expect(loudnessLufs(stereo) - loudnessLufs(tone(1000, 4, 0.1))).toBeCloseTo(3, 0); // two channels are 3 dB louder
    expect(loudnessLufs(gain(tone(1000, 4, 0.1), 10)) - loudnessLufs(tone(1000, 4, 0.1))).toBeCloseTo(10, 1);
  });
  it("limits peaks without touching quiet parts", () => {
    const p = tone(440, 1, 1.8);
    const out = limit(p, 0.9);
    expect(peakOf(out)).toBeLessThanOrEqual(0.9001);
    const quiet = tone(440, 1, 0.3);
    expect(limit(quiet, 0.9)).toBe(quiet);
  });
  it("high-pass removes rumble and keeps the voice range", () => {
    const rumble = highpass(tone(30, 2), 200);
    const voice = highpass(tone(1000, 2), 200);
    expect(rms(rumble.ch[0], RATE / 2)).toBeLessThan(0.02);
    expect(rms(voice.ch[0], RATE / 2)).toBeGreaterThan(0.33);
  });
  it("low-pass removes hiss and keeps the bass", () => {
    expect(rms(lowpass(tone(10000, 2), 1000).ch[0], RATE / 2)).toBeLessThan(0.02);
    expect(rms(lowpass(tone(200, 2), 1000).ch[0], RATE / 2)).toBeGreaterThan(0.33);
  });
  it("reduces steady hiss between sounds and keeps the sound", async () => {
    const n = RATE * 4;
    let seed = 7;
    const rnd = () => {
      seed = (seed * 16807) % 2147483647;
      return seed / 2147483647 - 0.5;
    };
    // a tone that is on for the first half of every second, over constant hiss
    const base = Float32Array.from({ length: n }, (_, i) => ((i / RATE) % 1 < 0.5 ? 0.4 * Math.sin((2 * Math.PI * 500 * i) / RATE) : 0));
    const noisy = { rate: RATE, ch: [Float32Array.from(base, (v) => v + rnd() * 0.12)] };
    const cleaned = await denoise(noisy, "strong");
    const quiet = (c: Float32Array) => rms(c, Math.round(RATE * 1.6), Math.round(RATE * 1.9)); // inside a silent half
    const loud = (c: Float32Array) => rms(c, Math.round(RATE * 1.1), Math.round(RATE * 1.4)); // inside a tone half
    expect(quiet(cleaned.ch[0])).toBeLessThan(quiet(noisy.ch[0]) * 0.5);
    expect(loud(cleaned.ch[0])).toBeGreaterThan(loud(noisy.ch[0]) * 0.8);
  }, 60000);
  it("changes the speed, keeping or changing the pitch", () => {
    const p = tone(440, 3);
    const keep = changeSpeed(p, 1.5, true);
    expect(Math.abs(seconds(keep) - 2)).toBeLessThan(0.06);
    const change = changeSpeed(p, 2, false);
    expect(seconds(change)).toBeCloseTo(1.5, 2);
    const zc = (c: Float32Array) => {
      let n = 0;
      for (let i = 1; i < c.length; i++) if (c[i - 1] < 0 && c[i] >= 0) n++;
      return n / (c.length / RATE);
    };
    expect(zc(keep.ch[0])).toBeGreaterThan(420);
    expect(zc(keep.ch[0])).toBeLessThan(460);
    expect(zc(change.ch[0])).toBeGreaterThan(860);
  });
  it("joins clips, with or without a crossfade", () => {
    expect(seconds(join([tone(440, 1), tone(660, 2)], 0))).toBeCloseTo(3, 3);
    expect(seconds(join([tone(440, 1), tone(660, 2)], 0.5))).toBeCloseTo(2.5, 3);
  });
  it("changes channels and sample rate", () => {
    const st = withChannels(tone(440, 1), 2);
    expect(st.ch).toHaveLength(2);
    expect(withChannels(st, 1).ch).toHaveLength(1);
    expect(frames(resamplePcm(tone(440, 1), 24000))).toBe(24000);
  });
});
