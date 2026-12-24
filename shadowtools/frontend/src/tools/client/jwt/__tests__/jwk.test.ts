/* JWK / JWKS engines: RFC 7638 and RFC 7517/8037 vectors, conversion round trips, validators and redaction. */
import { describe, expect, it } from "vitest";
import { X509Certificate } from "node:crypto";
import { FX_JWKS_TEXT, FX_KEYS } from "../core/fixtures";
import { thumbprint, type Jwk } from "../core/keys";
import { jwkTools } from "../tools/jwk";

const run = async (slug: string, options: Record<string, unknown>) => (await jwkTools[slug].run({ text: "", options, files: [] })) as R;
type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
type C = { status: string; id?: string; name?: string };
type Rec = Record<string, string>;
const j = (v: unknown) => JSON.stringify(v);

const RFC7638_RSA = {
  kty: "RSA",
  e: "AQAB",
  alg: "RS256",
  kid: "2011-04-29",
  n: "0vx7agoebGcQSuuPiLJXZptN9nndrQmbXEps2aiAFbWhM78LhWx4cbbfAAtVT86zwu1RK7aPFFxuhDR1L6tSoc_BJECPebWKRXjBZCiFV4n3oknjhMstn64tZ_2W-5JsGY4Hc5n9yBXArwl93lqt7_RN5w6Cf0h4QyQ5v-65YGjQR0_FDW2QvzqY368QQMicAtaSqzs8KJZgnYb9c7d0zgdAZHzu6qMQvRL5hajrn1n91CbOpbISD08qNLyrdkt-bFTWhAI4vMQFh6WeZu0fM4lFd2NcRwr3XPksINHaQ-G_xBniIqbw0Ls1jF44-csFCur-kEgU8awapJzKnqDKgw",
};

