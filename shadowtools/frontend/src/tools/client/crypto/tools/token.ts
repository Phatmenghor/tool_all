/* OAuth / OpenID Connect token inspectors. They decode and explain compact tokens locally and verify HMAC signatures when a secret is given;
 * JWT creation, JWS/JWE and JWK handling live in the JWT tools. Tokens are credentials: nothing is stored, logged or sent. */
import { hmac } from "../algos/hash";
import { ctEqual, fromBase64, fromUtf8, toHex } from "../core/bytes";
import { fail } from "../core/errors";
import { area, num, pass, sel, tool, type CTool } from "../core/spec";

const tokenMessage = (en: string, kh: string) => (typeof document !== "undefined" && document.documentElement.lang === "km" ? kh : en);

interface Decoded {
  header: Record<string, unknown>;
  payload: Record<string, unknown>;
  signature: Uint8Array;
  signingInput: string;
  opaque: false;
}
const REGISTERED: Record<string, string> = {
  iss: "Issuer: who created the token",
  sub: "Subject: the user or client the token is about",
  aud: "Audience: who the token is for",
  exp: "Expiration time (Unix seconds)",
  nbf: "Not before (Unix seconds)",
  iat: "Issued at (Unix seconds)",
  jti: "Token ID (replay protection)",
  nonce: "Value binding the ID token to the authentication request",
  azp: "Authorized party (client the token was issued to)",
  auth_time: "Time the user authenticated",
  acr: "Authentication context class",
  amr: "Authentication methods used",
  at_hash: "Hash of the access token (half of SHA-256 / 384 / 512, Base64url)",
  c_hash: "Hash of the authorization code",
  scope: "Space-separated scopes granted",
  scp: "Scopes (array form used by some providers)",
  client_id: "OAuth client identifier",
  email: "User e-mail address",
  email_verified: "Whether the e-mail was verified",
  name: "Full name",
  preferred_username: "Preferred username",
  sid: "Session ID",
  cnf: "Confirmation (sender-constrained token, DPoP / mTLS)",
  roles: "Roles claim (provider specific)",
  groups: "Groups claim (provider specific)",
};
const TIME_CLAIMS = ["exp", "nbf", "iat", "auth_time"];

function decode(raw: string): Decoded | { opaque: true; length: number } {
  const t = raw.trim().replace(/^Bearer\s+/i, "");
  if (!t) fail("inputRequired");
  const p = t.split(".");
  if (p.length !== 3 && p.length !== 5) return { opaque: true, length: t.length };
  if (p.length === 5) fail("unsupported", { what: "encrypted (JWE) tokens cannot be read without the key" });
  try {
    const header = JSON.parse(fromUtf8(fromBase64(p[0])));
    const payload = JSON.parse(fromUtf8(fromBase64(p[1])));
    if (typeof header !== "object" || typeof payload !== "object" || header === null || payload === null || Array.isArray(payload))
      throw new Error("not objects");
    return { header, payload, signature: p[2] ? fromBase64(p[2]) : new Uint8Array(), signingInput: `${p[0]}.${p[1]}`, opaque: false };
  } catch {
    return fail("badFormat", { what: "token", reason: "header or payload is not Base64url JSON" });
  }
}
const iso = (s: unknown) => (typeof s === "number" && Number.isFinite(s) ? new Date(s * 1000).toISOString() : String(s));
function human(sec: number): string {
  const a = Math.abs(sec);
  const d = Math.floor(a / 86400),
    h = Math.floor((a % 86400) / 3600),
    m = Math.floor((a % 3600) / 60),
    s = a % 60;
  return [d && `${d}d`, h && `${h}h`, m && `${m}m`, (s || (!d && !h && !m)) && `${s}s`].filter(Boolean).join(" ");
}
function timing(payload: Record<string, unknown>, now: number, skew: number) {
  const out: Record<string, unknown> = {};
  for (const k of TIME_CLAIMS) if (typeof payload[k] === "number") out[k] = { unix: payload[k], iso: iso(payload[k]) };
  const exp = payload.exp as number | undefined;
  const nbf = payload.nbf as number | undefined;
  const iat = payload.iat as number | undefined;
  const status =
    exp === undefined
      ? "no expiry claim (never expires: risky)"
      : now > exp + skew
        ? `expired ${human(now - exp)} ago`
        : `valid for another ${human(exp - now)}`;
  const issues: string[] = [];
  if (exp === undefined) issues.push("missing exp");
  if (nbf !== undefined && now + skew < nbf) issues.push(`not valid yet (starts in ${human(nbf - now)})`);
  if (iat !== undefined && iat > now + skew) issues.push("issued in the future (clock skew?)");
  if (exp !== undefined && iat !== undefined) out.lifetime = human(exp - iat);
  if (exp !== undefined && iat !== undefined && exp - iat > 86400 * 30) issues.push("lifetime longer than 30 days");
  return { ...out, status, expired: exp !== undefined && now > exp + skew, issues };
}
const nowOpt = () => ({ name: "currentTime", type: "text" as const });
const parseNow = (v: string | null) =>
  v && v.trim() ? (/^\d+$/.test(v.trim()) ? Number(v) : Math.floor(Date.parse(v) / 1000) || fail("noTime")) : Math.floor(Date.now() / 1000);
