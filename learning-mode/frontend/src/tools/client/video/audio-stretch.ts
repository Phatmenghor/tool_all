/* Changes the speed of audio without changing its pitch (overlap-add with a waveform search, "WSOLA"), plus
 * the small resampling helpers the video tools need. Pure functions on Float32 channels: easy to test. */

/** Linear-interpolation resample of one channel. */
export function resample(src: Float32Array, from: number, to: number): Float32Array {
  if (from === to) return src;
  const n = Math.max(1, Math.round((src.length * to) / from));
  const out = new Float32Array(n);
  const k = from / to;
  for (let i = 0; i < n; i++) {
    const p = i * k;
    const j = Math.floor(p);
    const f = p - j;
    out[i] = src[Math.min(j, src.length - 1)] * (1 - f) + src[Math.min(j + 1, src.length - 1)] * f;
  }
  return out;
}

const WIN = 2048;
const HOP = WIN / 2;
const TOL = 384;
const HANN = Float32Array.from({ length: WIN }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / WIN));

/** Streaming pitch-preserving speed change: feed sound with `push`, collect the result with `pull`. */
export class StreamStretcher {
  private buf: Float32Array[];
  private len = 0;
  private base = 0; // absolute index of buf[0]
  private totalIn = 0;
  private k = 0;
  private prev = 0;
  private acc: Float32Array[];
  private out: number[][];
  private emitted = 0;
  private readonly step: number;

  constructor(
    private readonly channels: number,
    private readonly speed: number,
  ) {
    this.step = HOP * speed;
    this.buf = Array.from({ length: channels }, () => new Float32Array(1 << 16));
    this.acc = Array.from({ length: channels }, () => new Float32Array(WIN));
    this.out = Array.from({ length: channels }, () => []);
  }

  push(data: Float32Array[]): void {
    const n = data[0].length;
    if (this.len + n > this.buf[0].length) {
      const bigger = Math.max(this.buf[0].length * 2, this.len + n);
      this.buf = this.buf.map((b) => {
        const x = new Float32Array(bigger);
        x.set(b.subarray(0, this.len));
        return x;
      });
    }
    for (let c = 0; c < this.channels; c++) this.buf[c].set(data[c], this.len);
    this.len += n;
    this.totalIn += n;
    this.run(false);
  }

  /** Everything produced so far (and clears it). */
  pull(): Float32Array[] {
    const res = this.out.map((a) => Float32Array.from(a));
    this.out = Array.from({ length: this.channels }, () => []);
    return res;
  }

  /** Processes the last samples; after this `pull` returns the final part. */
  finish(): void {
    this.push(Array.from({ length: this.channels }, () => new Float32Array(WIN + TOL)));
    this.totalIn -= WIN + TOL;
    this.run(true);
    const want = Math.round(this.totalIn / this.speed);
    const extra = this.emitted - want;
    if (extra > 0) this.out.forEach((a) => (a.length = Math.max(0, a.length - extra)));
  }

  private run(final: boolean): void {
    for (;;) {
      const nominal = Math.round(this.k * this.step);
      if (final ? nominal >= this.totalIn : this.base + this.len < nominal + TOL + WIN) break;
      let pos = nominal;
      if (this.k > 0) {
        const ref = this.prev + HOP;
        let best = -Infinity;
        for (let d = -TOL; d <= TOL; d += 2) {
          const p = nominal + d;
          if (p < this.base || p + WIN > this.base + this.len || ref + HOP > this.base + this.len) continue;
          let c = 0;
          for (let i = 0; i < HOP; i += 4) c += this.sum(ref - this.base + i) * this.sum(p - this.base + i);
          if (c > best) {
            best = c;
            pos = p;
          }
        }
      }
      pos = Math.min(Math.max(pos, this.base), this.base + this.len - WIN);
      for (let c = 0; c < this.channels; c++) {
        const src = this.buf[c];
        const acc = this.acc[c];
        const o = pos - this.base;
        for (let i = 0; i < WIN; i++) acc[i] += src[o + i] * HANN[i];
        for (let i = 0; i < HOP; i++) this.out[c].push(acc[i]);
        acc.copyWithin(0, HOP);
        acc.fill(0, WIN - HOP);
      }
      this.emitted += HOP;
      this.prev = pos;
      this.k++;
      this.compact(Math.round(this.k * this.step) - TOL - HOP);
    }
  }

  private sum(i: number): number {
    let s = 0;
    for (let c = 0; c < this.channels; c++) s += this.buf[c][i];
    return s;
  }

  /** Forgets input that no later step can need. */
  private compact(keepFrom: number): void {
    const drop = Math.min(keepFrom, this.prev) - this.base;
    if (drop < 1 << 17) return;
    for (const b of this.buf) b.copyWithin(0, drop, this.len);
    this.len -= drop;
    this.base += drop;
  }
}

/** Plays `channels` `speed` times faster or slower and returns channels of about `length / speed` samples. */
export function timeStretch(channels: Float32Array[], speed: number): Float32Array[] {
  const n = channels[0].length;
  if (Math.abs(speed - 1) < 1e-3) return channels;
  if (n < WIN * 2) return channels.map((c) => resample(c, speed, 1));
  const st = new StreamStretcher(channels.length, speed);
  st.push(channels);
  st.finish();
  return st.pull();
}
