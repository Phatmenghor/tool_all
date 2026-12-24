/* Base, URL, HTML/XML and text-alternative encoding tools: samples, spec vectors, round trips and hostile input. */
import { describe, expect, it } from "vitest";
import manifest from "../../../../../../../docs/encoding-tools-manifest.json";
import { ClientToolError, FileOut, TextOut } from "../../shared/report";
import type { EncTool } from "../core/spec";
import { BASE_TOOLS } from "../tools/base";
import { HTML_TOOLS } from "../tools/html";
import { punycodeDecode, punycodeEncode, cpsToString } from "../tools/punycode";
import { ALNUM, ECMA_MARKS, ECMA_URI_RESERVED, percentDecode, percentEncode, setOf } from "../tools/percent";
import { TEXT_ALT_TOOLS } from "../tools/text-alt";
import { URL_TOOLS } from "../tools/url";

const GROUPS = ["base-encoding-and-decoding", "url-and-uri-encoding", "html-and-xml-encoding", "text-and-alternative-encoding"];
const ALL: Record<string, EncTool> = { ...BASE_TOOLS, ...URL_TOOLS, ...HTML_TOOLS, ...TEXT_ALT_TOOLS };

type Res = TextOut | FileOut | Record<string, unknown>;
const exec = async (slug: string, input: string, options: Record<string, unknown> = {}): Promise<Res> =>
  ALL[slug].run({ text: input, options: { input, ...options } });
const text = async (slug: string, input: string, options: Record<string, unknown> = {}): Promise<string> =>
  ((await exec(slug, input, options)) as TextOut).text;
const meta = async (slug: string, input: string, options: Record<string, unknown> = {}): Promise<Record<string, unknown>> =>
  ((await exec(slug, input, options)) as TextOut).meta;
/* eslint-disable @typescript-eslint/no-explicit-any */
const json = async (slug: string, input: string, options: Record<string, unknown> = {}): Promise<Record<string, any>> =>
  (await exec(slug, input, options)) as Record<string, any>;
/* eslint-enable @typescript-eslint/no-explicit-any */
const failure = async (slug: string, input: string, options: Record<string, unknown> = {}): Promise<ClientToolError> => {
  try {
    await exec(slug, input, options);
  } catch (e) {
    expect(e).toBeInstanceOf(ClientToolError);
    return e as ClientToolError;
  }
  throw new Error(`${slug} should have failed`);
};

const manifestSlugs =
  (manifest as { tools?: { slug: string; groupSlug: string }[] }).tools ?? (manifest as unknown as { slug: string; groupSlug: string }[]);

describe("coverage and samples", () => {
  it("implements exactly the manifest slugs of the four groups", () => {
    const want = manifestSlugs
      .filter((t) => GROUPS.includes(t.groupSlug))
      .map((t) => t.slug)
      .sort();
    expect(want).toHaveLength(50);
    expect(Object.keys(ALL).sort()).toEqual(want);
  });

  it("every tool has bilingual metadata and option descriptions", () => {
    for (const [slug, t] of Object.entries(ALL)) {
      expect(t.desc[0].length, slug).toBeGreaterThan(20);
      expect(t.desc[1].length, slug).toBeGreaterThan(5);
      expect(t.use[0], slug).not.toBe(t.desc[0]);
      expect(t.nameKh.length, slug).toBeGreaterThan(2);
      for (const o of t.options) if (o.name !== "input" && o.name !== "mode") expect(o.desc, `${slug}.${o.name}`).toBeDefined();
    }
    const uses = Object.values(ALL).map((t) => t.use[0]);
    expect(new Set(uses).size).toBe(uses.length);
  });

  it("runs both samples of every tool without error and with non-empty output", async () => {
    for (const [slug, t] of Object.entries(ALL)) {
      for (const [i, s] of t.samples.entries()) {
        const r = await t.run({ text: s.input ?? "", options: { input: s.input, ...s.options } });
        const out = r instanceof TextOut ? r.text : JSON.stringify(r);
        expect(out.length, `${slug} sample ${i}`).toBeGreaterThan(0);
        expect(JSON.stringify(r).includes("NaN"), slug).toBe(false);
      }
      expect(Object.keys(t.samples[1].options ?? {}).length, `${slug} advanced sample uses options`).toBeGreaterThan(0);
    }
  });
});

