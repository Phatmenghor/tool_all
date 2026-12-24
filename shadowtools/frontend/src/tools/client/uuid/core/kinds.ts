/* Registry of identifier kinds shared by bulk tools, the format detector and comparison tools: one validate/generate/decode per kind. */
import { env } from "./env";
import { DISTRIBUTED_KINDS } from "./ids/kinds";
import { buildV4, inspectUuid, parseUuid, V7State, isUuid, formatUuid } from "./uuid";

export interface IdKind {
  key: string;
  label: string;
  /** True when the text is a well-formed value of this kind (syntax only, never a claim of registration or uniqueness). */
  validate(s: string): boolean;
  /** Generates one value with the active env (secure randomness). */
  generate(): string;
  /** Canonical text form, when the kind has one. */
  normalize?(s: string): string;
  /** Embedded creation time in Unix milliseconds, when the kind embeds one. */
  timestampMs?(s: string): number | null;
  /** Random bits per value, for collision estimates. */
  entropyBits: number;
}

const v7 = new V7State();
export const UUID_KINDS: Record<string, IdKind> = {
  uuid: {
    key: "uuid",
    label: "UUID (any version)",
    validate: isUuid,
    generate: () => formatUuid(buildV4()),
    normalize: (s) => formatUuid(parseUuid(s).bytes),
    timestampMs: (s) => inspectUuid(parseUuid(s).bytes).timestampUnixMs ?? null,
    entropyBits: 122,
  },
  "uuid-v4": {
    key: "uuid-v4",
    label: "UUID v4",
    validate: (s) => isUuid(s) && inspectUuid(parseUuid(s).bytes).version === 4,
    generate: () => formatUuid(buildV4()),
    normalize: (s) => formatUuid(parseUuid(s).bytes),
    entropyBits: 122,
  },
  "uuid-v7": {
    key: "uuid-v7",
    label: "UUID v7",
    validate: (s) => isUuid(s) && inspectUuid(parseUuid(s).bytes).version === 7,
    generate: () => formatUuid(v7.next(env.now())),
    normalize: (s) => formatUuid(parseUuid(s).bytes),
    timestampMs: (s) => inspectUuid(parseUuid(s).bytes).timestampUnixMs ?? null,
    entropyBits: 74,
  },
};

/** Every kind: UUIDs here, the distributed kinds (ULID, Nano ID, Snowflake, KSUID, CUID, XID, ObjectId, TypeID, TSID, ...) from ids/kinds. */
export const ID_KINDS: Record<string, IdKind> = { ...UUID_KINDS, ...DISTRIBUTED_KINDS };
export const KIND_KEYS = Object.keys(ID_KINDS);
