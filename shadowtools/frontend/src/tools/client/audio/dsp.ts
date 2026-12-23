/* Sound processing on plain numbers (no browser audio needed, so it is easy to test): trimming, fades, volume,
 * loudness (ITU-R BS.1770 / EBU R128), a look-ahead limiter, filters, hiss reduction, speed and joining. */
import { StreamStretcher, resample } from "../video/audio-stretch";

export interface Pcm {
  ch: Float32Array[]; // one array per channel, all the same length
  rate: number;
}

export const frames = (p: Pcm) => p.ch[0]?.length ?? 0;
export const seconds = (p: Pcm) => frames(p) / p.rate;
const clone = (p: Pcm): Pcm => ({ rate: p.rate, ch: p.ch.map((c) => Float32Array.from(c)) });
const db = (x: number) => 20 * Math.log10(Math.max(x, 1e-12));
const fromDb = (d: number) => 10 ** (d / 20);

/** Highest absolute sample value. */
export function peakOf(p: Pcm): number {
  let m = 0;
  for (const c of p.ch)
    for (let i = 0; i < c.length; i++) {
      const v = Math.abs(c[i]);
      if (v > m) m = v;
    }
  return m;
}

export function slice(p: Pcm, startS: number, endS: number): Pcm {
  const a = Math.max(0, Math.round(startS * p.rate));
  const b = Math.min(frames(p), Math.round(endS * p.rate));
  return { rate: p.rate, ch: p.ch.map((c) => c.slice(a, Math.max(a, b))) };
}

/** Quarter-sine fade in and out (same curve as the server's "qsin"). */
export function fade(p: Pcm, inS: number, outS: number): Pcm {
  const out = clone(p);
  const n = frames(out);
  const fi = Math.min(n, Math.round(inS * p.rate));
  const fo = Math.min(n, Math.round(outS * p.rate));
  for (const c of out.ch) {
    for (let i = 0; i < fi; i++) c[i] *= Math.sin((Math.PI / 2) * (i / fi));
    for (let i = 0; i < fo; i++) c[n - 1 - i] *= Math.sin((Math.PI / 2) * (i / fo));
  }
  return out;
}

export function gain(p: Pcm, dB: number): Pcm {
  const g = fromDb(dB);
  return { rate: p.rate, ch: p.ch.map((c) => c.map((v) => v * g)) };
}

/** Scales so the loudest sample sits at `peakDb` (a negative number of decibels below full scale). */
export function normalizePeak(p: Pcm, peakDb: number): Pcm {
  const pk = peakOf(p);
  return pk > 0 ? gain(p, peakDb - db(pk)) : p;
}

// ---------------------------------------------------------------------------------------------- loudness
interface Biquad {
  b0: number;
  b1: number;
  b2: number;
  a1: number;
  a2: number;
}

function runBiquad(x: Float32Array, f: Biquad): Float64Array {
  const y = new Float64Array(x.length);
  let x1 = 0,
    x2 = 0,
    y1 = 0,
    y2 = 0;
  for (let i = 0; i < x.length; i++) {
    const v = f.b0 * x[i] + f.b1 * x1 + f.b2 * x2 - f.a1 * y1 - f.a2 * y2;
    x2 = x1;
    x1 = x[i];
    y2 = y1;
    y1 = v;
    y[i] = v;
  }
  return y;
}

