/* Output-correctness known-answer tests (Task A05, URL Batch 1): 48 previously unverified URL tools
 * (parsing/inspection, builders/app links, formatting/canonicalization, syntax checking, and UTM/tracking)
 * asserted against RFC 3986, RFC 6570, WHATWG URL, ISO/IEC 18004 QR, Apple AASA, Android assetlinks,
 * GA4 UTM specification, and independent hand computations. */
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

// --------------------------------------------------------------------------- Parsing & Inspection (7)

kat(category, "url-inspector", "RFC 3986 and WHATWG URL low-level structural checks", async () => {
  const r1 = await runReport<{ input: string; checks: { check: string; result: string; note: string }[] }>(
    "url-inspector",
    { assumeScheme: true, reveal: false },
    "https://User:s3cret@Example.com:443/a/../b//c%2f%252e?x=1",
  );
  const byName = Object.fromEntries(r1.checks.map((c) => [c.check, c.result]));
  expect(r1.input).not.toContain("s3cret");
  expect(byName.whatwgAccepts).toBe("yes");
  expect(byName.asciiOnly).toBe("yes");
  expect(byName.hostHasUpperCase).toBe("yes");
  expect(byName.hasCredentials).toBe("yes");
  expect(byName.explicitDefaultPort).toBe("yes");
  expect(byName.dotSegments).toBe("yes");
  expect(byName.doubleSlashInPath).toBe("yes");
  expect(byName.lowercaseEscapes).toBe("yes");
  expect(byName.encodedSlashOrDot).toBe("yes");
  expect(byName.doubleEncoding).toBe("yes");

  const r2 = await runReport<{ checks: { check: string; result: string }[] }>(
    "url-inspector",
    { assumeScheme: true, reveal: false },
    "http://0x7f.1/admin\\panel",
  );
  const b2 = Object.fromEntries(r2.checks.map((c) => [c.check, c.result]));
  expect(b2.nonDecimalIpv4).toBe("yes");
  expect(b2.backslashes).toBe("yes");
});

kat(category, "url-analyzer", "RFC 3986 hygiene and risk findings (HTTP, credentials, IP, tracking, secret)", async () => {
  const risky = await runReport<{ url: string; findings: { level: string; code: string }[] }>(
    "url-analyzer",
    { assumeScheme: true },
    "http://user:pw@192.168.0.5:8080/Shop_Items/a/b/c/d/e/f?utm_source=x&sid=abc&token=1",
  );
  const codes = risky.findings.map((f) => f.code);
  expect(risky.url).not.toContain("pw");
  expect(codes).toEqual(
    expect.arrayContaining([
      "notHttps",
      "credentialsInUrl",
      "ipHost",
      "customPort",
      "upperCasePath",
      "underscores",
      "deepPath",
      "trackingParameters",
      "sessionId",
      "secretParameters",
    ]),
  );

  const clean = await runReport<{ findings: { code: string }[] }>(
    "url-analyzer",
    { assumeScheme: true },
    "https://example.com/products/shoes",
  );
  expect(clean.findings.map((f) => f.code)).toEqual(["noFindings"]);
});

kat(category, "url-credentials-detector", "RFC 3986 userinfo, query/fragment secret names, and JWT/AWS value shapes", async () => {
  const rep = await runReport<{
    found: number;
    highRisk: number;
    findings: { kind: string; name: string; value: string; risk: string; url: string }[];
  }>(
    "url-credentials-detector",
    { reveal: false },
    [
      "curl https://admin:hunter2@example.com/api?token=abc123&page=1",
      "https://x.test/cb#access_token=eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.abc12345&state=ok",
    ].join("\n"),
  );
  expect(rep.found).toBe(3);
  expect(rep.highRisk).toBe(2); // userinfoPassword + JWT access_token
  expect(rep.findings.map((f) => `${f.kind}:${f.name}`)).toEqual([
    "userinfoPassword:admin",
    "queryParameter:token",
    "fragmentParameter:access_token",
  ]);
  for (const f of rep.findings) {
    expect(f.value).toBe("***");
    expect(f.url).not.toContain("hunter2");
  }
});

kat(category, "url-structure-analyzer", "WHATWG component breakdown, path depth, numeric segment and duplicate params", async () => {
  const rep = await runReport<{
    pathDepth: number;
    pathSegments: { level: number; segment: string; numeric: boolean }[];
    parameterCount: number;
    uniqueParameterNames: number;
    repeatedParameters: string[];
    hostLabels: number;
    hasFileName: boolean;
  }>(
    "url-structure-analyzer",
    { assumeScheme: true, reveal: false },
    "https://user:pw@api.example.com:8443/v2/users/42/orders?status=open&page=2&page=3#list",
  );
  expect(rep.pathDepth).toBe(4);
  expect(rep.pathSegments).toEqual([
    { level: 1, segment: "v2", numeric: false },
    { level: 2, segment: "users", numeric: false },
    { level: 3, segment: "42", numeric: true },
    { level: 4, segment: "orders", numeric: false },
  ]);
  expect(rep.parameterCount).toBe(3);
  expect(rep.uniqueParameterNames).toBe(2);
  expect(rep.repeatedParameters).toEqual(["page"]);
  expect(rep.hostLabels).toBe(3);
  expect(rep.hasFileName).toBe(false);
});

