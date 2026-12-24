/* JWS tools (RFC 7515, RFC 7797): generate, decode, validate, convert, detach and multi-sign. Decoding never claims verification. */
import type { Opts } from "../../shared/opts";
import { b64uDecode, b64uEncode, strictUtf8, utf8 } from "../core/bytes";
import { failErr, type Pair } from "../core/errors";
import { FX_HS_SECRET, FX_JWKS_TEXT, FX_KEYS, FX_PAYLOAD } from "../core/fixtures";
import {
  JWS_COMPACT,
  JWS_DETACHED,
  JWS_DETACHED_TEXT,
  JWS_FLATTENED,
  JWS_GENERAL,
  JWS_TEXT,
  JWS_UNENCODED,
  JWS_UNENCODED_TEXT,
} from "../core/jws-fixtures";
import {
  buildJws,
  describePayload,
  effectiveHeader,
  isUnencoded,
  jwsSigningInput,
  parseJws,
  payloadBytesOf,
  readPayload,
  serializeJws,
  structureProblems,
  verifyJwsSignature,
  type JwsDoc,
  type JwsForm,
  type SignerSpec,
} from "../core/jws";
import { isObject, parseJson, type JsonObject } from "../core/jwt";
import { describeJwk, parseKeys, selectKey, type Jwk } from "../core/keys";
import { isKnownAlg, signBytes } from "../core/sign";
import {
  ALG_VALUES,
  bool,
  decodeOnly,
  form,
  jsonOut,
  num,
  secretBox,
  select,
  text,
  textarea,
  type JwtOption,
  type JwtTool,
} from "../core/spec";

const ENC4 = ["utf8", "base64url", "base64", "hex"] as const;
const rsaPriv = JSON.stringify(FX_KEYS.rsa.privateJwk);
const edPriv = JSON.stringify(FX_KEYS.ed25519.privateJwk);

// ------------------------------------------------------------------------------------ shared options
const jwsOpt = (extra: Partial<JwtOption> = {}): JwtOption =>
  textarea("jws", {
    required: true,
    label: ["JWS", "JWS"],
    help: [
      "A JWS in compact form (header.payload.signature, payload may be empty when detached) or as flattened or general JSON.",
      "JWS ជាទម្រង់ចង្អៀត (header.payload.signature payload អាចទទេពេលដាច់ដោយឡែក) ឬ JSON flattened ឬ general។",
    ],
    ...extra,
  });
const payloadOpt = (required = false): JwtOption =>
  textarea("payload", {
    required,
    help: [
      "The payload to sign or the detached payload to verify against (text, or see payloadFormat).",
      "payload ដែលត្រូវចុះហត្ថលេខា ឬ payload ដាច់ដោយឡែកសម្រាប់ផ្ទៀងផ្ទាត់ (អត្ថបទ ឬមើល payloadFormat)។",
    ],
  });
const payloadFormatOpt = select("payloadFormat", ["utf8", "base64url", "hex"], "utf8", {
  label: ["Payload format", "ទម្រង់ payload"],
  help: ["How the payload text is read: UTF-8 text, Base64URL bytes or hex bytes.", "របៀបអាន payload៖ អត្ថបទ UTF-8 បៃ Base64URL ឬបៃ hex។"],
});
const algOpt = select("algorithm", ALG_VALUES, "HS256");
const keyBox = textarea("key", {
  help: [
    "Sign: the PRIVATE key (JWK or PKCS#8 PEM). Verify: the PUBLIC key, a JWKS or a certificate. Throwaway keys only; nothing leaves your browser.",
    "ចុះហត្ថលេខា៖ កូនសោឯកជន (JWK ឬ PKCS#8 PEM)។ ផ្ទៀងផ្ទាត់៖ កូនសោសាធារណៈ JWKS ឬវិញ្ញាបនបត្រ។ ប្រើតែកូនសោសាកល្បង គ្មានអ្វីចាកចេញពីកម្មវិធីរុករកទេ។",
  ],
});
const secretOpts = [secretBox("secret"), select("secretEncoding", ENC4, "utf8")];
const headerOpt = (
  name = "header",
  extra: Pair = [
    'Extra PROTECTED header members as JSON, for example {"typ":"JWT","kid":"key-1"}. alg is set by the algorithm option.',
    'សមាជិក header ដែលត្រូវការពារបន្ថែមជា JSON ឧទាហរណ៍ {"typ":"JWT","kid":"key-1"}។ alg ត្រូវបានកំណត់ដោយជម្រើសក្បួនដោះស្រាយ។',
  ],
) => textarea(name, { help: extra });
const allowedOpt = text("allowedAlgorithms", "");
const policyOpt = select("policy", ["all", "any", "threshold"], "all", {
  label: ["Signature policy", "គោលការណ៍ហត្ថលេខា"],
  help: [
    "all: every signature must verify. any: one is enough. threshold: at least minSignatures must verify.",
    "all៖ ហត្ថលេខាទាំងអស់ត្រូវផ្ទៀងផ្ទាត់។ any៖ មួយគ្រប់គ្រាន់។ threshold៖ យ៉ាងតិច minSignatures ត្រូវផ្ទៀងផ្ទាត់។",
  ],
});
const minSigOpt = num("minSignatures", 1, 1, 20, {
  label: ["Minimum valid signatures", "ហត្ថលេខាត្រឹមត្រូវអប្បបរមា"],
  help: ["Used by the threshold policy.", "ប្រើដោយគោលការណ៍ threshold។"],
});
const detachedPayloadOpt = textarea("payload", {
  help: [
    "The detached payload (the content that is not inside the JWS). Leave empty when the JWS carries its payload.",
    "payload ដាច់ដោយឡែក (មាតិកាដែលមិននៅក្នុង JWS)។ ទុកទទេពេល JWS មាន payload នៅក្នុង។",
  ],
});

const jsonObject = (raw: string | null, what: string): JsonObject | undefined => {
  if (!raw || !raw.trim()) return undefined;
  const v = parseJson(raw, what);
  return isObject(v) ? v : failErr("notObject", { what });
};
const list = (raw: string | null): string[] | undefined => {
  const l = (raw ?? "").split(/[\s,]+/).filter(Boolean);
  return l.length ? l : undefined;
};
const secretEnc = (o: Opts) => o.choice("secretEncoding", ENC4, "utf8");

/** Reads the signing key that fits the algorithm: `secret` for HS, `key` otherwise. */
function signerOf(o: Opts, alg: string, extra: { protectedExtra?: JsonObject; unprotected?: JsonObject } = {}): SignerSpec {
  if (!isKnownAlg(alg)) failErr("badAlg", { alg: String(alg).slice(0, 40) });
  const raw = alg.startsWith("HS") ? (o.str("secret", null) ?? o.str("key", null)) : o.str("key", null);
  if (!raw) failErr("noKey");
  const keys = parseKeys(raw as string, { secretEncoding: secretEnc(o) });
  const kid = o.str("kid", "") || undefined;
  const k = selectKey(keys, kid);
  const protectedExtra = { ...(extra.protectedExtra ?? {}) };
  if (kid && !("kid" in protectedExtra) && !(extra.unprotected && "kid" in extra.unprotected)) protectedExtra.kid = kid;
  return { alg, jwk: k.jwk, protectedExtra, unprotected: extra.unprotected };
}
/** Verification key text: `secret` when given, otherwise `key`. */
function verifyKeyText(o: Opts): string {
  const k = o.str("secret", null) ?? o.str("key", null);
  return k ?? failErr("noKey");
}

function keyFacts(jwk: Jwk) {
  const i = describeJwk(jwk);
  return { type: i.type, bits: i.bits, strength: i.strength, note: i.note };
}

