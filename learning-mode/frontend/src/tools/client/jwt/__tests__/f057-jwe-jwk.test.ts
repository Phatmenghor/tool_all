/* F057: JWE / JWK tools asserted against jose and node:crypto (independent implementations). */
import { generateKeyPairSync, createPublicKey, randomBytes } from "node:crypto";
import { CompactEncrypt, compactDecrypt, calculateJwkThumbprint, importJWK, exportJWK, SignJWT, EncryptJWT } from "jose";
import { describe, expect, it } from "vitest";
import { JWT_TOOLS } from "../index";

const td = { decode: (x: Uint8Array) => Buffer.from(x).toString("utf8") };
const te = { encode: (x: string) => new Uint8Array(Buffer.from(x)) };
const run = async (slug: string, options: Record<string, unknown>): Promise<any> => {
  const r: any = await JWT_TOOLS[slug].run({ options, text: "", files: [] } as never);
  if (r && typeof r === "object" && "text" in r && typeof r.text === "string") {
    try {
      return JSON.parse(r.text);
    } catch {
      return r.text;
    }
  }
  return r;
};
const rsa = generateKeyPairSync("rsa", { modulusLength: 2048 });
const rsaPriv = rsa.privateKey.export({ format: "jwk" }) as any;
const rsaPub = rsa.publicKey.export({ format: "jwk" }) as any;
const ec = generateKeyPairSync("ec", { namedCurve: "P-256" });
const ecPriv = ec.privateKey.export({ format: "jwk" }) as any;
const ecPub = ec.publicKey.export({ format: "jwk" }) as any;
const oct = { kty: "oct", k: randomBytes(32).toString("base64url") };
const J = JSON.stringify;

