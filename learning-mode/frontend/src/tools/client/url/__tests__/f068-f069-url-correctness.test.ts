/* F068/F069: executed code generators plus exact-answer checks for URL tools. Oracles: WHATWG URL (node), python3 / ruby / swiftc / node run on the generated code, PSL facts, hand answers. */
import { expect } from "vitest";
import { sh, kat, run } from "../../dev/__tests__/w4-harness";

const C = "url-tools" as const;
const R = (slug: string, text: string, options: Record<string, unknown> = {}) => run(C, slug, { input: text, ...options }, text);
const rejects = async (slug: string, text: string, options: Record<string, unknown> = {}) => {
  let err: unknown;
  try {
    await R(slug, text, options);
  } catch (e) {
    err = e;
  }
  expect(err, `${slug} must reject`).toBeDefined();
};
const SAMPLE = "https://example.com:8443/docs/guide%20v2?q=hello%20world&tag=a%26b#sec%201";
const ORACLE = new URL(SAMPLE).href;
const gen = async (slug: string) => String(await run(C, slug, { runnable: true }, SAMPLE));

kat(C, "python-url-builder-code-generator", "python3 executes the generated code; output equals WHATWG href", async () => {
  expect(sh({ "m.py": await gen("python-url-builder-code-generator") }, "python3", ["-I", "m.py"]).trim()).toBe(ORACLE);
  await rejects("python-url-builder-code-generator", "");
});
kat(C, "ruby-url-builder-code-generator", "ruby executes the generated code; output equals WHATWG href", async () => {
  expect(sh({ "m.rb": await gen("ruby-url-builder-code-generator") }, "ruby", ["m.rb"]).trim()).toBe(ORACLE);
});
kat(
  C,
  "swift-url-builder-code-generator",
  "swiftc compiles and runs the generated code; output equals WHATWG href",
  async () => {
    const out = sh({ "main.swift": await gen("swift-url-builder-code-generator") }, "sh", [
      "-c",
      "swiftc main.swift -o m 2>/dev/null && ./m",
    ]);
    expect(out.trim()).toBe(ORACLE);
  },
  150000,
);
for (const slug of ["typescript-url-builder-code-generator", "nextjs-url-builder-code-generator"]) {
  kat(C, slug, "node --experimental-strip-types executes the generated TS; output equals WHATWG href", async () => {
    const out = sh({ "m.ts": await gen(slug) }, "node", ["--experimental-strip-types", "--no-warnings", "m.ts"]);
    expect(out.trim()).toBe(ORACLE);
  });
}

kat(C, "url-canonicalizer", "WHATWG URL normalization (dot segments, default port, host case) + SEO rules", async () => {
  const opt = {
    https: true,
    www: "remove",
    trailingSlash: "keep",
    stripTracking: true,
    sortQuery: true,
    stripFragment: true,
    removeIndex: true,
    lowercasePath: false,
    allowParams: "",
    output: "urls",
  };
  const out = await R("url-canonicalizer", "HTTP://WWW.Example.com:80/a/./b/../c/?z=1&a=2&utm_medium=x#f", opt);
  expect(out.trim()).toBe("https://example.com/a/c/?a=2&z=1");
  expect(new URL("http://WWW.Example.com:80/a/./b/../c/").pathname).toBe("/a/c/");
  await rejects("url-canonicalizer", "", opt);
});

kat(C, "phishing-url-heuristic-analyzer", "rule ids and point sum of the documented rules; clean URL fires none", async () => {
  const r = await R("phishing-url-heuristic-analyzer", "https://login.paypal.com@verify-account.xyz/signin", { minSeverity: "info" });
  expect(r.firedRules.map((x: any) => x.rule).sort()).toEqual(["embedded-credentials", "phishing-words", "risky-tld", "userinfo-decoy"]);
  expect(r.heuristicScore).toBe(r.firedRules.reduce((s: number, x: any) => s + x.points, 0));
  expect(r.host).toBe(new URL("https://login.paypal.com@verify-account.xyz/signin").hostname);
  const c = await R("phishing-url-heuristic-analyzer", "https://example.com/about", { minSeverity: "info" });
  expect(c.firedRules).toEqual([]);
  await rejects("phishing-url-heuristic-analyzer", "");
});

kat(C, "url-depth-analyzer", "hand count of non-empty path segments and mean (0+3+2)/3", async () => {
  const r = await R("url-depth-analyzer", "https://a.com/\nhttps://a.com/x/y/z/\nhttps://a.com/x//y");
  expect(r.results.map((x: any) => x.depth)).toEqual([0, 3, 2]);
  expect(r.maxDepth).toBe(3);
  expect(r.averageDepth).toBe(Math.round(((0 + 3 + 2) / 3) * 100) / 100);
  await rejects("url-depth-analyzer", "");
});