const SIG_LEN: Record<string, number> = {
  HS256: 32,
  HS384: 48,
  HS512: 64,
  RS256: 256,
  RS384: 256,
  RS512: 256,
  PS256: 256,
  ES256: 64,
  ES384: 96,
  ES512: 132,
  EdDSA: 64,
};

export const TOKEN_TOOLS: Record<string, CTool> = {
  "oauth-token-inspector": tool([area("token"), nowOpt(), num("clockSkewSeconds", 0, 0, 600)], (o, ctx) => {
    const d = decode(ctx.text || (o.str("token", "", true) ?? ""));
    if (d.opaque)
      return {
        kind: "opaque token",
        length: d.length,
        note: "Not a JWT: opaque tokens are random references; only the authorization server can introspect them (RFC 7662).",
        prefixHints: undefined,
      };
    const now = parseNow(o.str("currentTime", ""));
    const p = d.payload;
    const scopes = typeof p.scope === "string" ? p.scope.split(" ") : Array.isArray(p.scp) ? p.scp : [];
    return {
      kind: "JWT access token (RFC 9068 style)",
      algorithm: d.header.alg,
      tokenType: d.header.typ,
      keyId: d.header.kid,
      issuer: p.iss,
      subject: p.sub,
      audience: p.aud,
      clientId: p.client_id ?? p.azp,
      scopes,
      timing: timing(p, now, o.int("clockSkewSeconds", 0)),
      signatureVerified: false,
      note: "Decoded only: the signature was NOT verified. Never trust claims before verifying the signature, issuer and audience.",
    };
  }),
  "openid-connect-id-token-inspector": tool(
    [
      area("token"),
      { name: "expectedIssuer", type: "text" },
      { name: "expectedAudience", type: "text" },
      { name: "expectedNonce", type: "text" },
      nowOpt(),
    ],
    (o, ctx) => {
      const d = decode(ctx.text || (o.str("token", "", true) ?? ""));
      if (d.opaque) fail("badFormat", { what: "ID token", reason: "ID tokens are JWTs with three parts" });
      const p = d.payload;
      const now = parseNow(o.str("currentTime", ""));
      const checks: { check: string; ok: boolean | null; detail: string }[] = [];
      const add = (check: string, ok: boolean | null, detail: string) => checks.push({ check, ok, detail });
      for (const c of ["iss", "sub", "aud", "exp", "iat"])
        add(`${c} present`, p[c] !== undefined, c === "iss" || c === "aud" ? "required by OIDC Core 3.1.3.7" : "required");
      if (o.str("expectedIssuer", "")) add("issuer matches", p.iss === o.str("expectedIssuer", ""), `got ${String(p.iss)}`);
      if (o.str("expectedAudience", ""))
        add(
          "audience contains client_id",
          (Array.isArray(p.aud) ? p.aud : [p.aud]).includes(o.str("expectedAudience", "")),
          `aud = ${JSON.stringify(p.aud)}`,
        );
      if (Array.isArray(p.aud) && p.aud.length > 1)
        add("azp present for multiple audiences", p.azp !== undefined, "OIDC requires azp when aud has several values");
      if (o.str("expectedNonce", ""))
        add("nonce matches", p.nonce === o.str("expectedNonce", ""), p.nonce === undefined ? "nonce missing" : "compared");
      else
        add("nonce", null, p.nonce === undefined ? "absent (required if sent in the request)" : "present: compare with your stored value");
      const t = timing(p, now, 0);
      add("not expired", !t.expired, String(t.status));
      add("signature algorithm is not none", String(d.header.alg).toLowerCase() !== "none", `alg = ${String(d.header.alg)}`);
      return {
        algorithm: d.header.alg,
        keyId: d.header.kid,
        claims: Object.fromEntries(
          Object.entries(p).map(([k, v]) => [
            k,
            { value: TIME_CLAIMS.includes(k) ? `${v} (${iso(v)})` : v, meaning: REGISTERED[k] ?? "custom claim" },
          ]),
        ),
        checks,
        allChecksPassed: checks.every((c) => c.ok !== false),
        signatureVerified: false,
        note: "Claim checks only. Verify the signature against the provider's JWKS (discovery document) before trusting any claim.",
      };
    },
  ),
  "token-expiration-calculator": tool(
    [
      { name: "token", type: "textarea" },
      num("exp", 0, 0, 4102444800),
      num("iat", 0, 0, 4102444800),
      num("lifetimeSeconds", 3600, 1, 315360000),
      nowOpt(),
    ],
    (o, ctx) => {
      const now = parseNow(o.str("currentTime", ""));
      const raw = (ctx.text || (o.str("token", "") ?? "")).trim();
      let exp = o.int("exp", 0);
      let iat = o.int("iat", 0);
      if (raw) {
        const d = decode(raw);
        if (!d.opaque) {
          exp = (d.payload.exp as number) ?? exp;
          iat = (d.payload.iat as number) ?? iat;
        }
      }
      if (!exp && iat) exp = iat + o.int("lifetimeSeconds", 3600);
      if (!exp) fail("fieldRequired", { field: "exp" });
      return {
        exp,
        expiresAt: iso(exp),
        secondsRemaining: exp - now,
        remaining: exp > now ? human(exp - now) : tokenMessage(`expired ${human(now - exp)} ago`, `បានផុតកំណត់ ${human(now - exp)} មុន`),
        expired: now > exp,
        ...(iat
          ? {
              issuedAt: iso(iat),
              lifetime: human(exp - iat),
              percentUsed: Math.min(100, Math.max(0, Math.round(((now - iat) / (exp - iat)) * 1000) / 10)),
            }
          : {}),
        refreshAdvice: tokenMessage(
          "Refresh at about 80% of the lifetime or on a 401; add 30-60 s of clock-skew tolerance.",
          "សូមធ្វើបច្ចុប្បន្នភាពថូខិននៅពេលប្រើបានប្រហែល 80% នៃរយៈពេលសុពលភាព ឬពេលទទួលបានកូដ 401។ អនុញ្ញាតឱ្យម៉ោងខុសគ្នា 30–60 វិនាទី។",
        ),
      };
    },
  ),
  "token-claims-viewer": tool([area("token")], (o, ctx) => {
    const d = decode(ctx.text || (o.str("token", "", true) ?? ""));
    if (d.opaque) fail("badFormat", { what: "token", reason: "opaque tokens have no readable claims" });
    return {
      header: d.header,
      claims: Object.entries(d.payload).map(([name, value]) => ({
        name,
        value,
        ...(TIME_CLAIMS.includes(name) ? { time: iso(value) } : {}),
        meaning: REGISTERED[name] ?? "custom / provider claim",
      })),
      claimCount: Object.keys(d.payload).length,
      signatureVerified: false,
    };
  }),
  "token-signature-inspector": tool(
    [area("token"), pass("hmacSecret", false), sel("secretEncoding", ["utf8", "base64", "hex"])],
    async (o, ctx) => {
      const d = decode(ctx.text || (o.str("token", "", true) ?? ""));
      if (d.opaque) fail("badFormat", { what: "token", reason: "opaque tokens have no signature" });
      const alg = String(d.header.alg);
      const out: Record<string, unknown> = {
        algorithm: alg,
        keyId: d.header.kid,
        signatureBytes: d.signature.length,
        expectedBytes: SIG_LEN[alg] ?? null,
        lengthMatchesAlgorithm:
          SIG_LEN[alg] === undefined
            ? null
            : SIG_LEN[alg] === d.signature.length || (alg.startsWith("RS") || alg.startsWith("PS") ? d.signature.length >= 128 : false),
        signatureHex: toHex(d.signature).slice(0, 128),
      };
      const warnings: string[] = [];
      if (alg.toLowerCase() === "none")
        warnings.push(tokenMessage("alg=none: the token is unsigned and must be rejected", "alg=none៖ ថូខិនគ្មានហត្ថលេខា ហើយត្រូវតែបដិសេធ។"));
      if (!d.signature.length) warnings.push(tokenMessage("signature part is empty", "ផ្នែកហត្ថលេខាទទេ។"));
      if (alg.startsWith("HS"))
        warnings.push(
          tokenMessage("HMAC tokens share one secret between issuer and verifier", "អ្នកចេញថូខិន HMAC និងអ្នកផ្ទៀងផ្ទាត់ប្រើសោសម្ងាត់តែមួយរួមគ្នា។"),
        );
      const secret = o.str("hmacSecret", "") ?? "";
      if (secret && alg.startsWith("HS")) {
        const e = o.choice("secretEncoding", ["utf8", "base64", "hex"], "utf8");
        const key =
          e === "utf8"
            ? new TextEncoder().encode(secret)
            : e === "hex"
              ? Uint8Array.from(secret.match(/../g) ?? [], (h) => parseInt(h, 16))
              : fromBase64(secret);
        const mac = await hmac(`sha${alg.slice(2)}`, key, new TextEncoder().encode(d.signingInput));
        out.hmacValid = ctEqual(mac, d.signature);
      } else if (secret)
        warnings.push(
          tokenMessage(
            "a secret was given but the algorithm is not HMAC: use the JWT signature validator for RSA / ECDSA / EdDSA keys",
            "បានបញ្ចូលសោសម្ងាត់ ប៉ុន្តែក្បួនដោះស្រាយមិនមែនជា HMAC ទេ។ សូមប្រើឧបករណ៍ផ្ទៀងផ្ទាត់ហត្ថលេខា JWT សម្រាប់សោ RSA / ECDSA / EdDSA។",
          ),
        );
      out.warnings = warnings;
      return out;
    },
  ),
};
