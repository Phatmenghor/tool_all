/* JWK and JWKS tools: generators, viewers, validators, thumbprints, key ids, PEM/DER/X.509 converters, comparison and rotation simulation. */
import { textIn } from "../../shared/opts";
import type { Opts } from "../../shared/opts";
import { b64Any, b64uEncode, checkText, fromHex, randomBytes, toHex, toB64, type Bytes } from "../core/bytes";
import { ck, humanDuration, isoUtc, needTime, nowSeconds, verdictOf } from "../core/claims";
import { derOid, pemBlocks, seq, OID, spkiFromCertificate } from "../core/der";
import { failErr, type Pair } from "../core/errors";
import { FX_CERT_PEM, FX_JWKS_TEXT, FX_KEYS, FX_NOW } from "../core/fixtures";
import { isObject } from "../core/jwt";
import {
  generateJwk,
  jwkToPem,
  jwkToPkcs8,
  jwkToSpki,
  parseKeys,
  pkcs8ToJwk,
  publicJwk,
  spkiToJwk,
  thumbprint,
  thumbprintInput,
  describeJwk,
  selectKey,
  type GenSpec,
  type Jwk,
} from "../core/keys";
import { ktyForAlg, readRawJwk, readRawJwks, summarizeJwk, validateJwk, validateJwks } from "../core/jwkset";
import { ALG_TABLE } from "../core/sign";
import { bool, form, num, select, text, textarea, type JwtOption, type JwtTool } from "../core/spec";
import { certFacts, certThumbprints, selfSignedCertificate } from "../core/x509";

const j = (v: unknown) => JSON.stringify(v);
const pubJwk = (k: keyof typeof FX_KEYS) => j(FX_KEYS[k].publicJwk);
const privJwk = (k: keyof typeof FX_KEYS) => j(FX_KEYS[k].privateJwk);
const noteSecret: Pair = [
  "Private keys are generated or read only in your browser and are never stored or sent anywhere.",
  "កូនសោឯកជនត្រូវបានបង្កើត ឬអានតែក្នុងកម្មវិធីរុករក ហើយមិនត្រូវបានរក្សាទុក ឬផ្ញើទៅកន្លែងណាទេ។",
];
const unknownLimit = (extra: Pair): Pair => [`${extra[0]} ${noteSecret[0]}`, `${extra[1]} ${noteSecret[1]}`];

const jwkBox = (help?: Pair): JwtOption =>
  textarea("jwk", {
    required: true,
    label: ["Key (JWK or PEM)", "កូនសោ (JWK ឬ PEM)"],
    help: help ?? [
      "A JWK as JSON, or a PEM public key, private key or certificate. Stays in your browser.",
      "JWK ជា JSON ឬ PEM កូនសោសាធារណៈ ឯកជន ឬវិញ្ញាបនបត្រ។ នៅក្នុងកម្មវិធីរុករក។",
    ],
  });
const jwksBox = (): JwtOption =>
  textarea("jwks", {
    required: true,
    label: ["JWKS", "JWKS"],
    help: ['A JSON Web Key Set: {"keys": [...]}.', 'សំណុំ JSON Web Key៖ {"keys": [...]}។'],
  });
const kidModeOpt = select("kidMode", ["thumbprint", "random", "none"], "thumbprint", {
  label: ["Key ID (kid) source", "ប្រភព kid"],
  help: [
    "thumbprint = RFC 7638 SHA-256 thumbprint (stable and unique), random = 96-bit random id, none = no kid.",
    "thumbprint = RFC 7638 SHA-256 (ស្ថិរភាព និងតែមួយគត់) random = id ចៃដន្យ 96 ប៊ីត none = គ្មាន kid។",
  ],
});
const useOpt = select("use", ["", "sig", "enc"], "", {
  label: ["Key use", "ការប្រើកូនសោ"],
  help: [
    "Optional use member: sig (signing) or enc (encryption). Empty omits it.",
    "សមាជិក use ជាជម្រើស៖ sig (ចុះហត្ថលេខា) ឬ enc (អ៊ិនគ្រីប)។ ទទេមិនដាក់។",
  ],
});
const algText = text("alg", "", {
  label: ["Algorithm (alg) member", "សមាជិក alg"],
  help: ["Optional alg member, such as RS256 or ES256. Must fit the key type.", "សមាជិក alg ជាជម្រើស ដូចជា RS256 ឬ ES256។ ត្រូវសមនឹងប្រភេទកូនសោ។"],
});

// ---------------------------------------------------------------------------------------------- generators
const EC_CURVES = ["P-256", "P-384", "P-521", "secp256k1"] as const;
const OKP_CURVES = ["Ed25519", "Ed448", "X25519", "X448"] as const;

async function finishKey(o: Opts, key: Jwk, extra: { use?: string; alg?: string } = {}) {
  const use = extra.use ?? o.str("use", "") ?? "";
  const alg = extra.alg ?? o.str("alg", "") ?? "";
  if (alg) {
    const need = ktyForAlg(alg);
    if (!need) failErr("badOption", { name: "alg", reason: "unknown algorithm" });
    if (need !== key.kty && !(need === "EC" && key.kty === "OKP"))
      failErr("badOption", { name: "alg", reason: `${alg} needs a ${need} key, not ${key.kty}` });
  }
  const mode = o.choice("kidMode", ["thumbprint", "random", "none"], "thumbprint");
  const kid = mode === "thumbprint" ? await thumbprint(key) : mode === "random" ? b64uEncode(randomBytes(12)) : "";
  const out: Jwk = { ...key, ...(kid ? { kid } : {}), ...(use ? { use } : {}), ...(alg ? { alg } : {}) };
  const pub = publicJwk(out);
  return {
    privateJwk: out,
    ...(pub ? { publicJwk: pub, publicPem: jwkToPem(pub, "public") } : {}),
    ...(key.kty !== "oct" ? { privatePem: jwkToPem(out, "private") } : {}),
    thumbprintSha256: await thumbprint(key),
    key: { type: describeJwk(key).type, bits: describeJwk(key).bits, strength: describeJwk(key).strength },
    warning: "privateJwk is a SECRET. Copy it to a secret store now: it is not saved anywhere. Publish only publicJwk.",
  };
}
function genSpec(o: Opts, kty: string): GenSpec {
  if (kty === "RSA") return { kty, bits: Number(o.choice("bits", ["2048", "3072", "4096"], "2048")) };
  if (kty === "EC") return { kty, crv: o.choice("curve", EC_CURVES, "P-256") };
  if (kty === "OKP") return { kty, crv: o.choice("curve", OKP_CURVES, "Ed25519") };
  if (kty === "oct") return { kty, bits: o.int("bits", 256, 112, 8192) };
  return failErr("badOption", { name: "kty", reason: "unsupported" });
}
const bitsRsa = select("bits", ["2048", "3072", "4096"], "2048", {
  label: ["RSA key size (bits)", "ទំហំកូនសោ RSA (ប៊ីត)"],
  help: [
    "RSA modulus size. 2048 is the minimum; 3072 or more for long-lived keys.",
    "ទំហំ modulus RSA។ 2048 គឺអប្បបរមា 3072 ឡើងទៅសម្រាប់កូនសោអាយុវែង។",
  ],
});
const bitsOct = num("bits", 256, 112, 8192, {
  label: ["Secret size (bits)", "ទំហំសម្ងាត់ (ប៊ីត)"],
  help: [
    "Symmetric key size, a multiple of 8. 256 bits or more for HS256, 384 for HS384, 512 for HS512.",
    "ទំហំកូនសោស៊ីមេទ្រី ពហុគុណនៃ 8។ 256 ប៊ីតឡើងទៅសម្រាប់ HS256 384 សម្រាប់ HS384 512 សម្រាប់ HS512។",
  ],
});
const curveOpt = (values: readonly string[], def: string): JwtOption =>
  select("curve", values, def, { label: ["Curve", "ខ្សែកោង"], help: ["The elliptic curve of the key.", "ខ្សែកោងអេលីបទិកនៃកូនសោ។"] });
const genLimits: Pair = unknownLimit([
  "Keys come from the browser CSPRNG (WebCrypto, or noble for secp256k1/Ed25519/Ed448). RSA is limited to 2048, 3072 and 4096 bits.",
  "កូនសោមកពី CSPRNG របស់កម្មវិធីរុករក។ RSA កំណត់ត្រឹម 2048 3072 និង 4096 ប៊ីត។",
]);

const genTool = (
  nameKh: string,
  kty: string,
  options: JwtOption[],
  overview: Pair,
  purpose: Pair,
  whenToUse: Pair,
  useCase: Pair,
  samples: JwtTool["samples"],
  related: string,
  verifyCommand: string,
): JwtTool => ({
  nameKh,
  family: "jwk",
  overview,
  purpose,
  whenToUse,
  useCase,
  options,
  samples,
  random: true,
  emitsKeys: true,
  related,
  limits: genLimits,
  run: form(async (o) => finishKey(o, await generateJwk(genSpec(o, kty)))),
  verifyCommand,
  verifyLabel: ["Check the public key with OpenSSL", "ពិនិត្យកូនសោសាធារណៈដោយ OpenSSL"],
});
const SH_CHECK = 'echo "$PUBLIC_PEM" | openssl pkey -pubin -text -noout';

// ---------------------------------------------------------------------------------------------- viewer / editor / validator
const asJwk = (text: string, kid?: string): Jwk => selectKey(parseKeys(checkText(text, 500_000)), kid).jwk;

async function viewReport(o: Opts) {
  const key = asJwk(textIn(o, "jwk", true, undefined, "a key"));
  const pub = publicJwk(key);
  const tp = await thumbprint(key);
  return {
    summary: summarizeJwk(key),
    thumbprintSha256: tp,
    thumbprintUri: `urn:ietf:params:oauth:jwk-thumbprint:sha-256:${tp}`,
    ...(pub ? { publicJwk: pub } : { publicJwk: null, note: "A symmetric (oct) key has no public half." }),
    suggestions: [
      ...(typeof key.d === "string" || key.kty === "oct"
        ? ["This key contains private material: never publish it; extract the public key instead."]
        : []),
      ...(!key.kid ? ["Add a kid (for example the thumbprint) so verifiers can select this key from a set."] : []),
      ...(!key.use && !key.key_ops ? ["Consider adding use (sig or enc) to prevent using the key for the wrong purpose."] : []),
    ],
  };
}

