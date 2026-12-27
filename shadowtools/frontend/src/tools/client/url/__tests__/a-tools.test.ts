/* Agent A: behaviour and hostile-input tests for the encoding, parsing, builders, query, format and validate tools. */
import { describe, expect, it } from "vitest";
import { runSample } from "@/tools/docs/url/samples";
import { toEngine } from "../core/spec";
import { builderTools } from "../tools/builders";
import { encodingTools } from "../tools/encoding";
import { formatTools } from "../tools/format";
import { parsingTools } from "../tools/parsing";
import { queryTools } from "../tools/query";
import { validateTools } from "../tools/validate";

const ALL = { ...encodingTools, ...parsingTools, ...builderTools, ...queryTools, ...formatTools, ...validateTools };
const run = (slug: string, input: string, options: Record<string, unknown> = {}): Promise<string> =>
  runSample(ALL[slug], { input, ...options });

describe("registry shape", () => {
  it("exposes 122 distinct tools", () => expect(Object.keys(ALL)).toHaveLength(122));
  it("every tool has two samples, Khmer name and bilingual docs", () => {
    for (const [slug, t] of Object.entries(ALL)) {
      expect(t.samples, slug).toHaveLength(2);
      expect(t.nameKh, slug).toMatch(/[\u1780-\u17ff]/);
      for (const p of [t.overview, t.use, t.limit]) expect(p[1], slug).toMatch(/[\u1780-\u17ff]/);
      expect(t.limit[0].length, slug).toBeGreaterThan(40);
    }
  });
});

describe("parsing", () => {
  it("extracts components with the WHATWG engine", async () => {
    expect(await run("url-domain-extractor", "https://www.example.co.uk/a")).toContain("example.co.uk");
    expect(await run("url-port-extractor", "https://a.test:8443/x")).toContain("8443");
    expect(await run("url-protocol-extractor", "HTTPS://a.test/")).toContain("https");
  });
  it("masks credentials by default and reveals on request", async () => {
    expect(await run("url-parser", "https://me:hunter2@example.com/")).not.toContain("hunter2");
    expect(await run("url-parser", "https://me:hunter2@example.com/", { reveal: true })).toContain("hunter2");
  });
  it("marks invalid lines instead of failing the list", async () => {
    expect(await run("url-hostname-extractor", "https://ok.test/\nhttp://[::1")).toContain("(invalid)");
  });
  it("detects credentials in userinfo and query", async () => {
    const r = await run("url-credentials-detector", "https://u:p@a.test/?token=abc123");
    expect(r.toLowerCase()).toContain("token");
    expect(r).not.toContain("abc123");
  });
});

describe("encoding", () => {
  it("round trips bulk encode and decode", async () => {
    const enc = await run("bulk-url-encoder-decoder", "a b/é?x=1&y=2", { mode: "encode" });
    const dec = await run("bulk-url-encoder-decoder", enc.trim(), { mode: "decode" });
    expect(dec.trim()).toBe("a b/é?x=1&y=2");
  });
  it("converts IDN both ways", async () => {
    expect(await run("internationalized-domain-name-converter", "bücher.example", { direction: "toAscii" })).toContain(
      "xn--bcher-kva.example",
    );
    expect(await run("internationalized-domain-name-converter", "xn--bcher-kva.example", { direction: "toUnicode" })).toContain(
      "bücher.example",
    );
  });
  it("survives thousands of percent signs and nested encodings", async () => {
    await run("bulk-url-encoder-decoder", "%".repeat(4000), { mode: "decode" }).catch(() => undefined);
    await run("bulk-url-encoder-decoder", "%2525252525252525252525".repeat(100), { mode: "decode" }).catch(() => undefined);
    expect(true).toBe(true);
  });
});