kat(category, "url-comparison-tool", "RFC 3986 section 6 normalization equivalence and WHATWG same-origin rules", async () => {
  const reordered = await runReport<{
    identical: boolean;
    equivalentRfc3986: boolean;
    sameOrigin: boolean;
    sameQueryParameters: boolean;
    parameterDifferences: string[];
  }>(
    "url-comparison-tool",
    { assumeScheme: true, reveal: false },
    "HTTP://Example.COM:80/a/./b/../c?x=1&y=2\nhttp://example.com/a/c?y=2&x=1",
  );
  expect(reordered.identical).toBe(false);
  expect(reordered.sameOrigin).toBe(true);
  expect(reordered.sameQueryParameters).toBe(true);
  expect(reordered.parameterDifferences).toEqual([]);

  const equiv = await runReport<{
    identical: boolean;
    equivalentRfc3986: boolean;
    equalInBrowser: boolean;
    sameOrigin: boolean;
  }>("url-comparison-tool", { assumeScheme: true, reveal: false }, "HTTP://Example.COM:80/a/./b/../c?x=1\nhttp://example.com/a/c?x=1");
  expect(equiv.identical).toBe(false);
  expect(equiv.equivalentRfc3986).toBe(true);
  expect(equiv.equalInBrowser).toBe(true);
  expect(equiv.sameOrigin).toBe(true);
});

kat(category, "url-format-detector", "RFC 3986 section 4.2 reference kinds and common address formats", async () => {
  const rep = await runReport<{
    total: number;
    results: { format: string; absolute: boolean }[];
  }>(
    "url-format-detector",
    {},
    [
      "https://example.com/a",
      "//cdn.example.com/x.js",
      "/images/a.png",
      "../up.html",
      "?page=2",
      "#top",
      "mailto:me@example.com",
      "urn:isbn:0451450523",
      "example.com/path",
      "C:\\Users\\me\\a.txt",
    ].join("\n"),
  );
  expect(rep.total).toBe(10);
  expect(rep.results.map((r) => [r.format, r.absolute])).toEqual([
    ["webUrl", true],
    ["schemeRelative", false],
    ["absolutePath", false],
    ["relativePath", false],
    ["queryOnly", false],
    ["fragmentOnly", false],
    ["mailto", true],
    ["urn", true],
    ["hostAndPath", false],
    ["windowsPath", false],
  ]);
});

kat(category, "url-character-analyzer", "RFC 3986 character classes, UTS #39 mixed scripts and U+200B detection", async () => {
  // 'а' is Cyrillic U+0430, '\u200b' is ZERO WIDTH SPACE.
  const rep = await runReport<{
    asciiOnly: boolean;
    hostScripts: string[];
    mixedScriptHost: boolean;
    hasInvisibleOrBidi: boolean;
    notableCharacters: { codePoint: string; class: string }[];
  }>("url-character-analyzer", {}, "https://ex\u0430mple.com/a b?q=caf\u00e9\u200b#x");
  expect(rep.asciiOnly).toBe(false);
  expect(rep.hostScripts).toEqual(["Latin", "Cyrillic"]);
  expect(rep.mixedScriptHost).toBe(true);
  expect(rep.hasInvisibleOrBidi).toBe(true);
  const cps = rep.notableCharacters.map((n) => `${n.codePoint}:${n.class}`);
  expect(cps).toContain("U+0430:nonAscii");
  expect(cps).toContain("U+0020:unsafe");
  expect(cps).toContain("U+00E9:nonAscii");
  expect(cps).toContain("U+200B:invisible");
});

// --------------------------------------------------------------------------- Builders & App Links (13)

kat(category, "uri-builder", "RFC 3986 generic URI assembly (URN without host and HTTP with encoding)", async () => {
  expect(await runText("uri-builder", { scheme: "urn", host: "", path: "isbn:0451450523" })).toBe("urn:isbn:0451450523");
  expect(
    await runText("uri-builder", {
      scheme: "https",
      username: "me",
      password: "secret",
      showPassword: false,
      host: "Example.COM",
      port: "8080",
      path: "/a b/c",
      query: "x=1&y=a b",
      fragment: "sec 2",
    }),
  ).toBe("https://me:***@Example.COM:8080/a%20b/c?x=1&y=a%20b#sec%202");
});

kat(category, "custom-url-generator", "Placeholder substitution ({1}, {2}, {value}, {index}) with RFC 3986 encoding", async () => {
  const cols = await runText(
    "custom-url-generator",
    { pattern: "https://shop.example/{1}?color={2}&n={index}", separator: ",", encode: "component" },
    "shoes,red\nbag & co,sky blue",
  );
  expect(cols.split("\n")).toEqual([
    "https://shop.example/shoes?color=red&n=1",
    "https://shop.example/bag%20%26%20co?color=sky%20blue&n=2",
  ]);
});

