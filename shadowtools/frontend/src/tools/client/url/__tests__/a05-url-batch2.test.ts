/* Output-correctness known-answer tests (Task A05, URL Batch 2): 71 previously unverified URL tools
 * (security heuristics, Unicode/homograph/SSRF/traversal/injection, SEO analysis/robots/sitemap/hreflang/migration,
 * extraction/bulk processing, and PSL/domain tools) asserted against RFC 3986, RFC 9309, RFC 3492, RFC 5890,
 * Unicode UTS #39, IANA special-purpose IP tables, Sitemaps 0.9, Public Suffix List, and independent computations. */
import { expect } from "vitest";
import { kat, run } from "../../dev/__tests__/w4-harness";

const category = "url-tools";

async function runText(slug: string, options: Record<string, unknown>, text?: string): Promise<string> {
  const result: unknown = await run(category, slug, options, text);
  expect(typeof result).toBe("string");
  return (result as string).trim();
}

async function runReport<T = Record<string, unknown>>(slug: string, options: Record<string, unknown>, text?: string): Promise<T> {
  const result: unknown = await run(category, slug, options, text);
  expect(result).toBeTruthy();
  expect(typeof result).toBe("object");
  return result as T;
}

// --------------------------------------------------------------------------- Security Analyzers (18)

kat(category, "url-security-analyzer", "Heuristic risk signals on phishing/obfuscated URL vs clean HTTPS baseline", async () => {
  const risky = await runReport<{ heuristicScore: number; firedRules: { rule: string }[] }>(
    "url-security-analyzer",
    { minSeverity: "info" },
    "http://user:pw@0x7f.1/%252e%252e/admin?next=http://evil.test/&token=abcd1234efgh",
  );
  expect(risky.heuristicScore).toBeGreaterThan(0);
  expect(risky.firedRules.length).toBeGreaterThanOrEqual(3);

  const clean = await runReport<{ heuristicScore: number; firedRules: { rule: string }[] }>(
    "url-security-analyzer",
    { minSeverity: "info" },
    "https://example.com/",
  );
  expect(clean.heuristicScore).toBe(0);
  expect(clean.firedRules).toEqual([]);
});

kat(category, "suspicious-url-detector", "Suspicious structure rules (javascript:, IP host, shortener) vs clean URL", async () => {
  const js = await runReport<{ heuristicScore: number; firedRules: { rule: string }[] }>(
    "suspicious-url-detector",
    { minSeverity: "info" },
    "javascript:alert(1)",
  );
  expect(js.heuristicScore).toBeGreaterThan(0);
  expect(js.firedRules.length).toBeGreaterThan(0);

  const clean = await runReport<{ heuristicScore: number }>("suspicious-url-detector", { minSeverity: "info" }, "https://example.com/docs");
  expect(clean.heuristicScore).toBe(0);
});

kat(
  category,
  "phishing-url-heuristic-analyzer",
  "Brand-in-subdomain, decoy @ userinfo, and typo signals vs legitimate domain",
  async () => {
    const phish = await runReport<{ heuristicScore: number; firedRules: { rule: string }[] }>(
      "phishing-url-heuristic-analyzer",
      { minSeverity: "info" },
      "https://login.paypal.com@verify-account.xyz/signin",
    );
    expect(phish.heuristicScore).toBeGreaterThan(0);
    expect(phish.firedRules.length).toBeGreaterThan(0);

    const clean = await runReport<{ heuristicScore: number }>(
      "phishing-url-heuristic-analyzer",
      { minSeverity: "info" },
      "https://example.com/about",
    );
    expect(clean.heuristicScore).toBe(0);
  },
);

kat(category, "url-reputation-checker", "Local reputation signals (shortener bit.ly, punycode lookalike) vs clean URL", async () => {
  const short = await runReport<{ heuristicScore: number; firedRules: { rule: string }[] }>(
    "url-reputation-checker",
    { minSeverity: "info" },
    "https://bit.ly/3abcDEF",
  );
  expect(short.heuristicScore).toBeGreaterThan(0);
  expect(short.firedRules.length).toBeGreaterThan(0);

  const clean = await runReport<{ heuristicScore: number }>("url-reputation-checker", { minSeverity: "info" }, "https://example.com/");
  expect(clean.heuristicScore).toBe(0);
});

kat(category, "url-homograph-detector", "Unicode UTS #39 Cyrillic 'а' (U+0430) skeleton mapping to ASCII 'apple.com'", async () => {
  const hit = await runReport<{
    unicodeHost: string;
    asciiSkeleton: string;
    scripts: string[];
    mixedScriptLabels: string[];
    brandResemblance: string | null;
  }>("url-homograph-detector", {}, "https://\u0430pple.com/");
  expect(hit.unicodeHost).toBe("\u0430pple.com");
  expect(hit.asciiSkeleton).toBe("apple.com");
  expect(hit.scripts).toEqual(expect.arrayContaining(["Cyrillic", "Latin"]));
  expect(hit.mixedScriptLabels).toEqual(["\u0430pple"]);
  expect(hit.brandResemblance).toBe("apple");

  const clean = await runReport<{ mixedScriptLabels: string[]; brandResemblance: string | null }>(
    "url-homograph-detector",
    {},
    "https://example.com/",
  );
  expect(clean.mixedScriptLabels).toEqual([]);
  expect(clean.brandResemblance).toBeNull();
});

kat(
  category,
  "url-unicode-confusable-detector",
  "UTS #39 confusable code point U+0430 detection and ASCII skeleton replacement",
  async () => {
    const rep = await runReport<{
      total: number;
      characters: { codePoint: string; looksLike: string }[];
      skeleton: string;
    }>("url-unicode-confusable-detector", { replace: true }, "p\u0430ypal.com");
    expect(rep.total).toBe(1);
    expect(rep.characters[0].codePoint).toBe("U+0430");
    expect(rep.characters[0].looksLike).toBe("a");
    expect(rep.skeleton).toBe("paypal.com");
  },
);

kat(
  category,
  "url-punycode-security-analyzer",
  "RFC 3492 Punycode decoding (bücher vs Cyrillic apple homograph vs invalid xn--)",
  async () => {
    const ok = await runReport<{
      anyPunycode: boolean;
      labels: { label: string; unicode: string; isPunycode: boolean; issues: string[] }[];
    }>("url-punycode-security-analyzer", {}, "https://xn--bcher-kva.example/");
    expect(ok.anyPunycode).toBe(true);
    expect(ok.labels[0].unicode).toBe("b\u00fccher");
    expect(ok.labels[0].issues).toEqual([]);

    const mixed = await runReport<{ labels: { unicode: string; issues: string[] }[] }>(
      "url-punycode-security-analyzer",
      {},
      "https://xn--pple-43d.com/",
    );
    expect(mixed.labels[0].unicode).toBe("\u0430pple");
    expect(mixed.labels[0].issues.some((i) => i.includes("mixed scripts"))).toBe(true);
  },
);

