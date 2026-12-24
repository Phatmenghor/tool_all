/* Static security analysis of tokens, keys and settings. Findings never echo secrets or claim values; analysis reads claims without verifying anything. */
import { b64uDecode, type Bytes } from "./bytes";
import { humanDuration } from "./claims";
import { isObject, parseCompact, type CompactParts, type JsonObject } from "./jwt";
import { describeJwk, parseKeys, type ParsedKey } from "./keys";
import { ALG_TABLE } from "./sign";

export type Sev = "critical" | "high" | "medium" | "low" | "info";
export interface Finding {
  id: string;
  severity: Sev;
  message: string;
  fix: string;
}
export const fd = (id: string, severity: Sev, message: string, fix: string): Finding => ({ id, severity, message, fix });
const WEIGHT: Record<Sev, number> = { critical: 40, high: 20, medium: 8, low: 3, info: 0 };

/** 0-100 score: 100 minus weighted findings. */
export function scoreOf(findings: Finding[]): number {
  return Math.max(0, 100 - findings.reduce((n, f) => n + WEIGHT[f.severity], 0));
}
export function summarize(findings: Finding[]) {
  const counts: Record<Sev, number> = { critical: 0, high: 0, medium: 0, low: 0, info: 0 };
  for (const f of findings) counts[f.severity]++;
  const worst = (["critical", "high", "medium", "low"] as Sev[]).find((s) => counts[s]) ?? "none";
  return { score: scoreOf(findings), worst, counts };
}
export const SCOPE_NOTE =
  "Static analysis of what the token and settings contain. The signature was NOT verified, so every value could be forged: use a verifier to establish trust.";

// ------------------------------------------------------------------------------------------ algorithm and key
export function algFindings(t: CompactParts): Finding[] {
  const out: Finding[] = [];
  const alg = t.header.alg;
  if (typeof alg !== "string" || !alg) {
    out.push(fd("alg-missing", "high", "The header has no alg member.", "Reject tokens without a string alg; RFC 7515 requires it."));
    return out;
  }
  if (alg.toLowerCase() === "none")
    out.push(
      fd(
        "alg-none",
        "critical",
        "alg is none: the token is unsigned and anyone can forge it.",
        "Never accept none. Configure an explicit allow-list of signing algorithms.",
      ),
    );
  else if (alg !== alg.trim() || (alg.toLowerCase() === "none") !== (alg === "none"))
    out.push(
      fd(
        "alg-odd",
        "high",
        "alg has unusual spelling or whitespace, a known filter-bypass trick.",
        "Compare alg as an exact string against your allow-list.",
      ),
    );
  else if (!(alg in ALG_TABLE))
    out.push(
      fd(
        "alg-unknown",
        "medium",
        `alg ${JSON.stringify(alg).slice(0, 40)} is not a supported JWS algorithm.`,
        "Reject it: accept only algorithms you configured.",
      ),
    );
  else {
    if (alg.startsWith("HS"))
      out.push(
        fd(
          "alg-hmac",
          "low",
          `${alg} is a shared-secret MAC: every verifier can also forge tokens.`,
          "Use RS/PS/ES/EdDSA when several services verify tokens; keep HS secrets 256 bits or longer.",
        ),
      );
    if (alg.startsWith("RS"))
      out.push(
        fd(
          "alg-rs",
          "info",
          `${alg} uses RSA PKCS#1 v1.5, which is acceptable but PS256 or ES256 are preferred for new systems.`,
          "Prefer ES256 or EdDSA for new designs.",
        ),
      );
  }
  if (t.unsecured && alg !== "none")
    out.push(fd("sig-empty", "high", "The signature part is empty but alg is not none.", "Reject tokens with an empty signature."));
  return out;
}