// ------------------------------------------------------------------------------------ generators
async function generate(o: Opts) {
  const alg = o.choice("algorithm", ALG_VALUES, "HS256");
  const serialization = o.choice("serialization", ["compact", "flattened"] as const, "compact");
  const payload = readPayload(
    o.str("payload", null, true) as string,
    o.choice("payloadFormat", ["utf8", "base64url", "hex"] as const, "utf8"),
  );
  const unprotected = jsonObject(o.str("unprotectedHeader", null), "The unprotected header");
  if (unprotected && serialization === "compact")
    failErr("badOption", { name: "unprotectedHeader", reason: "compact serialization has no unprotected header" });
  const signer = signerOf(o, alg, { protectedExtra: jsonObject(o.str("header", null), "The header"), unprotected });
  const { jws, doc } = await buildJws({ payload, signers: [signer], form: serialization });
  const check = await verifyJwsSignature(doc, 0, {
    keyText: JSON.stringify(
      alg.startsWith("HS")
        ? signer.jwk
        : { ...signer.jwk, d: undefined, p: undefined, q: undefined, dp: undefined, dq: undefined, qi: undefined },
    ),
    allowed: [alg],
  });
  return {
    jws,
    serialization,
    protectedHeader: doc.signatures[0].protectedHeader,
    ...(unprotected ? { unprotectedHeader: unprotected } : {}),
    payloadBytes: payload.length,
    payloadIsJsonObject: (() => {
      const t = strictUtf8(payload);
      try {
        return t !== null && isObject(JSON.parse(t));
      } catch {
        return false;
      }
    })(),
    selfVerification: { performed: true, signatureValid: check.verified },
    key: keyFacts(signer.jwk),
    warnings: [
      "A JWS is signed, not encrypted: anyone can read the payload.",
      ...(alg.startsWith("HS") && (describeJwk(signer.jwk).bits ?? 0) < Number(alg.slice(2))
        ? [`The secret is shorter than the ${alg} hash size (RFC 7518 3.2).`]
        : []),
    ],
  };
}

async function signatureOnly(o: Opts) {
  const header = jsonObject(o.str("protectedHeader", null, true), "The protected header") as JsonObject;
  const alg = typeof header.alg === "string" ? header.alg : "";
  if (!isKnownAlg(alg)) failErr("badAlg", { alg: String(alg).slice(0, 40) || "(missing)" });
  const payload = readPayload(
    o.str("payload", null, true) as string,
    o.choice("payloadFormat", ["utf8", "base64url", "hex"] as const, "utf8"),
  );
  const signer = signerOf(o, alg);
  const protectedB64 = b64uEncode(utf8(JSON.stringify(header)));
  const unenc = header.b64 === false;
  const input = jwsSigningInput(protectedB64, payload, unenc);
  const sig = await signBytes(alg, signer.jwk, input);
  return {
    algorithm: alg,
    protectedHeaderBase64url: protectedB64,
    signingInputChars: input.length,
    signature: b64uEncode(sig),
    signatureBytes: sig.length,
    jwsCompactIfUsedWithThisPayload: unenc
      ? `${protectedB64}..${b64uEncode(sig)} (detached, b64 false)`
      : `${protectedB64}.${b64uEncode(payload)}.${b64uEncode(sig)}`,
    key: keyFacts(signer.jwk),
    note: "Only the signature was computed. Anyone with the public key can check it; the payload is not encrypted.",
  };
}

// ------------------------------------------------------------------------------------ decode / inspect
const PARAMS: Record<string, { en: string; risk?: string }> = {
  alg: { en: "Signature algorithm. A verifier must choose it from its own allow-list, never trust it blindly." },
  typ: { en: "Media type hint such as JWT or application/at+jwt." },
  cty: { en: "Content type of the payload (for example JWT for a nested token)." },
  kid: { en: "Key identifier used to select the verification key." },
  crit: { en: "Extensions the verifier must understand; unknown ones mean the JWS must be rejected." },
  b64: { en: "RFC 7797: false means the payload is signed unencoded." },
  jku: { en: "URL of a JWK Set.", risk: "Never fetch keys from a URL chosen by the token (SSRF and key injection)." },
  jwk: {
    en: "A public key embedded in the header.",
    risk: "Never trust a key embedded in the token itself: an attacker can supply their own.",
  },
  x5u: { en: "URL of an X.509 certificate chain.", risk: "Never fetch certificates from a URL chosen by the token." },
  x5c: { en: "An embedded X.509 certificate chain.", risk: "Only trust it after validating the chain to a trusted root you control." },
  x5t: { en: "SHA-1 thumbprint of the certificate (legacy)." },
  "x5t#S256": { en: "SHA-256 thumbprint of the certificate." },
};

function decodeDoc(d: JwsDoc, detached?: Uint8Array) {
  const problems = structureProblems(d);
  const sigs = d.signatures.map((s, i) => {
    const h = effectiveHeader(s);
    const params = Object.fromEntries(
      Object.entries(h).map(([k, v]) => [
        k,
        {
          value: v,
          where: s.protectedHeader && k in s.protectedHeader ? "protected" : "unprotected",
          ...(PARAMS[k] ? { meaning: PARAMS[k].en } : {}),
          ...(PARAMS[k]?.risk ? { risk: PARAMS[k].risk } : {}),
        },
      ]),
    );
    return {
      index: i,
      algorithm: typeof h.alg === "string" ? h.alg : null,
      algorithmSupported: isKnownAlg(h.alg),
      kid: typeof h.kid === "string" ? h.kid : null,
      protectedHeader: s.protectedHeader,
      unprotectedHeader: s.unprotected ?? null,
      parameters: params,
      signatureBytes: b64uDecode(s.signatureB64, "Signature").length,
    };
  });
  const warnings: string[] = [];
  for (const s of d.signatures) {
    const h = effectiveHeader(s);
    if (typeof h.alg === "string" && h.alg.toLowerCase() === "none") warnings.push("alg is none: unsigned, never accept it.");
    for (const k of ["jku", "jwk", "x5u", "x5c"])
      if (k in h) warnings.push(`The header carries ${k}: do not trust key material that arrives inside the token.`);
  }
  return {
    sigs,
    problems,
    warnings,
    payload: d.payload === null && !detached ? null : describePayload(payloadBytesOf(d, detached as never)),
  };
}

const detachedBytes = (o: Opts) => {
  const p = o.str("payload", null);
  return p ? readPayload(p, o.choice("payloadFormat", ["utf8", "base64url", "hex"] as const, "utf8")) : undefined;
};

function decode(o: Opts) {
  const d = parseJws(o.str("jws", null, true) as string);
  const x = decodeDoc(d, detachedBytes(o));
  return {
    verification: decodeOnly(),
    serialization: d.form,
    signatureCount: d.signatures.length,
    payloadDetached: d.payload === null,
    unencodedPayload: isUnencoded(d.signatures[0]),
    signatures: x.sigs,
    payload: x.payload ?? "detached: supply the payload to see it",
    structureProblems: x.problems,
    unknownMembers: d.extraMembers,
    warnings: x.warnings,
  };
}

function inspectHeader(o: Opts) {
  const d = parseJws(o.str("jws", null, true) as string);
  const x = decodeDoc(d);
  return {
    verification: decodeOnly(),
    serialization: d.form,
    headers: x.sigs.map(({ index, algorithm, kid, protectedHeader, unprotectedHeader, parameters }) => ({
      index,
      algorithm,
      kid,
      protectedHeader,
      unprotectedHeader,
      parameters,
    })),
    structureProblems: x.problems,
    warnings: x.warnings,
  };
}