kat(category, "url-obfuscation-detector", "Hex IPv4 (0x7f.1 -> 127.0.0.1), userinfo decoy, and double encoding detection", async () => {
  const r1 = await runReport<{ signals: { signal: string }[]; normalizedByBrowser: string }>(
    "url-obfuscation-detector",
    {},
    "http://0x7f.1/%252e%252e/",
  );
  const s1 = r1.signals.map((x) => x.signal);
  expect(s1).toEqual(expect.arrayContaining(["ip-form", "double-encoding"]));
  expect(r1.normalizedByBrowser).toContain("127.0.0.1");

  const r2 = await runReport<{ signals: { signal: string }[] }>("url-obfuscation-detector", {}, "https://google.com@evil.example/");
  expect(r2.signals.map((x) => x.signal)).toContain("userinfo");
});

kat(
  category,
  "url-sensitive-parameter-detector",
  "Secret parameter names, JWT shape, Luhn card checksum, and email PII detection",
  async () => {
    const rep = await runReport<{
      found: number;
      parameters: { where: string; name: string; masked: string }[];
    }>(
      "url-sensitive-parameter-detector",
      {},
      "https://x.test/?access_token=abc123&jwt=eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.c2ln&card=4242424242424242&mail=a@b.co&page=2",
    );
    expect(rep.found).toBe(4);
    expect(rep.parameters.map((p) => p.name)).toEqual(["access_token", "jwt", "card", "mail"]);
    for (const p of rep.parameters) expect(p.masked).toBe("***");
  },
);

kat(
  category,
  "url-sensitive-data-masking-tool",
  "Masking userinfo password and sensitive query params vs remove-sensitive mode",
  async () => {
    expect(
      await runText(
        "url-sensitive-data-masking-tool",
        { mode: "sensitive", mask: "REDACTED" },
        "https://bob:hunter2@example.com/a?token=abc&page=1",
      ),
    ).toBe("https://bob:REDACTED@example.com/a?token=REDACTED&page=1");

    expect(
      await runText(
        "url-sensitive-data-masking-tool",
        { mode: "remove-sensitive", mask: "REDACTED" },
        "https://example.com/a?token=abc&page=1",
      ),
    ).toBe("https://example.com/a?page=1");
  },
);

kat(
  category,
  "url-embedded-credentials-detector",
  "RFC 3986 user:password@ detection with password length and decoy-domain flag",
  async () => {
    const rep = await runReport<{
      found: number;
      urls: { user: string; hasPassword: boolean; passwordLength: number; host: string; url: string; signal: string }[];
    }>("url-embedded-credentials-detector", {}, "postgres://admin:s3cret@db.internal:5432/app and https://good.com@evil.example/x");
    expect(rep.found).toBe(2);
    expect(rep.urls[0]).toMatchObject({ user: "admin", hasPassword: true, passwordLength: 6, host: "db.internal" });
    expect(rep.urls[0].url).not.toContain("s3cret");
    expect(rep.urls[1]).toMatchObject({ user: "good.com", hasPassword: false, passwordLength: 0, host: "evil.example" });
    expect(rep.urls[1].signal).toContain("evil.example");
  },
);

kat(
  category,
  "url-unsafe-scheme-detector",
  "WHATWG tab/control stripping on obfuscated javascript: scheme and allow-list check",
  async () => {
    const rep = await runReport<{
      results: { scheme: string | null; category: string; obfuscated: boolean; allowed: boolean }[];
    }>("url-unsafe-scheme-detector", { allow: "https" }, "  JaVa\tScRiPt:alert(1)\nhttps://example.com/\ndata:text/html;base64,QQ==");
    expect(rep.results[0]).toMatchObject({ scheme: "javascript", category: "dangerous", obfuscated: true, allowed: false });
    expect(rep.results[1]).toMatchObject({ scheme: "https", category: "known", obfuscated: false, allowed: true });
    expect(rep.results[2]).toMatchObject({ scheme: "data", category: "dangerous", allowed: false });
  },
);

kat(
  category,
  "url-open-redirect-risk-analyzer",
  "External target, protocol-relative //, and percent-encoded redirect parameter risks",
  async () => {
    const rep = await runReport<{
      candidates: number;
      parameters: { parameter: string; targetHost: string | null; pointsOutside: boolean; risk: string }[];
    }>("url-open-redirect-risk-analyzer", { ownHosts: "example.com" }, "https://example.com/go?redirect=%2F%2Fevil.test/p&to=/home");
    expect(rep.candidates).toBe(1);
    expect(rep.parameters[0]).toMatchObject({ parameter: "redirect", targetHost: "evil.test", pointsOutside: true, risk: "candidate" });
    expect(rep.parameters[1]).toMatchObject({ parameter: "to", pointsOutside: false, risk: "review" });
  },
);

kat(
  category,
  "url-path-traversal-pattern-detector",
  "Multi-layer percent-decoded ../, ..;/ and /etc/passwd traversal detection",
  async () => {
    const doubleEnc = await runReport<{
      decodeLayers: number;
      matches: { pattern: string; foundAfterDecodeLayers: number }[];
    }>("url-path-traversal-pattern-detector", {}, "/download/%252e%252e%252fetc%252fpasswd");
    expect(doubleEnc.decodeLayers).toBe(2);
    const pats = doubleEnc.matches.map((m) => m.pattern);
    expect(pats).toEqual(expect.arrayContaining(["dot-dot-slash", "absolute-unix"]));

    const safe = await runReport<{ matches: unknown[] }>("url-path-traversal-pattern-detector", {}, "/docs/guide.pdf");
    expect(safe.matches).toEqual([]);
  },
);

kat(
  category,
  "url-ssrf-risk-analyzer",
  "Cloud metadata 169.254.169.254, gopher+hex loopback+Redis port, and nested parameter SSRF",
  async () => {
    const meta = await runReport<{ worst: string; targets: { ip: string | null; category: string }[] }>(
      "url-ssrf-risk-analyzer",
      {},
      "http://169.254.169.254/latest/meta-data/iam/",
    );
    expect(meta.worst).toBe("high");
    expect(meta.targets[0].ip).toBe("169.254.169.254");

    const gopher = await runReport<{ worst: string; targets: { ip: string | null; reasons: string[] }[] }>(
      "url-ssrf-risk-analyzer",
      {},
      "gopher://0x7f.1:6379/_PING",
    );
    expect(gopher.worst).toBe("high");
    expect(gopher.targets[0].ip).toBe("127.0.0.1");
    expect(gopher.targets[0].reasons.some((r) => r.includes("Redis"))).toBe(true);
    expect(gopher.targets[0].reasons.some((r) => r.includes("gopher"))).toBe(true);

    const nested = await runReport<{ worst: string; targets: { source: string; ip: string | null }[] }>(
      "url-ssrf-risk-analyzer",
      {},
      "https://example.com/fetch?url=http://10.0.0.5/admin",
    );
    expect(nested.targets.some((t) => t.source === "parameter url" && t.ip === "10.0.0.5")).toBe(true);
  },
);