describe("base encodings: RFC and project vectors", () => {
  const rfc: [string, string, string][] = [
    ["base64-encoder-decoder", "foobar", "Zm9vYmFy"],
    ["base64-encoder-decoder", "fo", "Zm8="],
    ["base32-encoder-decoder", "foobar", "MZXW6YTBOI======"],
    ["base32hex-encoder-decoder", "foobar", "CPNMUOJ1E8======"],
    ["base16-encoder-decoder", "foobar", "666F6F626172"],
    ["base58-encoder-decoder", "Hello World!", "2NEpo7TZRRrLZSi2U"],
    ["base45-encoder-decoder", "Hello!!", "%69 VD92EX0"],
    ["base45-encoder-decoder", "ietf!", "QED8WEX0"],
    ["ascii85-encoder-decoder", "Man is distinguished", "9jqo^BlbD-BleB1DJ+*+F(f,q"],
    ["base64url-encoder-decoder", "subjects?_d>>", "c3ViamVjdHM_X2Q-Pg"],
  ];
  it.each(rfc)("%s encodes %s to %s and back", async (slug, plain, enc) => {
    expect(await text(slug, plain)).toBe(enc);
    expect(await text(slug, enc, { mode: "decode" })).toBe(plain);
  });

  it("Z85 matches the ZeroMQ vector", async () => {
    expect(await text("z85-encoder-decoder", "86 4F D2 6F B5 59 F7 5B", { inputFormat: "hex" })).toBe("HelloWorld");
    expect(await text("z85-encoder-decoder", "HelloWorld", { mode: "decode", outputFormat: "hex" })).toBe("864fd26fb559f75b");
    expect((await failure("z85-encoder-decoder", "abc")).code).toBe("BAD_LENGTH");
  });

  it("Base58Check reports version, payload and checksum validity", async () => {
    const good = "1BvBMSEYstWetqTFn5Au4m4GFg7xJaNVN2";
    const m = await meta("base58check-encoder-decoder", good, { mode: "decode", outputFormat: "hex" });
    expect(m).toMatchObject({ version: 0, checksumValid: true, payloadBytes: 20 });
    const bad = good.slice(0, -1) + "3";
    expect((await failure("base58check-encoder-decoder", bad, { mode: "decode" })).code).toBe("BAD_CHECKSUM");
    const lenient = await meta("base58check-encoder-decoder", bad, { mode: "decode", strict: false, outputFormat: "hex" });
    expect(lenient.checksumValid).toBe(false);
    const enc = await text("base58check-encoder-decoder", "77bff20c60e522dfaa3350c39b030a5d004e839a", { inputFormat: "hex", version: 0 });
    expect(enc).toBe("1BvBMSEYstWetqTFn5Au4m4GFg7xJaNVN2");
  });

  it("supports wrapping, data URIs, padding and alphabets", async () => {
    expect(await text("base64-encoder-decoder", "a".repeat(100), { wrap: 76 })).toContain("\n");
    const uri = await text("base64-encoder-decoder", "hi", { dataUri: true, mime: "text/plain" });
    expect(uri).toBe("data:text/plain;base64,aGk=");
    expect(await text("base64-encoder-decoder", uri, { mode: "decode" })).toBe("hi");
    expect(await text("base64url-encoder-decoder", "a", { padding: true })).toBe("YQ==");
    expect(await text("base58-encoder-decoder", "Hello", { alphabet: "flickr" })).not.toBe(await text("base58-encoder-decoder", "Hello"));
    expect((await failure("base58-encoder-decoder", "abc", { alphabet: "nope" })).code).toBe("BAD_ALPHABET");
  });

  it("round-trips random bytes through every encoder", async () => {
    const bytes = Array.from({ length: 64 }, (_, i) => (i * 73 + 11) % 256);
    bytes[0] = 0;
    const hex = bytes.map((b) => b.toString(16).padStart(2, "0")).join("");
    for (const slug of Object.keys(BASE_TOOLS).filter((s) => s.endsWith("-encoder-decoder"))) {
      const enc = await text(slug, hex, { inputFormat: "hex" });
      expect(await text(slug, enc, { mode: "decode", outputFormat: "hex" }), slug).toBe(hex);
    }
  });

  it("rejects bad input with friendly errors", async () => {
    expect((await failure("base64-encoder-decoder", "ab$d", { mode: "decode" })).code).toBe("BAD_CHAR");
    expect((await failure("base32-encoder-decoder", "AB1=", { mode: "decode", strict: true })).message.length).toBeGreaterThan(10);
    expect((await failure("base64-encoder-decoder", "/w==", { mode: "decode" })).code).toBe("NOT_UTF8");
    expect((await failure("base64-encoder-decoder", "\ud800", {})).code).toBe("LONE_SURROGATE");
    expect((await failure("base64-encoder-decoder", "x".repeat(2_000_001))).code).toBe("INPUT_TOO_LARGE");
    expect((await failure("base58-encoder-decoder", "1".repeat(40_000), { mode: "decode" })).code).toBe("INPUT_TOO_LARGE");
  });

  it("detector, converter and validator", async () => {
    const d = await json("base-encoding-detector", "SGVsbG8sIFdvcmxkIQ==");
    expect(d.best).toBe("Base64");
    expect(d.candidates[0].strictValid).toBe(true);
    expect((await json("base-encoding-detector", "48656c6c6f20576f726c64")).best).toBe("Base16");
    expect((await json("base-encoding-detector", "<~9jqo^BlbD-BleB1DJ+*+F(f,q~>")).best).toBe("Ascii85");
    expect((await json("base-encoding-detector", "1BvBMSEYstWetqTFn5Au4m4GFg7xJaNVN2")).best).toBe("Base58Check");
    expect((await json("base-encoding-detector", "%69 VD92EX0")).best).toBe("Base45");
    expect((await json("base-encoding-detector", "!!!")).best).not.toBe("Base64");
    expect(await text("base-encoding-converter", "Zm9vYmFy", { from: "base64", to: "base16" })).toBe("666F6F626172");
    expect(await text("base-encoding-converter", "MZXW6YTBOI======", { from: "base32", to: "base64" })).toBe("Zm9vYmFy");
    const v = await json("base-encoding-validator", "SGVs$G8=", { encoding: "base64" });
    expect(v).toMatchObject({ valid: false, errorPosition: 5, errorCharacter: "$" });
    const ok = await json("base-encoding-validator", "SGVsbG8=", { encoding: "base64" });
    expect(ok).toMatchObject({ valid: true, decodedBytes: 5 });
    const lenient = await json("base-encoding-validator", "SGVs bG8", { encoding: "base64", strict: true });
    expect(lenient.valid).toBe(false);
    expect(lenient.validWhenLenient).toBe(true);
  });
});