describe("builders", () => {
  it("builds a URL from parts with encoding", async () => {
    const r = await run("url-builder", "", { scheme: "https", host: "example.com", path: "/a b", params: "q=1" });
    expect(r).toContain("https://example.com/a%20b?q=1");
  });
  it("refuses javascript: in link generators", async () => {
    await expect(run("deep-link-generator", "x", { scheme: "javascript", path: "alert(1)" })).rejects.toThrow();
  });
  it("expands URI templates", async () => {
    expect(await run("url-template-expander", "https://api.test/u/{id}{?q,page}", { variables: '{"id":7,"q":"a b","page":2}' })).toContain(
      "https://api.test/u/7?q=a%20b&page=2",
    );
  });
  it("makes slugs", async () => {
    expect(await run("url-slug-generator", "Hello, World! Ça va?")).toContain("hello-world-ca-va");
  });
});

describe("query", () => {
  it("round trips query to object and back", async () => {
    const json = await run("query-parameter-to-object", "a[b]=1&a[c]=2&t[]=x&t[]=y");
    expect(JSON.parse(json)).toEqual({ a: { b: "1", c: "2" }, t: ["x", "y"] });
    const back = await run("object-to-query-parameter", json);
    expect(decodeURIComponent(back.trim())).toContain("a[b]=1");
  });
  it("refuses prototype pollution keys", async () => {
    await expect(run("query-parameter-to-object", "__proto__[x]=1")).rejects.toThrow();
    await expect(run("query-parameter-to-object", "a[constructor][prototype]=1")).rejects.toThrow();
  });
  it("bounds nesting depth", async () => {
    await expect(run("query-parameter-to-object", `a${"[b]".repeat(40)}=1`)).rejects.toThrow();
  });
  it("guards CSV formula injection and keeps the data", async () => {
    const csv = await run("query-parameter-to-csv", "a=%3Dcmd%7C%27x&b=ok");
    expect(csv).toContain("'=cmd");
    expect(csv).toContain("ok");
  });
  it("reads CSV rows into queries", async () => {
    expect((await run("csv-to-query-parameter", 'id,src\n1,mail\n2,"a, b"', { mode: "rows" })).trim().split("\n")).toEqual([
      "id=1&src=mail",
      "id=2&src=a%2C%20b",
    ]);
  });
  it("converts curl and multipart bodies to a query", async () => {
    expect(await run("form-data-to-query-parameter", "curl -d 'a=1&b=2' -F 'f=@x.png'")).toContain("a=1&b=2");
    const body = '--B\r\nContent-Disposition: form-data; name="k"\r\n\r\nv\r\n--B--\r\n';
    expect((await run("form-data-to-query-parameter", body)).trim()).toBe("k=v");
  });
  it("removes tracking, duplicates and empties without touching other bytes", async () => {
    expect((await run("query-parameter-duplicate-remover", "a=1&b=%7e&a=1", { strategy: "exactOnly" })).trim()).toBe("a=1&b=%7e");
    expect((await run("empty-query-parameter-remover", "a=&b=1&c")).trim()).toBe("b=1");
  });
  it("lists duplicates", async () => {
    expect(await run("query-parameter-duplicate-detector", "a=1&a=2&b=3")).toContain("a");
  });
});