function inspectPayload(o: Opts) {
  const d = parseJws(o.str("jws", null, true) as string);
  const det = detachedBytes(o);
  if (d.payload === null && !det)
    failErr("badOption", { name: "payload", reason: "this JWS has a detached payload: provide it to inspect it" });
  const bytes = payloadBytesOf(d, det);
  const info = describePayload(bytes);
  const h = effectiveHeader(d.signatures[0]);
  const claims = isObject(info.json) ? Object.keys(info.json as JsonObject) : null;
  return {
    verification: decodeOnly(),
    encoding: isUnencoded(d.signatures[0]) ? "unencoded (RFC 7797 b64 false)" : "Base64URL",
    declaredContentType: typeof h.cty === "string" ? h.cty : null,
    ...info,
    ...(claims ? { memberNames: claims } : {}),
    note: "The payload is shown as carried. Its integrity is only guaranteed after the signature is verified with a trusted key.",
  };
}

// ------------------------------------------------------------------------------------ validate
async function validate(o: Opts) {
  const d = parseJws(o.str("jws", null, true) as string);
  const det = detachedBytes(o);
  const problems = structureProblems(d);
  const policy = o.choice("policy", ["all", "any", "threshold"] as const, "all");
  const min = o.int("minSignatures", 1, 1, 20);
  const keyText = verifyKeyText(o);
  const allowed = list(o.str("allowedAlgorithms", ""));
  const results = [];
  for (let i = 0; i < d.signatures.length; i++) {
    const r = await verifyJwsSignature(d, i, {
      keyText,
      allowed,
      detached: det,
      secretEncoding: secretEnc(o),
    }).catch((e: unknown) => ({
      verified: false,
      alg: String(effectiveHeader(d.signatures[i]).alg ?? ""),
      reason: e instanceof Error ? e.message.slice(0, 160) : "error",
      keySource: "n/a",
      findings: [],
    }));
    results.push({
      index: i,
      algorithm: r.alg,
      signatureValid: r.verified,
      ...(r.reason ? { reason: r.reason } : {}),
      keySource: r.keySource,
      findings: r.findings,
    });
  }
  const ok = results.filter((r) => r.signatureValid).length;
  const pass = policy === "all" ? ok === results.length : policy === "any" ? ok >= 1 : ok >= min;
  const valid = pass && problems.length === 0;
  return {
    verification: { performed: true, policy, validSignatures: ok, totalSignatures: results.length },
    valid,
    serialization: d.form,
    results,
    structureProblems: problems,
    ...(valid
      ? { payload: describePayload(payloadBytesOf(d, det)) }
      : { payload: "withheld: the JWS is not valid, so its content cannot be trusted" }),
  };
}

async function validateSignature(o: Opts) {
  const input = (o.str("signingInput", null, true) as string).trim();
  const dot = input.indexOf(".");
  if (dot < 1) failErr("badOption", { name: "signingInput", reason: "expected BASE64URL(header).PAYLOAD" });
  const sigText = (o.str("signature", null, true) as string).trim();
  const d = parseJws(`${input.slice(0, dot)}.${input.slice(dot + 1)}.${sigText}`);
  const alg = o.choice("algorithm", ALG_VALUES, "HS256");
  const r = await verifyJwsSignature(d, 0, { keyText: verifyKeyText(o), allowed: [alg], secretEncoding: secretEnc(o) });
  return {
    verification: { performed: true, algorithmExpected: alg, algorithmInHeader: r.alg },
    signatureValid: r.verified,
    ...(r.reason ? { reason: r.reason } : {}),
    findings: r.findings,
    signatureBytes: b64uDecode(sigText, "Signature").length,
    note: "Only the signature over the given signing input was checked; no claims were validated.",
  };
}

// ------------------------------------------------------------------------------------ converters
function toCompact(o: Opts) {
  const d = parseJws(o.str("jws", null, true) as string);
  const detach = o.bool("detach", false);
  const src = detach ? { ...d, payload: null } : d;
  const compact = serializeJws(src, "compact") as string;
  return {
    verification: { performed: false, notice: "Converted only. Neither the signature nor the claims were verified." },
    from: d.form,
    to: "compact",
    compact,
    lossless: true,
    payloadDetached: src.payload === null,
    notes: detach ? ["The payload was removed: send it separately and keep it byte-identical."] : [],
  };
}

function toJson(o: Opts) {
  const d = parseJws(o.str("jws", null, true) as string);
  const target = o.choice("target", ["flattened", "general"] as const, "flattened");
  const out = serializeJws(d, target as JwsForm) as JsonObject;
  return {
    verification: { performed: false, notice: "Converted only. Neither the signature nor the claims were verified." },
    from: d.form,
    to: target,
    lossless: true,
    json: out,
    text: JSON.stringify(out),
  };
}

// ------------------------------------------------------------------------------------ detached
async function detachedGenerate(o: Opts) {
  const alg = o.choice("algorithm", ALG_VALUES, "HS256");
  const unencoded = o.choice("mode", ["rfc7515", "rfc7797"] as const, "rfc7515") === "rfc7797";
  const payload = readPayload(
    o.str("payload", null, true) as string,
    o.choice("payloadFormat", ["utf8", "base64url", "hex"] as const, "utf8"),
  );
  const signer = signerOf(o, alg, { protectedExtra: jsonObject(o.str("header", null), "The header") });
  const { jws, doc } = await buildJws({ payload, signers: [signer], form: "compact", detached: true, unencoded });
  const check = await verifyJwsSignature(doc, 0, {
    keyText: JSON.stringify(
      alg.startsWith("HS")
        ? signer.jwk
        : { ...signer.jwk, d: undefined, p: undefined, q: undefined, dp: undefined, dq: undefined, qi: undefined },
    ),
    allowed: [alg],
    detached: payload,
  });
  return {
    jws,
    mode: unencoded ? "RFC 7797 unencoded payload (b64 false, crit [b64])" : "RFC 7515 Appendix F detached content",
    payloadToSendSeparately: strictUtf8(payload) ?? b64uEncode(payload),
    payloadBytes: payload.length,
    protectedHeader: doc.signatures[0].protectedHeader,
    selfVerification: { performed: true, signatureValid: check.verified },
    warnings: [
      "The receiver needs the payload byte-for-byte: any change, even whitespace, breaks the signature.",
      ...(unencoded ? ["Receivers that do not implement RFC 7797 must reject this JWS because of crit."] : []),
    ],
  };
}

async function detachedValidate(o: Opts) {
  const d = parseJws(o.str("jws", null, true) as string);
  const det = detachedBytes(o);
  const findings: string[] = [];
  if (d.payload !== null) findings.push("This JWS is not detached: it carries its own payload, which was used.");
  if (d.payload === null && !det) failErr("badOption", { name: "payload", reason: "provide the detached payload" });
  const allowed = list(o.str("allowedAlgorithms", ""));
  const r = await verifyJwsSignature(d, 0, {
    keyText: verifyKeyText(o),
    allowed,
    detached: det,
    secretEncoding: secretEnc(o),
  });
  const problems = structureProblems(d);
  return {
    verification: { performed: true, algorithmInHeader: r.alg },
    valid: r.verified && problems.length === 0,
    signatureValid: r.verified,
    ...(r.reason ? { reason: r.reason } : {}),
    mode: isUnencoded(d.signatures[0]) ? "RFC 7797 unencoded payload" : "RFC 7515 Appendix F detached content",
    payloadBytes: det ? det.length : undefined,
    findings: [...r.findings, ...findings.map((message) => ({ id: "info", severity: "info" as const, message }))],
    structureProblems: problems,
  };
}