const WEAK_SECRETS = new Set(
  "secret,password,changeme,change-me,jwt,jwtsecret,jwt-secret,your-256-bit-secret,your-secret-key,mysecret,my-secret,supersecret,super-secret,123456,12345678,qwerty,admin,test,default,key,token,s3cr3t,secretkey,secret-key".split(
    ",",
  ),
);
function entropyBits(b: Uint8Array): number {
  const counts = new Map<number, number>();
  for (const x of b) counts.set(x, (counts.get(x) ?? 0) + 1);
  let h = 0;
  for (const c of counts.values()) h -= (c / b.length) * Math.log2(c / b.length);
  return h * b.length;
}
/** Findings about an HMAC secret from its raw bytes and (optional) original text. The secret itself is never echoed. */
export function secretFindings(raw: Bytes, text?: string, minBits = 256): { findings: Finding[]; facts: Record<string, unknown> } {
  const findings: Finding[] = [];
  const bits = raw.length * 8;
  const est = Math.round(entropyBits(raw));
  const weakWord = text !== undefined && WEAK_SECRETS.has(text.trim().toLowerCase());
  if (weakWord)
    findings.push(
      fd(
        "secret-common",
        "critical",
        "The secret is a well-known default or dictionary word: attackers try these first and crack the token offline.",
        "Generate a random secret with at least 32 bytes from a CSPRNG.",
      ),
    );
  if (bits < minBits)
    findings.push(
      fd(
        "secret-short",
        bits < 128 ? "high" : "medium",
        `The secret is ${bits} bits; HS256 needs at least 256 bits (RFC 7518 section 3.2).`,
        "Use a random secret of at least 32 bytes (48 for HS384, 64 for HS512).",
      ),
    );
  if (raw.length >= 8 && est < Math.min(bits, 128) * 0.4 && !weakWord)
    findings.push(
      fd(
        "secret-low-entropy",
        "medium",
        `Estimated entropy is only about ${est} bits for ${raw.length} bytes: the secret looks patterned or like a phrase.`,
        "Use random bytes, not a memorable phrase.",
      ),
    );
  if (text !== undefined && /^[a-z0-9 _-]+$/i.test(text) && text.length < 40 && !weakWord)
    findings.push(
      fd(
        "secret-human",
        "low",
        "The secret is made only of simple letters and digits and looks human-chosen.",
        "Prefer base64url of 32 random bytes.",
      ),
    );
  return { findings, facts: { bits, estimatedEntropyBits: est } };
}

export function keyFindings(keyText: string, alg?: string): { findings: Finding[]; facts: Record<string, unknown>[] } {
  const findings: Finding[] = [];
  const facts: Record<string, unknown>[] = [];
  const keys: ParsedKey[] = parseKeys(keyText);
  keys.forEach((k, i) => {
    const d = describeJwk(k.jwk);
    const tag = keys.length > 1 ? ` (key ${i + 1})` : "";
    facts.push({
      index: i,
      source: k.source,
      type: d.type,
      bits: d.bits,
      strength: d.strength,
      kid: k.kid ?? null,
      isPrivate: k.jwk.kty === "oct" || typeof k.jwk.d === "string",
    });
    if (k.jwk.kty === "oct") {
      const text = k.source === "secret" ? keyText.trim() : undefined;
      findings.push(...secretFindings(b64uDecode(String(k.jwk.k), "k"), text, alg?.startsWith("HS") ? Number(alg.slice(2)) : 256).findings);
    } else if (d.strength === "weak")
      findings.push(
        fd(
          "key-weak",
          "high",
          `The ${d.type} key${tag} is too weak: ${d.note}.`,
          "Generate an RSA key of 2048 bits or more, or use an EC or Ed25519 key.",
        ),
      );
    else if (d.strength === "acceptable" && k.jwk.kty === "RSA" && (d.bits ?? 0) < 3072)
      findings.push(
        fd(
          "key-rsa-2048",
          "info",
          `RSA ${d.bits} bits meets the minimum; 3072 bits or an EC key gives more margin.`,
          "Plan a move to 3072-bit RSA or ES256 for long-lived keys.",
        ),
      );
    if (k.jwk.kty !== "oct" && typeof k.jwk.d === "string")
      findings.push(
        fd(
          "key-private",
          "high",
          `A private key${tag} was pasted. Verifiers only need the public key.`,
          "Share and configure only the public key or JWKS; keep the private key in a secret store.",
        ),
      );
    if (!k.kid)
      findings.push(
        fd(
          "key-no-kid",
          "low",
          `The key${tag} has no kid, so rotation and key selection are fragile.`,
          "Give every key a stable kid, ideally its RFC 7638 thumbprint.",
        ),
      );
    if (k.jwk.use === "enc" && alg)
      findings.push(
        fd(
          "key-use",
          "medium",
          `The key${tag} is marked use=enc but is used for signing.`,
          "Use separate keys for signing and encryption.",
        ),
      );
    if (alg && !alg.startsWith("HS") && k.jwk.kty === "oct")
      findings.push(
        fd("key-type-mismatch", "high", `${alg} cannot use an oct (secret) key.`, "Use an RSA, EC or OKP key that fits the algorithm."),
      );
  });
  return { findings, facts };
}

// ------------------------------------------------------------------------------------------ claims
export const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);

