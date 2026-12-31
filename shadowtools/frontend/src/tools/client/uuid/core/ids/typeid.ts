/* TypeID (github.com/jetify-com/typeid, spec 0.3): `prefix_suffix` where the suffix is a UUIDv7 as 26 characters of lower case Crockford base32. */
import { baseToBig, bigToBase, bigToBytes, bytesToBig } from "../bytes";
import { fail } from "../errors";
import { formatUuid, inspectUuid } from "../uuid";
import { invalid } from "./common";

const ALPHABET = "0123456789abcdefghjkmnpqrstvwxyz";
export const TYPEID_PREFIX_RE = /^([a-z]([a-z_]{0,61}[a-z])?)?$/;
export const TYPEID_SUFFIX_RE = /^[0-7][0-9abcdefghjkmnpqrstvwxyz]{25}$/;

export const encodeSuffix = (uuid: Uint8Array): string => bigToBase(bytesToBig(uuid), ALPHABET, 26);

export function decodeSuffix(suffix: string): Uint8Array {
  if (!TYPEID_SUFFIX_RE.test(suffix)) invalid("TypeID");
  return bigToBytes(baseToBig(suffix, ALPHABET), 16);
}

export function typeidText(prefix: string, uuid: Uint8Array): string {
  if (!TYPEID_PREFIX_RE.test(prefix)) fail("invalidTypeIdPrefix");
  const suffix = encodeSuffix(uuid);
  return prefix ? `${prefix}_${suffix}` : suffix;
}

export function parseTypeId(s: string): { prefix: string; suffix: string; uuid: Uint8Array } {
  const at = s.lastIndexOf("_");
  const prefix = at < 0 ? "" : s.slice(0, at);
  if (at === 0 || !TYPEID_PREFIX_RE.test(prefix)) invalid("TypeID");
  const suffix = s.slice(at + 1);
  return { prefix, suffix, uuid: decodeSuffix(suffix) };
}

export function describeTypeId(s: string) {
  const { prefix, suffix, uuid } = parseTypeId(s);
  const info = inspectUuid(uuid);
  return { prefix, suffix, uuid: formatUuid(uuid), uuidVersion: info.version, timestampMs: info.timestampUnixMs ?? null };
}