/** The two filters of BS.1770 "K-weighting", for any sample rate. */
function kWeighting(rate: number): Biquad[] {
  const G = 3.999843853973347,
    Q1 = 0.7071752369554196,
    f1 = 1681.974450955533;
  const A = 10 ** (G / 40),
    w0 = (2 * Math.PI * f1) / rate,
    al = Math.sin(w0) / (2 * Q1),
    c = Math.cos(w0),
    sA = Math.sqrt(A);
  const a0 = A + 1 - (A - 1) * c + 2 * sA * al;
  const shelf: Biquad = {
    b0: (A * (A + 1 + (A - 1) * c + 2 * sA * al)) / a0,
    b1: (-2 * A * (A - 1 + (A + 1) * c)) / a0,
    b2: (A * (A + 1 + (A - 1) * c - 2 * sA * al)) / a0,
    a1: (2 * (A - 1 - (A + 1) * c)) / a0,
    a2: (A + 1 - (A - 1) * c - 2 * sA * al) / a0,
  };
  const Q2 = 0.5003270373238773,
    K = Math.tan((Math.PI * 38.13547087602444) / rate),
    d = 1 + K / Q2 + K * K;
  const hp: Biquad = { b0: 1, b1: -2, b2: 1, a1: (2 * (K * K - 1)) / d, a2: (1 - K / Q2 + K * K) / d };
  return [shelf, hp];
}

/** Integrated loudness in LUFS (gated, 400 ms blocks), or -Infinity for silence. */
export function loudnessLufs(p: Pcm): number {
  const n = frames(p);
  const block = Math.round(0.4 * p.rate);
  const step = Math.round(0.1 * p.rate);
  if (n < block) return -Infinity;
  const sums = p.ch.map((c) => {
    const w = kWeighting(p.rate).reduce<Float64Array>((acc, f) => runBiquad(acc as unknown as Float32Array, f), Float64Array.from(c));
    const cum = new Float64Array(n + 1);
    for (let i = 0; i < n; i++) cum[i + 1] = cum[i] + w[i] * w[i];
    return cum;
  });
  const z: number[] = [];
  for (let s = 0; s + block <= n; s += step) {
    let sum = 0;
    for (const cum of sums) sum += (cum[s + block] - cum[s]) / block;
    z.push(sum);
  }
  const lufs = (v: number) => -0.691 + 10 * Math.log10(v);
  const abs = z.filter((v) => lufs(v) > -70);
  if (!abs.length) return -Infinity;
  const rel = lufs(abs.reduce((a, b) => a + b, 0) / abs.length) - 10;
  const gated = abs.filter((v) => lufs(v) > rel);
  return gated.length ? lufs(gated.reduce((a, b) => a + b, 0) / gated.length) : -Infinity;
}

/** Look-ahead limiter: no sample can end up above `ceiling` (0..1), and the gain eases in and out over ~5 ms. */
export function limit(p: Pcm, ceiling = 0.97): Pcm {
  const n = frames(p);
  if (peakOf(p) <= ceiling) return p;
  const L = Math.max(1, Math.round(0.005 * p.rate));
  const need = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    let m = 0;
    for (const c of p.ch) {
      const v = Math.abs(c[i]);
      if (v > m) m = v;
    }
    need[i] = m > ceiling ? ceiling / m : 1;
  }
  // lowest needed gain within L samples either side (monotonic queue), then a box average of the same reach:
  // every value in an average is at most the need at its centre, so no sample can exceed the ceiling
  const mins = new Float32Array(n);
  const dq = new Int32Array(n);
  let h = 0,
    t = 0,
    next = 0;
  for (let c = 0; c < n; c++) {
    const hi = Math.min(n - 1, c + L);
    while (next <= hi) {
      while (t > h && need[dq[t - 1]] >= need[next]) t--;
      dq[t++] = next++;
    }
    while (dq[h] < c - L) h++;
    mins[c] = need[dq[h]];
  }
  const prefix = new Float64Array(n + 1);
  for (let i = 0; i < n; i++) prefix[i + 1] = prefix[i] + mins[i];
  const smooth = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const lo = Math.max(0, i - L),
      hi = Math.min(n, i + L + 1);
    smooth[i] = (prefix[hi] - prefix[lo]) / (hi - lo);
  }
  return { rate: p.rate, ch: p.ch.map((c) => c.map((v, i) => v * smooth[i])) };
}

