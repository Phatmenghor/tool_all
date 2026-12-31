/* Agent B tests: SEO, UTM, extraction/bulk and domain tools, including hostile inputs. */
import { describe, expect, it } from "vitest";
import { check, parseRobots } from "../core/b-robots";
import { checkHreflang } from "../tools/seo-sitemap";
import { checkDomain, hostOf } from "../tools/domain";
import { toEngine, type UrlTool } from "../core/spec";
import { seoTools } from "../tools/seo";
import { utmTools } from "../tools/utm";
import { extractTools } from "../tools/extract";
import { domainTools } from "../tools/domain";

type Json = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const all: Record<string, UrlTool> = { ...seoTools, ...utmTools, ...extractTools, ...domainTools };
const run = async (slug: string, input: string, options: Record<string, unknown> = {}): Promise<Json> => {
  const t = all[slug];
  if (!t) throw new Error(`missing ${slug}`);
  return (await toEngine(t)({ text: input, options: { input, ...options } })) as Json;
};
const lines = (r: Json): string[] => String(r.text).split("\n").filter(Boolean);

describe("tool counts", () => {
  it("implements every manifest tool of agent B (seo 23, utm 23, extract 35, domain 13)", () => {
    expect(Object.keys(seoTools).length).toBe(23);
    expect(Object.keys(utmTools).length).toBe(23);
    expect(Object.keys(extractTools).length).toBe(35);
    expect(Object.keys(domainTools).length).toBe(13);
  });
});

describe("robots.txt (RFC 9309)", () => {
  const rules = parseRobots("User-agent: *\nDisallow: /fish\nAllow: /fish/open\nDisallow: /*.php$\nDisallow: /tmp*/x\n");
  const ok = (p: string) => check(rules, "Googlebot", p).allowed;
  it("matches prefixes, wildcards and end anchors", () => {
    expect(ok("/fish")).toBe(false);
    expect(ok("/fish.html")).toBe(false);
    expect(ok("/Fish")).toBe(true);
    expect(ok("/a/index.php")).toBe(false);
    expect(ok("/a/index.php?x=1")).toBe(true);
    expect(ok("/tmp123/x")).toBe(false);
  });
  it("longest match wins and Allow wins a tie; robots.txt itself is allowed", () => {
    expect(ok("/fish/open")).toBe(true);
    const tie = parseRobots("User-agent: *\nDisallow: /a\nAllow: /a\n");
    expect(check(tie, "x", "/a").allowed).toBe(true);
    expect(ok("/robots.txt")).toBe(true);
  });
  it("survives a pathological wildcard pattern quickly", () => {
    const evil = parseRobots(`User-agent: *\nDisallow: /${"*a".repeat(2000)}b\n`);
    const t = Date.now();
    check(evil, "x", `/${"a".repeat(5000)}`);
    expect(Date.now() - t).toBeLessThan(2000);
  });
});

describe("SEO", () => {
  it("builds an SEO slug without stop words and diacritics", async () => {
    const r = await run("seo-slug-generator", "The Best Café Guide for 2026!", { removeStopwords: true });
    expect(JSON.stringify(r)).toMatch(/best-cafe-guide-2026/);
  });
  it("validates hreflang codes", () => {
    expect(checkHreflang("en-US")).toEqual([]);
    expect(checkHreflang("x-default")).toEqual([]);
    expect(checkHreflang("english").length).toBeGreaterThan(0);
  });
  it("extracts canonical tags from HTML without running scripts", async () => {
    const r = await run(
      "canonical-tag-extractor",
      '<link rel="canonical" href="https://example.com/a"><script>throw new Error("x")</script>',
    );
    expect(JSON.stringify(r)).toContain("https://example.com/a");
  });
  it("reads a sitemap with the SEO extractor", async () => {
    const r = await run(
      "sitemap-url-extractor",
      '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>https://e.test/a</loc><lastmod>2026-01-01</lastmod></url></urlset>',
    );
    expect(JSON.stringify(r)).toContain("https://e.test/a");
  });
});