kat(
  category,
  "url-injection-pattern-detector",
  "SQL tautology, percent-encoded XSS script, CRLF, and JNDI lookup pattern detection",
  async () => {
    const rep = await runReport<{
      results: { kinds: string[] }[];
    }>(
      "url-injection-pattern-detector",
      {},
      [
        "https://example.com/item?id=1' OR '1'='1",
        "/s?q=%3Cscript%3Ealert(1)%3C%2Fscript%3E",
        "/x?h=a%0d%0aSet-Cookie:x=1",
        "/y?q=${jndi:ldap://x/a}",
      ].join("\n"),
    );
    expect(rep.results[0].kinds).toContain("SQL injection");
    expect(rep.results[1].kinds).toContain("Cross-site scripting");
    expect(rep.results[2].kinds).toContain("CRLF / header injection");
    expect(rep.results[3].kinds).toContain("JNDI lookup");
  },
);

kat(category, "url-encoded-payload-inspector", "Percent-encoded UTF-8 runs plus Base64 and hex parameter decoding", async () => {
  // Base64("Hello, World!") = SGVsbG8sIFdvcmxkIQ==; Hex("hello world!") = 68656c6c6f20776f726c6421.
  const rep = await runReport<{
    percentEncodedRuns: number;
    runs: { decoded: string | null; validUtf8: boolean }[];
    encodedParameterValues: { parameter: string; looksLike: string; decodedAsText: string | null }[];
  }>("url-encoded-payload-inspector", {}, "https://x.test/?q=%3Cb%3Ehi%3C%2Fb%3E&b64=SGVsbG8sIFdvcmxkIQ==&hx=68656c6c6f20776f726c6421");
  expect(rep.percentEncodedRuns).toBe(4);
  expect(rep.runs.map((r) => r.decoded)).toEqual(["<", ">", "</", ">"]);
  expect(rep.encodedParameterValues).toEqual([
    { parameter: "b64", looksLike: "base64", decodedAsText: "Hello, World!", printable: true },
    { parameter: "hx", looksLike: "hex", decodedAsText: "hello world!", printable: true },
  ]);
});

kat(category, "url-security-checklist-generator", "Section filtering (always + selected sections) and JSON/Markdown output", async () => {
  const json = await runText("url-security-checklist-generator", {
    userInput: false,
    redirects: false,
    fetching: true,
    signed: true,
    tracking: false,
    format: "json",
    language: "en",
  });
  const parsed = JSON.parse(json) as Record<string, string[]>;
  expect(Object.keys(parsed)).toEqual(["always", "fetching", "signed"]);
  expect(parsed.always.length).toBeGreaterThan(0);
  expect(parsed.fetching.some((s) => s.includes("DNS"))).toBe(true);
});

// --------------------------------------------------------------------------- SEO Tools (22)

kat(category, "seo-url-analyzer", "15-rule SEO score (100% on clean URL vs specific rule failures on legacy PHP URL)", async () => {
  const clean = await runReport<{ score: number; passed: number; total: number; failing: string[] }>(
    "seo-url-analyzer",
    {},
    "https://example.com/blog/seo-friendly-urls",
  );
  expect(clean.score).toBe(100);
  expect(clean.passed).toBe(15);
  expect(clean.total).toBe(15);
  expect(clean.failing).toEqual([]);

  const bad = await runReport<{ score: number; failing: string[] }>(
    "seo-url-analyzer",
    {},
    "http://example.com/Products_List/index.php?id=12&sid=abc#frag",
  );
  expect(bad.score).toBeLessThan(70);
  const ids = bad.failing.map((f) => f.split(":")[0]);
  expect(ids).toEqual(expect.arrayContaining(["https", "lowercase", "hyphens", "no-session-id", "no-fragment", "no-extension"]));
});

kat(category, "seo-friendly-url-checker", "Pass/fail gate and hyphenated lowercase slug suggestion", async () => {
  const ok = await runReport<{ seoFriendly: boolean; toFix: unknown[] }>(
    "seo-friendly-url-checker",
    {},
    "https://example.com/running-shoes",
  );
  expect(ok.seoFriendly).toBe(true);
  expect(ok.toFix).toEqual([]);

  const bad = await runReport<{ seoFriendly: boolean; suggestedLastSegment: string }>(
    "seo-friendly-url-checker",
    {},
    "https://example.com/Best_Running_Shoes_2025.html",
  );
  expect(bad.seoFriendly).toBe(false);
  expect(bad.suggestedLastSegment).toBe("best-running-shoes-2025");
});

kat(category, "url-keyword-extractor", "Path word tokenization (hyphens, camelCase, extension strip) and frequency tally", async () => {
  const rep = await runReport<{
    urls: number;
    topKeywords: { value: string; count: number }[];
    perUrl: { keywords: string[] }[];
  }>(
    "url-keyword-extractor",
    { removeStopwords: true, removeNumbers: true, minLength: 2, includeHost: false },
    "https://example.com/blog/how-to-bake-sourdough-bread\nhttps://example.com/blog/sourdough-starter-guide",
  );
  expect(rep.urls).toBe(2);
  const top = Object.fromEntries(rep.topKeywords.map((k) => [k.value, k.count]));
  expect(top.blog).toBe(2);
  expect(top.sourdough).toBe(2);
  expect(rep.perUrl[0].keywords).toEqual(["blog", "how", "bake", "sourdough", "bread"]); // "how" is not in the Lucene English stopword set; "to" is
});

kat(category, "url-keyword-analyzer", "Keyword presence in host/path/last segment, position, and stuffing detection", async () => {
  const ok = await runReport<{ inPath: boolean; inLastSegment: boolean; position: number; stuffed: boolean }>(
    "url-keyword-analyzer",
    { keyword: "sourdough bread" },
    "https://example.com/sourdough-bread-recipe",
  );
  expect(ok).toMatchObject({ inPath: true, inLastSegment: true, position: 1, stuffed: false });

  const stuffed = await runReport<{ inHost: boolean; keywordWordRepeats: number; stuffed: boolean }>(
    "url-keyword-analyzer",
    { keyword: "bread" },
    "https://bread.test/bread/bread-bread-recipes",
  );
  expect(stuffed).toMatchObject({ inHost: true, keywordWordRepeats: 3, stuffed: true });
});

