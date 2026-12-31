/* Small pure helpers for the audio wave editor (kept apart from the component so they can be tested without a browser). */

/** The loudest sample of each of `bins` equal slices, scaled so the loudest slice of the whole sound is 1. */
export function computePeaks(channels: ArrayLike<number>[], bins: number): Float32Array {
  const peaks = new Float32Array(bins);
  const length = Math.max(0, ...channels.map((c) => c.length));
  if (!length || bins <= 0) return peaks;
  const step = length / bins;
  let top = 0;
  for (let b = 0; b < bins; b++) {
    const from = Math.floor(b * step);
    const to = Math.max(from + 1, Math.floor((b + 1) * step));
    let max = 0;
    for (const ch of channels) {
      for (let i = from; i < to && i < ch.length; i++) {
        const v = Math.abs(ch[i]);
        if (v > max) max = v;
      }
    }
    peaks[b] = max;
    if (max > top) top = max;
  }
  if (top > 0) for (let b = 0; b < bins; b++) peaks[b] /= top;
  return peaks;
}

/** Merges the stored peaks into `bars` bars (the widest of each group), for drawing at the current width. */
export function barsOf(peaks: Float32Array, bars: number): number[] {
  const out: number[] = [];
  if (!peaks.length || bars <= 0) return out;
  const step = peaks.length / bars;
  for (let i = 0; i < bars; i++) {
    const from = Math.floor(i * step);
    const to = Math.max(from + 1, Math.floor((i + 1) * step));
    let max = 0;
    for (let k = from; k < to && k < peaks.length; k++) if (peaks[k] > max) max = peaks[k];
    out.push(max);
  }
  return out;
}

/** 2.4 -> "0:02.4", 75 -> "1:15", 3725.5 -> "1:02:05.5" (one decimal only when there is one). */
export function formatPrecise(sec: number): string {
  const tenths = Math.max(0, Math.round(sec * 10));
  const whole = Math.floor(tenths / 10);
  const frac = tenths % 10;
  const h = Math.floor(whole / 3600),
    m = Math.floor((whole % 3600) / 60),
    s = whole % 60;
  const head = h ? `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}` : `${m}:${String(s).padStart(2, "0")}`;
  return frac ? `${head}.${frac}` : head;
}

export const roundTenth = (n: number) => Math.round(n * 10) / 10;
export const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));

export interface WaveRange {
  /** shortest part that may be kept (seconds) */
  minLen: number;
  /** longest part that may be kept (seconds), when the tool has a limit */
  maxLen?: number;
}

/** Moves the start edge to `t`, keeping the part within the limits. */
export function dragStart(t: number, end: number, r: WaveRange): [number, number] {
  let s = clamp(roundTenth(t), 0, Math.max(0, end - r.minLen));
  if (r.maxLen && end - s > r.maxLen) s = roundTenth(end - r.maxLen);
  return [s, end];
}

/** Moves the end edge to `t`, keeping the part within the limits. */
export function dragEnd(t: number, start: number, dur: number, r: WaveRange): [number, number] {
  let e = clamp(roundTenth(t), Math.min(dur, start + r.minLen), dur);
  if (r.maxLen && e - start > r.maxLen) e = roundTenth(start + r.maxLen);
  return [start, e];
}

/** Moves the whole part so it starts at `t`, keeping its length. */
export function dragMove(t: number, start: number, end: number, dur: number): [number, number] {
  const len = end - start;
  const s = clamp(roundTenth(t), 0, Math.max(0, dur - len));
  return [s, roundTenth(s + len)];
}
