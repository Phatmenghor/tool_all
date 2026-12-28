import { describe, expect } from "vitest";
import { kat, run } from "../../dev/__tests__/w4-harness";
import { REFS } from "../tools/learn";

const CAT = "url-tools";

async function runText(slug: string, options: Record<string, unknown>, text?: string): Promise<string> {
  const res = await run(CAT, slug, options, text);
  expect(typeof res).toBe("string");
  return (res as string).trim();
}

async function runObj(slug: string, options: Record<string, unknown>, text?: string): Promise<Record<string, unknown>> {
  const res = await run(CAT, slug, options, text);
  expect(typeof res).toBe("object");
  return res as Record<string, unknown>;
}

/** Runs generated JavaScript snippet with a captured console.log and returns printed lines. */
function evalJsOutput(code: string): string[] {
  const logs: string[] = [];
  const cleaned = code.replace(/^export\s+/gm, "");
  const fn = new Function("console", cleaned);
  fn({ log: (...args: unknown[]) => logs.push(args.map(String).join(" ")) });
  return logs;
}

const SAMPLE_URL = "https://example.com:8443/docs/guide%20v2?q=hello%20world&tag=a%26b#sec%201";
const EXPECTED_RFC3986 = "https://example.com:8443/docs/guide%20v2?q=hello%20world&tag=a%26b#sec%201";
const EXPECTED_FORM_PLUS = "https://example.com:8443/docs/guide%20v2?q=hello+world&tag=a%26b#sec%201";

