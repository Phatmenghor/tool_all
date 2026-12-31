/* JWK / JWKS analysis: RFC 7517/7518/8037 member rules, consistency checks, redacted summaries and key matching. */
import { b64uDecode, checkText, utf8 } from "./bytes";
import { ck, type Check } from "./claims";
import { spkiFromCertificate, pemBlocks } from "./der";
import { failErr, pick } from "./errors";
import { duplicateMembers, isObject, parseJson, type JsonObject } from "./jwt";
import {
  CURVE_SIZES,
  OKP_SIZES,
  describeJwk,
  ecPublic,
  nobleCurve,
  okpPublic,
  parseKeys,
  publicJwk,
  spkiToJwk,
  thumbprint,
  type Jwk,
} from "./keys";
import { ALG_TABLE } from "./sign";

export const USES = ["sig", "enc"];
export const KEY_OPS = ["sign", "verify", "encrypt", "decrypt", "wrapKey", "unwrapKey", "deriveKey", "deriveBits"];
const SIG_OPS = new Set(["sign", "verify"]);
const ENC_OPS = new Set(["encrypt", "decrypt", "wrapKey", "unwrapKey", "deriveKey", "deriveBits"]);
const REQUIRED: Record<string, string[]> = { RSA: ["n", "e"], EC: ["crv", "x", "y"], OKP: ["crv", "x"], oct: ["k"] };
const PRIVATE_BY_KTY: Record<string, string[]> = { RSA: ["d", "p", "q", "dp", "dq", "qi", "oth"], EC: ["d"], OKP: ["d"], oct: [] };
const KNOWN = new Set([
  "kty",
  "use",
  "key_ops",
  "alg",
  "kid",
  "x5u",
  "x5c",
  "x5t",
  "x5t#S256",
  "n",
  "e",
  "d",
  "p",
  "q",
  "dp",
  "dq",
  "qi",
  "oth",
  "crv",
  "x",
  "y",
  "k",
  "ext",
]);

/** Which key type an algorithm name needs ("" when unknown). */
export function ktyForAlg(alg: string): string {
  if (alg in ALG_TABLE) return ALG_TABLE[alg].kty;
  if (alg.startsWith("RSA-OAEP")) return "RSA";
  if (/^A(128|192|256)(GCM)?KW$/.test(alg) || alg === "dir" || alg.startsWith("PBES2")) return "oct";
  if (alg.startsWith("ECDH-ES")) return "EC";
  return "";
}

const big = (b64: string): bigint => {
  let v = 0n;
  for (const x of b64uDecode(b64, "integer")) v = (v << 8n) | BigInt(x);
  return v;
};
const gcd = (a: bigint, b: bigint): bigint => (b === 0n ? a : gcd(b, a % b));

export interface JwkReport {
  checks: Check[];
  summary: ReturnType<typeof summarizeJwk> | null;
}

/** Reads a single JWK from JSON or PEM without validating it (validation tools do that themselves). */
export function readRawJwk(text: string): { jwk: unknown; dupes: string[] } {
  const t = checkText(text, 500_000).trim();
  if (t.startsWith("{")) return { jwk: parseJson(t, "The JWK"), dupes: duplicateMembers(t) };
  const keys = parseKeys(t);
  if (keys.length !== 1) failErr("badKey", { reason: "the PEM holds several keys: paste one" });
  return { jwk: keys[0].jwk, dupes: [] };
}
export function readRawJwks(text: string): { set: unknown; dupes: string[] } {
  const t = checkText(text, 2_000_000).trim();
  return { set: parseJson(t, "The JWKS"), dupes: duplicateMembers(t) };
}