describe("URL and URI", () => {
  const samples = [
    "https://example.com/a b/ü?q=1&r=é#top",
    "naïve café €5 100%",
    "😀 emoji + plus = eq ; semi",
    "!*'()~-._ AZaz09 /?:@&=+$,#",
    "日本語/パス?x=ひらがな",
  ];

  it("matches encodeURI and encodeURIComponent exactly", async () => {
    for (const s of samples) {
      expect(await text("uri-encoder-decoder", s), s).toBe(encodeURI(s));
      expect(await text("uri-component-encoder-decoder", s), s).toBe(encodeURIComponent(s));
    }
  });

  it("matches decodeURI and decodeURIComponent exactly, including reserved escapes", async () => {
    for (const s of ["%E2%82%AC%2F%3F%23%26%3D%2B%24%2C%3B%3A%40", "a%20b%25c", "%F0%9F%98%80", "%7e%41%e3%81%82"]) {
      expect(await text("uri-encoder-decoder", s, { mode: "decode" }), s).toBe(decodeURI(s));
      expect(await text("uri-component-encoder-decoder", s, { mode: "decode" }), s).toBe(decodeURIComponent(s));
    }
  });

  it("rejects what ECMAScript rejects, with friendly errors instead of URIError", async () => {
    for (const bad of ["%", "%E0%A4%A", "%C0%80", "%ED%A0%80", "%FF", "%zz", "abc%2"]) {
      expect(() => decodeURIComponent(bad)).toThrow();
      const e = await failure("uri-component-encoder-decoder", bad, { mode: "decode" });
      expect(e.message).not.toMatch(/URI malformed/);
    }
    expect((await failure("uri-component-encoder-decoder", "\udc00x")).code).toBe("LONE_SURROGATE");
    expect(await text("uri-component-encoder-decoder", "100%zz", { mode: "decode", strict: false })).toBe("100%zz");
  });

  it("agrees with native encodeURIComponent/decodeURIComponent on pseudo-random strings", async () => {
    const pool = ["a", "Z", "0", " ", "%", "+", "/", "?", "#", "&", "=", "é", "€", "日", "😀", "\n", "\u0000", "~", "'", "\u00a0"];
    let seed = 12345;
    const rnd = (n: number): number => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) % n;
    for (let i = 0; i < 200; i++) {
      const s = Array.from({ length: 1 + rnd(12) }, () => pool[rnd(pool.length)]).join("");
      const enc = await text("uri-component-encoder-decoder", s);
      expect(enc).toBe(encodeURIComponent(s));
      expect(await text("uri-component-encoder-decoder", enc, { mode: "decode" })).toBe(s);
      expect(await text("uri-encoder-decoder", s)).toBe(encodeURI(s));
      let native: string | null = null;
      try {
        native = decodeURIComponent(s);
      } catch {
        native = null;
      }
      if (native !== null) expect(await text("uri-component-encoder-decoder", s, { mode: "decode" })).toBe(native);
      else expect((await failure("uri-component-encoder-decoder", s, { mode: "decode" })).code).toMatch(/^BAD_PERCENT_/);
    }
  });

  it("supports RFC 3986 strict encoding and hash escaping", async () => {
    expect(await text("uri-component-encoder-decoder", "a!b'c(d)e*f", { rfc3986: true })).toBe("a%21b%27c%28d%29e%2Af");
    expect(await text("uri-encoder-decoder", "a#b", { escapeHash: true })).toBe("a%23b");
  });

  it("percent tool: charsets, keep sets, plus and lower hex", async () => {
    expect(await text("percent-encoder-decoder", "café", { charset: "iso-8859-1" })).toBe("caf%E9");
    expect(await text("percent-encoder-decoder", "a b~", { plusForSpace: true, lowerHex: true, keep: "alphanumeric" })).toBe("a+b%7e");
    expect(await text("percent-encoder-decoder", "ab", { keep: "none" })).toBe("%61%62");
    expect(await text("percent-encoder-decoder", "a/b", { extraSafe: "/" })).toBe("a/b");
    expect(await text("percent-encoder-decoder", "A", { charset: "utf-16le", keep: "none" })).toBe("%41%00");
    expect((await failure("percent-encoder-decoder", "€", { charset: "iso-8859-1" })).code).toBe("NOT_REPRESENTABLE");
    expect(await text("percent-encoder-decoder", "%E2%82%AC", { mode: "decode", charset: "utf-8" })).toBe("€");
    expect(await text("percent-encoder-decoder", "%41%00%42%00", { mode: "decode", charset: "utf-16le" })).toBe("AB");
  });

  it("url tool keeps valid escapes in full-url mode and escapes everything in component mode", async () => {
    expect(await text("url-encoder-decoder", "http://a.b/c d%20e?x=ü")).toBe("http://a.b/c%20d%20e?x=%C3%BC");
    expect(await text("url-encoder-decoder", "a b&c", { scope: "component" })).toBe("a%20b%26c");
    expect(await text("url-encoder-decoder", "a%20b+c", { mode: "decode", plusForSpace: true })).toBe("a b c");
  });

  it("query strings round trip with arrays, repeated keys and nesting", async () => {
    const q = await text("url-query-string-encoder-decoder", '{"q":"a b&c","tags":["x","y"],"user":{"name":"Zoë"},"n":null}', {
      arrayFormat: "brackets",
      sort: true,
    });
    expect(q).toBe("n=&q=a%20b%26c&tags[]=x&tags[]=y&user[name]=Zo%C3%AB");
    const back = JSON.parse(await text("url-query-string-encoder-decoder", `?${q}`, { mode: "decode" }));
    expect(back).toEqual({ n: "", q: "a b&c", tags: ["x", "y"], user: { name: "Zoë" } });
    expect(JSON.parse(await text("url-query-string-encoder-decoder", "a=1&a=2&b=3", { mode: "decode" }))).toEqual({
      a: ["1", "2"],
      b: "3",
    });
    expect(JSON.parse(await text("url-query-string-encoder-decoder", "a=1&a=2", { mode: "decode", duplicates: "first" }))).toEqual({
      a: "1",
    });
    expect(
      JSON.parse(await text("url-query-string-encoder-decoder", "https://x.y/p?a=1+2&b=true", { mode: "decode", types: true })),
    ).toEqual({ a: "1 2", b: true });
    expect(await text("url-query-string-encoder-decoder", '{"a":[1,2]}', { arrayFormat: "comma", leadingQuestion: true })).toBe("?a=1%2C2");
    expect(await text("url-query-string-encoder-decoder", '{"a":[1,2]}', { arrayFormat: "indices" })).toBe("a[0]=1&a[1]=2");
    expect((await failure("url-query-string-encoder-decoder", "[1,2]")).code).toBe("BAD_JSON");
  });

  it("query string decoding is safe against prototype pollution", async () => {
    const out = await text("url-query-string-encoder-decoder", "__proto__[polluted]=1&constructor[prototype][x]=2", { mode: "decode" });
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
    expect(JSON.parse(out)).toBeDefined();
    expect(
      await text("url-query-string-encoder-decoder", "a=1&".repeat(20_001), { mode: "decode" }).catch((e: ClientToolError) => e.code),
    ).toBe("TOO_MANY_PAIRS");
  });

  it("path tool encodes per segment and keeps %2F encoded on decode", async () => {
    expect(await text("url-path-encoder-decoder", "/docs/My File?.pdf#x")).toBe("/docs/My%20File%3F.pdf%23x");
    expect(await text("url-path-encoder-decoder", "/a/./b/../c d", { normalize: true })).toBe("/a/c%20d");
    expect(await text("url-path-encoder-decoder", "/a%2Fb/c%20d", { mode: "decode" })).toBe("/a%2Fb/c d");
    expect(await text("url-path-encoder-decoder", "/a%2Fb", { mode: "decode", decodeSlash: true })).toBe("/a/b");
    expect(await text("url-path-encoder-decoder", "/a%20b", { keepEscapes: true })).toBe("/a%20b");
  });

  it("form tool follows WHATWG serialisation and normalises line breaks", async () => {
    const params = new URLSearchParams([
      ["a b", "x*y~z!'()"],
      ["é", "ü€"],
    ]);
    const mine = await text("form-url-encoder-decoder", '{"a b":"x*y~z!\'()","é":"ü€"}', { inputFormat: "json" });
    expect(mine).toBe(params.toString());
    expect(await text("form-url-encoder-decoder", '{"n":"a\\nb"}', { inputFormat: "json" })).toBe("n=a%0D%0Ab");
    expect(await text("form-url-encoder-decoder", '{"n":"a\\nb"}', { inputFormat: "json", normalizeNewlines: false })).toBe("n=a%0Ab");
    expect(await text("form-url-encoder-decoder", "a=1&a=2&b=x+y%FF", { mode: "decode", output: "pairs" })).toBe("a=1\na=2\nb=x y\ufffd");
    expect(JSON.parse(await text("form-url-encoder-decoder", "a=1&a=2", { mode: "decode" }))).toEqual({ a: ["1", "2"] });
  });

  it("detects double and triple encoding with layers and hints", async () => {
    const r = await json("url-double-encoding-detector", "%252e%252e%252fetc");
    expect(r).toMatchObject({ layers: 2, encoding: "double", doubleEncoded: true, fullyDecoded: "../etc" });
    expect(r.hints.length).toBeGreaterThan(0);
    expect((await json("url-double-encoding-detector", "%25252F")).layers).toBe(3);
    expect(await json("url-double-encoding-detector", "plain text")).toMatchObject({ layers: 0, encoding: "none" });
    expect(await json("url-double-encoding-detector", "a%20b")).toMatchObject({ layers: 1, doubleEncoded: false });
    expect((await json("url-double-encoding-detector", "%2525252525", { maxLayers: 2 })).stoppedAtLimit).toBe(true);
  });

  it("validates URL encoding problems with positions", async () => {
    const r = await json("url-encoding-validator", "a b%zz%C3%e2%82%ac/é");
    const types = r.issues.map((i: { type: string }) => i.type);
    expect(r.valid).toBe(false);
    expect(types).toEqual(expect.arrayContaining(["illegal-character", "malformed-escape", "invalid-utf8", "non-ascii", "lowercase-hex"]));
    expect(r.issues[0].position).toBeLessThanOrEqual(r.issues[1].position);
    expect((await json("url-encoding-validator", "https://example.com/a%20b?x=1&y=%E2%82%AC")).valid).toBe(true);
    const comp = await json("url-encoding-validator", "a/b?c", { context: "component" });
    expect(comp.warnings).toBe(2);
    expect((await json("url-encoding-validator", "%00")).warnings).toBe(1);
  });

  it("punycode matches the RFC 3492 sample strings and Python's codec", () => {
    const vectors: [string, string][] = [
      ["münchen", "mnchen-3ya"],
      ["bücher", "bcher-kva"],
      ["\u0644\u064a\u0647\u0645\u0627\u0628\u062a\u0643\u0644\u0645\u0648\u0634\u0639\u0631\u0628\u064a\u061f", "egbpdaj6bu4bxfgehfvwxn"],
      ["\u4ed6\u4eec\u4e3a\u4ec0\u4e48\u4e0d\u8bf4\u4e2d\u6587", "ihqwcrb4cv8a8dqg056pqjye"],
      ["\u4ed6\u5011\u7232\u4ec0\u9ebd\u4e0d\u8aaa\u4e2d\u6587", "ihqwctvzc91f659drss3x8bo0yb"],
      ["Pro\u010dprost\u011bnemluv\u00ed\u010desky", "Proprostnemluvesky-uyb24dma41a"],
      [
        "\u05dc\u05de\u05d4\u05d4\u05dd\u05e4\u05e9\u05d5\u05d8\u05dc\u05d0\u05de\u05d3\u05d1\u05e8\u05d9\u05dd\u05e2\u05d1\u05e8\u05d9\u05ea",
        "4dbcagdahymbxekheh6e0a7fei0b",
      ],
      [
        "\u306a\u305c\u307f\u3093\u306a\u65e5\u672c\u8a9e\u3092\u8a71\u3057\u3066\u304f\u308c\u306a\u3044\u306e\u304b",
        "n8jok5ay5dzabd5bym9f0cm5685rrjetr6pdxa",
      ],
      ["3\u5e74B\u7d44\u91d1\u516b\u5148\u751f", "3B-ww4c5e180e575a65lsy2b"],
      ["-> $1.00 <-", "-> $1.00 <--"],
    ];
    for (const [uni, puny] of vectors) {
      expect(punycodeEncode(Array.from(uni, (c) => c.codePointAt(0)!)), uni).toBe(puny);
      expect(cpsToString(punycodeDecode(puny)), puny).toBe(uni);
    }
  });

  it("punycode and IDN tools", async () => {
    expect(await text("punycode-encoder-decoder", "münchen")).toBe("mnchen-3ya");
    expect(await text("punycode-encoder-decoder", "bcher-kva", { mode: "decode" })).toBe("bücher");
    expect(await text("punycode-encoder-decoder", "bücher.de", { labels: true })).toBe("xn--bcher-kva.de");
    expect(await text("internationalized-domain-name-encoder-decoder", "Bücher.Example.DE")).toBe("xn--bcher-kva.example.de");
    expect(await text("internationalized-domain-name-encoder-decoder", "Bücher。de", { mapping: "basic" })).toBe("xn--bcher-kva.de");
    expect(await text("internationalized-domain-name-encoder-decoder", "xn--bcher-kva.de", { mode: "decode" })).toBe("bücher.de");
    const m = await meta("internationalized-domain-name-encoder-decoder", "paypal.com".replace("a", "а"));
    expect(String(m.warnings)).toContain("mixed scripts");
    expect(String(m.warnings)).not.toContain("limit 63");
    for (const bad of ["xn--", "xn--abc-", "xn--é", "xn--999999999999"]) {
      const e = await failure("internationalized-domain-name-encoder-decoder", bad, { mode: "decode" });
      expect(e).toBeInstanceOf(ClientToolError);
    }
    expect((await failure("punycode-encoder-decoder", "a-€", { mode: "decode" })).code).toBe("PUNYCODE_BAD_CHAR");
    expect((await failure("punycode-encoder-decoder", "x".repeat(100_001))).code).toBe("INPUT_TOO_LARGE");
  });

  it("percent core round-trips random strings", () => {
    const keep = setOf(ALNUM + ECMA_MARKS + ECMA_URI_RESERVED);
    for (const s of ["", "a", "ü", "😀x", "\u0000\u001f\u007f", "%25", "+"]) {
      expect(percentDecode(percentEncode(s, keep).text).text).toBe(s);
    }
  });
});