kat(
  category,
  "dynamic-url-generator",
  "Deterministic {index}, {date}, {datetime}, {timestamp} expansion from ISO 8601 fixedTime",
  async () => {
    const iso = "2026-03-04T05:06:07Z";
    const expectedEpoch = Math.floor(Date.parse(iso) / 1000);
    const res = await runText("dynamic-url-generator", {
      base: "https://cdn.example.com/a.js?v=1",
      params: "id={index}\nt={timestamp}\nd={date}",
      count: 2,
      start: 10,
      fixedTime: iso,
    });
    expect(res.split("\n")).toEqual([
      `https://cdn.example.com/a.js?v=1&id=10&t=${expectedEpoch}&d=2026-03-04`,
      `https://cdn.example.com/a.js?v=1&id=11&t=${expectedEpoch}&d=2026-03-04`,
    ]);
  },
);

kat(category, "url-fragment-builder", "RFC 3986 fragment encoding and WICG Scroll-to-Text Fragment directive", async () => {
  expect(await runText("url-fragment-builder", { mode: "anchor", base: "https://example.com/docs#old" }, "section 2")).toBe(
    "https://example.com/docs#section%202",
  );

  expect(
    await runText(
      "url-fragment-builder",
      { mode: "textDirective", prefix: "Ch-1", suffix: "end", base: "https://example.com/story" },
      "hello world\nnext line",
    ),
  ).toBe("https://example.com/story#:~:text=Ch%2D1-,hello%20world,next%20line,-end");
});

kat(category, "url-template-builder", "RFC 6570 URI Template syntax for segments, label path style, and & query continuation", async () => {
  expect(
    await runText("url-template-builder", {
      base: "https://api.example.com/users",
      pathVariables: "id",
      queryVariables: "page\nlimit",
      pathStyle: "segments",
    }),
  ).toBe("https://api.example.com/users/{id}{?page,limit}");

  expect(
    await runText("url-template-builder", {
      base: "https://example.com/search?lang=en",
      pathVariables: "path*",
      queryVariables: "q\nsort",
      pathStyle: "label",
    }),
  ).toBe("https://example.com/search?lang=en{/path*}{&q,sort}");
});

kat(category, "url-pattern-generator", "Segment shape inference (digits, UUID, ISO date) in Express and OpenAPI syntax", async () => {
  const rep = await runReport<{ patterns: number; urls: number; results: { pattern: string; count: number }[] }>(
    "url-pattern-generator",
    { style: "openapi", keepHost: false },
    [
      "https://example.com/users/42/orders/7",
      "https://example.com/users/43/orders/9",
      "https://example.com/posts/2026-01-05/hello-world",
      "https://example.com/items/550e8400-e29b-41d4-a716-446655440000",
    ].join("\n"),
  );
  expect(rep.patterns).toBe(3);
  expect(rep.urls).toBe(4);
  const byPat = Object.fromEntries(rep.results.map((r) => [r.pattern, r.count]));
  expect(byPat["/users/{id}/orders/{id2}"]).toBe(2);
  expect(byPat["/posts/{date}/hello-world"]).toBe(1);
  expect(byPat["/items/{uuid}"]).toBe(1);
});

kat(
  category,
  "seo-friendly-url-generator",
  "Slug transliteration, English stop-word removal, maxWords and folder/date path join",
  async () => {
    const out = await runText(
      "seo-friendly-url-generator",
      { baseUrl: "https://example.com/", folder: "offers", datePath: "2026/06", maxWords: 4, stopWords: true, trailingSlash: true },
      "The Best Café Guide for Summer Travelers",
    );
    // Stop words "The", "for" removed -> ["best", "cafe", "guide", "summer", "travelers"] -> first 4 -> "best-cafe-guide-summer".
    expect(out).toBe("https://example.com/offers/2026/06/best-cafe-guide-summer/");
  },
);

kat(category, "canonical-url-generator", "Canonical URL rules and HTML link / HTTP Link header / Sitemap loc output formats", async () => {
  expect(
    await runText(
      "canonical-url-generator",
      {
        https: true,
        www: "remove",
        trailingSlash: "keep",
        stripTracking: true,
        sortQuery: true,
        stripFragment: true,
        removeIndex: true,
        lowercasePath: false,
        allowParams: "",
        format: "url",
      },
      "http://www.Example.com/Shop/index.html?utm_source=x&b=2&a=1#reviews",
    ),
  ).toBe("https://example.com/Shop/?a=1&b=2");

  expect(
    await runText(
      "canonical-url-generator",
      {
        https: true,
        www: "remove",
        trailingSlash: "keep",
        stripTracking: true,
        sortQuery: true,
        stripFragment: true,
        removeIndex: true,
        lowercasePath: false,
        allowParams: "id",
        format: "linkTag",
      },
      "https://example.com/p?id=7&sort=asc&ref=abc",
    ),
  ).toBe('<link rel="canonical" href="https://example.com/p?id=7">');
});