async function editRun(o: Opts) {
  const key: Jwk = { ...asJwk(textIn(o, "jwk", true, undefined, "a key")) };
  const changes: string[] = [];
  const set = (k: string, v: unknown, label = k) => {
    if (v === "" || v === undefined) return;
    if (JSON.stringify(key[k]) !== JSON.stringify(v)) changes.push(`${key[k] === undefined ? "added" : "changed"} ${label}`);
    key[k] = v;
  };
  set("kid", o.str("kid", ""));
  set("use", o.str("use", ""));
  set("alg", o.str("alg", ""));
  const ops = (o.str("keyOps", "") ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  if (ops.length) set("key_ops", ops);
  const extra = (o.str("extra", "") ?? "").trim();
  if (extra) {
    let v: unknown;
    try {
      v = JSON.parse(extra);
    } catch {
      failErr("badJson", { what: "The extra members", reason: "syntax error" });
    }
    if (!isObject(v)) failErr("notObject", { what: "The extra members" });
    for (const [k, val] of Object.entries(v as Record<string, unknown>)) {
      if (["kty", "n", "e", "x", "y", "crv", "k", "d", "p", "q", "dp", "dq", "qi"].includes(k))
        failErr("badOption", { name: "extra", reason: `${k} is key material and cannot be edited here` });
      set(k, val);
    }
  }
  for (const r of (o.str("remove", "") ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean)) {
    if (["kty", "n", "e", "x", "y", "crv", "k"].includes(r))
      failErr("badOption", { name: "remove", reason: `${r} is required key material` });
    if (r in key) {
      delete key[r];
      changes.push(`removed ${r}`);
    }
  }
  if (o.bool("stripPrivate", false)) {
    const pub = publicJwk(key);
    if (!pub) failErr("badKey", { reason: "a symmetric key has no public half" });
    for (const k of Object.keys(key)) if (!(k in pub!)) delete key[k];
    changes.push("removed private members");
  }
  const rep = validateJwk(key, {});
  return { jwk: key, changes, validation: { ...verdictOf(rep.checks), checks: rep.checks.filter((c) => c.status !== "pass") } };
}

async function validateRun(o: Opts) {
  const { jwk, dupes } = readRawJwk(textIn(o, "jwk", true, undefined, "a key"));
  const r = validateJwk(
    jwk,
    {
      publicOnly: o.bool("publicOnly", false),
      expectUse: o.str("expectUse", "") || undefined,
      expectAlg: o.str("expectAlg", "") || undefined,
    },
    dupes,
  );
  return { ...verdictOf(r.checks), checks: r.checks, ...(r.summary ? { summary: r.summary } : {}) };
}

// ---------------------------------------------------------------------------------------------- JWKS
const ALG_SPEC = (alg: string): { spec: GenSpec; use: string } => {
  if (/^(RS|PS)\d{3}$/.test(alg)) return { spec: { kty: "RSA", bits: 2048 }, use: "sig" };
  const map: Record<string, GenSpec> = {
    ES256: { kty: "EC", crv: "P-256" },
    ES384: { kty: "EC", crv: "P-384" },
    ES512: { kty: "EC", crv: "P-521" },
    ES256K: { kty: "EC", crv: "secp256k1" },
    EdDSA: { kty: "OKP", crv: "Ed25519" },
  };
  if (map[alg]) return { spec: map[alg], use: "sig" };
  if (alg.startsWith("RSA-OAEP")) return { spec: { kty: "RSA", bits: 2048 }, use: "enc" };
  if (alg.startsWith("ECDH-ES")) return { spec: { kty: "EC", crv: "P-256" }, use: "enc" };
  return failErr("badOption", {
    name: "algorithms",
    reason: `${alg.slice(0, 30)} cannot be published in a public JWKS (symmetric or unknown)`,
  });
};
async function jwksGenRun(o: Opts) {
  const algs = (o.str("algorithms", "RS256\nES256\nEdDSA") ?? "").split(/[\s,]+/).filter(Boolean);
  if (!algs.length || algs.length > 10) failErr("badOption", { name: "algorithms", reason: "list 1 to 10 algorithms" });
  const pub: Jwk[] = [];
  const priv: Jwk[] = [];
  for (const alg of algs) {
    const { spec, use } = ALG_SPEC(alg);
    const k = await generateJwk(spec);
    const kid = (o.str("kidPrefix", "") ?? "") + (await thumbprint(k));
    const full: Jwk = { ...k, kid, use, alg };
    priv.push(full);
    pub.push(publicJwk(full)!);
  }
  return {
    publicJwks: { keys: pub },
    privateJwks: { keys: priv },
    count: pub.length,
    warning:
      "privateJwks holds SECRETS and is not saved anywhere: store it now. Publish only publicJwks (for example at /.well-known/jwks.json).",
  };
}
async function jwksViewRun(o: Opts) {
  const { set, dupes } = readRawJwks(textIn(o, "jwks", true, undefined, "a JWKS"));
  const v = await validateJwks(set, { publicOnly: false }, dupes);
  const keys = isObject(set) && Array.isArray(set.keys) ? (set.keys as unknown[]) : [];
  const rows = keys.map((k, i) => ({
    ...v.keys[i],
    summary: isObject(k) && typeof k.kty === "string" && v.keys[i]?.ok ? summarizeJwk(k as Jwk) : null,
  }));
  return {
    keyCount: keys.length,
    privateKeys: v.keys.filter((k) => k.private).length,
    keys: rows,
    problems: v.checks.filter((c) => c.status === "fail" || c.status === "warn"),
  };
}
async function jwksValidateRun(o: Opts) {
  const { set, dupes } = readRawJwks(textIn(o, "jwks", true, undefined, "a JWKS"));
  const r = await validateJwks(
    set,
    { publicOnly: o.bool("publicOnly", true), requireKid: o.bool("requireKid", true), expectUse: o.str("expectUse", "") || undefined },
    dupes,
  );
  return { ...verdictOf(r.checks), checks: r.checks, keys: r.keys };
}
async function finderRun(o: Opts) {
  const { set } = readRawJwks(textIn(o, "jwks", true, undefined, "a JWKS"));
  const v = await validateJwks(set, { publicOnly: false });
  let kid = o.str("kid", "") ?? "";
  let alg = o.str("alg", "") ?? "";
  const use = o.str("use", "") ?? "";
  const kty = o.str("kty", "") ?? "";
  const tpWanted = o.str("thumbprint", "") ?? "";
  let fromToken: unknown = null;
  const token = (o.str("token", "") ?? "").trim();
  if (token) {
    const h = token.startsWith("{") ? null : token.split(".")[0];
    try {
      const hdr = h ? (JSON.parse(atob(h.replace(/-/g, "+").replace(/_/g, "/"))) as Record<string, unknown>) : null;
      if (hdr) {
        if (!kid && typeof hdr.kid === "string") kid = hdr.kid;
        if (!alg && typeof hdr.alg === "string") alg = hdr.alg;
        fromToken = {
          kid: hdr.kid ?? null,
          alg: hdr.alg ?? null,
          notice:
            "Header values were only decoded to search the set: the token was NOT verified. Use a verification tool with the selected key.",
        };
      }
    } catch {
      failErr("notJwt");
    }
  }
  if (!kid && !alg && !use && !kty && !tpWanted)
    failErr("badOption", { name: "kid", reason: "give at least one search criterion or a token" });
  const keys = isObject(set) && Array.isArray(set.keys) ? (set.keys as Jwk[]) : [];
  const matches = v.keys.filter((k, i) => {
    const key = keys[i];
    if (!isObject(key)) return false;
    if (kid && key.kid !== kid) return false;
    if (use && key.use !== undefined && key.use !== use) return false;
    if (kty && key.kty !== kty) return false;
    if (alg) {
      if (typeof key.alg === "string" ? key.alg !== alg : ktyForAlg(alg) !== key.kty) return false;
      if (alg in ALG_TABLE && ALG_TABLE[alg].crv && ALG_TABLE[alg].family !== "EdDSA" && key.crv !== ALG_TABLE[alg].crv) return false;
    }
    if (tpWanted && k.thumbprint !== tpWanted) return false;
    return true;
  });
  return {
    criteria: { kid: kid || null, alg: alg || null, use: use || null, kty: kty || null, thumbprint: tpWanted || null },
    ...(fromToken ? { fromToken } : {}),
    matchCount: matches.length,
    ambiguous: matches.length > 1,
    matches: matches.map((m) => ({
      index: m.index,
      kid: m.kid,
      kty: m.kty,
      crv: m.crv ?? null,
      use: m.use ?? null,
      alg: m.alg ?? null,
      thumbprint: m.thumbprint,
    })),
    advice:
      matches.length === 0
        ? "No key matches: a verifier must reject the token (do not fall back to another key)."
        : matches.length > 1
          ? "Several keys match: the set is ambiguous; add kid values and verify against the exact one."
          : "Exactly one key matches.",
  };
}

function rotationRun(o: Opts) {
  const start = needTime(o.str("start", "") || FX_NOW, "start");
  const rotateH = o.num("rotationDays", 30, 1, 3650) * 24;
  const leadH = o.num("publishLeadHours", 48, 0, 24 * 365);
  const ttlH = o.num("cacheTtlHours", 24, 0, 24 * 90);
  const lifeH = o.num("maxTokenLifetimeHours", 24, 0, 24 * 365);
  const cycles = o.int("cycles", 4, 1, 24);
  const H = 3600;
  const keys = Array.from({ length: cycles + 1 }, (_, i) => {
    const activeFrom = start + i * rotateH * H;
    const activeUntil = activeFrom + rotateH * H;
    const kid = `demo-key-${isoUtc(activeFrom)!.slice(0, 10)}`;
    return {
      kid,
      publishedAt: i === 0 ? start : activeFrom - leadH * H,
      signsFrom: activeFrom,
      signsUntil: activeUntil,
      removedAt: activeUntil + (lifeH + ttlH) * H,
    };
  });
  const findings = [];
  findings.push(
    leadH >= ttlH
      ? ck(
          "publish-lead",
          "pass",
          `The next key is published ${leadH}h before it signs; consumers cache the set for at most ${ttlH}h, so every cache sees it first.`,
        )
      : ck(
          "publish-lead",
          "fail",
          `The next key is published only ${leadH}h before it signs but caches live ${ttlH}h: verifiers with a stale cache will reject the first tokens. Publish at least ${ttlH}h ahead.`,
        ),
  );
  findings.push(
    lifeH >= 0
      ? ck(
          "grace",
          "info",
          `Each old key stays published ${lifeH + ttlH}h after it stops signing (token lifetime ${lifeH}h + cache ${ttlH}h) so tokens signed just before rotation still verify.`,
        )
      : ck("grace", "fail", "Negative lifetime"),
  );
  if (rotateH * H < (lifeH + ttlH) * H)
    findings.push(ck("overlap", "info", "Old and new keys overlap for more than one cycle: three or more keys are published at once."));
  const events = keys
    .flatMap((k) => [
      { at: k.publishedAt, event: "publish", kid: k.kid },
      { at: k.signsFrom, event: "start-signing", kid: k.kid },
      { at: k.signsUntil, event: "stop-signing", kid: k.kid },
      { at: k.removedAt, event: "remove-from-jwks", kid: k.kid },
    ])
    .sort((a, b) => a.at - b.at || a.event.localeCompare(b.event))
    .filter((e) => e.at <= start + (cycles + 1) * rotateH * H);
  const snapshots = events
    .filter((e) => e.event === "publish" || e.event === "remove-from-jwks")
    .map((e) => ({ at: isoUtc(e.at), jwksKids: keys.filter((k) => k.publishedAt <= e.at && k.removedAt > e.at).map((k) => k.kid) }));
  return {
    isolation: "In-memory simulation with fake key ids: no real keys are created and nothing leaves your browser.",
    settings: { rotation: humanDuration(rotateH * H), publishLead: `${leadH}h`, cacheTtl: `${ttlH}h`, maxTokenLifetime: `${lifeH}h` },
    maxKeysPublishedAtOnce: Math.max(...snapshots.map((s) => s.jwksKids.length)),
    findings: findings,
    keys: keys.map((k) => ({
      kid: k.kid,
      publishedAt: isoUtc(k.publishedAt),
      signsFrom: isoUtc(k.signsFrom),
      signsUntil: isoUtc(k.signsUntil),
      removedAt: isoUtc(k.removedAt),
    })),
    timeline: events.map((e) => ({ at: isoUtc(e.at), event: e.event, kid: e.kid })),
    jwksSnapshots: snapshots,
  };
}

// ---------------------------------------------------------------------------------------------- thumbprint / kid
const HASHES = ["SHA-256", "SHA-384", "SHA-512"] as const;
async function thumbRun(o: Opts) {
  const keys = parseKeys(checkText(textIn(o, "jwk", true, undefined, "a key"), 2_000_000));
  if (keys.length > 50) failErr("badOption", { name: "jwk", reason: "at most 50 keys" });
  const hash = o.choice("hash", HASHES, "SHA-256");
  const rows = [];
  for (const k of keys) {
    const tp = await thumbprint(k.jwk, hash);
    rows.push({
      ...(k.kid ? { kid: k.kid } : {}),
      kty: k.jwk.kty,
      hash,
      thumbprint: tp,
      uri: `urn:ietf:params:oauth:jwk-thumbprint:${hash.toLowerCase()}:${tp}`,
      canonicalInput: thumbprintInput(k.jwk),
    });
  }
  return {
    rule: "RFC 7638: SHA hash of the JSON of only the required members, sorted by name, without whitespace, then Base64URL.",
    thumbprints: rows,
  };
}
async function kidRun(o: Opts) {
  const method = o.choice("method", ["thumbprint-sha256", "thumbprint-sha256-short", "uuid-v4", "random-96", "date"], "thumbprint-sha256");
  const prefix = o.str("prefix", "") ?? "";
  let id: string;
  if (method.startsWith("thumbprint")) {
    const key = asJwk(textIn(o, "jwk", true, undefined, "a key"));
    const tp = await thumbprint(key);
    id = method.endsWith("short") ? tp.slice(0, 16) : tp;
  } else if (method === "uuid-v4") id = crypto.randomUUID();
  else if (method === "random-96") id = b64uEncode(randomBytes(12));
  else id = (isoUtc(nowSeconds(o.str("now", ""))) ?? "").slice(0, 10);
  const kid = prefix + id;
  if (kid.length > 128) failErr("badOption", { name: "prefix", reason: "kid longer than 128 characters" });
  return {
    kid,
    method,
    length: kid.length,
    advice: method.startsWith("thumbprint")
      ? "A thumbprint kid changes whenever the key changes and is identical for the same key everywhere: ideal for rotation."
      : method === "date"
        ? "Date kids collide when two keys are made on the same day: add a suffix."
        : "Random kids are unique but cannot be recomputed from the key: store them with the key.",
  };
}

// ---------------------------------------------------------------------------------------------- converters
const encode = (b: Uint8Array, enc: string) => (enc === "hex" ? toHex(b) : enc === "base64url" ? b64uEncode(b) : toB64(b));
const encOpt = select("encoding", ["base64", "base64url", "hex"], "base64", {
  label: ["DER text encoding", "ការអ៊ិនកូដអត្ថបទ DER"],
  help: ["How the DER bytes are written as text.", "របៀបសរសេរបៃ DER ជាអត្ថបទ។"],
});

function pemRun(o: Opts) {
  const key = asJwk(textIn(o, "jwk", true, undefined, "a key"));
  if (key.kty === "oct") failErr("badKey", { reason: "a symmetric (oct) key has no PEM form: its bytes are the secret itself" });
  const want = o.choice("output", ["auto", "public", "private"], "auto");
  const pub = publicJwk(key)!;
  const priv = typeof key.d === "string";
  if (want === "private" && !priv) failErr("badKey", { reason: "the key has no private part" });
  return {
    keyType: describeJwk(key).type,
    publicPem: jwkToPem(pub, "public"),
    ...(priv && want !== "public" ? { privatePem: jwkToPem(key, "private"), privateFormat: "PKCS#8 (-----BEGIN PRIVATE KEY-----)" } : {}),
    publicFormat: "SubjectPublicKeyInfo (-----BEGIN PUBLIC KEY-----)",
  };
}
function fromPemRun(o: Opts) {
  const keys = parseKeys(checkText(textIn(o, "pem", true, undefined, "a PEM"), 500_000));
  const kid = o.str("kid", "") ?? "";
  const use = o.str("use", "") ?? "";
  const alg = o.str("alg", "") ?? "";
  const out = keys.map((k) => ({
    source: k.source,
    jwk: { ...k.jwk, ...(kid ? { kid } : {}), ...(use ? { use } : {}), ...(alg ? { alg } : {}) },
  }));
  return {
    count: out.length,
    keys: out.map((k) => k.jwk),
    sources: out.map((k) => k.source),
    ...(out.length === 1 ? { jwk: out[0].jwk } : {}),
    note: "PEM does not carry kid, use or alg: set them with the options if you need them.",
  };
}
function toDerRun(o: Opts) {
  const key = asJwk(textIn(o, "jwk", true, undefined, "a key"));
  const kind = o.choice("kind", ["public", "private"], "public");
  const enc = o.choice("encoding", ["base64", "base64url", "hex"], "base64");
  if (key.kty === "oct") failErr("badKey", { reason: "a symmetric (oct) key has no DER key structure" });
  if (kind === "private" && typeof key.d !== "string") failErr("badKey", { reason: "the key has no private part" });
  const der = kind === "public" ? jwkToSpki(publicJwk(key)!) : jwkToPkcs8(key);
  return {
    structure: kind === "public" ? "SubjectPublicKeyInfo (SPKI, RFC 5280)" : "PrivateKeyInfo (PKCS#8, RFC 5208)",
    bytes: der.length,
    encoding: enc,
    der: encode(der, enc),
  };
}
function pkcs1PublicToJwk(der: Uint8Array): Jwk {
  return spkiToJwk(seq(seq(derOid(OID.rsa), new Uint8Array([5, 0])), new Uint8Array([3, ...lenPrefix(der.length + 1), 0, ...der])));
}
const lenPrefix = (n: number): number[] => (n < 128 ? [n] : n < 256 ? [0x81, n] : [0x82, n >> 8, n & 255]);
function fromDerRun(o: Opts) {
  const raw = checkText(textIn(o, "der", true, undefined, "DER"), 500_000).trim();
  const bytes: Bytes | null = /^[0-9a-fA-F\s:]+$/.test(raw) && raw.replace(/[\s:]/g, "").length % 2 === 0 ? fromHex(raw) : b64Any(raw);
  if (!bytes || bytes.length < 16) failErr("badKey", { reason: "the DER text is not valid hex or Base64" });
  const kind = o.choice("kind", ["auto", "spki", "pkcs8", "pkcs1-public"], "auto");
  const tries: [string, () => Jwk][] = [
    ["spki", () => spkiToJwk(bytes!)],
    ["pkcs8", () => pkcs8ToJwk(bytes!)],
    ["pkcs1-public", () => pkcs1PublicToJwk(bytes!)],
  ];
  for (const [name, f] of tries) {
    if (kind !== "auto" && kind !== name) continue;
    try {
      const jwk = f();
      return { detectedStructure: name, jwk, keyType: describeJwk(jwk).type, containsPrivateMaterial: typeof jwk.d === "string" };
    } catch {
      /* try the next structure */
    }
  }
  return failErr("badKey", {
    reason:
      kind === "auto"
        ? "the bytes are not a SPKI, PKCS#8 or PKCS#1 public key (certificates: use the X.509 converter)"
        : `the bytes are not a valid ${kind} structure`,
  });
}
async function toX509Run(o: Opts) {
  const key = asJwk(textIn(o, "jwk", true, undefined, "a private key"));
  const cn = (o.str("commonName", "jwt-tools-demo.example.test") ?? "").trim();
  if (!cn || cn.length > 64 || /[\u0000-\u001f]/.test(cn))
    failErr("badOption", { name: "commonName", reason: "1 to 64 printable characters" });
  const notBefore = nowSeconds(o.str("now", ""));
  const days = o.int("days", 365, 1, 3650);
  const pem = await selfSignedCertificate(key, { commonName: cn, notBefore, days });
  const der = pemBlocks(pem)[0].der;
  const t = await certThumbprints(der);
  return {
    certificate: pem,
    kind: "SELF-SIGNED test certificate (X.509 v3, no extensions): nobody vouches for it, so it proves nothing about identity.",
    facts: certFacts(der),
    x5c: toB64(der),
    "x5t#S256": t.x5tS256,
    note: "A trusted certificate for a JWK can only come from a certificate authority, which signs your public key. This tool cannot do that.",
  };
}
async function fromX509Run(o: Opts) {
  const blocks = pemBlocks(checkText(textIn(o, "certificate", true, undefined, "a certificate"), 500_000)).filter(
    (b) => b.label === "CERTIFICATE",
  );
  if (!blocks.length) failErr("badKey", { reason: "no -----BEGIN CERTIFICATE----- block found" });
  if (blocks.length > 10) failErr("badOption", { name: "certificate", reason: "at most 10 certificates" });
  const withX5c = o.bool("includeX5c", true);
  const out = [];
  for (const b of blocks) {
    const jwk = spkiToJwk(spkiFromCertificate(b.der));
    const t = await certThumbprints(b.der);
    out.push({
      facts: certFacts(b.der),
      jwk: { ...jwk, ...(withX5c ? { x5c: [toB64(b.der)] } : {}), "x5t#S256": t.x5tS256 },
      thumbprintSha256: await thumbprint(jwk),
    });
  }
  return {
    count: out.length,
    certificates: out,
    trust: {
      performed: false,
      notice:
        "The certificate was only read. Its signature, validity period, chain and revocation were NOT validated: do not treat the key as trusted because it was inside a certificate.",
    },
  };
}
async function extractRun(o: Opts) {
  const keys = parseKeys(textIn(o, "jwk", true, undefined, "a key"));
  const out = [];
  for (const k of keys) {
    const pub = publicJwk(k.jwk);
    if (!pub) failErr("badKey", { reason: "a symmetric (oct) key has no public key" });
    out.push({
      publicJwk: pub!,
      publicPem: jwkToPem(pub!, "public"),
      thumbprintSha256: await thumbprint(pub!),
      removedPrivateMembers: Object.keys(k.jwk).filter((m) => !(m in pub!)),
    });
  }
  return out.length === 1
    ? { ...out[0], note: "Safe to publish. Verify with a validator that no private member remains." }
    : { publicJwks: { keys: out.map((x) => x.publicJwk) }, details: out };
}
async function compareRun(o: Opts) {
  const a = asJwk(textIn(o, "jwk", true, undefined, "the first key"));
  const b = asJwk(textIn(o, "key2", true, undefined, "the second key"));
  const pa = publicJwk(a);
  const pb = publicJwk(b);
  const sameKty = a.kty === b.kty;
  const sameMaterial = pa && pb ? thumbprintInput(pa) === thumbprintInput(pb) : a.kty === "oct" && b.kty === "oct" && a.k === b.k;
  const metaKeys = ["kid", "use", "alg", "key_ops"];
  const metaDiff = metaKeys
    .filter((m) => JSON.stringify(a[m]) !== JSON.stringify(b[m]))
    .map((m) => ({ member: m, first: a[m] ?? null, second: b[m] ?? null }));
  const aPriv = typeof a.d === "string";
  const bPriv = typeof b.d === "string";
  return {
    sameKeyType: sameKty,
    sameKeyMaterial: sameMaterial,
    thumbprintsEqual: sameMaterial,
    thumbprintSha256: { first: await thumbprint(a), second: await thumbprint(b) },
    privateParts: { first: aPriv || a.kty === "oct", second: bPriv || b.kty === "oct" },
    relationship: !sameMaterial
      ? "different keys"
      : aPriv === bPriv
        ? "same key (identical public material)"
        : "key pair: one is the private key, the other its public half",
    differentMetadata: metaDiff,
  };
}

// ---------------------------------------------------------------------------------------------- registry
const hasKh = (en: string, kh: string): Pair => [en, kh];
const PEM_VERIFY = 'echo "$PUBLIC_PEM" | openssl pkey -pubin -noout -text | head -5';
const rsaPemFx = FX_KEYS.rsa.publicPem;

export const jwkTools: Record<string, JwtTool> = {
  "jwk-generator": {
    nameKh: "កម្មវិធីបង្កើត JWK",
    family: "jwk",
    overview: hasKh(
      "Generate a fresh JWK of any type (RSA, EC, OKP or symmetric) with a thumbprint kid, plus its public JWK and PEM.",
      "បង្កើត JWK ថ្មីគ្រប់ប្រភេទ (RSA EC OKP ឬស៊ីមេទ្រី) ជាមួយ kid ពី thumbprint ព្រមទាំង JWK សាធារណៈ និង PEM របស់វា។",
    ),
    purpose: hasKh(
      "Create test or development keys in the right format without any command-line tool.",
      "បង្កើតកូនសោសាកល្បង ឬអភិវឌ្ឍន៍ក្នុងទម្រង់ត្រឹមត្រូវដោយមិនប្រើឧបករណ៍បន្ទាត់ពាក្យបញ្ជា។",
    ),
    whenToUse: hasKh(
      "Use it when you need a key and are not sure which type fits your algorithm.",
      "ប្រើពេលអ្នកត្រូវការកូនសោ ហើយមិនប្រាកដថាប្រភេទណាសមនឹងក្បួនដោះស្រាយរបស់អ្នក។",
    ),
    useCase: hasKh(
      "Make an ES256 key pair for a staging issuer and publish only the public JWK.",
      "បង្កើតគូកូនសោ ES256 សម្រាប់ issuer សាកល្បង ហើយបោះពុម្ពតែ JWK សាធារណៈ។",
    ),
    options: [
      select("kty", ["RSA", "EC", "OKP", "oct"], "EC", {
        label: ["Key type (kty)", "ប្រភេទកូនសោ (kty)"],
        help: [
          "RSA, EC (P-curves, secp256k1), OKP (Ed25519, Ed448, X25519, X448) or oct (symmetric).",
          "RSA EC (P-curves secp256k1) OKP (Ed25519 Ed448 X25519 X448) ឬ oct (ស៊ីមេទ្រី)។",
        ],
      }),
      num("bits", 2048, 112, 8192, {
        label: ["Size (bits)", "ទំហំ (ប៊ីត)"],
        help: [
          "RSA: 2048, 3072 or 4096. oct: a multiple of 8. Ignored for EC and OKP.",
          "RSA៖ 2048 3072 ឬ 4096។ oct៖ ពហុគុណនៃ 8។ មិនប្រើសម្រាប់ EC និង OKP។",
        ],
      }),
      select("curve", [...EC_CURVES, ...OKP_CURVES], "P-256", {
        label: ["Curve", "ខ្សែកោង"],
        help: ["Used by EC and OKP keys. EC: P-256, P-384, P-521, secp256k1. OKP: Ed25519, Ed448, X25519, X448.", "ប្រើដោយកូនសោ EC និង OKP។"],
      }),
      useOpt,
      algText,
      kidModeOpt,
    ],
    run: form(async (o) => {
      const kty = o.choice("kty", ["RSA", "EC", "OKP", "oct"], "EC");
      const spec: GenSpec =
        kty === "RSA"
          ? { kty, bits: o.int("bits", 2048) }
          : kty === "oct"
            ? { kty, bits: o.int("bits", 256, 112, 8192) }
            : kty === "EC"
              ? { kty, crv: o.choice("curve", EC_CURVES, "P-256") }
              : { kty, crv: o.choice("curve", OKP_CURVES, "Ed25519") };
      return finishKey(o, await generateJwk(spec));
    }),
    samples: [
      { kty: "EC", curve: "P-256", use: "sig", alg: "ES256" },
      { kty: "oct", bits: 512, alg: "HS512", kidMode: "random" },
    ],
    random: true,
    emitsKeys: true,
    related: "jwks-generator",
    limits: genLimits,
    verifyCommand: SH_CHECK,
    verifyLabel: ["Check the public key with OpenSSL", "ពិនិត្យកូនសោសាធារណៈដោយ OpenSSL"],
  },
  "rsa-jwk-generator": genTool(
    "កម្មវិធីបង្កើត RSA JWK",
    "RSA",
    [bitsRsa, useOpt, algText, kidModeOpt],
    hasKh(
      "Generate an RSA JWK (2048, 3072 or 4096 bits) with public JWK and PEM.",
      "បង្កើត RSA JWK (2048 3072 ឬ 4096 ប៊ីត) ជាមួយ JWK សាធារណៈ និង PEM។",
    ),
    hasKh("Get RSA keys for RS256/PS256 signing or RSA-OAEP encryption.", "ទទួលបានកូនសោ RSA សម្រាប់ចុះហត្ថលេខា RS256/PS256 ឬអ៊ិនគ្រីប RSA-OAEP។"),
    hasKh(
      "Use it for RSA-based identity providers and legacy interoperability.",
      "ប្រើសម្រាប់ identity provider ផ្អែកលើ RSA និងការធ្វើការជាមួយប្រព័ន្ធចាស់។",
    ),
    hasKh("Create a 3072-bit RS256 signing key for an internal issuer.", "បង្កើតកូនសោចុះហត្ថលេខា RS256 3072 ប៊ីតសម្រាប់ issuer ផ្ទៃក្នុង។"),
    [
      { bits: "2048", use: "sig", alg: "RS256" },
      { bits: "3072", use: "enc", alg: "RSA-OAEP-256", kidMode: "random" },
    ],
    "jwk-generator",
    SH_CHECK,
  ),
  "ec-jwk-generator": genTool(
    "កម្មវិធីបង្កើត EC JWK",
    "EC",
    [curveOpt(EC_CURVES, "P-256"), useOpt, algText, kidModeOpt],
    hasKh("Generate an elliptic-curve JWK on P-256, P-384, P-521 or secp256k1.", "បង្កើត JWK ខ្សែកោងអេលីបទិកលើ P-256 P-384 P-521 ឬ secp256k1។"),
    hasKh(
      "Get short, fast keys for ES256, ES384, ES512 or ES256K signing and ECDH-ES encryption.",
      "ទទួលបានកូនសោខ្លី និងលឿនសម្រាប់ចុះហត្ថលេខា ES256 ES384 ES512 ES256K និងអ៊ិនគ្រីប ECDH-ES។",
    ),
    hasKh(
      "Use P-256 for most services; use secp256k1 only where ES256K is required.",
      "ប្រើ P-256 សម្រាប់សេវាភាគច្រើន ហើយប្រើ secp256k1 តែពេលតម្រូវ ES256K។",
    ),
    hasKh(
      "Create a P-384 key pair for a service that must meet a higher security level.",
      "បង្កើតគូកូនសោ P-384 សម្រាប់សេវាដែលត្រូវការកម្រិតសុវត្ថិភាពខ្ពស់ជាង។",
    ),
    [
      { curve: "P-256", use: "sig", alg: "ES256" },
      { curve: "secp256k1", alg: "ES256K", kidMode: "none" },
    ],
    "jwk-generator",
    SH_CHECK,
  ),
  "okp-jwk-generator": genTool(
    "កម្មវិធីបង្កើត OKP JWK",
    "OKP",
    [curveOpt(OKP_CURVES, "Ed25519"), useOpt, algText, kidModeOpt],
    hasKh(
      "Generate an OKP JWK: Ed25519 or Ed448 for EdDSA, X25519 or X448 for ECDH.",
      "បង្កើត OKP JWK៖ Ed25519 ឬ Ed448 សម្រាប់ EdDSA X25519 ឬ X448 សម្រាប់ ECDH។",
    ),
    hasKh(
      "Get Edwards and Montgomery curve keys (RFC 8037) for deterministic, fast signatures or key agreement.",
      "ទទួលបានកូនសោខ្សែកោង Edwards និង Montgomery (RFC 8037) សម្រាប់ហត្ថលេខាលឿន និង deterministic ឬការព្រមព្រៀងកូនសោ។",
    ),
    hasKh("Use it for EdDSA signing or X25519 recipients of ECDH-ES JWE.", "ប្រើសម្រាប់ចុះហត្ថលេខា EdDSA ឬអ្នកទទួល X25519 នៃ JWE ECDH-ES។"),
    hasKh("Make an Ed25519 key for a modern API issuer.", "បង្កើតកូនសោ Ed25519 សម្រាប់ API issuer ទំនើប។"),
    [
      { curve: "Ed25519", use: "sig", alg: "EdDSA" },
      { curve: "X25519", use: "enc", alg: "ECDH-ES" },
    ],
    "jwk-generator",
    SH_CHECK,
  ),
  "symmetric-jwk-generator": genTool(
    "កម្មវិធីបង្កើត JWK ស៊ីមេទ្រី (oct)",
    "oct",
    [bitsOct, algText, kidModeOpt],
    hasKh(
      "Generate a random symmetric (oct) JWK for HMAC signing or AES key wrap.",
      "បង្កើត JWK ស៊ីមេទ្រី (oct) ចៃដន្យសម្រាប់ចុះហត្ថលេខា HMAC ឬ AES key wrap។",
    ),
    hasKh(
      "Get a high-entropy secret in JWK form, sized for HS256/384/512 or A128/192/256KW.",
      "ទទួលបានសម្ងាត់ entropy ខ្ពស់ក្នុងទម្រង់ JWK ទំហំសមនឹង HS256/384/512 ឬ A128/192/256KW។",
    ),
    hasKh(
      "Use it for services that share one secret; prefer asymmetric keys when verifiers must not be able to sign.",
      "ប្រើសម្រាប់សេវាដែលចែករំលែកសម្ងាត់តែមួយ។ ប្រើកូនសោ asymmetric ពេលអ្នកផ្ទៀងផ្ទាត់មិនត្រូវអាចចុះហត្ថលេខា។",
    ),
    hasKh("Create a 512-bit HS512 secret for two internal services.", "បង្កើតសម្ងាត់ HS512 512 ប៊ីតសម្រាប់សេវាផ្ទៃក្នុងពីរ។"),
    [
      { bits: 256, alg: "HS256" },
      { bits: 512, alg: "HS512", kidMode: "random" },
    ],
    "jwk-generator",
    'echo "$K_B64URL" | basenc --base64url -d 2>/dev/null | wc -c   # number of secret bytes',
  ),
  "jwk-viewer": {
    nameKh: "កម្មវិធីមើល JWK",
    family: "jwk",
    overview: hasKh(
      "Read a JWK or PEM and show its type, size, members, thumbprint and warnings. Private values are shown redacted.",
      "អាន JWK ឬ PEM ហើយបង្ហាញប្រភេទ ទំហំ សមាជិក thumbprint និងការព្រមាន។ តម្លៃឯកជនត្រូវបានបិទបាំង។",
    ),
    purpose: hasKh(
      "Understand an unfamiliar key at a glance without exposing its secret members.",
      "យល់ពីកូនសោដែលមិនធ្លាប់ស្គាល់ភ្លាមៗ ដោយមិនបង្ហាញសមាជិកសម្ងាត់។",
    ),
    whenToUse: hasKh(
      "Use it when a vendor sends you a key and you want to know what it is before using it.",
      "ប្រើពេលអ្នកលក់ផ្ញើកូនសោមក ហើយអ្នកចង់ដឹងថាវាជាអ្វីមុនប្រើ។",
    ),
    useCase: hasKh(
      "Confirm that a key is 2048-bit RSA and carries a kid before adding it to a JWKS.",
      "បញ្ជាក់ថាកូនសោគឺ RSA 2048 ប៊ីត និងមាន kid មុនបន្ថែមក្នុង JWKS។",
    ),
    options: [jwkBox()],
    run: form(viewReport),
    samples: [{ jwk: pubJwk("p256") }, { jwk: privJwk("rsa") }],
    related: "jwk-validator",
    limits: hasKh(
      "Viewing is not validation: use the JWK validator for the full rule check. Private members are redacted in the output.",
      "ការមើលមិនមែនជាការផ្ទៀងផ្ទាត់ទេ៖ ប្រើឧបករណ៍ផ្ទៀងផ្ទាត់ JWK សម្រាប់ការពិនិត្យច្បាប់ពេញលេញ។ សមាជិកឯកជនត្រូវបានបិទបាំងក្នុងលទ្ធផល។",
    ),
  },
  "jwk-editor": {
    nameKh: "កម្មវិធីកែសម្រួល JWK",
    family: "jwk",
    overview: hasKh(
      "Edit the metadata of a JWK (kid, use, alg, key_ops, extra members), remove members or strip the private part, then validate the result.",
      "កែសម្រួល metadata របស់ JWK (kid use alg key_ops សមាជិកបន្ថែម) លុបសមាជិក ឬដកផ្នែកឯកជន ហើយផ្ទៀងផ្ទាត់លទ្ធផល។",
    ),
    purpose: hasKh(
      "Change labels safely without ever touching the key material (n, e, x, y, d, k are protected).",
      "ប្តូរស្លាកដោយសុវត្ថិភាព ដោយមិនប៉ះសម្ភារកូនសោ (n e x y d k ត្រូវបានការពារ)។",
    ),
    whenToUse: hasKh(
      "Use it to add a kid or use before publishing, or to remove members a verifier rejects.",
      "ប្រើដើម្បីបន្ថែម kid ឬ use មុនបោះពុម្ព ឬលុបសមាជិកដែលអ្នកផ្ទៀងផ្ទាត់បដិសេធ។",
    ),
    useCase: hasKh(
      "Add use sig and alg RS256 to an exported key and strip its private part.",
      "បន្ថែម use sig និង alg RS256 ទៅកូនសោដែលបាននាំចេញ ហើយដកផ្នែកឯកជនរបស់វា។",
    ),
    options: [
      jwkBox(),
      text("kid", "", {
        label: ["New key ID (kid)", "kid ថ្មី"],
        help: ["Set or replace kid. Empty leaves it unchanged.", "កំណត់ ឬជំនួស kid។ ទទេមិនប្តូរ។"],
      }),
      { ...useOpt },
      algText,
      text("keyOps", "", {
        label: ["key_ops (comma-separated)", "key_ops (បំបែកដោយក្បៀស)"],
        help: ["For example sign,verify. Must agree with use.", "ឧទាហរណ៍ sign,verify។ ត្រូវតែស្របនឹង use។"],
      }),
      textarea("extra", {
        label: ["Extra members (JSON)", "សមាជិកបន្ថែម (JSON)"],
        help: [
          'A JSON object of members to add, such as {"x5u":"https://example.test/cert.pem"}. Key material members are refused.',
          'JSON object នៃសមាជិកដែលត្រូវបន្ថែម ដូចជា {"x5u":"https://example.test/cert.pem"}។ សមាជិកសម្ភារកូនសោត្រូវបានបដិសេធ។',
        ],
      }),
      text("remove", "", {
        label: ["Members to remove", "សមាជិកដែលត្រូវលុប"],
        help: ["Comma-separated member names, for example key_ops,x5u.", "ឈ្មោះសមាជិក បំបែកដោយក្បៀស ឧទាហរណ៍ key_ops,x5u។"],
      }),
      bool("stripPrivate", false, {
        label: ["Strip private members", "ដកសមាជិកឯកជន"],
        help: ["Remove d, p, q, dp, dq, qi so the result is safe to publish.", "ដក d p q dp dq qi ដើម្បីឱ្យលទ្ធផលមានសុវត្ថិភាពក្នុងការបោះពុម្ព។"],
      }),
    ],
    run: form(editRun),
    samples: [
      { jwk: pubJwk("rsa"), kid: "rsa-2030", use: "sig", alg: "RS256" },
      { jwk: privJwk("p256"), alg: "ES256", keyOps: "verify", stripPrivate: true, extra: '{"x-owner":"platform-team"}' },
    ],
    emitsKeys: true,
    related: "jwk-validator",
    limits: hasKh(
      "Only metadata can be edited; to change key material generate a new key. If you keep private members they appear in the output.",
      "កែបានតែ metadata ប៉ុណ្ណោះ៖ ដើម្បីប្តូរសម្ភារកូនសោ សូមបង្កើតកូនសោថ្មី។ បើអ្នករក្សាសមាជិកឯកជន វានឹងបង្ហាញក្នុងលទ្ធផល។",
    ),
  },
  "jwk-validator": {
    nameKh: "កម្មវិធីផ្ទៀងផ្ទាត់ JWK",
    family: "jwk",
    overview: hasKh(
      "Check a JWK against RFC 7517, 7518 and 8037: required members, Base64URL, curve points, RSA consistency, use/key_ops/alg agreement, certificate members.",
      "ពិនិត្យ JWK តាម RFC 7517 7518 និង 8037៖ សមាជិកដែលត្រូវការ Base64URL ចំណុចខ្សែកោង ភាពស៊ីសង្វាក់ RSA ការស្របគ្នារវាង use/key_ops/alg សមាជិកវិញ្ញាបនបត្រ។",
    ),
    purpose: hasKh(
      "Catch broken or dangerous keys (off-curve points, mismatched d, short RSA) before they reach production.",
      "ចាប់កូនសោខូច ឬគ្រោះថ្នាក់ (ចំណុចក្រៅខ្សែកោង d មិនត្រូវគ្នា RSA ខ្លី) មុនដល់ផលិតកម្ម។",
    ),
    whenToUse: hasKh(
      "Use it before publishing a key or when a library rejects a JWK with a vague error.",
      "ប្រើមុនបោះពុម្ពកូនសោ ឬពេលបណ្ណាល័យបដិសេធ JWK ដោយកំហុសមិនច្បាស់។",
    ),
    useCase: hasKh(
      "Verify that an EC key's point is on the curve and that publishing it leaks no private member.",
      "ផ្ទៀងផ្ទាត់ថាចំណុចនៃកូនសោ EC នៅលើខ្សែកោង ហើយការបោះពុម្ពវាមិនលេចធ្លាយសមាជិកឯកជន។",
    ),
    options: [
      jwkBox(),
      bool("publicOnly", false, {
        label: ["Must be public", "ត្រូវតែសាធារណៈ"],
        help: ["Fail when the key contains any private member (use before publishing).", "បរាជ័យពេលកូនសោមានសមាជិកឯកជន (ប្រើមុនបោះពុម្ព)។"],
      }),
      text("expectUse", "", {
        label: ["Expected use", "use ដែលរំពឹង"],
        help: ["Fail when use is present and different (sig or enc).", "បរាជ័យពេល use មាន ហើយខុស (sig ឬ enc)។"],
      }),
      text("expectAlg", "", {
        label: ["Expected alg", "alg ដែលរំពឹង"],
        help: ["Fail when alg is present and different.", "បរាជ័យពេល alg មាន ហើយខុស។"],
      }),
    ],
    run: form(validateRun),
    samples: [
      { jwk: pubJwk("p256"), publicOnly: true },
      { jwk: privJwk("rsa"), publicOnly: true, expectUse: "sig" },
    ],
    related: "jwk-viewer",
    limits: hasKh(
      "Structural and consistency checks only: it cannot know whether a key is the one your issuer really uses, and it does not validate certificate chains.",
      "ពិនិត្យតែរចនាសម្ព័ន្ធ និងភាពស៊ីសង្វាក់៖ មិនអាចដឹងថាកូនសោនេះជាកូនសោដែល issuer ប្រើពិតប្រាកដទេ ហើយមិនផ្ទៀងផ្ទាត់ខ្សែសង្វាក់វិញ្ញាបនបត្រទេ។",
    ),
  },
  "jwks-generator": {
    nameKh: "កម្មវិធីបង្កើត JWKS",
    family: "jwk",
    overview: hasKh(
      "Generate a key set with one fresh key per algorithm: a public JWKS to publish and a private JWKS to keep.",
      "បង្កើតសំណុំកូនសោមួយកូនសោថ្មីក្នុងមួយក្បួនដោះស្រាយ៖ JWKS សាធារណៈសម្រាប់បោះពុម្ព និង JWKS ឯកជនសម្រាប់រក្សា។",
    ),
    purpose: hasKh(
      "Bootstrap an issuer's /.well-known/jwks.json with thumbprint key ids and matching alg and use.",
      "ចាប់ផ្តើម /.well-known/jwks.json របស់ issuer ជាមួយ kid ពី thumbprint និង alg និង use ត្រូវគ្នា។",
    ),
    whenToUse: hasKh("Use it when setting up a test or staging identity provider.", "ប្រើពេលរៀបចំ identity provider សាកល្បង។"),
    useCase: hasKh(
      "Create RS256, ES256 and EdDSA keys for a gateway test and publish the public set.",
      "បង្កើតកូនសោ RS256 ES256 និង EdDSA សម្រាប់សាកល្បង gateway ហើយបោះពុម្ពសំណុំសាធារណៈ។",
    ),
    options: [
      textarea("algorithms", {
        label: ["Algorithms (one per line)", "ក្បួនដោះស្រាយ (មួយបន្ទាត់ក្នុងមួយ)"],
        help: [
          "Up to 10 of RS256, PS256, ES256, ES384, ES512, ES256K, EdDSA, RSA-OAEP-256, ECDH-ES. Symmetric algorithms cannot be in a public set.",
          "រហូតដល់ 10 ក្នុងចំណោម RS256 PS256 ES256 ES384 ES512 ES256K EdDSA RSA-OAEP-256 ECDH-ES។ ក្បួនស៊ីមេទ្រីមិនអាចនៅក្នុងសំណុំសាធារណៈ។",
        ],
        required: true,
      }),
      text("kidPrefix", "", {
        label: ["kid prefix", "បុព្វបទ kid"],
        help: ["Optional text placed before the thumbprint kid.", "អត្ថបទជាជម្រើសដាក់មុន kid ពី thumbprint។"],
      }),
    ],
    run: form(jwksGenRun),
    samples: [{ algorithms: "ES256\nEdDSA" }, { algorithms: "RS256\nES384\nRSA-OAEP-256", kidPrefix: "2030-" }],
    random: true,
    emitsKeys: true,
    related: "jwks-validator",
    limits: genLimits,
    verifyCommand: "jq '.publicJwks.keys[] | {kid, kty, alg, use}' jwks-output.json",
    verifyLabel: hasKh("List the published keys with jq", "រាយកូនសោដែលបានបោះពុម្ពដោយ jq"),
  },
  "jwks-viewer": {
    nameKh: "កម្មវិធីមើល JWKS",
    family: "jwk",
    overview: hasKh(
      "List every key in a JWKS with kid, type, curve, use, alg, size and thumbprint, and flag private keys and problems.",
      "រាយកូនសោទាំងអស់ក្នុង JWKS ជាមួយ kid ប្រភេទ ខ្សែកោង use alg ទំហំ និង thumbprint ហើយសម្គាល់កូនសោឯកជន និងបញ្ហា។",
    ),
    purpose: hasKh("Get a quick inventory of a published key set.", "ទទួលបានបញ្ជីកូនសោនៃសំណុំដែលបានបោះពុម្ពយ៉ាងរហ័ស។"),
    whenToUse: hasKh(
      "Use it on a provider's jwks_uri output to see which keys it offers.",
      "ប្រើលើលទ្ធផល jwks_uri របស់អ្នកផ្តល់សេវា ដើម្បីមើលថាវាផ្តល់កូនសោអ្វី។",
    ),
    useCase: hasKh("Check which kid values are live during a rotation.", "ពិនិត្យថា kid មួយណាកំពុងប្រើពេលបង្វិលកូនសោ។"),
    options: [jwksBox()],
    run: form(jwksViewRun),
    samples: [{ jwks: FX_JWKS_TEXT }, { jwks: j({ keys: [FX_KEYS.p256.publicJwk, FX_KEYS.ed25519.privateJwk] }) }],
    related: "jwks-validator",
    limits: hasKh(
      "It reads a pasted set only: it never downloads a jwks_uri. Private members are redacted.",
      "វាអានតែសំណុំដែលបានបិទភ្ជាប់ប៉ុណ្ណោះ៖ មិនទាញយក jwks_uri ទេ។ សមាជិកឯកជនត្រូវបានបិទបាំង។",
    ),
  },
  "jwks-validator": {
    nameKh: "កម្មវិធីផ្ទៀងផ្ទាត់ JWKS",
    family: "jwk",
    overview: hasKh(
      "Validate a key set: shape, duplicate or missing kid, private keys in a public set, mixed use, duplicate key material, and every key.",
      "ផ្ទៀងផ្ទាត់សំណុំកូនសោ៖ រចនាសម្ព័ន្ធ kid ស្ទួន ឬបាត់ កូនសោឯកជនក្នុងសំណុំសាធារណៈ use ចម្រុះ សម្ភារកូនសោស្ទួន និងកូនសោនីមួយៗ។",
    ),
    purpose: hasKh("Stop a leaked private key or an ambiguous set before it is published.", "បញ្ឈប់ការលេចធ្លាយកូនសោឯកជន ឬសំណុំមិនច្បាស់ មុនបោះពុម្ព។"),
    whenToUse: hasKh(
      "Use it in a release checklist for any issuer that publishes a JWKS.",
      "ប្រើក្នុងបញ្ជីត្រួតពិនិត្យការចេញផ្សាយរបស់ issuer ណាដែលបោះពុម្ព JWKS។",
    ),
    useCase: hasKh("Fail a deployment when the public set contains a d member.", "ធ្វើឱ្យការដាក់ដំណើរការបរាជ័យពេលសំណុំសាធារណៈមានសមាជិក d។"),
    options: [
      jwksBox(),
      bool("publicOnly", true, {
        label: ["Public set (no private members)", "សំណុំសាធារណៈ (គ្មានសមាជិកឯកជន)"],
        help: ["Treat any private member as an error.", "ចាត់ទុកសមាជិកឯកជនណាមួយជាកំហុស។"],
      }),
      bool("requireKid", true, { label: ["Require kid", "តម្រូវ kid"], help: ["Fail when a key has no kid.", "បរាជ័យពេលកូនសោគ្មាន kid។"] }),
      text("expectUse", "", {
        label: ["Expected use", "use ដែលរំពឹង"],
        help: ["Fail when a key's use differs (sig or enc).", "បរាជ័យពេល use របស់កូនសោខុស (sig ឬ enc)។"],
      }),
    ],
    run: form(jwksValidateRun),
    samples: [
      { jwks: FX_JWKS_TEXT },
      { jwks: j({ keys: [FX_KEYS.rsa.privateJwk, { ...FX_KEYS.p256.publicJwk, kid: "demo-rsa" }] }), expectUse: "sig" },
    ],
    related: "jwk-validator",
    limits: hasKh(
      "Checks the set you paste; it cannot tell whether the set is the one your issuer serves. It validates structure, not trust.",
      "ពិនិត្យសំណុំដែលអ្នកបិទភ្ជាប់៖ មិនអាចដឹងថាវាជាសំណុំដែល issuer ផ្តល់ទេ។ វាផ្ទៀងផ្ទាត់រចនាសម្ព័ន្ធ មិនមែនទំនុកចិត្តទេ។",
    ),
  },
  "jwks-key-finder": {
    nameKh: "កម្មវិធីស្វែងរកកូនសោក្នុង JWKS",
    family: "jwk",
    overview: hasKh(
      "Find the key in a JWKS that matches a kid, alg, use, kty or thumbprint, or the header of a token.",
      "រកកូនសោក្នុង JWKS ដែលត្រូវនឹង kid alg use kty ឬ thumbprint ឬ header របស់ token។",
    ),
    purpose: hasKh(
      "Show which key a verifier would select and whether the choice is ambiguous.",
      "បង្ហាញថាអ្នកផ្ទៀងផ្ទាត់នឹងជ្រើសកូនសោមួយណា និងថាជម្រើសនោះមិនច្បាស់ឬអត់។",
    ),
    whenToUse: hasKh("Use it when verification fails with key not found.", "ប្រើពេលការផ្ទៀងផ្ទាត់បរាជ័យដោយរកកូនសោមិនឃើញ។"),
    useCase: hasKh("Match an incoming token's kid to the key set after a rotation.", "ផ្គូផ្គង kid របស់ token ចូលជាមួយសំណុំកូនសោក្រោយការបង្វិល។"),
    options: [
      jwksBox(),
      textarea("token", {
        label: ["Token (optional)", "Token (ជាជម្រើស)"],
        help: [
          "Its header kid and alg are used as criteria. The token is only decoded, not verified.",
          "kid និង alg ក្នុង header របស់វាត្រូវបានប្រើជាលក្ខណៈវិនិច្ឆ័យ។ token គ្រាន់តែឌិកូដ មិនផ្ទៀងផ្ទាត់។",
        ],
      }),
      text("kid", "", { label: ["kid", "kid"], help: ["Exact key id.", "លេខសម្គាល់កូនសោពិតប្រាកដ។"] }),
      text("alg", "", { label: ["alg", "alg"], help: ["Algorithm the key must fit.", "ក្បួនដោះស្រាយដែលកូនសោត្រូវសម។"] }),
      select("use", ["", "sig", "enc"], "", { label: ["use", "ការប្រើ (use)"], help: ["Required use.", "use ដែលត្រូវការ។"] }),
      select("kty", ["", "RSA", "EC", "OKP", "oct"], "", {
        label: ["kty", "ប្រភេទ (kty)"],
        help: ["Required key type.", "ប្រភេទកូនសោដែលត្រូវការ។"],
      }),
      text("thumbprint", "", {
        label: ["Thumbprint (SHA-256)", "ស្នាមម្រាមដៃកូនសោ (SHA-256)"],
        help: ["RFC 7638 SHA-256 thumbprint.", "RFC 7638 SHA-256 thumbprint។"],
      }),
    ],
    run: form(finderRun),
    samples: [
      { jwks: FX_JWKS_TEXT, kid: "demo-p256" },
      { jwks: FX_JWKS_TEXT, token: "eyJhbGciOiJFUzI1NiIsImtpZCI6ImRlbW8tcDI1NiJ9.e30.", alg: "ES256" },
    ],
    related: "jwks-viewer",
    limits: hasKh(
      "Selecting a key is not verifying a token: pass the key to a verification tool.",
      "ការជ្រើសកូនសោមិនមែនជាការផ្ទៀងផ្ទាត់ token ទេ៖ ផ្តល់កូនសោទៅឧបករណ៍ផ្ទៀងផ្ទាត់។",
    ),
  },
  "jwks-key-rotation-simulator": {
    nameKh: "កម្មវិធីក្លែងធ្វើការបង្វិលកូនសោ JWKS",
    family: "jwk",
    overview: hasKh(
      "Simulate key rotation as a timeline: when each key is published, signs, stops signing and is removed, given cache lifetime and token lifetime.",
      "ក្លែងធ្វើការបង្វិលកូនសោជាបន្ទាត់ពេលវេលា៖ ពេលណាកូនសោនីមួយៗត្រូវបានបោះពុម្ព ចុះហត្ថលេខា ឈប់ចុះហត្ថលេខា និងត្រូវដកចេញ ដោយគិតអាយុ cache និងអាយុ token។",
    ),
    purpose: hasKh(
      "Find timing mistakes (new key published too late, old key removed too early) before they cause outages.",
      "រកកំហុសពេលវេលា (បោះពុម្ពកូនសោថ្មីយឺត ដកកូនសោចាស់លឿនពេក) មុនបង្កើតការដាច់សេវា។",
    ),
    whenToUse: hasKh("Use it when planning an automated rotation schedule.", "ប្រើពេលរៀបចំកាលវិភាគបង្វិលស្វ័យប្រវត្តិ។"),
    useCase: hasKh(
      "Confirm that a 48-hour publish lead covers a 24-hour consumer cache.",
      "បញ្ជាក់ថាការបោះពុម្ពមុន 48 ម៉ោងគ្របដណ្តប់ cache អ្នកប្រើ 24 ម៉ោង។",
    ),
    options: [
      text("start", "", {
        label: ["Start time", "ពេលចាប់ផ្តើម"],
        help: [
          "ISO 8601 or Unix seconds. Empty uses a fixed demo date so the same inputs always give the same timeline.",
          "ISO 8601 ឬវិនាទី Unix។ ទទេប្រើកាលបរិច្ឆេទគំរូថេរ ដូច្នេះធាតុចូលដូចគ្នាផ្តល់បន្ទាត់ពេលដូចគ្នា។",
        ],
      }),
      num("rotationDays", 30, 1, 3650, {
        label: ["Rotation period (days)", "រយៈពេលបង្វិល (ថ្ងៃ)"],
        help: ["How long each key signs.", "រយៈពេលដែលកូនសោនីមួយៗចុះហត្ថលេខា។"],
      }),
      num("publishLeadHours", 48, 0, 8760, {
        label: ["Publish lead (hours)", "បោះពុម្ពមុន (ម៉ោង)"],
        help: ["How long before it signs a new key is published.", "បោះពុម្ពកូនសោថ្មីមុនចុះហត្ថលេខាប៉ុន្មានម៉ោង។"],
      }),
      num("cacheTtlHours", 24, 0, 2160, {
        label: ["Consumer cache TTL (hours)", "អាយុ cache អ្នកប្រើ (ម៉ោង)"],
        help: ["How long verifiers cache your JWKS.", "រយៈពេលដែលអ្នកផ្ទៀងផ្ទាត់ cache JWKS របស់អ្នក។"],
      }),
      num("maxTokenLifetimeHours", 24, 0, 8760, {
        label: ["Longest token lifetime (hours)", "អាយុ token វែងបំផុត (ម៉ោង)"],
        help: ["The longest exp - iat you issue.", "exp - iat វែងបំផុតដែលអ្នកចេញ។"],
      }),
      num("cycles", 4, 1, 24, {
        label: ["Rotations to simulate", "ចំនួនការបង្វិលដែលត្រូវក្លែង"],
        help: ["How many rotations to show.", "ចំនួនការបង្វិលដែលត្រូវបង្ហាញ។"],
      }),
    ],
    run: form(rotationRun),
    samples: [
      {},
      { start: "2030-01-01T00:00:00Z", rotationDays: 7, publishLeadHours: 6, cacheTtlHours: 24, maxTokenLifetimeHours: 1, cycles: 3 },
    ],
    related: "jwks-validator",
    limits: hasKh(
      "A pure in-memory simulation with fake key ids: it creates no keys, cannot know your real cache behaviour and assumes every verifier honours the TTL.",
      "ការក្លែងធ្វើក្នុងអង្គចងចាំសុទ្ធ ជាមួយ kid ក្លែងក្លាយ៖ មិនបង្កើតកូនសោ មិនអាចដឹងឥរិយាបថ cache ពិតរបស់អ្នក ហើយសន្មតថាអ្នកផ្ទៀងផ្ទាត់ទាំងអស់គោរព TTL។",
    ),
  },
  "jwk-thumbprint-generator": {
    nameKh: "កម្មវិធីបង្កើត JWK Thumbprint",
    family: "jwk",
    overview: hasKh(
      "Compute the RFC 7638 thumbprint of a key (SHA-256, SHA-384 or SHA-512) and its thumbprint URI, showing the exact canonical JSON that was hashed.",
      "គណនា thumbprint តាម RFC 7638 នៃកូនសោ (SHA-256 SHA-384 ឬ SHA-512) និង URI របស់វា ដោយបង្ហាញ JSON canonical ដែលត្រូវបាន hash។",
    ),
    purpose: hasKh(
      "Get a stable, key-derived identifier that does not change with metadata such as kid or use.",
      "ទទួលបានអត្តសញ្ញាណស្ថិរភាពដែលទាញចេញពីកូនសោ ដែលមិនប្តូរតាម metadata ដូចជា kid ឬ use។",
    ),
    whenToUse: hasKh(
      "Use it for kid values, key pinning (cnf jkt) and DPoP key binding.",
      "ប្រើសម្រាប់តម្លៃ kid ការ pin កូនសោ (cnf jkt) និងការចងកូនសោ DPoP។",
    ),
    useCase: hasKh(
      "Compute the jkt confirmation value for a DPoP-bound access token.",
      "គណនាតម្លៃបញ្ជាក់ jkt សម្រាប់ access token ដែលចងជាមួយ DPoP។",
    ),
    options: [
      textarea("jwk", {
        required: true,
        label: ["Key or JWKS", "កូនសោ ឬ JWKS"],
        help: [
          "A JWK, JWKS or PEM. Private keys are accepted; only the public required members are hashed.",
          "JWK JWKS ឬ PEM។ កូនសោឯកជនត្រូវបានទទួល ប៉ុន្តែ hash តែសមាជិកសាធារណៈដែលត្រូវការ។",
        ],
      }),
      select("hash", HASHES, "SHA-256", {
        label: ["Hash", "ក្បួន Hash"],
        help: ["SHA-256 is the standard choice.", "SHA-256 គឺជាជម្រើសស្តង់ដារ។"],
      }),
    ],
    run: form(thumbRun),
    samples: [
      {
        jwk: j({
          kty: "RSA",
          n: "0vx7agoebGcQSuuPiLJXZptN9nndrQmbXEps2aiAFbWhM78LhWx4cbbfAAtVT86zwu1RK7aPFFxuhDR1L6tSoc_BJECPebWKRXjBZCiFV4n3oknjhMstn64tZ_2W-5JsGY4Hc5n9yBXArwl93lqt7_RN5w6Cf0h4QyQ5v-65YGjQR0_FDW2QvzqY368QQMicAtaSqzs8KJZgnYb9c7d0zgdAZHzu6qMQvRL5hajrn1n91CbOpbISD08qNLyrdkt-bFTWhAI4vMQFh6WeZu0fM4lFd2NcRwr3XPksINHaQ-G_xBniIqbw0Ls1jF44-csFCur-kEgU8awapJzKnqDKgw",
          e: "AQAB",
          alg: "RS256",
          kid: "2011-04-29",
        }),
      },
      { jwk: FX_JWKS_TEXT, hash: "SHA-512" },
    ],
    related: "jwk-key-id-generator",
    limits: hasKh(
      "Thumbprints identify key material only; two different encodings of the same key give the same value, and the value says nothing about trust.",
      "Thumbprint កំណត់អត្តសញ្ញាណតែសម្ភារកូនសោប៉ុណ្ណោះ ហើយតម្លៃនេះមិនប្រាប់អ្វីអំពីទំនុកចិត្តទេ។",
    ),
    verifyCommand: "jq -cS '{e,kty,n}' key.json | tr -d '\\n' | openssl dgst -sha256 -binary | basenc --base64url | tr -d '='",
    verifyLabel: hasKh("Recompute an RSA thumbprint with jq and OpenSSL", "គណនា thumbprint RSA ឡើងវិញដោយ jq និង OpenSSL"),
  },
  "jwk-key-id-generator": {
    nameKh: "កម្មវិធីបង្កើតលេខសម្គាល់កូនសោ (kid)",
    family: "jwk",
    overview: hasKh(
      "Create a key id (kid): a thumbprint of the key, a UUID, a random id or a date, with an optional prefix.",
      "បង្កើតលេខសម្គាល់កូនសោ (kid)៖ thumbprint នៃកូនសោ UUID id ចៃដន្យ ឬកាលបរិច្ឆេទ ជាមួយបុព្វបទជាជម្រើស។",
    ),
    purpose: hasKh("Choose a kid scheme that stays unique through rotation.", "ជ្រើសរបៀប kid ដែលនៅតែតែមួយគត់ពេលបង្វិល។"),
    whenToUse: hasKh("Use it before adding a key to a JWKS.", "ប្រើមុនបន្ថែមកូនសោក្នុង JWKS។"),
    useCase: hasKh(
      "Derive a short 16-character kid from a thumbprint for compact tokens.",
      "បង្កើត kid 16 តួអក្សរពី thumbprint សម្រាប់ token តូច។",
    ),
    options: [
      select("method", ["thumbprint-sha256", "thumbprint-sha256-short", "uuid-v4", "random-96", "date"], "thumbprint-sha256", {
        label: ["Method", "វិធីសាស្ត្រ"],
        help: ["thumbprint (from the key), uuid-v4, random-96 or date.", "thumbprint (ពីកូនសោ) uuid-v4 random-96 ឬ date។"],
      }),
      textarea("jwk", {
        label: ["Key (for thumbprint methods)", "កូនសោ (សម្រាប់វិធី thumbprint)"],
        help: ["A JWK or PEM, needed only for thumbprint methods.", "JWK ឬ PEM ត្រូវការតែសម្រាប់វិធី thumbprint។"],
      }),
      text("prefix", "", {
        label: ["Prefix", "បុព្វបទ"],
        help: ["Optional text before the id, for example the issuer name.", "អត្ថបទជាជម្រើសមុន id ឧទាហរណ៍ឈ្មោះ issuer។"],
      }),
      text("now", "", {
        label: ["Date (override)", "កាលបរិច្ឆេទ (កំណត់ដោយខ្លួនឯង)"],
        help: ["For the date method: ISO 8601 or Unix seconds. Empty uses today.", "សម្រាប់វិធី date៖ ISO 8601 ឬវិនាទី Unix។ ទទេប្រើថ្ងៃនេះ។"],
      }),
    ],
    run: form(kidRun),
    samples: [
      { method: "thumbprint-sha256-short", jwk: pubJwk("ed25519"), prefix: "demo-" },
      { method: "date", prefix: "k-", now: "2030-03-17T00:00:00Z" },
    ],
    related: "jwk-thumbprint-generator",
    limits: hasKh("Random and UUID kids differ on every run; store them with the key.", "kid ចៃដន្យ និង UUID ខុសគ្នារាល់ពេល ត្រូវរក្សាទុកជាមួយកូនសោ។"),
  },
  "jwk-to-pem-converter": {
    nameKh: "កម្មវិធីបម្លែង JWK ទៅ PEM",
    family: "jwk",
    overview: hasKh(
      "Convert a JWK to PEM: SubjectPublicKeyInfo for the public key and PKCS#8 for the private key (RSA, EC, Ed25519, Ed448, X25519).",
      "បម្លែង JWK ទៅ PEM៖ SubjectPublicKeyInfo សម្រាប់កូនសោសាធារណៈ និង PKCS#8 សម្រាប់កូនសោឯកជន (RSA EC Ed25519 Ed448 X25519)។",
    ),
    purpose: hasKh("Use JWK keys with OpenSSL, nginx or any tool that wants PEM.", "ប្រើកូនសោ JWK ជាមួយ OpenSSL nginx ឬឧបករណ៍ណាដែលចង់បាន PEM។"),
    whenToUse: hasKh(
      "Use it when a JWKS key must be loaded into a system that does not speak JWK.",
      "ប្រើពេលកូនសោ JWKS ត្រូវផ្ទុកទៅក្នុងប្រព័ន្ធដែលមិនយល់ JWK។",
    ),
    useCase: hasKh("Export an RSA public key from a JWKS and check it with openssl.", "នាំចេញកូនសោសាធារណៈ RSA ពី JWKS ហើយពិនិត្យដោយ openssl។"),
    options: [
      jwkBox(),
      select("output", ["auto", "public", "private"], "auto", {
        label: ["Output", "លទ្ធផល"],
        help: ["auto writes the private PEM too when the key has a private part.", "auto សរសេរ PEM ឯកជនផងពេលកូនសោមានផ្នែកឯកជន។"],
      }),
    ],
    run: form(pemRun),
    samples: [{ jwk: pubJwk("rsa") }, { jwk: privJwk("ed25519"), output: "private" }],
    emitsKeys: true,
    related: "pem-to-jwk-converter",
    limits: hasKh(
      "Symmetric (oct) keys have no PEM form. Private PEM is always PKCS#8 and unencrypted: protect it.",
      "កូនសោស៊ីមេទ្រី (oct) គ្មានទម្រង់ PEM។ PEM ឯកជនគឺ PKCS#8 គ្មានការអ៊ិនគ្រីបជានិច្ច៖ សូមការពារវា។",
    ),
    verifyCommand: PEM_VERIFY,
    verifyLabel: hasKh("Parse the PEM with OpenSSL", "ញែក PEM ដោយ OpenSSL"),
  },
  "pem-to-jwk-converter": {
    nameKh: "កម្មវិធីបម្លែង PEM ទៅ JWK",
    family: "jwk",
    overview: hasKh(
      "Convert PEM (public key, PKCS#8/PKCS#1/SEC1 private key, certificate) to JWK, optionally adding kid, use and alg.",
      "បម្លែង PEM (កូនសោសាធារណៈ កូនសោឯកជន PKCS#8/PKCS#1/SEC1 វិញ្ញាបនបត្រ) ទៅ JWK ដោយអាចបន្ថែម kid use និង alg។",
    ),
    purpose: hasKh("Bring keys from OpenSSL or a certificate into a JWKS.", "នាំកូនសោពី OpenSSL ឬវិញ្ញាបនបត្រចូលក្នុង JWKS។"),
    whenToUse: hasKh("Use it when you have a PEM file and an API wants JWK.", "ប្រើពេលអ្នកមានឯកសារ PEM ហើយ API ចង់បាន JWK។"),
    useCase: hasKh(
      "Turn a server certificate's public key into a JWK for a JWKS endpoint.",
      "បម្លែងកូនសោសាធារណៈនៃវិញ្ញាបនបត្រម៉ាស៊ីនមេជា JWK សម្រាប់ endpoint JWKS។",
    ),
    options: [
      textarea("pem", {
        required: true,
        label: ["PEM", "PEM"],
        help: ["PEM text. Encrypted private keys are refused: decrypt them first.", "អត្ថបទ PEM។ កូនសោឯកជនដែលអ៊ិនគ្រីបត្រូវបានបដិសេធ៖ សូមឌិគ្រីបជាមុន។"],
      }),
      text("kid", "", { label: ["kid to add", "kid ដែលត្រូវបន្ថែម"], help: ["Optional.", "ជាជម្រើស។"] }),
      select("use", ["", "sig", "enc"], "", { label: ["use to add", "use ដែលត្រូវបន្ថែម"], help: ["Optional.", "ជាជម្រើស។"] }),
      text("alg", "", { label: ["alg to add", "alg ដែលត្រូវបន្ថែម"], help: ["Optional.", "ជាជម្រើស។"] }),
    ],
    run: form(fromPemRun),
    samples: [{ pem: rsaPemFx, kid: "rsa-1", use: "sig", alg: "RS256" }, { pem: FX_KEYS.ed25519.privatePem }],
    emitsKeys: true,
    related: "jwk-to-pem-converter",
    limits: hasKh(
      "Only uncompressed EC points and the curves JOSE defines are supported; encrypted PKCS#8 is refused because the browser would need your passphrase.",
      "គាំទ្រតែចំណុច EC មិនបង្ហាប់ និងខ្សែកោងដែល JOSE កំណត់។ PKCS#8 អ៊ិនគ្រីបត្រូវបានបដិសេធ។",
    ),
    verifyCommand: "openssl pkey -in key.pem -pubout -outform PEM",
    verifyLabel: hasKh("Derive the public PEM with OpenSSL and compare", "បង្កើត PEM សាធារណៈដោយ OpenSSL ហើយប្រៀបធៀប"),
  },
  "jwk-to-der-converter": {
    nameKh: "កម្មវិធីបម្លែង JWK ទៅ DER",
    family: "jwk",
    overview: hasKh(
      "Convert a JWK to binary DER (SPKI for public, PKCS#8 for private) written as Base64, Base64URL or hex.",
      "បម្លែង JWK ទៅ DER ប្រព័ន្ធគោលពីរ (SPKI សម្រាប់សាធារណៈ PKCS#8 សម្រាប់ឯកជន) សរសេរជា Base64 Base64URL ឬ hex។",
    ),
    purpose: hasKh(
      "Get the raw key bytes for Java KeyFactory, Android Keystore or ASN.1 tools.",
      "ទទួលបានបៃកូនសោដើមសម្រាប់ Java KeyFactory Android Keystore ឬឧបករណ៍ ASN.1។",
    ),
    whenToUse: hasKh("Use it when code wants DER bytes rather than PEM text.", "ប្រើពេលកូដចង់បានបៃ DER ជំនួសអត្ថបទ PEM។"),
    useCase: hasKh(
      "Embed an EC public key as Base64 DER in a configuration file.",
      "ដាក់កូនសោសាធារណៈ EC ជា Base64 DER ក្នុងឯកសារកំណត់រចនាសម្ព័ន្ធ។",
    ),
    options: [
      jwkBox(),
      select("kind", ["public", "private"], "public", {
        label: ["Structure", "រចនាសម្ព័ន្ធ"],
        help: ["public = SPKI, private = PKCS#8.", "public = SPKI, private = PKCS#8។"],
      }),
      encOpt,
    ],
    run: form(toDerRun),
    samples: [{ jwk: pubJwk("p256") }, { jwk: privJwk("ed25519"), kind: "private", encoding: "hex" }],
    emitsKeys: true,
    related: "der-to-jwk-converter",
    limits: hasKh(
      "Symmetric keys have no DER key structure. Private DER is unencrypted PKCS#8.",
      "កូនសោស៊ីមេទ្រីគ្មានរចនាសម្ព័ន្ធ DER។ DER ឯកជនគឺ PKCS#8 គ្មានការអ៊ិនគ្រីប។",
    ),
    verifyCommand: 'echo "$DER_B64" | base64 -d | openssl pkey -pubin -inform DER -text -noout',
    verifyLabel: hasKh("Parse the DER with OpenSSL", "ញែក DER ដោយ OpenSSL"),
  },
  "der-to-jwk-converter": {
    nameKh: "កម្មវិធីបម្លែង DER ទៅ JWK",
    family: "jwk",
    overview: hasKh(
      "Convert DER key bytes (SPKI, PKCS#8 or PKCS#1 RSA public) given as Base64, Base64URL or hex into a JWK.",
      "បម្លែងបៃកូនសោ DER (SPKI PKCS#8 ឬ PKCS#1 RSA សាធារណៈ) ជា Base64 Base64URL ឬ hex ទៅជា JWK។",
    ),
    purpose: hasKh(
      "Read keys exported by Java, Android or ASN.1 tools into JWK.",
      "អានកូនសោដែលនាំចេញដោយ Java Android ឬឧបករណ៍ ASN.1 ចូលជា JWK។",
    ),
    whenToUse: hasKh("Use it when you only have the Base64 body of a PEM.", "ប្រើពេលអ្នកមានតែតួ Base64 នៃ PEM។"),
    useCase: hasKh("Convert the Base64 SPKI printed by a Java program into a JWK.", "បម្លែង SPKI Base64 ដែលបោះពុម្ពដោយកម្មវិធី Java ទៅជា JWK។"),
    options: [
      textarea("der", {
        required: true,
        label: ["DER (Base64, Base64URL or hex)", "DER (Base64 Base64URL ឬ hex)"],
        help: [
          "The key bytes as text. Certificates are not accepted here: use the X.509 converter.",
          "បៃកូនសោជាអត្ថបទ។ វិញ្ញាបនបត្រមិនត្រូវបានទទួលទេ៖ ប្រើឧបករណ៍បម្លែង X.509។",
        ],
      }),
      select("kind", ["auto", "spki", "pkcs8", "pkcs1-public"], "auto", {
        label: ["Structure", "រចនាសម្ព័ន្ធ"],
        help: ["auto tries SPKI, PKCS#8 then PKCS#1.", "auto សាកល្បង SPKI, PKCS#8 បន្ទាប់មក PKCS#1។"],
      }),
    ],
    run: form(fromDerRun),
    samples: [
      { der: toB64(jwkToSpki(FX_KEYS.p256.publicJwk as Jwk)) },
      { der: toHex(jwkToPkcs8(FX_KEYS.ed25519.privateJwk as Jwk)), kind: "pkcs8" },
    ],
    emitsKeys: true,
    related: "jwk-to-der-converter",
    limits: hasKh(
      "Only the key types JOSE defines are read; the strict DER reader refuses indefinite lengths and trailing bytes.",
      "អានតែប្រភេទកូនសោដែល JOSE កំណត់។ កម្មវិធីអាន DER តឹងរ៉ឹងបដិសេធប្រវែងមិនកំណត់ និងបៃលើស។",
    ),
  },
  "jwk-to-x509-converter": {
    nameKh: "កម្មវិធីបម្លែង JWK ទៅ X.509 (ចុះហត្ថលេខាខ្លួនឯង)",
    family: "jwk",
    overview: hasKh(
      "Create a self-signed X.509 test certificate from a PRIVATE JWK (RSA, EC P-256/384/521, Ed25519) and its x5c value.",
      "បង្កើតវិញ្ញាបនបត្រ X.509 សាកល្បងចុះហត្ថលេខាដោយខ្លួនឯង ពី JWK ឯកជន (RSA EC P-256/384/521 Ed25519) និងតម្លៃ x5c របស់វា។",
    ),
    purpose: hasKh(
      "Produce a certificate to test x5c, x5t#S256 and certificate-based verification flows.",
      "បង្កើតវិញ្ញាបនបត្រសម្រាប់សាកល្បង x5c x5t#S256 និងលំហូរផ្ទៀងផ្ទាត់ផ្អែកលើវិញ្ញាបនបត្រ។",
    ),
    whenToUse: hasKh(
      "Use it for tests only: a self-signed certificate is trusted by nobody.",
      "ប្រើសម្រាប់ការសាកល្បងតែប៉ុណ្ណោះ៖ វិញ្ញាបនបត្រចុះហត្ថលេខាដោយខ្លួនឯងគ្មាននរណាទុកចិត្តទេ។",
    ),
    useCase: hasKh(
      "Generate a certificate for a demo key and check how your library handles x5c.",
      "បង្កើតវិញ្ញាបនបត្រសម្រាប់កូនសោគំរូ ហើយពិនិត្យថាបណ្ណាល័យរបស់អ្នកដោះស្រាយ x5c យ៉ាងណា។",
    ),
    options: [
      jwkBox([
        "The PRIVATE key (JWK or PKCS#8 PEM) that signs the certificate. A public key alone cannot make a certificate.",
        "កូនសោឯកជន (JWK ឬ PKCS#8 PEM) ដែលចុះហត្ថលេខាវិញ្ញាបនបត្រ។ កូនសោសាធារណៈតែមួយមិនអាចបង្កើតវិញ្ញាបនបត្របានទេ។",
      ]),
      text("commonName", "jwt-tools-demo.example.test", {
        label: ["Common name (CN)", "ឈ្មោះទូទៅ (CN)"],
        help: ["Subject and issuer name. Use an obviously fake name.", "ឈ្មោះ subject និង issuer។ ប្រើឈ្មោះក្លែងក្លាយច្បាស់លាស់។"],
      }),
      num("days", 365, 1, 3650, {
        label: ["Validity (days)", "សុពលភាព (ថ្ងៃ)"],
        help: ["Days from the start time.", "ចំនួនថ្ងៃចាប់ពីពេលចាប់ផ្តើម។"],
      }),
      text("now", "", {
        label: ["Start time (override)", "ពេលចាប់ផ្តើម (កំណត់ដោយខ្លួនឯង)"],
        help: [
          "notBefore as ISO 8601 or Unix seconds. Empty uses the current time.",
          "notBefore ជា ISO 8601 ឬវិនាទី Unix។ ទទេប្រើពេលបច្ចុប្បន្ន។",
        ],
      }),
    ],
    run: form(toX509Run),
    samples: [
      { jwk: privJwk("rsa"), now: String(FX_NOW) },
      { jwk: privJwk("p256"), commonName: "ec-demo.example.test", days: 30, now: "2030-03-17T00:00:00Z" },
    ],
    random: true,
    related: "x509-to-jwk-converter",
    limits: hasKh(
      "The certificate is self-signed, v3 without extensions (no basicConstraints or key usage) and supports RSA, EC P-256/384/521 and Ed25519 only. A certificate trusted by others must be issued by a certificate authority: this tool cannot do that. ECDSA signatures are random, so EC output differs per run.",
      "វិញ្ញាបនបត្រចុះហត្ថលេខាដោយខ្លួនឯង v3 គ្មាន extensions ហើយគាំទ្រតែ RSA EC P-256/384/521 និង Ed25519។ វិញ្ញាបនបត្រដែលអ្នកដទៃទុកចិត្តត្រូវចេញដោយអាជ្ញាធរវិញ្ញាបនបត្រ ដែលឧបករណ៍នេះមិនអាចធ្វើបាន។ ហត្ថលេខា ECDSA ចៃដន្យ ដូច្នេះលទ្ធផល EC ខុសគ្នារាល់ពេល។",
    ),
    verifyCommand: "openssl x509 -in cert.pem -noout -text -verify",
    verifyLabel: hasKh("Parse the certificate with OpenSSL", "ញែកវិញ្ញាបនបត្រដោយ OpenSSL"),
  },
  "x509-to-jwk-converter": {
    nameKh: "កម្មវិធីបម្លែង X.509 ទៅ JWK",
    family: "jwk",
    overview: hasKh(
      "Extract the public key of one or more X.509 certificates as a JWK with x5c and x5t#S256, and show subject, issuer, serial and validity.",
      "ស្រង់កូនសោសាធារណៈនៃវិញ្ញាបនបត្រ X.509 មួយ ឬច្រើនជា JWK ជាមួយ x5c និង x5t#S256 ហើយបង្ហាញ subject issuer serial និងសុពលភាព។",
    ),
    purpose: hasKh(
      "Publish a certificate's key in a JWKS with the matching certificate members.",
      "បោះពុម្ពកូនសោនៃវិញ្ញាបនបត្រក្នុង JWKS ជាមួយសមាជិកវិញ្ញាបនបត្រត្រូវគ្នា។",
    ),
    whenToUse: hasKh(
      "Use it when your identity provider gives you a certificate instead of a JWKS.",
      "ប្រើពេល identity provider ឱ្យវិញ្ញាបនបត្រជំនួស JWKS។",
    ),
    useCase: hasKh(
      "Convert an IdP signing certificate to a JWK and verify its thumbprint.",
      "បម្លែងវិញ្ញាបនបត្រចុះហត្ថលេខារបស់ IdP ទៅជា JWK ហើយផ្ទៀងផ្ទាត់ thumbprint។",
    ),
    options: [
      textarea("certificate", {
        required: true,
        label: ["Certificate (PEM)", "វិញ្ញាបនបត្រ (PEM)"],
        help: ["One or more -----BEGIN CERTIFICATE----- blocks.", "ប្លុក -----BEGIN CERTIFICATE----- មួយ ឬច្រើន។"],
      }),
      bool("includeX5c", true, {
        label: ["Include x5c", "រួមបញ្ចូល x5c"],
        help: ["Add the certificate as x5c to the JWK.", "បន្ថែមវិញ្ញាបនបត្រជា x5c ទៅ JWK។"],
      }),
    ],
    run: form(fromX509Run),
    samples: [{ certificate: FX_CERT_PEM }, { certificate: FX_CERT_PEM, includeX5c: false }],
    related: "jwk-to-x509-converter",
    limits: hasKh(
      "The certificate is only read: its signature, dates, chain and revocation are not validated, so a key from a certificate is not thereby trusted.",
      "វិញ្ញាបនបត្រត្រូវបានអានតែប៉ុណ្ណោះ៖ ហត្ថលេខា កាលបរិច្ឆេទ ខ្សែសង្វាក់ និងការដកហូតមិនត្រូវបានផ្ទៀងផ្ទាត់ទេ ដូច្នេះកូនសោពីវិញ្ញាបនបត្រមិនមែនត្រូវបានទុកចិត្តដោយសារនោះទេ។",
    ),
    verifyCommand: "openssl x509 -in cert.pem -noout -fingerprint -sha256 -subject -dates",
    verifyLabel: hasKh("Show the certificate facts with OpenSSL", "បង្ហាញព័ត៌មានវិញ្ញាបនបត្រដោយ OpenSSL"),
  },
  "jwk-public-key-extractor": {
    nameKh: "កម្មវិធីស្រង់កូនសោសាធារណៈពី JWK",
    family: "jwk",
    overview: hasKh(
      "Remove every private member from a private JWK or PEM and output the public JWK, public PEM and thumbprint.",
      "ដកសមាជិកឯកជនទាំងអស់ចេញពី JWK ឬ PEM ឯកជន ហើយបង្កើត JWK សាធារណៈ PEM សាធារណៈ និង thumbprint។",
    ),
    purpose: hasKh("Publish the verifying half of a key without risking the secret half.", "បោះពុម្ពផ្នែកផ្ទៀងផ្ទាត់នៃកូនសោ ដោយមិនប្រថុយផ្នែកសម្ងាត់។"),
    whenToUse: hasKh("Use it before putting a key into a JWKS.", "ប្រើមុនដាក់កូនសោក្នុង JWKS។"),
    useCase: hasKh(
      "Turn an exported private JWK into the public entry for /.well-known/jwks.json.",
      "បម្លែង JWK ឯកជនដែលបាននាំចេញជាធាតុសាធារណៈសម្រាប់ /.well-known/jwks.json។",
    ),
    options: [
      jwkBox([
        "A private key as JWK, JWKS or PEM. A public key is passed through unchanged.",
        "កូនសោឯកជនជា JWK JWKS ឬ PEM។ កូនសោសាធារណៈត្រូវបានបញ្ជូនដោយមិនប្តូរ។",
      ]),
    ],
    run: form(extractRun),
    samples: [{ jwk: privJwk("rsa") }, { jwk: j({ keys: [FX_KEYS.p256.privateJwk, FX_KEYS.ed25519.privateJwk] }) }],
    related: "jwk-validator",
    limits: hasKh(
      "Symmetric keys have no public half. Always run the JWK validator with Must be public before publishing.",
      "កូនសោស៊ីមេទ្រីគ្មានផ្នែកសាធារណៈ។ សូមដំណើរការឧបករណ៍ផ្ទៀងផ្ទាត់ JWK ជាមួយ 'ត្រូវតែសាធារណៈ' មុនបោះពុម្ពជានិច្ច។",
    ),
    verifyCommand: 'jq \'has("d") or has("p") or has("k")\' public-jwk.json   # must print false',
    verifyLabel: hasKh("Confirm no private member remains", "បញ្ជាក់ថាគ្មានសមាជិកឯកជនសល់"),
  },
  "jwk-key-comparison": {
    nameKh: "កម្មវិធីប្រៀបធៀបកូនសោ JWK",
    family: "jwk",
    overview: hasKh(
      "Compare two keys: same type, same key material, same thumbprint, private/public pair relationship and differing metadata.",
      "ប្រៀបធៀបកូនសោពីរ៖ ប្រភេទដូចគ្នា សម្ភារកូនសោដូចគ្នា thumbprint ដូចគ្នា ទំនាក់ទំនងគូឯកជន/សាធារណៈ និង metadata ខុសគ្នា។",
    ),
    purpose: hasKh(
      "Answer 'is this the same key?' and 'does this public key belong to that private key?'",
      "ឆ្លើយថា 'នេះជាកូនសោដូចគ្នាឬ?' និង 'កូនសោសាធារណៈនេះជារបស់កូនសោឯកជននោះឬ?'",
    ),
    whenToUse: hasKh(
      "Use it after a rotation to confirm the published key matches the key that signs.",
      "ប្រើក្រោយការបង្វិលដើម្បីបញ្ជាក់ថាកូនសោដែលបោះពុម្ពត្រូវនឹងកូនសោដែលចុះហត្ថលេខា។",
    ),
    useCase: hasKh(
      "Check that a JWKS entry is the public half of your private signing key.",
      "ពិនិត្យថាធាតុ JWKS គឺជាផ្នែកសាធារណៈនៃកូនសោចុះហត្ថលេខាឯកជនរបស់អ្នក។",
    ),
    options: [
      jwkBox(["The first key (JWK or PEM).", "កូនសោទីមួយ (JWK ឬ PEM)។"]),
      textarea("key2", {
        required: true,
        label: ["Second key", "កូនសោទីពីរ"],
        help: ["The key to compare with (JWK or PEM).", "កូនសោសម្រាប់ប្រៀបធៀប (JWK ឬ PEM)។"],
      }),
    ],
    run: form(compareRun),
    samples: [
      { jwk: privJwk("p256"), key2: pubJwk("p256") },
      { jwk: pubJwk("rsa"), key2: pubJwk("p256") },
    ],
    related: "jwk-thumbprint-generator",
    limits: hasKh(
      "Comparison uses public key material only (and k for symmetric keys); it does not compare certificates or metadata for meaning.",
      "ការប្រៀបធៀបប្រើតែសម្ភារកូនសោសាធារណៈ (និង k សម្រាប់កូនសោស៊ីមេទ្រី)។",
    ),
  },
};
