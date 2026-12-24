/* JWS (RFC 7515) in all three serializations, detached payloads (Appendix F), unencoded payloads (RFC 7797) and multi-signature helpers. */
import { b64uDecode, b64uEncode, b64uEncodeText, checkText, concat, fromHex, strictUtf8, toHex, utf8, type Bytes } from "./bytes";
import { ERR, fail, failErr } from "./errors";
import { isObject, parseJson, verifyCompact, type CompactParts, type JsonObject, type VerifyOutcome } from "./jwt";
import type { Jwk } from "./keys";
import { isKnownAlg, signBytes } from "./sign";

export type JwsForm = "compact" | "flattened" | "general";
export const MAX_SIGNATURES = 20;

export interface JwsSig {
  protectedB64: string;
  protectedHeader: JsonObject | null;
  unprotected?: JsonObject;
  signatureB64: string;
}
export interface JwsDoc {
  form: JwsForm;
  /** the payload member as serialized: Base64URL text, or the raw text when b64 is false; null when detached */
  payload: string | null;
  signatures: JwsSig[];
  /** JSON members this tool does not know (kept for the report, never trusted) */
  extraMembers: string[];
}

const BAD = (what: string, reason: string): never => failErr("badOption", { name: what, reason });
const DETACH_NEEDS: [string, string] = [
  "This JWS has a detached payload. Provide the payload in the payload option.",
  "JWS នេះមាន payload ដាច់ដោយឡែក។ សូមផ្តល់ payload ក្នុងជម្រើស payload។",
];

function protectedOf(b64: string): JsonObject {
  const bytes = b64uDecode(b64, "Protected header");
  const text = strictUtf8(bytes);
  if (text === null) failErr("badB64", { what: "Protected header", reason: "is not valid UTF-8" });
  const v = parseJson(text as string, "The protected header");
  if (!isObject(v)) failErr("notObject", { what: "The protected header" });
  return v as JsonObject;
}

function sigFromJson(o: unknown, where: string): JwsSig {
  if (!isObject(o)) return BAD(where, "must be an object");
  const prot = o.protected;
  if (prot !== undefined && typeof prot !== "string") BAD(`${where}.protected`, "must be a Base64URL string");
  const header = o.header;
  if (header !== undefined && !isObject(header)) BAD(`${where}.header`, "must be an object");
  if (typeof o.signature !== "string") BAD(`${where}.signature`, "must be a Base64URL string");
  const protectedB64 = (prot as string | undefined) ?? "";
  const protectedHeader = protectedB64 ? protectedOf(protectedB64) : null;
  if (!protectedHeader && !header) BAD(where, "needs a protected or an unprotected header");
  b64uDecode(o.signature as string, "Signature");
  if (protectedHeader && header) {
    const dup = Object.keys(protectedHeader).filter((k) => k in (header as JsonObject));
    if (dup.length) BAD(where, `header parameter names must be disjoint between protected and unprotected (${dup.join(", ")})`);
  }
  return { protectedB64, protectedHeader, unprotected: header as JsonObject | undefined, signatureB64: o.signature as string };
}

/** Parses a compact JWS or a flattened/general JSON JWS. Nothing is verified. */
export function parseJws(input: string): JwsDoc {
  const t = checkText(input).trim();
  if (t.startsWith("{")) {
    const o = parseJson(t, "The JWS JSON");
    if (!isObject(o)) return BAD("jws", "must be a JSON object");
    const extra = Object.keys(o).filter((k) => !["payload", "signatures", "protected", "header", "signature"].includes(k));
    let payload: string | null = null;
    if (o.payload !== undefined) {
      if (typeof o.payload !== "string") BAD("payload", "must be a string");
      payload = o.payload as string;
    }
    if ("signatures" in o) {
      if ("signature" in o || "protected" in o || "header" in o) BAD("jws", "mixes general (signatures) and flattened members");
      if (!Array.isArray(o.signatures) || o.signatures.length === 0 || o.signatures.length > MAX_SIGNATURES)
        BAD("signatures", `must be an array of 1 to ${MAX_SIGNATURES} entries`);
      return {
        form: "general",
        payload,
        extraMembers: extra,
        signatures: (o.signatures as unknown[]).map((s, i) => sigFromJson(s, `signatures[${i}]`)),
      };
    }
    return { form: "flattened", payload, extraMembers: extra, signatures: [sigFromJson(o, "jws")] };
  }
  const parts = t.replace(/^bearer\s+/i, "").split(".");
  if (parts.length !== 3 || !parts[0]) return failErr("notJwt", {}, "INVALID_JWS");
  const protectedHeader = protectedOf(parts[0]);
  b64uDecode(parts[2], "Signature");
  const detached = parts[1] === "";
  if (!detached && protectedHeader.b64 !== false) b64uDecode(parts[1], "Payload");
  return {
    form: "compact",
    payload: detached ? null : parts[1],
    extraMembers: [],
    signatures: [{ protectedB64: parts[0], protectedHeader, signatureB64: parts[2] }],
  };
}