// ---------------------------------------------------------------------------------------------- filters
function biquadFilter(p: Pcm, kind: "highpass" | "lowpass", hz: number): Pcm {
  const w0 = (2 * Math.PI * Math.min(hz, p.rate / 2 - 1)) / p.rate;
  const al = Math.sin(w0) / (2 * Math.SQRT1_2),
    c = Math.cos(w0),
    a0 = 1 + al;
  const hp = kind === "highpass";
  const f: Biquad = {
    b0: (hp ? (1 + c) / 2 : (1 - c) / 2) / a0,
    b1: (hp ? -(1 + c) : 1 - c) / a0,
    b2: (hp ? (1 + c) / 2 : (1 - c) / 2) / a0,
    a1: (-2 * c) / a0,
    a2: (1 - al) / a0,
  };
  return { rate: p.rate, ch: p.ch.map((x) => Float32Array.from(runBiquad(x, f))) };
}
export const highpass = (p: Pcm, hz: number) => biquadFilter(p, "highpass", hz);
export const lowpass = (p: Pcm, hz: number) => biquadFilter(p, "lowpass", hz);

// ---------------------------------------------------------------------------------------------- hiss reduction
function fft(re: Float64Array, im: Float64Array, inverse: boolean): void {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      [re[i], re[j]] = [re[j], re[i]];
      [im[i], im[j]] = [im[j], im[i]];
    }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = ((inverse ? 2 : -2) * Math.PI) / len;
    const wr = Math.cos(ang),
      wi = Math.sin(ang);
    for (let i = 0; i < n; i += len) {
      let cr = 1,
        ci = 0;
      for (let k = 0; k < len / 2; k++) {
        const a = i + k,
          b = i + k + len / 2;
        const tr = re[b] * cr - im[b] * ci,
          ti = re[b] * ci + im[b] * cr;
        re[b] = re[a] - tr;
        im[b] = im[a] - ti;
        re[a] += tr;
        im[a] += ti;
        const nr = cr * wr - ci * wi;
        ci = cr * wi + ci * wr;
        cr = nr;
      }
    }
  }
  if (inverse)
    for (let i = 0; i < n; i++) {
      re[i] /= n;
      im[i] /= n;
    }
}

const STRENGTH = { light: { alpha: 1.3, floor: 0.3 }, medium: { alpha: 2, floor: 0.18 }, strong: { alpha: 3, floor: 0.1 } } as const;
export type DenoiseLevel = keyof typeof STRENGTH;

/** Spectral subtraction: learns the steady background hiss from the quietest parts and takes it away. */
/** `tick` is awaited now and then (with the fraction done) so the page can repaint during a long file. */
export async function denoise(p: Pcm, level: DenoiseLevel, tick?: (done: number) => void | Promise<void>): Promise<Pcm> {
  const { alpha, floor } = STRENGTH[level];
  const N = 2048,
    HOP = 1024,
    BINS = N / 2 + 1;
  const win = Float64Array.from({ length: N }, (_, i) => Math.sqrt(0.5 - 0.5 * Math.cos((2 * Math.PI * i) / N))); // sqrt-Hann: 50% overlap sums to 1
  const out: Float32Array[] = [];
  for (let ci = 0; ci < p.ch.length; ci++) {
    const x = p.ch[ci];
    const len = x.length;
    const total = Math.max(1, Math.ceil((len + N) / HOP));
    const re = new Float64Array(N),
      im = new Float64Array(N);
    const mags = new Float32Array(total * BINS);
    const frame = (f: number, store: boolean) => {
      for (let i = 0; i < N; i++) {
        const s = f * HOP + i - HOP;
        re[i] = (s >= 0 && s < len ? x[s] : 0) * win[i];
        im[i] = 0;
      }
      fft(re, im, false);
      if (store) for (let k = 0; k < BINS; k++) mags[f * BINS + k] = Math.hypot(re[k], im[k]);
    };
    for (let f = 0; f < total; f++) {
      frame(f, true);
      if (tick && f % 256 === 0) await tick((ci + (f / total) * 0.4) / p.ch.length);
    }
    // noise profile: a low percentile of each bin over (at most) 300 evenly spaced frames
    const pick = Math.min(total, 300);
    const noise = new Float32Array(BINS);
    const tmp = new Float32Array(pick);
    for (let k = 0; k < BINS; k++) {
      for (let j = 0; j < pick; j++) tmp[j] = mags[Math.floor((j * total) / pick) * BINS + k];
      noise[k] = tmp.slice().sort()[Math.floor(pick * 0.15)];
    }
    const y = new Float32Array(len);
    const prevGain = new Float32Array(BINS).fill(1);
    for (let f = 0; f < total; f++) {
      for (let i = 0; i < N; i++) {
        const s = f * HOP + i - HOP;
        re[i] = (s >= 0 && s < len ? x[s] : 0) * win[i];
        im[i] = 0;
      }
      fft(re, im, false);
      for (let k = 0; k < BINS; k++) {
        const m = mags[f * BINS + k];
        let g = m > 1e-9 ? Math.max(floor, (m - alpha * noise[k]) / m) : floor;
        g = g < prevGain[k] ? prevGain[k] * 0.6 + g * 0.4 : prevGain[k] * 0.25 + g * 0.75; // quick to cut, slower to let go
        prevGain[k] = g;
        re[k] *= g;
        im[k] *= g;
        if (k > 0 && k < N / 2) {
          re[N - k] = re[k];
          im[N - k] = -im[k];
        }
      }
      fft(re, im, true);
      for (let i = 0; i < N; i++) {
        const s = f * HOP + i - HOP;
        if (s >= 0 && s < len) y[s] += re[i] * win[i];
      }
      if (tick && f % 256 === 0) await tick((ci + 0.4 + (f / total) * 0.6) / p.ch.length);
    }
    out.push(y);
  }
  return { rate: p.rate, ch: out };
}