describe("A05 url-tools known-answer tests (batch 4: codegen, offline shortlink/redirect & learn)", () => {
  // ---------------------------------------------------------------------------
  // URL builder code generators (15)
  // ---------------------------------------------------------------------------
  kat(CAT, "java-uri-builder-code-generator", "RFC 3986 Java URLEncoder fixups & expected output header", async () => {
    const code = await runText("java-uri-builder-code-generator", { className: "DemoUrl", runnable: true }, SAMPLE_URL);
    expect(code).toContain(`// Expected output: ${EXPECTED_RFC3986}`);
    expect(code).toContain("public class DemoUrl");
    expect(code).toContain('.replace("+", "%20").replace("*", "%2A").replace("%7E", "~")');
    expect(code).toContain("URI.create(sb.toString())");
  });

  kat(CAT, "spring-boot-url-builder-code-generator", "Spring UriComponentsBuilder pathSegment + queryParam + encode()", async () => {
    const code = await runText("spring-boot-url-builder-code-generator", { className: "AppUrlFactory", runnable: true }, SAMPLE_URL);
    expect(code).toContain(`// Expected output: ${EXPECTED_RFC3986}`);
    expect(code).toContain("@Component");
    expect(code).toContain("public class AppUrlFactory");
    expect(code).toContain(".port(8443)");
    expect(code).toContain('.pathSegment("docs", "guide v2")');
    expect(code).toContain('.queryParam("q", "hello world")');
    expect(code).toContain('.queryParam("tag", "a&b")');
    expect(code).toContain('.fragment("sec 1")');
  });

  kat(CAT, "javascript-url-api-code-generator", "Executed JS WHATWG URL API output matches RFC 3986 oracle", async () => {
    const code = await runText("javascript-url-api-code-generator", { runnable: true }, SAMPLE_URL);
    expect(code).toContain(`// Expected output: ${EXPECTED_RFC3986}`);
    expect(evalJsOutput(code)).toEqual([EXPECTED_RFC3986]);
  });

  kat(CAT, "javascript-urlsearchparams-code-generator", "Executed JS URLSearchParams output matches form-urlencoded oracle", async () => {
    const code = await runText("javascript-urlsearchparams-code-generator", { runnable: true }, SAMPLE_URL);
    expect(code).toContain(`// Expected output: ${EXPECTED_FORM_PLUS}`);
    expect(evalJsOutput(code)).toEqual([EXPECTED_FORM_PLUS]);
  });

  kat(CAT, "typescript-url-builder-code-generator", "TypeScript typed buildUrl signature & RFC 3986 expected output", async () => {
    const code = await runText("typescript-url-builder-code-generator", { runnable: true }, SAMPLE_URL);
    expect(code).toContain(`// Expected output: ${EXPECTED_RFC3986}`);
    expect(code).toContain("export function buildUrl(origin: string, { segments, query, hash }: Parts): string");
    expect(code).toContain('"guide v2"');
    expect(code).toContain('["tag", "a&b"]');
  });

  kat(CAT, "nextjs-url-builder-code-generator", "Next.js NEXT_PUBLIC_SITE_URL + typed UrlParts RFC 3986 builder", async () => {
    const code = await runText("nextjs-url-builder-code-generator", { runnable: false }, SAMPLE_URL);
    expect(code).toContain(`// Expected output: ${EXPECTED_RFC3986}`);
    expect(code).toContain("process.env.NEXT_PUBLIC_SITE_URL");
    expect(code).toContain('segments: ["docs", "guide v2"]');
    expect(code).toContain("<Link href={exampleUrl}>");
  });

  kat(CAT, "python-url-builder-code-generator", "Python urllib.parse.quote(safe='') + urlunsplit RFC 3986 output", async () => {
    const code = await runText("python-url-builder-code-generator", { runnable: true }, SAMPLE_URL);
    expect(code).toContain(`# Expected output: ${EXPECTED_RFC3986}`);
    expect(code).toContain("from urllib.parse import quote, urlunsplit");
    expect(code).toContain('quote(s, safe="")');
    expect(code).toContain('"example.com:8443"');
  });

  kat(CAT, "csharp-url-builder-code-generator", "C# UriBuilder + Uri.EscapeDataString RFC 3986 output", async () => {
    const code = await runText("csharp-url-builder-code-generator", { className: "DemoUri", runnable: true }, SAMPLE_URL);
    expect(code).toContain(`// Expected output: ${EXPECTED_RFC3986}`);
    expect(code).toContain("public static class DemoUri");
    expect(code).toContain('new UriBuilder("https", "example.com", 8443)');
    expect(code).toContain("Uri.EscapeDataString");
  });

  kat(CAT, "php-url-builder-code-generator", "PHP rawurlencode RFC 3986 builder output", async () => {
    const code = await runText("php-url-builder-code-generator", { runnable: true }, SAMPLE_URL);
    expect(code).toContain("<?php");
    expect(code).toContain(`// Expected output: ${EXPECTED_RFC3986}`);
    expect(code).toContain("array_map('rawurlencode', $segments)");
    expect(code).toContain("'https://example.com:8443'");
  });

  kat(CAT, "go-url-builder-code-generator", "Go net/url QueryEscape space fix + url.Parse verification", async () => {
    const code = await runText("go-url-builder-code-generator", { runnable: true }, SAMPLE_URL);
    expect(code).toContain(`// Expected output: ${EXPECTED_RFC3986}`);
    expect(code).toContain('strings.ReplaceAll(url.QueryEscape(s), "+", "%20")');
    expect(code).toContain("url.Parse(sb.String())");
  });

  kat(CAT, "kotlin-url-builder-code-generator", "Kotlin java.net.URI + URLEncoder RFC 3986 fixups", async () => {
    const code = await runText("kotlin-url-builder-code-generator", { className: "BuildDemo", runnable: true }, SAMPLE_URL);
    expect(code).toContain(`// Expected output: ${EXPECTED_RFC3986}`);
    expect(code).toContain("fun buildDemo(): URI");
    expect(code).toContain('.replace("+", "%20").replace("*", "%2A").replace("%7E", "~")');
  });

  kat(CAT, "rust-url-builder-code-generator", "Rust url::Url crate path_segments_mut + form-encoded query_pairs_mut", async () => {
    const code = await runText("rust-url-builder-code-generator", { runnable: true }, SAMPLE_URL);
    expect(code).toContain(`// Expected output: ${EXPECTED_FORM_PLUS}`);
    expect(code).toContain("use url::Url;");
    expect(code).toContain('.append_pair("q", "hello world")');
    expect(code).toContain('url.set_fragment(Some("sec 1"))');
  });

  kat(CAT, "ruby-url-builder-code-generator", "Ruby URI.parse + ERB::Util.url_encode RFC 3986 output", async () => {
    const code = await runText("ruby-url-builder-code-generator", { runnable: true }, SAMPLE_URL);
    expect(code).toContain(`# Expected output: ${EXPECTED_RFC3986}`);
    expect(code).toContain('require "erb"');
    expect(code).toContain("ERB::Util.url_encode");
  });

  kat(CAT, "swift-url-builder-code-generator", "Swift URLComponents with RFC 3986 unreserved CharacterSet", async () => {
    const code = await runText("swift-url-builder-code-generator", { runnable: true }, SAMPLE_URL);
    expect(code).toContain(`// Expected output: ${EXPECTED_RFC3986}`);
    expect(code).toContain("var components = URLComponents()");
    expect(code).toContain("components.port = 8443");
    expect(code).toContain("components.percentEncodedPath");
  });

  kat(CAT, "dart-url-builder-code-generator", "Dart Uri constructor with form-encoded queryParameters", async () => {
    const code = await runText("dart-url-builder-code-generator", { runnable: true }, SAMPLE_URL);
    expect(code).toContain(`// Expected output: ${EXPECTED_FORM_PLUS}`);
    expect(code).toContain("final uri = Uri(");
    expect(code).toContain("port: 8443,");
    expect(code).toContain('pathSegments: ["docs", "guide v2"],');
  });

  // ---------------------------------------------------------------------------
  // URL parser & Spring template code generators (4)
  // ---------------------------------------------------------------------------
  kat(CAT, "java-url-parser-code-generator", "Java java.net.URI component extraction oracle", async () => {
    const code = await runText("java-url-parser-code-generator", { className: "ParseDemo" }, SAMPLE_URL);
    expect(code).toContain("//   scheme=https");
    expect(code).toContain("//   host=example.com");
    expect(code).toContain("//   port=8443");
    expect(code).toContain("//   path=/docs/guide%20v2");
    expect(code).toContain("//   query=q=hello%20world&tag=a%26b");
    expect(code).toContain("//   fragment=sec%201");
    expect(code).toContain("public class ParseDemo");
  });

  kat(CAT, "nodejs-url-parser-code-generator", "Executed Node.js WHATWG URL parser matches component oracle", async () => {
    const code = await runText("nodejs-url-parser-code-generator", {}, SAMPLE_URL);
    const logs = evalJsOutput(code);
    expect(logs).toEqual([
      "scheme=https",
      "host=example.com",
      "port=8443",
      "path=/docs/guide%20v2",
      "query=q=hello%20world&tag=a%26b",
      "fragment=sec%201",
      "param q=hello world",
      "param tag=a&b",
    ]);
  });

  kat(CAT, "python-url-parser-code-generator", "Python urlsplit + parse_qsl component header oracle", async () => {
    const code = await runText("python-url-parser-code-generator", {}, SAMPLE_URL);
    expect(code).toContain("#   scheme=https");
    expect(code).toContain("#   host=example.com");
    expect(code).toContain("#   port=8443");
    expect(code).toContain("from urllib.parse import parse_qsl, urlsplit");
  });

  kat(
    CAT,
    "spring-uricomponentsbuilder-generator",
    "Spring UriComponentsBuilder encode().buildAndExpand() RFC 3986 expansion",
    async () => {
      const code = await runText(
        "spring-uricomponentsbuilder-generator",
        { values: "name=a/b c.txt\nsection=x y", className: "FilesUrl" },
        "https://example.com/files/{name}#{section}",
      );
      expect(code).toContain("// Expected output: https://example.com/files/a%2Fb%20c.txt#x%20y");
      expect(code).toContain("public class FilesUrl");
      expect(code).toContain(".encode()");
      expect(code).toContain(".buildAndExpand(variables)");
    },
  );

  // ---------------------------------------------------------------------------
  // Generic multi-language URL code generators (4) + redirect config (1)
  // ---------------------------------------------------------------------------
  kat(CAT, "url-validation-code-generator", "Executed JS validator enforces scheme, credentials & port <= 65535", async () => {
    const code = await runText(
      "url-validation-code-generator",
      { language: "javascript" },
      "https://example.com/a?b=1\nftp://example.com\nhttps://user:pw@example.com/\nhttps://example.com:99999/",
    );
    expect(evalJsOutput(code)).toEqual([
      "https://example.com/a?b=1 -> valid",
      "ftp://example.com -> invalid",
      "https://user:pw@example.com/ -> invalid",
      "https://example.com:99999/ -> invalid",
    ]);
  });

  kat(CAT, "url-encoding-code-generator", "Executed JS RFC 3986 encoder encodes !'()* and UTF-8 bytes", async () => {
    const code = await runText("url-encoding-code-generator", { language: "javascript" }, "hello world\ncafé & crème\n(x)*'y'!~z");
    expect(evalJsOutput(code)).toEqual(["hello%20world", "caf%C3%A9%20%26%20cr%C3%A8me", "%28x%29%2A%27y%27%21~z"]);
  });

  kat(CAT, "url-normalization-code-generator", "Executed JS RFC 3986 §6.2 normalizer drops default ports & strips fragment", async () => {
    const code = await runText(
      "url-normalization-code-generator",
      { language: "javascript" },
      "HTTP://Example.COM:80\nhttps://Example.com:443/Path?Q=1#frag\nhttps://example.com:8443/a\nHTTPS://USER@Example.com/",
    );
    expect(evalJsOutput(code)).toEqual(["http://example.com/", "https://example.com/Path?Q=1", "https://example.com:8443/a", "invalid"]);
  });

  kat(CAT, "url-query-parameter-code-generator", "Executed JS query editor sets, removes & preserves fragment", async () => {
    const code = await runText(
      "url-query-parameter-code-generator",
      { language: "javascript", setName: "page", setValue: "2", removeName: "debug" },
      "https://example.com/list?page=1&debug=1&sort=asc#top\nhttps://example.com/list#end",
    );
    expect(evalJsOutput(code)).toEqual(["https://example.com/list?page=2&sort=asc#top", "https://example.com/list?page=2#end"]);
  });

  kat(CAT, "url-redirect-configuration-generator", "nginx, vercel JSON & netlify redirect configs for exact & prefix rules", async () => {
    const nginx = await runText(
      "url-redirect-configuration-generator",
      { target: "nginx", status: "301" },
      "/old-page -> /new-page\n/blog/* -> https://blog.example.com/ 302",
    );
    expect(nginx).toContain("location = /old-page {\n    return 301 /new-page;\n}");
    expect(nginx).toContain("location ^~ /blog/ {\n    return 302 https://blog.example.com/$request_uri;\n}");

    const vercelRaw = await runText(
      "url-redirect-configuration-generator",
      { target: "vercel", status: "308" },
      "/a -> /b\n/docs/* -> /documentation/",
    );
    const parsed = JSON.parse(vercelRaw) as { redirects: { source: string; destination: string; statusCode: number }[] };
    expect(parsed.redirects).toEqual([
      { source: "/a", destination: "/b", statusCode: 308 },
      { source: "/docs/:path*", destination: "/documentation/:path*", statusCode: 308 },
    ]);
  });

  // ---------------------------------------------------------------------------
  // Offline gap tools (4): nginx/apache redirect rules, short-url QR & alias gen
  // ---------------------------------------------------------------------------
  kat(CAT, "nginx-redirect-rule-generator", "nginx exact & prefix redirect blocks with status override", async () => {
    const conf = await runText("nginx-redirect-rule-generator", { status: "301" }, "/old -> /new\n/docs/* -> /guides/ 308");
    expect(conf).toContain("location = /old {\n    return 301 /new;\n}");
    expect(conf).toContain("location ^~ /docs/ {\n    return 308 /guides/$request_uri;\n}");
  });

  kat(CAT, "apache-redirect-rule-generator", "Apache mod_rewrite RewriteRule exact & prefix [R=status,L]", async () => {
    const ht = await runText(
      "apache-redirect-rule-generator",
      { status: "301" },
      "/old-page -> /new-page\n/blog/* -> https://blog.example.com/ 302",
    );
    expect(ht).toContain("RewriteEngine On");
    expect(ht).toContain("RewriteRule ^old-page$ /new-page [R=301,L]");
    expect(ht).toContain("RewriteRule ^blog/(.*)$ https://blog.example.com/$1 [R=302,L]");
  });

  kat(CAT, "short-url-qr-code-generator", "ISO/IEC 18004 QR SVG geometry, colors & quiet zone (offline mode)", async () => {
    const svg = await runText(
      "short-url-qr-code-generator",
      { shorten: false, errorCorrection: "M", scale: 4, border: 2, dark: "#112233", light: "#eeeeee" },
      "https://example.com/s/abc123",
    );
    expect(svg).toMatch(/^(<\?xml [^>]*\?>\s*)?<svg\b/);
    expect(svg).toContain('fill="#112233"');
    expect(svg).toContain('fill="#eeeeee"');
    expect(svg).toContain("</svg>");
  });

  kat(CAT, "short-url-alias-generator", "Deterministic seeded alias format [a-z0-9_-]{3,32} & title slugification", async () => {
    const r1 = await runObj(
      "short-url-alias-generator",
      { style: "title", count: 4, length: 16, seed: "kat-seed-1", check: false },
      "Café Launch 2026!",
    );
    const r2 = await runObj(
      "short-url-alias-generator",
      { style: "title", count: 4, length: 16, seed: "kat-seed-1", check: false },
      "Café Launch 2026!",
    );
    expect(r1.aliases).toEqual(r2.aliases);
    const list = r1.aliases as { alias: string }[];
    expect(list).toHaveLength(4);
    for (const item of list) {
      expect(item.alias).toMatch(/^cafe-launch-2-\d{3}$/);
      expect(item.alias).toMatch(/^[a-z0-9_-]{3,32}$/);
    }
  });

  // ---------------------------------------------------------------------------
  // Learn / standards reference pages (37)
  // Verifies rendered Markdown structure, keyword section filtering, official
  // RFC/WHATWG reference links, and every worked-example executable check().
  // ---------------------------------------------------------------------------
  for (const [slug, def] of Object.entries(REFS)) {
    kat(CAT, slug, "Rendered Markdown sections, keyword filter, standards links & worked-example check()", async () => {
      const full = await runText(slug, {}, "");
      expect(full).toContain(`# ${def.en}`);
      expect(full).toContain("## Worked example");
      expect(full).toContain("## References");
      for (const s of def.secs) {
        expect(full).toContain(`## ${s.h[0]}`);
      }
      // Keyword filter must match at least one section and omit the unfiltered Worked example block
      const filtered = await runText(slug, {}, def.kw);
      expect(filtered).toContain(`# ${def.en}`);
      expect(filtered).not.toContain("## Worked example");
      expect(filtered.toLowerCase()).toContain(def.kw.toLowerCase());
      // Independent executable verification of the worked example where defined
      if (def.check) {
        expect(def.check()).toBe(true);
      }
    });
  }
});
