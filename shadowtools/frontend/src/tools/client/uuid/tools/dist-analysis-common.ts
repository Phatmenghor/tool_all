/* Shared helpers of the distributed ID analysis tools: line handling, validator and decoder reports, flake layout options. */
import type { Opts } from "../../shared/opts";
import { ClientToolError } from "../../shared/report";
import { lines } from "../core/bytes";
import { LIMITS, fail } from "../core/errors";
import { iso, parseUnsigned } from "../core/ids/common";
import { LAYOUTS, splitFlake, splitNode, type FlakeLayout } from "../core/ids/flake";
import { dcBitsO, epochO, layoutO, seqBitsO, workerBitsO } from "../core/ids/options";
import type { IdOption } from "../core/spec";

export const WELL_FORMED_NOTE =
  "Well-formed only: the check cannot tell whether the value was ever issued, and a generated value is not officially assigned.";

/** Non-empty trimmed lines, capped in count and length. */
export function inputLines(text: string): string[] {
  const rows = lines(text);
  if (rows.length === 0) fail("emptyInput");
  if (rows.length > LIMITS.maxItems) fail("countOutOfRange", { max: LIMITS.maxItems });
  return rows;
}

const messageOf = (e: unknown): string => (e instanceof ClientToolError ? e.message : "invalid");
const checked = (row: string) => {
  if (row.length > LIMITS.maxLine) fail("inputTooLarge", { limit: LIMITS.maxLine });
  return row;
};

/** Validator report: every line is checked on its own and an invalid line never stops the run. */
export function validateReport(text: string, kind: string, check: (value: string) => Record<string, unknown> | void) {
  const items = inputLines(text).map((value) => {
    try {
      return { value, valid: true, ...(check(checked(value)) ?? {}) };
    } catch (e) {
      return { value, valid: false, reason: messageOf(e) };
    }
  });
  const valid = items.filter((i) => i.valid).length;
  return { kind, total: items.length, valid, invalid: items.length - valid, items, note: WELL_FORMED_NOTE };
}

/** Decoder report: invalid input is an error (a decoder needs a well-formed value). One line returns the object, several return a list. */
export function decodeReport(text: string, decode: (value: string) => Record<string, unknown>) {
  const items = inputLines(text).map((value) => ({ value, ...decode(checked(value)) }));
  return items.length === 1 ? items[0] : { count: items.length, items };
}

export const timeFields = (ms: number) => ({ timestampMs: ms, unixSeconds: Math.floor(ms / 1000), iso: iso(ms) });

// ------------------------------------------------------------------------------------------------- snowflake layouts
export const flakeOpts: IdOption[] = [
  layoutO(["twitter", "discord", "instagram", "custom"], "twitter"),
  epochO,
  dcBitsO,
  workerBitsO,
  seqBitsO,
];

export interface FlakeSetup {
  layout: FlakeLayout;
  key: string;
  workerBits: number;
  idBits: number;
}

export function flakeSetup(o: Opts): FlakeSetup {
  const key = o.choice("layout", ["twitter", "discord", "instagram", "custom"] as const, "twitter");
  if (key !== "custom") return { layout: LAYOUTS[key], key, workerBits: key === "instagram" ? 0 : 5, idBits: key === "discord" ? 64 : 63 };
  const epoch = o.int("epoch", null, 0);
  if (epoch === null) fail("invalidRange");
  const workerBits = o.int("workerBits", 5, 0, 20);
  const nodeBits = o.int("datacenterBits", 5, 0, 20) + workerBits;
  const seqBits = o.int("sequenceBits", 12, 0, 24);
  return {
    layout: { epoch: epoch as number, timeBits: 64 - nodeBits - seqBits, nodeBits, seqBits, unitMs: 1 },
    key,
    workerBits,
    idBits: 64,
  };
}

export function decodeFlake(raw: string, s: FlakeSetup) {
  const id = parseUnsigned(raw, s.idBits);
  const p = splitFlake(s.layout, id);
  const node = s.workerBits === 0 ? { shardId: p.node } : splitNode(p.node, s.workerBits);
  return {
    id: id.toString(),
    binary: id.toString(2).padStart(64, "0"),
    layout: s.key,
    epoch: s.layout.epoch,
    ...timeFields(p.timestampMs),
    ...node,
    node: p.node,
    sequence: p.sequence,
    note: WELL_FORMED_NOTE,
  };
}
