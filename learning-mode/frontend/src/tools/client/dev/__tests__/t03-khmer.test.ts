/* Khmer mode for the Developer Tools: notes, warnings, labels, descriptions and messages are Khmer; English is unchanged. */
import { afterEach, describe, expect, it } from "vitest";
import { loadCategoryEngines } from "@/tools/client";
import { TextOut } from "@/tools/client/shared/report";

const KHMER = /[\u1780-\u17ff]/;
const setLang = (l: string) => document.documentElement.setAttribute("lang", l);
const go = async (slug: string, options: Record<string, unknown>) => {
  const eng = await loadCategoryEngines("developer-tools");
  return (await eng[slug]({ options, text: options.input as string, files: [] } as never)) as TextOut;
};
const fail = async (slug: string, options: Record<string, unknown>) => {
  try {
    await go(slug, options);
  } catch (e) {
    return (e as Error).message;
  }
  throw new Error("expected an error");
};
afterEach(() => setLang("en"));

describe("developer tools in Khmer", () => {
  it("cron description, run days and the empty note are Khmer", async () => {
    setLang("km");
    const r = JSON.parse((await go("cron-expression-parser", { input: "*/15 9-17 * 1,6 1-5", startFrom: "2026-01-05T08:00:00Z" })).text);
    expect(r.description).toMatch(KHMER);
    expect(r.description).not.toMatch(/Every|At |between|weekdays|in January/);
    expect(r.nextRuns[0]).toMatch(KHMER);
    expect(r.nextRuns[0]).not.toMatch(/\(Mon\)/);
    const none = JSON.parse((await go("cron-expression-parser", { input: "0 0 30 2 *", startFrom: "2026-01-05T08:00:00Z" })).text);
    expect(none.note).toMatch(KHMER);
    setLang("en");
    const en = JSON.parse((await go("cron-expression-parser", { input: "*/15 9-17 * 1,6 1-5", startFrom: "2026-01-05T08:00:00Z" })).text);
    expect(en.description).toBe("Every 15 minutes, between 09:00 and 17:59 in January, June on weekdays (Monday to Friday)");
    expect(en.nextRuns[0]).toBe("2026-01-05 09:00:00 UTC (Mon)");
  });
  it("paste-first messages carry a Khmer label", async () => {
    setLang("km");
    const m = await fail("cron-expression-parser", { input: "" });
    expect(m).toMatch(KHMER);
    expect(m).not.toContain("a cron expression");
    setLang("en");
    expect(await fail("cron-expression-parser", { input: "" })).toContain("a cron expression");
  });
  it("Base64 errors are Khmer", async () => {
    setLang("km");
    for (const bad of ["!!!", "ab=c", "abcde"]) expect(await fail("base64-decoder", { input: bad }), bad).not.toContain("not valid Base64");
    expect(await fail("base64-decoder", { input: "!!!" })).toMatch(KHMER);
    setLang("en");
    expect(await fail("base64-decoder", { input: "!!!" })).toBe("This is not valid Base64: unexpected character '!'.");
  });
  it("timestamp wording and weekday are Khmer", async () => {
    setLang("km");
    const r = JSON.parse((await go("unix-timestamp-converter", { input: "1700000000" })).text);
    expect(r.interpretedAs).toMatch(KHMER);
    expect(r.dayOfWeek).toBe("ថ្ងៃអង្គារ");
    const d = JSON.parse((await go("unix-timestamp-converter", { input: "2026-01-31 08:30:00" })).text);
    expect(d.interpretedAs).toMatch(KHMER);
    expect(d.interpretedAs).not.toContain("because");
    setLang("en");
    const e = JSON.parse((await go("unix-timestamp-converter", { input: "1700000000" })).text);
    expect(e.interpretedAs).toBe("Unix timestamp in seconds");
    expect(e.dayOfWeek).toBe("Tuesday");
  });
  it("notes and warnings of counter, regex, hash and uuid are Khmer", async () => {
    setLang("km");
    expect(JSON.parse((await go("word-char-byte-counter", { input: "a b" })).text).note).toMatch(KHMER);
    expect((await go("hash-generator", { input: "a", algorithm: "md5" })).meta.warning).toMatch(KHMER);
    expect((await go("uuid-generator", { version: "v5", name: "x" })).meta.note).toMatch(KHMER);
    setLang("en");
    expect(JSON.parse((await go("word-char-byte-counter", { input: "a b" })).text).note).toMatch(/^Words are counted between spaces/);
    expect((await go("hash-generator", { input: "a", algorithm: "md5" })).meta.warning).toBe(
      "MD5 is not safe for passwords or signatures; use SHA-256 or better.",
    );
  });
});