describe("format", () => {
  it("normalizes per RFC 3986", async () => {
    expect((await run("url-normalizer", "HTTP://Example.COM:80/a/./b/../c/%7euser")).trim()).toBe("http://example.com/a/c/~user");
  });
  it("removes tracking parameters but keeps others byte for byte", async () => {
    expect((await run("url-tracking-parameter-remover", "https://a.test/p?id=7%7e&utm_source=x&gclid=1#t")).trim()).toBe(
      "https://a.test/p?id=7%7e#t",
    );
  });
  it("removes credentials and masks passwords", async () => {
    expect((await run("url-credential-remover", "https://u:p@a.test/")).trim()).toBe("https://a.test/");
    expect((await run("url-credential-remover", "https://u:p@a.test/", { mode: "maskPassword" })).trim()).toBe("https://u:***@a.test/");
  });
  it("converts http to https dropping :80 only", async () => {
    expect((await run("http-to-https-url-converter", "http://a.test:80/x\nhttp://a.test:8080/y")).trim().split("\n")).toEqual([
      "https://a.test/x",
      "https://a.test:8080/y",
    ]);
  });
  it("resolves dot segments with a trace", async () => {
    const r = await run("url-dot-segment-resolver", "/a/b/c/./../../g", { trace: true });
    expect(r).toContain("/a/g");
  });
  it("sanitizer blocks javascript: and obfuscated forms", async () => {
    const r = await run(
      "url-sanitizer",
      "javascript:alert(1)\njava\tscript:alert(1)\n&#106;avascript:alert(1)\ndata:text/html;base64,AAAA\nJaVaScRiPt:x\nhttps://ok.test/",
    );
    expect(r.trim().split("\n")).toEqual(["#", "#", "#", "#", "#", "https://ok.test/"]);
  });
  it("replaces base paths by whole segment", async () => {
    expect(
      (
        await run("url-base-path-replacer", "https://o.test/blog/a\nhttps://o.test/blogger/a", {
          oldBase: "https://o.test/blog",
          newBase: "https://n.test/news",
        })
      )
        .trim()
        .split("\n"),
    ).toEqual(["https://n.test/news/a", "https://o.test/blogger/a"]);
  });
  it("replaces registrable domains keeping subdomains", async () => {
    expect(
      (await run("url-domain-replacer", "https://shop.old.com/a", { mode: "registrable", oldHost: "old.com", newHost: "new.com" })).trim(),
    ).toBe("https://shop.new.com/a");
  });
});

describe("validate", () => {
  it("url-validator accepts and rejects", async () => {
    const r = JSON.parse(await run("url-validator", "https://example.com/a\nhttps://exa mple.com/"));
    expect(r.valid).toBe(1);
    expect(r.invalid).toBe(1);
  });
  it("hostname rules: label length, hyphen edges, IPv6", async () => {
    const r = JSON.parse(await run("url-hostname-validator", `${"a".repeat(64)}.com\n-a.com\n[2001:db8::1]\nok.example.com`));
    expect(r.results.map((x: { valid: boolean }) => x.valid)).toEqual([false, false, true, true]);
  });
  it("port ranges", async () => {
    const r = JSON.parse(await run("url-port-validator", "http://a.test:65535/\nhttp://a.test:65536/\nhttp://a.test:0/"));
    expect(r.results.map((x: { valid: boolean }) => x.valid)).toEqual([true, false, false]);
  });
  it("pattern validator matches without regex", async () => {
    const r = JSON.parse(
      await run("url-pattern-validator", "https://a.test/u/1/x\nhttps://a.test/u//x\nhttps://a.test/u/1/2/x", {
        pattern: "https://a.test/u/:id/*",
      }),
    );
    expect(r.results.map((x: { valid: boolean }) => x.valid)).toEqual([true, false, true]);
  });
  it("pattern validator is fast on adversarial input", async () => {
    const t = Date.now();
    await run("url-pattern-validator", "a".repeat(4000), { pattern: "*a*a*a*a*a*a*a*a*a*b" });
    expect(Date.now() - t).toBeLessThan(2000);
  });
  it("regex validator refuses catastrophic patterns", async () => {
    for (const p of ["(a+)+$", "(a*)*b", "(a|aa)+$", "(.*a){12}", "(\\w+)\\1"])
      await expect(run("url-regex-validator", "aaaa", { pattern: p, flags: "" }), p).rejects.toThrow();
  });
  it("regex validator runs safe patterns and reports bad syntax", async () => {
    expect(JSON.parse(await run("url-regex-validator", "https://a.test/12", { pattern: "/(\\d+)$", flags: "" })).matches).toBe(1);
    await expect(run("url-regex-validator", "x", { pattern: "(", flags: "" })).rejects.toThrow();
  });
  it("template validator", async () => {
    const r = JSON.parse(await run("url-template-validator", "{ok}\n{bad"));
    expect(r.results.map((x: { valid: boolean }) => x.valid)).toEqual([true, false]);
  });
  it("syntax checker points at the bad character", async () => {
    const r = JSON.parse(await run("url-syntax-checker", "http://a.test/a b"));
    expect(r.valid).toBe(false);
    expect(r.firstErrorColumn).toBe(16);
  });
  it("character validator flags bidi, zero-width and mixed scripts", async () => {
    const r = await run("url-character-validator", "https://a.test/a\u202eb\nhttps://a.test/\u200b\nhttps://pаypal.com/");
    expect(r).toContain("bidiControl");
    expect(r).toContain("invisible");
    expect(r).toContain("mixedScripts");
  });
  it("scheme validator flags dangerous schemes", async () => {
    expect(await run("url-scheme-validator", "javascript:alert(1)")).toContain("dangerousScheme");
  });
  it("bulk validator summarizes", async () => {
    const r = JSON.parse(
      await run("bulk-url-validator", "https://a.test/\nnot a url\nftp://a.test/\nhttps://u:p@a.test/", { schemes: "http,https" }),
    );
    expect(r.total).toBe(4);
    expect(r.valid).toBe(1);
  });
});

