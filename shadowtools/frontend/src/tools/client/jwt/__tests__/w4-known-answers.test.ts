/* JWT tools against node:crypto (independent of the engine's WebCrypto/noble code), jose, and RFC 7636/7638 vectors. */
import {
  X509Certificate,
  constants,
  createHash,
  createHmac,
  createPrivateKey,
  createPublicKey,
  generateKeyPairSync,
  randomBytes,
  sign,
  verify,
} from "node:crypto";
import * as jose from "jose";
import { describe, expect } from "vitest";
import { kat, run } from "../../dev/__tests__/w4-harness";

const C = "jwt-tools" as const;
const T = async (slug: string, o: Record<string, unknown>) => {
  const r = await run(C, slug, o);
  return typeof r !== "string" ? r : r.startsWith("{") ? JSON.parse(r) : r.trim();
};
const b = (v: unknown) => Buffer.from(typeof v === "string" ? v : JSON.stringify(v)).toString("base64url");
const unb = (s: string) => JSON.parse(Buffer.from(s, "base64url").toString());
const SEC = "0123456789012345678901234567890123456789012345678901234567890123";
const pem = (k: any) => k.export({ type: k.type === "private" ? "pkcs8" : "spki", format: "pem" }) as string;
const pair = (t: any, o: any = {}) => generateKeyPairSync(t, o) as unknown as { publicKey: any; privateKey: any };
const rsa = pair("rsa", { modulusLength: 2048 });
const KEYS: Record<string, { publicKey: any; privateKey: any }> = {
  RS: rsa,
  PS: rsa,
  ES256: pair("ec", { namedCurve: "P-256" }),
  ES384: pair("ec", { namedCurve: "P-384" }),
  ES512: pair("ec", { namedCurve: "P-521" }),
  ES256K: pair("ec", { namedCurve: "secp256k1" }),
  EdDSA: pair("ed25519"),
};
const keyOf = (alg: string) => KEYS[alg] ?? KEYS[alg.slice(0, 2)];
function nodeSign(alg: string, data: string): string {
  const k = keyOf(alg)?.privateKey;
  if (alg.startsWith("HS"))
    return createHmac(`sha${alg.slice(2)}`, SEC)
      .update(data)
      .digest("base64url");
  if (alg === "EdDSA") return sign(null, Buffer.from(data), k).toString("base64url");
  const h = alg === "ES256K" ? "sha256" : `sha${alg.slice(2)}`;
  const o = alg.startsWith("PS")
    ? { key: k, padding: constants.RSA_PKCS1_PSS_PADDING, saltLength: constants.RSA_PSS_SALTLEN_DIGEST }
    : alg.startsWith("ES")
      ? { key: k, dsaEncoding: "ieee-p1363" as const }
      : k;
  return sign(h, Buffer.from(data), o).toString("base64url");
}
function nodeVerify(token: string, alg: string): boolean {
  const [h, p, s] = token.split(".");
  const data = `${h}.${p}`;
  if (alg.startsWith("HS"))
    return (
      createHmac(`sha${alg.slice(2)}`, SEC)
        .update(data)
        .digest("base64url") === s
    );
  const k = keyOf(alg).publicKey;
  if (alg === "EdDSA") return verify(null, Buffer.from(data), k, Buffer.from(s, "base64url"));
  const o = alg.startsWith("PS")
    ? { key: k, padding: constants.RSA_PKCS1_PSS_PADDING, saltLength: constants.RSA_PSS_SALTLEN_DIGEST }
    : alg.startsWith("ES")
      ? { key: k, dsaEncoding: "ieee-p1363" as const }
      : k;
  return verify(alg === "ES256K" ? "sha256" : `sha${alg.slice(2)}`, Buffer.from(data), o, Buffer.from(s, "base64url"));
}
const mk = (alg: string, payload: Record<string, unknown>, header: Record<string, unknown> = {}) => {
  const data = `${b({ alg, typ: "JWT", ...header })}.${b(payload)}`;
  return `${data}.${nodeSign(alg, data)}`;
};
const flip = (t: string) => {
  const [h, p, s] = t.split(".");
  const x = Buffer.from(s, "base64url");
  x[3] ^= 1;
  return `${h}.${p}.${x.toString("base64url")}`;
};
const keyArgs = (alg: string, priv: boolean) =>
  alg.startsWith("HS") ? { secret: SEC, key: priv ? "" : SEC } : { key: pem(priv ? keyOf(alg).privateKey : keyOf(alg).publicKey) };
