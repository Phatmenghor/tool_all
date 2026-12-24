/* Core crypto: published RFC vectors plus independent cross-checks against jose. */
import { describe, expect, it } from "vitest";
import * as jose from "jose";
import { b64uDecode, b64uEncode, utf8 } from "../core/bytes";
import { checkClaims } from "../core/claims";
import { FX_HS_SECRET, FX_JWKS, FX_KEYS, FX_NOW, FX_TOKENS, FX_CERT_PEM } from "../core/fixtures";
import { parseCompact, signCompact, unsecuredCompact, verifyCompact } from "../core/jwt";
import { jwkToPem, parseKeys, publicJwk, thumbprint, type Jwk } from "../core/keys";
import { signBytes, verifyBytes } from "../core/sign";

const RFC7515_A1 =
  "eyJ0eXAiOiJKV1QiLA0KICJhbGciOiJIUzI1NiJ9.eyJpc3MiOiJqb2UiLA0KICJleHAiOjEzMDA4MTkzODAsDQogImh0dHA6Ly9leGFtcGxlLmNvbS9pc19yb290Ijp0cnVlfQ.dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk";
const RFC7515_A1_KEY = { kty: "oct", k: "AyM1SysPpbyDfgZld3umj1qzKObwVMkoqQ-EstJQLr_T-1qS0gZH75aKtMN3Yj0iPS4hcgUuTwjAzZr1Z9CAow" };

describe("RFC 7515 / 7638 / 8037 vectors", () => {
  it("A.1 HS256 verifies and re-signs byte-identically", async () => {
    const t = parseCompact(RFC7515_A1);
    const r = await verifyCompact(t, { keyText: JSON.stringify(RFC7515_A1_KEY) });
    expect(r.verified).toBe(true);
    const sig = await signBytes("HS256", RFC7515_A1_KEY, t.signingInput);
    expect(b64uEncode(sig)).toBe("dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk");
    // The same signed JWT appears in RFC 7519 §3.1. Its exp boundary is specified in §4.1.4.
    expect(t.payload).toEqual({ iss: "joe", exp: 1300819380, "http://example.com/is_root": true });
    expect(checkClaims(t.payload, { now: 1300819379, skew: 0, issuer: ["joe"] })).toContainEqual(
      expect.objectContaining({ id: "exp", status: "pass" }),
    );
    expect(checkClaims(t.payload, { now: 1300819380, skew: 0, issuer: ["joe"] })).toContainEqual(
      expect.objectContaining({ id: "exp", status: "fail" }),
    );
  });
  it("RFC 7638 3.1 thumbprint", async () => {
    const jwk = {
      kty: "RSA",
      n: "0vx7agoebGcQSuuPiLJXZptN9nndrQmbXEps2aiAFbWhM78LhWx4cbbfAAtVT86zwu1RK7aPFFxuhDR1L6tSoc_BJECPebWKRXjBZCiFV4n3oknjhMstn64tZ_2W-5JsGY4Hc5n9yBXArwl93lqt7_RN5w6Cf0h4QyQ5v-65YGjQR0_FDW2QvzqY368QQMicAtaSqzs8KJZgnYb9c7d0zgdAZHzu6qMQvRL5hajrn1n91CbOpbISD08qNLyrdkt-bFTWhAI4vMQFh6WeZu0fM4lFd2NcRwr3XPksINHaQ-G_xBniIqbw0Ls1jF44-csFCur-kEgU8awapJzKnqDKgw",
      e: "AQAB",
      alg: "RS256",
      kid: "2011-04-29",
    } as Jwk;
    expect(await thumbprint(jwk)).toBe("NzbLsXh8uDCcd-6MNwXF4W_7noWXFZAfHkxZsRGC9Xs");
  });
  it("RFC 8037 A.4 Ed25519 JWS", async () => {
    const jwk = {
      kty: "OKP",
      crv: "Ed25519",
      d: "nWGxne_9WmC6hEr0kuwsxERJxWl7MmkZcDusAxyuf2A",
      x: "11qYAYKxCrfVS_7TyWQHOg7hcvPapiMlrwIaaPcHURo",
    } as Jwk;
    const token =
      "eyJhbGciOiJFZERTQSJ9.RXhhbXBsZSBvZiBFZDI1NTE5IHNpZ25pbmc.hgyY0il_MGCjP0JzlnLWG1PPOt7-09PGcvMg3AIbQR6dWbhijcNR4ki4iylGjg5BhVsPt9g7sVvpAr_MuM0KAg";
    const t = parseCompact(token);
    expect((await verifyCompact(t, { keyText: JSON.stringify(publicJwk(jwk)) })).verified).toBe(true);
    expect(b64uEncode(await signBytes("EdDSA", jwk, t.signingInput))).toBe(token.split(".")[2]);
  });
});

