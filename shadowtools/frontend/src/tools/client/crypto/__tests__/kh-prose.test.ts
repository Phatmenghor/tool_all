/* Khmer mode: fixed English notes, warnings and verdicts in crypto reports are translated; English mode is unchanged. */
import { afterEach, describe, expect, it } from "vitest";
import { CRYPTO_TOOLS } from "..";
import { khProse, khReport } from "../core/kh-prose";
import samples from "../samples/samples.json";

const KHMER = /[\u1780-\u17ff]/;
const lang = (l: string) => (document.documentElement.lang = l);
const run = (slug: string, i = 0) => {
  const s = (samples as Record<string, { input?: string; options: Record<string, unknown> }[]>)[slug][i];
  return CRYPTO_TOOLS[slug].run({ text: s.input ?? "", options: { ...s.options }, files: [] }) as Promise<Record<string, unknown>>;
};
afterEach(() => lang("en"));

describe("crypto Khmer prose", () => {
  it("weak-algorithm warning is Khmer in km and unchanged in en", async () => {
    lang("en");
    const en = await run("md5-hash-generator");
    expect(en.warning).toMatch(/^Broken or obsolete/);
    lang("km");
    const km = await run("md5-hash-generator");
    expect(String(km.warning)).toMatch(KHMER);
    expect(km.digest ?? km.hash ?? km.result).toEqual(en.digest ?? en.hash ?? en.result);
  });
  it("legacy warning, notes and usage text are Khmer; digests are untouched", async () => {
    lang("km");
    const sha1 = await run("sha-1-hash-generator");
    expect(String(sha1.warning)).toMatch(KHMER);
    expect(JSON.stringify(sha1)).toContain("2fd4e1c67a2d28fced849ee1bb76e7391b93eb12");
    for (const slug of ["salt-generator", "csrf-token-generator", "cryptographic-randomness-analyzer"]) {
      const r = await run(slug);
      const text = Object.values(r).filter((v): v is string => typeof v === "string" && /[a-z ]{20,}/.test(v) && !/^[0-9a-f]+$/i.test(v));
      for (const t of text.filter((v) => /^[A-Z]/.test(v) && v.includes(" "))) expect(t, slug).toMatch(KHMER);
    }
  });
  it("unknown strings, user data and English mode pass through", () => {
    lang("km");
    expect(khProse("The quick brown fox jumps over the lazy dog")).toBe("The quick brown fox jumps over the lazy dog");
    expect(khReport({ a: ["SHA-256", "Chain of trust"] })).toEqual({ a: ["SHA-256", "ខ្សែសង្វាក់នៃការទុកចិត្ត"] });
    expect(khProse("valid for another 50m")).toMatch(/50m$/);
    lang("en");
    expect(khReport({ a: "Chain of trust" })).toEqual({ a: "Chain of trust" });
  });
});
