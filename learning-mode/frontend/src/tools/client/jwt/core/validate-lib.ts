/* Shared checks for the decode and validation groups: structure, header, payload and algorithm findings as {id,status,message}. */
import type { Opts } from "../../shared/opts";
import { b64uDecode, b64uProblem, MAX_TOKEN_CHARS, strictUtf8 } from "./bytes";
import { ck, verdictOf, type Check } from "./claims";
import { failErr } from "./errors";
import { duplicateMembers, isObject, type CompactParts, type JsonObject, type VerifyOutcome } from "./jwt";
import type { Jwk, KeyReadOpts } from "./keys";
import { ALG_TABLE, SIGNING_ALGS, isKnownAlg, keyProblem } from "./sign";

export const SECRET_ENCODINGS = ["utf8", "base64url", "base64", "hex"] as const;

/** Reads the shared key options (secret encoding). */
export const keyReadOf = (o: Opts): KeyReadOpts => ({ secretEncoding: o.choice("secretEncoding", SECRET_ENCODINGS, "utf8") });

/** Parses a comma-separated allow-list; `none` and unknown names are refused. */
export function allowedOf(o: Opts, name = "allowedAlgorithms"): string[] {
  const list = (o.str(name, "") ?? "")
    .split(/[\s,]+/)
    .map((s) => s.trim())
    .filter(Boolean);
  for (const a of list) if (!SIGNING_ALGS.includes(a)) failErr("badAlg", { alg: a.slice(0, 40) });
  return list;
}
export const listOf = (raw: string | null): string[] =>
  (raw ?? "")
    .split(/[\n,]+/)
    .map((s) => s.trim())
    .filter(Boolean);

/** Structure checks on raw text; never throws, so malformed tokens still produce a full report. */
export function structureChecks(input: string): { checks: Check[]; parts: string[] } {
  const checks: Check[] = [];
  if (input.length > MAX_TOKEN_CHARS)
    return { checks: [ck("size", "fail", `The input is longer than ${MAX_TOKEN_CHARS.toLocaleString("en-US")} characters.`)], parts: [] };
  if (input.includes("\u0000")) return { checks: [ck("nul", "fail", "The input contains a NUL character.")], parts: [] };
  let t = input.trim();
  if (!t) return { checks: [ck("empty", "fail", "The input is empty.")], parts: [] };
  if (/^authorization\s*:/i.test(t) || /^bearer\s+/i.test(t)) {
    t = t
      .replace(/^authorization\s*:\s*/i, "")
      .replace(/^bearer\s+/i, "")
      .trim();
    checks.push(ck("prefix", "info", "A Bearer / Authorization prefix was removed before checking."));
  }
  if (/\s/.test(t)) checks.push(ck("whitespace", "fail", "The token contains whitespace or line breaks inside it."));
  const parts = t.split(".");
  if (parts.length === 5) {
    checks.push(ck("parts", "fail", "Five parts: this is a JWE (encrypted token), not a signed JWT. Use the JWE tools."));
    return { checks, parts };
  }
  if (parts.length !== 3) {
    checks.push(ck("parts", "fail", `A compact JWT has exactly 3 dot-separated parts but this has ${parts.length}.`));
    return { checks, parts };
  }
  checks.push(ck("parts", "pass", "Three dot-separated parts (header.payload.signature)."));
  const names = ["header", "payload", "signature"];
  parts.forEach((p, i) => {
    if (!p && i < 2) checks.push(ck(`${names[i]}-empty`, i === 0 ? "fail" : "warn", `The ${names[i]} part is empty.`));
    const problem = b64uProblem(p);
    if (problem) checks.push(ck(`${names[i]}-base64url`, "fail", `The ${names[i]} is not strict Base64URL: ${problem}.`));
    else if (p) checks.push(ck(`${names[i]}-base64url`, "pass", `The ${names[i]} is valid Base64URL.`));
  });
  if (!b64uProblem(parts[0]) && parts[0]) {
    const text = strictUtf8(b64uDecode(parts[0]));
    let h: unknown;
    try {
      h = text === null ? undefined : JSON.parse(text);
    } catch {
      h = undefined;
    }
    checks.push(
      isObject(h)
        ? ck("header-json", "pass", "The header decodes to a JSON object.")
        : ck("header-json", "fail", "The header does not decode to a UTF-8 JSON object."),
    );
  }
  if (!b64uProblem(parts[1]) && parts[1]) {
    const text = strictUtf8(b64uDecode(parts[1]));
    let p: unknown;
    try {
      p = text === null ? undefined : JSON.parse(text);
    } catch {
      p = undefined;
    }
    checks.push(
      isObject(p)
        ? ck("payload-json", "pass", "The payload decodes to a JSON object (a claims set).")
        : ck("payload-json", "warn", "The payload is not a JSON object: fine for a plain JWS, but not a JWT claims set."),
    );
  }
  if (!parts[2])
    checks.push(ck("signature-empty", "warn", "The signature part is empty: an unsecured token. Never accept it as proof of anything."));
  if (t.length > 8192) checks.push(ck("size", "warn", `The token is ${t.length} characters; many servers reject headers over 8 KB.`));
  return { checks, parts };
}

