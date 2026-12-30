/* Khmer pages translate the fixed notes, warnings, checklists and verdict words of the URL tools; English stays byte-identical. */
import { afterEach, describe, expect, it, vi } from "vitest";
import { TextOut } from "../../shared/report";
import { URL_ENGINES } from "../index";
import { khString, localizeUrlResult } from "../core/kh-lines";

const KHMER = /[ក-៿]/;
const setLang = (lang: string) => vi.stubGlobal("document", { documentElement: { lang } });
const run = async (slug: string, input: string, options: Record<string, unknown> = {}) =>
  URL_ENGINES[slug]({ options, text: input } as never);
afterEach(() => vi.unstubAllGlobals());

describe("URL tools in Khmer", () => {
  it("url-analyzer: notes are Khmer, URL and codes stay", async () => {
    const url = "http://user:pw@127.0.0.1:8080/A/b_c?sid=1";
    setLang("en");
    const en = JSON.stringify(await run("url-analyzer", url));
    expect(en).toContain("Plain HTTP: content can be read or changed on the way. Prefer https.");
    setLang("km");
    const km = JSON.stringify(await run("url-analyzer", url));
    expect(km).toMatch(KHMER);
    expect(km).not.toContain("Plain HTTP: content");
    expect(km).not.toContain("Credentials are part of the URL");
    expect(km).toContain("127.0.0.1:8080");
    expect(km).not.toContain("Non-default port");
    expect(km).not.toContain("Secret-looking");
  });

  it("url-security-checklist-generator: every item is Khmer, the check box stays", async () => {
    setLang("km");
    const r = (await run("url-security-checklist-generator", "")) as TextOut;
    const items = r.text.split("\n").filter((l) => l.startsWith("- [ ]"));
    expect(items.length).toBeGreaterThan(8);
    for (const l of items) expect(l).toMatch(KHMER);
    expect(r.text).not.toMatch(/Never put passwords/);
  });

  it("verdict words are translated only in verdict fields, never in user data", () => {
    setLang("km");
    const out = localizeUrlResult({ severity: "high", decision: "blocked", result: "yes", value: "high", input: "no" });
    expect(out.severity).toMatch(KHMER);
    expect(out.decision).toMatch(KHMER);
    expect(out.result).toMatch(KHMER);
    expect(out.value).toBe("high");
    expect(out.input).toBe("no");
  });

  it("sentence patterns keep the quoted values", () => {
    expect(khString('The brand name "paypal" appears in the host but the registrable domain is "secure-paypal.com"')).toContain(
      '"secure-paypal.com"',
    );
    expect(khString("hyphens: Underscores join words: use hyphens")).toMatch(/^hyphens: .*[ក-៿]/);
    expect(khString("https://example.com/: not checked")).toMatch(/^https:\/\/example\.com\/: [ក-៿]/);
    expect(khString("something unknown stays")).toBe("something unknown stays");
  });

  it("English results are not touched", async () => {
    setLang("en");
    const r = (await run("url-security-checklist-generator", "")) as TextOut;
    expect(r.text).toContain("- [ ] Never put passwords, tokens or personal data in URLs; they leak into logs, history and referrers.");
    expect(KHMER.test(r.text)).toBe(false);
  });
});
