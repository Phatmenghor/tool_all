/* Seeded pseudo-random generator shared by every Data Generator tool (xoshiro128** seeded through a string hash). Never used for secrets. */

export type Seed = string | number;

/** cyrb128 string hash -> four 32-bit words. */
export function hashSeed(s: string): [number, number, number, number] {
  let h1 = 1779033703,
    h2 = 3144134277,
    h3 = 1013904242,
    h4 = 2773480762;
  for (let i = 0; i < s.length; i++) {
    const k = s.charCodeAt(i);
    h1 = h2 ^ Math.imul(h1 ^ k, 597399067);
    h2 = h3 ^ Math.imul(h2 ^ k, 2869860233);
    h3 = h4 ^ Math.imul(h3 ^ k, 951274213);
    h4 = h1 ^ Math.imul(h4 ^ k, 2716044179);
  }
  h1 = Math.imul(h3 ^ (h1 >>> 18), 597399067);
  h2 = Math.imul(h4 ^ (h2 >>> 22), 2869860233);
  h3 = Math.imul(h1 ^ (h3 >>> 17), 951274213);
  h4 = Math.imul(h2 ^ (h4 >>> 19), 2716044179);
  return [(h1 ^ h2 ^ h3 ^ h4) >>> 0, (h2 ^ h1) >>> 0, (h3 ^ h1) >>> 0, (h4 ^ h1) >>> 0];
}

export class Rng {
  private a: number;
  private b: number;
  private c: number;
  private d: number;

  constructor(readonly seed: string) {
    [this.a, this.b, this.c, this.d] = hashSeed(seed);
    for (let i = 0; i < 8; i++) this.u32();
  }

  /** Next unsigned 32-bit integer. */
  u32(): number {
    const rotl = (x: number, k: number) => (x << k) | (x >>> (32 - k));
    const r = Math.imul(rotl(Math.imul(this.b, 5), 7), 9) >>> 0;
    const t = this.b << 9;
    this.c ^= this.a;
    this.d ^= this.b;
    this.b ^= this.c;
    this.a ^= this.d;
    this.c ^= t;
    this.d = rotl(this.d, 11);
    return r;
  }

  /** Float in [0, 1). */
  next(): number {
    return this.u32() / 4294967296;
  }

  /** Integer in [lo, hi] (inclusive), unbiased for ranges up to 2^32. */
  int(lo: number, hi: number): number {
    if (hi < lo) [lo, hi] = [hi, lo];
    const span = hi - lo + 1;
    if (span <= 4294967296) {
      const limit = 4294967296 - (4294967296 % span);
      let x = this.u32();
      while (x >= limit) x = this.u32();
      return lo + (x % span);
    }
    return lo + Math.floor(this.next() * span);
  }

  float(lo: number, hi: number): number {
    return lo + this.next() * (hi - lo);
  }

  bool(p = 0.5): boolean {
    return this.next() < p;
  }

  pick<T>(items: readonly T[]): T {
    return items[this.int(0, items.length - 1)];
  }

  /** Index chosen by weights (non-negative, at least one positive). */
  weighted(weights: readonly number[]): number {
    const total = weights.reduce((a, b) => a + b, 0);
    let x = this.next() * total;
    for (let i = 0; i < weights.length; i++) {
      x -= weights[i];
      if (x < 0) return i;
    }
    return weights.length - 1;
  }

  shuffle<T>(items: readonly T[]): T[] {
    const out = [...items];
    for (let i = out.length - 1; i > 0; i--) {
      const j = this.int(0, i);
      [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
  }

  /** String of `n` characters from `alphabet` (code points). */
  chars(n: number, alphabet: string): string {
    const cs = [...alphabet];
    let s = "";
    for (let i = 0; i < n; i++) s += cs[this.int(0, cs.length - 1)];
    return s;
  }

  /** Standard normal deviate (Box-Muller). */
  normal(): number {
    const u = 1 - this.next();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * this.next());
  }

  /** Independent child generator, so one field's draws never shift another's. */
  fork(label: string): Rng {
    return new Rng(`${this.seed}/${label}`);
  }
}

/** Seed from the option; an empty seed draws a fresh random one (reported back so the run can be repeated). */
export function seedOf(raw: unknown): string {
  const s = raw === undefined || raw === null ? "" : String(raw).trim();
  if (s) return s;
  const b = new Uint32Array(2);
  crypto.getRandomValues(b);
  return `${b[0].toString(36)}${b[1].toString(36)}`;
}