kat(category, "deep-link-generator", "Custom URI scheme and Android Chrome intent:// fallback syntax", async () => {
  const rep = await runReport<{ customSchemeLink: string; androidIntentUrl: string; webFallback: string }>("deep-link-generator", {
    scheme: "myapp",
    host: "product",
    path: "/42",
    params: "ref=ad",
    androidPackage: "com.example.app",
    fallbackUrl: "https://example.com/product/42",
  });
  expect(rep.customSchemeLink).toBe("myapp://product/42?ref=ad");
  expect(rep.androidIntentUrl).toBe(
    "intent://product/42?ref=ad#Intent;scheme=myapp;package=com.example.app;S.browser_fallback_url=https%3A%2F%2Fexample.com%2Fproduct%2F42;end",
  );
  expect(rep.webFallback).toBe("https://example.com/product/42");
});

kat(category, "universal-link-generator", "Apple AASA JSON schema (applinks.details.appIDs and exclude components)", async () => {
  const rep = await runReport<{ hostAt: string; entitlement: string; file: string; exampleLink: string }>("universal-link-generator", {
    domain: "Example.COM",
    appId: "ABCDE12345.com.example.app",
    paths: "/products/*\nNOT /products/private/*",
  });
  expect(rep.hostAt).toBe("https://example.com/.well-known/apple-app-site-association");
  expect(rep.entitlement).toBe("applinks:example.com");
  expect(JSON.parse(rep.file)).toEqual({
    applinks: {
      details: [
        {
          appIDs: ["ABCDE12345.com.example.app"],
          components: [{ "/": "/products/*" }, { "/": "/products/private/*", exclude: true }],
        },
      ],
    },
  });
  expect(rep.exampleLink).toBe("https://example.com/products/example");
});

kat(
  category,
  "android-app-link-generator",
  "Digital Asset Links assetlinks.json schema and autoVerify AndroidManifest intent-filter",
  async () => {
    const fp = "14:6D:E9:83:C5:73:06:50:D8:EE:B9:95:2F:34:FC:64:16:A0:83:42:E6:1D:BE:A8:8A:04:96:B2:3F:CF:44:E5";
    const rep = await runReport<{ hostAt: string; assetlinks: string; intentFilter: string; verifyCommand: string }>(
      "android-app-link-generator",
      {
        domain: "example.com",
        package: "com.example.app",
        fingerprints: fp.toLowerCase(),
        pathPrefix: "/products",
      },
    );
    expect(rep.hostAt).toBe("https://example.com/.well-known/assetlinks.json");
    expect(JSON.parse(rep.assetlinks)).toEqual([
      {
        relation: ["delegate_permission/common.handle_all_urls"],
        target: { namespace: "android_app", package_name: "com.example.app", sha256_cert_fingerprints: [fp] },
      },
    ]);
    expect(rep.intentFilter).toContain('android:autoVerify="true"');
    expect(rep.intentFilter).toContain('android:host="example.com" android:pathPrefix="/products"');
    expect(rep.verifyCommand).toBe("adb shell pm get-app-links com.example.app");
  },
);

kat(category, "mobile-app-url-scheme-generator", "RFC 3986 custom scheme URI, iOS CFBundleURLTypes and Android intent-filter", async () => {
  const rep = await runReport<{ link: string; warnings: string[]; iosInfoPlist: string; androidIntentFilter: string }>(
    "mobile-app-url-scheme-generator",
    { scheme: "com-example-app", host: "open", path: "/item/7", params: "source=email" },
  );
  expect(rep.link).toBe("com-example-app://open/item/7?source=email");
  expect(rep.warnings).toEqual([]);
  expect(rep.iosInfoPlist).toContain("<string>com-example-app</string>");
  expect(rep.androidIntentFilter).toContain('android:scheme="com-example-app" android:host="open"');
});

kat(category, "qr-code-url-generator", "ISO/IEC 18004 QR SVG dimensions (21+4k modules) and top-left 7-module finder bar", async () => {
  const svg = await runText(
    "qr-code-url-generator",
    { errorCorrection: "M", scale: 8, border: 4, dark: "#1a1a2e", light: "#f5f5f5" },
    "https://example.com/menu?table=5",
  );
  expect(svg).toContain('xmlns="http://www.w3.org/2000/svg"');
  expect(svg).toContain('fill="#f5f5f5"');
  expect(svg).toContain('fill="#1a1a2e"');
  const m = /width="(\d+)" height="(\d+)"/.exec(svg);
  expect(m).not.toBeNull();
  const side = Number(m![1]);
  expect(Number(m![2])).toBe(side);
  // side = (modules + 2*border) * scale; QR module count is 21 + 4*(version - 1).
  const modules = side / 8 - 8;
  expect(modules).toBeGreaterThanOrEqual(21);
  expect((modules - 21) % 4).toBe(0);
  // Top-left 7x7 finder pattern starts with a 7-module horizontal dark run at (border*scale, border*scale) = (32, 32).
  expect(svg).toContain("M32 32h56v8h-56z");
});