describe("F057 JWE tools vs jose", () => {
  for (const [slug, alg, enc, pub, priv] of [
    ["jwe-encryption-decryption", "A256KW", "A256GCM", oct, oct],
    ["jwe-ecdh-es-encryption-decryption", "ECDH-ES+A256KW", "A256GCM", ecPub, ecPriv],
    ["jwe-rsa-oaep-encryption-decryption", "RSA-OAEP", "A128GCM", rsaPub, rsaPriv],
    ["jwe-rsa-oaep-256-encryption-decryption", "RSA-OAEP-256", "A256GCM", rsaPub, rsaPriv],
  ] as const) {
    it(`${slug}: output decrypts with jose; jose output decrypts with the tool; wrong key and empty input fail`, async () => {
      const msg = "Live long and prosper. ខ្មែរ ✓";
      const o: any = { mode: "encrypt", input: msg, algorithm: alg, encryption: enc, key: J(pub) };
      const e = await run(slug, o);
      expect(e.jwe.split(".")).toHaveLength(5);
      const hdr = JSON.parse(Buffer.from(e.jwe.split(".")[0], "base64url").toString());
      expect(hdr).toMatchObject({ alg, enc });
      const dec = await compactDecrypt(e.jwe, (await importJWK(priv as any, alg)) as any);
      expect(td.decode(dec.plaintext)).toBe(msg);
      const theirs = await new CompactEncrypt(te.encode(msg))
        .setProtectedHeader({ alg, enc })
        .encrypt((await importJWK(pub as any, alg)) as any);
      const d = await run(slug, { mode: "decrypt", input: theirs, algorithm: alg, encryption: enc, key: J(priv) });
      expect(d.plaintext).toBe(msg);
      // wrong key
      const other =
        alg === "A256KW"
          ? { kty: "oct", k: randomBytes(32).toString("base64url") }
          : alg.startsWith("ECDH")
            ? generateKeyPairSync("ec", { namedCurve: "P-256" }).privateKey.export({ format: "jwk" })
            : generateKeyPairSync("rsa", { modulusLength: 2048 }).privateKey.export({ format: "jwk" });
      await expect(run(slug, { mode: "decrypt", input: theirs, algorithm: alg, encryption: enc, key: J(other) })).rejects.toBeTruthy();
      // tampered tag
      const parts = theirs.split(".");
      parts[4] = parts[4].slice(0, -2) + (parts[4].endsWith("AA") ? "BB" : "AA");
      await expect(
        run(slug, { mode: "decrypt", input: parts.join("."), algorithm: alg, encryption: enc, key: J(priv) }),
      ).rejects.toBeTruthy();
      // empty input / empty key
      await expect(run(slug, { ...o, input: "" })).rejects.toBeTruthy();
      await expect(run(slug, { ...o, key: "" })).rejects.toBeTruthy();
    });
  }

  it("jwe-pbes2-encryption-decryption: PBES2 round trip with jose, p2c honoured, wrong password fails", async () => {
    const o = {
      mode: "encrypt",
      input: "secret ✓",
      algorithm: "PBES2-HS256+A128KW",
      encryption: "A256GCM",
      password: "correct horse",
      iterations: 10000,
    };
    const e = await run("jwe-pbes2-encryption-decryption", o);
    expect(JSON.parse(Buffer.from(e.jwe.split(".")[0], "base64url").toString()).p2c).toBe(10000);
    expect(
      td.decode((await compactDecrypt(e.jwe, te.encode("correct horse"), { keyManagementAlgorithms: ["PBES2-HS256+A128KW"] })).plaintext),
    ).toBe("secret ✓");
    const theirs = await new CompactEncrypt(te.encode("from jose"))
      .setProtectedHeader({ alg: "PBES2-HS512+A256KW", enc: "A128CBC-HS256", p2c: 2000 })
      .encrypt(te.encode("pw1"));
    const d = await run("jwe-pbes2-encryption-decryption", {
      mode: "decrypt",
      input: theirs,
      algorithm: "PBES2-HS512+A256KW",
      encryption: "A128CBC-HS256",
      password: "pw1",
    });
    expect(d.plaintext).toBe("from jose");
    await expect(
      run("jwe-pbes2-encryption-decryption", {
        mode: "decrypt",
        input: theirs,
        algorithm: "PBES2-HS512+A256KW",
        encryption: "A128CBC-HS256",
        password: "nope",
      }),
    ).rejects.toBeTruthy();
    await expect(run("jwe-pbes2-encryption-decryption", { ...o, password: "" })).rejects.toBeTruthy();
  });

  it("jwe-generator: the generated recipient key decrypts the JWE in jose", async () => {
    for (const [algorithm, encryption] of [
      ["A256KW", "A256GCM"],
      ["A128KW", "A128CBC-HS256"],
      ["dir", "A256GCM"],
    ]) {
      const g = await run("jwe-generator", { input: "hello jwe", algorithm, encryption });
      const key = g.generatedForThisRun.recipientKey;
      const dec = await compactDecrypt(g.jwe, (await importJWK(key, algorithm)) as any);
      expect(td.decode(dec.plaintext)).toBe("hello jwe");
    }
    await expect(run("jwe-generator", { input: "", algorithm: "A256KW", encryption: "A256GCM" })).rejects.toBeTruthy();
  });

  const sample = async () => {
    const jwe = await new CompactEncrypt(te.encode("abc"))
      .setProtectedHeader({ alg: "A256KW", enc: "A256GCM", kid: "k1" })
      .encrypt((await importJWK(oct as any, "A256KW")) as any);
    return jwe;
  };
  it("jwe-header-decoder / structure-inspector / algorithm-inspector read the real header and part sizes", async () => {
    const jwe = await sample();
    const p = jwe.split(".");
    const h = await run("jwe-header-decoder", { token: jwe });
    expect(h.header ?? h.protectedHeader ?? h).toMatchObject({ alg: "A256KW", enc: "A256GCM", kid: "k1" });
    const s = J(await run("jwe-structure-inspector", { token: jwe }));
    expect(s).toContain("A256KW");
    expect(s).toContain(String(Buffer.from(p[2], "base64url").length)); // IV 12 bytes
    expect(s).toContain(String(Buffer.from(p[4], "base64url").length)); // tag 16 bytes
    const a = J(await run("jwe-algorithm-inspector", { token: jwe }));
    expect(a).toContain("A256KW");
    expect(a).toContain("A256GCM");
    for (const slug of ["jwe-header-decoder", "jwe-structure-inspector", "jwe-algorithm-inspector"]) {
      await expect(run(slug, { token: "" })).rejects.toBeTruthy();
      await expect(run(slug, { token: "a.b" })).rejects.toBeTruthy();
    }
  });

  it("jwe converters: compact -> JSON -> compact is lossless and the JSON decrypts in jose", async () => {
    const jwe = await sample();
    const p = jwe.split(".");
    const js = await run("jwe-json-serialization-converter", { token: jwe, target: "flattened" });
    const asObj = (v: any) => (typeof v === "string" ? JSON.parse(v) : v);
    const src = asObj(js.jwe);
    expect(src.protected).toBe(p[0]);
    expect(src.iv).toBe(p[2]);
    expect(src.ciphertext).toBe(p[3]);
    expect(src.tag).toBe(p[4]);
    expect(src.encrypted_key).toBe(p[1]);
    const dec = await (await import("jose")).flattenedDecrypt(src, (await importJWK(oct as any, "A256KW")) as any);
    expect(td.decode(dec.plaintext)).toBe("abc");
    const gen = await run("jwe-json-serialization-converter", { token: jwe, target: "general" });
    expect(asObj(gen.jwe).recipients[0].encrypted_key).toBe(p[1]);
    const back = await run("jwe-compact-serialization-converter", { token: J(src), target: "compact" });
    expect(back.jwe).toBe(jwe);
    expect((await run("jwe-compact-serialization-converter", { token: J(asObj(gen.jwe)), target: "compact" })).jwe).toBe(jwe);
    await expect(run("jwe-compact-serialization-converter", { token: "", target: "compact" })).rejects.toBeTruthy();
    await expect(run("jwe-compact-serialization-converter", { token: "{not json", target: "compact" })).rejects.toBeTruthy();
  });

  it("jwe-nested-jwt-generator / decoder: nested JWT interoperates with jose", async () => {
    const payload = { iss: "https://issuer.example.test", sub: "u1", aud: "api", exp: Math.floor(Date.now() / 1000) + 3600 };
    const g = await run("jwe-nested-jwt-generator", {
      payload: J(payload),
      signingKey: J(rsaPriv),
      signAlgorithm: "RS256",
      algorithm: "A256KW",
      encryption: "A256GCM",
      key: J(oct),
    });
    const jwe = g.jwe ?? g.token;
    const dec = await compactDecrypt(jwe, (await importJWK(oct as any, "A256KW")) as any);
    expect(dec.protectedHeader.cty).toMatch(/JWT/i);
    const { payload: pl } = await (
      await import("jose")
    ).jwtVerify(td.decode(dec.plaintext), createPublicKey({ key: rsaPub, format: "jwk" }), { algorithms: ["RS256"] });
    expect(pl).toMatchObject(payload);
    // decoder with a jose-built nested token
    const inner = await new SignJWT({ sub: "z" }).setProtectedHeader({ alg: "ES256" }).setExpirationTime("2h").sign(ec.privateKey);
    const nested = await new CompactEncrypt(te.encode(inner))
      .setProtectedHeader({ alg: "A256KW", enc: "A256GCM", cty: "JWT" })
      .encrypt((await importJWK(oct as any, "A256KW")) as any);
    const d = J(
      await run("jwe-nested-jwt-decoder", {
        token: nested,
        algorithm: "A256KW",
        encryption: "A256GCM",
        key: J(oct),
        verificationKey: J(ecPub),
      }),
    );
    expect(d).toContain('"sub":"z"');
    await expect(
      run("jwe-nested-jwt-decoder", {
        token: nested,
        algorithm: "A256KW",
        encryption: "A256GCM",
        key: J({ kty: "oct", k: randomBytes(32).toString("base64url") }),
      }),
    ).rejects.toBeTruthy();
  });
});

