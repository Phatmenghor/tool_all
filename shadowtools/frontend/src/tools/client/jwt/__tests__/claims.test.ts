/* Claims and token management tools: vectors, round trips, simulators and hostile input. */
import { describe, expect, it } from "vitest";
import * as jose from "jose";
import { b64uDecode } from "../core/bytes";
import { FX_HS_SECRET, FX_KEYS, FX_NOW, FX_TOKENS } from "../core/fixtures";
import { parseCompact, verifyCompact } from "../core/jwt";
import { halfHash } from "../core/token-build";
import { claimsTools, uuidV7 } from "../tools/claims";

const NOW = String(FX_NOW + 600);
// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function run(slug: string, options: Record<string, unknown>): Promise<any> {
  return claimsTools[slug].run({ text: "", options, files: [] });
}

describe("OIDC hashes (OIDC Core appendix A.3 values)", () => {
  it("at_hash and c_hash", async () => {
    expect(await halfHash("RS256", "jHkWEdUXMU1BwAsC4vtUsZwnNvTIxEl0z9K3vx5KF0Y")).toBe("77QmUPtjPfzWtF2AnpK9RQ");
    expect(await halfHash("RS256", "Qcb0Orv1zh30vL1MPRsbm-diHiMwcLyZvn1arpZv-Jxf_11jnpEX3Tgfvk")).toBe("LDktKdoQak3Pk0cnXxCltA");
  });
  it("uses the hash that fits the algorithm (HS384 -> 24 bytes)", async () => {
    expect(b64uDecode(await halfHash("HS384", "x")).length).toBe(24);
    expect(b64uDecode(await halfHash("ES512", "x")).length).toBe(32);
  });
});

describe("token generators produce verifiable tokens", () => {
  it("ID token: required claims, at_hash, signature verifies against the public demo key", async () => {
    const r = await run("jwt-id-token-generator", {
      algorithm: "RS256",
      nonce: "n1",
      accessToken: "jHkWEdUXMU1BwAsC4vtUsZwnNvTIxEl0z9K3vx5KF0Y",
      now: String(FX_NOW),
    });
    expect(r.requiredClaimsPresent).toBe(true);
    expect(r.payload.at_hash).toBe("77QmUPtjPfzWtF2AnpK9RQ");
    const v = await verifyCompact(parseCompact(r.token), { keyText: JSON.stringify(FX_KEYS.rsa.publicJwk) });
    expect(v.verified).toBe(true);
    expect(r.warnings.join(" ")).toContain("demo key");
  });
  it("access token: RFC 9068 typ and cross-check with jose", async () => {
    const r = await run("jwt-access-token-generator", { algorithm: "HS256", jti: "j1", now: String(FX_NOW) });
    expect(r.header.typ).toBe("at+jwt");
    expect(r.payload.client_id).toBe("web-app");
    const v = await jose.jwtVerify(r.token, { kty: "oct", k: Buffer.from(FX_HS_SECRET).toString("base64url") } as never, {
      currentDate: new Date((FX_NOW + 5) * 1000),
      algorithms: ["HS256"],
      audience: "https://api.example.test",
      issuer: "https://issuer.example.test",
      typ: "at+jwt",
    });
    expect(v.payload.sub).toBe("user-1234");
  });
  it("custom key is used and the demo warning disappears", async () => {
    const r = await run("jwt-access-token-generator", { algorithm: "HS256", key: "x".repeat(40), now: String(FX_NOW) });
    expect(r.usedDemoKey).toBe(false);
    expect(r.warnings.join(" ")).not.toContain("demo key");
    const short = await run("jwt-access-token-generator", { algorithm: "HS256", key: "short", now: String(FX_NOW) });
    expect(short.warnings.join(" ")).toContain("shorter than 32");
  });
  it("a public-only key cannot sign", async () => {
    await expect(run("jwt-access-token-generator", { algorithm: "RS256", key: JSON.stringify(FX_KEYS.rsa.publicJwk) })).rejects.toThrow();
  });
  it("token pair shares the family and has OAuth response shape", async () => {
    const r = await run("jwt-token-pair-generator", { refreshKind: "jwt", family: "fam-1", jti: "j", now: String(FX_NOW) });
    expect(r.response.token_type).toBe("Bearer");
    expect(r.response.expires_in).toBe(900);
    expect(parseCompact(r.response.refresh_token).payload).toMatchObject({ fam: "fam-1", use: "refresh" });
  });
  it("opaque refresh token has 256 bits and a SHA-256 storage value", async () => {
    const r = await run("jwt-refresh-token-generator", { refreshKind: "opaque", now: String(FX_NOW) });
    expect(b64uDecode(r.token).length).toBe(32);
    const d = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(r.token)));
    expect(Buffer.from(d).toString("base64url")).toBe(r.storeOnServer.sha256Base64url);
  });
});

