import { describe, expect, it } from "vitest";
import { StreamStretcher, resample, timeStretch } from "../audio-stretch";

const RATE = 48000;
const sine = (hz: number, seconds: number) =>
  Float32Array.from({ length: Math.round(RATE * seconds) }, (_, i) => Math.sin((2 * Math.PI * hz * i) / RATE) * 0.5);
const crossings = (a: Float32Array) => {
  let n = 0;
  for (let i = 1; i < a.length; i++) if (a[i - 1] < 0 && a[i] >= 0) n++;
  return n;
};

describe("audio time stretch", () => {
  for (const speed of [0.5, 1.5, 2, 4]) {
    it(`speed ${speed}x keeps the pitch and scales the length`, () => {
      const input = sine(440, 4);
      const [out] = timeStretch([input, input], speed);
      expect(Math.abs(out.length - input.length / speed)).toBeLessThan(RATE * 0.05);
      const hz = crossings(out) / (out.length / RATE);
      expect(hz).toBeGreaterThan(420);
      expect(hz).toBeLessThan(460);
    });
  }
  it("gives the same result when the sound arrives in pieces", () => {
    const input = sine(300, 3);
    const whole = timeStretch([input], 2)[0];
    const st = new StreamStretcher(1, 2);
    const parts: Float32Array[] = [];
    for (let i = 0; i < input.length; i += 7000) {
      st.push([input.subarray(i, i + 7000)]);
      parts.push(st.pull()[0]);
    }
    st.finish();
    parts.push(st.pull()[0]);
    const joined = new Float32Array(parts.reduce((s, p) => s + p.length, 0));
    let at = 0;
    for (const p of parts) {
      joined.set(p, at);
      at += p.length;
    }
    expect(Math.abs(joined.length - whole.length)).toBeLessThan(RATE * 0.05);
    expect(Math.max(...joined.map(Math.abs))).toBeLessThan(0.7);
  });
  it("resamples to the wanted length", () => {
    expect(resample(sine(100, 1), 48000, 24000).length).toBe(24000);
  });
});