/** Never contains private values: members are listed with their sizes only. */
export function summarizeJwk(j: Jwk) {
  const d = describeJwk(j);
  const priv = PRIVATE_BY_KTY[j.kty] ?? [];
  const members: Record<string, string> = {};
  for (const [k, v] of Object.entries(j)) {
    if (priv.includes(k) || (j.kty === "oct" && k === "k"))
      members[k] = `<redacted ${
        typeof v === "string"
          ? `${(() => {
              try {
                return b64uDecode(v, k).length;
              } catch {
                return 0;
              }
            })()} bytes`
          : "value"
      }>`;
    else
      members[k] =
        typeof v === "string"
          ? v.length > 60
            ? `${v.slice(0, 24)}...(${v.length} ${pick(["chars", "តួអក្សរ"])})`
            : v
          : (JSON.stringify(v)?.slice(0, 80) ?? "");
  }
  return {
    kty: j.kty,
    ...(j.crv ? { crv: j.crv } : {}),
    type: d.type,
    bits: d.bits,
    strength: d.strength,
    containsPrivateMaterial: j.kty === "oct" || typeof j.d === "string",
    ...(typeof j.kid === "string" ? { kid: j.kid } : {}),
    members,
  };
}

/** Redacted copy: private members replaced by a marker. */
export function redactJwk(j: Jwk): Jwk {
  const out: Jwk = { ...j };
  for (const k of [...(PRIVATE_BY_KTY[j.kty] ?? []), ...(j.kty === "oct" ? ["k"] : [])]) if (k in out) out[k] = "<redacted>";
  return out;
}

export interface JwkRules {
  /** the key is meant to be published: any private member is an error */
  publicOnly?: boolean;
  /** the key is expected to carry private members */
  requirePrivate?: boolean;
  expectUse?: string;
  expectAlg?: string;
}