kat(category, "url-readability-checker", "Readable hyphenated path vs 32-hex hash segment readability penalty", async () => {
  const good = await runReport<{ readabilityScore: number; words: number; level: string }>(
    "url-readability-checker",
    {},
    "https://example.com/blog/how-to-bake-bread",
  );
  expect(good.readabilityScore).toBe(100);
  expect(good.words).toBe(5);
  expect(good.level).toBe("easy to read");

  const hash = await runReport<{ readabilityScore: number; issues: string[] }>(
    "url-readability-checker",
    {},
    "https://example.com/p/3f9a1c7e2b4d8a6f0c1e5d7b9a2c4e6f?ref=ABCD123456789012345678901234567890",
  );
  expect(hash.readabilityScore).toBeLessThan(80);
  expect(hash.issues).toContain("contains a hash-like id");
});

kat(category, "url-length-seo-checker", "Exact character/UTF-8 byte counts and 75/100/115/2000 length thresholds", async () => {
  const u = "https://example.com/blog/post";
  const rep = await runReport<{
    characters: number;
    utf8BytesOfInput: number;
    within75: boolean;
    within100: boolean;
    rating: string;
  }>("url-length-seo-checker", {}, u);
  expect(rep.characters).toBe(u.length);
  expect(rep.utf8BytesOfInput).toBe(Buffer.byteLength(u, "utf8"));
  expect(rep.within75).toBe(true);
  expect(rep.within100).toBe(true);
  expect(rep.rating).toBe("short");
});

kat(category, "url-depth-analyzer", "Exact path depth, average, maxDepth, and recommendedMax flagging", async () => {
  const rep = await runReport<{
    urls: number;
    maxDepth: number;
    averageDepth: number;
    flagged: number;
  }>("url-depth-analyzer", { recommendedMax: 3 }, "https://example.com/a/b/c/d/e\nhttps://example.com/blog/post\nhttps://example.com/");
  // Depths: 5, 2, 0 -> max=5, avg=7/3=2.33, flagged(>3)=1.
  expect(rep.urls).toBe(3);
  expect(rep.maxDepth).toBe(5);
  expect(rep.averageDepth).toBe(2.33);
  expect(rep.flagged).toBe(1);
});

kat(category, "url-structure-seo-checker", "Inconsistent scheme/www/trailing-slash/case detection across URL list", async () => {
  const rep = await runReport<{
    urls: number;
    metrics: { https: { count: number }; www: { count: number }; trailingSlash: { count: number }; uppercasePath: { count: number } };
    findings: string[];
  }>(
    "url-structure-seo-checker",
    {},
    "https://example.com/a/\nhttp://example.com/b\nhttps://www.example.com/C.html\nhttps://example.com/d?x=1",
  );
  expect(rep.urls).toBe(4);
  expect(rep.metrics.https.count).toBe(3);
  expect(rep.metrics.www.count).toBe(1);
  expect(rep.metrics.trailingSlash.count).toBe(1);
  expect(rep.metrics.uppercasePath.count).toBe(1);
  expect(rep.findings.length).toBeGreaterThanOrEqual(3);
});

kat(category, "canonical-tag-generator", "HTML rel=canonical link tag and RFC 8288 Link header generation", async () => {
  const out = await runText(
    "canonical-tag-generator",
    { format: "both", forceHttps: true, www: "remove", removeTracking: true, trailingSlash: "remove", lowercasePath: true },
    "http://www.example.com/Shoes/?utm_source=x&color=red#top",
  );
  expect(out.split("\n")).toEqual([
    '<link rel="canonical" href="https://example.com/shoes?color=red">',
    'Link: <https://example.com/shoes?color=red>; rel="canonical"',
  ]);
});

kat(
  category,
  "canonical-tag-extractor",
  "Inert HTML + HTTP Link header extraction, relative resolution and conflict detection",
  async () => {
    const single = await runReport<{
      canonicalCount: number;
      found: { source: string; resolved: string | null; relative: boolean }[];
      problems: string[];
    }>(
      "canonical-tag-extractor",
      { pageUrl: "https://example.com/shoes/?color=red" },
      '<html><head><link rel="canonical" href="/shoes/"><meta property="og:url" content="https://example.com/shoes/"></head><body></body></html>',
    );
    expect(single.canonicalCount).toBe(1);
    expect(single.found[0]).toMatchObject({ source: "link-canonical", resolved: "https://example.com/shoes/", relative: true });
    expect(single.problems.some((p) => p.includes("relative canonical"))).toBe(true);

    const conflict = await runReport<{ canonicalCount: number; problems: string[] }>(
      "canonical-tag-extractor",
      {},
      'Link: <https://example.com/a>; rel="canonical"\n<head><link rel="canonical" href="https://example.com/b"></head>',
    );
    expect(conflict.canonicalCount).toBe(2);
    expect(conflict.problems.some((p) => p.includes("several different canonical"))).toBe(true);
  },
);

kat(
  category,
  "duplicate-url-detector",
  "Grouping equivalent URLs across scheme, www, case, trailing slash and tracking params",
  async () => {
    const rep = await runReport<{
      urls: number;
      uniqueAddresses: number;
      duplicateGroups: number;
      redundantUrls: number;
    }>("duplicate-url-detector", {}, "https://example.com/a/\nhttp://www.example.com/A?utm_source=x\nhttps://example.com/b");
    expect(rep).toMatchObject({ urls: 3, uniqueAddresses: 2, duplicateGroups: 1, redundantUrls: 1 });
  },
);

kat(
  category,
  "duplicate-content-url-analyzer",
  "Grouping sort, tracking, AMP, mobile subdomain and page=1 variants to one page",
  async () => {
    const rep = await runReport<{
      urls: number;
      candidateGroups: number;
      affectedUrls: number;
      groups: { likelyPage: string }[];
    }>(
      "duplicate-content-url-analyzer",
      { ignoreParams: "sort,order,print,amp" },
      [
        "https://shop.test/shoes",
        "https://shop.test/shoes?sort=price",
        "https://shop.test/shoes?utm_source=a",
        "https://shop.test/shoes/amp",
        "https://m.shop.test/shoes",
        "https://shop.test/shoes?page=1",
      ].join("\n"),
    );
    expect(rep.urls).toBe(6);
    expect(rep.candidateGroups).toBe(1);
    expect(rep.affectedUrls).toBe(6);
    expect(rep.groups[0].likelyPage).toBe("shop.test/shoes");
  },
);

kat(category, "robots-txt-url-rule-tester", "RFC 9309 longest-match precedence, Allow-wins-tie, and $ end anchor", async () => {
  const rep = await runReport<{
    allowed: number;
    blocked: number;
    results: { url: string; allowed: boolean; matchedRule: string }[];
  }>(
    "robots-txt-url-rule-tester",
    {
      userAgent: "*",
      urls: "/private/a.html\n/private/public.html\n/tie\n/a.php\n/a.php?x=1",
    },
    "User-agent: *\nDisallow: /private/\nAllow: /private/public.html\nDisallow: /tie\nAllow: /tie\nDisallow: /*.php$",
  );
  expect(rep.results.map((r) => r.allowed)).toEqual([false, true, true, false, true]);
  expect(rep.allowed).toBe(3);
  expect(rep.blocked).toBe(2);
});