export const effectiveHeader = (s: JwsSig): JsonObject => ({ ...(s.unprotected ?? {}), ...(s.protectedHeader ?? {}) });
/** RFC 7797: b64 false means the payload is signed as raw bytes. */
export const isUnencoded = (s: JwsSig): boolean => s.protectedHeader?.b64 === false;

/** RFC 7797 6: b64 must be in crit and protected; all signatures must agree. Returns problems. */
export function structureProblems(d: JwsDoc): string[] {
  const out: string[] = [];
  const modes = new Set(d.signatures.map(isUnencoded));
  if (modes.size > 1) out.push("Signatures disagree on b64: RFC 7797 requires every signature of one JWS to use the same value.");
  for (const [i, s] of d.signatures.entries()) {
    if (s.unprotected && "b64" in s.unprotected) out.push(`signatures[${i}]: b64 must be in the protected header.`);
    if (isUnencoded(s)) {
      const crit = s.protectedHeader?.crit;
      if (!Array.isArray(crit) || !crit.includes("b64"))
        out.push(`signatures[${i}]: b64 false requires "b64" in the crit list (RFC 7797 6).`);
    }
    const crit = s.protectedHeader?.crit;
    if (crit !== undefined && (!Array.isArray(crit) || crit.length === 0 || crit.some((c) => typeof c !== "string")))
      out.push(`signatures[${i}]: crit must be a non-empty array of strings.`);
    if (s.unprotected && "crit" in s.unprotected) out.push(`signatures[${i}]: crit must be in the protected header.`);
  }
  return out;
}

/** Payload bytes as signed. `detachedBytes` supplies a detached payload. */
export function payloadBytesOf(d: JwsDoc, detached?: Bytes): Bytes {
  const unenc = isUnencoded(d.signatures[0]);
  if (d.payload === null) {
    if (!detached) return fail("DETACHED", DETACH_NEEDS);
    return detached;
  }
  return unenc ? utf8(d.payload) : b64uDecode(d.payload, "Payload");
}

/** Signing input for one signature: ASCII(protected . payloadMember), where the payload is Base64URL unless b64 is false. */
export function jwsSigningInput(protectedB64: string, payload: Bytes, unencoded: boolean): Bytes {
  return unencoded ? concat(utf8(protectedB64 + "."), payload) : utf8(`${protectedB64}.${b64uEncode(payload)}`);
}

export interface SignerSpec {
  alg: string;
  jwk: Jwk;
  /** extra protected header members (alg is forced) */
  protectedExtra?: JsonObject;
  /** unprotected header members */
  unprotected?: JsonObject;
}

export interface BuildOptions {
  payload: Bytes;
  signers: SignerSpec[];
  /** RFC 7797 */
  unencoded?: boolean;
  /** serialization of the result */
  form: JwsForm;
  detached?: boolean;
}

/** Signs and assembles. Returns a string for compact, else a JSON object. Unencoded payloads are refused in compact form when they contain a dot. */
export async function buildJws(b: BuildOptions): Promise<{ jws: string | JsonObject; doc: JwsDoc }> {
  if (!b.signers.length || b.signers.length > MAX_SIGNATURES)
    failErr("badOption", { name: "signers", reason: `use 1 to ${MAX_SIGNATURES} signers` });
  if (b.form === "compact" && (b.signers.length !== 1 || b.signers[0].unprotected))
    failErr("badOption", { name: "serialization", reason: "compact needs exactly one signer and no unprotected header" });
  let unencText = "";
  if (b.unencoded) {
    const t = strictUtf8(b.payload);
    if (t === null) failErr("badOption", { name: "payload", reason: "an unencoded payload must be valid UTF-8 text" });
    unencText = t as string;
    if (!b.detached && b.form === "compact" && unencText.includes("."))
      failErr("badOption", { name: "payload", reason: "an unencoded payload containing '.' cannot be in compact form unless detached" });
    if (!b.detached && /[\u0000-\u001f]/.test(unencText) && b.form !== "compact")
      failErr("badOption", { name: "payload", reason: "control characters in an unencoded JSON payload are not safe" });
  }
  const sigs: JwsSig[] = [];
  for (const s of b.signers) {
    if (!isKnownAlg(s.alg)) failErr("badAlg", { alg: String(s.alg).slice(0, 40) });
    const protectedHeader: JsonObject = { alg: s.alg, ...(s.protectedExtra ?? {}) };
    protectedHeader.alg = s.alg;
    if (b.unencoded) {
      protectedHeader.b64 = false;
      const crit = Array.isArray(protectedHeader.crit) ? (protectedHeader.crit as string[]) : [];
      protectedHeader.crit = crit.includes("b64") ? crit : [...crit, "b64"];
    }
    if (s.unprotected) {
      const dup = Object.keys(protectedHeader).filter((k) => k in s.unprotected!);
      if (dup.length) failErr("badOption", { name: "header", reason: `members ${dup.join(", ")} appear in both headers` });
    }
    const protectedB64 = b64uEncodeText(JSON.stringify(protectedHeader));
    const sig = await signBytes(s.alg, s.jwk, jwsSigningInput(protectedB64, b.payload, !!b.unencoded));
    sigs.push({ protectedB64, protectedHeader, unprotected: s.unprotected, signatureB64: b64uEncode(sig) });
  }
  const payload = b.detached ? null : b.unencoded ? unencText : b64uEncode(b.payload);
  const doc: JwsDoc = { form: b.form, payload, signatures: sigs, extraMembers: [] };
  return { jws: serializeJws(doc, b.form), doc };
}