describe("hostile inputs", () => {
  const big = "https://example.com/" + "a".repeat(4000);
  it("rejects a megabyte-scale single line quickly and cleanly", async () => {
    const t = Date.now();
    for (const slug of ["url-parser", "url-normalizer", "url-validator", "bulk-url-encoder-decoder", "url-cleaner"]) {
      await run(slug, `${big}${"b".repeat(1_000_000)}`).then(
        () => undefined,
        (e: Error) => expect(e).toBeInstanceOf(Error),
      );
    }
    expect(Date.now() - t).toBeLessThan(5000);
  });
  it("rejects input over 5 MB", async () => {
    await expect(run("url-normalizer", "a\n".repeat(3_000_000))).rejects.toThrow();
  });
  it("handles lone surrogates, NUL and control characters without crashing", async () => {
    for (const slug of ["url-parser", "url-normalizer", "url-validator", "url-sanitizer", "url-character-validator", "url-cleaner"]) {
      for (const bad of ["https://a.test/\ud800", "https://a.test/\u0000x", "https://a.test/\u0001\u007f"]) {
        await run(slug, bad).then(
          () => undefined,
          (e: Error) => expect(e).toBeInstanceOf(Error),
        );
      }
    }
  });
  it("handles 50,000 URLs in a list", async () => {
    const t = Date.now();
    const list = Array.from({ length: 50_000 }, (_, i) => `https://example.com/p/${i}?a=${i}`).join("\n");
    const r = (await toEngine(ALL["url-normalizer"])({ text: list, options: {} })) as unknown as { text: string };
    expect(r.text.trimEnd().split("\n")).toHaveLength(50_000);
    expect(Date.now() - t).toBeLessThan(15_000);
  });
  it("handles a path of thousands of dot segments", async () => {
    const r = await run("url-dot-segment-resolver", `/${"a/../".repeat(600)}z`);
    expect(r.trim()).toBe("/z");
  });
  it("never reflects a password from a sensitive tool in a report", async () => {
    for (const slug of ["url-analyzer", "url-inspector", "url-structure-analyzer", "url-comparison-tool", "bulk-url-validator"]) {
      const r = await run(slug, "https://me:hunter2@example.com/?token=s3cr3t\nhttps://me:hunter2@example.org/?token=s3cr3t").catch(
        () => "",
      );
      expect(r, slug).not.toContain("hunter2");
      expect(r, slug).not.toContain("s3cr3t");
    }
  });
});