describe("RFC 7638 thumbprint vector", () => {
  it("matches section 3.1", async () => {
    expect(await thumbprint(RFC7638_RSA as Jwk)).toBe("NzbLsXh8uDCcd-6MNwXF4W_7noWXFZAfHkxZsRGC9Xs");
  });
  it("the tool agrees and shows the canonical input", async () => {
    const r = await run("jwk-thumbprint-generator", { jwk: j(RFC7638_RSA), hash: "SHA-256" });
    expect(r.thumbprints[0].thumbprint).toBe("NzbLsXh8uDCcd-6MNwXF4W_7noWXFZAfHkxZsRGC9Xs");
    expect(r.thumbprints[0].canonicalInput).toMatch(/^\{"e":"AQAB","kty":"RSA","n":"/);
    expect(r.thumbprints[0].uri).toBe("urn:ietf:params:oauth:jwk-thumbprint:sha-256:NzbLsXh8uDCcd-6MNwXF4W_7noWXFZAfHkxZsRGC9Xs");
  });
  it("ignores private members and metadata", async () => {
    const a = await thumbprint(FX_KEYS.p256.privateJwk as Jwk);
    expect(a).toBe(await thumbprint({ ...(FX_KEYS.p256.publicJwk as Jwk), kid: "x", use: "sig" }));
  });
});

describe("RFC 8037 / RFC 7517 published keys", () => {
  const ed = {
    kty: "OKP",
    crv: "Ed25519",
    d: "nWGxne_9WmC6hEr0kuwsxERJxWl7MmkZcDusAxyuf2A",
    x: "11qYAYKxCrfVS_7TyWQHOg7hcvPapiMlrwIaaPcHURo",
  };
  it("validates the RFC 8037 A.1 Ed25519 key (d matches x)", async () => {
    const r = await run("jwk-validator", { jwk: j(ed) });
    expect(r.verdict).not.toBe("fail");
    expect(r.checks.some((c: C) => c.status === "fail")).toBe(false);
  });
  it("RFC 8037 A.3 thumbprint", async () => {
    expect(await thumbprint({ kty: "OKP", crv: "Ed25519", x: ed.x })).toBe("kPrK_qmxVWaYVA9wwBF6Iuo3vVzz7TxHCTwXBygrS4k");
  });
  it("detects a wrong d", async () => {
    const r = await run("jwk-validator", { jwk: j({ ...ed, d: "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA" }) });
    expect(r.checks.some((c: C) => c.status === "fail")).toBe(true);
  });
  it("detects an off-curve EC point", async () => {
    const bad = { ...FX_KEYS.p256.publicJwk, y: "MKBCTNIcKUSDii11ySs3526iDZ8AiTo7Tu6KPAqv7D4" };
    const r = await run("jwk-validator", { jwk: j(bad) });
    expect(r.checks.some((c: C) => c.status === "fail")).toBe(true);
  });
});

describe("generators", () => {
  const cases: [string, Record<string, unknown>][] = [
    ["rsa-jwk-generator", { bits: "2048" }],
    ["ec-jwk-generator", { curve: "P-384" }],
    ["ec-jwk-generator", { curve: "secp256k1" }],
    ["okp-jwk-generator", { curve: "Ed25519" }],
    ["okp-jwk-generator", { curve: "X25519" }],
    ["symmetric-jwk-generator", { bits: 256 }],
  ];
  it.each(cases)("%s %j gives a valid key whose kid is its thumbprint", async (slug, opts) => {
    const r = await run(slug, opts);
    expect(r.privateJwk.kid).toBe(r.thumbprintSha256);
    const v = await run("jwk-validator", { jwk: j(r.privateJwk) });
    expect(v.checks.some((c: C) => c.status === "fail")).toBe(false);
    if (r.publicJwk) expect(j(r.publicJwk)).not.toMatch(/"d"/);
  });
  it("refuses weak sizes and mismatched alg", async () => {
    await expect(run("symmetric-jwk-generator", { bits: 64 })).rejects.toThrow();
    await expect(run("ec-jwk-generator", { curve: "P-256", alg: "RS256" })).rejects.toThrow();
  });
  it("jwks generator publishes no private member", async () => {
    const r = await run("jwks-generator", { algorithms: "ES256\nEdDSA\nRS256" });
    expect(j(r.publicJwks)).not.toMatch(/"d"|"p"|"q"/);
    expect(r.publicJwks.keys).toHaveLength(3);
    const v = await run("jwks-validator", { jwks: j(r.publicJwks) });
    expect(v.verdict).not.toBe("fail");
    await expect(run("jwks-generator", { algorithms: "HS256" })).rejects.toThrow();
  });
});

describe("viewers and redaction", () => {
  it("the viewer never prints private values", async () => {
    const r = await run("jwk-viewer", { jwk: j(FX_KEYS.rsa.privateJwk) });
    const out = j(r);
    for (const m of ["d", "p", "q", "dp", "dq", "qi"]) expect(out).not.toContain(`"${m}":"${(FX_KEYS.rsa.privateJwk as Rec)[m]}"`);
    expect(out).not.toContain((FX_KEYS.rsa.privateJwk as Rec).d);
    expect(r.suggestions.join(" ")).toMatch(/private/);
  });
  it("jwks viewer redacts and counts private keys", async () => {
    const r = await run("jwks-viewer", { jwks: j({ keys: [FX_KEYS.p256.publicJwk, FX_KEYS.ed25519.privateJwk] }) });
    expect(r.privateKeys).toBe(1);
    expect(j(r)).not.toContain((FX_KEYS.ed25519.privateJwk as Rec).d);
  });
});

describe("editor", () => {
  it("edits metadata, protects key material and strips private parts", async () => {
    const r = await run("jwk-editor", { jwk: j(FX_KEYS.p256.privateJwk), kid: "k1", use: "sig", alg: "ES256", stripPrivate: true });
    expect(r.jwk.kid).toBe("k1");
    expect(r.jwk.d).toBeUndefined();
    await expect(run("jwk-editor", { jwk: j(FX_KEYS.p256.publicJwk), extra: '{"x":"AAAA"}' })).rejects.toThrow();
    await expect(run("jwk-editor", { jwk: j(FX_KEYS.p256.publicJwk), remove: "crv" })).rejects.toThrow();
  });
});

describe("validators", () => {
  it("the JWKS validator flags a private key, duplicate kid and missing kid", async () => {
    const pub = { ...FX_KEYS.p256.publicJwk, kid: "dup" };
    const r = await run("jwks-validator", {
      jwks: j({ keys: [FX_KEYS.rsa.privateJwk, pub, { ...FX_KEYS.ed25519.publicJwk, kid: "dup" }] }),
    });
    expect(r.verdict).toBe("fail");
    const text = j(r.checks);
    expect(text).toMatch(/private/i);
    expect(text).toMatch(/dup/);
  });
  it("rejects a non-object set and malformed JSON", async () => {
    expect((await run("jwks-validator", { jwks: "[1,2]" })).verdict).toBe("fail");
    await expect(run("jwks-validator", { jwks: "{" })).rejects.toThrow();
  });
  it("accepts the fixture set", async () => {
    const r = await run("jwks-validator", { jwks: FX_JWKS_TEXT });
    expect(r.verdict).not.toBe("fail");
  });
});

describe("finder", () => {
  it("matches by kid, uses a token header without verifying and reports no match", async () => {
    const r = await run("jwks-key-finder", { jwks: FX_JWKS_TEXT, kid: "demo-p256" });
    expect(r.matchCount).toBe(1);
    const t = await run("jwks-key-finder", { jwks: FX_JWKS_TEXT, token: "eyJhbGciOiJFUzI1NiIsImtpZCI6ImRlbW8tcDI1NiJ9.e30." });
    expect(t.fromToken.notice).toMatch(/NOT verified/);
    const none = await run("jwks-key-finder", { jwks: FX_JWKS_TEXT, kid: "nope" });
    expect(none.matchCount).toBe(0);
    await expect(run("jwks-key-finder", { jwks: FX_JWKS_TEXT })).rejects.toThrow();
  });
});

describe("conversions", () => {
  const keys = ["rsa", "p256", "p384", "p521", "k1", "ed25519", "ed448"] as const;
  it.each(keys)("PEM round trip for %s", async (k) => {
    const out = await run("jwk-to-pem-converter", { jwk: j(FX_KEYS[k].privateJwk) });
    const back = await run("pem-to-jwk-converter", { pem: out.privatePem });
    expect(await thumbprint(back.jwk)).toBe(await thumbprint(FX_KEYS[k].publicJwk as Jwk));
    expect(back.jwk.d).toBe((FX_KEYS[k].privateJwk as Rec).d);
    const pubBack = await run("pem-to-jwk-converter", { pem: out.publicPem });
    expect(pubBack.jwk.d).toBeUndefined();
  });
  it.each(["base64", "base64url", "hex"])("DER round trip in %s", async (encoding) => {
    for (const kind of ["public", "private"]) {
      const d = await run("jwk-to-der-converter", { jwk: j(FX_KEYS.p256.privateJwk), kind, encoding });
      const back = await run("der-to-jwk-converter", { der: d.der });
      expect(back.detectedStructure).toBe(kind === "public" ? "spki" : "pkcs8");
      expect(await thumbprint(back.jwk)).toBe(await thumbprint(FX_KEYS.p256.publicJwk as Jwk));
    }
  });
  it("refuses oct, garbage and a missing private part", async () => {
    await expect(run("jwk-to-pem-converter", { jwk: j({ kty: "oct", k: "AAAAAAAAAAAAAAAAAAAAAA" }) })).rejects.toThrow();
    await expect(run("der-to-jwk-converter", { der: "not der at all!!" })).rejects.toThrow();
    await expect(run("jwk-to-der-converter", { jwk: j(FX_KEYS.p256.publicJwk), kind: "private" })).rejects.toThrow();
  });
  it("extracts the public key and removes every private member", async () => {
    const r = await run("jwk-public-key-extractor", { jwk: j(FX_KEYS.rsa.privateJwk) });
    expect(r.removedPrivateMembers).toEqual(expect.arrayContaining(["d", "p", "q"]));
    expect(r.publicJwk.d).toBeUndefined();
    await expect(run("jwk-public-key-extractor", { jwk: j({ kty: "oct", k: "AAAAAAAAAAAAAAAAAAAAAA" }) })).rejects.toThrow();
  });
});

describe("X.509", () => {
  it.each(["rsa", "p256", "p384", "p521", "ed25519"] as const)("self-signed certificate for %s is real and self-verifying", async (k) => {
    const r = await run("jwk-to-x509-converter", { jwk: j(FX_KEYS[k].privateJwk), now: "1900000000" });
    const cert = new X509Certificate(r.certificate);
    expect(cert.subject).toContain("CN=jwt-tools-demo.example.test");
    expect(cert.verify(cert.publicKey)).toBe(true);
    expect(cert.validFrom).toBeTruthy();
    const back = await run("x509-to-jwk-converter", { certificate: r.certificate });
    expect(await thumbprint(back.certificates[0].jwk)).toBe(await thumbprint(FX_KEYS[k].publicJwk as Jwk));
    expect(back.certificates[0].jwk["x5t#S256"]).toBe(r["x5t#S256"]);
    expect(back.trust.performed).toBe(false);
  });
  it("needs a private key and a supported type", async () => {
    await expect(run("jwk-to-x509-converter", { jwk: j(FX_KEYS.rsa.publicJwk) })).rejects.toThrow();
    await expect(run("jwk-to-x509-converter", { jwk: j(FX_KEYS.k1.privateJwk) })).rejects.toThrow();
  });
  it("reads the fixture certificate", async () => {
    const { FX_CERT_PEM } = await import("../core/fixtures");
    const r = await run("x509-to-jwk-converter", { certificate: FX_CERT_PEM });
    const node = new X509Certificate(FX_CERT_PEM);
    expect(r.certificates[0].facts.subject.replace(/, /g, "\n")).toContain(node.subject.split("\n")[0].replace(/^CN=/, "CN="));
    await expect(run("x509-to-jwk-converter", { certificate: "nothing" })).rejects.toThrow();
  });
});

describe("kid, comparison and rotation", () => {
  it("kid methods", async () => {
    const t = await run("jwk-key-id-generator", { method: "thumbprint-sha256", jwk: j(FX_KEYS.ed25519.publicJwk) });
    expect(t.kid).toBe(await thumbprint(FX_KEYS.ed25519.publicJwk as Jwk));
    expect((await run("jwk-key-id-generator", { method: "thumbprint-sha256-short", jwk: j(FX_KEYS.ed25519.publicJwk) })).kid).toHaveLength(
      16,
    );
    expect((await run("jwk-key-id-generator", { method: "date", now: "2030-03-17T00:00:00Z", prefix: "k-" })).kid).toBe("k-2030-03-17");
    expect((await run("jwk-key-id-generator", { method: "uuid-v4" })).kid).toMatch(/^[0-9a-f-]{36}$/);
    await expect(run("jwk-key-id-generator", { method: "thumbprint-sha256" })).rejects.toThrow();
  });
  it("comparison finds key pairs and different keys", async () => {
    const pair = await run("jwk-key-comparison", { jwk: j(FX_KEYS.p256.privateJwk), key2: j(FX_KEYS.p256.publicJwk) });
    expect(pair.sameKeyMaterial).toBe(true);
    expect(pair.relationship).toMatch(/pair/);
    const diff = await run("jwk-key-comparison", { jwk: j(FX_KEYS.p256.publicJwk), key2: j(FX_KEYS.p384.publicJwk) });
    expect(diff.sameKeyMaterial).toBe(false);
  });
  it("rotation simulation is deterministic and flags a short publish lead", async () => {
    const good = await run("jwks-key-rotation-simulator", { publishLeadHours: 48, cacheTtlHours: 24 });
    const same = await run("jwks-key-rotation-simulator", { publishLeadHours: 48, cacheTtlHours: 24 });
    expect(j(good)).toBe(j(same));
    expect(good.findings.find((f: C) => f.id === "publish-lead" || f.name === "publish-lead")?.status).toBe("pass");
    const bad = await run("jwks-key-rotation-simulator", { publishLeadHours: 1, cacheTtlHours: 24 });
    expect(j(bad.findings)).toMatch(/fail/);
    expect(good.maxKeysPublishedAtOnce).toBeGreaterThanOrEqual(2);
  });
});
