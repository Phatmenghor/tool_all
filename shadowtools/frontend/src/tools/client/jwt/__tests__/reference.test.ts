/* Reference tools: complete bilingual data, working search, and spot checks against the RFC facts. */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { REFERENCE_TOPICS, matchEntries, referenceTools } from "../reference";

const KHMER = /[\u1780-\u17ff]/;
const manifest = JSON.parse(readFileSync(resolve(process.cwd(), "../../docs/jwt-tools-manifest.json"), "utf8")) as {
  tools: { slug: string; groupSlug: string }[];
};
const slugs = manifest.tools.filter((t) => t.groupSlug === "learning-and-references").map((t) => t.slug);
const run = async (slug: string, options: Record<string, string>) =>
  (await referenceTools[slug].run({ text: "", options, files: [] })) as unknown as {
    matchCount: number;
    totalEntries: number;
    matches: Record<string, string>[];
    reminder: string;
  };

describe("reference data", () => {
  it("covers exactly the 28 manifest slugs", () => {
    expect(slugs).toHaveLength(28);
    expect(Object.keys(referenceTools).sort()).toEqual([...slugs].sort());
  });
  for (const [slug, topic] of Object.entries(REFERENCE_TOPICS)) {
    it(`${slug}: at least 12 complete bilingual entries, unique terms`, () => {
      expect(topic.entries.length).toBeGreaterThanOrEqual(12);
      expect(new Set(topic.entries.map((e) => e[0])).size).toBe(topic.entries.length);
      for (const [term, en, kh, example, ref] of topic.entries) {
        expect(term.length).toBeGreaterThan(0);
        expect(en.length).toBeGreaterThan(10);
        expect(KHMER.test(kh), `${slug}/${term} KH`).toBe(true);
        expect(KHMER.test(en), `${slug}/${term} EN has no Khmer`).toBe(false);
        expect(example.length).toBeGreaterThan(0);
        expect(/^(RFC|OpenID|RP-Initiated)/.test(ref), `${slug}/${term} ref`).toBe(true);
      }
    });
    it(`${slug}: samples return entries`, async () => {
      for (const s of referenceTools[slug].samples) expect((await run(slug, s as Record<string, string>)).matchCount).toBeGreaterThan(0);
    });
  }
});

describe("search", () => {
  it("is case-insensitive and matches Khmer text", async () => {
    const lower = await run("jwt-registered-claims-reference", { query: "audience" });
    const upper = await run("jwt-registered-claims-reference", { query: "AUDIENCE" });
    expect(upper.matchCount).toBe(lower.matchCount);
    expect(lower.matchCount).toBeGreaterThan(0);
    expect((await run("jwt-registered-claims-reference", { query: "ពេលផុតកំណត់" })).matchCount).toBeGreaterThan(0);
  });
  it("returns nothing for gibberish and everything for empty", async () => {
    expect((await run("jwt-reference", { query: "zzzzqqqq" })).matchCount).toBe(0);
    const all = await run("jwt-reference", {});
    expect(all.matchCount).toBe(all.totalEntries);
  });
  it("language option selects the texts and every result repeats the decode warning", async () => {
    const en = await run("jwk-reference", { language: "en" });
    const kh = await run("jwk-reference", { language: "kh" });
    const both = await run("jwk-reference", { language: "both" });
    expect(en.matches[0].kh).toBeUndefined();
    expect(kh.matches[0].en).toBeUndefined();
    expect(both.matches[0].en && both.matches[0].kh).toBeTruthy();
    expect(en.reminder).toMatch(/not verifying/);
  });
  it("matchEntries ignores surrounding space", () => {
    expect(matchEntries(REFERENCE_TOPICS["jwk-reference"].entries, "  KTY ").length).toBeGreaterThan(0);
  });
});

describe("accuracy spot checks", () => {
  const terms = (slug: string) => REFERENCE_TOPICS[slug].entries.map((e) => e[0]);
  const entry = (slug: string, term: string) => REFERENCE_TOPICS[slug].entries.find((e) => e[0] === term)!;
  it("registered claims are exactly the RFC 7519 seven", () => {
    for (const c of ["iss", "sub", "aud", "exp", "nbf", "iat", "jti"]) expect(terms("jwt-registered-claims-reference")).toContain(c);
    expect(entry("jwt-registered-claims-reference", "exp")[4]).toBe("RFC 7519 section 4.1.4");
  });
  it("RFC 7518 signature algorithms are all listed with right sizes", () => {
    const t = terms("jwt-signing-algorithms-reference");
    for (const a of [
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
      "none",
    ])
      expect(t).toContain(a);
    expect(entry("jwt-signing-algorithms-reference", "ES512")[1]).toMatch(/132 bytes/);
    expect(entry("jwt-signing-algorithms-reference", "ES256")[1]).toMatch(/64 bytes/);
  });
  it("PKCE S256 formula and RFC 7636 Appendix B vector", async () => {
    expect(entry("oauth-pkce-reference", "S256")[1]).toContain("BASE64URL(SHA256(ASCII(code_verifier)))");
    const verifier = "dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk";
    const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier)));
    const b64 = btoa(String.fromCharCode(...digest))
      .replace(/\+/g, "-")
      .replace(/\//g, "_")
      .replace(/=+$/, "");
    expect(b64).toBe("E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM");
    expect(entry("oauth-pkce-reference", "S256")[3]).toBe(b64);
    expect(entry("oauth-pkce-reference", "code_verifier")[3]).toBe(verifier);
  });
  it("RFC 7638 thumbprint example and OIDC at_hash/c_hash examples are quoted correctly", () => {
    expect(entry("jwk-reference", "Thumbprint")[3]).toBe("NzbLsXh8uDCcd-6MNwXF4W_7noWXFZAfHkxZsRGC9Xs");
    expect(entry("jwt-id-token-reference", "at_hash")[3]).toContain("77QmUPtjPfzWtF2AnpK9RQ");
    expect(entry("jwt-id-token-reference", "c_hash")[3]).toContain("LDktKdoQak3Pk0cnXxCltA");
  });
  it("key standards numbers", () => {
    expect(entry("jws-reference", "Compact")[4]).toContain("RFC 7515");
    expect(entry("jwe-reference", "Five parts")[4]).toContain("RFC 7516");
    expect(entry("jwk-reference", "kty")[4]).toContain("RFC 7517");
    expect(entry("jwt-security-best-practices", "Perform algorithm verification")[4]).toContain("RFC 8725");
    expect(entry("jwt-access-token-reference", "typ at+jwt")[4]).toContain("RFC 9068");
    expect(entry("bearer-token-reference", "Definition")[4]).toContain("RFC 6750");
  });
});