/** RFC 7517 / 7518 / 8037 checks. Every problem is its own check so one run reports everything. */
export function validateJwk(raw: unknown, r: JwkRules = {}, dupes: string[] = []): JwkReport {
  const out: Check[] = [];
  if (!isObject(raw)) return { checks: [ck("object", "fail", "A JWK must be a JSON object.")], summary: null };
  const j = raw as JsonObject;
  if (dupes.length)
    out.push(
      ck(
        "duplicate-members",
        "fail",
        `Duplicate member names (${dupes.join(", ")}): RFC 7517 4 forbids them and parsers disagree about which wins.`,
      ),
    );
  const kty = j.kty;
  if (typeof kty !== "string") return { checks: [...out, ck("kty", "fail", "kty is required and must be a string.")], summary: null };
  const req = REQUIRED[kty];
  if (!req)
    return {
      checks: [...out, ck("kty", "fail", `kty "${kty.slice(0, 20)}" is not supported (expected RSA, EC, OKP or oct).`)],
      summary: null,
    };
  out.push(ck("kty", "pass", `kty ${kty}.`));
  let structural = true;
  const members = [...req, ...(PRIVATE_BY_KTY[kty] ?? []), ...(kty === "oct" ? [] : [])].filter(
    (m) => m in j && m !== "crv" && m !== "oth",
  );
  for (const m of req)
    if (typeof j[m] !== "string") {
      out.push(ck(`member-${m}`, "fail", `${kty} keys require the member ${m} as a string.`));
      structural = false;
    }
  for (const m of members) {
    if (typeof j[m] !== "string") {
      if (!req.includes(m)) {
        out.push(ck(`member-${m}`, "fail", `Member ${m} must be a Base64URL string.`));
        structural = false;
      }
      continue;
    }
    try {
      b64uDecode(j[m] as string, m);
    } catch {
      out.push(ck(`b64-${m}`, "fail", `Member ${m} is not strict Base64URL (no padding, no + or /, no whitespace).`));
      structural = false;
    }
  }
  const crv = typeof j.crv === "string" ? j.crv : "";
  if (kty === "EC" && structural && !CURVE_SIZES[crv]) {
    out.push(ck("crv", "fail", `crv "${crv.slice(0, 20)}" is not a supported EC curve (P-256, P-384, P-521, secp256k1).`));
    structural = false;
  }
  if (kty === "OKP" && structural && !OKP_SIZES[crv]) {
    out.push(ck("crv", "fail", `crv "${crv.slice(0, 20)}" is not a supported OKP curve (Ed25519, Ed448, X25519, X448).`));
    structural = false;
  }
  const hasPriv = (PRIVATE_BY_KTY[kty] ?? []).some((m) => m in j) || kty === "oct";
  if (structural) {
    const key = j as Jwk;
    const d = describeJwk(key);
    if (kty === "RSA") {
      out.push(
        d.bits! >= 2048
          ? ck("rsa-size", d.bits! >= 3072 ? "pass" : "info", `RSA modulus ${d.bits} bits.`)
          : ck("rsa-size", "fail", `RSA modulus is ${d.bits} bits: below the 2048-bit minimum of RFC 7518 3.3.`),
      );
      const e = big(String(j.e));
      if (e !== 65537n) out.push(ck("rsa-exponent", e < 65537n ? "warn" : "info", `Public exponent ${e} (65537 is the standard).`));
      const p = ["d", "p", "q", "dp", "dq", "qi"].filter((m) => m in j);
      if (p.length && p.length < 6)
        out.push(
          ck(
            "rsa-private-complete",
            "fail",
            `Private RSA members are incomplete (${p.join(", ")}): d, p, q, dp, dq and qi must all be present or all absent.`,
          ),
        );
      else if (p.length === 6) {
        const [n, ee, dd, pp, qq] = ["n", "e", "d", "p", "q"].map((m) => big(String(j[m])));
        if (pp * qq !== n) out.push(ck("rsa-consistency", "fail", "p * q does not equal n: the key is corrupt."));
        else if ((ee * dd) % (((pp - 1n) * (qq - 1n)) / gcd(pp - 1n, qq - 1n)) !== 1n)
          out.push(ck("rsa-consistency", "fail", "e * d is not 1 modulo lcm(p-1, q-1): the private exponent does not match."));
        else out.push(ck("rsa-consistency", "pass", "n = p * q and e * d = 1 (mod lcm(p-1, q-1))."));
      }
    } else if (kty === "EC") {
      const size = CURVE_SIZES[crv].size;
      const x = b64uDecode(String(j.x), "x");
      const y = b64uDecode(String(j.y), "y");
      if (x.length !== size || y.length !== size)
        out.push(ck("ec-size", "fail", `x and y must each be ${size} bytes for ${crv} (got ${x.length} and ${y.length}).`));
      else {
        try {
          nobleCurve(crv)!.Point.fromBytes(new Uint8Array([4, ...x, ...y]));
          out.push(ck("ec-point", "pass", `The point is on the ${crv} curve.`));
        } catch {
          out.push(ck("ec-point", "fail", `The point (x, y) is not on the ${crv} curve: invalid-curve attacks use such keys. Reject it.`));
        }
      }
      if (typeof j.d === "string") {
        const dd = b64uDecode(j.d, "d");
        if (dd.length !== size) out.push(ck("ec-d-size", "fail", `d must be ${size} bytes for ${crv} (got ${dd.length}).`));
        else
          try {
            const pub = ecPublic(crv, dd);
            out.push(
              ck(
                "ec-pair",
                Buffer_eq(pub.x, x) && Buffer_eq(pub.y, y) ? "pass" : "fail",
                Buffer_eq(pub.x, x) && Buffer_eq(pub.y, y)
                  ? "d matches the public point (x, y)."
                  : "d does not match the public point (x, y).",
              ),
            );
          } catch {
            out.push(ck("ec-pair", "fail", "d is not a valid private scalar for this curve."));
          }
      }
    } else if (kty === "OKP") {
      const size = OKP_SIZES[crv].size;
      const x = b64uDecode(String(j.x), "x");
      if (x.length !== size) out.push(ck("okp-size", "fail", `x must be ${size} bytes for ${crv} (got ${x.length}).`));
      if (typeof j.d === "string") {
        const dd = b64uDecode(j.d, "d");
        if (dd.length !== size) out.push(ck("okp-d-size", "fail", `d must be ${size} bytes for ${crv} (got ${dd.length}).`));
        else if (crv === "Ed25519" || crv === "Ed448")
          out.push(
            Buffer_eq(okpPublic(crv, dd), x) ? ck("okp-pair", "pass", "d matches x.") : ck("okp-pair", "fail", "d does not match x."),
          );
      }
    } else {
      out.push(
        d.bits! >= 256
          ? ck("oct-size", "pass", `Symmetric key of ${d.bits} bits.`)
          : d.bits! >= 128
            ? ck("oct-size", "warn", `Symmetric key of ${d.bits} bits: HS256 needs at least 256 (RFC 7518 3.2).`)
            : ck("oct-size", "fail", `Symmetric key of only ${d.bits} bits is too short.`),
      );
    }
  }
  // use / key_ops / alg
  const use = j.use;
  if (use !== undefined && (typeof use !== "string" || !USES.includes(use)))
    out.push(ck("use", "warn", `use "${String(use).slice(0, 20)}" is not sig or enc (RFC 7517 4.2).`));
  const ops = j.key_ops;
  if (ops !== undefined) {
    if (!Array.isArray(ops) || ops.some((o) => typeof o !== "string"))
      out.push(ck("key_ops", "fail", "key_ops must be an array of strings."));
    else {
      const bad = ops.filter((o) => !KEY_OPS.includes(o));
      if (bad.length) out.push(ck("key_ops", "warn", `Unknown key_ops values: ${bad.join(", ").slice(0, 80)}.`));
      if (new Set(ops).size !== ops.length) out.push(ck("key_ops-dup", "fail", "key_ops must not repeat a value (RFC 7517 4.3)."));
      if (ops.some((o) => SIG_OPS.has(o)) && ops.some((o) => ENC_OPS.has(o)))
        out.push(ck("key_ops-mix", "warn", "key_ops mixes signing and encryption operations: use separate keys."));
      if (use === "sig" && ops.some((o) => ENC_OPS.has(o)))
        out.push(ck("use-key_ops", "fail", "use is sig but key_ops lists encryption operations (RFC 7517 4.3 says they must agree)."));
      if (use === "enc" && ops.some((o) => SIG_OPS.has(o)))
        out.push(ck("use-key_ops", "fail", "use is enc but key_ops lists signing operations (RFC 7517 4.3 says they must agree)."));
    }
  }
  if (typeof j.alg === "string") {
    const need = ktyForAlg(j.alg);
    if (!need) out.push(ck("alg", "warn", `alg "${j.alg.slice(0, 30)}" is not a known JOSE algorithm.`));
    else if (need !== kty && !(need === "EC" && kty === "OKP" && j.alg.startsWith("ECDH-ES")))
      out.push(ck("alg-kty", "fail", `alg ${j.alg} needs a ${need} key but kty is ${kty}.`));
    else out.push(ck("alg", "pass", `alg ${j.alg} fits kty ${kty}.`));
    if (j.alg.toLowerCase() === "none") out.push(ck("alg-none", "fail", "alg none can never belong to a key."));
    if (use === "sig" && ktyForAlg(j.alg) && !(j.alg in ALG_TABLE))
      out.push(ck("use-alg", "warn", `use is sig but alg ${j.alg} is an encryption algorithm.`));
    if (use === "enc" && j.alg in ALG_TABLE) out.push(ck("use-alg", "warn", `use is enc but alg ${j.alg} is a signature algorithm.`));
  } else out.push(ck("alg-absent", "info", "No alg member: the verifier must choose the algorithm itself (recommended)."));
  if (j.kid !== undefined)
    out.push(
      typeof j.kid === "string" && j.kid ? ck("kid", "pass", "kid is present.") : ck("kid", "fail", "kid must be a non-empty string."),
    );
  // certificate members
  if (j.x5c !== undefined) {
    if (!Array.isArray(j.x5c) || j.x5c.length === 0 || j.x5c.some((c) => typeof c !== "string" || !/^[A-Za-z0-9+/]+={0,2}$/.test(c)))
      out.push(ck("x5c", "fail", "x5c must be a non-empty array of standard-Base64 DER certificates (not Base64URL)."));
    else if (structural) {
      try {
        const bin = atob(j.x5c[0] as string);
        const der = Uint8Array.from(bin, (c) => c.charCodeAt(0));
        const cert = spkiToJwk(spkiFromCertificate(der));
        const same = JSON.stringify(Object.entries(cert).sort()) === JSON.stringify(Object.entries(pickPub(j as Jwk, cert)).sort());
        out.push(
          same
            ? ck("x5c-match", "pass", "The first x5c certificate holds this public key.")
            : ck("x5c-match", "fail", "The first x5c certificate holds a different public key than the JWK."),
        );
      } catch {
        out.push(ck("x5c", "fail", "The first x5c entry is not a parseable X.509 certificate."));
      }
    }
  }
  for (const m of ["x5t", "x5t#S256"])
    if (m in j) {
      try {
        const len = b64uDecode(String(j[m]), m).length;
        out.push(
          len === (m === "x5t" ? 20 : 32)
            ? ck(m, "pass", `${m} has the right length.`)
            : ck(m, "fail", `${m} must decode to ${m === "x5t" ? 20 : 32} bytes (got ${len}).`),
        );
      } catch {
        out.push(ck(m, "fail", `${m} is not Base64URL.`));
      }
    }
  if (typeof j.x5u === "string" && !/^https:\/\//i.test(j.x5u))
    out.push(ck("x5u", "fail", "x5u must be an https URL (RFC 7517 4.6). Never fetch it blindly."));
  const unknown = Object.keys(j).filter((k) => !KNOWN.has(k));
  if (unknown.length)
    out.push(ck("unknown-members", "info", `Extra members (allowed, ignored by verifiers): ${unknown.join(", ").slice(0, 100)}.`));
  // publication rules
  if (r.publicOnly && hasPriv)
    out.push(
      ck(
        "private-material",
        "fail",
        `The key contains private material (${kty === "oct" ? "k" : (PRIVATE_BY_KTY[kty] ?? []).filter((m) => m in j).join(", ")}): it must never be published. Extract the public key.`,
      ),
    );
  else if (r.requirePrivate && !hasPriv)
    out.push(ck("private-missing", "fail", "A private key was expected but only public members are present."));
  else if (hasPriv)
    out.push(ck("private-material", "warn", "This key contains private material. Handle it as a secret and never publish it."));
  if (r.expectUse && j.use !== undefined && j.use !== r.expectUse)
    out.push(ck("expect-use", "fail", `use is ${String(j.use)} but ${r.expectUse} was expected.`));
  if (r.expectAlg && j.alg !== undefined && j.alg !== r.expectAlg)
    out.push(ck("expect-alg", "fail", `alg is ${String(j.alg)} but ${r.expectAlg} was expected.`));
  return { checks: out, summary: structural ? summarizeJwk(j as Jwk) : null };
}

const pickPub = (j: Jwk, like: Jwk): Jwk => Object.fromEntries(Object.keys(like).map((k) => [k, j[k]])) as Jwk;
function Buffer_eq(a: Uint8Array, b: Uint8Array): boolean {
  return a.length === b.length && a.every((v, i) => v === b[i]);
}

export interface SetReport {
  checks: Check[];
  keys: {
    index: number;
    kid: string | null;
    kty: string;
    crv?: string;
    use?: string;
    alg?: string;
    bits: number | null;
    thumbprint: string | null;
    private: boolean;
    ok: boolean;
  }[];
}
/** Validates a whole JWKS: set shape, duplicate/missing kid, use mixing, private members, plus every key. */
export async function validateJwks(raw: unknown, r: JwkRules & { requireKid?: boolean } = {}, dupes: string[] = []): Promise<SetReport> {
  const checks: Check[] = [];
  if (dupes.length) checks.push(ck("duplicate-members", "fail", `Duplicate member names (${dupes.join(", ")}) somewhere in the JSON.`));
  if (!isObject(raw) || !Array.isArray(raw.keys))
    return { checks: [...checks, ck("keys", "fail", 'A JWKS must be a JSON object with a "keys" array.')], keys: [] };
  const arr = raw.keys as unknown[];
  checks.push(
    ck(
      "keys",
      arr.length ? "pass" : "warn",
      arr.length ? `The set has ${arr.length} key(s).` : "The set is empty: no token can be verified with it.",
    ),
  );
  if (arr.length > 200)
    return { checks: [...checks, ck("size", "fail", "More than 200 keys: refused (denial-of-service guard).")], keys: [] };
  const extra = Object.keys(raw).filter((k) => k !== "keys");
  if (extra.length) checks.push(ck("extra-members", "info", `Extra top-level members: ${extra.join(", ").slice(0, 80)}.`));
  const keys: SetReport["keys"] = [];
  const kids = new Map<string, number>();
  const uses = new Set<string>();
  for (const [index, k] of arr.entries()) {
    const rep = validateJwk(k, { publicOnly: r.publicOnly ?? true, expectUse: r.expectUse, expectAlg: undefined }, []);
    const j = isObject(k) ? (k as Jwk) : null;
    const bad = rep.checks.filter((c) => c.status === "fail");
    for (const c of rep.checks.filter((c) => c.status === "fail" || c.status === "warn"))
      checks.push(
        ck(
          `key-${index}-${c.id}`,
          c.status,
          `Key ${index}${typeof j?.kid === "string" ? ` (kid ${j.kid.slice(0, 40)})` : ""}: ${c.message}`,
        ),
      );
    const kid = typeof j?.kid === "string" ? j.kid : null;
    if (kid) kids.set(kid, (kids.get(kid) ?? 0) + 1);
    else
      checks.push(
        ck(
          `key-${index}-kid`,
          r.requireKid ? "fail" : "warn",
          `Key ${index} has no kid: verifiers cannot select it when the set has several keys.`,
        ),
      );
    if (typeof j?.use === "string") uses.add(j.use);
    let tp: string | null = null;
    if (rep.summary && j)
      try {
        tp = await thumbprint(j);
      } catch {
        tp = null;
      }
    keys.push({
      index,
      kid,
      kty: String(j?.kty ?? "?"),
      ...(typeof j?.crv === "string" ? { crv: j.crv } : {}),
      ...(typeof j?.use === "string" ? { use: j.use } : {}),
      ...(typeof j?.alg === "string" ? { alg: j.alg } : {}),
      bits: rep.summary?.bits ?? null,
      thumbprint: tp,
      private: !!rep.summary?.containsPrivateMaterial,
      ok: bad.length === 0,
    });
  }
  for (const [kid, n] of kids)
    if (n > 1) checks.push(ck("duplicate-kid", "fail", `kid "${kid.slice(0, 40)}" appears ${n} times: the key to use becomes ambiguous.`));
  const tps = new Map<string, number[]>();
  for (const k of keys) if (k.thumbprint) tps.set(k.thumbprint, [...(tps.get(k.thumbprint) ?? []), k.index]);
  for (const [, idx] of tps)
    if (idx.length > 1)
      checks.push(ck("duplicate-key", "warn", `Keys ${idx.join(", ")} are the same key material published more than once.`));
  if (uses.size > 1)
    checks.push(ck("mixed-use", "info", "The set mixes use values (sig and enc): fine, but select by use when looking up a key."));
  if (!checks.some((c) => c.status === "fail")) checks.push(ck("overall", "pass", "No blocking problem found."));
  return { checks, keys };
}

/** Public JWKS text from keys: private members removed. */
export const publicSet = (keys: Jwk[]): { keys: Jwk[] } => ({ keys: keys.map((k) => publicJwk(k) ?? k) });

/** Parses PEM certificate chain input into DER blocks. */
export const certBlocks = (pem: string) => pemBlocks(pem).filter((b) => b.label === "CERTIFICATE");
export { utf8 };
