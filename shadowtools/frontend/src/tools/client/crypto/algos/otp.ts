/* HOTP (RFC 4226), TOTP (RFC 6238), Base32 (RFC 4648) and otpauth:// URIs. HMAC comes from the shared hash table. */
import { concat, fromHex, type Bytes } from "../core/bytes";
import { fail } from "../core/errors";
import { hmac } from "./hash";

const B32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
export function base32Encode(b: Uint8Array, pad = false): string {
  let bits = 0;
  let v = 0;
  let out = "";
  for (const x of b) {
    v = (v << 8) | x;
    bits += 8;
    while (bits >= 5) {
      out += B32[(v >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) out += B32[(v << (5 - bits)) & 31];
  return pad ? out + "=".repeat((8 - (out.length % 8)) % 8) : out;
}
export function base32Decode(s: string): Bytes {
  const encoded = s.replace(/[\s-]/g, "").toUpperCase();
  const t = encoded.replace(/=+$/, "");
  const remainder = t.length % 8;
  if (
    !t ||
    /[^A-Z2-7]/.test(t) ||
    ![0, 2, 4, 5, 7].includes(remainder) ||
    (encoded.length !== t.length && encoded.length - t.length !== (8 - remainder) % 8)
  )
    fail("badSecret");
  let bits = 0;
  let v = 0;
  const out: number[] = [];
  for (const ch of t) {
    v = (v << 5) | B32.indexOf(ch);
    bits += 5;
    if (bits >= 8) {
      out.push((v >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  if ((v & ((1 << bits) - 1)) !== 0) fail("badSecret");
  return Uint8Array.from(out) as Bytes;
}

export type OtpAlg = "sha1" | "sha256" | "sha512";
export async function hotp(secret: Uint8Array, counter: bigint, digits = 6, alg: OtpAlg = "sha1"): Promise<string> {
  if (counter < 0n || counter > 0xffffffffffffffffn) fail("badFormat", { what: "counter", reason: "outside uint64 range" });
  const msg = new Uint8Array(8);
  new DataView(msg.buffer).setBigUint64(0, counter);
  const mac = await hmac(alg, secret, msg);
  const o = mac[mac.length - 1] & 15;
  const bin = ((mac[o] & 0x7f) << 24) | (mac[o + 1] << 16) | (mac[o + 2] << 8) | mac[o + 3];
  return String(bin % 10 ** digits).padStart(digits, "0");
}
export const totpCounter = (unixSeconds: number, period = 30, t0 = 0): bigint => BigInt(Math.floor((unixSeconds - t0) / period));
export const totp = (secret: Uint8Array, unixSeconds: number, digits = 6, period = 30, alg: OtpAlg = "sha1") =>
  hotp(secret, totpCounter(unixSeconds, period), digits, alg);

/** Parses ISO 8601 or Unix seconds; blank means now. */
export function parseTime(raw: string): number {
  const t = raw.trim();
  if (!t) return Math.floor(Date.now() / 1000);
  if (/^\d+$/.test(t)) {
    const seconds = Number(t);
    if (!Number.isSafeInteger(seconds)) fail("noTime");
    return seconds;
  }
  const ms = Date.parse(t);
  if (Number.isNaN(ms) || ms < 0) fail("noTime");
  return Math.floor(ms / 1000);
}

export interface OtpUri {
  type: "totp" | "hotp";
  label: string;
  issuer?: string;
  secret: string;
  algorithm: string;
  digits: number;
  period?: number;
  counter?: number;
}
export function buildUri(u: OtpUri): string {
  base32Decode(u.secret);
  const label =
    u.issuer && !u.label.includes(":")
      ? `${encodeURIComponent(u.issuer)}:${encodeURIComponent(u.label)}`
      : encodeURIComponent(u.label).replace(/%3A/g, ":");
  const q = [
    `secret=${u.secret.replace(/[\s=-]/g, "").toUpperCase()}`,
    ...(u.issuer ? [`issuer=${encodeURIComponent(u.issuer)}`] : []),
    `algorithm=${u.algorithm.toUpperCase()}`,
    `digits=${u.digits}`,
    ...(u.type === "totp" ? [`period=${u.period ?? 30}`] : [`counter=${u.counter ?? 0}`]),
  ];
  return `otpauth://${u.type}/${label}?${q.join("&")}`;
}
export function parseUri(uri: string): OtpUri {
  const m = /^otpauth:\/\/(totp|hotp)\/([^?]*)\?(.*)$/i.exec(uri.trim());
  if (!m) fail("badFormat", { what: "otpauth URI", reason: "expected otpauth://totp/Label?secret=..." });
  const q = new URLSearchParams(m[3]);
  const secret = q.get("secret");
  if (!secret) fail("badFormat", { what: "otpauth URI", reason: "secret parameter missing" });
  const label = decodeURIComponent(m[2]);
  return {
    type: m[1].toLowerCase() as "totp" | "hotp",
    label,
    issuer: q.get("issuer") ?? (label.includes(":") ? label.split(":")[0] : undefined),
    secret,
    algorithm: (q.get("algorithm") ?? "SHA1").toUpperCase(),
    digits: Number(q.get("digits") ?? 6),
    ...(q.has("period") ? { period: Number(q.get("period")) } : m[1].toLowerCase() === "totp" ? { period: 30 } : {}),
    ...(q.has("counter") ? { counter: Number(q.get("counter")) } : {}),
  };
}
void concat;
void fromHex;