export function missingClaimFindings(payload: unknown, required: string[]): Finding[] {
  if (!isObject(payload))
    return [
      fd(
        "payload-not-object",
        "high",
        "The payload is not a JSON object, so it has no claims.",
        "Issue JWTs whose payload is a JSON object.",
      ),
    ];
  const why: Record<string, string> = {
    exp: "Without exp the token never expires.",
    iat: "Without iat you cannot enforce a maximum token age.",
    nbf: "Without nbf the token cannot be scheduled.",
    iss: "Without iss a verifier cannot tell which issuer created it.",
    aud: "Without aud the token can be replayed against any other service that trusts the issuer.",
    sub: "Without sub the token does not say who it is about.",
    jti: "Without jti a single token cannot be tracked, revoked or protected from replay.",
  };
  return required
    .filter((c) => !(c in payload))
    .map((c) =>
      fd(
        `missing-${c}`,
        c === "exp" || c === "aud" ? "high" : "medium",
        why[c] ?? `The claim ${c} is required but missing.`,
        `Add ${c} when issuing the token and reject tokens without it.`,
      ),
    );
}

export function lifetimeFindings(payload: unknown, now: number, maxLifetime: number): Finding[] {
  const out: Finding[] = [];
  if (!isObject(payload)) return out;
  const exp = num(payload.exp);
  const iat = num(payload.iat);
  const nbf = num(payload.nbf);
  for (const [k, v] of [
    ["exp", exp],
    ["iat", iat],
    ["nbf", nbf],
  ] as const)
    if (v !== null && v > 1e11)
      out.push(
        fd(
          `${k}-millis`,
          "high",
          `${k} looks like milliseconds: JWT times are seconds, so the date is far in the future.`,
          "Divide by 1000 when issuing; reject values that are not seconds.",
        ),
      );
  if (exp === null) {
    out.push(fd("no-exp", "high", "No exp claim: the token is valid forever.", "Always set exp; 5 to 15 minutes for access tokens."));
    return out;
  }
  if (exp <= now)
    out.push(fd("expired", "info", `The token expired ${humanDuration(now - exp)} ago.`, "Request a new token; reject expired tokens."));
  const life = iat !== null ? exp - iat : exp - now;
  const basis = iat !== null ? "from iat to exp" : "from now to exp (no iat)";
  if (iat !== null && exp <= iat)
    out.push(fd("exp-before-iat", "high", "exp is not after iat.", "Fix the issuer clock and lifetime computation."));
  else if (life > maxLifetime)
    out.push(
      fd(
        "lifetime-long",
        life > maxLifetime * 24 ? "high" : "medium",
        `Lifetime ${humanDuration(life)} ${basis} exceeds the allowed ${humanDuration(maxLifetime)}.`,
        "Shorten access tokens to minutes and use refresh tokens with rotation for longer sessions.",
      ),
    );
  if (exp - now > 365 * 86400)
    out.push(
      fd(
        "exp-over-year",
        "high",
        "exp is more than a year away: a leaked token stays usable for that long.",
        "Use short lifetimes plus revocation or rotation.",
      ),
    );
  if (nbf !== null && exp !== null && nbf >= exp)
    out.push(fd("nbf-after-exp", "high", "nbf is not before exp: the token can never be valid.", "Fix the claim computation."));
  return out;
}

const PATTERNS: [string, RegExp, Sev][] = [
  ["email", /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/, "medium"],
  ["pem-private-key", /-----BEGIN [A-Z ]*PRIVATE KEY-----/, "critical"],
  ["aws-access-key", /\bAKIA[0-9A-Z]{16}\b/, "critical"],
  ["embedded-jwt", /\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]*/, "high"],
  ["national-id-ssn", /\b\d{3}-\d{2}-\d{4}\b/, "high"],
  ["phone", /(?<![\d.])\+?\d[\d\s().-]{8,16}\d(?![\d.])/, "medium"],
  ["ip-private", /\b(?:10\.\d{1,3}|192\.168|172\.(?:1[6-9]|2\d|3[01]))\.\d{1,3}(?:\.\d{1,3})?\b/, "low"],
];
const NAME_RULES: [RegExp, Sev, string][] = [
  [/pass(word|wd)?|pwd/i, "critical", "password"],
  [/secret|private[_-]?key|api[_-]?key|client[_-]?secret|credential/i, "critical", "secret"],
  [/card|cvv|iban|account[_-]?number|ssn|national[_-]?id|passport/i, "high", "financial or identity number"],
  [/^(email|phone_number|phone|address|birthdate|dob|name|given_name|family_name|gender)$/i, "medium", "personal data"],
];
function luhn(d: string): boolean {
  let sum = 0;
  let alt = false;
  for (let i = d.length - 1; i >= 0; i--) {
    let n = d.charCodeAt(i) - 48;
    if (alt && (n *= 2) > 9) n -= 9;
    sum += n;
    alt = !alt;
  }
  return sum % 10 === 0;
}

