/* Security analyzers: real findings on crafted tokens, no secret echo, hostile input. */
import { describe, expect, it } from "vitest";
import { b64uEncode, b64uEncodeText, utf8 } from "../core/bytes";
import { findSensitive, maskClaims, secretFindings } from "../core/analysis";
import { FX_HS_SECRET, FX_KEYS, FX_NOW, FX_TOKENS } from "../core/fixtures";
import { securityTools } from "../tools/security";

type R = Record<string, unknown>;
type Rec = { email?: string };
type Row = { id: string; status: string };
const run = async (slug: string, options: Record<string, string | number | boolean>) =>
  (await securityTools[slug].run({ text: "", options, files: [] })) as R;
const ids = (r: R): string[] => (r.findings as { id: string }[]).map((f) => f.id);
const fake = (h: object, p: object) =>
  `${b64uEncodeText(JSON.stringify(h))}.${b64uEncodeText(JSON.stringify(p))}.${b64uEncode(new Uint8Array(32))}`;
const NOW = String(FX_NOW + 600);

describe("security analyzers", () => {
  it("has 21 tools", () => expect(Object.keys(securityTools)).toHaveLength(21));
  it("flags alg none in any spelling and an empty signature", async () => {
    expect(ids(await run("jwt-unsigned-token-detector", { token: FX_TOKENS.none }))).toContain("alg-none");
    const odd = fake({ alg: "NoNe" }, { sub: "x" });
    expect(ids(await run("jwt-unsigned-token-detector", { token: odd }))).toContain("alg-none");
  });
  it("detects kid injection and key-source headers", async () => {
    const t = fake({ alg: "HS256", kid: "../../etc/passwd", jwk: { kty: "oct" }, jku: "https://evil.test/x" }, { sub: "a" });
    const r = ids(await run("jwt-header-security-analyzer", { token: t }));
    expect(r).toEqual(expect.arrayContaining(["hdr-kid-injection", "hdr-jwk", "hdr-jku"]));
  });
  it("finds sensitive values by name and pattern without printing them", async () => {
    const p = {
      email: "a@b.example",
      password: "hunter2",
      card: "4111 1111 1111 1111",
      note: "AKIAABCDEFGHIJKLMNOP",
      ok: 4111111111111112,
    };
    const kinds = findSensitive(p).map((h) => h.kind);
    expect(kinds).toEqual(expect.arrayContaining(["email", "payment-card-number", "aws-access-key"]));
    const r = await run("jwt-sensitive-data-detector", { token: fake({ alg: "HS256" }, p) });
    expect(JSON.stringify(r)).not.toMatch(/hunter2|4111 1111|AKIAABCDEFGHIJKLMNOP/);
  });
  it("masks, redacts and removes", () => {
    const p = { email: "alice@example.test", sub: "u1" };
    expect((maskClaims(p, "mask").masked as Rec).email).toMatch(/^a\*\*\*t$/);
    expect((maskClaims(p, "redact").masked as Rec).email).toBe("[REDACTED]");
    expect((maskClaims(p, "remove").masked as Rec).email).toBeUndefined();
  });
  it("masking tool never prints the token", async () => {
    const t = fake({ alg: "HS256" }, { email: "alice@example.test" });
    expect(JSON.stringify(await run("jwt-sensitive-data-masking", { token: t }))).not.toContain(t.split(".")[2]);
  });
  it("rates weak secrets without echoing them", async () => {
    expect(secretFindings(utf8("secret"), "secret").findings.map((f) => f.id)).toContain("secret-common");
    const r = await run("jwt-weak-algorithm-detector", { token: FX_TOKENS.HS256, key: "changeme" });
    expect(JSON.stringify(r)).not.toContain("changeme");
    expect(ids(r)).toContain("secret-common");
    const strong = await run("jwt-key-configuration-analyzer", { key: FX_HS_SECRET, algorithm: "HS256" });
    expect(JSON.stringify(strong)).not.toContain(FX_HS_SECRET);
  });
  it("reports private keys in a key configuration without printing d", async () => {
    const r = await run("jwt-key-configuration-analyzer", { key: JSON.stringify(FX_KEYS.p256.privateJwk), algorithm: "ES256" });
    expect(ids(r)).toContain("key-private");
    expect(JSON.stringify(r)).not.toContain((FX_KEYS.p256.privateJwk as { d: string }).d);
  });
  it("flags an HMAC token paired with an RSA verification key and a mixed allow-list", async () => {
    const r = await run("jwt-algorithm-confusion-risk-checker", {
      token: FX_TOKENS.HS256,
      key: FX_KEYS.rsa.publicPem,
      allowedAlgorithms: "HS256,RS256",
    });
    expect(ids(r)).toEqual(expect.arrayContaining(["confusion-header", "mixed-allow-list"]));
    const ok = await run("jwt-algorithm-confusion-risk-checker", {
      token: FX_TOKENS.RS256,
      key: JSON.stringify(FX_KEYS.rsa.publicJwk),
      allowedAlgorithms: "RS256",
    });
    expect(ids(ok)).not.toContain("confusion-header");
  });
  it("lifetime and expiry findings", async () => {
    const ms = fake({ alg: "HS256" }, { exp: (FX_NOW + 100) * 1000 });
    expect(ids(await run("jwt-expiration-risk-checker", { token: ms, now: NOW }))).toContain("exp-millis");
    expect(ids(await run("jwt-excessive-lifetime-detector", { token: FX_TOKENS.HS256, now: NOW, maxLifetime: "10m" }))).toContain(
      "lifetime-long",
    );
    expect(ids(await run("jwt-missing-claims-detector", { token: FX_TOKENS.minimal }))).toEqual(
      expect.arrayContaining(["missing-exp", "missing-aud"]),
    );
  });
  it("cookie checker finds missing attributes and does not echo the value", async () => {
    const r = await run("jwt-cookie-security-checker", { cookie: `Set-Cookie: s=${FX_TOKENS.HS256}; SameSite=None`, now: NOW });
    expect(ids(r)).toEqual(expect.arrayContaining(["cookie-httponly", "cookie-secure", "cookie-samesite-none"]));
    expect(JSON.stringify(r)).not.toContain(FX_TOKENS.HS256.split(".")[2]);
    const good = await run("jwt-cookie-security-checker", { cookie: `__Host-s=abc; Path=/; Secure; HttpOnly; SameSite=Strict` });
    expect(ids(good)).not.toContain("cookie-httponly");
  });
  it("authorization header inspector", async () => {
    const r = await run("jwt-authorization-header-inspector", { headerValue: `Authorization: Bearer  ${FX_TOKENS.HS256} ` });
    expect(ids(r)).toEqual(expect.arrayContaining(["hdr-space", "hdr-trailing"]));
    expect(ids(await run("jwt-authorization-header-inspector", { headerValue: "Basic dXNlcjpwYXNz" }))).toContain("hdr-basic");
  });
  it("storage, issuer, audience", async () => {
    expect(ids(await run("jwt-token-storage-security-checker", { storage: "localStorage", tokenKind: "refresh" }))).toContain(
      "storage-xss",
    );
    expect(ids(await run("jwt-audience-configuration-analyzer", { configured: "*" }))).toContain("aud-wildcard");
    const m = await run("jwt-issuer-configuration-analyzer", { configured: "https://issuer.example.test/", token: FX_TOKENS.HS256 });
    expect(ids(m)).toContain("iss-mismatch");
  });
  it("policy generator is valid and refuses unsafe lifetimes", async () => {
    const r = await run("jwt-security-configuration-generator", { profile: "spa", algorithm: "ES256" });
    expect(JSON.parse(r.policy as string).validation.algorithms.rejectNone).toBe(true);
    await expect(run("jwt-security-configuration-generator", { accessLifetime: "5h" })).rejects.toThrow();
    const y = await run("jwt-security-configuration-generator", { policyFormat: "yaml" });
    const { parse } = await import("yaml");
    expect(parse(y.policy as string).profile).toBe("api");
    await expect(run("jwt-security-configuration-generator", { issuer: "a\nb" })).rejects.toThrow();
  });
  it("best practices checklist scores token and answers", async () => {
    const r = await run("jwt-security-best-practices-checker", {
      token: FX_TOKENS.HS256,
      now: NOW,
      answers: "tls-only: yes\nvalidate-issuer: no",
    });
    expect((r.checklist as Row[]).find((x: Row) => x.id === "validate-issuer")?.status).toBe("fail");
    expect(r.score).toBeGreaterThan(0);
  });
  it("hostile input is rejected cleanly", async () => {
    for (const bad of ["", "a.b", "\u0000", "x".repeat(1_000_001)])
      await expect(run("jwt-security-analyzer", { token: bad })).rejects.toThrow();
    const huge = fake({ alg: "HS256" }, { a: Array.from({ length: 2000 }, (_, i) => `v${i}`) });
    expect(await run("jwt-sensitive-data-detector", { token: huge })).toBeTruthy();
  });
});
