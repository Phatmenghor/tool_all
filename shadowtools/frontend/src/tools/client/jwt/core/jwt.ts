/* Compact JWT/JWS parsing, building and verification. Decoding and verifying are separate functions on purpose. */
import { b64uDecode, b64uEncode, b64uEncodeText, checkText, strictUtf8, type Bytes } from "./bytes";
import { ERR, failErr, fail } from "./errors";
import { selectKey, parseKeys, type Jwk, type KeyReadOpts } from "./keys";
import { algInfo, isKnownAlg, keyProblem, signBytes, signingInput, verifyBytes, type VerifyResult } from "./sign";

export type JsonObject = Record<string, unknown>;
export const isObject = (v: unknown): v is JsonObject => typeof v === "object" && v !== null && !Array.isArray(v);

/** Parse JSON, reporting problems as bilingual errors. Duplicate member names are reported through `dupes`. */
export function parseJson(text: string, what: string): unknown {
  try {
    return JSON.parse(text);
  } catch (e) {
    return failErr("badJson", { what, reason: (e instanceof Error ? e.message : String(e)).slice(0, 120) });
  }
}
/** Finds JSON object member names that repeat inside the same object (JSON.parse silently keeps the last). */
export function duplicateMembers(text: string): string[] {
  const out: string[] = [];
  const stack: Set<string>[] = [];
  const re = /"((?:[^"\\]|\\.)*)"\s*:|[{}[\]]|"(?:[^"\\]|\\.)*"/g;
  const kinds: string[] = [];
  for (const m of text.matchAll(re)) {
    const t = m[0];
    if (t === "{") {
      stack.push(new Set());
      kinds.push("{");
    } else if (t === "[") kinds.push("[");
    else if (t === "}" || t === "]") {
      if (kinds.pop() === "{") stack.pop();
    } else if (m[1] !== undefined && kinds[kinds.length - 1] === "{") {
      const set = stack[stack.length - 1];
      if (set.has(m[1])) out.push(m[1]);
      set.add(m[1]);
    }
  }
  return [...new Set(out)];
}

export interface CompactParts {
  raw: string;
  parts: string[];
  header: JsonObject;
  headerText: string;
  /** the payload as parsed JSON when it is JSON, else null */
  payload: unknown;
  payloadText: string;
  payloadBytes: Bytes;
  signature: Bytes;
  signatureB64: string;
  signingInput: Bytes;
  /** a token with 2 parts and a trailing dot or empty signature part is "unsecured" */
  unsecured: boolean;
}

/** Removes a leading `Bearer ` and surrounding whitespace/quotes copied from headers or JSON. */
export function cleanToken(input: string): string {
  let t = checkText(input).trim();
  t = t
    .replace(/^authorization\s*:\s*/i, "")
    .replace(/^bearer\s+/i, "")
    .trim();
  if ((t.startsWith('"') && t.endsWith('"')) || (t.startsWith("'") && t.endsWith("'"))) t = t.slice(1, -1).trim();
  return t;
}

/** Splits and decodes a compact JWT/JWS without verifying anything. Throws bilingual errors for malformed input. */
export function parseCompact(input: string, o: { allowDetached?: boolean } = {}): CompactParts {
  const raw = cleanToken(input);
  if (/\s/.test(raw)) failErr("badB64", { what: "Token", reason: "contains whitespace inside" });
  const parts = raw.split(".");
  if (parts.length === 5)
    fail("IS_JWE", [
      "This is a JWE (five parts: encrypted), not a signed JWT. Use the JWE tools.",
      "នេះគឺជា JWE (ប្រាំផ្នែក៖ បានអ៊ិនគ្រីប) មិនមែន JWT ដែលបានចុះហត្ថលេខាទេ។ សូមប្រើឧបករណ៍ JWE។",
    ]);
  if (parts.length !== 3 || !parts[0]) failErr("notJwt", {}, "INVALID_JWT");
  const [h, p, s] = parts;
  if (!p && !o.allowDetached) failErr("notJwt", {}, "INVALID_JWT");
  const hb = b64uDecode(h, "Header");
  const headerText = strictUtf8(hb);
  if (headerText === null) failErr("badB64", { what: "Header", reason: "is not valid UTF-8" });
  const header = parseJson(headerText!, "The header");
  if (!isObject(header)) failErr("notObject", { what: "The header" });
  const payloadBytes = b64uDecode(p, "Payload");
  const payloadText = strictUtf8(payloadBytes) ?? "";
  let payload: unknown = null;
  try {
    payload = JSON.parse(payloadText);
  } catch {
    payload = null;
  }
  const signature = b64uDecode(s, "Signature");
  return {
    raw,
    parts,
    header: header as JsonObject,
    headerText: headerText!,
    payload,
    payloadText,
    payloadBytes,
    signature,
    signatureB64: s,
    signingInput: signingInput(h, p),
    unsecured: s === "",
  };
}

/** Builds a compact JWS: header and payload JSON are serialised exactly as given (no key reordering). */
export async function signCompact(
  header: JsonObject,
  payload: JsonObject | string,
  jwk: Jwk,
  o: { rawPayload?: boolean } = {},
): Promise<string> {
  const alg = String(header.alg);
  if (!isKnownAlg(alg)) failErr("badAlg", { alg: String(header.alg).slice(0, 40) });
  const h = b64uEncodeText(JSON.stringify(header));
  const p = b64uEncodeText(typeof payload === "string" || o.rawPayload ? String(payload) : JSON.stringify(payload));
  const sig = await signBytes(alg, jwk, signingInput(h, p));
  return `${h}.${p}.${b64uEncode(sig)}`;
}
/** An UNSECURED token (alg none). Only for tests and demonstrations: tools label it clearly. */
export function unsecuredCompact(header: JsonObject, payload: JsonObject | string): string {
  const h = b64uEncodeText(JSON.stringify({ ...header, alg: "none" }));
  return `${h}.${b64uEncodeText(typeof payload === "string" ? payload : JSON.stringify(payload))}.`;
}

export interface VerifyOptions {
  /** algorithms the caller accepts; the token header can never widen this list. Default: the algorithms that fit the key type */
  allowed?: string[];
  keyText: string;
  keyRead?: KeyReadOpts;
  kid?: string;
}
export interface VerifyOutcome {
  verified: boolean;
  alg: string;
  reason?: string;
  keySource: string;
  allowedAlgorithms?: string[];
  findings: { id: string; severity: "error" | "warn" | "info"; message: string }[];
}

const FIT: Record<string, string[]> = {
  oct: ["HS256", "HS384", "HS512"],
  RSA: ["RS256", "RS384", "RS512", "PS256", "PS384", "PS512"],
  EC: ["ES256", "ES384", "ES512", "ES256K"],
  OKP: ["EdDSA"],
};

/** Algorithms that fit a key and are sensible defaults for verification (never includes none). */
export function defaultAllowed(jwk: Jwk): string[] {
  if (jwk.kty === "EC") return FIT.EC.filter((a) => algInfo(a).crv === jwk.crv);
  return FIT[jwk.kty] ?? [];
}

/** Verifies a parsed compact token against a key using a caller-controlled allow-list. `alg: none` never verifies. */
export async function verifyCompact(t: CompactParts, v: VerifyOptions): Promise<VerifyOutcome> {
  const findings: VerifyOutcome["findings"] = [];
  const alg = typeof t.header.alg === "string" ? t.header.alg : "";
  const keys = parseKeys(v.keyText, v.keyRead);
  const kid = v.kid ?? (typeof t.header.kid === "string" && keys.length > 1 ? t.header.kid : undefined);
  const key = selectKey(keys, kid);
  const base = { alg, keySource: key.source, findings };
  if (alg.toLowerCase() === "none" || t.unsecured) {
    findings.push({ id: "alg-none", severity: "error", message: "Unsecured token (alg none or empty signature): it is never accepted." });
    return { ...base, verified: false, reason: "the token is unsecured" };
  }
  if (!isKnownAlg(alg)) {
    findings.push({
      id: "alg-unsupported",
      severity: "error",
      message: `Algorithm ${JSON.stringify(alg).slice(0, 40)} is not a supported JWS signature algorithm.`,
    });
    return { ...base, verified: false, reason: "unsupported algorithm" };
  }
  if (t.parts.length > 0 && (t.header.crit !== undefined || t.header.b64 === false)) {
    findings.push({
      id: "crit-unsupported",
      severity: "error",
      message: "Compact JWT verification requires a Base64URL payload and supports no critical extensions.",
    });
    return { ...base, verified: false, reason: "unsupported critical JWT header" };
  }
  const configured = v.allowed ?? defaultAllowed(key.jwk);
  const allowed = typeof key.jwk.alg === "string" ? configured.filter((candidate) => candidate === key.jwk.alg) : configured;
  const policy = { ...base, allowedAlgorithms: allowed };
  if (!allowed.includes(alg)) {
    const confusion = key.jwk.kty !== "oct" && alg.startsWith("HS");
    findings.push({
      id: confusion ? "alg-confusion" : "alg-not-allowed",
      severity: "error",
      message: confusion
        ? `The header asks for ${alg} (an HMAC) but the key is a ${key.jwk.kty} public key: this is the classic algorithm-confusion attack. The token is rejected.`
        : `The header alg ${alg} is not in the allowed list (${allowed.join(", ") || "empty"}). The token header never chooses the algorithm.`,
    });
    return { ...policy, verified: false, reason: "algorithm not allowed" };
  }
  const problem = keyProblem(alg, key.jwk, "verify");
  if (problem) {
    findings.push({ id: "key-mismatch", severity: "error", message: problem });
    return { ...policy, verified: false, reason: "key does not fit the algorithm" };
  }
  const r: VerifyResult = await verifyBytes(alg, key.jwk, t.signingInput, t.signature);
  return { ...policy, verified: r.valid, ...(r.reason ? { reason: r.reason } : {}) };
}

export { ERR };