const sigJson = (s: JwsSig): JsonObject => ({
  ...(s.protectedB64 ? { protected: s.protectedB64 } : {}),
  ...(s.unprotected ? { header: s.unprotected } : {}),
  signature: s.signatureB64,
});

/** Writes a doc in the chosen serialization. Throws when compact would lose information. */
export function serializeJws(d: JwsDoc, form: JwsForm): string | JsonObject {
  if (form === "compact") {
    if (d.signatures.length !== 1)
      return failErr("badOption", { name: "serialization", reason: "compact serialization carries exactly one signature" });
    const s = d.signatures[0];
    if (s.unprotected)
      return failErr("badOption", { name: "serialization", reason: "compact serialization cannot carry an unprotected header" });
    return `${s.protectedB64}.${d.payload ?? ""}.${s.signatureB64}`;
  }
  const payload = d.payload === null ? {} : { payload: d.payload };
  if (form === "flattened") {
    if (d.signatures.length !== 1)
      return failErr("badOption", { name: "serialization", reason: "flattened serialization carries exactly one signature" });
    return { ...payload, ...sigJson(d.signatures[0]) };
  }
  return { ...payload, signatures: d.signatures.map(sigJson) };
}

/** Verifies signature `i` of a document with the secure defaults of `verifyCompact`. */
export async function verifyJwsSignature(
  d: JwsDoc,
  i: number,
  v: { keyText: string; allowed?: string[]; kid?: string; detached?: Bytes; secretEncoding?: "utf8" | "base64url" | "base64" | "hex" },
): Promise<VerifyOutcome> {
  const s = d.signatures[i];
  const header = effectiveHeader(s);
  const unenc = isUnencoded(s);
  const payload = payloadBytesOf(d, v.detached);
  const findings: VerifyOutcome["findings"] = [];
  const crit = s.protectedHeader?.crit;
  if (Array.isArray(crit)) {
    const unknown = crit.filter((c) => c !== "b64");
    if (unknown.length) {
      findings.push({
        id: "crit-unsupported",
        severity: "error",
        message: `The header requires extensions this verifier does not understand (${unknown.join(", ").slice(0, 80)}): RFC 7515 4.1.11 says the JWS must be rejected.`,
      });
      return { verified: false, alg: String(header.alg ?? ""), reason: "unsupported crit extension", keySource: "n/a", findings };
    }
  }
  const sig = b64uDecode(s.signatureB64, "Signature");
  const parts: CompactParts = {
    raw: "",
    parts: [],
    header,
    headerText: JSON.stringify(header),
    payload: null,
    payloadText: "",
    payloadBytes: payload,
    signature: sig,
    signatureB64: s.signatureB64,
    signingInput: jwsSigningInput(s.protectedB64, payload, unenc),
    unsecured: sig.length === 0,
  };
  const r = await verifyCompact(parts, {
    keyText: v.keyText,
    allowed: v.allowed,
    kid: v.kid,
    keyRead: { secretEncoding: v.secretEncoding },
  });
  return { ...r, findings: [...findings, ...r.findings] };
}

/** Reads payload text under a format: utf8 text, base64url or hex. */
export function readPayload(text: string, format: string): Bytes {
  if (text === "") return failErr("empty");
  if (format === "base64url") return b64uDecode(text.trim(), "Payload");
  if (format === "hex") {
    const b = fromHex(text);
    return b && b.length ? b : failErr("badOption", { name: "payload", reason: "not valid hexadecimal" });
  }
  if (text.includes("\u0000")) failErr("badOption", { name: "payload", reason: "contains a NUL character" });
  return utf8(text);
}

/** Describes payload bytes without claiming anything about trust. */
export function describePayload(bytes: Bytes): Record<string, unknown> {
  const text = strictUtf8(bytes);
  let json: unknown = undefined;
  if (text !== null) {
    try {
      json = JSON.parse(text);
    } catch {
      json = undefined;
    }
  }
  return {
    bytes: bytes.length,
    kind: text === null ? "binary" : json !== undefined ? "json" : "text",
    ...(text !== null ? { text: text.length > 20000 ? text.slice(0, 20000) + "..." : text } : {}),
    ...(json !== undefined ? { json } : {}),
    hex: toHex(bytes.subarray(0, 256)) + (bytes.length > 256 ? "..." : ""),
    base64url: b64uEncode(bytes.subarray(0, 768)) + (bytes.length > 768 ? "..." : ""),
  };
}

export { ERR };