const ALGS = [
  "HS256",
  "HS384",
  "HS512",
  "RS256",
  "RS384",
  "RS512",
  "PS256",
  "PS384",
  "PS512",
  "ES256",
  "ES384",
  "ES512",
  "ES256K",
  "EdDSA",
];
const P = { sub: "u1", name: "ខ្មែរ 😀", n: 1.5, arr: [null, true] };
const tokenIn = (out: any): string => /[\w-]+\.[\w-]+\.[\w-]*/.exec(typeof out === "string" ? out : (out.token ?? JSON.stringify(out)))![0];

describe("signing", () => {
  for (const slug of ["jwt-encoder", "jwt-generator", "jwt-encoder-decoder"])
    kat(
      C,
      slug,
      "node:crypto verifies every algorithm",
      async () => {
        for (const alg of ALGS) {
          const token = tokenIn(
            await T(slug, {
              mode: "encode",
              algorithm: alg,
              payload: JSON.stringify(P),
              ...keyArgs(alg, true),
              now: "1900000000",
              expiresIn: "1h",
            }),
          );
          const [h, p] = token.split(".");
          expect(unb(h).alg).toBe(alg);
          expect(unb(p), alg).toMatchObject({ ...P, exp: 1900003600 });
          expect(nodeVerify(token, alg), `${slug} ${alg}`).toBe(true);
        }
      },
      120000,
    );
  for (const alg of ALGS) {
    const slug = `jwt-${alg.toLowerCase()}-generator-validator`;
    kat(
      C,
      slug,
      "node:crypto both directions",
      async () => {
        const token = tokenIn(
          await T(slug, { mode: "generate", payload: JSON.stringify(P), ...keyArgs(alg, true), now: "1900000000", expiresIn: "1h" }),
        );
        expect(unb(token.split(".")[0]).alg).toBe(alg);
        expect(nodeVerify(token, alg)).toBe(true);
        const good = mk(alg, { ...P, exp: 1900000600 });
        const check = async (t: string) => T(slug, { mode: "validate", token: t, ...keyArgs(alg, false), now: "1900000000" });
        expect((await check(good)).verification.signatureValid).toBe(true);
        const bad = await check(flip(good));
        expect([bad.verification.signatureValid, bad.valid]).toEqual([false, false]);
      },
      120000,
    );
  }
  kat(C, "jws-generator", "node:crypto verifies", async () => {
    for (const alg of ["HS256", "RS256", "ES256", "EdDSA"])
      expect(nodeVerify((await T("jws-generator", { algorithm: alg, payload: "hello ខ", ...keyArgs(alg, true) })).jws, alg), alg).toBe(
        true,
      );
  });
});