// --------------------------------------------------------------------------- Formatting & Syntax Checking (5)

kat(category, "url-formatter", "RFC 3986 compact/readable/multiline/markdown/html layouts with proper escaping", async () => {
  expect(await runText("url-formatter", { layout: "readable", sortQuery: true }, "HTTP://Example.COM/caf%C3%A9/a%20b?z=1&a=2#top")).toBe(
    "http://example.com/caf\u00e9/a%20b?a=2&z=1#top",
  );

  expect(await runText("url-formatter", { layout: "multiline", sortQuery: false }, "https://example.com/search?q=url&page=2#results")).toBe(
    "https://example.com/search\n  ?q=url\n  &page=2\n  #results",
  );

  expect(await runText("url-formatter", { layout: "markdown", sortQuery: false }, "HTTP://Example.COM/a(b)/")).toBe(
    "[example.com/a(b)](http://example.com/a%28b%29/)",
  );

  expect(await runText("url-formatter", { layout: "html", sortQuery: false }, "https://example.com/a?x=1&y=2")).toBe(
    '<a href="https://example.com/a?x=1&amp;y=2">example.com/a?x=1&amp;y=2</a>',
  );
});

kat(
  category,
  "url-canonicalizer",
  "SEO canonicalization rules (HTTPS upgrade, www strip, index removal, query allow-list/sort)",
  async () => {
    expect(
      await runText(
        "url-canonicalizer",
        {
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
        },
        "http://www.Example.com/shop/index.html?utm_source=a&b=2&a=1#x",
      ),
    ).toBe("https://example.com/shop/?a=1&b=2");

    const table = await runReport<{ total: number; changed: number; results: { canonical: string }[] }>(
      "url-canonicalizer",
      {
        https: true,
        www: "remove",
        trailingSlash: "remove",
        stripTracking: true,
        sortQuery: true,
        stripFragment: true,
        removeIndex: true,
        lowercasePath: false,
        allowParams: "id",
        output: "table",
      },
      "https://example.com/p/?id=3&ref=x",
    );
    expect(table.total).toBe(1);
    expect(table.changed).toBe(1);
    expect(table.results[0].canonical).toBe("https://example.com/p?id=3");
  },
);

kat(
  category,
  "url-sanitizer",
  "OWASP scheme allow-list, obfuscated javascript: rejection, credential stripping and HTML-unsafe encoding",
  async () => {
    const out = await runText(
      "url-sanitizer",
      { allowedSchemes: "http,https,mailto,tel", allowRelative: true, removeCredentials: true, replacement: "#" },
      [
        "https://example.com/a?x=<script>",
        "java\tscript:alert(1)",
        "&#106;avascript:alert(1)",
        "https://me:pw@example.com/",
        "/relative/path",
      ].join("\n"),
    );
    expect(out.split("\n")).toEqual(["https://example.com/a?x=%3Cscript%3E", "#", "#", "https://example.com/", "/relative/path"]);
  },
);

kat(category, "url-batch-formatter", "Batch RFC 3986 normalization, tracking/fragment stripping, and deduplication", async () => {
  const out = await runText(
    "url-batch-formatter",
    { removeTracking: true, removeFragment: true, dedupe: true, sortLines: false, output: "lines" },
    ["HTTP://Example.com:80/a/./b?utm_source=x&b=1", "http://example.com/a/b?b=1", "https://example.com/c#top"].join("\n"),
  );
  expect(out.split("\n")).toEqual(["http://example.com/a/b?b=1", "https://example.com/c"]);
});

kat(category, "url-syntax-checker", "RFC 3986 first offending character column and WHATWG parser agreement", async () => {
  const bad = await runReport<{ valid: boolean; firstErrorColumn: number | string; issues: string[]; whatwg: string }>(
    "url-syntax-checker",
    {},
    "https://example.com:80a/path with space?x=%zz#frag",
  );
  expect(bad.valid).toBe(false);
  // First invalid RFC 3986 character is the space at 0-based index 28 -> 1-based column 29.
  expect(bad.firstErrorColumn).toBe(29);
  expect(bad.issues.length).toBeGreaterThan(0);
  expect(bad.whatwg).toBe("rejected");

  const ok = await runReport<{ valid: boolean; firstErrorColumn: number | string; issues: string[]; whatwg: string }>(
    "url-syntax-checker",
    {},
    "https://example.com/ok?a=1#h",
  );
  expect(ok.valid).toBe(true);
  expect(ok.firstErrorColumn).toBe("");
  expect(ok.issues).toEqual([]);
  expect(ok.whatwg).toBe("accepted as https://example.com/ok?a=1#h");
});

// --------------------------------------------------------------------------- UTM & Tracking Parameters (23)

