/* Shared "decode only" report used by the decoders, inspectors and viewers. It never claims anything about validity. */
import { isoUtc, humanDuration, REGISTERED_CLAIMS } from "./claims";
import { duplicateMembers, isObject, parseCompact, type CompactParts, type JsonObject } from "./jwt";
import { isKnownAlg, ALG_TABLE } from "./sign";
import { decodeOnly } from "./spec";

export interface DecodedClaimTime {
  value: number;
  utc: string | null;
  relative?: string;
}

/** Readable form of the time claims (iat, nbf, exp, auth_time, updated_at ...) relative to `now`. */
export function timeClaims(payload: unknown, now: number): Record<string, DecodedClaimTime> {
  const out: Record<string, DecodedClaimTime> = {};
  if (!isObject(payload)) return out;
  for (const k of ["iat", "nbf", "exp", "auth_time", "updated_at"]) {
    const v = payload[k];
    if (typeof v === "number" && Number.isFinite(v)) {
      const t: DecodedClaimTime = { value: v, utc: v > 1e11 ? null : isoUtc(v) };
      if (t.utc) t.relative = v >= now ? `in ${humanDuration(v - now)}` : `${humanDuration(now - v)} ago`;
      out[k] = t;
    }
  }
  return out;
}

export interface DecodeReport {
  verification: { performed: false; notice: string };
  structure: { parts: number; headerBytes: number; payloadBytes: number; signatureBytes: number; totalChars: number };
  header: JsonObject;
  payload: unknown;
  payloadIsJson: boolean;
  signature: { present: boolean; base64url: string; bytes: number; algorithm: string | null; algorithmKnown: boolean };
  times: Record<string, DecodedClaimTime>;
  registeredClaims: Record<string, string>;
  warnings: string[];
}

/** Decodes a compact token into a report. No signature or claim validation happens here, and the report says so. */
export function decodeReport(input: string | CompactParts, now: number): DecodeReport {
  const t = typeof input === "string" ? parseCompact(input) : input;
  const alg = typeof t.header.alg === "string" ? t.header.alg : null;
  const warnings: string[] = [];
  if (!alg) warnings.push("The header has no alg member (RFC 7515 requires it).");
  else if (alg.toLowerCase() === "none") warnings.push("alg is none: the token is unsigned and anyone can forge it. Never accept it.");
  else if (!isKnownAlg(alg)) warnings.push(`alg ${JSON.stringify(alg).slice(0, 40)} is not a supported JWS algorithm.`);
  if (t.unsecured && alg && alg.toLowerCase() !== "none") warnings.push("The signature part is empty but alg is not none.");
  if (t.payload === null || !isObject(t.payload))
    warnings.push("The payload is not a JSON object, so it is not a JWT claims set (it may be a plain JWS payload).");
  if ("crit" in t.header)
    warnings.push("The header has a crit member: a verifier must understand every listed extension or reject the token.");
  for (const k of ["jku", "x5u", "jwk"])
    if (k in t.header) warnings.push(`The header carries ${k}: never trust a key location or key embedded in the token itself.`);
  const dup = [...duplicateMembers(t.headerText), ...duplicateMembers(t.payloadText)];
  if (dup.length) warnings.push(`Duplicate member names in the JSON (${dup.join(", ")}): parsers disagree about which value wins.`);
  const registered: Record<string, string> = {};
  if (isObject(t.payload)) for (const k of Object.keys(REGISTERED_CLAIMS)) if (k in t.payload) registered[k] = REGISTERED_CLAIMS[k].type;
  return {
    verification: decodeOnly(),
    structure: {
      parts: t.parts.length,
      headerBytes: t.headerText.length,
      payloadBytes: t.payloadBytes.length,
      signatureBytes: t.signature.length,
      totalChars: t.raw.length,
    },
    header: t.header,
    payload: t.payload ?? t.payloadText,
    payloadIsJson: t.payload !== null,
    signature: {
      present: t.signature.length > 0,
      base64url: t.signatureB64,
      bytes: t.signature.length,
      algorithm: alg,
      algorithmKnown: alg !== null && alg in ALG_TABLE,
    },
    times: timeClaims(t.payload, now),
    registeredClaims: registered,
    warnings,
  };
}
