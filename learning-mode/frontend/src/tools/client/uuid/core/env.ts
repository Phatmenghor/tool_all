/* Injectable clock and random source. Real runs use Date.now and crypto.getRandomValues; tests and documentation capture
 * install a fixed clock and a seeded generator so examples are byte-exact and verifiable. */
export interface IdEnv {
  now(): number;
  random(length: number): Uint8Array;
}

const CHUNK = 65536;

const secureRandom = (length: number): Uint8Array => {
  const out = new Uint8Array(length);
  for (let i = 0; i < length; i += CHUNK) crypto.getRandomValues(out.subarray(i, Math.min(length, i + CHUNK)));
  return out;
};

const realEnv: IdEnv = { now: () => Date.now(), random: secureRandom };

let current: IdEnv = realEnv;

/** The active environment (the real one unless a test installed a deterministic one). */
export const env = {
  now: () => current.now(),
  random: (length: number) => current.random(length),
};

/** Fixed documentation clock: 2026-01-01T00:00:00.000Z. */
export const DOC_CLOCK_MS = 1_767_225_600_000;

/** Seeded splitmix32-based byte generator for reproducible documentation examples (never used for real IDs). */
export function seededBytes(seed: number): (length: number) => Uint8Array {
  let s = seed >>> 0;
  const next = () => {
    s = (s + 0x9e3779b9) >>> 0;
    let z = s;
    z = Math.imul(z ^ (z >>> 16), 0x85ebca6b) >>> 0;
    z = Math.imul(z ^ (z >>> 13), 0xc2b2ae35) >>> 0;
    return (z ^ (z >>> 16)) >>> 0;
  };
  return (length) => {
    const out = new Uint8Array(length);
    for (let i = 0; i < length; i += 1) out[i] = next() & 0xff;
    return out;
  };
}

/** Runs `fn` with a deterministic clock and random source, then restores the real environment. */
export async function withDeterministicEnv<T>(fn: () => T | Promise<T>, seed = 20260101, clock = DOC_CLOCK_MS): Promise<T> {
  const previous = current;
  const bytes = seededBytes(seed);
  current = { now: () => clock, random: bytes };
  try {
    return await fn();
  } finally {
    current = previous;
  }
}

/** Installs a custom environment for one run (used by tests with exact vectors). */
export async function withEnv<T>(custom: Partial<IdEnv>, fn: () => T | Promise<T>): Promise<T> {
  const previous = current;
  current = { now: custom.now ?? previous.now, random: custom.random ?? previous.random };
  try {
    return await fn();
  } finally {
    current = previous;
  }
}