kat(category, "utm-url-builder", "GA4 UTM parameter assembly preserving existing query params and fragment", async () => {
  expect(
    await runText(
      "utm-url-builder",
      {
        source: "Newsletter",
        medium: "Email",
        campaign: "Spring Sale",
        content: "header link",
        lowercase: true,
        spaces: "hyphen",
        overwrite: true,
      },
      "https://example.com/landing?ref=1#pricing",
    ),
  ).toBe(
    "https://example.com/landing?ref=1&utm_source=newsletter&utm_medium=email&utm_campaign=spring-sale&utm_content=header-link#pricing",
  );
});

kat(category, "utm-campaign-url-generator", "Multi-channel Cartesian expansion of source:medium pairs per base URL", async () => {
  const res = await runText(
    "utm-campaign-url-generator",
    { channels: "newsletter:email\nfacebook:social", campaign: "Launch 2026", content: "cta", lowercase: true, spaces: "hyphen" },
    "https://example.com/launch",
  );
  expect(res.split("\n")).toEqual([
    "https://example.com/launch?utm_source=newsletter&utm_medium=email&utm_campaign=launch-2026&utm_content=cta",
    "https://example.com/launch?utm_source=facebook&utm_medium=social&utm_campaign=launch-2026&utm_content=cta",
  ]);
});

kat(category, "utm-parameter-generator", "Standalone UTM query string encoding (hyphen vs percent, case sensitivity)", async () => {
  expect(
    await runText("utm-parameter-generator", {
      source: "X",
      medium: "Social",
      campaign: "Launch",
      term: "new product",
      content: "a/b test",
      spaces: "percent",
      lowercase: false,
    }),
  ).toBe("utm_source=X&utm_medium=Social&utm_campaign=Launch&utm_term=new%20product&utm_content=a%2Fb%20test");
});

kat(category, "utm-parameter-extractor", "Exact UTM parameter extraction, wrong-case flagging, and clean URL reconstruction", async () => {
  const rep = await runReport<{
    urls: number;
    tagged: number;
    results: { utm: Record<string, string>; otherParameters: Record<string, string>; wrongCaseNames: string[]; cleanUrl: string }[];
  }>("utm-parameter-extractor", {}, "https://example.com/a?utm_source=news&utm_medium=email&UTM_Campaign=Spring&id=7#top");
  expect(rep.urls).toBe(1);
  expect(rep.tagged).toBe(1);
  expect(rep.results[0].utm).toEqual({ utm_source: "news", utm_medium: "email" });
  expect(rep.results[0].otherParameters).toEqual({ id: "7" });
  expect(rep.results[0].wrongCaseNames).toEqual(["UTM_Campaign"]);
  expect(rep.results[0].cleanUrl).toBe("https://example.com/a?UTM_Campaign=Spring&id=7#top");
});

kat(category, "utm-parameter-validator", "GA4 required tags, lowercase name rule, PII email rejection and strict advice gate", async () => {
  const pass = await runReport<{ result: string; errors: string[]; advice: string[] }>(
    "utm-parameter-validator",
    { strict: true },
    "https://example.com/?utm_source=google&utm_medium=cpc&utm_campaign=brand",
  );
  expect(pass.result).toBe("pass");
  expect(pass.errors).toEqual([]);
  expect(pass.advice).toEqual([]);

  const failRep = await runReport<{ result: string; errors: string[] }>(
    "utm-parameter-validator",
    { strict: false },
    "https://example.com/?utm_source=alice@example.com&UTM_Medium=email&utm_campaign=",
  );
  expect(failRep.result).toBe("fail");
  expect(failRep.errors.some((e) => e.includes("missing utm_medium"))).toBe(true);
  expect(failRep.errors.some((e) => e.includes("e-mail address"))).toBe(true);
  expect(failRep.errors.some((e) => e.includes("utm_campaign is empty"))).toBe(true);
});

kat(category, "utm-parameter-editor", "Atomic rename, remove, and set operations preserving untouched parameters", async () => {
  expect(
    await runText(
      "utm-parameter-editor",
      { rename: "src=utm_source", remove: "utm_term", set: "utm_medium=email\nutm_campaign=Spring Sale", spaces: "hyphen" },
      "https://example.com/?src=news&utm_term=old&id=7#sec",
    ),
  ).toBe("https://example.com/?utm_source=news&id=7&utm_medium=email&utm_campaign=Spring-Sale#sec");
});

kat(category, "utm-parameter-remover", "Selective and full utm_ removal with keep list and fragment preservation", async () => {
  expect(
    await runText(
      "utm-parameter-remover",
      { only: "", keep: "utm_source" },
      "https://example.com/p?id=7&utm_source=a&utm_medium=b&utm_campaign=c#top",
    ),
  ).toBe("https://example.com/p?id=7&utm_source=a#top");
});

kat(category, "utm-url-comparison", "Page equivalence and tracking-only diff detection between two tagged URLs", async () => {
  const rep = await runReport<{
    samePage: boolean;
    onlyTrackingDiffers: boolean;
    addedInSecond: string[];
    removedInSecond: string[];
    changed: { name: string; first: string; second: string }[];
    identical: boolean;
  }>("utm-url-comparison", { other: "https://example.com/p/?id=1&utm_source=b&utm_term=x" }, "https://example.com/p?utm_source=a&id=1");
  expect(rep.samePage).toBe(true);
  expect(rep.onlyTrackingDiffers).toBe(true);
  expect(rep.addedInSecond).toEqual(["utm_term"]);
  expect(rep.removedInSecond).toEqual([]);
  expect(rep.changed).toEqual([{ name: "utm_source", first: "a", second: "b" }]);
  expect(rep.identical).toBe(false);
});

