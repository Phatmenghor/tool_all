/* Distributed ID kinds for the shared registry (format detector, comparison, bulk tools): validate, generate, decode per scheme. */
import { env } from "../env";
import type { IdKind } from "../kinds";
import { Cuid2State, CuidState, decodeCuid, isCuid2 } from "./cuid";
import { PUSH_RE, PushIdState, decodePushId } from "./firebase";
import { FlakeState, LAYOUTS, splitFlake } from "./flake";
import { KSUID_RE, decodeKsuid, newKsuid } from "./ksuid";
import { nanoid, NANO_URL_RE } from "./nanoid";
import { OBJECTID_RE, ObjectIdState, decodeObjectId } from "./objectid";
import { TSID_RE, TsidState, tsidParts, tsidText } from "./tsid";
import { V7State } from "../uuid";
import { describeTypeId, parseTypeId, typeidText } from "./typeid";
import { ULID_RE, UlidState, decodeUlid } from "./ulid";
import { XID_RE, XidState, decodeXid } from "./xid";
import { randomBits } from "../bytes";

const tryOr = <T>(fn: () => T, fallback: T): T => {
  try {
    return fn();
  } catch {
    return fallback;
  }
};
const decimal63 = (s: string): bigint | null => (/^[1-9]\d{14,18}$/.test(s) && BigInt(s) < 1n << 63n ? BigInt(s) : null);
const flakeKind = (key: string, label: string, layoutKey: string, bits: number): IdKind => ({
  key,
  label,
  validate: (s) => decimal63(s) !== null,
  generate: () => new FlakeState(LAYOUTS[layoutKey], Number(randomBits(LAYOUTS[layoutKey].nodeBits))).next(env.now()).toString(),
  timestampMs: (s) => (decimal63(s) === null ? null : splitFlake(LAYOUTS[layoutKey], decimal63(s)!).timestampMs),
  entropyBits: bits,
});

export const DISTRIBUTED_KINDS: Record<string, IdKind> = {
  ulid: {
    key: "ulid",
    label: "ULID",
    validate: (s) => ULID_RE.test(s),
    generate: () => new UlidState().next(env.now()),
    normalize: (s) => s.toUpperCase(),
    timestampMs: (s) => tryOr(() => decodeUlid(s).timestampMs, null),
    entropyBits: 80,
  },
  nanoid: {
    key: "nanoid",
    label: "Nano ID (21 characters)",
    validate: (s) => s.length === 21 && NANO_URL_RE.test(s),
    generate: () => nanoid(),
    entropyBits: 126,
  },
  snowflake: flakeKind("snowflake", "Snowflake (Twitter layout, decimal)", "twitter", 22),
  sonyflake: flakeKind("sonyflake", "Sonyflake (decimal)", "sonyflake", 24),
  ksuid: {
    key: "ksuid",
    label: "KSUID",
    validate: (s) => KSUID_RE.test(s) && tryOr(() => !!decodeKsuid(s), false),
    generate: () => newKsuid(env.now()),
    timestampMs: (s) => tryOr(() => decodeKsuid(s).timestampMs, null),
    entropyBits: 128,
  },
  cuid: {
    key: "cuid",
    label: "CUID v1 (deprecated)",
    validate: (s) => decodeCuid(s) !== null,
    generate: () => new CuidState().next(env.now()),
    timestampMs: (s) => decodeCuid(s)?.timestampMs ?? null,
    entropyBits: 41,
  },
  cuid2: {
    key: "cuid2",
    label: "CUID2 (24 characters)",
    validate: (s) => isCuid2(s, 24, 24),
    generate: () => new Cuid2State().next(),
    entropyBits: 123,
  },
  xid: {
    key: "xid",
    label: "XID",
    validate: (s) => XID_RE.test(s) && tryOr(() => !!decodeXid(s), false),
    generate: () => new XidState().next(env.now()),
    timestampMs: (s) => tryOr(() => decodeXid(s).timestampMs, null),
    entropyBits: 64,
  },
  objectid: {
    key: "objectid",
    label: "MongoDB ObjectId",
    validate: (s) => OBJECTID_RE.test(s),
    generate: () => new ObjectIdState().next(env.now()),
    normalize: (s) => s.toLowerCase(),
    timestampMs: (s) => (OBJECTID_RE.test(s) ? decodeObjectId(s).timestampMs : null),
    entropyBits: 64,
  },
  typeid: {
    key: "typeid",
    label: "TypeID",
    validate: (s) => tryOr(() => !!parseTypeId(s), false),
    generate: () => typeidText("id", new V7State().next(env.now())),
    timestampMs: (s) => tryOr(() => describeTypeId(s).timestampMs, null),
    entropyBits: 74,
  },
  tsid: {
    key: "tsid",
    label: "TSID",
    validate: (s) => TSID_RE.test(s),
    generate: () => tsidText(new TsidState(Number(randomBits(10))).next(env.now())),
    normalize: (s) => s.toUpperCase(),
    timestampMs: (s) => tryOr(() => tsidParts(s).timestampMs, null),
    entropyBits: 22,
  },
  "firebase-push-id": {
    key: "firebase-push-id",
    label: "Firebase push ID",
    validate: (s) => PUSH_RE.test(s),
    generate: () => new PushIdState().next(env.now()),
    timestampMs: (s) => tryOr(() => decodePushId(s).timestampMs, null),
    entropyBits: 72,
  },
};