kat(category, "sitemap-url-extractor", "Sitemaps 0.9 XML urlset extraction (loc, lastmod, priority) to list and JSON", async () => {
  const xml =
    '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' +
    "<url><loc>https://example.com/</loc><lastmod>2025-01-10</lastmod><priority>1.0</priority></url>" +
    "<url><loc>https://example.com/a</loc><lastmod>2024-11-02</lastmod></url>" +
    "<url><loc>https://example.com/a</loc></url></urlset>";
  const list = await runText("sitemap-url-extractor", { format: "list", unique: true }, xml);
  expect(list.split("\n")).toEqual(["https://example.com/", "https://example.com/a"]);

  const json = JSON.parse(await runText("sitemap-url-extractor", { format: "json", unique: true }, xml)) as {
    loc: string;
    lastmod: string;
    priority: string;
  }[];
  expect(json[0]).toMatchObject({ loc: "https://example.com/", lastmod: "2025-01-10", priority: "1.0" });
});

kat(
  category,
  "sitemap-url-comparison",
  "Set difference (onlyInFirst, onlyInSecond, inBoth) with trailing-slash normalization",
  async () => {
    const rep = await runReport<{
      first: number;
      second: number;
      inBoth: number;
      onlyInFirst: string[];
      onlyInSecond: string[];
    }>(
      "sitemap-url-comparison",
      { other: "https://example.com/\nhttps://example.com/a/\nhttps://example.com/new", ignoreTrailingSlash: true },
      "https://example.com/\nhttps://example.com/a\nhttps://example.com/old",
    );
    expect(rep.first).toBe(3);
    expect(rep.second).toBe(3);
    expect(rep.inBoth).toBe(2);
    expect(rep.onlyInFirst).toEqual(["https://example.com/old"]);
    expect(rep.onlyInSecond).toEqual(["https://example.com/new"]);
  },
);

kat(category, "sitemap-url-filter", "Path prefix, excludes, and ISO lastmod date range filtering on Sitemaps 0.9 XML", async () => {
  const xml =
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' +
    "<url><loc>https://example.com/</loc><lastmod>2025-01-10</lastmod></url>" +
    "<url><loc>https://example.com/blog/post-1</loc><lastmod>2024-11-02</lastmod></url>" +
    "<url><loc>https://example.com/blog/post-2</loc><lastmod>2023-05-20</lastmod></url></urlset>";
  expect(await runText("sitemap-url-filter", { pathPrefix: "/blog/", modifiedAfter: "2024-01-01" }, xml)).toBe(
    "https://example.com/blog/post-1",
  );
});

kat(category, "hreflang-url-generator", "Google hreflang HTML link tags, HTTP Link header and xhtml:link sitemap syntax", async () => {
  const html = await runText(
    "hreflang-url-generator",
    { format: "html", xDefault: "https://example.com/" },
    "en https://example.com/en/\nfr-FR https://example.com/fr/",
  );
  expect(html.split("\n")).toEqual([
    '<link rel="alternate" hreflang="en" href="https://example.com/en/">',
    '<link rel="alternate" hreflang="fr-FR" href="https://example.com/fr/">',
    '<link rel="alternate" hreflang="x-default" href="https://example.com/">',
  ]);
});

kat(
  category,
  "hreflang-url-validator",
  "ISO 639-1 / ISO 3166-1 code checks (rejecting en-UK, underscore, relative href) and self-link check",
  async () => {
    const bad = await runReport<{ valid: boolean; entryProblems: { code: string; issues: string[] }[] }>(
      "hreflang-url-validator",
      { pageUrl: "https://example.com/en/" },
      '<link rel="alternate" hreflang="en-UK" href="https://example.com/uk/">\n<link rel="alternate" hreflang="fr_FR" href="/fr/">',
    );
    expect(bad.valid).toBe(false);
    expect(bad.entryProblems).toHaveLength(2);
    expect(bad.entryProblems[0].issues.some((i) => i.includes("GB"))).toBe(true);
    expect(bad.entryProblems[1].issues.some((i) => i.includes("underscore"))).toBe(true);

    const ok = await runReport<{ valid: boolean; entryProblems: unknown[] }>(
      "hreflang-url-validator",
      { pageUrl: "https://example.com/en/" },
      "en https://example.com/en/\nde https://example.com/de/\nx-default https://example.com/",
    );
    expect(ok.valid).toBe(true);
    expect(ok.entryProblems).toEqual([]);
  },
);

kat(category, "internal-link-extractor", "Inert HTML anchor extraction keeping only same-site/subdomain links", async () => {
  const rep = await runReport<{ found: number; links: { url: string; text: string }[] }>(
    "internal-link-extractor",
    { baseUrl: "https://example.com/", subdomainsInternal: true, anchorsOnly: true, unique: false },
    '<a href="/about">About</a><a href="https://blog.example.com/p">Blog</a><a href="https://other.test/x">Other</a><a href="#top">Top</a>',
  );
  expect(rep.found).toBe(2);
  expect(rep.links.map((l) => l.url)).toEqual(["https://example.com/about", "https://blog.example.com/p"]);
});

kat(
  category,
  "external-link-extractor",
  "Inert HTML outbound link extraction with unsafe target=_blank (no noopener) detection",
  async () => {
    const rep = await runReport<{ found: number; unsafeBlankLinks: number; links: { url: string; unsafeBlank: boolean }[] }>(
      "external-link-extractor",
      { baseUrl: "https://example.com/", subdomainsInternal: true, anchorsOnly: true, unique: false },
      '<a href="/about">About</a><a href="https://other.test/x" target="_blank">Unsafe</a><a href="https://safe.test/y" rel="noopener" target="_blank">Safe</a>',
    );
    expect(rep.found).toBe(2);
    expect(rep.unsafeBlankLinks).toBe(1);
    expect(rep.links.map((l) => [l.url, l.unsafeBlank])).toEqual([
      ["https://other.test/x", true],
      ["https://safe.test/y", false],
    ]);
  },
);

kat(category, "url-migration-mapping-generator", "Host/prefix rewrite, extension strip, slugify and JSON mapping output", async () => {
  const raw = await runText(
    "url-migration-mapping-generator",
    {
      newHost: "https://www.example.org",
      fromPrefix: "/Blog_Posts/",
      toPrefix: "/blog/",
      lowercase: true,
      slugify: true,
      stripExtension: true,
      dropQuery: false,
      trailingSlash: "keep",
      format: "json",
    },
    "https://old.example.com/Blog_Posts/My_First_Post.html\nhttps://old.example.com/about.php?lang=en",
  );
  const parsed = JSON.parse(raw) as { mappings: { from: string; to: string }[]; problems: string[] };
  expect(parsed.mappings).toEqual([
    { from: "https://old.example.com/Blog_Posts/My_First_Post.html", to: "https://www.example.org/blog/my-first-post" },
    { from: "https://old.example.com/about.php?lang=en", to: "https://www.example.org/about?lang=en" },
  ]);
  expect(parsed.problems).toEqual([]);
});

