/* Agent A: RFC 3986 section 5.4 reference resolution, section 6.2 normalization, RFC 6570 examples, round trips and the shared core helpers. */
import { describe, expect, it } from "vitest";
import { absolutize, relativize } from "../core/build";
import { normalizeUri, parseUri, recomposeUri, removeDotSegments, resolveReference, validateUri } from "../core/rfc3986";
import { expandTemplate, parseTemplate } from "../core/uri-template";
import { isSensitiveParam, maskUrl, parseQuery, readLines, serializeQuery } from "../core/url-common";

const BASE = "http://a/b/c/d;p?q";
const NORMAL: [string, string][] = [
  ["g:h", "g:h"],
  ["g", "http://a/b/c/g"],
  ["./g", "http://a/b/c/g"],
  ["g/", "http://a/b/c/g/"],
  ["/g", "http://a/g"],
  ["//g", "http://g"],
  ["?y", "http://a/b/c/d;p?y"],
  ["g?y", "http://a/b/c/g?y"],
  ["#s", "http://a/b/c/d;p?q#s"],
  ["g#s", "http://a/b/c/g#s"],
  ["g?y#s", "http://a/b/c/g?y#s"],
  [";x", "http://a/b/c/;x"],
  ["g;x", "http://a/b/c/g;x"],
  ["g;x?y#s", "http://a/b/c/g;x?y#s"],
  ["", "http://a/b/c/d;p?q"],
  [".", "http://a/b/c/"],
  ["./", "http://a/b/c/"],
  ["..", "http://a/b/"],
  ["../", "http://a/b/"],
  ["../g", "http://a/b/g"],
  ["../..", "http://a/"],
  ["../../", "http://a/"],
  ["../../g", "http://a/g"],
];
const ABNORMAL: [string, string][] = [
  ["../../../g", "http://a/g"],
  ["../../../../g", "http://a/g"],
  ["/./g", "http://a/g"],
  ["/../g", "http://a/g"],
  ["g.", "http://a/b/c/g."],
  [".g", "http://a/b/c/.g"],
  ["g..", "http://a/b/c/g.."],
  ["..g", "http://a/b/c/..g"],
  ["./../g", "http://a/b/g"],
  ["./g/.", "http://a/b/c/g/"],
  ["g/./h", "http://a/b/c/g/h"],
  ["g/../h", "http://a/b/c/h"],
  ["g;x=1/./y", "http://a/b/c/g;x=1/y"],
  ["g;x=1/../y", "http://a/b/c/y"],
  ["g?y/./x", "http://a/b/c/g?y/./x"],
  ["g?y/../x", "http://a/b/c/g?y/../x"],
  ["g#s/./x", "http://a/b/c/g#s/./x"],
  ["g#s/../x", "http://a/b/c/g#s/../x"],
  ["http:g", "http:g"],
];

describe("RFC 3986 section 5.4 reference resolution", () => {
  for (const [ref, want] of NORMAL) it(`normal "${ref}"`, () => expect(resolveReference(BASE, ref)).toBe(want));
  for (const [ref, want] of ABNORMAL) it(`abnormal "${ref}"`, () => expect(resolveReference(BASE, ref)).toBe(want));
  it("non-strict mode treats http:g as relative", () => expect(resolveReference(BASE, "http:g", false)).toBe("http://a/b/c/g"));
  it("remove_dot_segments examples of section 5.2.4", () => {
    expect(removeDotSegments("/a/b/c/./../../g")).toBe("/a/g");
    expect(removeDotSegments("mid/content=5/../6")).toBe("mid/6");
  });
  it("records a trace", () => {
    const t: string[] = [];
    removeDotSegments("/a/b/c/./../../g", t);
    expect(t.length).toBeGreaterThan(3);
  });
});

describe("RFC 3986 normalization", () => {
  it("section 6.2.2 example", () => expect(normalizeUri("eXAMPLE://a/./b/../b/%63/%7bfoo%7d")).toBe("example://a/b/c/%7Bfoo%7D"));
  it("case, default port, empty path", () => {
    expect(normalizeUri("HTTP://User@Example.COM:80/%7euser")).toBe("http://User@example.com/~user");
    expect(normalizeUri("http://example.com")).toBe("http://example.com/");
  });
  it("keeps a non-default port", () => expect(normalizeUri("https://example.com:8443/a")).toBe("https://example.com:8443/a"));
  it("does not decode reserved escapes", () => expect(normalizeUri("http://a/%2F%2f")).toBe("http://a/%2F%2F"));
});