// ------------------------------------------------------------------------------------ multiple signatures
function parseSigners(raw: string): SignerSpec[] {
  const arr = parseJson(raw, "The signers list");
  if (!Array.isArray(arr) || arr.length === 0 || arr.length > 20)
    failErr("badOption", { name: "signers", reason: "must be a JSON array of 1 to 20 signer objects" });
  return (arr as unknown[]).map((s, i) => {
    if (!isObject(s) || typeof s.alg !== "string") return failErr("badOption", { name: `signers[${i}]`, reason: "needs an alg string" });
    const material = s.key ?? s.secret;
    const text = typeof material === "string" ? material : isObject(material) ? JSON.stringify(material) : "";
    if (!text) failErr("badOption", { name: `signers[${i}]`, reason: "needs a key (JWK object, PEM text) or a secret string" });
    const k = parseKeys(text, { secretEncoding: "utf8" })[0];
    const kid = typeof s.kid === "string" ? s.kid : typeof k.jwk.kid === "string" ? k.jwk.kid : undefined;
    const unprotected = isObject(s.header) ? (s.header as JsonObject) : undefined;
    return {
      alg: s.alg,
      jwk: k.jwk,
      protectedExtra: isObject(s.protected) ? (s.protected as JsonObject) : {},
      unprotected: kid && !(unprotected && "kid" in unprotected) ? { ...(unprotected ?? {}), kid } : unprotected,
    };
  });
}

async function multiGenerate(o: Opts) {
  const signers = parseSigners(o.str("signers", null, true) as string);
  const payload = readPayload(
    o.str("payload", null, true) as string,
    o.choice("payloadFormat", ["utf8", "base64url", "hex"] as const, "utf8"),
  );
  const { jws, doc } = await buildJws({ payload, signers, form: "general" });
  const checks = await Promise.all(
    signers.map((s, i) =>
      verifyJwsSignature(doc, i, {
        keyText: JSON.stringify(
          s.alg.startsWith("HS")
            ? s.jwk
            : { ...s.jwk, d: undefined, p: undefined, q: undefined, dp: undefined, dq: undefined, qi: undefined },
        ),
        allowed: [s.alg],
      }),
    ),
  );
  return {
    jws,
    jwsText: JSON.stringify(jws),
    signatureCount: doc.signatures.length,
    signatures: doc.signatures.map((s, i) => ({
      index: i,
      algorithm: s.protectedHeader?.alg,
      kid: effectiveHeader(s).kid ?? null,
      selfVerified: checks[i].verified,
    })),
    payloadBytes: payload.length,
    note: "Each signer signs the same payload independently. A verifier decides whether all, any or a threshold of the signatures is required.",
  };
}

async function multiValidate(o: Opts) {
  const d = parseJws(o.str("jws", null, true) as string);
  const det = detachedBytes(o);
  const keysText = o.str("keys", "") as string;
  const secret = o.str("secret", null);
  let pool: { jwk: Jwk; kid?: string }[] = [];
  if (keysText.trim()) pool = parseKeys(keysText, { secretEncoding: secretEnc(o) });
  if (secret) pool = [...pool, ...parseKeys(secret, { secretEncoding: secretEnc(o) })];
  if (!pool.length) failErr("noKey");
  const allowed = list(o.str("allowedAlgorithms", ""));
  const policy = o.choice("policy", ["all", "any", "threshold"] as const, "all");
  const min = o.int("minSignatures", 1, 1, 20);
  const problems = structureProblems(d);
  const results = [];
  for (let i = 0; i < d.signatures.length; i++) {
    const h = effectiveHeader(d.signatures[i]);
    const kid = typeof h.kid === "string" ? h.kid : undefined;
    const byKid = kid ? pool.filter((p) => (p.kid ?? p.jwk.kid) === kid) : [];
    const candidates = byKid.length ? byKid : pool;
    let best: Awaited<ReturnType<typeof verifyJwsSignature>> | null = null;
    for (const c of candidates) {
      const r = await verifyJwsSignature(d, i, {
        keyText: JSON.stringify(c.jwk),
        allowed,
        detached: det,
      }).catch(() => null);
      if (r && (!best || r.verified)) best = r;
      if (r?.verified) break;
    }
    results.push({
      index: i,
      algorithm: String(h.alg ?? ""),
      kid: kid ?? null,
      keysTried: candidates.length,
      signatureValid: best?.verified ?? false,
      ...(best && !best.verified ? { reason: best.reason, findings: best.findings } : {}),
    });
  }
  const ok = results.filter((r) => r.signatureValid).length;
  const pass = policy === "all" ? ok === results.length : policy === "any" ? ok >= 1 : ok >= min;
  return {
    verification: { performed: true, policy, validSignatures: ok, totalSignatures: results.length },
    valid: pass && problems.length === 0,
    results,
    structureProblems: problems,
    note: "Keys are matched by kid when a key with that kid exists, otherwise every key that fits the algorithm is tried.",
  };
}

// ------------------------------------------------------------------------------------ registry
const T = (base: Omit<JwtTool, "family" | "run"> & { run: (o: Opts) => unknown | Promise<unknown>; file: string }): JwtTool => {
  const { run, file, ...rest } = base;
  return { ...rest, family: "jws", run: form(async (o) => jsonOut(await run(o), file) as never) };
};
const NOTE_LIMIT: Pair = [
  "Everything runs in your browser; keys and payloads are never stored or sent.",
  "អ្វីៗដំណើរការក្នុងកម្មវិធីរុករក កូនសោ និង payload មិនត្រូវបានរក្សាទុក ឬផ្ញើទេ។",
];
const HS_SAMPLE = { payload: JWS_TEXT, secret: FX_HS_SECRET };