describe("UTM", () => {
  it("builds a UTM URL, keeps the fragment last and encodes spaces", async () => {
    const r = await run("utm-url-builder", "https://example.com/p?id=1#top", {
      source: "news letter",
      medium: "email",
      campaign: "spring",
    });
    const u = String(r.text ?? r.url ?? JSON.stringify(r));
    expect(u).toMatch(/utm_source=news(%20|\+|-|_)letter/);
    expect(u.indexOf("#top")).toBeGreaterThan(u.indexOf("utm_campaign"));
  });
  it("removes tracking parameters but keeps the others byte for byte", async () => {
    const r = await run("tracking-parameter-cleaner", "https://example.com/p?a=1&utm_source=x&fbclid=abc&b=%20z");
    expect(String(r.text)).toContain("a=1");
    expect(String(r.text)).toContain("b=%20z");
    expect(String(r.text)).not.toContain("utm_source");
    expect(String(r.text)).not.toContain("fbclid");
  });
});

describe("extraction never executes input", () => {
  it("finds URLs in text and trims sentence punctuation", async () => {
    const r = await run("url-extractor-from-text", "See https://example.com/docs, or (https://example.org/a_(b)).");
    expect(lines(r)).toEqual(["https://example.com/docs", "https://example.org/a_(b)"]);
  });
  it("reads HTML in an inert document", async () => {
    const g = globalThis as Json;
    g.__ran = false;
    const r = await run(
      "url-extractor-from-html",
      '<a href="https://a.test/x">a</a><img src=x onerror="globalThis.__ran=true"><script>globalThis.__ran=true</script><img srcset="b.jpg 1x, https://c.test/c.jpg 2x">',
    );
    expect(g.__ran).toBe(false);
    expect(lines(r)).toContain("https://a.test/x");
    expect(lines(r)).toContain("https://c.test/c.jpg");
  });
  it("reads JSON, CSV, Markdown, CSS, JavaScript and logs", async () => {
    expect(lines(await run("url-extractor-from-json", '{"a":{"b":["https://j.test/1"]}}'))).toEqual(["https://j.test/1"]);
    expect(lines(await run("url-extractor-from-csv", 'a,b\n1,"https://c.test/1, x"'))).toEqual(["https://c.test/1"]);
    expect(lines(await run("url-extractor-from-markdown", "[x](https://m.test/1) ![i](https://m.test/i.png)"))).toEqual([
      "https://m.test/1",
      "https://m.test/i.png",
    ]);
    expect(lines(await run("url-extractor-from-css", "a{background:url('https://css.test/a.png')}"))).toEqual(["https://css.test/a.png"]);
    const js = await run("url-extractor-from-javascript", 'const x = "https://js.test/a"; // https://c.test/hidden\nalert(1)', {
      includeComments: false,
    });
    expect(lines(js)).toEqual(["https://js.test/a"]);
    const log = await run(
      "url-extractor-from-log-files",
      '1.2.3.4 - - [10/Oct/2025:13:55:36 +0000] "GET /p HTTP/1.1" 200 5 "https://ref.test/" "ua"',
    );
    expect(lines(log)).toContain("https://ref.test/");
  });
  it("ignores a megabyte of junk and stays fast", async () => {
    const t = Date.now();
    const r = await run("url-extractor-from-text", `${"http://".repeat(100000)}\n${"a".repeat(1_000_000)}\nhttps://ok.test/`);
    expect(lines(r)).toContain("https://ok.test/");
    expect(Date.now() - t).toBeLessThan(10000);
  });
});

