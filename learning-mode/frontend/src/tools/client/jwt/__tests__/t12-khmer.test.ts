/* Khmer mode for the JWT family: the fixed sentences of every JSON report are Khmer; English output is unchanged. */
import { afterEach, describe, expect, it } from "vitest";
import { JWT_TOOLS } from "../index";
import { TextOut } from "../../shared/report";

const KHMER = /[\u1780-\u17ff]/;
const setLang = (l: string) => document.documentElement.setAttribute("lang", l);
const defaults = (slug: string) =>
  Object.fromEntries(JWT_TOOLS[slug].options.filter((o) => o.default !== undefined).map((o) => [o.name, o.default]));
const run = async (slug: string, i = 0): Promise<unknown> => {
  const t = JWT_TOOLS[slug];
  const r = await t.run({ options: { ...defaults(slug), ...t.samples[i] }, text: "", files: [] } as never);
  return r instanceof TextOut ? (r.mime === "application/json" ? JSON.parse(r.text) : r.text) : r;
};
const sentences = (v: unknown, out: string[] = []): string[] => {
  if (typeof v === "string") out.push(v);
  else if (Array.isArray(v)) v.forEach((x) => sentences(x, out));
  else if (v && typeof v === "object") Object.values(v).forEach((x) => sentences(x, out));
  return out;
};
afterEach(() => setLang("en"));

describe("JWT tools in Khmer", () => {
  it("decode-only notice, claim checks and findings are Khmer", async () => {
    setLang("km");
    const dec = JSON.stringify(await run("jwt-decoder"));
    expect(dec).toMatch(KHMER);
    expect(dec).not.toMatch(/was NOT verified|Never trust/);
    const text = sentences(await run("jwt-decoder", 0)).join("\n");
    expect(text).not.toMatch(/\b\d+m ago\b/);
  });
  it("no widely shared English sentence survives in any JSON report", async () => {
    setLang("km");
    const bad =
      /NOT verified|NOT validated|Never trust|Never accept|Prefer ES|is a shared-secret MAC|Without (iss|aud)|Add (iss|aud|a unique jti)|Simulation only|Nothing was decrypted|no expected value was given|has passed\.|Valid for another|Expired .* ago|Generated with the browser|Live long/;
    const hits: string[] = [];
    for (const slug of Object.keys(JWT_TOOLS).filter((k) => JWT_TOOLS[k].family !== "reference")) {
      for (const i of [0, 1]) {
        for (const s of sentences(await run(slug, i)))
          if (!KHMER.test(s) && bad.test(s) && s.length < 400 && !/^\s*[{[]|[;{}]\s*$/.test(s)) hits.push(`${slug}: ${s.slice(0, 80)}`);
      }
    }
    expect(hits).toEqual([]);
  });
  it("the plain-text token viewer is Khmer", async () => {
    setLang("km");
    const t = String(await run("jwt-token-viewer"));
    expect(t).toMatch(KHMER);
    expect(t).not.toMatch(/NOT VERIFIED|^Algorithm:|^TIMES|ago\)/m);
  });
  it("localizes configuration comments and preserves the comment marker", async () => {
    const slug = "spring-boot-jwt-configuration-generator";
    setLang("km");
    expect(await run(slug)).toContain("# Spring Boot resource server។ គ្មានសម្ងាត់រក្សាទុកទីនេះទេ។");
    setLang("en");
    expect(await run(slug)).toContain("# Spring Boot resource server. No secret is stored here.");
  });
  it("English output is unchanged", async () => {
    setLang("en");
    const dec = JSON.stringify(await run("jwt-decoder"));
    expect(dec).toContain("Decoded only. The signature was NOT verified");
    expect(dec).toContain("10m ago");
    expect(dec).not.toMatch(KHMER);
    const t = String(await run("jwt-token-viewer"));
    expect(
      t.startsWith(
        "NOT VERIFIED: decoded only. The signature and claims were not checked.\n\nAlgorithm: HS256\nSignature: 32 bytes\n\nHEADER",
      ),
    ).toBe(true);
    expect(t).toContain("TIMES\n  iat: 2030-03-17T17:46:40Z (10m ago)");
  });
});