describe("ids", () => {
  it("uuid v4 and v7 shape, v7 sorts by time", async () => {
    const a = (await run("jwt-token-id-generator", { idFormat: "uuidv4", count: 5 })).ids as string[];
    for (const id of a) expect(id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    expect(new Set(a).size).toBe(5);
    const x = uuidV7(1_700_000_000_000);
    const y = uuidV7(1_700_000_001_000);
    expect(x).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    expect(x.slice(0, 13) < y.slice(0, 13)).toBe(true);
  });
  it("hex and base64url length and limits", async () => {
    expect((await run("jwt-token-id-generator", { idFormat: "hex", count: 1, bytes: 16 })).ids[0]).toHaveLength(32);
    await expect(run("jwt-token-id-generator", { count: 51 })).rejects.toThrow();
    await expect(run("jwt-token-id-generator", { bytes: 4 })).rejects.toThrow();
  });
});

describe("time calculators", () => {
  it("timestamp converter detects milliseconds and ISO", async () => {
    const r = await run("jwt-timestamp-converter", { value: "1900003600\n1900003600000\n2030-03-17T18:46:40Z\nnot-a-time", now: NOW });
    expect(r.results[0].interpretedAs).toBe("seconds");
    expect(r.results[1].interpretedAs).toBe("milliseconds");
    expect(r.results[1].warning).toContain("1900003600");
    expect(r.results[1].utc).toBe("2030-03-17T18:46:40Z");
    expect(r.results[2].seconds).toBe(1900003600);
    expect(r.results[3].error).toBeTruthy();
  });
  it("expiration and remaining lifetime", async () => {
    const e = await run("jwt-expiration-calculator", { issuedAt: String(FX_NOW), expiresIn: "1h", now: NOW });
    expect(e.exp.epoch).toBe(FX_NOW + 3600);
    expect(e.exp.milliseconds).toBe((FX_NOW + 3600) * 1000);
    const r = await run("jwt-remaining-lifetime-calculator", { token: FX_TOKENS.HS256, now: NOW });
    expect(r.state).toBe("valid");
    expect(r.remaining.seconds).toBe(3000);
    expect(r.percentUsed).toBeCloseTo(16.7, 1);
    expect((await run("jwt-remaining-lifetime-calculator", { token: FX_TOKENS.HS256, now: String(FX_NOW + 3601) })).state).toBe("expired");
    expect(
      (await run("jwt-remaining-lifetime-calculator", { token: FX_TOKENS.HS256, now: String(FX_NOW + 3630), clockSkew: 60 })).state,
    ).toBe("expired-within-skew");
  });
  it("iat in the future is flagged, nbf activates with skew", async () => {
    expect((await run("jwt-issued-at-calculator", { issuedAt: String(FX_NOW + 9000), now: NOW })).inFuture).toBe(true);
    const n = await run("jwt-not-before-calculator", { nbfTime: String(FX_NOW + 630), now: NOW, clockSkew: 60 });
    expect(n.active).toBe(false);
    expect(n.activeAcceptedWithSkew).toBe(true);
  });
  it("lifetime rating", async () => {
    expect((await run("jwt-token-lifetime-calculator", { token: FX_TOKENS.HS256, now: NOW })).rating).toBe("ok");
    expect((await run("jwt-token-lifetime-calculator", { token: '{"iat":1900000000,"exp":1900086400}', now: NOW })).rating).toBe(
      "too long",
    );
    expect((await run("jwt-token-lifetime-calculator", { token: FX_TOKENS.HS256, kind: "refresh", now: NOW })).rating).toBe("ok");
    expect((await run("jwt-token-lifetime-calculator", { token: FX_TOKENS.minimal, now: NOW })).rating).toBe("unlimited");
  });
});

describe("claim tools", () => {
  it("generator computes exp after iat and flags secrets and PII", async () => {
    const r = await run("jwt-claims-generator", {
      expiresIn: "15m",
      notBefore: "30s",
      extra: '{"password":"x","email":"a@b.test"}',
      now: String(FX_NOW),
    });
    expect(r.claims.exp - r.claims.iat).toBe(900);
    expect(r.claims.nbf - r.claims.iat).toBe(30);
    expect(r.warnings.join(" ")).toContain("looks like a secret");
    expect(r.warnings.join(" ")).toContain("personal data");
  });
  it("editor reports changes and warns that the signature no longer covers the token", async () => {
    const r = await run("jwt-claims-editor", { claims: FX_TOKENS.HS256, set: '{"aud":"x"}', remove: "scope" });
    expect(r.changes).toEqual({ added: [], changed: ["aud"], removed: ["scope"] });
    expect(r.verification.performed).toBe(false);
    expect(r.signatureNote).toContain("signed again");
  });
  it("custom claims: registered names rejected, namespacing applied, prototype names blocked", async () => {
    const r = await run("jwt-custom-claims-generator", {
      claimLines: "iss=evil\ntenant=acme\nemail=a@b.test\n__proto__=1\nbad name=2\nhttps://x.test/a=1",
    });
    expect(r.rejected.map((x: { line: string }) => x.line)).toEqual(expect.arrayContaining(["iss", "__proto__"]));
    expect(r.claims["https://example.test/claims/tenant"]).toBe("acme");
    expect(r.claims.email).toBe("a@b.test");
    expect(Object.keys(r.claims)).not.toContain("iss");
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
  });
  it("inspector finds type problems and millisecond times", async () => {
    const r = await run("jwt-registered-claims-inspector", { token: '{"iss":1,"aud":["a",2],"exp":1900003600000}', now: NOW });
    expect(r.typeProblems).toEqual(expect.arrayContaining(["iss", "aud", "exp"]));
    expect(r.registered.find((x: { claim: string }) => x.claim === "exp").millisecondsSuspected).toBe(true);
  });
  it("comparison and extractor", async () => {
    const c = await run("jwt-claims-comparison", { token: FX_TOKENS.HS256, token2: FX_TOKENS.expired, ignore: "iat,nbf,exp" });
    expect(c.identical).toBe(true);
    expect(
      (await run("jwt-claims-comparison", { token: FX_TOKENS.HS256, token2: FX_TOKENS.expired })).claims.changed.map(
        (x: { claim: string }) => x.claim,
      ),
    ).toEqual(["iat", "nbf", "exp"]);
    const x = await run("jwt-claims-extractor", {
      token: '{"a":{"b":[{"c":1}]},"__proto__x":1}',
      paths: "a.b[0].c\na.z\nconstructor.name\n__proto__.y",
    });
    expect(x.values).toEqual({ "a.b[0].c": 1 });
    expect(x.missing).toEqual(["a.z", "constructor.name", "__proto__.y"]);
  });
});

describe("lifecycle simulators", () => {
  const base = { now: String(FX_NOW) };
  it("rotation with reuse detection revokes the whole family", async () => {
    const r = await run("jwt-token-rotation-simulator", { ...base, script: "login\nrefresh\ncall\nreplay-refresh\ncall\nrefresh" });
    const t = r.timeline as { command: string; outcome: string; detail: string }[];
    expect(t.find((e) => e.command === "replay-refresh")!.detail).toContain("reuse detected");
    expect(t[4].outcome).toBe("rejected"); // the legitimate access token dies with the family
    expect(t[5].outcome).toBe("rejected");
  });
  it("without reuse detection the replayed token is accepted (and says so)", async () => {
    const r = await run("jwt-token-rotation-simulator", { ...base, reuseDetection: false, script: "login\nrefresh\nreplay-refresh\ncall" });
    const e = r.timeline.find((x: { command: string }) => x.command === "replay-refresh");
    expect(e.outcome).toBe("ok");
    expect(e.detail).toContain("insecure");
  });
  it("access tokens expire and refresh tokens expire", async () => {
    const r = await run("jwt-session-lifecycle-simulator", { ...base, script: "login\nwait 16m\ncall\nrefresh\ncall\nwait 8d\nrefresh" });
    const t = r.timeline as { outcome: string; detail: string }[];
    expect(t[2].detail).toContain("Expired");
    expect(t[4].outcome).toBe("ok");
    expect(t[6].detail).toContain("refresh token expired");
  });
  it("revocation list blocks one jti but not the refreshed token", async () => {
    const r = await run("jwt-token-revocation-simulator", { ...base, script: "login\nrevoke-access\ncall\nrefresh\ncall\ncall-old" });
    const t = r.timeline as { outcome: string; detail: string }[];
    expect(t[2].detail).toContain("revocation list");
    expect(t[4].outcome).toBe("ok");
    expect(t[5].detail).toContain("revocation list");
  });
  it("is deterministic per seed and differs across seeds", async () => {
    const a = JSON.stringify(await run("jwt-token-refresh-simulator", { ...base }));
    expect(JSON.stringify(await run("jwt-token-refresh-simulator", { ...base }))).toBe(a);
    expect(JSON.stringify(await run("jwt-token-refresh-simulator", { ...base, seed: "other" }))).not.toBe(a);
  });
  it("never leaks the demo secret and states its isolation", async () => {
    const r = await run("jwt-session-lifecycle-simulator", base);
    expect(JSON.stringify(r)).not.toContain(FX_HS_SECRET);
    expect(r.isolation).toContain("Nothing is sent over the network");
  });
  it("rejects hostile scripts", async () => {
    await expect(run("jwt-token-refresh-simulator", { script: "drop table" })).rejects.toThrow();
    await expect(run("jwt-token-refresh-simulator", { script: "wait forever" })).rejects.toThrow();
    await expect(run("jwt-token-refresh-simulator", { script: Array(61).fill("call").join("\n") })).rejects.toThrow();
    await expect(run("jwt-token-refresh-simulator", { script: "wait 99999d" })).rejects.toThrow();
  });
});

describe("hostile input", () => {
  it("rejects huge, NUL and malformed input without crashing", async () => {
    await expect(run("jwt-claims-editor", { claims: "x".repeat(300_000) })).rejects.toThrow();
    await expect(run("jwt-claims-editor", { claims: "[1,2]" })).rejects.toThrow();
    await expect(run("jwt-remaining-lifetime-calculator", { token: "not.a.token" })).rejects.toThrow();
    await expect(run("jwt-remaining-lifetime-calculator", { token: "a\u0000b" })).rejects.toThrow();
    await expect(run("jwt-expiration-calculator", { expiresIn: "-5m", issuedAt: "x" })).rejects.toThrow();
    await expect(run("jwt-token-lifetime-calculator", { token: FX_TOKENS.HS256, kind: "bogus" })).rejects.toThrow();
  });
  it("duplicate JSON members are reported", async () => {
    const r = await run("jwt-claims-editor", { claims: '{"sub":"a","sub":"b"}' });
    expect(r.warnings.join(" ")).toContain("Duplicate member");
  });
});
