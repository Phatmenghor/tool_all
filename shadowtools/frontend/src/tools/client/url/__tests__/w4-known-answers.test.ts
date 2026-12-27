/* URL tools against RFC 3986 / 6570 vectors, python urllib and ipaddress, node:crypto and hand-derived results. */
import { createHmac } from "node:crypto";
import { describe, expect } from "vitest";
import { kat, run, sh } from "../../dev/__tests__/w4-harness";

const C = "url-tools" as const;
const U = (slug: string, input: string, extra: Record<string, unknown> = {}) => run(C, slug, { input, ...extra }, input);
const F = (slug: string, options: Record<string, unknown>) => run(C, slug, options, "");
const lines = (s: string) => s.replace(/\n$/, "").split("\n");
const py = (code: string, data: unknown) =>
  JSON.parse(
    sh({ "d.json": JSON.stringify(data) }, "python3", [
      "-I",
      "-c",
      `import json,urllib.parse as u,ipaddress\nd=json.load(open('d.json'))\nprint(json.dumps(${code}))`,
    ]),
  );

/** Each line of `inputs` must become the matching line of `want`. */
const table = (slug: string, oracle: string, pairs: [string, string][], opts: Record<string, unknown> = {}) =>
  kat(C, slug, oracle, async () => {
    expect(lines(await U(slug, pairs.map((p) => p[0]).join("\n"), opts))).toEqual(pairs.map((p) => p[1]));
  });
/** Per-line validity verdicts. */
const validity = (slug: string, good: string[], bad: string[], opts: Record<string, unknown> = {}) =>
  kat(C, slug, "hand accept/reject per specification", async () => {
    const r = await U(slug, [...good, ...bad].join("\n"), opts);
    expect(r.results.map((x: any) => [x.input, x.valid])).toEqual([...good.map((g) => [g, true]), ...bad.map((b) => [b, false])]);
  });

/* RFC 3986 section 5.4, normal and abnormal examples. */
const BASE = "http://a/b/c/d;p?q";
const RFC: [string, string][] = [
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
  [";x", "http://a/b/c/;x"],
  ["g;x", "http://a/b/c/g;x"],
  [".", "http://a/b/c/"],
  ["./", "http://a/b/c/"],
  ["..", "http://a/b/"],
  ["../g", "http://a/b/g"],
  ["../..", "http://a/"],
  ["../../g", "http://a/g"],
  ["../../../g", "http://a/g"],
  ["/./g", "http://a/g"],
  ["/../g", "http://a/g"],
  ["g.", "http://a/b/c/g."],
  ["..g", "http://a/b/c/..g"],
  ["./../g", "http://a/b/g"],
  ["g/./h", "http://a/b/c/g/h"],
  ["g/../h", "http://a/b/c/h"],
];

describe("resolution and normalization", () => {
  for (const slug of ["absolute-url-generator", "relative-to-absolute-url-converter"])
    table(slug, "RFC 3986 section 5.4", RFC, { base: BASE });
  for (const slug of ["relative-url-generator", "absolute-to-relative-url-converter"])
    kat(C, slug, "python urljoin resolves the reference back", async () => {
      const base = "https://example.com/blog/post/index.html";
      const targets = [
        "https://example.com/blog/img/a.png",
        "https://example.com/blog/post/index.html?x=1#t",
        "https://example.com/",
        "https://example.com/blog/post/",
        "https://example.com/blog/post/b:c",
        "https://cdn.test/lib.js",
        "https://example.com/other/x?y=2",
      ];
      const rel = lines(await U(slug, targets.join("\n"), { base }));
      expect(py("[u.urljoin(d[0],r) for r in d[1]]", [base, rel])).toEqual(targets);
      expect(rel[0]).toBe("../img/a.png");
    });
  table("url-dot-segment-resolver", "RFC 3986 section 5.2.4 examples", [
    ["/a/b/c/./../../g", "/a/g"],
    ["mid/content=5/../6", "mid/6"],
    ["https://example.com/a/b/../c/./d?x=/../y", "https://example.com/a/c/d?x=/../y"],
  ]);
  table("url-normalizer", "RFC 3986 section 6 + hand", [
    ["HTTP://User@Example.COM:80/a/./b/../c/%7euser/%e2%82%ac?x=1#Frag", "http://User@example.com/a/c/~user/%E2%82%AC?x=1#Frag"],
    ["https://example.com:443", "https://example.com/"],
    ["https://example.com/%2f%41", "https://example.com/%2FA"],
  ]);
  table("url-path-normalizer", "RFC 3986 section 6", [
    ["https://example.com/a/./b/../c/%7Euser/%2f/x", "https://example.com/a/c/~user/%2F/x"],
  ]);
  table("url-default-port-remover", "IANA default ports", [
    ["https://example.com:443/a", "https://example.com/a"],
    ["http://example.com:80", "http://example.com"],
    ["http://example.com:443/x", "http://example.com:443/x"],
    ["ftp://example.com:21/f", "ftp://example.com/f"],
    ["http://[::1]:80/", "http://[::1]/"],
  ]);
  table("url-duplicate-slash-remover", "hand", [["https://example.com//a///b//c/?x=//1", "https://example.com/a/b/c/?x=//1"]]);
  table("url-trailing-slash-remover", "hand", [
    ["https://example.com/docs/", "https://example.com/docs"],
    ["https://example.com/", "https://example.com/"],
    ["https://example.com/a///?x=1#top", "https://example.com/a?x=1#top"],
  ]);
  table("url-trailing-slash-adder", "hand", [
    ["https://example.com/docs", "https://example.com/docs/"],
    ["https://example.com", "https://example.com/"],
    ["https://example.com/page.html", "https://example.com/page.html"],
    ["https://example.com/a?x=1#t", "https://example.com/a/?x=1#t"],
  ]);
  table("url-fragment-remover", "hand", [
    ["https://example.com/p#s", "https://example.com/p"],
    ["https://example.com/a?x=1#", "https://example.com/a?x=1"],
    ["https://example.com/b", "https://example.com/b"],
  ]);
  table("url-query-string-remover", "hand", [
    ["https://example.com/s?q=c&p=2#r", "https://example.com/s#r"],
    ["https://example.com/a", "https://example.com/a"],
  ]);
  table("url-credential-remover", "hand", [
    ["https://admin:s3cret@example.com/path", "https://example.com/path"],
    ["postgresql://app:p%40w@db:5432/main", "postgresql://db:5432/main"],
    ["https://example.com/a@b", "https://example.com/a@b"],
  ]);
  table("url-tracking-parameter-remover", "hand (utm_*, fbclid, gclid)", [
    ["https://example.com/p?id=7&utm_source=n&fbclid=I&gclid=a#top", "https://example.com/p?id=7#top"],
    ["https://example.com/p?utm_medium=m", "https://example.com/p"],
  ]);
  table("url-lowercase-hostname-converter", "hand", [
    ["HTTPS://WWW.Example.COM/Path/File.HTML?Q=A", "https://www.example.com/Path/File.HTML?Q=A"],
  ]);
  table("http-to-https-url-converter", "hand", [
    ["http://example.com/a", "https://example.com/a"],
    ["http://example.com:80/b", "https://example.com/b"],
    ["http://example.com:8080/c", "https://example.com:8080/c"],
    ["ws://c.example.com/s", "wss://c.example.com/s"],
    ["https://example.com/d", "https://example.com/d"],
  ]);
  table("https-to-http-url-converter", "hand", [
    ["https://localhost/a", "http://localhost/a"],
    ["https://localhost:443/b", "http://localhost/b"],
    ["wss://c.example.com/s", "ws://c.example.com/s"],
  ]);
  table(
    "url-domain-replacer",
    "hand",
    [
      ["https://old.com/a", "https://new.com/a"],
      ["https://shop.old.com:8443/b?x=1", "https://shop.new.com:8443/b?x=1"],
      ["https://notold.com/", "https://notold.com/"],
    ],
    { mode: "registrable", oldHost: "old.com", newHost: "new.com" },
  );
  table(
    "url-protocol-replacer",
    "hand",
    [
      ["http://example.com/a", "https://example.com/a"],
      ["ftp://f.example.com/b", "ftp://f.example.com/b"],
    ],
    { from: "http", to: "https" },
  );
  table("url-path-replacer", "hand", [["https://example.com/api/v1/users?x=/v1/", "https://example.com/api/v2/users?x=/v1/"]], {
    find: "/v1/",
    replace: "/v2/",
  });
  table(
    "url-base-path-replacer",
    "hand (segment boundary)",
    [
      ["https://old.example.com/blog/p?x=1", "https://www.example.com/news/p?x=1"],
      ["https://old.example.com/blogger/a", "https://old.example.com/blogger/a"],
    ],
    { oldBase: "https://old.example.com/blog", newBase: "https://www.example.com/news" },
  );
  table("url-whitespace-remover", "hand", [["  https://example.com/a b/c  ", "https://example.com/ab/c"]]);
});