// ---------------------------------------------------------------------------------------------- rate, channels, speed, joining
export function resamplePcm(p: Pcm, rate: number): Pcm {
  return rate === p.rate ? p : { rate, ch: p.ch.map((c) => resample(c, p.rate, rate)) };
}

export function withChannels(p: Pcm, n: 1 | 2): Pcm {
  if (p.ch.length === n) return p;
  if (n === 1) {
    const m = new Float32Array(frames(p));
    for (const c of p.ch) for (let i = 0; i < m.length; i++) m[i] += c[i] / p.ch.length;
    return { rate: p.rate, ch: [m] };
  }
  return { rate: p.rate, ch: [p.ch[0], p.ch[0]] };
}

/** Faster or slower. Keeping the pitch uses overlap-add; letting it change just plays the samples at another rate. */
export function changeSpeed(p: Pcm, speed: number, keepPitch: boolean): Pcm {
  if (!keepPitch) return { rate: p.rate, ch: p.ch.map((c) => resample(c, speed * p.rate, p.rate)) };
  const st = new StreamStretcher(p.ch.length, speed);
  st.push(p.ch);
  st.finish();
  return { rate: p.rate, ch: st.pull() };
}

/** Joins clips end to end; `crossfadeS` seconds of each pair overlap with a linear fade. All clips must share rate and channels. */
export function join(list: Pcm[], crossfadeS: number): Pcm {
  const rate = list[0].rate;
  const nch = list[0].ch.length;
  const cf = Math.round(crossfadeS * rate);
  const lens = list.map(frames);
  const total = lens.reduce((a, b) => a + b, 0) - cf * (list.length - 1);
  const ch = Array.from({ length: nch }, () => new Float32Array(Math.max(0, total)));
  let pos = 0;
  list.forEach((clip, k) => {
    const n = lens[k];
    for (let c = 0; c < nch; c++) {
      const src = clip.ch[c];
      const dst = ch[c];
      for (let i = 0; i < n; i++) {
        let v = src[i];
        if (k > 0 && i < cf) v *= i / cf; // fading in over the previous clip's tail
        if (k < list.length - 1 && i >= n - cf) v *= (n - i) / cf; // fading out
        dst[pos + i] += v;
      }
    }
    pos += n - cf;
  });
  return { rate, ch };
}