export interface SensitiveHit {
  path: string;
  kind: string;
  severity: Sev;
}
/** Walks claims (depth and node capped) and returns where sensitive data sits. Values are never returned. */
export function findSensitive(payload: unknown): SensitiveHit[] {
  const hits: SensitiveHit[] = [];
  let nodes = 0;
  const walk = (v: unknown, path: string, key: string, depth: number) => {
    if (++nodes > 5000 || depth > 12) return;
    if (key)
      for (const [re, sev, kind] of NAME_RULES)
        if (re.test(key) && v !== null && v !== undefined && v !== "") {
          hits.push({ path, kind: `claim name suggests ${kind}`, severity: sev });
          break;
        }
    if (typeof v === "string") {
      const s = v.slice(0, 5000);
      for (const [kind, re, sev] of PATTERNS) if (re.test(s)) hits.push({ path, kind, severity: sev });
      const digits = s.replace(/[\s-]/g, "");
      if (/^\d{13,19}$/.test(digits) && luhn(digits)) hits.push({ path, kind: "payment-card-number", severity: "critical" });
    } else if (Array.isArray(v)) v.slice(0, 200).forEach((x, i) => walk(x, `${path}[${i}]`, "", depth + 1));
    else if (isObject(v)) for (const [k, x] of Object.entries(v).slice(0, 500)) walk(x, path ? `${path}.${k}` : k, k, depth + 1);
  };
  walk(payload, "", "", 0);
  const seen = new Set<string>();
  return hits.filter((h) => !seen.has(h.path + h.kind) && seen.add(h.path + h.kind));
}
export function sensitiveFindings(payload: unknown): Finding[] {
  return findSensitive(payload).map((h) =>
    fd(
      `sensitive-${h.kind.replace(/[^a-z]+/gi, "-").toLowerCase()}`,
      h.severity,
      `Claim ${h.path || "(root)"}: ${h.kind}. A JWT payload is only encoded, so every holder and log can read it.`,
      "Remove it from the token, store it server-side, or encrypt the token as a JWE.",
    ),
  );
}

const maskText = (s: string, keep: number): string => (s.length <= keep * 2 + 2 ? "***" : s.slice(0, keep) + "***" + s.slice(-keep));
/** Masks sensitive values in a claims object. mode: mask keeps edges, redact replaces, remove drops, hash replaces by a length note. */
export function maskClaims(
  payload: unknown,
  mode: "mask" | "redact" | "remove",
  extraPaths: string[] = [],
  keep = 1,
): { masked: unknown; masks: string[] } {
  const hits = new Set(findSensitive(payload).map((h) => h.path));
  for (const p of extraPaths) hits.add(p);
  const masks: string[] = [];
  const walk = (v: unknown, path: string, depth: number): unknown => {
    if (depth > 12) return v;
    if (hits.has(path) && path !== "") {
      masks.push(path);
      if (mode === "remove") return undefined;
      if (mode === "redact" || typeof v !== "string") return "[REDACTED]";
      return maskText(v, keep);
    }
    if (Array.isArray(v)) return v.slice(0, 200).map((x, i) => walk(x, `${path}[${i}]`, depth + 1));
    if (isObject(v)) {
      const o: JsonObject = {};
      for (const [k, x] of Object.entries(v).slice(0, 500)) {
        const r = walk(x, path ? `${path}.${k}` : k, depth + 1);
        if (r !== undefined) o[k] = r;
      }
      return o;
    }
    return v;
  };
  return { masked: walk(payload, "", 0), masks };
}

export function replayFindings(t: CompactParts, now: number): Finding[] {
  const out: Finding[] = [];
  const p = isObject(t.payload) ? t.payload : {};
  if (!("jti" in p))
    out.push(
      fd(
        "replay-no-jti",
        "medium",
        "No jti: the server cannot recognise a token it has seen before.",
        "Add a unique jti and keep a short-lived seen-list for high-risk operations.",
      ),
    );
  if (!("aud" in p))
    out.push(
      fd(
        "replay-no-aud",
        "high",
        "No aud: the token can be replayed against any service that trusts this issuer.",
        "Set aud and make each service check it.",
      ),
    );
  const exp = num(p.exp);
  if (exp === null) out.push(fd("replay-no-exp", "high", "No exp: a stolen token can be replayed forever.", "Set a short exp."));
  else if (exp - now > 3600)
    out.push(
      fd(
        "replay-window",
        "medium",
        `The replay window is ${humanDuration(exp - now)}.`,
        "Shorten the lifetime or bind the token to the client (DPoP, mTLS).",
      ),
    );
  if (!("cnf" in p))
    out.push(
      fd(
        "replay-unbound",
        "low",
        "No cnf claim: the token is a bearer token, so whoever holds it can use it.",
        "Use sender-constrained tokens (DPoP RFC 9449 or mTLS RFC 8705) for sensitive APIs.",
      ),
    );
  if (t.header.typ === "JWT" && "nonce" in p === false && "at_hash" in p)
    out.push(
      fd(
        "replay-idtoken-nonce",
        "medium",
        "An ID token without nonce is open to replay.",
        "Send and check nonce for every authentication request.",
      ),
    );
  return out;
}