describe("HTML and XML", () => {
  it("entity tool encodes with names, numbers and scopes", async () => {
    expect(await text("html-entity-encoder-decoder", "é <b> © 😀")).toBe("&eacute; &lt;b&gt; &copy; &#128512;");
    expect(await text("html-entity-encoder-decoder", "é", { style: "decimal" })).toBe("&#233;");
    expect(await text("html-entity-encoder-decoder", "é", { style: "hex" })).toBe("&#xE9;");
    expect(await text("html-entity-encoder-decoder", "a<é", { scope: "markup" })).toBe("a&lt;é");
    expect(await text("html-entity-encoder-decoder", "ab", { scope: "all", style: "decimal" })).toBe("&#97;&#98;");
    expect(await text("html-entity-encoder-decoder", "'", { aposStyle: "hex" })).toBe("&#x27;");
    expect(await text("html-entity-encoder-decoder", "&eacute;&amp;lt;&#x1F600;&#128512;&notit;", { mode: "decode" })).toBe(
      "é&lt;😀😀¬it;",
    );
    expect(await text("html-entity-encoder-decoder", "&eacute;&amp;lt;&#x1F600;", { mode: "decode" })).toBe("é&lt;😀");
    expect((await failure("html-entity-encoder-decoder", "&bogus;", { mode: "decode", strict: true })).code).toBe("BAD_ENTITY");
    expect((await failure("html-entity-encoder-decoder", "&amp", { mode: "decode", strict: true })).code).toBe("BAD_ENTITY");
    expect((await failure("html-entity-encoder-decoder", "&#0;", { mode: "decode", strict: true })).code).toBe("BAD_ENTITY");
    expect((await failure("html-entity-encoder-decoder", "a\ud800")).code).toBe("LONE_SURROGATE");
  });

  it("round-trips arbitrary text through the entity tools", async () => {
    const s = 'Tom & "Jerry" <i>é</i> 日本 😀 \' \t\n';
    for (const style of ["named", "decimal", "hex"]) {
      for (const scope of ["markup", "non-ascii", "all"]) {
        const enc = await text("html-entity-encoder-decoder", s, { style, scope });
        expect(await text("html-entity-encoder-decoder", enc, { mode: "decode" }), `${style}/${scope}`).toBe(s);
      }
    }
    const enc = await text("html-numeric-entity-encoder", s, { scope: "all", base: "hex" });
    expect(await text("html-numeric-entity-encoder", enc, { mode: "decode" })).toBe(s);
  });

  it("escape / unescape handles the five characters and single-pass decoding", async () => {
    expect(await text("html-escape-unescape", `<a href="x">'&'</a>`)).toBe("&lt;a href=&quot;x&quot;&gt;&#39;&amp;&#39;&lt;/a&gt;");
    expect(await text("html-escape-unescape", `"'`, { quotes: "none" })).toBe(`"'`);
    expect(await text("html-escape-unescape", "&amp;lt; &#39; &quot; &eacute;", { mode: "decode" })).toBe("&lt; ' \" &eacute;");
    expect(await text("html-escape-unescape", "&amp;lt; &eacute;", { mode: "decode", decodeScope: "all" })).toBe("&lt; é");
  });

  it("numeric tool: astral code points are one entity and padding works", async () => {
    expect(await text("html-numeric-entity-encoder", "😀")).toBe("&#128512;");
    expect(await text("html-numeric-entity-encoder", "é", { base: "hex", upperHex: false, pad: 4 })).toBe("&#x00e9;");
    expect(await text("html-numeric-entity-encoder", "<é>", { scope: "markup" })).toBe("&#60;é&#62;");
    expect((await failure("html-numeric-entity-encoder", "&#xD800;", { mode: "decode" })).code).toBe("BAD_ENTITY");
  });

  it("named tool reports numeric fallbacks", async () => {
    const m = await meta("html-named-entity-encoder", "é 日", {});
    expect(m).toMatchObject({ named: 1, numericFallbacks: 1, fallbackChars: "U+65E5" });
    expect(await text("html-named-entity-encoder", "日", { fallback: "keep" })).toBe("日");
    expect(await text("html-named-entity-encoder", "'", { aposStyle: "named" })).toBe("&apos;");
    expect(await text("html-named-entity-encoder", "a!b", { scope: "symbols" })).toBe("a&excl;b");
  });

  it("XML tools: predefined entities, illegal characters, CDATA and attributes", async () => {
    expect(await text("xml-entity-encoder-decoder", `<a b="c">&'</a>`)).toBe("&lt;a b=&quot;c&quot;&gt;&amp;&apos;&lt;/a&gt;");
    expect(await text("xml-entity-encoder-decoder", "é😀", { nonAscii: "hex" })).toBe("&#xE9;&#x1F600;");
    expect((await failure("xml-entity-encoder-decoder", "a\u0001b")).code).toBe("XML_ILLEGAL_CHAR");
    expect(await text("xml-entity-encoder-decoder", "a\u0001b\ufffe", { illegal: "strip" })).toBe("ab");
    expect(await text("xml-entity-encoder-decoder", "a\u0001b", { illegal: "replace" })).toBe("a\ufffdb");
    expect(await text("xml-entity-encoder-decoder", "&lt;&#65;&#x42;", { mode: "decode" })).toBe("<AB");
    expect((await failure("xml-entity-encoder-decoder", "&nbsp;", { mode: "decode" })).code).toBe("XML_BAD_REFERENCE");
    expect((await failure("xml-entity-encoder-decoder", "a & b", { mode: "decode" })).code).toBe("XML_BAD_REFERENCE");
    expect((await failure("xml-entity-encoder-decoder", "&#1;", { mode: "decode" })).code).toBe("XML_BAD_REFERENCE");
    expect(await text("xml-entity-encoder-decoder", "&nbsp; a & b", { mode: "decode", unknown: "keep" })).toBe("&nbsp; a & b");
    expect(await text("xml-escape-unescape", "a<b>&c")).toBe("a&lt;b&gt;&amp;c");
    expect(await text("xml-escape-unescape", `a"b'c`, { context: "attribute", quote: "double" })).toBe("a&quot;b'c");
    expect(await text("xml-escape-unescape", "x]]>y", { style: "cdata" })).toBe("<![CDATA[x]]]]><![CDATA[>y]]>");
    expect(await text("xml-escape-unescape", "<![CDATA[x]]]]><![CDATA[>y]]>", { mode: "decode" })).toBe("x]]>y");
    expect((await failure("xml-escape-unescape", "x", { style: "cdata", context: "attribute" })).code).toBe("XML_CDATA_ATTR");
    expect((await failure("xml-escape-unescape", "<![CDATA[x", { mode: "decode" })).code).toBe("XML_BAD_CDATA");
  });

  it("XML attribute encoder keeps whitespace through normalisation", async () => {
    const raw = "a\tb\nc\r\nd \"q\" 'r' <&>";
    const enc = await text("xml-attribute-encoder-decoder", raw);
    expect(enc).toBe("a&#9;b&#10;c&#13;&#10;d &quot;q&quot; &apos;r&apos; &lt;&amp;&gt;");
    expect(await text("xml-attribute-encoder-decoder", enc, { mode: "decode" })).toBe(raw);
    expect(await text("xml-attribute-encoder-decoder", "a\tb\r\nc", { mode: "decode" })).toBe("a b c");
    expect(await text("xml-attribute-encoder-decoder", "a\nb", { mode: "decode", normalize: false })).toBe("a\nb");
    expect(await text("xml-attribute-encoder-decoder", 'x"y', { wrap: true })).toBe('"x&quot;y"');
  });

  const SVG =
    '<?xml version="1.0"?>\n<!-- c -->\n<svg width="10" height="10">\n  <text x="1">a <tspan>b</tspan></text>\n  <path d="M1 1h8v8z" fill="#f00"/>\n</svg>';

  it("SVG to data URI and back preserves the SVG", async () => {
    for (const encoding of ["percent-compact", "percent-strict", "base64"]) {
      for (const quote of ["double", "single"]) {
        const uri = await text("svg-to-data-uri", SVG, { encoding, quote, optimize: false });
        expect(uri.startsWith("data:image/svg+xml"), encoding).toBe(true);
        const back = await text("data-uri-to-svg", uri, { stripProlog: true });
        expect(back).toContain('<svg xmlns="http://www.w3.org/2000/svg" width="10"');
        expect(back).toContain('fill="#f00"/>');
        expect(back).toContain("<tspan>b</tspan>");
      }
    }
    const compact = await text("svg-to-data-uri", SVG, { output: "css" });
    expect(compact.startsWith('url("data:image/svg+xml,%3Csvg')).toBe(true);
    expect(compact).not.toContain("#");
    expect(compact).toContain("fill='%23f00'");
    expect(compact).not.toContain("<!--");
    const img = await text("svg-to-data-uri", SVG, { output: "img", encoding: "base64" });
    expect(img.startsWith('<img src="data:image/svg+xml;base64,')).toBe(true);
    const nonAscii = await text("svg-to-data-uri", '<svg xmlns="http://www.w3.org/2000/svg"><text>é€😀</text></svg>');
    expect(nonAscii).toMatch(/^[\x20-\x7e]+$/);
    expect(await text("data-uri-to-svg", nonAscii)).toContain("é€😀");
  });

  it("SVG tools flag scripts, handlers and external references and reject non-SVG", async () => {
    const evil =
      '<svg xmlns="http://www.w3.org/2000/svg" onload="x()"><script>alert(1)</script><image href="http://evil.test/a.png"/><foreignObject/></svg>';
    const m = await meta("svg-to-data-uri", evil);
    expect(String(m.warnings)).toMatch(/script.*onload.*evil\.test.*foreignObject/s);
    const uri = await text("svg-to-data-uri", evil, { encoding: "base64" });
    const mm = await meta("data-uri-to-svg", uri);
    expect(mm).toMatchObject({ scripts: 1, eventHandlers: 1, externalRefs: 1, looksLikeSvg: true });
    expect((await failure("svg-to-data-uri", "<div>hi</div>")).code).toBe("NOT_SVG");
    expect((await failure("svg-to-data-uri", "<svg><g>")).code).toBe("NOT_SVG");
    expect((await failure("data-uri-to-svg", "data:text/html;base64,PGI+")).code).toBe("NOT_SVG_MIME");
    expect((await failure("data-uri-to-svg", "hello")).code).toBe("NO_DATA_URI");
    expect((await failure("data-uri-to-svg", "data:image/svg+xml;charset=bogus,<svg/>")).code).toBe("BAD_CHARSET");
    expect(await text("data-uri-to-svg", "src=\"data:image/svg+xml;utf8,<svg xmlns='x'/>\" alt=''")).toBe("<svg xmlns='x'/>");
  });

  it("does not choke on pathological markup", async () => {
    const t0 = Date.now();
    await failure("svg-to-data-uri", "<!--".repeat(50_000));
    await text("data-uri-to-svg", "data:image/svg+xml," + "<svg ".repeat(50_000), {});
    await text("xml-entity-encoder-decoder", "&".repeat(100_000), { mode: "decode", unknown: "keep" });
    await text("html-entity-encoder-decoder", "&a".repeat(100_000), { mode: "decode" });
    expect(Date.now() - t0).toBeLessThan(5000);
  });
});