describe("verification", () => {
  for (const slug of ["jwt-validator", "jwt-signature-validator"])
    kat(
      C,
      slug,
      "tokens signed by node:crypto",
      async () => {
        for (const alg of ALGS) {
          const good = mk(alg, { ...P, exp: 1900000600 });
          const args = { key: alg.startsWith("HS") ? SEC : pem(keyOf(alg).publicKey), now: "1900000000" };
          const ok = await T(slug, { token: good, ...args });
          expect([ok.accepted ?? ok.verdict === "pass", ok.verification.verified], alg).toEqual([true, true]);
          expect((await T(slug, { token: flip(good), ...args })).verification.verified, `${alg} tampered`).toBe(false);
        }
      },
      120000,
    );
  kat(C, "jwt-token-verification-tester", "tokens signed by node:crypto", async () => {
    expect(
      (await T("jwt-token-verification-tester", { token: mk("HS256", { exp: 1900000600 }), key: SEC, now: "1900000000" })).verified,
    ).toBe(true);
    expect(
      (await T("jwt-token-verification-tester", { token: flip(mk("HS256", { exp: 1900000600 })), key: SEC, now: "1900000000" })).verified,
    ).toBe(false);
  });
  const claims = { iss: "https://i.test", aud: ["api", "web"], sub: "u1", iat: 1900000000, nbf: 1900000000, exp: 1900000600, jti: "j" };
  const verdict = async (slug: string, o: Record<string, unknown>, payload: Record<string, unknown> = claims) =>
    (await T(slug, { token: mk("HS256", payload), key: SEC, now: "1900000100", ...o })).verdict;
  const table = (
    slug: string,
    good: [Record<string, unknown>, Record<string, unknown>?][],
    bad: [Record<string, unknown>, Record<string, unknown>?][],
  ) =>
    kat(C, slug, "RFC 7519 claim rules", async () => {
      for (const [o, p] of good) expect(await verdict(slug, o, p), JSON.stringify([o, p])).not.toBe("fail");
      for (const [o, p] of bad) expect(await verdict(slug, o, p), JSON.stringify([o, p])).toBe("fail");
    });
  const without = (k: string) => Object.fromEntries(Object.entries(claims).filter(([x]) => x !== k));
  table("jwt-expiration-validator", [[{}], [{ now: "1900000630" }]], [[{ now: "1900000700" }], [{}, without("exp")]]);
  table("jwt-not-before-validator", [[{}], [{ now: "1899999970" }]], [[{ now: "1899999000" }]]);
  table("jwt-issued-at-validator", [[{}]], [[{ now: "1899999000" }], [{ requireIat: true }, without("iat")]]);
  table("jwt-issuer-validator", [[{ issuer: "https://i.test" }]], [[{ issuer: "https://other.test" }], [{ issuer: "https://i.test/" }]]);
  table("jwt-audience-validator", [[{ audience: "web" }]], [[{ audience: "nope" }], [{ audience: "api" }, without("aud")]]);
  table("jwt-subject-validator", [[{ subject: "u1" }]], [[{ subject: "u2" }], [{}, without("sub")]]);
  table("jwt-algorithm-validator", [[{ allowedAlgorithms: "HS256" }]], [[{ allowedAlgorithms: "RS256" }]]);
  table(
    "jwt-claims-validator",
    [[{ issuer: "https://i.test", audience: "api", subject: "u1" }]],
    [[{ issuer: "x" }], [{ now: "1900009999" }], [{ maxLifetime: "1m" }]],
  );
  kat(C, "jwt-token-structure-validator", "RFC 7519 compact form", async () => {
    expect((await T("jwt-token-structure-validator", { token: mk("HS256", claims) })).verdict).not.toBe("fail");
    for (const token of ["a.b", "!!!.e30.x", `${b("[1]")}.e30.x`])
      expect((await T("jwt-token-structure-validator", { token }).catch(() => ({ verdict: "fail" }))).verdict, token).toBe("fail");
  });
});

describe("decoding", () => {
  const payload = { sub: "u1", name: "ខ្មែរ 😀", iat: 1900000000, exp: 1900000600 };
  const token = mk("HS256", payload, { kid: "k1" });
  for (const slug of ["jwt-decoder", "jwt-payload-decoder", "jwt-token-parser", "jwt-token-viewer", "jwt-encoder-decoder"])
    kat(C, slug, "Buffer base64url", async () => {
      const r = await T(slug, { token, mode: "decode", now: "1900000000" });
      const text = typeof r === "string" ? r : JSON.stringify(r);
      expect(text).toContain("ខ្មែរ 😀");
      if (typeof r !== "string" && r.payload) expect(r.payload).toEqual(payload);
      await expect(T(slug, { token: "not-a-token", mode: "decode" })).rejects.toThrow();
    });
  kat(C, "jwt-header-decoder", "Buffer base64url", async () =>
    expect((await T("jwt-header-decoder", { token })).header).toEqual({ alg: "HS256", typ: "JWT", kid: "k1" }),
  );
  kat(C, "jwt-base64url-encoder-decoder", "Buffer base64url", async () => {
    for (const s of ["", "f", "fo", "foo", "héllo?>ខ"].slice(1)) {
      expect(await T("jwt-base64url-encoder-decoder", { mode: "encode", input: s })).toBe(b(s));
      expect(await T("jwt-base64url-encoder-decoder", { mode: "decode", input: b(s) })).toBe(s);
    }
    await expect(T("jwt-base64url-encoder-decoder", { mode: "decode", input: "a+b/", strict: true })).rejects.toThrow();
  });
  kat(C, "jwt-expiration-calculator", "hand arithmetic", async () => {
    const r = await T("jwt-expiration-calculator", { issuedAt: "1900000000", expiresIn: "1d", now: "1900000600" });
    expect([r.exp.epoch, r.lifetime.seconds, r.exp.utc]).toEqual([
      1900086400,
      86400,
      new Date(1900086400e3).toISOString().replace(".000", ""),
    ]);
  });
});