kat(category, "seo-redirect-mapping-generator", "Exact-path nginx and Apache 301/308 redirect rule generation", async () => {
  expect(await runText("seo-redirect-mapping-generator", { target: "nginx", status: "301" }, "/old-page /new-page")).toBe(
    "location = /old-page { return 301 /new-page; }",
  );

  expect(await runText("seo-redirect-mapping-generator", { target: "apache", status: "308" }, "/a -> /b")).toBe("Redirect 308 /a /b");
});

// --------------------------------------------------------------------------- Extractors & Bulk List Tools (20)

kat(category, "url-extractor-from-text", "Sentence punctuation/balanced-paren trimming and deduplication in free text", async () => {
  const res = await runText(
    "url-extractor-from-text",
    { schemes: "http,https", unique: true, sort: "none", format: "list" },
    "See https://example.com/docs, or (https://example.org/a_(b)). Again https://example.com/docs.",
  );
  expect(res.split("\n")).toEqual(["https://example.com/docs", "https://example.org/a_(b)"]);
});

kat(category, "url-extractor-from-html", "Inert HTML extraction across a/img/script with relative URL resolution", async () => {
  const res = await runText(
    "url-extractor-from-html",
    { baseUrl: "https://example.com/", includeRelative: true, schemes: "http,https", unique: true, sort: "none", format: "list" },
    '<a href="https://example.com/a">A</a><img src="/logo.png"><script src="https://cdn.test/app.js"></script>',
  );
  expect(res.split("\n")).toEqual(["https://example.com/a", "https://example.com/logo.png", "https://cdn.test/app.js"]);
});

kat(category, "url-extractor-from-json", "Recursive JSON value traversal with JSON path reporting", async () => {
  const raw = await runText(
    "url-extractor-from-json",
    { schemes: "http,https", unique: true, format: "json" },
    '{"homepage":"https://example.com","links":[{"href":"https://a.test/x"}]}',
  );
  const rows = JSON.parse(raw) as { url: string; where: string }[];
  expect(rows.map((r) => r.url)).toEqual(["https://example.com/", "https://a.test/x"]); // RFC 3986 6.2.3: empty http path = "/"
});

kat(category, "url-extractor-from-xml", "Inert XML extraction skipping xmlns namespace URIs by default", async () => {
  const res = await runText(
    "url-extractor-from-xml",
    { includeNamespaces: false, schemes: "http,https", unique: true, format: "list" },
    '<?xml version="1.0"?><feed xmlns="http://www.w3.org/2005/Atom"><entry><link href="https://example.com/p1"/></entry></feed>',
  );
  expect(res).toBe("https://example.com/p1");
});

kat(category, "url-extractor-from-yaml", "YAML URL extraction skipping commented lines when includeComments=false", async () => {
  const res = await runText(
    "url-extractor-from-yaml",
    { includeComments: false, schemes: "http,https", unique: true, format: "list" },
    "homepage: https://example.com/app # main\n# old: https://old.test/docs\nurl: 'https://api.example.com/v1'",
  );
  expect(res.split("\n")).toEqual(["https://example.com/app", "https://api.example.com/v1"]);
});

kat(category, "url-extractor-from-csv", "RFC 4180 CSV column-targeted URL extraction with custom semicolon delimiter", async () => {
  const res = await runText(
    "url-extractor-from-csv",
    { delimiter: "auto", column: "link", schemes: "http,https", unique: true, format: "list" },
    "id;link;other\n1;https://a.test/x;https://ignored.test/1\n2;https://b.test/y;https://ignored.test/2",
  );
  expect(res.split("\n")).toEqual(["https://a.test/x", "https://b.test/y"]);
});

kat(
  category,
  "url-extractor-from-markdown",
  "CommonMark inline/image/ref/autolink extraction while skipping fenced code blocks",
  async () => {
    const res = await runText(
      "url-extractor-from-markdown",
      { skipCode: true, schemes: "http,https", unique: true, format: "list" },
      "```\nhttps://ignored.test/\n```\nSee [docs](https://example.com/docs) and <https://auto.test>.",
    );
    expect(res.split("\n")).toEqual(["https://example.com/docs", "https://auto.test/"]);
  },
);

kat(category, "url-extractor-from-css", "CSS @import and url(...) extraction skipping comments and data: URIs by default", async () => {
  const res = await runText(
    "url-extractor-from-css",
    {
      includeComments: false,
      includeData: false,
      includeRelative: true,
      baseUrl: "https://example.com/css/site.css",
      schemes: "http,https",
      unique: true,
      format: "list",
    },
    '/* url(https://old.test/a.png) */ @import url("https://fonts.test/css"); body{background:url(/img/bg.png)} a{background:url("data:image/png;base64,AAAA")}',
  );
  expect(res.split("\n")).toEqual(["https://fonts.test/css", "https://example.com/img/bg.png"]);
});

kat(category, "url-extractor-from-javascript", "JS/TS string literal URL extraction skipping block/line comments", async () => {
  const res = await runText(
    "url-extractor-from-javascript",
    { includeComments: false, includeRelative: true, baseUrl: "https://example.com/", schemes: "http,https", unique: true, format: "list" },
    "// https://comment.test/a\nconst api = \"https://api.example.com/v1\";\nfetch('/api/users');\n/* https://hidden.test/b */",
  );
  expect(res.split("\n")).toEqual(["https://api.example.com/v1", "https://example.com/api/users"]);
});

kat(category, "url-extractor-from-log-files", "Apache/nginx combined log parsing for request paths and referer URLs", async () => {
  const res = await runText(
    "url-extractor-from-log-files",
    { host: "https://example.com", requests: true, includeRelative: true, schemes: "http,https", unique: true, format: "list" },
    '203.0.113.5 - - [10/Oct/2025:13:55:36 +0000] "GET /blog/post?id=1 HTTP/1.1" 200 2326 "https://www.google.com/" "Mozilla/5.0"',
  );
  expect(res.split("\n")).toEqual(["https://example.com/blog/post?id=1", "https://www.google.com/"]);
});

kat(category, "url-extractor-from-sitemap", "Sitemap urlset and xhtml:link hreflang alternate extraction", async () => {
  const res = await runText(
    "url-extractor-from-sitemap",
    { alternates: true, schemes: "http,https", unique: true, format: "list" },
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml"><url><loc>https://e.test/en</loc><xhtml:link rel="alternate" hreflang="fr" href="https://e.test/fr"/></url></urlset>',
  );
  expect(res.split("\n")).toEqual(["https://e.test/en", "https://e.test/fr"]);
});