describe("fixtures verify with the engine and with jose", () => {
  for (const alg of [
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
  ] as const) {
    it(`${alg}`, async () => {
      const token = FX_TOKENS[alg];
      const keyText = alg.startsWith("HS") ? FX_HS_SECRET : JSON.stringify(FX_JWKS);
      const r = await verifyCompact(parseCompact(token), { keyText });
      expect(r.verified, JSON.stringify(r)).toBe(true);
      if (alg !== "ES256K" && alg !== "EdDSA") {
        const key = alg.startsWith("HS")
          ? { kty: "oct", k: b64uEncode(utf8(FX_HS_SECRET)) }
          : await jose.importJWK(
              JSON.parse(
                JSON.stringify(
                  Object.values(FX_KEYS).find((k) => k.publicJwk.kid === JSON.parse(atobUrl(token.split(".")[0])).kid)!.publicJwk,
                ),
              ),
              alg,
            );
        const v = await jose.jwtVerify(token, key as never, { currentDate: new Date(FX_NOW * 1000 + 5000), algorithms: [alg] });
        expect(v.payload.sub).toBe("user-1234");
      }
    });
  }
  it("a flipped signature byte is rejected for every family", async () => {
    for (const alg of ["HS256", "RS256", "PS256", "ES256", "ES256K", "EdDSA"] as const) {
      const [h, p, s] = FX_TOKENS[alg].split(".");
      const bad = b64uDecode(s);
      bad[0] ^= 1;
      const keyText = alg.startsWith("HS") ? FX_HS_SECRET : JSON.stringify(FX_JWKS);
      const r = await verifyCompact(parseCompact(`${h}.${p}.${b64uEncode(bad)}`), { keyText });
      expect(r.verified).toBe(false);
    }
  });
  it("PEM round trip and certificate key extraction", async () => {
    for (const k of Object.values(FX_KEYS)) {
      const priv = parseKeys(k.privatePem)[0].jwk;
      expect(priv).toEqual(JSON.parse(JSON.stringify({ ...k.privateJwk, kid: undefined })) as Jwk);
      expect(jwkToPem(k.publicJwk as Jwk, "public")).toBe(k.publicPem);
    }
    const cert = parseKeys(FX_CERT_PEM)[0];
    expect(cert.source).toBe("certificate");
    expect(cert.jwk.n).toBe(FX_KEYS.rsa.publicJwk.n);
  });
  it("matches OpenSSL-compatible PKCS#8 import by WebCrypto", async () => {
    const pem = FX_KEYS.p256.privatePem.replace(/-----[A-Z ]+-----/g, "").replace(/\s+/g, "");
    const der = Uint8Array.from(atob(pem), (c) => c.charCodeAt(0));
    await expect(crypto.subtle.importKey("pkcs8", der, { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"])).resolves.toBeTruthy();
  });
});

describe("secure defaults", () => {
  it("never verifies alg none", async () => {
    const r = await verifyCompact(parseCompact(FX_TOKENS.none), { keyText: FX_HS_SECRET });
    expect(r.verified).toBe(false);
    expect(r.findings[0].id).toBe("alg-none");
    const forged = unsecuredCompact({ typ: "JWT" }, { sub: "admin" });
    expect((await verifyCompact(parseCompact(forged), { keyText: FX_HS_SECRET })).verified).toBe(false);
  });
  it("rejects an HMAC token when configured with an RSA verification key", async () => {
    const keyText = FX_KEYS.rsa.publicPem;
    const token = parseCompact(FX_TOKENS.HS256);
    const result = await verifyCompact(token, { keyText });
    expect(result.verified).toBe(false);
    expect(result.findings.some((finding) => finding.id === "alg-confusion")).toBe(true);
    expect((await verifyCompact(token, { keyText, allowed: ["HS256"] })).verified).toBe(false);
  });
  it("rejects a compact JWT carrying an unsupported critical extension", async () => {
    const key = { kty: "oct", k: b64uEncode(utf8(FX_HS_SECRET)) };
    const token = await signCompact({ alg: "HS256", crit: ["example"], example: true }, { sub: "sample" }, key);
    const result = await verifyCompact(parseCompact(token), { keyText: FX_HS_SECRET });
    expect(result.verified).toBe(false);
    expect(result.findings[0]?.id).toBe("crit-unsupported");
  });
  it("enforces the JWK algorithm restriction and an explicitly empty allow-list", async () => {
    const token = parseCompact(FX_TOKENS.HS256);
    const keyText = JSON.stringify({ kty: "oct", k: b64uEncode(utf8(FX_HS_SECRET)), alg: "HS512" });
    expect((await verifyCompact(token, { keyText, allowed: ["HS256", "HS512"] })).verified).toBe(false);
    expect((await verifyCompact(token, { keyText: FX_HS_SECRET, allowed: [] })).verified).toBe(false);
    expect((await verifyCompact(token, { keyText: FX_HS_SECRET })).allowedAlgorithms).toContain("HS256");
  });
  it("rejects a token whose header alg is outside the allow-list", async () => {
    const r = await verifyCompact(parseCompact(FX_TOKENS.HS256), { keyText: FX_HS_SECRET, allowed: ["HS512"] });
    expect(r.verified).toBe(false);
  });
  it("rejects hostile compact tokens without throwing non-bilingual errors", () => {
    for (const bad of ["", "a.b", "a.b.c.d", "eyJ.eyJ.x=", "\u0000", "%%%.%%%.%%%", "a..c"]) expect(() => parseCompact(bad)).toThrow();
    expect(() => parseCompact("x".repeat(1_000_001))).toThrow();
  });
  it("verify reports a wrong-size signature as invalid, not as a crash", async () => {
    const [h, p] = FX_TOKENS.ES256.split(".");
    const r = await verifyBytes("ES256", FX_KEYS.p256.publicJwk as Jwk, utf8(`${h}.${p}`), new Uint8Array(10));
    expect(r.valid).toBe(false);
  });
});

function atobUrl(s: string): string {
  return new TextDecoder().decode(b64uDecode(s));
}