describe("text and alternative encodings", () => {
  it("Morse follows the ITU table and tolerates spacing variants", async () => {
    expect(await text("morse-code-encoder-decoder", "SOS")).toBe("... --- ...");
    expect(await text("morse-code-encoder-decoder", "Hi, you!")).toBe(".... .. --..-- / -.-- --- ..- -.-.--");
    expect(await text("morse-code-encoder-decoder", "a b", { dot: "·", dash: "−", wordSeparator: "spaces" })).toBe("·−   −···");
    expect(await text("morse-code-encoder-decoder", "... --- ...  /  .... .", { mode: "decode" })).toBe("SOS HE");
    expect(await text("morse-code-encoder-decoder", "·−·−·−\n−···", { mode: "decode" })).toBe(".\nB");
    expect(await text("morse-code-encoder-decoder", ".... ..   .-- ---", { mode: "decode" })).toBe("HI WO");
    expect(await text("morse-code-encoder-decoder", "<SK> a", { prosigns: true })).toBe("...-.- .-".replace("...-.- .-", "...-.- / .-"));
    expect(await text("morse-code-encoder-decoder", "...-.-", { mode: "decode", prosigns: true })).toBe("<SK>");
    expect((await failure("morse-code-encoder-decoder", "日本")).code).toBe("UNKNOWN_CHAR");
    expect(await text("morse-code-encoder-decoder", "a日b", { unknown: "skip" })).toBe(".- -...");
    expect((await failure("morse-code-encoder-decoder", "..-.-.-.-", { mode: "decode" })).code).toBe("UNKNOWN_CODE");
    expect((await failure("morse-code-encoder-decoder", "abc", { mode: "decode" })).code).toBe("UNKNOWN_CODE");
    for (const s of ["HELLO WORLD 123", "A.B,C?D'E!F/G(H)I&J:K;L=M+N-O_P\"Q$R@S"]) {
      expect(await text("morse-code-encoder-decoder", await text("morse-code-encoder-decoder", s), { mode: "decode" })).toBe(s);
    }
  });

  it("ROT13, ROT47, Caesar and Atbash are involutions or invert correctly", async () => {
    const s = "Hello, World! 123 ÄÖ";
    expect(await text("rot13-encoder-decoder", s)).toBe("Uryyb, Jbeyq! 123 ÄÖ");
    expect(await text("rot13-encoder-decoder", await text("rot13-encoder-decoder", s))).toBe(s);
    expect(await text("rot13-encoder-decoder", "a5", { digits: true })).toBe("n0");
    expect(await text("rot47-encoder-decoder", "Hello, World!")).toBe("w6==@[ (@C=5P");
    expect(await text("rot47-encoder-decoder", await text("rot47-encoder-decoder", s))).toBe(s);
    for (const amount of [1, 20, 93]) {
      expect(await text("rot47-encoder-decoder", await text("rot47-encoder-decoder", s, { amount }), { mode: "decode", amount })).toBe(s);
    }
    expect(await text("caesar-cipher-encoder-decoder", "Hello, World!", { shift: 3 })).toBe("Khoor, Zruog!");
    expect(await text("caesar-cipher-encoder-decoder", "Khoor, Zruog!", { shift: 3, mode: "decode" })).toBe("Hello, World!");
    expect(await text("caesar-cipher-encoder-decoder", s, { shift: 0 })).toBe(s);
    expect(await text("caesar-cipher-encoder-decoder", "xyz", { shift: 25 })).toBe("wxy");
    const bf = await exec("caesar-cipher-encoder-decoder", "Wkh txlfn eurzq ira mxpsv ryhu wkh odcb grj", { mode: "bruteforce" });
    expect((bf as TextOut).meta.mostLikelyShift).toBe(3);
    expect((bf as TextOut).text.split("\n")).toHaveLength(26);
    expect(await text("atbash-cipher-encoder-decoder", "Hello, World!")).toBe("Svool, Dliow!");
    expect(
      await text("atbash-cipher-encoder-decoder", await text("atbash-cipher-encoder-decoder", s, { digits: true }), { digits: true }),
    ).toBe(s);
  });

  it("Braille encodes grade 1 English and decodes it again", async () => {
    expect(await text("braille-text-converter", "abc")).toBe("⠁⠃⠉");
    expect(await text("braille-text-converter", "Hello")).toBe("⠠⠓⠑⠇⠇⠕");
    expect(await text("braille-text-converter", "NASA")).toBe("⠠⠠⠝⠁⠎⠁");
    expect(await text("braille-text-converter", "123")).toBe("⠼⠁⠃⠉");
    expect(await text("braille-text-converter", "3a")).toBe("⠼⠉⠰⠁");
    expect(await text("braille-text-converter", "a b", { space: "braille" })).toBe("⠁⠀⠃");
    for (const s of ["Hello World 2024", 'NASA said (yes)! Really? It\'s 3.14, ok; a-b/c: "q"', "A1 b2 12a", "line1\nline2"]) {
      const enc = await text("braille-text-converter", s);
      expect(await text("braille-text-decoder", enc), s).toBe(s.replace(/"q"/, "“q”"));
    }
    expect((await failure("braille-text-converter", "é")).code).toBe("UNKNOWN_CHAR");
    expect((await failure("braille-text-decoder", "⠿")).code).toBe("UNKNOWN_CHAR");
    expect(await text("braille-text-decoder", "⠿⠁", { unknown: "skip" })).toBe("a");
  });

  it("NATO converts with ICAO digit words and parses variants", async () => {
    expect(await text("nato-phonetic-alphabet-converter", "AJ 9")).toBe("Alfa Juliett / Niner");
    expect(await text("nato-phonetic-alphabet-converter", "x 1", { digits: "plain" })).toBe("X-ray / One");
    expect(await text("nato-phonetic-alphabet-converter", "Alpha Juliet X-ray Xray Niner Nine Wun One / Whisky", { mode: "decode" })).toBe(
      "AJXX9911 W",
    );
    const s = "Zulu 42 Foxtrot";
    expect(await text("nato-phonetic-alphabet-converter", await text("nato-phonetic-alphabet-converter", s), { mode: "decode" })).toBe(
      "ZULU 42 FOXTROT",
    );
    expect((await failure("nato-phonetic-alphabet-converter", "a!")).code).toBe("UNKNOWN_CHAR");
    expect((await failure("nato-phonetic-alphabet-converter", "Alfa banana", { mode: "decode" })).code).toBe("UNKNOWN_WORD");
  });

  it("Leetspeak substitutes and reverses best-effort", async () => {
    expect(await text("leetspeak-encoder-decoder", "Elite Test")).toBe("3l173 7357");
    expect(await text("leetspeak-encoder-decoder", "Hack", { level: "advanced" })).toBe("#4(|<");
    expect(await text("leetspeak-encoder-decoder", "7357 h4x", { mode: "decode" })).toBe("test hax");
    const adv = await text("leetspeak-encoder-decoder", "quick brown wolf", { level: "advanced" });
    expect(await text("leetspeak-encoder-decoder", adv, { mode: "decode", level: "advanced" })).toBe("quick brown wolf");
    expect(await text("leetspeak-encoder-decoder", "m@ster", { mode: "decode", case: "upper" })).toBe("mAster");
  });

  it("Bacon cipher uses 5-bit A/B groups in both variants", async () => {
    expect(await text("bacon-cipher-encoder-decoder", "abz")).toBe("AAAAA AAAAB BBAAB");
    expect(await text("bacon-cipher-encoder-decoder", "z", { variant: "classic24" })).toBe("BABBB");
    expect(await text("bacon-cipher-encoder-decoder", "ij", { variant: "classic24" })).toBe("ABAAA ABAAA");
    expect(await text("bacon-cipher-encoder-decoder", "ab", { symbols: "01", group: false })).toBe("0000000001");
    expect(await text("bacon-cipher-encoder-decoder", "AAAAA AAAAB / BBAAB", { mode: "decode", case: "lower" })).toBe("ab z");
    for (const variant of ["distinct26", "classic24"]) {
      const s = variant === "classic24" ? "THE QUICK BROWN FOX" : "THE QUICK BROWN FOX JUMPS";
      expect(
        await text("bacon-cipher-encoder-decoder", await text("bacon-cipher-encoder-decoder", s, { variant }), { mode: "decode", variant }),
      ).toBe(s);
    }
    expect((await failure("bacon-cipher-encoder-decoder", "AAAA", { mode: "decode" })).code).toBe("BAD_LENGTH");
    expect((await failure("bacon-cipher-encoder-decoder", "BBBBB", { mode: "decode" })).code).toBe("BAD_CODE");
    expect((await failure("bacon-cipher-encoder-decoder", "a", { symbols: "AA" })).code).toBe("BAD_SYMBOLS");
  });

  it("Tap code uses the 5x5 grid with K merged into C", async () => {
    expect(await text("tap-code-encoder-decoder", "ab", { format: "numbers" })).toBe("11 12");
    expect(await text("tap-code-encoder-decoder", "k", { format: "numbers" })).toBe("13");
    expect(await text("tap-code-encoder-decoder", "k", { format: "numbers", merge: "c-to-k" })).toBe("13");
    expect(await text("tap-code-encoder-decoder", "c", { merge: "c-to-k", format: "numbers" })).toBe("13");
    expect(await text("tap-code-encoder-decoder", "hi", { symbol: "*" })).toBe("** ***  ** ****");
    expect(await text("tap-code-encoder-decoder", ".. ...  .. ....", { mode: "decode" })).toBe("HI");
    expect(await text("tap-code-encoder-decoder", "11 12 / 55", { mode: "decode" })).toBe("AB Z");
    for (const s of ["WATER HELLO", "TAP CODE"]) {
      for (const format of ["dots", "numbers"]) {
        expect(
          await text("tap-code-encoder-decoder", await text("tap-code-encoder-decoder", s.replace(/C/g, "C"), { format }), {
            mode: "decode",
          }),
        ).toBe(s);
      }
    }
    expect((await failure("tap-code-encoder-decoder", "..", { mode: "decode" })).code).toBe("BAD_TAP");
    expect((await failure("tap-code-encoder-decoder", "...... .", { mode: "decode" })).code).toBe("BAD_TAP");
    expect((await failure("tap-code-encoder-decoder", "7")).code).toBe("UNKNOWN_CHAR");
  });

  it("uuencode and xxencode match reference output and round-trip bytes", async () => {
    expect(await text("uuencoder-uudecoder", "Cat", { filename: "cat.txt" })).toBe("begin 644 cat.txt\n#0V%T\n`\nend\n");
    expect(await text("uuencoder-uudecoder", "Hello, World!!!!!", { filename: "h.txt" })).toBe(
      "begin 644 h.txt\n12&5L;&\\L(%=O<FQD(2$A(2$`\n`\nend\n",
    );
    expect(await text("uuencoder-uudecoder", "Cat", { header: false, zeroChar: "space" })).toBe("#0V%T\n \n");
    expect(await text("xxencoder-xxdecoder", "Cat", { filename: "cat.txt" })).toBe("begin 644 cat.txt\n1Eq3o\n+\nend\n");
    expect((await meta("uuencoder-uudecoder", "begin 755 a b.txt\n#0V%T\n`\nend", { mode: "decode" })).filename).toBe("a b.txt");
    const bytes = Array.from({ length: 200 }, (_, i) => (i * 37 + 5) % 256);
    const hex = bytes.map((b) => b.toString(16).padStart(2, "0")).join("");
    for (const slug of ["uuencoder-uudecoder", "xxencoder-xxdecoder"]) {
      const enc = await text(slug, hex, { inputFormat: "hex", filename: "x.bin", permissions: "600" });
      expect(enc.split("\n")[1].length).toBe(61);
      expect(await text(slug, enc, { mode: "decode", outputFormat: "hex", strict: true }), slug).toBe(hex);
    }
    expect(await text("uuencoder-uudecoder", "#0V%T\n`\n", { mode: "decode" })).toBe("Cat");
    expect(await text("uuencoder-uudecoder", "begin 644 x\n#0V%T  \r\n`\r\nend\r\n", { mode: "decode" })).toBe("Cat");
    expect((await failure("uuencoder-uudecoder", "begin-base64 644 x\nQ2F0\n====", { mode: "decode" })).code).toBe("BEGIN_BASE64");
    expect((await failure("uuencoder-uudecoder", "begin 644 x\n#0V~T\n`\nend", { mode: "decode" })).code).toBe("BAD_LINE");
    expect((await failure("uuencoder-uudecoder", "begin 644 x\n#0V\n`\nend", { mode: "decode", strict: true })).code).toBe(
      "BAD_LINE_LENGTH",
    );
    expect((await failure("uuencoder-uudecoder", "x", { filename: "a\nb" })).code).toBe("BAD_FILENAME");
    expect((await failure("uuencoder-uudecoder", "x", { permissions: "999" })).code).toBe("BAD_PERMISSIONS");
    expect((await failure("uuencoder-uudecoder", "#0V%T\n`\n", { mode: "decode", strict: true })).code).toBe("NO_END");
  });
});

describe("hostile and boundary input", () => {
  it("handles NUL bytes, huge inputs and lone surrogates in every text tool", async () => {
    for (const [slug, t] of Object.entries(ALL)) {
      if (t.files) continue;
      for (const input of ["a\u0000b", "\ud83d", "x".repeat(2_000_001)]) {
        try {
          await exec(slug, input);
        } catch (e) {
          expect(e, `${slug}: ${JSON.stringify(input.slice(0, 5))}`).toBeInstanceOf(ClientToolError);
        }
      }
    }
  });

  it("every tool survives random decode attempts without raw exceptions", async () => {
    const junk = ["%", "&#", "====", "\\\\", "...---...", "⠿⠿", "begin", "AAAA AAAB", "]]>", "<![CDATA[", "xn--", "😀%F0%9F", "&#x110000;"];
    for (const [slug, t] of Object.entries(ALL)) {
      if (!t.options.some((o) => o.name === "mode")) continue;
      for (const input of junk) {
        for (const mode of ["decode", "encode"]) {
          try {
            await exec(slug, input, { mode });
          } catch (e) {
            expect(e, `${slug} ${mode} ${input}`).toBeInstanceOf(ClientToolError);
          }
        }
      }
    }
  });
});
