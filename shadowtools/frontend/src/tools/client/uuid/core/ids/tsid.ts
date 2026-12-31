/* TSID (github.com/f4b6a3/tsid-creator): 42-bit milliseconds since 2020-01-01T00:00:00Z, then 22 bits of node and counter, 13 Crockford characters. */
import { CROCKFORD, baseToBig, bigToBase, randomBits } from "../bytes";
import { env } from "../env";
import { fail } from "../errors";
import { checkMs, invalid } from "./common";

export const TSID_EPOCH = 1_577_836_800_000;
export const TSID_RE = /^[0-9A-F][0-9A-HJKMNP-TV-Z]{12}$/i;
export const TSID_DEFAULT_NODE_BITS = 10;

export const tsidText = (id: bigint): string => bigToBase(id, CROCKFORD, 13);

export function tsidParts(raw: string, nodeBits = TSID_DEFAULT_NODE_BITS) {
  if (!TSID_RE.test(raw)) invalid("TSID");
  const id = baseToBig(raw.toUpperCase(), CROCKFORD);
  const counterBits = 22 - nodeBits;
  const timeOffset = Number(id >> 22n);
  return {
    id,
    timestampMs: timeOffset + TSID_EPOCH,
    node: Number((id >> BigInt(counterBits)) & ((1n << BigInt(nodeBits)) - 1n)),
    counter: Number(id & ((1n << BigInt(counterBits)) - 1n)),
  };
}

/** Counter starts at a random value and, like the reference, borrows the next millisecond when it wraps. */
export class TsidState {
  private last = -1;
  private counter: number;
  private readonly counterBits: number;

  constructor(
    readonly node: number,
    readonly nodeBits = TSID_DEFAULT_NODE_BITS,
  ) {
    if (!Number.isInteger(nodeBits) || nodeBits < 0 || nodeBits > 20 || !Number.isInteger(node) || node < 0 || node >= 2 ** nodeBits)
      fail("invalidRange");
    this.counterBits = 22 - nodeBits;
    this.counter = Number(randomBits(this.counterBits));
  }

  next(now = env.now()): bigint {
    let ms = checkMs(now) - TSID_EPOCH;
    if (ms < 0 || ms >= 2 ** 42) fail("invalidRange");
    if (ms <= this.last) {
      ms = this.last;
      this.counter = (this.counter + 1) % 2 ** this.counterBits;
      if (this.counter === 0) ms += 1;
    }
    this.last = ms;
    return (BigInt(ms) << 22n) | (BigInt(this.node) << BigInt(this.counterBits)) | BigInt(this.counter);
  }
}