export function headerFindings(t: CompactParts): Finding[] {
  const out: Finding[] = [...algFindings(t)];
  const h = t.header;
  if ("jku" in h)
    out.push(
      fd(
        "hdr-jku",
        "high",
        "The header carries jku: a URL the verifier could fetch keys from. An attacker controls this value.",
        "Ignore jku. Fetch keys only from a URL you configured, matched by kid.",
      ),
    );
  if ("x5u" in h)
    out.push(
      fd("hdr-x5u", "high", "The header carries x5u: an attacker-chosen certificate URL.", "Ignore x5u and use a configured trust store."),
    );
  if ("jwk" in h)
    out.push(
      fd(
        "hdr-jwk",
        "critical",
        "The header embeds a jwk: trusting it lets anyone sign with their own key.",
        "Never verify with a key taken from the token.",
      ),
    );
  if ("x5c" in h)
    out.push(
      fd(
        "hdr-x5c",
        "medium",
        "The header embeds an x5c certificate chain.",
        "Validate the chain against your trust anchors, never accept it blindly.",
      ),
    );
  if ("crit" in h)
    out.push(
      fd(
        "hdr-crit",
        "medium",
        "The header has crit: unknown critical extensions must make verification fail.",
        "Reject tokens whose crit lists names your library does not process.",
      ),
    );
  if ("zip" in h)
    out.push(
      fd(
        "hdr-zip",
        "low",
        "The header has zip (compression): decompression of attacker data can be abused.",
        "Avoid compression, or cap the decompressed size (RFC 8725 section 3.6).",
      ),
    );
  if (typeof h.kid === "string") {
    const kid = h.kid;
    if (/['";`|&$<>\\]|\.\.\/|--|\bunion\b|\bselect\b|%00|\n/i.test(kid))
      out.push(
        fd(
          "hdr-kid-injection",
          "critical",
          "The kid contains characters used in SQL, shell or path injection.",
          "Treat kid as an opaque key into a map. Never put it in a query, file path or command.",
        ),
      );
    if (kid.length > 256)
      out.push(fd("hdr-kid-long", "low", "The kid is unusually long.", "Cap kid length and look it up in a fixed key map."));
  } else if ("kid" in h) out.push(fd("hdr-kid-type", "medium", "kid is not a string.", "Reject non-string kid values."));
  if (!("typ" in h))
    out.push(
      fd(
        "hdr-no-typ",
        "info",
        "No typ header: tokens of different kinds cannot be told apart.",
        "Use explicit typing, for example at+jwt for access tokens (RFC 8725 section 3.11).",
      ),
    );
  const bad = Object.keys(h).filter(
    (k) => !["alg", "typ", "kid", "cty", "jku", "jwk", "x5u", "x5c", "x5t", "x5t#S256", "crit", "zip", "b64", "enc"].includes(k),
  );
  if (bad.length)
    out.push(
      fd(
        "hdr-custom",
        "info",
        `Non-standard header members: ${bad.slice(0, 8).join(", ")}.`,
        "Keep headers minimal; never let custom header members change security decisions.",
      ),
    );
  return out;
}

export function payloadFindings(t: CompactParts, now: number, maxLifetime: number): Finding[] {
  return [
    ...missingClaimFindings(t.payload, ["exp", "iss", "aud", "sub"]),
    ...lifetimeFindings(t.payload, now, maxLifetime),
    ...sensitiveFindings(t.payload),
  ];
}

/** Everything at once, for the all-round analyzer. */
export function fullAnalysis(t: CompactParts, now: number, maxLifetime: number): Finding[] {
  const h = headerFindings(t);
  const p = payloadFindings(t, now, maxLifetime);
  const r = replayFindings(t, now).filter((f) => !p.some((x) => x.id.replace("missing-", "replay-no-") === f.id));
  const seen = new Set<string>();
  return [...h, ...p, ...r].filter((f) => !seen.has(f.id) && seen.add(f.id));
}

export const parseToken = (raw: string): CompactParts => parseCompact(raw);