describe("parse, recompose and validate", () => {
  it("RFC 3986 appendix B example", () => {
    const p = parseUri("http://www.ics.uci.edu/pub/ietf/uri/#Related");
    expect([p.scheme, p.authority, p.path, p.query, p.fragment]).toEqual([
      "http",
      "www.ics.uci.edu",
      "/pub/ietf/uri/",
      undefined,
      "Related",
    ]);
  });
  it("recompose is the inverse of parse", () => {
    for (const u of ["http://a/b?c#d", "mailto:a@b.test", "//h/p", "?q", "#f", "a/b", "file:///etc/hosts", "urn:isbn:0451450523"])
      expect(recomposeUri(parseUri(u))).toBe(u);
  });
  it("accepts valid and rejects invalid URIs", () => {
    expect(validateUri("https://example.com/a?b=1#c", true).issues).toEqual([]);
    expect(validateUri("http://a b/", true).issues.length).toBeGreaterThan(0);
    expect(validateUri("http://a/%zz", true).issues.some((i) => i.code === "badEscape")).toBe(true);
    expect(validateUri("http://a:99999/", true).issues.some((i) => i.code === "portRange")).toBe(true);
    expect(validateUri("http://[::1/", true).issues.length).toBeGreaterThan(0);
  });
});

describe("RFC 6570 examples", () => {
  const V = {
    count: ["one", "two", "three"],
    dom: ["example", "com"],
    dub: "me/too",
    hello: "Hello World!",
    half: "50%",
    var: "value",
    who: "fred",
    base: "http://example.com/home/",
    path: "/foo/bar",
    list: ["red", "green", "blue"],
    keys: { semi: ";", dot: ".", comma: "," },
    v: "6",
    x: "1024",
    y: "768",
    empty: "",
    empty_keys: {},
    undef: null,
  };
  const CASES: [string, string][] = [
    ["{var}", "value"],
    ["{hello}", "Hello%20World%21"],
    ["{half}", "50%25"],
    ["O{empty}X", "OX"],
    ["O{undef}X", "OX"],
    ["{x,y}", "1024,768"],
    ["{x,hello,y}", "1024,Hello%20World%21,768"],
    ["?{x,empty}", "?1024,"],
    ["?{x,undef}", "?1024"],
    ["{+var}", "value"],
    ["{+hello}", "Hello%20World!"],
    ["{+half}", "50%25"],
    ["{base}index", "http%3A%2F%2Fexample.com%2Fhome%2Findex"],
    ["{+base}index", "http://example.com/home/index"],
    ["O{+empty}X", "OX"],
    ["{+path}/here", "/foo/bar/here"],
    ["here?ref={+path}", "here?ref=/foo/bar"],
    ["up{+path}{var}/here", "up/foo/barvalue/here"],
    ["{+x,hello,y}", "1024,Hello%20World!,768"],
    ["{+path,x}/here", "/foo/bar,1024/here"],
    ["{#var}", "#value"],
    ["{#hello}", "#Hello%20World!"],
    ["{#path,x}/here", "#/foo/bar,1024/here"],
    ["X{.var}", "X.value"],
    ["X{.x,y}", "X.1024.768"],
    ["X{.empty}", "X."],
    ["X{.undef}", "X"],
    ["{/var}", "/value"],
    ["{/var,x}/here", "/value/1024/here"],
    ["{/var,empty}", "/value/"],
    ["{;x,y}", ";x=1024;y=768"],
    ["{;x,y,empty}", ";x=1024;y=768;empty"],
    ["{?x,y}", "?x=1024&y=768"],
    ["{?x,y,empty}", "?x=1024&y=768&empty="],
    ["?fixed=yes{&x}", "?fixed=yes&x=1024"],
    ["{&x,y,empty}", "&x=1024&y=768&empty="],
    ["{var:3}", "val"],
    ["{var:30}", "value"],
    ["{list}", "red,green,blue"],
    ["{list*}", "red,green,blue"],
    ["{keys}", "semi,%3B,dot,.,comma,%2C"],
    ["{keys*}", "semi=%3B,dot=.,comma=%2C"],
    ["{+path:6}/here", "/foo/b/here"],
    ["{+list}", "red,green,blue"],
    ["{+keys}", "semi,;,dot,.,comma,,"],
    ["{+keys*}", "semi=;,dot=.,comma=,"],
    ["{#path:6}/here", "#/foo/b/here"],
    ["{#list*}", "#red,green,blue"],
    ["X{.list}", "X.red,green,blue"],
    ["X{.list*}", "X.red.green.blue"],
    ["X{.keys*}", "X.semi=%3B.dot=..comma=%2C"],
    ["{/list*,path:4}", "/red/green/blue/%2Ffoo"],
    ["{/keys*}", "/semi=%3B/dot=./comma=%2C"],
    ["{;hello:5}", ";hello=Hello"],
    ["{;list}", ";list=red,green,blue"],
    ["{;list*}", ";list=red;list=green;list=blue"],
    ["{;keys}", ";keys=semi,%3B,dot,.,comma,%2C"],
    ["{;keys*}", ";semi=%3B;dot=.;comma=%2C"],
    ["{?var:3}", "?var=val"],
    ["{?list}", "?list=red,green,blue"],
    ["{?list*}", "?list=red&list=green&list=blue"],
    ["{?keys}", "?keys=semi,%3B,dot,.,comma,%2C"],
    ["{?keys*}", "?semi=%3B&dot=.&comma=%2C"],
    ["{&var:3}", "&var=val"],
    ["{&list*}", "&list=red&list=green&list=blue"],
    ["{&keys*}", "&semi=%3B&dot=.&comma=%2C"],
    ["{count}", "one,two,three"],
    ["{count*}", "one,two,three"],
    ["{/count}", "/one,two,three"],
    ["{/count*}", "/one/two/three"],
    ["{;count}", ";count=one,two,three"],
    ["{;count*}", ";count=one;count=two;count=three"],
    ["{?count}", "?count=one,two,three"],
    ["{?count*}", "?count=one&count=two&count=three"],
    ["{&count*}", "&count=one&count=two&count=three"],
    ["{dub}", "me%2Ftoo"],
    ["{+dub}", "me/too"],
    ["{dom*}", "example,com"],
    ["www{.dom*}", "www.example.com"],
  ];
  for (const [tpl, want] of CASES) it(tpl, () => expect(expandTemplate(tpl, V).output).toBe(want));
  it("reports syntax errors with positions and never throws", () => {
    for (const bad of ["{", "}", "{}", "{a b}", "{=x}", "{x:0}", "{x:10000}", "{x:3*}", "{a,,b}", "{!x}", "{x*:3}"]) {
      expect(parseTemplate(bad).issues.length, bad).toBeGreaterThan(0);
    }
  });
  it("handles 5,000 expressions without trouble", () => {
    const t = "{a}".repeat(5000);
    expect(expandTemplate(t, { a: "x" }).output).toBe("x".repeat(5000));
  });
});