const HEADER_REGISTERED = new Set([
  "alg",
  "jku",
  "jwk",
  "kid",
  "x5u",
  "x5c",
  "x5t",
  "x5t#S256",
  "typ",
  "cty",
  "crit",
  "enc",
  "zip",
  "epk",
  "apu",
  "apv",
  "iv",
  "tag",
  "p2s",
  "p2c",
]);

/** RFC 7515 header rules plus well-known hazards. */
export function headerChecks(header: JsonObject, headerText?: string): Check[] {
  const out: Check[] = [];
  const alg = header.alg;
  if (typeof alg !== "string" || !alg) out.push(ck("alg", "fail", "The header has no alg string (RFC 7515 4.1.1 requires it)."));
  else if (alg.toLowerCase() === "none") out.push(ck("alg", "fail", "alg is none: the token is unsigned and must be rejected by default."));
  else if (!isKnownAlg(alg))
    out.push(
      ck("alg", "fail", `alg ${JSON.stringify(alg).slice(0, 40)} is not a supported signature algorithm (names are case-sensitive).`),
    );
  else out.push(ck("alg", "pass", `alg ${alg} is a supported algorithm.`));
  if ("typ" in header) {
    if (typeof header.typ !== "string") out.push(ck("typ", "fail", "typ must be a string."));
    else if (header.typ.toUpperCase() === "JWT" || header.typ.toLowerCase() === "at+jwt")
      out.push(ck("typ", "pass", `typ is ${header.typ}.`));
    else out.push(ck("typ", "info", `typ is "${header.typ.slice(0, 40)}" (JWT or at+jwt is typical).`));
  } else out.push(ck("typ", "info", "No typ member (optional)."));
  if ("kid" in header)
    out.push(
      typeof header.kid === "string" && header.kid
        ? ck("kid", "pass", "kid is a non-empty string; use it only to look up a key you already trust.")
        : ck("kid", "fail", "kid must be a non-empty string."),
    );
  if ("crit" in header) {
    const c = header.crit;
    if (!Array.isArray(c) || c.length === 0 || !c.every((x) => typeof x === "string"))
      out.push(ck("crit", "fail", "crit must be a non-empty array of strings (RFC 7515 4.1.11)."));
    else {
      const bad = (c as string[]).filter((n) => HEADER_REGISTERED.has(n) || !(n in header));
      out.push(
        bad.length
          ? ck("crit", "fail", `crit lists names that are registered or missing from the header: ${bad.join(", ").slice(0, 80)}.`)
          : ck(
              "crit",
              "warn",
              `crit requires the verifier to understand: ${(c as string[]).join(", ").slice(0, 80)}. Reject the token if you do not.`,
            ),
      );
    }
  }
  for (const k of ["jku", "x5u"])
    if (k in header)
      out.push(
        ck(
          k,
          "warn",
          `${k} points to a key URL chosen by the token sender. Never fetch it blindly: allow-list the host (SSRF and key-injection risk).`,
        ),
      );
  if ("jwk" in header)
    out.push(ck("jwk", "warn", "An embedded jwk lets the sender supply the verification key. Never trust it; use keys you configured."));
  if ("x5c" in header)
    out.push(ck("x5c", "warn", "x5c embeds a certificate chain: only valid after you validate the chain against your own trust anchors."));
  if ("zip" in header) out.push(ck("zip", "fail", "zip is a JWE header; it must not appear in a JWS."));
  if ("enc" in header) out.push(ck("enc", "fail", "enc marks a JWE header, but this is meant to be a signed token."));
  if (headerText) {
    const d = duplicateMembers(headerText);
    if (d.length)
      out.push(
        ck(
          "duplicates",
          "fail",
          `Duplicate header member names (${d.join(", ").slice(0, 80)}): RFC 7515 4 forbids them and parsers disagree.`,
        ),
      );
  }
  const extra = Object.keys(header).filter((k) => !HEADER_REGISTERED.has(k));
  if (extra.length) out.push(ck("extra", "info", `Non-registered header members: ${extra.join(", ").slice(0, 100)}.`));
  return out;
}

