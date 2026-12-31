/* Security guards of the Nginx engine: raw-argument injection gate, ReDoS refusal and input caps. */
import { describe, expect, it } from "vitest";
import { assertSafeRaw, mkDirective, mkArg } from "../parser";
import { compileNginxRegex, looksCatastrophic, MAX_REGEX_CHARS } from "../tools/testers";
import { NGINX_ENGINES } from "../index";

describe("assertSafeRaw (generated directive text)", () => {
  it.each(["x; evil on;", "a}", "a{", "a\nb", "a\r\nb", 'x"; evil; "', "a #c", "x\0", '"unclosed', '"ab"c'])("rejects %j", (v) => {
    expect(() => assertSafeRaw(v)).toThrow();
  });
  it.each([
    "example.com",
    "$host",
    "${host}",
    '"a b; c"',
    "'h3=\":443\"; ma=86400'",
    "~*",
    '"")',
    "10r/s",
    "a#b",
    "$scheme://$host$request_uri",
  ])("accepts %j", (v) => {
    expect(assertSafeRaw(v)).toBe(v);
  });
  it("mkDirective checks the name and every raw argument", () => {
    expect(() => mkDirective("listen", ["80; evil on"])).toThrow();
    expect(() => mkDirective("a b", [])).toThrow();
    expect(() => mkDirective("evil;", [])).toThrow();
    expect(mkDirective("server_name", ["example.com"]).args[0]!.raw).toBe("example.com");
  });
  it("mkArg escapes backslashes and quotes so a value cannot close its own quote", () => {
    expect(mkArg('a\\"b c').raw).toBe('"a\\\\\\"b c"');
    expect(mkArg('say "hi" ').raw).toBe("'say \"hi\" '");
    expect(mkArg("tail\\ x").raw).toBe('"tail\\\\ x"');
  });
});

describe("ReDoS guard of the regex testers", () => {
  it.each(["(a+)+$", "^(.*)*$", "(\\w+\\s?)*", "((a+))+", "(x+x+)+y", "(a*){2,}", "^(\\d+)+$"])("refuses %s", (p) => {
    expect(looksCatastrophic(p)).toBe(true);
    expect(() => compileNginxRegex(p, false)).toThrow(/ReDoS/);
  });
  it.each(["^/user/(?<id>[0-9]+)/(.*)$", "\\.(jpg|png|gif)$", "^(/api)/v[0-9]+/(.*)$", "^/(a|b)/", "[(+*)]+", "\\(a+\\)+", "^(a{1,3})+$"])(
    "accepts %s",
    (p) => {
      expect(looksCatastrophic(p)).toBe(false);
      expect(() => compileNginxRegex(p, false)).not.toThrow();
    },
  );
  it("caps the pattern length", () => {
    expect(() => compileNginxRegex("a".repeat(MAX_REGEX_CHARS + 1), false)).toThrow(/longer/);
  });
  it("the regex tester tool refuses a catastrophic pattern quickly instead of hanging", async () => {
    const t = Date.now();
    expect(() => NGINX_ENGINES["nginx-regex-tester"]({ text: "", options: { pattern: "^(a+)+$", samples: `${"a".repeat(40)}!` } })).toThrow(
      /ReDoS/,
    );
    expect(Date.now() - t).toBeLessThan(1000);
  });
  it("caps the length of every test string", async () => {
    const r = await NGINX_ENGINES["nginx-regex-tester"]({ text: "", options: { pattern: "^a+$", samples: "a".repeat(150_000) } });
    expect(String((r as { text: string }).text).length).toBeLessThan(10_000);
  });
});

describe("CSV export neutralises spreadsheet formulas", () => {
  it.each(['=HYPERLINK("http://evil")', "+1+1", "-2+3", "@SUM(A1)", "\t=1", "\r=1"])("prefixes %j", async (v) => {
    const { toCsv } = await import("../report");
    const out = toCsv([{ a: v }], ["a"])
      .split("\n")
      .slice(1)
      .join("\n");
    expect(out.replace(/^"/, "").startsWith("'")).toBe(true);
  });
});