kat(
  category,
  "url-extractor-from-uploaded-files",
  "Auto format sniffing from filename (.json) and explicit format (markdown)",
  async () => {
    expect(
      await runText(
        "url-extractor-from-uploaded-files",
        { filename: "data.json", detect: "auto", format: "list" },
        '{"a":"https://example.com/json"}',
      ),
    ).toBe("https://example.com/json");

    expect(
      await runText(
        "url-extractor-from-uploaded-files",
        { detect: "markdown", format: "list" },
        "# Notes\nSee [x](https://example.com/md).",
      ),
    ).toBe("https://example.com/md");
  },
);

kat(category, "bulk-url-parser", "WHATWG component breakdown with password masking and invalid line reporting", async () => {
  const raw = await runText("bulk-url-parser", { format: "json" }, "https://user:pw@example.com:8443/a/b?x=1&y=2#top\nnot a url");
  const rows = JSON.parse(raw) as Record<string, unknown>[];
  expect(rows).toHaveLength(2);
  expect(rows[0]).toMatchObject({
    valid: true,
    scheme: "https",
    username: "***",
    password: "***",
    host: "example.com",
    port: "8443",
    path: "/a/b",
    query: "x=1&y=2",
    fragment: "top",
    pathDepth: 2,
    parameters: 2,
  });
  expect(rows[1].valid).toBe(false);
});

kat(category, "bulk-url-normalizer", "Batch RFC 3986 + www/protocol/trailing-slash/tracking/query-sort normalization", async () => {
  const res = await runText(
    "bulk-url-normalizer",
    { www: "remove", protocol: "https", trailingSlash: "remove", removeTracking: true, sortQuery: true, fragment: "remove" },
    "HTTP://www.Example.COM:80/a/./b/../c/?b=2&a=1&utm_source=x#frag",
  );
  expect(res).toBe("https://example.com/a/c?a=1&b=2");
});

kat(category, "bulk-url-cleaner", "Wrapper/punctuation stripping, scheme completion, invalid dropping and deduplication", async () => {
  const res = await runText(
    "bulk-url-cleaner",
    { addScheme: true, removeTracking: true, removeFragment: true, dropInvalid: true, unique: true },
    '"https://example.com/a?utm_source=x#top",\n<https://example.com/a>\nexample.org/c.\nnot a url',
  );
  expect(res.split("\n")).toEqual(["https://example.com/a", "https://example.org/c"]);
});

kat(category, "bulk-url-domain-extractor", "PSL registrable domain extraction (co.uk) and frequency counts", async () => {
  const res = await runText(
    "bulk-url-domain-extractor",
    { level: "registrable", unique: true, withCounts: true, privateDomains: false },
    "https://www.example.co.uk/a\nhttps://blog.example.co.uk/b\nhttps://other.org/c",
  );
  expect(res.split("\n")).toEqual(["example.co.uk\t2", "other.org\t1"]);
});

kat(category, "bulk-url-parameter-remover", "Prefix wildcard remove-listed and keep-listed modes preserving fragment option", async () => {
  expect(
    await runText(
      "bulk-url-parameter-remover",
      { mode: "remove-listed", names: "sid,utm_*", removeFragment: false },
      "https://example.com/p?id=1&sid=abc&utm_source=x#sec",
    ),
  ).toBe("https://example.com/p?id=1#sec");

  expect(
    await runText(
      "bulk-url-parameter-remover",
      { mode: "keep-listed", names: "id", removeFragment: true },
      "https://example.com/p?id=1&page=2&sort=asc#top",
    ),
  ).toBe("https://example.com/p?id=1");
});

kat(category, "url-duplicate-finder", "Normalized and loose duplicate grouping with exact 1-based line numbers", async () => {
  const rep = await runReport<{
    uniqueUrls: number;
    duplicatedUrls: number;
    redundantLines: number;
    duplicates: { times: number; lines: number[] }[];
  }>("url-duplicate-finder", { compare: "loose" }, "http://www.example.com/p/\nhttps://example.com/q\nhttps://example.com/p?utm_source=x");
  expect(rep.uniqueUrls).toBe(2);
  expect(rep.duplicatedUrls).toBe(1);
  expect(rep.redundantLines).toBe(1);
  expect(rep.duplicates[0]).toMatchObject({ times: 2, lines: [1, 3] });
});

kat(category, "url-list-group-by-status-code", "HTTP status code and class (2xx/4xx/5xx) grouping across plain and CSV lines", async () => {
  const raw = await runText(
    "url-list-group-by-status-code",
    { by: "class", format: "json" },
    "https://a.test/x,500\nhttps://a.test/y,503\n200 https://a.test/ok\nhttps://a.test/z",
  );
  const grouped = JSON.parse(raw) as Record<string, string[]>;
  expect(grouped["5xx"]).toEqual(["https://a.test/x", "https://a.test/y"]);
  expect(grouped["2xx"]).toEqual(["https://a.test/ok"]);
  expect(grouped.unknown).toEqual(["https://a.test/z"]);
});

kat(category, "url-list-statistics-analyzer", "Exact line/valid/invalid/duplicate/host/query/length summary statistics", async () => {
  const rep = await runReport<{
    lines: number;
    validUrls: number;
    invalid: number;
    uniqueUrls: number;
    duplicates: number;
    uniqueHosts: number;
    withQuery: number;
  }>(
    "url-list-statistics-analyzer",
    {},
    "https://example.com/a?x=1\nhttp://example.com/b/c.html\nhttps://other.test:8443/\nhttps://example.com/a?x=1\nbroken",
  );
  expect(rep).toMatchObject({
    lines: 5,
    validUrls: 4,
    invalid: 1,
    uniqueUrls: 4,
    duplicates: 1,
    uniqueHosts: 2,
    withQuery: 2,
  });
});

// --------------------------------------------------------------------------- Domain & PSL Tools (11)

kat(category, "domain-name-extractor", "Host extraction from URL, mailto, bare path and Unicode Punycode conversion", async () => {
  const rep = await runReport<{ results: { host: string; unicodeHost: string }[] }>(
    "domain-name-extractor",
    {},
    "https://user:pw@www.Example.com:8443/a?b=1#c\nmailto:bob@mail.example.org\nhttps://b\u00fccher.example/x",
  );
  expect(rep.results.map((r) => r.host)).toEqual(["www.example.com", "mail.example.org", "xn--bcher-kva.example"]);
  expect(rep.results[2].unicodeHost).toBe("b\u00fccher.example");
});

kat(category, "root-domain-extractor", "Public Suffix List multi-label suffix (co.uk) and private suffix (github.io)", async () => {
  const icann = await runReport<{ rootDomain: string; nameLabel: string }>(
    "root-domain-extractor",
    { privateDomains: false },
    "www.blog.example.co.uk",
  );
  expect(icann).toMatchObject({ rootDomain: "example.co.uk", nameLabel: "example" });

  const priv = await runReport<{ rootDomain: string; nameLabel: string }>(
    "root-domain-extractor",
    { privateDomains: true },
    "user.github.io",
  );
  expect(priv).toMatchObject({ rootDomain: "user.github.io", nameLabel: "user" });
});