export const jwsTools: Record<string, JwtTool> = {
  "jws-generator": T({
    nameKh: "កម្មវិធីបង្កើត JWS",
    overview: [
      "Sign any payload as a JWS in compact or flattened JSON form with HS, RS, PS, ES, ES256K or EdDSA, and self-verify the result.",
      "ចុះហត្ថលេខា payload ណាមួយជា JWS ទម្រង់ចង្អៀត ឬ JSON flattened ជាមួយ HS, RS, PS, ES, ES256K ឬ EdDSA ហើយផ្ទៀងផ្ទាត់លទ្ធផលដោយខ្លួនឯង។",
    ],
    purpose: [
      "Create standards-correct JWS objects for any content, not only JWT claims.",
      "បង្កើតវត្ថុ JWS ត្រឹមត្រូវតាមស្តង់ដារសម្រាប់មាតិកាណាមួយ មិនមែនតែ claims របស់ JWT ប៉ុណ្ណោះ។",
    ],
    whenToUse: [
      "Use it to sign webhooks, documents or test fixtures and to learn how protected headers and payloads fit together.",
      "ប្រើដើម្បីចុះហត្ថលេខា webhook ឯកសារ ឬទិន្នន័យសាកល្បង និងរៀនថា protected header និង payload ផ្គូផ្គងគ្នាយ៉ាងណា។",
    ],
    useCase: [
      "Produce a signed webhook body that a partner can verify with your public key.",
      "បង្កើតតួ webhook ដែលបានចុះហត្ថលេខាដែលដៃគូអាចផ្ទៀងផ្ទាត់ដោយកូនសោសាធារណៈរបស់អ្នក។",
    ],
    options: [
      payloadOpt(true),
      payloadFormatOpt,
      algOpt,
      select("serialization", ["compact", "flattened"], "compact", {
        label: ["Serialization", "ទម្រង់ស៊េរី"],
        help: [
          "compact is one dotted string; flattened is a JSON object that can also carry an unprotected header.",
          "compact ជាខ្សែអក្សរមួយមានចុច flattened ជា JSON object ដែលអាចមាន unprotected header ផងដែរ។",
        ],
      }),
      headerOpt(),
      textarea("unprotectedHeader", {
        label: ["Unprotected header JSON", "JSON របស់ unprotected header"],
        help: [
          "Flattened only: header members that are not integrity protected.",
          "សម្រាប់ flattened តែប៉ុណ្ណោះ៖ សមាជិក header ដែលមិនត្រូវបានការពារភាពត្រឹមត្រូវ។",
        ],
      }),
      ...secretOpts,
      keyBox,
      text("kid", ""),
    ],
    run: generate,
    file: "jws.json",
    samples: [
      { ...HS_SAMPLE, algorithm: "HS256", serialization: "compact" },
      {
        payload: JSON.stringify(FX_PAYLOAD),
        algorithm: "RS256",
        serialization: "flattened",
        key: rsaPriv,
        unprotectedHeader: '{"purpose":"demo"}',
        header: '{"typ":"JWT"}',
      },
    ],
    related: "jws-validator",
    limits: NOTE_LIMIT,
    emitsKeys: false,
  }),
  "jws-decoder": T({
    nameKh: "កម្មវិធីបកស្រាយ JWS",
    overview: [
      "Decode a compact or JSON JWS into headers, payload and signature sizes. Decoding is not verifying: the signature is never checked here.",
      "បកស្រាយ JWS ទម្រង់ចង្អៀត ឬ JSON ជា header, payload និងទំហំហត្ថលេខា។ ការបកស្រាយមិនមែនជាការផ្ទៀងផ្ទាត់ទេ ហត្ថលេខាមិនត្រូវបានពិនិត្យនៅទីនេះឡើយ។",
    ],
    purpose: [
      "See what a JWS claims, with warnings about risky header parameters, without trusting any of it.",
      "មើលអ្វីដែល JWS អះអាង ជាមួយការព្រមានអំពីប៉ារ៉ាម៉ែត្រ header ដែលមានហានិភ័យ ដោយមិនទុកចិត្តអ្វីទាំងអស់។",
    ],
    whenToUse: [
      "Use it to debug a token or signed message when you only need to read it.",
      "ប្រើដើម្បីដោះស្រាយបញ្ហា token ឬសារដែលបានចុះហត្ថលេខា ពេលអ្នកគ្រាន់តែត្រូវអានវា។",
    ],
    useCase: [
      "Read a webhook signature header to find which key id and algorithm the sender used.",
      "អាន header ហត្ថលេខា webhook ដើម្បីរកថាអ្នកផ្ញើប្រើ key id និងក្បួនដោះស្រាយអ្វី។",
    ],
    options: [jwsOpt(), detachedPayloadOpt],
    run: decode,
    file: "jws-decoded.json",
    samples: [{ jws: JWS_COMPACT }, { jws: JWS_GENERAL }],
    related: "jws-validator",
    limits: [
      "Decode only: nothing is verified. Detached payloads need the payload option.",
      "ដកស្រង់ប៉ុណ្ណោះ គ្មានអ្វីត្រូវបានផ្ទៀងផ្ទាត់ទេ។ payload ដាច់ដោយឡែកត្រូវការជម្រើស payload។",
    ],
  }),
  "jws-validator": T({
    nameKh: "កម្មវិធីផ្ទៀងផ្ទាត់ JWS",
    overview: [
      "Verify a compact or JSON JWS (one or many signatures) with your key, a caller-controlled algorithm list and an all/any/threshold policy.",
      "ផ្ទៀងផ្ទាត់ JWS ទម្រង់ចង្អៀត ឬ JSON (មួយ ឬច្រើនហត្ថលេខា) ជាមួយកូនសោរបស់អ្នក បញ្ជីក្បួនដោះស្រាយដែលអ្នកគ្រប់គ្រង និងគោលការណ៍ all/any/threshold។",
    ],
    purpose: [
      "Decide whether a signed message is authentic, with algorithm confusion and alg none blocked.",
      "សម្រេចថាសារដែលបានចុះហត្ថលេខាពិតប្រាកដឬអត់ ដោយទប់ស្កាត់ algorithm confusion និង alg none។",
    ],
    whenToUse: [
      "Use it before trusting any JWS content, including detached and unencoded payloads.",
      "ប្រើមុនពេលទុកចិត្តមាតិកា JWS ណាមួយ រួមទាំង payload ដាច់ដោយឡែក និងមិនអ៊ិនកូដ។",
    ],
    useCase: [
      "Check a partner's signed callback against their published JWKS.",
      "ពិនិត្យ callback ដែលបានចុះហត្ថលេខារបស់ដៃគូជាមួយ JWKS ដែលពួកគេផ្សព្វផ្សាយ។",
    ],
    options: [jwsOpt(), detachedPayloadOpt, payloadFormatOpt, ...secretOpts, keyBox, allowedOpt, policyOpt, minSigOpt],
    run: validate,
    file: "jws-validation.json",
    samples: [
      { jws: JWS_COMPACT, secret: FX_HS_SECRET },
      { jws: JWS_GENERAL, key: FX_JWKS_TEXT, policy: "threshold", minSignatures: 2, secret: FX_HS_SECRET },
    ],
    related: "jws-decoder",
    limits: [
      "Verifies signatures only; it does not validate JWT claims such as exp or aud (use the JWT validators for that).",
      "ផ្ទៀងផ្ទាត់តែហត្ថលេខា មិនពិនិត្យ claims របស់ JWT ដូចជា exp ឬ aud ទេ (ប្រើឧបករណ៍ផ្ទៀងផ្ទាត់ JWT សម្រាប់នោះ)។",
    ],
  }),
  "jws-signature-generator": T({
    nameKh: "កម្មវិធីបង្កើតហត្ថលេខា JWS",
    overview: [
      "Compute only the JWS signature for a protected header and payload, plus the exact signing input it covers.",
      "គណនាតែហត្ថលេខា JWS សម្រាប់ protected header និង payload រួមទាំង signing input ពិតប្រាកដដែលវាគ្របដណ្តប់។",
    ],
    purpose: [
      "Understand and test the signature step in isolation, for example against another implementation.",
      "យល់ និងសាកល្បងជំហានហត្ថលេខាដាច់ដោយឡែក ឧទាហរណ៍ប្រៀបធៀបជាមួយការអនុវត្តផ្សេង។",
    ],
    whenToUse: [
      "Use it when you assemble the JWS yourself or debug a library that produces a different signature.",
      "ប្រើពេលអ្នកផ្គុំ JWS ខ្លួនឯង ឬដោះស្រាយបណ្ណាល័យដែលផលិតហត្ថលេខាខុសគ្នា។",
    ],
    useCase: [
      "Cross-check the HS256 signature produced by your server code for a known header and payload.",
      "ពិនិត្យឆ្លងហត្ថលេខា HS256 ដែលកូដម៉ាស៊ីនមេរបស់អ្នកបង្កើតសម្រាប់ header និង payload ដែលស្គាល់។",
    ],
    options: [
      textarea("protectedHeader", {
        required: true,
        label: ["Protected header JSON", "JSON របស់ protected header"],
        help: [
          "The protected header as JSON; it must contain alg. It is serialized exactly as typed (compact JSON).",
          "protected header ជា JSON ត្រូវមាន alg។ វាត្រូវបានស៊េរីតាមដែលវាយ។",
        ],
      }),
      payloadOpt(true),
      payloadFormatOpt,
      ...secretOpts,
      keyBox,
      text("kid", ""),
    ],
    run: signatureOnly,
    file: "jws-signature.json",
    samples: [
      { protectedHeader: '{"alg":"HS256"}', ...HS_SAMPLE },
      { protectedHeader: '{"alg":"EdDSA","kid":"demo-ed25519"}', payload: JWS_TEXT, key: edPriv },
    ],
    related: "jws-signature-validator",
    limits: NOTE_LIMIT,
  }),
  "jws-signature-validator": T({
    nameKh: "កម្មវិធីផ្ទៀងផ្ទាត់ហត្ថលេខា JWS",
    overview: [
      "Check one raw signature against a signing input (BASE64URL(header).payload) with a fixed expected algorithm.",
      "ពិនិត្យហត្ថលេខាឆៅមួយជាមួយ signing input (BASE64URL(header).payload) ដោយប្រើក្បួនដោះស្រាយដែលរំពឹងថេរ។",
    ],
    purpose: ["Isolate signature problems from encoding or claim problems.", "ញែកបញ្ហាហត្ថលេខាចេញពីបញ្ហា encoding ឬ claims។"],
    whenToUse: [
      "Use it when a library says the signature is invalid and you need to know if the bytes or the key are wrong.",
      "ប្រើពេលបណ្ណាល័យនិយាយថាហត្ថលេខាមិនត្រឹមត្រូវ ហើយអ្នកត្រូវដឹងថាបៃ ឬកូនសោខុស។",
    ],
    useCase: ["Verify the signature of a webhook whose payload you re-serialized.", "ផ្ទៀងផ្ទាត់ហត្ថលេខា webhook ដែល payload ត្រូវបានស៊េរីឡើងវិញ។"],
    options: [
      textarea("signingInput", {
        required: true,
        label: ["Signing input", "ទិន្នន័យដែលត្រូវចុះហត្ថលេខា"],
        help: [
          "The exact text that was signed: BASE64URL(protected header) + '.' + payload.",
          "អត្ថបទពិតប្រាកដដែលបានចុះហត្ថលេខា៖ BASE64URL(protected header) + '.' + payload។",
        ],
      }),
      textarea("signature", {
        required: true,
        label: ["Signature (Base64URL)", "ហត្ថលេខា (Base64URL)"],
        help: ["The Base64URL signature to check.", "ហត្ថលេខា Base64URL ដែលត្រូវពិនិត្យ។"],
      }),
      select("algorithm", ALG_VALUES, "HS256", {
        help: ["The only algorithm you accept; the header alg must match it.", "ក្បួនដោះស្រាយតែមួយគត់ដែលអ្នកទទួលយក alg ក្នុង header ត្រូវតែត្រូវគ្នា។"],
      }),
      ...secretOpts,
      keyBox,
    ],
    run: validateSignature,
    file: "jws-signature-check.json",
    samples: [
      {
        signingInput: JWS_COMPACT.split(".").slice(0, 2).join("."),
        signature: JWS_COMPACT.split(".")[2],
        algorithm: "HS256",
        secret: FX_HS_SECRET,
      },
      {
        signingInput: JWS_COMPACT.split(".").slice(0, 2).join("."),
        signature: JWS_COMPACT.split(".")[2],
        algorithm: "HS384",
        secret: FX_HS_SECRET,
      },
    ],
    related: "jws-validator",
    limits: [
      "Checks one signature; the advanced sample intentionally uses the wrong algorithm to show the rejection.",
      "ពិនិត្យហត្ថលេខាមួយ គំរូកម្រិតខ្ពស់ប្រើក្បួនដោះស្រាយខុសដោយចេតនាដើម្បីបង្ហាញការបដិសេធ។",
    ],
  }),
  "jws-header-inspector": T({
    nameKh: "កម្មវិធីពិនិត្យ header JWS",
    overview: [
      "Explain every JWS header parameter (alg, kid, crit, b64, jku, jwk, x5c ...) with where it sits and which ones are risky. Decode only.",
      "ពន្យល់ប៉ារ៉ាម៉ែត្រ header JWS ទាំងអស់ (alg, kid, crit, b64, jku, jwk, x5c ...) កន្លែងដែលវានៅ និងអ្វីដែលមានហានិភ័យ។ ដកស្រង់ប៉ុណ្ណោះ។",
    ],
    purpose: ["Spot unsafe header parameters before a verifier acts on them.", "រកឃើញប៉ារ៉ាម៉ែត្រ header មិនមានសុវត្ថិភាពមុនពេលអ្នកផ្ទៀងផ្ទាត់ធ្វើតាម។"],
    whenToUse: [
      "Use it when reviewing tokens from a new issuer or investigating key-selection bugs.",
      "ប្រើពេលពិនិត្យ token ពីអ្នកចេញថ្មី ឬស៊ើបអង្កេតកំហុសជ្រើសកូនសោ។",
    ],
    useCase: [
      "Confirm that a signed message uses a kid your JWKS contains and no embedded jwk.",
      "បញ្ជាក់ថាសារដែលបានចុះហត្ថលេខាប្រើ kid ដែល JWKS របស់អ្នកមាន ហើយគ្មាន jwk បង្កប់។",
    ],
    options: [jwsOpt()],
    run: inspectHeader,
    file: "jws-header.json",
    samples: [{ jws: JWS_COMPACT }, { jws: JWS_GENERAL }],
    related: "jws-decoder",
    limits: ["Decode only: nothing is verified.", "ដកស្រង់ប៉ុណ្ណោះ គ្មានអ្វីត្រូវបានផ្ទៀងផ្ទាត់ទេ។"],
  }),
  "jws-payload-inspector": T({
    nameKh: "កម្មវិធីពិនិត្យ payload JWS",
    overview: [
      "Show a JWS payload as text, JSON, hex and Base64URL, whether it is JSON, binary or unencoded. Decode only.",
      "បង្ហាញ payload JWS ជាអត្ថបទ JSON hex និង Base64URL មិនថាវាជា JSON ប្រព័ន្ធគោលពីរ ឬមិនអ៊ិនកូដ។ ដកស្រង់ប៉ុណ្ណោះ។",
    ],
    purpose: [
      "Read what was signed, including non-JSON content, without trusting it.",
      "អានអ្វីដែលបានចុះហត្ថលេខា រួមទាំងមាតិកាមិនមែន JSON ដោយមិនទុកចិត្តវា។",
    ],
    whenToUse: [
      "Use it for JWS that carry documents, hashes or binary data instead of claims.",
      "ប្រើសម្រាប់ JWS ដែលផ្ទុកឯកសារ hash ឬទិន្នន័យគោលពីរជំនួស claims។",
    ],
    useCase: ["Inspect a detached payload together with the content you were sent.", "ពិនិត្យ payload ដាច់ដោយឡែកជាមួយមាតិកាដែលអ្នកទទួលបាន។"],
    options: [jwsOpt(), detachedPayloadOpt, payloadFormatOpt],
    run: inspectPayload,
    file: "jws-payload.json",
    samples: [{ jws: JWS_COMPACT }, { jws: JWS_DETACHED, payload: JWS_DETACHED_TEXT }],
    related: "jws-decoder",
    limits: [
      "Decode only; large payloads are cut in the preview (the byte count is exact).",
      "ដកស្រង់ប៉ុណ្ណោះ payload ធំត្រូវកាត់ក្នុងការមើលជាមុន (ចំនួនបៃត្រឹមត្រូវ)។",
    ],
  }),
  "jws-compact-serialization-converter": T({
    nameKh: "កម្មវិធីបម្លែងទៅ JWS Compact",
    overview: [
      "Convert a flattened or general JSON JWS to compact serialization without changing a single signed byte. Refuses when information would be lost.",
      "បម្លែង JWS JSON flattened ឬ general ទៅទម្រង់ចង្អៀតដោយមិនប្តូរបៃដែលបានចុះហត្ថលេខា។ បដិសេធពេលព័ត៌មានអាចបាត់។",
    ],
    purpose: [
      "Move between serializations losslessly; the signature stays valid because the signing input is unchanged.",
      "ប្តូររវាងទម្រង់ស៊េរីដោយមិនបាត់បង់ ហត្ថលេខានៅតែត្រឹមត្រូវព្រោះ signing input មិនប្តូរ។",
    ],
    whenToUse: ["Use it when an HTTP header needs a single dotted string.", "ប្រើពេល HTTP header ត្រូវការខ្សែអក្សរមួយមានចុច។"],
    useCase: [
      "Turn a flattened JWS from an API response into a compact one for a header.",
      "បម្លែង JWS flattened ពី API response ទៅទម្រង់ចង្អៀតសម្រាប់ header។",
    ],
    options: [
      jwsOpt(),
      bool("detach", false, {
        label: ["Detach the payload", "ដាក់ payload ដាច់ដោយឡែក"],
        help: [
          "Remove the payload and write header..signature (RFC 7515 Appendix F).",
          "ដក payload ចេញ ហើយសរសេរ header..signature (RFC 7515 Appendix F)។",
        ],
      }),
    ],
    run: toCompact,
    file: "jws-compact.json",
    samples: [{ jws: JWS_COMPACT }, { jws: JWS_FLATTENED.replace(',"header":{"kid":"demo-hs"}', ""), detach: true }],
    related: "jws-json-serialization-converter",
    limits: [
      "Compact form cannot hold an unprotected header or several signatures: those inputs are refused, never silently dropped. Not verified.",
      "ទម្រង់ចង្អៀតមិនអាចផ្ទុក unprotected header ឬច្រើនហត្ថលេខាទេ៖ បដិសេធ មិនលុបដោយស្ងាត់ៗ។ មិនបានផ្ទៀងផ្ទាត់។",
    ],
  }),
  "jws-json-serialization-converter": T({
    nameKh: "កម្មវិធីបម្លែងទៅ JWS JSON",
    overview: [
      "Convert a compact, flattened or general JWS to flattened or general JSON serialization, keeping every protected and unprotected header.",
      "បម្លែង JWS ទម្រង់ចង្អៀត flattened ឬ general ទៅ JSON flattened ឬ general ដោយរក្សា header ទាំងអស់។",
    ],
    purpose: [
      "Reach the JSON form that supports unprotected headers and multiple signatures.",
      "ទៅដល់ទម្រង់ JSON ដែលគាំទ្រ unprotected header និងច្រើនហត្ថលេខា។",
    ],
    whenToUse: [
      "Use it when adding a second signature or a kid outside the protected header.",
      "ប្រើពេលបន្ថែមហត្ថលេខាទីពីរ ឬ kid ក្រៅ protected header។",
    ],
    useCase: [
      "Wrap a compact JWS in general JSON before another party countersigns it.",
      "ដាក់ JWS ទម្រង់ចង្អៀតក្នុង JSON general មុនភាគីផ្សេងចុះហត្ថលេខាបន្ថែម។",
    ],
    options: [
      jwsOpt(),
      select("target", ["flattened", "general"], "flattened", {
        label: ["Target serialization", "ទម្រង់ស៊េរីគោលដៅ"],
        help: ["flattened has one signature; general lists any number.", "flattened មានហត្ថលេខាមួយ general រាយបានច្រើន។"],
      }),
    ],
    run: toJson,
    file: "jws-json.json",
    samples: [
      { jws: JWS_COMPACT, target: "flattened" },
      { jws: JWS_FLATTENED, target: "general" },
    ],
    related: "jws-compact-serialization-converter",
    limits: [
      "A multi-signature JWS cannot become flattened. Converting does not verify anything.",
      "JWS ច្រើនហត្ថលេខាមិនអាចក្លាយជា flattened ទេ។ ការបម្លែងមិនផ្ទៀងផ្ទាត់អ្វីទេ។",
    ],
  }),
  "jws-detached-payload-generator": T({
    nameKh: "កម្មវិធីបង្កើត JWS payload ដាច់ដោយឡែក",
    overview: [
      "Create a JWS whose payload travels separately: RFC 7515 Appendix F (header..signature) or RFC 7797 unencoded payload with b64 false and crit.",
      "បង្កើត JWS ដែល payload ធ្វើដំណើរដោយឡែក៖ RFC 7515 Appendix F (header..signature) ឬ payload មិនអ៊ិនកូដ RFC 7797 ជាមួយ b64 false និង crit។",
    ],
    purpose: ["Sign large or already-encoded content without copying it into the token.", "ចុះហត្ថលេខាមាតិកាធំ ឬបានអ៊ិនកូដរួចដោយមិនចម្លងវាចូល token។"],
    whenToUse: [
      "Use it for signed HTTP bodies, files and API requests where the body is sent as-is.",
      "ប្រើសម្រាប់ HTTP body ឯកសារ និងសំណើ API ដែលផ្ញើ body ដូចដើម។",
    ],
    useCase: [
      "Sign a request body and put the detached JWS in a header, as financial APIs require.",
      "ចុះហត្ថលេខា body សំណើ ហើយដាក់ JWS ដាច់ដោយឡែកក្នុង header ដូចដែល API ហិរញ្ញវត្ថុតម្រូវ។",
    ],
    options: [
      payloadOpt(true),
      payloadFormatOpt,
      select("mode", ["rfc7515", "rfc7797"], "rfc7515", {
        label: ["Detached mode", "របៀបដាច់ដោយឡែក"],
        help: [
          "rfc7515: payload is Base64URL when signed. rfc7797: payload is signed as raw bytes (b64 false).",
          "rfc7515៖ payload ជា Base64URL ពេលចុះហត្ថលេខា។ rfc7797៖ payload ត្រូវចុះហត្ថលេខាជាបៃឆៅ (b64 false)។",
        ],
      }),
      algOpt,
      headerOpt(),
      ...secretOpts,
      keyBox,
      text("kid", ""),
    ],
    run: detachedGenerate,
    file: "jws-detached.json",
    samples: [
      { payload: JWS_DETACHED_TEXT, algorithm: "HS256", mode: "rfc7515", secret: FX_HS_SECRET },
      { payload: JWS_UNENCODED_TEXT, algorithm: "HS256", mode: "rfc7797", secret: FX_HS_SECRET },
    ],
    related: "jws-detached-payload-validator",
    limits: [
      "RFC 7797 receivers must support b64 false; the unencoded payload must be UTF-8 text and compact form needs it detached.",
      "អ្នកទទួល RFC 7797 ត្រូវគាំទ្រ b64 false payload មិនអ៊ិនកូដត្រូវជាអត្ថបទ UTF-8 ហើយទម្រង់ចង្អៀតត្រូវការវាដាច់ដោយឡែក។",
    ],
  }),
  "jws-detached-payload-validator": T({
    nameKh: "កម្មវិធីផ្ទៀងផ្ទាត់ JWS payload ដាច់ដោយឡែក",
    overview: [
      "Verify a detached JWS (header..signature) against the separately received payload, including RFC 7797 unencoded payloads.",
      "ផ្ទៀងផ្ទាត់ JWS ដាច់ដោយឡែក (header..signature) ជាមួយ payload ដែលទទួលដោយឡែក រួមទាំង payload មិនអ៊ិនកូដ RFC 7797។",
    ],
    purpose: [
      "Prove that the content you received is exactly what the signer signed.",
      "បញ្ជាក់ថាមាតិកាដែលអ្នកទទួលគឺជាអ្វីដែលអ្នកចុះហត្ថលេខាបានចុះហត្ថលេខាពិតប្រាកដ។",
    ],
    whenToUse: ["Use it when a signature header arrives next to an HTTP body.", "ប្រើពេល header ហត្ថលេខាមកជាមួយ HTTP body។"],
    useCase: [
      "Detect a body that was re-formatted in transit, which invalidates the signature.",
      "រកឃើញ body ដែលត្រូវបានរៀបចំទម្រង់ឡើងវិញពេលដឹកជញ្ជូន ដែលធ្វើឱ្យហត្ថលេខាមិនត្រឹមត្រូវ។",
    ],
    options: [jwsOpt(), detachedPayloadOpt, payloadFormatOpt, ...secretOpts, keyBox, allowedOpt],
    run: detachedValidate,
    file: "jws-detached-check.json",
    samples: [
      { jws: JWS_DETACHED, payload: JWS_DETACHED_TEXT, secret: FX_HS_SECRET },
      { jws: JWS_UNENCODED, payload: JWS_UNENCODED_TEXT, secret: FX_HS_SECRET },
    ],
    related: "jws-detached-payload-generator",
    limits: ["The payload must match byte for byte, including line endings.", "payload ត្រូវតែត្រូវគ្នាបៃទៅបៃ រួមទាំងចុងបន្ទាត់។"],
  }),
  "jws-multiple-signature-generator": T({
    nameKh: "កម្មវិធីបង្កើត JWS ច្រើនហត្ថលេខា",
    overview: [
      "Sign one payload with several keys and algorithms into a general JSON JWS, with per-signer headers and kid.",
      "ចុះហត្ថលេខា payload មួយជាមួយកូនសោ និងក្បួនដោះស្រាយច្រើនក្នុង JWS JSON general ជាមួយ header និង kid ក្នុងម្នាក់ៗ។",
    ],
    purpose: [
      "Support key rotation, dual algorithms or co-signing by several parties.",
      "គាំទ្រការបង្វិលកូនសោ ក្បួនដោះស្រាយពីរ ឬការចុះហត្ថលេខារួមដោយភាគីច្រើន។",
    ],
    whenToUse: [
      "Use it during a migration from RS256 to ES256 so old and new verifiers both work.",
      "ប្រើពេលផ្លាស់ប្តូរពី RS256 ទៅ ES256 ដើម្បីឱ្យអ្នកផ្ទៀងផ្ទាត់ចាស់ និងថ្មីដំណើរការទាំងពីរ។",
    ],
    useCase: [
      "Publish a signed document with an HMAC for the internal service and EdDSA for partners.",
      "ផ្សព្វផ្សាយឯកសារដែលបានចុះហត្ថលេខាដោយ HMAC សម្រាប់សេវាផ្ទៃក្នុង និង EdDSA សម្រាប់ដៃគូ។",
    ],
    options: [
      textarea("signers", {
        required: true,
        label: ["Signers (JSON array)", "អ្នកចុះហត្ថលេខា (JSON array)"],
        help: [
          'JSON array of {"alg":"RS256","key":<JWK object or PEM text>,"kid":"...","header":{...},"protected":{...}}. For HS use a secret string in key. Throwaway keys only.',
          'JSON array នៃ {"alg":"RS256","key":<JWK ឬអត្ថបទ PEM>,"kid":"...","header":{...},"protected":{...}}។ សម្រាប់ HS ប្រើខ្សែសម្ងាត់ក្នុង key។ ប្រើតែកូនសោសាកល្បង។',
        ],
      }),
      payloadOpt(true),
      payloadFormatOpt,
    ],
    run: multiGenerate,
    file: "jws-multi.json",
    samples: [
      {
        payload: JWS_TEXT,
        signers: JSON.stringify([
          { alg: "HS256", key: FX_HS_SECRET, kid: "demo-hs" },
          { alg: "EdDSA", key: FX_KEYS.ed25519.privateJwk },
        ]),
      },
      {
        payload: JSON.stringify(FX_PAYLOAD),
        signers: JSON.stringify([
          { alg: "HS256", key: FX_HS_SECRET, kid: "demo-hs" },
          { alg: "RS256", key: FX_KEYS.rsa.privateJwk, header: { purpose: "partner" } },
          { alg: "EdDSA", key: FX_KEYS.ed25519.privateJwk, protected: { typ: "JWT" } },
        ]),
      },
    ],
    related: "jws-multiple-signature-validator",
    limits: [
      "Randomized algorithms (PS*, ES*) give a different JWS on every run; use RS256, HS or EdDSA for reproducible output. Max 20 signers.",
      "ក្បួនដោះស្រាយចៃដន្យ (PS*, ES*) ផ្តល់ JWS ខុសគ្នាគ្រប់ដង។ អតិបរមា 20 អ្នកចុះហត្ថលេខា។",
    ],
  }),
  "jws-multiple-signature-validator": T({
    nameKh: "កម្មវិធីផ្ទៀងផ្ទាត់ JWS ច្រើនហត្ថលេខា",
    overview: [
      "Verify every signature of a general JSON JWS against a key set and apply an all, any or threshold policy.",
      "ផ្ទៀងផ្ទាត់ហត្ថលេខាទាំងអស់នៃ JWS JSON general ជាមួយសំណុំកូនសោ ហើយអនុវត្តគោលការណ៍ all, any ឬ threshold។",
    ],
    purpose: [
      "Show exactly which signatures verified, which key matched and why others failed.",
      "បង្ហាញពិតប្រាកដថាហត្ថលេខាណាបានផ្ទៀងផ្ទាត់ កូនសោណាត្រូវ និងហេតុអ្វីផ្សេងទៀតបរាជ័យ។",
    ],
    whenToUse: [
      "Use it for multi-party approvals and for rotation periods with old and new keys.",
      "ប្រើសម្រាប់ការអនុម័តច្រើនភាគី និងរយៈពេលបង្វិលជាមួយកូនសោចាស់ និងថ្មី។",
    ],
    useCase: [
      "Require at least two of three approvers to have signed a release manifest.",
      "តម្រូវឱ្យអ្នកអនុម័តយ៉ាងតិចពីរក្នុងបីបានចុះហត្ថលេខាលើ manifest នៃការចេញផ្សាយ។",
    ],
    options: [
      jwsOpt(),
      detachedPayloadOpt,
      payloadFormatOpt,
      textarea("keys", {
        label: ["Keys (JWKS or PEM list)", "កូនសោ (JWKS ឬបញ្ជី PEM)"],
        help: [
          "A JWKS or several PEM blocks. Keys are matched by kid, otherwise every fitting key is tried.",
          "JWKS ឬ PEM ច្រើនប្លុក។ កូនសោត្រូវផ្គូផ្គងតាម kid បើមិនដូច្នោះសាកល្បងគ្រប់កូនសោដែលសមរម្យ។",
        ],
      }),
      ...secretOpts,
      allowedOpt,
      policyOpt,
      minSigOpt,
    ],
    run: multiValidate,
    file: "jws-multi-check.json",
    samples: [
      { jws: JWS_GENERAL, keys: FX_JWKS_TEXT, secret: FX_HS_SECRET, policy: "all" },
      { jws: JWS_GENERAL, keys: JSON.stringify({ keys: [FX_KEYS.ed25519.publicJwk] }), policy: "any" },
    ],
    related: "jws-multiple-signature-generator",
    limits: [
      "Keys come only from what you paste: no JWKS URL is ever fetched. Signature validity only, no claim checks.",
      "កូនសោមកពីអ្វីដែលអ្នកបិទភ្ជាប់ប៉ុណ្ណោះ គ្មាន URL JWKS ត្រូវបានទាញយកទេ។ ពិនិត្យតែសុពលភាពហត្ថលេខា។",
    ],
  }),
};