describe("relativize / absolutize round trip", () => {
  const base = "https://example.com/blog/post/index.html?x=1";
  const targets = [
    "https://example.com/blog/post/index.html?x=1",
    "https://example.com/blog/img/a.png",
    "https://example.com/blog/post/index.html?x=2#t",
    "https://example.com/",
    "https://example.com/blog/post/",
    "https://example.com/blog/post/sub/a;b?c#d",
    "https://example.com/other?y=1",
    "https://example.com/a/../b".replace("/a/../b", "/b"),
    "https://example.com/blog/post/index.html#frag",
  ];
  for (const style of ["relative", "absolutePath", "networkPath"] as const) {
    for (const t of targets) it(`${style}: ${t}`, () => expect(absolutize(base, relativize(base, t, style))).toBe(t));
  }
});

describe("masking, queries and line reading", () => {
  it("masks passwords and sensitive parameters", () => {
    const m = maskUrl("https://me:hunter2@example.com/a?token=abc&q=cats&api_key=zzz");
    expect(m).not.toContain("hunter2");
    expect(m).not.toContain("abc");
    expect(m).not.toContain("zzz");
    expect(m).toContain("q=cats");
  });
  it("recognizes sensitive names", () => {
    for (const n of ["token", "access_token", "password", "api_key", "secret", "signature", "X-Amz-Signature"])
      expect(isSensitiveParam(n), n).toBe(true);
    expect(isSensitiveParam("page")).toBe(false);
  });
  it("round trips a query with unicode, plus and equals", () => {
    const q = "a=%C3%A9&b=x+y&c=1%3D2&d";
    const pairs = parseQuery(q);
    expect(pairs.map((p) => [p.key, p.value])).toEqual([
      ["a", "é"],
      ["b", "x y"],
      ["c", "1=2"],
      ["d", ""],
    ]);
    expect(
      serializeQuery(
        pairs.map((p) => ({ key: p.key, value: p.value })),
        "form",
      ),
    ).toContain("a=%C3%A9&b=x+y&c=1%3D2");
  });
  it("caps lines, line length and rejects NUL", () => {
    expect(() => readLines("a\n".repeat(100_001))).toThrow();
    expect(() => readLines("x".repeat(5000))).toThrow();
    expect(() => readLines("a\u0000b")).toThrow();
    expect(readLines("a\r\n\r\n b \n")).toEqual(["a", "b"]);
  });
});