/** Payload shape checks (types of registered claims). */
export function payloadChecks(payload: unknown, payloadText?: string): Check[] {
  if (!isObject(payload)) return [ck("payload-object", "fail", "The payload is not a JSON object, so it is not a JWT claims set.")];
  const out: Check[] = [];
  if (Object.keys(payload).length === 0) out.push(ck("empty", "warn", "The claims set is empty."));
  for (const k of ["iss", "sub", "jti"])
    if (k in payload && (typeof payload[k] !== "string" || payload[k] === ""))
      out.push(ck(`${k}-type`, "fail", `${k} must be a non-empty string.`));
  if ("aud" in payload) {
    const a = payload.aud;
    const ok = (typeof a === "string" && a) || (Array.isArray(a) && a.length > 0 && a.every((x) => typeof x === "string"));
    if (!ok) out.push(ck("aud-type", "fail", "aud must be a string or a non-empty array of strings."));
  }
  for (const k of ["exp", "nbf", "iat"]) {
    if (!(k in payload)) continue;
    const v = payload[k];
    if (typeof v !== "number" || !Number.isFinite(v))
      out.push(ck(`${k}-type`, "fail", `${k} must be a number of seconds since 1970 (NumericDate).`));
    else if (v > 1e11) out.push(ck(`${k}-millis`, "warn", `${k} looks like milliseconds; JWT uses seconds.`));
    else if (v < 0) out.push(ck(`${k}-negative`, "warn", `${k} is before 1970.`));
  }
  if (payloadText) {
    const d = duplicateMembers(payloadText);
    if (d.length)
      out.push(ck("duplicates", "fail", `Duplicate claim names (${d.join(", ").slice(0, 80)}): parsers disagree about which value wins.`));
  }
  if (!out.some((c) => c.status === "fail"))
    out.unshift(ck("payload-valid", "pass", "The payload is a JSON object and every registered claim has the right type."));
  return out;
}

/** Algorithm checks: allow-list, weak/none, key-type confusion. */
export function algorithmChecks(header: JsonObject, allowed: string[], jwk?: Jwk): Check[] {
  const alg = typeof header.alg === "string" ? header.alg : "";
  const out: Check[] = [];
  if (!alg) return [ck("alg", "fail", "The header has no alg.")];
  if (alg.toLowerCase() === "none") out.push(ck("none", "fail", "alg none: unsigned tokens are never acceptable."));
  else if (!isKnownAlg(alg)) out.push(ck("known", "fail", `alg ${JSON.stringify(alg).slice(0, 40)} is not a supported algorithm.`));
  else out.push(ck("known", "pass", `${alg} is a supported algorithm (${ALG_TABLE[alg].rfc}).`));
  if (allowed.length)
    out.push(
      allowed.includes(alg)
        ? ck("allowed", "pass", `${alg} is in your allow-list (${allowed.join(", ")}).`)
        : ck(
            "allowed",
            "fail",
            `${alg} is NOT in your allow-list (${allowed.join(", ")}). Reject the token: the header never chooses the algorithm.`,
          ),
    );
  else out.push(ck("allowed", "warn", "No allow-list was given. Always pin the algorithms your service accepts."));
  if (/^HS/.test(alg)) out.push(ck("family", "info", "HMAC: the same secret signs and verifies, so every verifier can also forge tokens."));
  if (/^RS/.test(alg))
    out.push(ck("family", "info", "RSASSA-PKCS1-v1_5: deterministic and widely supported; PS256 is the modern alternative."));
  if (jwk && isKnownAlg(alg)) {
    const p = keyProblem(alg, jwk, "verify");
    if (p)
      out.push(
        ck("key-fit", "fail", p + (alg.startsWith("HS") && jwk.kty !== "oct" ? " (algorithm confusion: HS* with a public key)." : ".")),
      );
    else out.push(ck("key-fit", "pass", `The key type (${jwk.kty}) fits ${alg}.`));
    if (typeof jwk.alg === "string" && jwk.alg !== alg)
      out.push(ck("jwk-alg", "warn", `The JWK declares alg ${jwk.alg} but the token uses ${alg}.`));
  }
  return out;
}

/** Turns a verification outcome into checks. */
export function verifyChecks(v: VerifyOutcome): Check[] {
  const out: Check[] = v.findings.map((f) =>
    ck(f.id, f.severity === "error" ? "fail" : f.severity === "warn" ? "warn" : "info", f.message),
  );
  out.push(
    v.verified
      ? ck("signature", "pass", `The ${v.alg} signature is valid for the supplied key.`)
      : ck("signature", "fail", `The signature is NOT valid${v.reason ? ": " + v.reason : ""}.`),
  );
  return out;
}

export function verdictReport<T extends Record<string, unknown>>(
  checks: Check[],
  extra: T,
): { verdict: string; summary: { fail: number; warn: number; pass: number } } & T {
  const v = verdictOf(checks);
  return { verdict: v.verdict, summary: { fail: v.fail, warn: v.warn, pass: v.pass }, ...extra };
}

export const verificationInfo = (v: VerifyOutcome) => ({
  performed: true,
  verified: v.verified,
  algorithm: v.alg,
  keySource: v.keySource,
  ...(v.reason ? { reason: v.reason } : {}),
});
export const notVerified = (why: string) => ({ performed: false, notice: why });

export const claimsOf = (t: CompactParts): unknown => t.payload;