describe("keys and PKCE", () => {
  const exp = (k: any) => k.export({ format: "jwk" });
  kat(C, "jwk-thumbprint-generator", "RFC 7638 section 3.1 vector", async () => {
    const jwk = {
      kty: "RSA",
      e: "AQAB",
      alg: "RS256",
      kid: "2011-04-29",
      n: "0vx7agoebGcQSuuPiLJXZptN9nndrQmbXEps2aiAFbWhM78LhWx4cbbfAAtVT86zwu1RK7aPFFxuhDR1L6tSoc_BJECPebWKRXjBZCiFV4n3oknjhMstn64tZ_2W-5JsGY4Hc5n9yBXArwl93lqt7_RN5w6Cf0h4QyQ5v-65YGjQR0_FDW2QvzqY368QQMicAtaSqzs8KJZgnYb9c7d0zgdAZHzu6qMQvRL5hajrn1n91CbOpbISD08qNLyrdkt-bFTWhAI4vMQFh6WeZu0fM4lFd2NcRwr3XPksINHaQ-G_xBniIqbw0Ls1jF44-csFCur-kEgU8awapJzKnqDKgw",
    };
    expect((await T("jwk-thumbprint-generator", { jwk: JSON.stringify(jwk) })).thumbprints[0].thumbprint).toBe(
      "NzbLsXh8uDCcd-6MNwXF4W_7noWXFZAfHkxZsRGC9Xs",
    );
  });
  kat(C, "jwk-to-pem-converter", "node createPublicKey", async () => {
    for (const k of ["RS", "ES256", "ES384", "ES512", "EdDSA"]) {
      expect((await T("jwk-to-pem-converter", { jwk: JSON.stringify(exp(KEYS[k].publicKey)), output: "public" })).publicPem, k).toBe(
        pem(KEYS[k].publicKey),
      );
      const r = await T("jwk-to-pem-converter", { jwk: JSON.stringify(exp(KEYS[k].privateKey)) });
      expect(createPrivateKey(r.privatePem).export({ format: "jwk" }), k).toEqual(exp(KEYS[k].privateKey));
    }
  });
  kat(C, "pem-to-jwk-converter", "node KeyObject.export jwk", async () => {
    for (const k of ["RS", "ES256", "ES512", "EdDSA"]) {
      expect((await T("pem-to-jwk-converter", { pem: pem(KEYS[k].publicKey) })).jwk, k).toMatchObject(exp(KEYS[k].publicKey));
      expect((await T("pem-to-jwk-converter", { pem: pem(KEYS[k].privateKey) })).jwk, k).toMatchObject(exp(KEYS[k].privateKey));
    }
  });
  kat(C, "jwk-to-der-converter", "node DER export", async () => {
    const r = await T("jwk-to-der-converter", { jwk: JSON.stringify(exp(KEYS.ES256.publicKey)) });
    expect(JSON.stringify(r)).toContain(KEYS.ES256.publicKey.export({ type: "spki", format: "der" }).toString("base64"));
  });
  kat(C, "der-to-jwk-converter", "node DER export", async () => {
    const r = await T("der-to-jwk-converter", { der: KEYS.RS.publicKey.export({ type: "spki", format: "der" }).toString("base64") });
    expect(r.jwk ?? r.keys[0]).toMatchObject(exp(KEYS.RS.publicKey));
  });
  for (const slug of ["jwk-public-key-extractor", "jwt-public-key-extractor"])
    kat(C, slug, "node public JWK", async () => {
      const out = await T(
        slug,
        slug.startsWith("jwk")
          ? { jwk: JSON.stringify(exp(KEYS.RS.privateKey)) }
          : { key: pem(KEYS.RS.privateKey), jwk: pem(KEYS.RS.privateKey), pem: pem(KEYS.RS.privateKey) },
      );
      const text = typeof out === "string" ? out : JSON.stringify(out);
      expect(text).toContain(exp(KEYS.RS.publicKey).n);
      expect(text).not.toContain(exp(KEYS.RS.privateKey).d);
      expect(text).not.toContain("BEGIN PRIVATE");
    });
  kat(C, "jwk-to-x509-converter", "node X509Certificate", async () => {
    const r = await T("jwk-to-x509-converter", {
      jwk: JSON.stringify(exp(KEYS.ES256.privateKey)),
      commonName: "kat.example",
      days: 30,
      now: "1900000000",
    });
    const cert = new X509Certificate(
      /-----BEGIN CERTIFICATE-----[\s\S]+?-----END CERTIFICATE-----/.exec(
        typeof r === "string" ? r : (r.certificatePem ?? r.certificate),
      )![0],
    );
    expect(cert.verify(KEYS.ES256.publicKey)).toBe(true);
    expect(cert.subject).toContain("kat.example");
    expect(Date.parse(cert.validTo) - Date.parse(cert.validFrom)).toBe(30 * 86400000);
  });
  kat(C, "oauth-pkce-code-challenge-generator", "RFC 7636 appendix B", async () => {
    expect(
      (await T("oauth-pkce-code-challenge-generator", { codeVerifier: "dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk" })).codeChallenge,
    ).toBe("E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM");
    await expect(T("oauth-pkce-code-challenge-generator", { codeVerifier: "short" })).rejects.toThrow();
  });
  kat(C, "oauth-pkce-code-verifier-generator", "node sha256", async () => {
    const r = await T("oauth-pkce-code-verifier-generator", { length: 64 });
    expect(r.codeVerifier).toMatch(/^[A-Za-z0-9._~-]{64}$/);
    expect(r.codeChallengeS256).toBe(createHash("sha256").update(r.codeVerifier).digest("base64url"));
  });
  kat(C, "oauth-pkce-validator", "RFC 7636 appendix B", async () => {
    const v = "dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk";
    const ok = await T("oauth-pkce-validator", { codeVerifier: v, codeChallenge: "E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM" });
    const no = await T("oauth-pkce-validator", { codeVerifier: v, codeChallenge: createHash("sha256").update("x").digest("base64url") });
    expect([ok.valid ?? ok.matches ?? ok.match, no.valid ?? no.matches ?? no.match]).toEqual([true, false]);
  });
  for (const [slug, enc] of [
    ["jwt-secret-generator", "base64url"],
    ["hmac-secret-generator", "hex"],
  ] as const)
    kat(C, slug, "length and uniqueness", async () => {
      const a = await T(slug, {}),
        c = await T(slug, {});
      expect(Buffer.from(a.secret, enc).length).toBe(a.bytes);
      expect(a.bytes).toBeGreaterThanOrEqual(32);
      expect(a.secret).not.toBe(c.secret);
    });
  for (const [slug, type] of [
    ["rsa-key-pair-generator", "rsa"],
    ["ecc-key-pair-generator", "ec"],
    ["ed25519-key-pair-generator", "ed25519"],
    ["ed448-key-pair-generator", "ed448"],
  ] as const)
    kat(
      C,
      slug,
      "node sign/verify with the generated pair",
      async () => {
        const r = await T(slug, {});
        const priv = createPrivateKey(r.privateKeyPkcs8 ?? r.privateKey);
        const pub = createPublicKey(r.publicKeySpki ?? r.publicKey);
        expect(priv.asymmetricKeyType).toBe(type);
        const h = type === "rsa" || type === "ec" ? "sha256" : null;
        const msg = randomBytes(32);
        expect(verify(h, msg, pub, sign(h, msg, priv))).toBe(true);
      },
      120000,
    );
  for (const [slug, algorithm, enc] of [
    ["jwe-aes-gcm-encryption-decryption", "dir", "A256GCM"],
    ["jwe-direct-encryption-decryption", "dir", "A128CBC-HS256"],
    ["jwe-aes-key-wrap-encryption-decryption", "A256KW", "A256GCM"],
    ["jwe-aes-gcm-key-wrap-encryption-decryption", "A256GCMKW", "A256GCM"],
  ] as const)
    kat(C, slug, "jose library both directions", async () => {
      const raw = randomBytes(32);
      const key = JSON.stringify({ kty: "oct", k: b64(raw) });
      const out = await T(slug, { mode: "encrypt", input: "secret ខ", algorithm, encryption: enc, key });
      const jwe = typeof out === "string" ? out : out.jwe;
      expect(new TextDecoder().decode((await jose.compactDecrypt(jwe, new Uint8Array(raw))).plaintext)).toBe("secret ខ");
      const theirs = await new jose.CompactEncrypt(new Uint8Array(Buffer.from("back")))
        .setProtectedHeader({ alg: algorithm, enc })
        .encrypt(new Uint8Array(raw));
      expect(JSON.stringify(await T(slug, { mode: "decrypt", input: theirs, algorithm, encryption: enc, key }))).toContain("back");
    });
});
function b64(v: Buffer) {
  return v.toString("base64url");
}