kat(category, "bulk-utm-url-generator", "CSV table parsing with default fallback values and JSON serialization", async () => {
  const raw = await runText(
    "bulk-utm-url-generator",
    { source: "default-src", medium: "social", campaign: "spring", format: "json", lowercase: true, spaces: "hyphen" },
    "url,source,medium,campaign,content\nhttps://example.com/a,newsletter,email,spring,hero\nhttps://example.com/b,facebook,,,",
  );
  const rows = JSON.parse(raw) as { url: string; source: string; medium: string; campaign: string; content: string }[];
  expect(rows).toHaveLength(2);
  expect(rows[0].url).toBe("https://example.com/a?utm_source=newsletter&utm_medium=email&utm_campaign=spring&utm_content=hero");
  expect(rows[1].url).toBe("https://example.com/b?utm_source=facebook&utm_medium=social&utm_campaign=spring");
});

kat(category, "campaign-tracking-url-generator", "Custom prefix (Matomo mtm_) and custom parameter names", async () => {
  expect(
    await runText(
      "campaign-tracking-url-generator",
      {
        prefix: "mtm_",
        sourceName: "source",
        mediumName: "medium",
        campaignName: "campaign",
        source: "x",
        medium: "social",
        campaign: "launch",
        term: "kw",
        lowercase: true,
        spaces: "hyphen",
      },
      "https://example.com/p",
    ),
  ).toBe("https://example.com/p?mtm_source=x&mtm_medium=social&mtm_campaign=launch&mtm_term=kw");
});

kat(
  category,
  "google-analytics-campaign-url-builder",
  "GA4 extended parameters and strict rejection when required UTM fields are empty",
  async () => {
    expect(
      await runText(
        "google-analytics-campaign-url-builder",
        {
          source: "linkedin",
          medium: "paid-social",
          campaign: "b2b",
          source_platform: "linkedin",
          creative_format: "carousel",
          marketing_tactic: "prospecting",
          lowercase: true,
          spaces: "hyphen",
        },
        "https://example.com/",
      ),
    ).toBe(
      "https://example.com/?utm_source=linkedin&utm_medium=paid-social&utm_campaign=b2b&utm_source_platform=linkedin&utm_creative_format=carousel&utm_marketing_tactic=prospecting",
    );

    await expect(
      run(category, "google-analytics-campaign-url-builder", { source: "linkedin", medium: "", campaign: "b2b" }, "https://example.com/"),
    ).rejects.toThrow();
  },
);

kat(category, "social-media-campaign-url-builder", "Organic (social) vs paid (paid-social) medium mapping per network preset", async () => {
  expect(
    await runText(
      "social-media-campaign-url-builder",
      { network: "tiktok", kind: "paid", campaign: "launch", content: "v1", lowercase: true, spaces: "hyphen" },
      "https://example.com/",
    ),
  ).toBe("https://example.com/?utm_source=tiktok&utm_medium=paid-social&utm_campaign=launch&utm_content=v1");
});

kat(category, "email-campaign-url-builder", "Fixed utm_medium=email with sender source and link position content", async () => {
  expect(
    await runText(
      "email-campaign-url-builder",
      { source: "welcome-flow", campaign: "June News", content: "hero-button", id: "em-1", lowercase: true, spaces: "hyphen" },
      "https://example.com/offer",
    ),
  ).toBe("https://example.com/offer?utm_source=welcome-flow&utm_medium=email&utm_campaign=june-news&utm_content=hero-button&utm_id=em-1");
});

kat(
  category,
  "affiliate-link-builder",
  "Amazon tag preset, sub-tag parameter, and rel='sponsored nofollow noopener' HTML output",
  async () => {
    const html = await runText(
      "affiliate-link-builder",
      { preset: "amazon-tag", affiliateId: "mysite-20", subParam: "ascsubtag", subId: "post-7", format: "html" },
      "https://www.amazon.com/dp/B000000000",
    );
    expect(html).toContain('href="https://www.amazon.com/dp/B000000000?tag=mysite-20&amp;ascsubtag=post-7"');
    expect(html).toContain('rel="sponsored nofollow noopener"');
  },
);

kat(category, "referral-link-generator", "Per-code link fan-out preserving existing query parameters", async () => {
  const res = await runText("referral-link-generator", { param: "invite", codes: "anna\nbob" }, "https://example.com/join?plan=pro");
  expect(res.split("\n")).toEqual(["https://example.com/join?plan=pro&invite=anna", "https://example.com/join?plan=pro&invite=bob"]);
});