describe("bulk tools", () => {
  const list = "https://a.test/1\nhttps://A.test/1\nhttps://b.test/2?utm_source=x";
  it("finds and removes duplicates with normalized comparison", async () => {
    expect((await run("url-duplicate-finder", list)).duplicatedUrls).toBe(1);
    expect(lines(await run("url-duplicate-remover", list))).toHaveLength(2);
  });
  it("sorts naturally, filters, splits and compares", async () => {
    expect(lines(await run("url-list-sorter", "https://a.test/i10\nhttps://a.test/i2", { by: "natural" }))[0]).toBe("https://a.test/i2");
    expect(lines(await run("url-list-filter", list, { mode: "host", pattern: "b.test" }))).toEqual(["https://b.test/2?utm_source=x"]);
    expect(String((await run("url-list-splitter", list, { size: 2 })).text)).toContain("# part 2 (1)");
    const c = await run("url-list-comparison", "https://a.test/1\nhttps://a.test/2", { other: "https://a.test/2\nhttps://a.test/3" });
    expect(c.inBoth).toBe(1);
  });
  it("refuses a catastrophic filter regex", async () => {
    await expect(run("url-list-filter", "https://a.test/aaaa", { mode: "regex", pattern: "(a+)+$" })).rejects.toThrow();
  });
  it("randomizer is repeatable with a seed", async () => {
    const a = await run("url-list-randomizer", "1\n2\n3\n4\n5\n6", { seed: "s" });
    const b = await run("url-list-randomizer", "1\n2\n3\n4\n5\n6", { seed: "s" });
    expect(a.text).toBe(b.text);
  });
  it("groups by status code and exports safely", async () => {
    const g = await run("url-list-group-by-status-code", "200 https://a.test/\n404 https://a.test/x", { by: "class" });
    expect(String(g.text)).toContain("# 4xx (1)");
    const csv = await run("url-list-to-csv", "=cmd|' /C calc'!A0\nhttps://a.test/");
    expect(String(csv.text)).toContain("'=cmd");
    const html = await run("url-list-to-html-links", 'https://a.test/?x="1"&y=<b>\njavascript:alert(1)');
    expect(String(html.text)).not.toContain("javascript:");
    expect(String(html.text)).toContain("&quot;");
  });
  it("rejects more than 100,000 lines", async () => {
    await expect(
      run("url-duplicate-finder", Array.from({ length: 100_001 }, (_, i) => `https://a.test/${i}`).join("\n")),
    ).rejects.toThrow();
  });
});

describe("domains", () => {
  it("uses the public suffix list", async () => {
    const r = await run("registrable-domain-extractor", "a.b.example.co.uk");
    expect(r.registrableDomain).toBe("example.co.uk");
    expect(r.publicSuffix).toBe("co.uk");
    expect((await run("registrable-domain-extractor", "user.github.io")).registrableDomain).toBe("github.io");
    expect((await run("registrable-domain-extractor", "user.github.io", { privateDomains: true })).registrableDomain).toBe(
      "user.github.io",
    );
    expect((await run("subdomain-extractor", "a.b.example.com")).subdomain).toBe("a.b");
  });
  it("extracts hosts from URLs, e-mails and IPv6", () => {
    expect(hostOf("https://u:p@Example.com:8080/x?y#z")).toBe("Example.com");
    expect(hostOf("bob@mail.example.org")).toBe("mail.example.org");
    expect(hostOf("http://[::1]:3000/")).toBe("::1");
  });
  it("validates labels, length and hyphens", () => {
    const o = { underscore: false, allowIp: false, singleLabel: false, idn: true };
    expect(checkDomain("example.com", o).valid).toBe(true);
    expect(checkDomain("-a.example.com", o).valid).toBe(false);
    expect(checkDomain("a_b.example.com", o).valid).toBe(false);
    expect(checkDomain("a_b.example.com", { ...o, underscore: true }).valid).toBe(true);
    expect(checkDomain(`${"a".repeat(64)}.com`, o).valid).toBe(false);
    expect(checkDomain(`${"a.".repeat(130)}com`, o).valid).toBe(false);
    expect(checkDomain("bücher.example", o).valid).toBe(true);
  });
  it("normalizes and compares IDNs", async () => {
    expect((await run("domain-name-normalizer", "BÜCHER.example.")).normalized).toBe("xn--bcher-kva.example");
    expect((await run("domain-name-comparison", "bücher.example", { other: "XN--BCHER-KVA.example" })).equalAfterNormalization).toBe(true);
  });
  it("inspects confusable and hidden characters", async () => {
    const r = await run("internationalized-domain-name-inspector", "p\u0430ypal.com\u200b");
    expect(r.confusables.length).toBeGreaterThan(0);
    expect(r.hidden.length).toBeGreaterThan(0);
  });
});