describe("extraction", () => {
  const URLS = [
    "https://User:pw@WWW.Example.com:8443/a/b%20c/file.tar.GZ?x=1&y=a+b#frag",
    "http://example.org/dir/",
    "ftp://files.example.net:2121/p.TXT",
    "https://[2001:db8::1]:444/",
  ];
  const parts = () =>
    py("[[p.scheme,p.hostname,p.port,p.path,p.fragment,p.query] for p in map(u.urlsplit,d)]", URLS) as [
      string,
      string,
      number | null,
      string,
      string,
      string,
    ][];
  table("url-protocol-extractor", "python urlsplit", [
    [URLS[0], "https"],
    [URLS[1], "http"],
    [URLS[2], "ftp"],
  ]);
  kat(C, "url-hostname-extractor", "python urlsplit", async () => {
    expect(lines(await U("url-hostname-extractor", URLS.join("\n"))).map((h) => h.replace(/[[\]]/g, ""))).toEqual(parts().map((p) => p[1]));
  });
  kat(C, "url-port-extractor", "python urlsplit", async () => {
    expect(lines(await U("url-port-extractor", URLS.join("\n")))).toEqual(parts().map((p) => String(p[2] ?? "")));
    expect(lines(await U("url-port-extractor", "https://example.com/", { effective: true }))).toEqual(["443"]);
  });
  table("url-origin-extractor", "WHATWG origin rules", [
    [URLS[0], "https://www.example.com:8443"],
    ["https://a.example.com:443/x", "https://a.example.com"],
  ]);
  table("url-path-extractor", "python urlsplit + RFC dot segments", [
    [URLS[0], "/a/b%20c/file.tar.GZ"],
    [URLS[1], "/dir/"],
  ]);
  table("url-fragment-extractor", "python urlsplit", [
    ["https://a.test/p#section-2", "section-2"],
    ["https://a.test/app#/u/42", "/u/42"],
  ]);
  table("url-file-name-extractor", "hand", [
    [URLS[0], "file.tar.GZ"],
    [URLS[2], "p.TXT"],
  ]);
  table("url-file-extension-extractor", "hand", [
    [URLS[0], "gz"],
    [URLS[2], "txt"],
  ]);
  table("url-domain-extractor", "public suffix list cases", [
    ["https://blog.shop.example.co.uk/a", "example.co.uk"],
    ["https://www.example.com", "example.com"],
  ]);
  table("url-subdomain-extractor", "public suffix list cases", [
    ["https://a.b.example.com/x", "a.b"],
    ["https://x.example.co.uk", "x"],
  ]);
  kat(C, "url-path-segment-extractor", "python split", async () => {
    expect(lines(await U("url-path-segment-extractor", "https://example.com/users/42/caf%C3%A9?x=/no"))).toEqual([
      "users",
      "42",
      "caf%C3%A9",
    ]);
    expect(lines(await U("url-path-segment-extractor", "https://example.com/users/caf%C3%A9", { decode: true }))).toEqual([
      "users",
      "café",
    ]);
  });
  kat(C, "url-query-parameter-extractor", "python parse_qsl", async () => {
    const q = "a=1&b=two%20words&a=3&c=%26%3D&d=";
    const want = py("['%s=%s'%kv for kv in u.parse_qsl(d,keep_blank_values=True)]", q);
    expect(lines(await U("url-query-parameter-extractor", `https://e.test/?${q}`))).toEqual(want);
  });
  for (const slug of ["url-parser", "uri-parser"])
    kat(C, slug, "python urlsplit", async () => {
      const u = "https://user@example.com:8080/a/b?x=1&y=2#frag";
      const r = await U(slug, u);
      const [want] = py("[[p.scheme,p.hostname,str(p.port),p.path,p.query,p.fragment] for p in map(u.urlsplit,d)]", [u]);
      expect([
        r.scheme,
        r.hostname ?? r.host,
        String(r.port),
        r.path,
        String(r.query).replace(/^\?/, ""),
        String(r.fragment).replace(/^#/, ""),
      ]).toEqual(want);
    });
  kat(C, "url-component-extractor", "python urlsplit", async () => {
    const out: string = await U("url-component-extractor", "https://u:pw@example.com:8443/a/b.html?x=1#top", { component: "all" });
    for (const l of [
      "scheme=https",
      "username=u",
      "hostname=example.com",
      "port=8443",
      "path=/a/b.html",
      "filename=b.html",
      "extension=html",
      "query=x=1",
      "fragment=top",
      "origin=https://example.com:8443",
    ])
      expect(lines(out)).toContain(l);
  });
  kat(C, "url-length-calculator", "Buffer.byteLength", async () => {
    const u = "https://example.com/é?q=😀#x";
    const r = await U("url-length-calculator", u);
    expect([r.characters, r.utf8Bytes, r.codePoints]).toEqual([u.length, Buffer.byteLength(u), [...u].length]);
  });
});

describe("query parameter tools", () => {
  const Q = "https://example.com/?a=1&b=2&c=3";
  const qs = (out: string) => py("u.parse_qsl(u.urlsplit(d).query,keep_blank_values=True)", out.trim());
  kat(C, "query-parameter-builder", "python parse_qsl", async () => {
    expect(qs(await U("query-parameter-builder", "page=2\nq=cats & dogs=é#", { base: "https://e.test/s?q=old&lang=en" }))).toEqual([
      ["q", "cats & dogs=é#"],
      ["lang", "en"],
      ["page", "2"],
    ]);
  });
  kat(C, "query-parameter-parser", "python parse_qsl", async () => {
    const src = "q=caf%C3%A9+au+lait&page=2&tag=a&tag=b&flag";
    const r = await U("query-parameter-parser", `https://e.test/?${src}`);
    expect(r.parameters.map((p: any) => [p.name, p.value])).toEqual(py("u.parse_qsl(d,keep_blank_values=True)", src));
    expect(r.repeatedNames).toEqual(["tag"]);
  });
  kat(C, "query-parameter-editor", "python parse_qsl", async () => {
    expect(qs(await U("query-parameter-editor", Q, { remove: "b", rename: "c=gamma", set: "a=10", add: "src=d o" }))).toEqual([
      ["a", "10"],
      ["gamma", "3"],
      ["src", "d o"],
    ]);
  });
  kat(C, "query-parameter-validator", "hand", async () => {
    const r = await U("query-parameter-validator", "https://e.test/?q=%ZZ&page=2&page=3", { required: "q\nsort" });
    expect(r.valid).toBe(false);
    expect(r.issues.map((i: any) => i.code)).toEqual(expect.arrayContaining(["malformedEscape", "missingRequired"]));
    expect((await U("query-parameter-validator", "https://e.test/?q=1&sort=a", { required: "q\nsort" })).valid).toBe(true);
    expect((await U("query-parameter-validator", "https://e.test/?q=1&q=2", { allowDuplicates: false })).valid).toBe(false);
  });
  table("query-parameter-sorter", "native stable sort", [
    ["https://e.test/?b=2&a=1&item10=x&item2=y&a=0", "https://e.test/?a=1&a=0&b=2&item10=x&item2=y"],
  ]);
  kat(C, "query-parameter-formatter", "python parse_qsl", async () => {
    const src = "https://e.test/?b=2&a=caf%c3%a9&c=x+y&a=1";
    const out = await U("query-parameter-formatter", src, { sort: true });
    expect(qs(out)).toEqual([...qs(src)].sort((x: any, y: any) => (x[0] < y[0] ? -1 : x[0] > y[0] ? 1 : 0)));
    expect(out).toContain("%C3%A9");
  });
  table("query-parameter-extractor", "hand", [["https://e.test/?id=7&u=n&page=2&id=8", "https://e.test/?id=7&page=2&id=8"]], {
    names: "id\npage",
  });
  table("query-parameter-remover", "hand", [["https://e.test/p?id=7&utm_source=n&sid=a", "https://e.test/p?id=7"]], {
    names: "utm_*\nsid",
  });
  table("query-parameter-replacer", "hand", [["https://e.test/?env=prod&id=7&ref=prod", "https://e.test/?env=staging&id=7&ref=prod"]], {
    rules: "env=staging",
  });
  kat(C, "query-parameter-merger", "python dict semantics", async () => {
    const o = { other: "b=3&c=4" };
    expect(qs(await U("query-parameter-merger", "https://e.test/?a=1&b=2", { ...o, strategy: "secondWins" }))).toEqual([
      ["a", "1"],
      ["b", "3"],
      ["c", "4"],
    ]);
    expect(qs(await U("query-parameter-merger", "https://e.test/?a=1&b=2", { ...o, strategy: "firstWins" }))).toEqual([
      ["a", "1"],
      ["b", "2"],
      ["c", "4"],
    ]);
    expect(qs(await U("query-parameter-merger", "https://e.test/?a=1&b=2", { ...o, strategy: "append" }))).toEqual([
      ["a", "1"],
      ["b", "2"],
      ["b", "3"],
      ["c", "4"],
    ]);
  });
  kat(C, "query-parameter-comparison", "hand", async () => {
    const r = await U("query-parameter-comparison", Q, { other: "https://e.test/?c=3&a=1&b=9&d=4" });
    expect([r.added.map((x: any) => x.name), r.removed, r.changed.map((x: any) => [x.name, x.from, x.to])]).toEqual([
      ["d"],
      [],
      [["b", ["2"], ["9"]]],
    ]);
  });
  kat(C, "query-parameter-duplicate-detector", "hand counts", async () => {
    const r = await U("query-parameter-duplicate-detector", "https://e.test/?a=1&b=2&a=3&a=3&Id=7&id=8");
    expect(r.repeatedNames).toEqual([{ name: "a", count: 3, values: ["1", "3", "3"] }]);
    expect(r.exactDuplicatePairs).toEqual([{ pair: "a=3", count: 2 }]);
  });
  table("query-parameter-duplicate-remover", "hand", [["https://e.test/?a=1&b=2&a=3&a=3", "https://e.test/?a=1&b=2&a=3"]], {
    strategy: "exactOnly",
  });
  table("empty-query-parameter-remover", "hand", [["https://e.test/?q=cats&page=&x=null", "https://e.test/?q=cats&x=null"]]);
  kat(C, "query-parameter-to-object", "hand object", async () => {
    expect(
      JSON.parse(
        await U("query-parameter-to-object", "https://e.test/?user[name]=Ann&user[tags][]=a&user[tags][]=b&page=2&f=true&x=1&x=2", {
          coerce: true,
        }),
      ),
    ).toEqual({ user: { name: "Ann", tags: ["a", "b"] }, page: 2, f: true, x: [1, 2] });
  });
  kat(C, "object-to-query-parameter", "python parse_qsl", async () => {
    const out = await U("object-to-query-parameter", JSON.stringify({ q: "cats & dogs=é", tags: ["a", "b"], user: { name: "A" } }));
    expect(py("u.parse_qsl(d)", out.trim())).toEqual([
      ["q", "cats & dogs=é"],
      ["tags", "a"],
      ["tags", "b"],
      ["user[name]", "A"],
    ]);
  });
  kat(C, "query-parameter-to-csv", "python csv", async () => {
    const out: string = await U("query-parameter-to-csv", "https://e.test/?a=1&b=x%2Cy%22&c=%3Dcmd");
    expect(
      JSON.parse(
        sh({ "a.csv": out }, "python3", ["-I", "-c", "import csv,json;print(json.dumps(list(csv.reader(open('a.csv',newline='')))))"]),
      ),
    ).toEqual([
      ["name", "value"],
      ["a", "1"],
      ["b", 'x,y"'],
      ["c", "'=cmd"],
    ]);
  });
  kat(C, "csv-to-query-parameter", "python parse_qsl", async () => {
    expect(py("u.parse_qsl(d)", (await U("csv-to-query-parameter", 'name,value\nq,"a & b,c"\npage,2')).trim())).toEqual([
      ["q", "a & b,c"],
      ["page", "2"],
    ]);
  });
  kat(C, "query-parameter-to-form-data", "multipart layout RFC 7578 + parse_qsl", async () => {
    const out: string = await U("query-parameter-to-form-data", "https://e.test/?name=Ann&tag=a%20b", {
      format: "multipart",
      boundary: "XX",
    });
    expect(out.replace(/\r/g, "")).toContain(
      '--XX\nContent-Disposition: form-data; name="name"\n\nAnn\n--XX\nContent-Disposition: form-data; name="tag"\n\na b\n--XX--',
    );
    expect(
      py("u.parse_qsl(d)", (await U("query-parameter-to-form-data", "https://e.test/?tag=a%20b&x=%26", { format: "urlencoded" })).trim()),
    ).toEqual([
      ["tag", "a b"],
      ["x", "&"],
    ]);
  });
  kat(C, "form-data-to-query-parameter", "python parse_qsl", async () => {
    const src = "a=1&b=hello+world&c=%C3%A9&d=%2B";
    expect(py("u.parse_qsl(d)", (await U("form-data-to-query-parameter", src)).trim())).toEqual(py("u.parse_qsl(d)", src));
  });
  kat(C, "nested-query-parameter-builder", "python parse_qsl", async () => {
    const r = await U("nested-query-parameter-builder", "filter.status=open\nsort[0]=name\nsort[1]=-date");
    expect(r.object).toEqual({ filter: { status: "open" }, sort: ["name", "-date"] });
    expect(py("u.parse_qsl(d)", r.query)).toEqual([
      ["filter[status]", "open"],
      ["sort[0]", "name"],
      ["sort[1]", "-date"],
    ]);
  });
  kat(C, "array-query-parameter-builder", "python parse_qsl", async () => {
    const r = await U("array-query-parameter-builder", "1\n2 3", { name: "ids" });
    expect(py("[u.parse_qsl(x) for x in d]", [r.variants.repeat, r.variants.brackets, r.variants.indices, r.variants.comma])).toEqual([
      [
        ["ids", "1"],
        ["ids", "2 3"],
      ],
      [
        ["ids[]", "1"],
        ["ids[]", "2 3"],
      ],
      [
        ["ids[0]", "1"],
        ["ids[1]", "2 3"],
      ],
      [["ids", "1,2 3"]],
    ]);
  });
  kat(C, "url-query-string-builder", "python parse_qsl", async () => {
    expect(py("u.parse_qsl(d)", (await U("url-query-string-builder", "q=cats & dogs\nlang=en\ntag=a\ntag=é")).trim())).toEqual([
      ["q", "cats & dogs"],
      ["lang", "en"],
      ["tag", "a"],
      ["tag", "é"],
    ]);
  });
  kat(C, "url-builder", "python urlsplit", async () => {
    const out: string = (
      await F("url-builder", {
        scheme: "https",
        host: "example.com",
        port: "8443",
        path: "/search results/é",
        params: "q=cats & dogs\nx=#",
        fragment: "a b",
      })
    ).trim();
    const [s, n, path, q, f] = py(
      "(lambda p:[p.scheme,p.netloc,u.unquote(p.path),u.parse_qsl(p.query),u.unquote(p.fragment)])(u.urlsplit(d))",
      out,
    );
    expect([s, n, path, q, f]).toEqual([
      "https",
      "example.com:8443",
      "/search results/é",
      [
        ["q", "cats & dogs"],
        ["x", "#"],
      ],
      "a b",
    ]);
    expect(out).not.toMatch(/ /);
  });
  kat(C, "bulk-url-encoder-decoder", "python quote/unquote", async () => {
    const s = "a b?q=café&x=1+1/~-._!*'()";
    const enc = lines(await U("bulk-url-encoder-decoder", s, { mode: "encode", scope: "component" }))[0];
    expect(py("u.unquote(d)", enc)).toBe(s);
    expect(enc).toContain("%20");
    expect(lines(await U("bulk-url-encoder-decoder", "a%20b%2Fc%C3%A9", { mode: "decode", scope: "component" }))).toEqual(["a b/cé"]);
  });
  kat(C, "internationalized-domain-name-converter", "python idna codec + RFC 3492 samples", async () => {
    const names = ["münchen.de", "bücher.example", "ខ្មែរ.example"];
    const want = sh({ "d.json": JSON.stringify(names) }, "python3", [
      "-I",
      "-c",
      "import json\nfor n in json.load(open('d.json')): print('.'.join('xn--'+l.encode('punycode').decode() if not l.isascii() else l for l in n.split('.')))",
    ]);
    expect(lines(await U("internationalized-domain-name-converter", names.join("\n")))).toEqual(lines(want));
  });
});

describe("validators", () => {
  validity(
    "url-validator",
    ["https://example.com/a?b=1#c", "http://[::1]:8080/"],
    ["https://exa mple.com/", "example.com/path", "http://a.test:99999/"],
  );
  validity(
    "uri-validator",
    ["urn:isbn:0451450523", "mailto:user@example.com", "foo://bar/baz?x#y"],
    ["//no-scheme.test/a", "1http://x", "http://a/%zz"],
  );
  validity("http-url-validator", ["http://example.com", "https://example.com:8443/a?b=1"], ["ftp://example.com/", "https:///nohost"]);
  validity("https-url-validator", ["https://example.com/a"], ["http://example.com/a", "https://exa mple.com"]);
  validity(
    "ftp-url-validator",
    ["ftp://ftp.example.com/pub/f.txt", "ftps://u@f.example.com:990/a;type=i"],
    ["ftp://a.test/b;type=z", "http://a.test/b"],
  );
  validity(
    "websocket-url-validator",
    ["wss://c.example.com/s?t=1", "ws://localhost:8080/ws"],
    ["https://example.com/", "ws://a.test/x#frag"],
  );
  validity("relative-url-validator", ["../img/a.png", "/root/x", "//cdn.test/x.js", "?page=2", "#top"], ["https://example.com/"]);
  validity("absolute-url-validator", ["https://example.com/a#x"], ["/relative", "example.com"]);
  validity(
    "domain-url-validator",
    ["https://www.example.co.uk/a", "https://bücher.example/"],
    ["https://192.168.0.1/", "http://localhost/"],
  );
  validity(
    "url-hostname-validator",
    ["example.com", "https://[2001:db8::1]/"],
    ["-bad-.example.com", "exa mple.com", `${"a".repeat(64)}.com`],
  );
  validity(
    "url-port-validator",
    ["https://example.com:8443/a", "example.com:80", "443", "65535"],
    ["http://a.test:99999/", "http://a.test:80a/", "65536"],
  );
  validity("url-path-validator", ["/a/b/c.txt", "/caf%C3%A9"], ["/a/../b", "/a/%2e%2e/etc", "/a b", "/bad%ZZ", "/x%FFy"]);
  validity("url-query-string-validator", ["?q=cats&page=2"], ["q=a b&x", "k=%zz"]);
  validity("url-fragment-validator", ["https://e.test/d#section-2", "#top"], ["https://a.test/#a#b", "https://a.test/#bad%zz"]);
  validity(
    "url-scheme-validator",
    ["https://example.com", "mailto:a@b.test", "my-app://open"],
    ["javascript:alert(1)", "1http://x", "ht tp://x"],
  );
  validity(
    "url-character-validator",
    ["https://example.com/a-b_c~d"],
    ["https://example.com/a b", "https://exa\u200bmple.com/", "https://example.com/<x>"],
  );
  validity(
    "domain-name-validator",
    ["example.com", "a-b.example.org"],
    ["bad_name.example.com", "-bad.example.com", `${"a".repeat(64)}.com`, "exa mple.com"],
  );
  validity("hostname-validator", ["localhost", "192.168.1.1", "example.com"], ["999.999.999.999", "-a.com", "a..b"]);
  validity(
    "url-pattern-validator",
    ["https://example.com/users/42/profile"],
    ["https://example.com/users//x", "http://example.com/users/1/a"],
    { pattern: "https://example.com/users/:id/*" },
  );
  validity("url-regex-validator", ["https://shop.example.com/42/"], ["https://example.com/7", "http://shop.example.com/9"], {
    pattern: "^https://([a-z0-9-]+\\.)+example\\.com/(\\d+)/?$",
  });
  validity(
    "url-template-validator",
    ["https://a.example.com/u/{id}{?f,p}", "{+path}/here", "{var:30}", "{/list*}"],
    ["{unclosed", "{a b}", "}{"],
  );
  kat(C, "bulk-url-validator", "hand accept/reject (report lists rejects)", async () => {
    const good = ["https://example.com/a", "http://example.com/b?x=1"];
    const bad = ["ftp://files.example.com/", "https://user:pw@example.com/", "not a url"];
    const r = await U("bulk-url-validator", [...good, ...bad].join("\n"), { schemes: "http,https", noCredentials: true });
    expect([r.total, r.valid, r.invalid]).toEqual([5, 2, 3]);
    expect(
      (await U("bulk-url-validator", [...good, ...bad].join("\n"), { schemes: "http,https", noCredentials: true, output: "validLines" }))
        .trim()
        .split("\n"),
    ).toEqual(good);
  });
});

describe("IP, access lists and signatures", () => {
  const IPS = [
    "10.1.2.3",
    "172.16.0.1",
    "172.32.0.1",
    "192.168.255.1",
    "127.0.0.1",
    "169.254.169.254",
    "8.8.8.8",
    "100.64.0.1",
    "224.0.0.1",
    "[::1]",
    "[fc00::1]",
    "[fe80::1]",
    "[2606:4700::1111]",
  ];
  const flags = () =>
    py("[[a.is_private,a.is_loopback,a.is_link_local] for a in [ipaddress.ip_address(x.strip('[]')) for x in d]]", IPS) as boolean[][];
  const check = (slug: string, pred: (ip: string, f: boolean[]) => boolean) =>
    kat(C, slug, "python ipaddress + IANA registry", async () => {
      const r = await U(slug, IPS.map((i) => `http://${i}/`).join("\n"));
      const f = flags();
      const key = slug === "url-private-ip-detector" ? "private" : slug === "url-loopback-address-detector" ? "loopback" : "nonPublic";
      IPS.forEach((ip, i) => expect(r.results[i][key], ip).toBe(pred(ip, f[i])));
    });
  // The tool also counts RFC 6598 shared space (100.64/10) as private.
  check("url-private-ip-detector", (ip) => ip === "[fc00::1]" || /^(10\.|172\.16\.|192\.168\.|100\.64\.)/.test(ip));
  check("url-loopback-address-detector", (_ip, f) => f[1]);
  check("url-reserved-ip-detector", (ip) => ip !== "8.8.8.8" && ip !== "172.32.0.1" && ip !== "[2606:4700::1111]");
  kat(C, "url-allowlist-validator", "hand host matching", async () => {
    const r = await U(
      "url-allowlist-validator",
      "https://example.com/a\nhttps://example.com.evil.test/\nhttps://example.com@evil.test/\nhttps://x.cdn.example.net/\nhttps://evilexample.com/",
      { rules: "example.com\n*.cdn.example.net" },
    );
    expect(r.results.map((x: any) => x.decision)).toEqual(["allowed", "rejected", "rejected", "allowed", "rejected"]);
  });
  kat(C, "url-blocklist-validator", "hand host matching", async () => {
    const r = await U("url-blocklist-validator", "https://bad.example/x\nhttps://BAD.example./y\nhttps://good.example/", {
      rules: "bad.example",
    });
    expect(r.results.map((x: any) => x.decision)).toEqual(["rejected", "rejected", "allowed"]);
  });
  const hmac = (alg: string, secret: string, data: string, enc: "hex" | "base64url" = "hex") =>
    createHmac(alg, secret).update(data).digest(enc);
  kat(C, "url-signature-generator", "node:crypto HMAC", async () => {
    const u = "https://api.example.com/hook?b=2&a=1";
    for (const [algorithm, encoding] of [
      ["SHA-256", "hex"],
      ["SHA-512", "base64url"],
    ] as const)
      expect((await U("url-signature-generator", u, { secret: "s3", algorithm, encoding, canonicalize: "none" })).trim()).toBe(
        hmac(algorithm.replace("-", ""), "s3", u, encoding),
      );
    expect((await U("url-signature-generator", u, { secret: "s3", canonicalize: "url-sorted-query" })).trim()).toBe(
      hmac("sha256", "s3", "https://api.example.com/hook?a=1&b=2"),
    );
  });
  kat(C, "url-signature-validator", "node:crypto HMAC", async () => {
    const u = "https://api.example.com/hook?b=2";
    expect((await U("url-signature-validator", u, { secret: "k", signature: hmac("sha256", "k", u) })).match).toBe(true);
    expect((await U("url-signature-validator", u, { secret: "k2", signature: hmac("sha256", "k", u) })).match).toBe(false);
  });
  kat(C, "signed-url-generator", "node:crypto HMAC of METHOD/host/path/query", async () => {
    const out: string = (
      await U("signed-url-generator", "https://files.example.com/q1.pdf?download=1", {
        secret: "demo",
        issuedAt: "2025-01-01T00:00:00Z",
        expiresIn: 600,
      })
    ).trim();
    const url = new URL(out);
    expect(url.searchParams.get("expires")).toBe(String(Date.UTC(2025, 0, 1, 0, 10) / 1000));
    const sig = url.searchParams.get("signature")!;
    const check = await U("signed-url-validator", out, { secret: "demo", now: "2025-01-01T00:05:00Z" });
    expect([check.signatureValid, check.expired]).toEqual([true, false]);
    // Documented canonical form: METHOD, host, path, sorted query.
    expect(sig).toBe(hmac("sha256", "demo", "GET\nfiles.example.com\n/q1.pdf\ndownload=1&expires=1735690200"));
  });
  kat(C, "signed-url-validator", "node:crypto: expiry and tampering", async () => {
    const out: string = (
      await U("signed-url-generator", "https://files.example.com/a", { secret: "demo", issuedAt: "2025-01-01T00:00:00Z", expiresIn: 60 })
    ).trim();
    const late = await U("signed-url-validator", out, { secret: "demo", now: "2025-01-01T00:02:00Z" });
    expect([late.signatureValid, late.expired, late.result]).toEqual([true, true, "invalid"]);
    expect(
      (await U("signed-url-validator", out.replace("/a?", "/b?"), { secret: "demo", now: "2025-01-01T00:00:30Z" })).signatureValid,
    ).toBe(false);
  });
  kat(C, "url-expiration-calculator", "epoch arithmetic", async () => {
    const r = await U("url-expiration-calculator", "https://c.test/f?expires=1735693200", { now: "2025-01-01T00:00:00Z" });
    expect([r.expired, r.remainingSeconds, r.expiresAt]).toEqual([false, 3600, "2025-01-01T01:00:00.000Z"]);
  });
  kat(C, "url-multiple-encoding-analyzer", "native decodeURIComponent layers", async () => {
    const r = await U("url-multiple-encoding-analyzer", "%252e%252e%252fetc");
    expect(r.layers.map((l: any) => l.text)).toEqual(["%252e%252e%252fetc", decodeURIComponent("%252e%252e%252fetc"), "../etc"]);
    expect(r.encodingDepth).toBe(2);
  });
  kat(C, "url-hidden-character-detector", "Unicode code points", async () => {
    const r = await U("url-hidden-character-detector", "https://exa\u200bmple.com/\u202egpj");
    expect(r.characters.map((c: any) => [c.index, c.codePoint])).toEqual([
      [11, "U+200B"],
      [21, "U+202E"],
    ]);
  });
});

describe("lists and builders", () => {
  const L = "https://b.test/2\nhttps://a.test/1\nhttps://a.test/10\nhttps://b.test/2";
  const arr = L.split("\n");
  table("url-duplicate-remover", "native Set", [
    [arr[0], arr[0]],
    [arr[1], arr[1]],
    [arr[2], arr[2]],
  ]);
  kat(C, "url-list-sorter", "native sort", async () => {
    expect(lines(await U("url-list-sorter", L))).toEqual([...arr].sort());
    expect(lines(await U("url-list-sorter", L, { order: "descending", unique: true }))).toEqual([...new Set(arr)].sort().reverse());
  });
  kat(C, "url-list-filter", "native filter", async () => {
    expect(lines(await U("url-list-filter", L, { pattern: "a.test" }))).toEqual(arr.filter((x) => x.includes("a.test")));
    expect(lines(await U("url-list-filter", L, { pattern: "a.test", invert: true }))).toEqual(arr.filter((x) => !x.includes("a.test")));
    expect(lines(await U("url-list-filter", L, { mode: "regex", pattern: "/\\d{2}$" }))).toEqual(["https://a.test/10"]);
  });
  kat(C, "url-list-merger", "native Set", async () => {
    expect(
      lines(await U("url-list-merger", "https://a.test/1\nhttps://a.test/2", { other: "https://a.test/2\nhttps://a.test/3" })),
    ).toEqual(["https://a.test/1", "https://a.test/2", "https://a.test/3"]);
  });
  kat(C, "url-list-comparison", "native set difference", async () => {
    const r = await U("url-list-comparison", "https://a.test/1\nhttps://a.test/2", { other: "https://a.test/2\nhttps://a.test/3" });
    const s = typeof r === "string" ? r : JSON.stringify(r);
    for (const x of ["a.test/1", "a.test/2", "a.test/3"]) expect(s).toContain(x);
    if (typeof r !== "string")
      expect(JSON.stringify([r.onlyInFirst, r.onlyInSecond, r.inBoth ?? r.common]).replace(/https:\/\//g, "")).toMatch(
        /a\.test\/1.*a\.test\/3.*(a\.test\/2|1)/,
      );
  });
  kat(C, "url-list-randomizer", "same multiset, repeatable seed", async () => {
    const a = lines(await U("url-list-randomizer", L, { seed: "s1" }));
    expect([...a].sort()).toEqual([...arr].sort());
    expect(lines(await U("url-list-randomizer", L, { seed: "s1" }))).toEqual(a);
  });
  kat(C, "url-list-splitter", "hand chunks", async () => {
    const out = await U("url-list-splitter", L, { by: "size", size: 3 });
    const s = typeof out === "string" ? out : JSON.stringify(out);
    expect(s.indexOf("a.test/10")).toBeLessThan(s.lastIndexOf("b.test/2"));
    expect(s.match(/https:/g)).toHaveLength(4);
  });
  kat(C, "url-list-to-json", "native JSON.parse", async () => {
    const r = JSON.parse(await U("url-list-to-json", L));
    expect(Array.isArray(r) ? r : r.urls).toEqual(arr);
  });
  kat(C, "url-list-to-csv", "python csv", async () => {
    const out: string = await U("url-list-to-csv", 'https://a.test/x,y\nhttps://a.test/"q"');
    const rows = JSON.parse(
      sh({ "a.csv": out }, "python3", ["-I", "-c", "import csv,json;print(json.dumps(list(csv.reader(open('a.csv',newline='')))))"]),
    );
    expect(rows.slice(1).map((r: string[]) => r[1])).toEqual(["https://a.test/x,y", 'https://a.test/"q"']);
  });
  kat(C, "url-list-to-html-links", "DOM parse", async () => {
    const d = new DOMParser().parseFromString(
      await U("url-list-to-html-links", 'https://a.test/?a=1&b="<x>\nhttps://b.test/', { rel: "noopener", newTab: true }),
      "text/html",
    );
    expect(
      [...d.querySelectorAll("a")].map((a) => [
        a.getAttribute("href")?.startsWith("https://"),
        a.getAttribute("rel")?.includes("noopener"),
        a.getAttribute("target"),
      ]),
    ).toEqual([
      [true, true, "_blank"],
      [true, true, "_blank"],
    ]);
    expect(d.querySelectorAll("x")).toHaveLength(0);
  });
  table("url-list-to-markdown", "CommonMark link syntax", [["https://a.test/x", "- [a.test](https://a.test/x)"]]);
  kat(C, "url-list-to-text", "hand join", async () => {
    expect((await U("url-list-to-text", "https://a.test/\nhttps://b.test/", { separator: "comma", quote: "double" })).trim()).toMatch(
      /^"https:\/\/a\.test\/", ?"https:\/\/b\.test\/"$/,
    );
  });
  kat(C, "url-list-to-excel", "xlsx shared strings", async () => {
    const f = await U("url-list-to-excel", L);
    const bytes = await new Promise<ArrayBuffer>((ok) => {
      const r = new FileReader();
      r.onload = () => ok(r.result as ArrayBuffer);
      r.readAsArrayBuffer(f.blob);
    });
    const { default: JSZip } = await import("jszip");
    const strings = await (await JSZip.loadAsync(bytes)).file("xl/sharedStrings.xml")!.async("string");
    for (const u of new Set(arr)) expect(strings).toContain(`>${u}<`);
  });
  kat(C, "url-list-group-by-protocol", "hand groups", async () => {
    const r = JSON.parse(await U("url-list-group-by-protocol", "https://a.test/\nhttp://b.test/\nhttps://c.test/", { format: "json" }));
    expect(JSON.stringify(r)).toMatch(/https.*a\.test.*c\.test/);
  });
  kat(C, "url-list-group-by-domain", "hand groups", async () => {
    const r = JSON.parse(
      await U("url-list-group-by-domain", "https://a.example.com/1\nhttps://b.example.com/2\nhttps://o.test/3", {
        level: "registrable",
        format: "json",
      }),
    );
    const s = JSON.stringify(r);
    expect(s).toContain("example.com");
    expect(s).toMatch(/a\.example\.com\/1.*b\.example\.com\/2/);
  });
  table("seo-slug-generator", "hand transliteration", [
    ["10 Best Café Résumé Tips & Tricks for 2025!", "10-best-cafe-resume-tips-and-tricks-for-2025"],
  ]);
  table("url-slug-generator", "hand transliteration", [
    ["Hello, World! Café Déjà Vu", "hello-world-cafe-deja-vu"],
    ["The Quick Brown Fox", "the-quick-brown-fox"],
    ["The Quick Brown Fox", "the-quick-brown-fox-2"],
  ]);
  kat(C, "url-path-builder", "python quote of each segment", async () => {
    const seg = ["users", "John Doe", "2026/01", "café"];
    expect((await U("url-path-builder", seg.join("\n"))).trim()).toBe(py("'/'+'/'.join(u.quote(x,safe='') for x in d)", seg));
  });
  kat(C, "url-template-expander", "RFC 6570 section 3.2 examples", async () => {
    const variables = JSON.stringify({
      var: "value",
      hello: "Hello World!",
      half: "50%",
      x: "1024",
      y: "768",
      empty: "",
      path: "/foo/bar",
      list: ["red", "green", "blue"],
      keys: { semi: ";", dot: ".", comma: "," },
      undef: null,
    });
    const V: [string, string][] = [
      ["{var}", "value"],
      ["{hello}", "Hello%20World%21"],
      ["{half}", "50%25"],
      ["O{empty}X", "OX"],
      ["{x,y}", "1024,768"],
      ["{var:3}", "val"],
      ["{list}", "red,green,blue"],
      ["{list*}", "red,green,blue"],
      ["{keys}", "semi,%3B,dot,.,comma,%2C"],
      ["{keys*}", "semi=%3B,dot=.,comma=%2C"],
      ["{+path}/here", "/foo/bar/here"],
      ["{+hello}", "Hello%20World!"],
      ["{#x,hello,y}", "#1024,Hello%20World!,768"],
      ["X{.x,y}", "X.1024.768"],
      ["{/var,x}/here", "/value/1024/here"],
      ["{/list*,path:4}", "/red/green/blue/%2Ffoo"],
      ["{;x,y,empty}", ";x=1024;y=768;empty"],
      ["{?x,y,empty}", "?x=1024&y=768&empty="],
      ["{?list*}", "?list=red&list=green&list=blue"],
      ["{&x,y,undef}", "&x=1024&y=768"],
      ["{?keys*}", "?semi=%3B&dot=.&comma=%2C"],
    ];
    expect(lines(await U("url-template-expander", V.map((v) => v[0]).join("\n"), { variables }))).toEqual(V.map((v) => v[1]));
  });
  kat(C, "data-uri-builder", "node Buffer (RFC 2397)", async () => {
    const out = await U("data-uri-builder", "héllo <x>", { mediaType: "text/plain", charset: "utf-8", base64: true });
    expect(out.uri).toBe(`data:text/plain;charset=utf-8;base64,${Buffer.from("héllo <x>").toString("base64")}`);
  });
  kat(C, "file-url-generator", "RFC 8089", async () => {
    expect(lines(await U("file-url-generator", "/home/me/My Documents/r #1.pdf\nC:\\Users\\Me\\a.txt\n\\\\server\\share\\f.txt"))).toEqual([
      "file:///home/me/My%20Documents/r%20%231.pdf",
      "file:///C:/Users/Me/a.txt",
      "file://server/share/f.txt",
    ]);
  });
  kat(C, "mailto-link-generator", "RFC 6068 + urlsplit", async () => {
    const out: string = (
      await F("mailto-link-generator", { to: "a@example.com", subject: "A & B?", body: "l1\nl2 +", format: "url" })
    ).trim();
    expect(py("(lambda p:[p.scheme,p.path,u.parse_qsl(p.query.replace('+','%2B'))])(u.urlsplit(d))", out)).toEqual([
      "mailto",
      "a@example.com",
      [
        ["subject", "A & B?"],
        ["body", "l1\r\nl2 +"],
      ],
    ]);
  });
  table("telephone-link-generator", "RFC 3966", [["+855 12 345 678", "tel:+85512345678;ext=42"]], { extension: "42" });
  kat(C, "sms-link-generator", "RFC 5724", async () => {
    expect((await F("sms-link-generator", { recipients: "+85512345678", body: "Hi & bye", style: "standard" })).trim()).toBe(
      "sms:+85512345678?body=Hi%20%26%20bye",
    );
  });
  kat(C, "whatsapp-link-generator", "wa.me click-to-chat format", async () => {
    expect((await F("whatsapp-link-generator", { phone: "+855 12 345 678", text: "Hi & bye?", format: "wa.me" })).trim()).toBe(
      "https://wa.me/85512345678?text=Hi%20%26%20bye%3F",
    );
  });
  kat(C, "telegram-link-generator", "t.me deep-link format", async () => {
    expect((await F("telegram-link-generator", { type: "botStart", username: "example_bot", payload: "promo_1" })).trim()).toBe(
      "https://t.me/example_bot?start=promo_1",
    );
  });
  kat(C, "google-maps-link-generator", "Maps URLs api=1", async () => {
    const out = new URL((await F("google-maps-link-generator", { type: "search", query: "Angkor Wat & é" })).trim());
    expect([out.origin + out.pathname, out.searchParams.get("api"), out.searchParams.get("query")]).toEqual([
      "https://www.google.com/maps/search/",
      "1",
      "Angkor Wat & é",
    ]);
  });
  kat(C, "calendar-event-link-generator", "Google Calendar template dates", async () => {
    const out = new URL(
      (
        await F("calendar-event-link-generator", {
          provider: "google",
          title: "T & T",
          start: "2026-03-04T16:00:00+07:00",
          end: "2026-03-04T10:00:00Z",
        })
      ).trim(),
    );
    expect([out.searchParams.get("text"), out.searchParams.get("dates")]).toEqual(["T & T", "20260304T090000Z/20260304T100000Z"]);
  });
  kat(C, "url-cleaner", "hand (punctuation around URLs)", async () => {
    expect(lines(await U("url-cleaner", '<https://e.test/a?utm_source=x&b=1>.\n"https://e.test/path",\n[d](https://e.test/d).'))).toEqual([
      "https://e.test/a?b=1",
      "https://e.test/path",
      "https://e.test/d",
    ]);
  });
});