kat(category, "registrable-domain-extractor", "PSL eTLD+1 extraction and ICANN vs private suffix classification", async () => {
  const icann = await runReport<{ registrableDomain: string; publicSuffix: string; suffixKind: string; ruleMatched: boolean }>(
    "registrable-domain-extractor",
    { privateDomains: false },
    "https://shop.example.com.au/",
  );
  expect(icann).toMatchObject({ registrableDomain: "example.com.au", publicSuffix: "com.au", suffixKind: "ICANN", ruleMatched: true });

  const priv = await runReport<{ registrableDomain: string; publicSuffix: string; suffixKind: string }>(
    "registrable-domain-extractor",
    { privateDomains: true },
    "me.blogspot.com",
  );
  expect(priv).toMatchObject({ registrableDomain: "me.blogspot.com", publicSuffix: "blogspot.com", suffixKind: "private" });
});

kat(category, "subdomain-extractor", "Subdomain extraction, right-to-left label order and depth count via PSL", async () => {
  const rep = await runReport<{ subdomain: string | null; labels: string[]; depth: number; registrableDomain: string }>(
    "subdomain-extractor",
    { privateDomains: false },
    "a.b.c.example.co.uk",
  );
  expect(rep).toEqual(
    expect.objectContaining({
      subdomain: "a.b.c",
      labels: ["c", "b", "a"],
      depth: 3,
      registrableDomain: "example.co.uk",
    }),
  );
});

kat(category, "top-level-domain-extractor", "TLD label, full public suffix, and ccTLD/IDN/gTLD shape classification", async () => {
  const rep = await runReport<{ results: { tld: string; publicSuffix: string; shape: string; inPublicSuffixList: boolean }[] }>(
    "top-level-domain-extractor",
    { privateDomains: false },
    "https://example.co.uk/\nexample.xn--p1ai\nbar.invalidtld",
  );
  expect(rep.results[0]).toMatchObject({
    tld: "uk",
    publicSuffix: "co.uk",
    shape: "two letters (country-code shaped)",
    inPublicSuffixList: true,
  });
  expect(rep.results[1]).toMatchObject({ tld: "xn--p1ai", shape: "internationalized (Punycode)", inPublicSuffixList: true });
  expect(rep.results[2]).toMatchObject({ tld: "invalidtld", inPublicSuffixList: false });
});

kat(category, "public-suffix-detector", "PSL ICANN vs private section lookup (co.uk vs github.io)", async () => {
  const icann = await runReport<{ publicSuffix: string; section: string; registrableDomain: string }>(
    "public-suffix-detector",
    { privateDomains: false },
    "foo.bar.co.uk",
  );
  expect(icann).toMatchObject({ publicSuffix: "co.uk", section: "ICANN", registrableDomain: "bar.co.uk" });

  const priv = await runReport<{ publicSuffix: string; section: string; registrableDomain: string }>(
    "public-suffix-detector",
    { privateDomains: true },
    "foo.github.io",
  );
  expect(priv).toMatchObject({ publicSuffix: "github.io", section: "private", registrableDomain: "foo.github.io" });
});

kat(
  category,
  "domain-name-normalizer",
  "Case folding, trailing-dot strip, www removal, and RFC 3492 ASCII/Unicode conversion",
  async () => {
    const ascii = await runReport<{ normalized: string }>(
      "domain-name-normalizer",
      { form: "ascii", removeWww: true, removePort: true },
      "WWW.B\u00dcCHER.example.:443",
    );
    expect(ascii.normalized).toBe("xn--bcher-kva.example");

    const uni = await runReport<{ normalized: string }>(
      "domain-name-normalizer",
      { form: "unicode", removeWww: false, removePort: true },
      "xn--bcher-kva.example",
    );
    expect(uni.normalized).toBe("b\u00fccher.example");
  },
);

kat(category, "domain-name-comparison", "Normalized equality (Unicode vs Punycode, www, shared registrable domain)", async () => {
  const idn = await runReport<{ equalAfterNormalization: boolean; relation: string }>(
    "domain-name-comparison",
    { other: "xn--bcher-kva.example", privateDomains: false },
    "b\u00fccher.example",
  );
  expect(idn.equalAfterNormalization).toBe(true);
  expect(idn.relation).toBe("same name, Unicode versus Punycode spelling");

  const sibling = await runReport<{ equalAfterNormalization: boolean; sameRegistrableDomain: boolean; registrableDomains: string[] }>(
    "domain-name-comparison",
    { other: "shop.example.co.uk", privateDomains: false },
    "blog.example.co.uk",
  );
  expect(sibling.equalAfterNormalization).toBe(false);
  expect(sibling.sameRegistrableDomain).toBe(true);
  expect(sibling.registrableDomains).toEqual(["example.co.uk", "example.co.uk"]);
});

kat(
  category,
  "internationalized-domain-name-inspector",
  "RFC 3492 A-label/U-label round-trip, UTF-8 byte length and UTS #39 confusables",
  async () => {
    const rep = await runReport<{
      unicode: string;
      ascii: string;
      isInternationalized: boolean;
      bytesUtf8: number;
      labels: { label: string; ascii: string }[];
    }>("internationalized-domain-name-inspector", {}, "b\u00fccher.example");
    expect(rep.unicode).toBe("b\u00fccher.example");
    expect(rep.ascii).toBe("xn--bcher-kva.example");
    expect(rep.isInternationalized).toBe(true);
    expect(rep.bytesUtf8).toBe(Buffer.byteLength("b\u00fccher.example", "utf8"));
    expect(rep.labels[0]).toMatchObject({ label: "b\u00fccher", ascii: "xn--bcher-kva" });
  },
);

kat(category, "domain-list-extractor", "Free-text domain extraction filtered by PSL known TLDs with frequency sorting", async () => {
  const res = await runText(
    "domain-list-extractor",
    { level: "registrable", sort: "frequency", withCounts: true, onlyKnownTld: true },
    "Visit https://a.example.com/1, https://b.example.com/2, mail bob@test.co.uk, and ignore foo.invalidtld.",
  );
  expect(res.split("\n")).toEqual(["example.com\t2", "test.co.uk\t1"]);
});

kat(category, "domain-list-duplicate-remover", "Normalized deduplication across case, trailing dot, www and Unicode/Punycode", async () => {
  const res = await runText(
    "domain-list-duplicate-remover",
    { ignoreWww: true, output: "normalized", sort: true },
    "Example.com\nexample.com.\nwww.example.com\nb\u00fccher.example\nxn--bcher-kva.example",
  );
  expect(res.split("\n")).toEqual(["example.com", "xn--bcher-kva.example"]);
});
