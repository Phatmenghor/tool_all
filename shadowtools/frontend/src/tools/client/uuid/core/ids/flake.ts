/* Time + node + sequence layouts: Twitter Snowflake, Discord, Instagram, Sonyflake, plus Boundary flake (128 bit). */
import { bigToBase, bytesToBig, concat, bigToBytes, toHex, BASE62, randomBits } from "../bytes";
import { env } from "../env";
import { fail } from "../errors";
import { checkMs, iso } from "./common";

export const TWITTER_EPOCH = 1288834974657;
export const DISCORD_EPOCH = 1420070400000;
/** Epoch used by the example in Instagram's engineering post "Sharding & IDs at Instagram". */
export const INSTAGRAM_EPOCH = 1314220021721;
/** Sonyflake default start time: 2014-09-01T00:00:00Z. */
export const SONYFLAKE_EPOCH = 1409529600000;

export interface FlakeLayout {
  epoch: number;
  timeBits: number;
  /** Total node bits (datacenter + worker for Twitter and Discord). */
  nodeBits: number;
  seqBits: number;
  /** Milliseconds per time unit (1 for Twitter-style, 10 for Sonyflake). */
  unitMs: number;
  /** Sonyflake puts the sequence before the machine id. */
  seqFirst?: boolean;
}

export const LAYOUTS: Record<string, FlakeLayout> = {
  twitter: { epoch: TWITTER_EPOCH, timeBits: 41, nodeBits: 10, seqBits: 12, unitMs: 1 },
  discord: { epoch: DISCORD_EPOCH, timeBits: 42, nodeBits: 10, seqBits: 12, unitMs: 1 },
  instagram: { epoch: INSTAGRAM_EPOCH, timeBits: 41, nodeBits: 13, seqBits: 10, unitMs: 1 },
  sonyflake: { epoch: SONYFLAKE_EPOCH, timeBits: 39, nodeBits: 16, seqBits: 8, unitMs: 10, seqFirst: true },
};

export interface FlakeParts {
  timeUnits: bigint;
  timestampMs: number;
  node: number;
  sequence: number;
}

const maskOf = (bits: number) => (1n << BigInt(bits)) - 1n;

export function composeFlake(l: FlakeLayout, timeUnits: bigint, node: number, seq: number): bigint {
  if (timeUnits < 0n || timeUnits >> BigInt(l.timeBits) !== 0n) fail("valueTooLarge");
  if (node < 0 || BigInt(node) >> BigInt(l.nodeBits) !== 0n || seq < 0 || BigInt(seq) >> BigInt(l.seqBits) !== 0n) fail("invalidRange");
  const n = BigInt(node);
  const s = BigInt(seq);
  const low = l.seqFirst ? (s << BigInt(l.nodeBits)) | n : (n << BigInt(l.seqBits)) | s;
  return (timeUnits << BigInt(l.nodeBits + l.seqBits)) | low;
}

export function splitFlake(l: FlakeLayout, id: bigint): FlakeParts {
  const lowBits = l.nodeBits + l.seqBits;
  const units = id >> BigInt(lowBits);
  const low = id & maskOf(lowBits);
  const node = l.seqFirst ? low & maskOf(l.nodeBits) : low >> BigInt(l.seqBits);
  const seq = l.seqFirst ? low >> BigInt(l.nodeBits) : low & maskOf(l.seqBits);
  return { timeUnits: units, timestampMs: Number(units) * l.unitMs + l.epoch, node: Number(node), sequence: Number(seq) };
}

/** Generator: the time unit never moves backwards and a full sequence borrows the next unit (a logical clock, nothing waits). */
export class FlakeState {
  private last = -1;
  private seq = 0;
  constructor(
    readonly layout: FlakeLayout,
    readonly node: number,
  ) {
    if (node < 0 || BigInt(node) >> BigInt(layout.nodeBits) !== 0n) fail("invalidRange");
  }

  next(now = env.now()): bigint {
    const l = this.layout;
    let unit = Math.floor((checkMs(now) - l.epoch) / l.unitMs);
    if (unit < 0) fail("invalidRange");
    if (unit <= this.last) {
      unit = this.last;
      this.seq = (this.seq + 1) & Number(maskOf(l.seqBits));
      if (this.seq === 0) unit += 1;
    } else this.seq = 0;
    this.last = unit;
    return composeFlake(l, BigInt(unit), this.node, this.seq);
  }
}

/** Splits a Twitter/Discord style node into datacenter and worker with `workerBits` low bits. */
export const splitNode = (node: number, workerBits: number): { datacenterId: number; workerId: number } => ({
  datacenterId: node >> workerBits,
  workerId: node & ((1 << workerBits) - 1),
});

export const describeFlake = (l: FlakeLayout, id: bigint) => {
  const p = splitFlake(l, id);
  return { ...p, timeUnits: p.timeUnits.toString(), iso: iso(p.timestampMs) };
};

// ------------------------------------------------------------------------------------------------- Boundary flake
/** Boundary flake: 64-bit Unix milliseconds, 48-bit worker id, 16-bit sequence (128 bits). */
export class Flake128State {
  private last = -1;
  private seq = 0;
  constructor(readonly worker: bigint) {}

  next(now = env.now()): Uint8Array {
    let ms = checkMs(now);
    if (ms <= this.last) {
      ms = this.last;
      this.seq = (this.seq + 1) & 0xffff;
      if (this.seq === 0) ms += 1;
    } else this.seq = 0;
    this.last = ms;
    return concat(bigToBytes(BigInt(ms), 8), bigToBytes(this.worker, 6), bigToBytes(BigInt(this.seq), 2));
  }
}

export const flake128Text = (b: Uint8Array, format: "hex" | "base62"): string =>
  format === "hex" ? toHex(b) : bigToBase(bytesToBig(b), BASE62, 22);
export const randomWorker48 = (): bigint => randomBits(48);