kat(
  category,
  "referral-parameter-extractor",
  "Built-in referral/affiliate names and custom extraNames extraction with code tally",
  async () => {
    const rep = await runReport<{
      urls: number;
      withReferral: number;
      results: { referral: Record<string, string> }[];
    }>(
      "referral-parameter-extractor",
      { extraNames: "friend" },
      "https://example.com/?ref=anna&utm_source=x\nhttps://example.com/?partner=acme&friend=bob",
    );
    expect(rep.urls).toBe(2);
    expect(rep.withReferral).toBe(2);
    expect(rep.results[0].referral).toEqual({ ref: "anna" });
    expect(rep.results[1].referral).toEqual({ partner: "acme", friend: "bob" });
  },
);

kat(
  category,
  "tracking-parameter-detector",
  "Multi-vendor tracking parameter identification (Google, Meta, Mailchimp, Microsoft)",
  async () => {
    const rep = await runReport<{
      urls: number;
      withTracking: number;
      results: { count: number; trackingParameters: { name: string; vendor: string }[] }[];
    }>("tracking-parameter-detector", {}, "https://example.com/p?id=3&utm_source=a&fbclid=IwAR1&gclid=Cj0K&msclkid=9");
    expect(rep.urls).toBe(1);
    expect(rep.withTracking).toBe(1);
    expect(rep.results[0].count).toBe(4);
    const vendors = Object.fromEntries(rep.results[0].trackingParameters.map((t) => [t.name, t.vendor]));
    expect(vendors.fbclid).toBe("facebook");
    expect(vendors.gclid).toBe("google");
    expect(vendors.msclkid).toBe("microsoft");
  },
);

kat(category, "tracking-parameter-cleaner", "All-vendor tracking strip with keep protection and alsoRemove extension", async () => {
  expect(
    await runText(
      "tracking-parameter-cleaner",
      { keep: "cid", alsoRemove: "ref" },
      "https://example.com/p?id=3&ref=x&cid=9&utm_source=a&fbclid=IwAR1&gclid=Cj0K#top",
    ),
  ).toBe("https://example.com/p?id=3&cid=9#top");
});

kat(
  category,
  "facebook-tracking-parameter-remover",
  "Meta-only parameter strip (fbclid, igsh, mibextid) preserving non-Meta params",
  async () => {
    expect(
      await runText(
        "facebook-tracking-parameter-remover",
        {},
        "https://example.com/a?fbclid=IwAR0abc&igsh=MWx&mibextid=xyz&utm_source=ig&id=5",
      ),
    ).toBe("https://example.com/a?utm_source=ig&id=5");
  },
);

kat(
  category,
  "google-tracking-parameter-remover",
  "Google/UTM-only strip (gclid, _ga, utm_*) preserving Meta and content params",
  async () => {
    expect(
      await runText("google-tracking-parameter-remover", {}, "https://example.com/a?gclid=Cj0&utm_source=g&_ga=2.1&fbclid=keep&page=2"),
    ).toBe("https://example.com/a?fbclid=keep&page=2");
  },
);

kat(category, "microsoft-tracking-parameter-remover", "Microsoft Advertising msclkid strip preserving other parameters", async () => {
  expect(await runText("microsoft-tracking-parameter-remover", {}, "https://example.com/a?msclkid=abc123&utm_source=bing&id=2")).toBe(
    "https://example.com/a?utm_source=bing&id=2",
  );
});

kat(category, "marketing-url-formatter", "Canonical UTM ordering, lowercasing, deduplication, empty drop and space style", async () => {
  expect(
    await runText(
      "marketing-url-formatter",
      { lowercase: true, spaces: "hyphen" },
      "https://example.com/p?id=1&UTM_Source=News&utm_medium=Email&utm_campaign=Spring Sale&utm_term=&utm_source=dup",
    ),
  ).toBe("https://example.com/p?utm_source=news&utm_medium=email&utm_campaign=spring-sale&id=1");
});

kat(category, "campaign-url-exporter", "CSV formula-injection neutralization (=+-@ prefix) and JSON table export", async () => {
  const csv = await runText(
    "campaign-url-exporter",
    { format: "csv" },
    "https://example.com/a?utm_source=news&utm_medium=email&utm_campaign==CMD()",
  );
  expect(csv.split("\n")[0]).toBe("landing_url,utm_source,utm_medium,utm_campaign,utm_id,utm_term,utm_content,tagged_url");
  expect(csv.split("\n")[1]).toContain(",'=CMD(),");

  const json = await runText(
    "campaign-url-exporter",
    { format: "json" },
    "https://example.com/a?utm_source=news&utm_medium=email&utm_campaign=spring&id=1",
  );
  const parsed = JSON.parse(json) as Record<string, string>[];
  expect(parsed).toEqual([
    {
      landing_url: "https://example.com/a?id=1",
      tagged_url: "https://example.com/a?utm_source=news&utm_medium=email&utm_campaign=spring&id=1",
      utm_source: "news",
      utm_medium: "email",
      utm_campaign: "spring",
      utm_id: "",
      utm_term: "",
      utm_content: "",
    },
  ]);
});