kat(C, "top-level-domain-extractor", "Public Suffix List facts: co.uk, com, xn--p1ai, unlisted localhost", async () => {
  const r = await R("top-level-domain-extractor", "https://a.b.co.uk/x\nexample.com\nxn--p1ai\nhttp://localhost/");
  expect(r.results.map((x: any) => [x.tld, x.publicSuffix, x.inPublicSuffixList])).toEqual([
    ["uk", "co.uk", true],
    ["com", "com", true],
    ["xn--p1ai", "xn--p1ai", true],
    ["localhost", "localhost", false],
  ]);
});
kat(C, "subdomain-extractor", "PSL eTLD+1 split; IP has no subdomain", async () => {
  const r = await R("subdomain-extractor", "https://a.b.example.co.uk/x\nexample.com\n192.168.0.1");
  expect(r.results.map((x: any) => [x.subdomain, x.labels, x.depth, x.registrableDomain])).toEqual([
    ["a.b", ["b", "a"], 2, "example.co.uk"],
    [null, [], 0, "example.com"],
    [null, [], 0, null],
  ]);
  await rejects("subdomain-extractor", "");
});
kat(C, "root-domain-extractor", "PSL eTLD+1; private github.io suffix counted as a suffix; IP none", async () => {
  const r = await R("root-domain-extractor", "https://a.b.example.co.uk/x\nexample.com\nfoo.github.io\n192.168.0.1");
  expect(r.results.map((x: any) => x.rootDomain)).toEqual(["example.co.uk", "example.com", "github.io", null]);
});
kat(C, "registrable-domain-extractor", "PSL: a suffix itself and an unlisted host have no registrable domain", async () => {
  const r = await R("registrable-domain-extractor", "https://a.b.example.co.uk/x\nco.uk\nlocalhost");
  expect(r.results.map((x: any) => x.registrableDomain)).toEqual(["example.co.uk", null, null]);
  expect(r.results[1].publicSuffix).toBe("co.uk");
});
kat(C, "public-suffix-detector", "PSL default rule for unlisted TLD; co.uk multi-label suffix", async () => {
  const r = await R("public-suffix-detector", "bar.co.uk\nx.unknowntld");
  expect(r.results.map((x: any) => [x.publicSuffix, x.registrableDomain])).toEqual([
    ["co.uk", "bar.co.uk"],
    ["unknowntld", "x.unknowntld"],
  ]);
});

kat(C, "seo-friendly-url-checker", "hand rules: lowercase, hyphens, no extension; slug suggestion", async () => {
  const r = await R("seo-friendly-url-checker", "https://example.com/Some_Page.php?id=3\nhttps://example.com/good-page");
  expect(r.results[0].seoFriendly).toBe(false);
  expect(r.results[0].toFix.map((x: any) => x.rule)).toEqual(["lowercase", "hyphens", "no-extension"]);
  expect(r.results[0].suggestedLastSegment).toBe("some-page");
  expect(r.results[1].seoFriendly).toBe(true);
});
kat(C, "seo-friendly-url-generator", "hand slug: diacritics folded, symbols dropped; empty rejected", async () => {
  expect((await R("seo-friendly-url-generator", "Ünïcödé  Ärger & more!!", { baseUrl: "https://example.com/" })).trim()).toBe(
    "https://example.com/unicode-arger-more",
  );
  await rejects("seo-friendly-url-generator", "", { baseUrl: "https://example.com/" });
});

kat(C, "jdbc-url-parser", "hand parse of jdbc URL; non-jdbc rejected as invalid", async () => {
  const r = await R("jdbc-url-parser", "jdbc:postgresql://db.example.com:5432/shop?ssl=true&user=a");
  expect(r.results[0]).toMatchObject({
    valid: true,
    vendor: "postgresql",
    hosts: [{ host: "db.example.com", port: 5432 }],
    database: "shop",
    properties: { ssl: "true", user: "a" },
  });
  expect((await R("jdbc-url-parser", "http://x")).results[0].valid).toBe(false);
  expect((await R("jdbc-url-parser", "jdbc:mysql://h/db")).results[0].hosts).toEqual([{ host: "h", port: null }]);
});

kat(C, "url-character-analyzer", "hand class counts for a URL with a space and u-umlaut", async () => {
  const r = await R("url-character-analyzer", "https://exa mple.com/ü");
  expect(r.characters).toBe(22);
  expect(r.classes).toEqual({ unreserved: 16, genDelim: 4, unsafe: 1, nonAscii: 1 });
  expect(r.asciiOnly).toBe(false);
});

kat(C, "tracking-parameter-detector", "empty input rejected; non-tracking URL has none", async () => {
  await rejects("tracking-parameter-detector", "");
  const r = await R("tracking-parameter-detector", "https://example.com/p?id=3");
  expect(r.withTracking).toBe(0);
});
kat(C, "referral-parameter-extractor", "empty input rejected; URL without referral has none", async () => {
  await rejects("referral-parameter-extractor", "");
  const r = await R("referral-parameter-extractor", "https://example.com/p?id=3");
  expect(r.withReferral).toBe(0);
});
kat(C, "url-embedded-credentials-detector", "URL without userinfo reports none", async () => {
  expect((await R("url-embedded-credentials-detector", "https://example.com/a")).found).toBe(0);
});
kat(C, "url-comparison-tool", "empty input rejected", async () => {
  await rejects("url-comparison-tool", "");
});

kat(
  C,
  "nginx-location-pattern-generator",
  "emitted PCRE-style regex executed as a JS RegExp: matches /api/users/42, rejects deeper paths",
  async () => {
    const conf = String(
      await run(
        C,
        "nginx-location-pattern-generator",
        { upstream: "http://127.0.0.1:8080", static: "exact", caseInsensitive: true },
        "/api/health\n/api/users/:id",
      ),
    );
    const m = /location ~\* "([^"]+)"/.exec(conf);
    expect(m).not.toBeNull();
    const re = new RegExp(m![1], "i");
    expect(re.exec("/api/users/42")?.groups?.id).toBe("42");
    expect(re.exec("/API/Users/42/")?.groups?.id).toBe("42");
    expect(re.test("/api/users/42/extra")).toBe(false);
    expect(re.test("/api/users/")).toBe(false);
    expect(conf).toContain("location = /api/health {");
  },
);