describe("F057 JWK tools vs jose / node:crypto", () => {
  const checkPair = async (g: any, kty: string) => {
    const priv = g.privateJwk,
      pub = g.publicJwk;
    expect(priv.kty).toBe(kty);
    expect(pub.d).toBeUndefined();
    const derived = createPublicKey(createPublicKeyFromPrivate(priv)).export({ format: "jwk" }) as any;
    for (const k of Object.keys(derived)) expect(pub[k]).toBe(derived[k]);
    expect(priv.kid).toBe(await calculateJwkThumbprint(pub as any));
    expect(pub.kid).toBe(priv.kid);
  };
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const createPublicKeyFromPrivate = (jwk: any) => require("node:crypto").createPrivateKey({ key: jwk, format: "jwk" });

  it("ec-jwk-generator: all curves give valid pairs whose public part matches the private key and kid = RFC 7638 thumbprint", async () => {
    for (const [curve, alg] of [
      ["P-256", "ES256"],
      ["P-384", "ES384"],
      ["P-521", "ES512"],
    ]) {
      const g = await run("ec-jwk-generator", { curve, use: "sig", alg, kidMode: "thumbprint" });
      expect(g.privateJwk.crv).toBe(curve);
      await checkPair(g, "EC");
      expect(g.privateJwk.alg).toBe(alg);
    }
  });
  it("jwk-generator: EC, OKP and RSA pairs are consistent", async () => {
    await checkPair(await run("jwk-generator", { kty: "EC", curve: "P-256", use: "sig", alg: "ES256" }), "EC");
    const okp = await run("jwk-generator", { kty: "OKP", curve: "Ed25519", use: "sig", alg: "EdDSA" });
    await checkPair(okp, "OKP");
    const r = await run("jwk-generator", { kty: "RSA", bits: 2048, use: "sig", alg: "RS256" });
    await checkPair(r, "RSA");
    expect(Buffer.from(r.privateJwk.n, "base64url").length).toBe(256);
    const o = await run("jwk-generator", { kty: "oct", bits: 256 });
    expect(Buffer.from((o.privateJwk ?? o.jwk ?? o).k, "base64url").length).toBe(32);
  });
  it("jwks-generator: one public key per requested algorithm; private set holds d", async () => {
    const g = await run("jwks-generator", { algorithms: "ES256\nEdDSA\nRS256" });
    expect(g.publicJwks.keys.map((k: any) => k.alg)).toEqual(["ES256", "EdDSA", "RS256"]);
    expect(g.publicJwks.keys.every((k: any) => k.d === undefined)).toBe(true);
    expect(g.privateJwks.keys.every((k: any) => k.d !== undefined)).toBe(true);
    for (const k of g.publicJwks.keys) expect(k.kid).toBe(await calculateJwkThumbprint(k));
    expect(await importJWK(g.publicJwks.keys[0], "ES256")).toBeTruthy();
  });
  it("jwk-key-id-generator: thumbprint kid = base64url prefix of the RFC 7638 SHA-256 thumbprint", async () => {
    const jwk = ecPub;
    const full = await calculateJwkThumbprint(jwk as any, "sha256");
    const r = await run("jwk-key-id-generator", { method: "thumbprint-sha256-short", jwk: J(jwk), prefix: "demo-" });
    expect(r.kid.startsWith("demo-")).toBe(true);
    const tail = r.kid.slice(5);
    expect(full.startsWith(tail)).toBe(true);
    expect(tail.length).toBeGreaterThanOrEqual(16);
    const f = await run("jwk-key-id-generator", { method: "thumbprint-sha256", jwk: J(jwk), prefix: "" });
    expect(f.kid).toBe(full);
    await expect(run("jwk-key-id-generator", { method: "thumbprint-sha256", jwk: "", prefix: "" })).rejects.toBeTruthy();
  });
  it("jwk-key-comparison: same material -> equal; public vs private share thumbprint; different keys differ", async () => {
    const same = await run("jwk-key-comparison", { jwk: J(ecPriv), key2: J(ecPub) });
    expect(same.sameKeyMaterial).toBe(true);
    expect(same.thumbprintsEqual).toBe(true);
    const other = generateKeyPairSync("ec", { namedCurve: "P-256" }).publicKey.export({ format: "jwk" });
    const diff = await run("jwk-key-comparison", { jwk: J(ecPub), key2: J(other) });
    expect(diff.sameKeyMaterial).toBe(false);
    expect(diff.thumbprintsEqual).toBe(false);
    const kt = await run("jwk-key-comparison", { jwk: J(ecPub), key2: J(rsaPub) });
    expect(kt.sameKeyType).toBe(false);
  });
  it("jwk-validator: valid EC point passes; off-curve point, missing kty, private in publicOnly fail", async () => {
    const ok = await run("jwk-validator", { jwk: J(ecPub), publicOnly: true });
    expect(ok.verdict).toBe("pass");
    const bad = { ...ecPub, y: Buffer.alloc(32, 1).toString("base64url") };
    expect((await run("jwk-validator", { jwk: J(bad), publicOnly: true })).verdict).toBe("fail");
    const nokty: any = { ...ecPub };
    delete nokty.kty;
    expect((await run("jwk-validator", { jwk: J(nokty), publicOnly: true })).verdict).toBe("fail");
    expect((await run("jwk-validator", { jwk: J(ecPriv), publicOnly: true })).verdict).toBe("fail");
    await expect(run("jwk-validator", { jwk: "", publicOnly: true })).rejects.toBeTruthy();
  });
  it("jwk-viewer: reports kty/crv/bits/private flag and the RFC 7638 thumbprint", async () => {
    const v = await run("jwk-viewer", { jwk: J(ecPub) });
    expect(v.summary).toMatchObject({ kty: "EC", crv: "P-256", bits: 256, containsPrivateMaterial: false });
    expect(v.thumbprintSha256).toBe(await calculateJwkThumbprint(ecPub as any));
    const r = await run("jwk-viewer", { jwk: J(rsaPriv) });
    expect(r.summary).toMatchObject({ kty: "RSA", bits: 2048, containsPrivateMaterial: true });
  });
  it("jwk-editor: sets kid/use/alg, strips private members, keeps key material", async () => {
    const r = await run("jwk-editor", { jwk: J(ecPriv), kid: "k-2030", use: "sig", alg: "ES256", stripPrivate: true });
    const out = r.jwk ?? r.result ?? r;
    expect(out).toMatchObject({ kty: "EC", crv: "P-256", x: ecPub.x, y: ecPub.y, kid: "k-2030", use: "sig", alg: "ES256" });
    expect(out.d).toBeUndefined();
    await expect(run("jwk-editor", { jwk: "{bad", kid: "x" })).rejects.toBeTruthy();
  });
  it("jwk/jwe/bearer references answer the sampled query from their tables and say nothing for no match", async () => {
    const a = await run("jwk-reference", { query: "kty", language: "en" });
    expect(a.matches.some((m: any) => m.term === "kty" && /RFC 7517/.test(m.reference))).toBe(true);
    const b = await run("jwe-reference", { query: "five", language: "en" });
    expect(b.matches[0].reference).toMatch(/RFC 7516/);
    const c = await run("bearer-token-reference", { query: "definition", language: "en" });
    expect(c.matches[0].reference).toMatch(/RFC 6750/);
    for (const s of ["jwk-reference", "jwe-reference", "bearer-token-reference"])
      expect((await run(s, { query: "zzzqqq-none", language: "en" })).matchCount).toBe(0);
  });
});
