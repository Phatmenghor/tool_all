/* Independent known answers: protocols, escapes, Unicode, URL, HTML/XML, ciphers, analysis. Oracles: RFC vectors, Node, python. */
import { spawnSync } from "node:child_process";
import { X509Certificate } from "node:crypto";
import { domainToASCII } from "node:url";
import { describe, expect } from "vitest";
import { ENCODING_TOOLS } from "..";
import { bytesAre, enc, eq, has, makeKat, python, rejects, runner } from "./kat-helper";

const run = runner(ENCODING_TOOLS);
const k = makeKat(run);
const TXT = "Hello, ខ្មែរ 😀 <a&b>";
const json = (want: unknown) => (o: { text: string }) => expect(JSON.parse(o.text)).toEqual(want);
/** escape then unescape with the tool itself, plus a hand-written expected escaped form. */
function escapePair(
  slug: string,
  oracle: string,
  raw: string,
  escaped: string,
  opts: Record<string, unknown> = {},
  mode = ["escape", "unescape"],
) {
  k(slug, oracle, raw, { mode: mode[0], ...opts }, eq(escaped));
  k(slug, oracle, escaped, { mode: mode[1], ...opts }, (o) => expect(o.text).toBe(raw));
}

describe("binary protocols", () => {
  const obj = { a: 1, b: [2, 3] };
  escapePairObj("cbor-encoder-decoder", "RFC8949 appendix A", obj, "a26161016162820203");
  escapePairObj("messagepack-encoder-decoder", "msgpack spec by hand", obj, "82a16101a162920203");
  escapePairObj("bson-encoder-decoder", "bsonspec.org example", { hello: "world" }, "160000000268656c6c6f0006000000776f726c640000");
  function escapePairObj(slug: string, oracle: string, value: unknown, hex: string) {
    k(slug, oracle, JSON.stringify(value), {}, (o) => expect(o.text.replace(/\s/g, "").toLowerCase()).toBe(hex));
    k(slug, oracle, hex, { mode: "decode" }, json(value));
    rejects(run, slug, slug === "messagepack-encoder-decoder" ? "c1" : "ff", { mode: "decode" });
  }
  k("protocol-buffers-encoder-decoder", "protobuf.dev encoding guide 08 96 01", "089601", {}, has("150"));
  k("protocol-buffers-encoder-decoder", "protobuf.dev encoding guide string field", "120774657374696e67", {}, has("testing"));
  const der = "301702010106092a864886f70d01010105000c0568656c6c6f";
  k("asn-1-decoder", "X.690 by hand", der, {}, has("1.2.840.113549.1.1.1", "hello", /INTEGER/i, /NULL/i));
  k("asn-1-structure-viewer", "X.690 by hand", der, {}, has(/SEQUENCE/i, "1.2.840.113549.1.1.1"));
  rejects(run, "asn-1-decoder", "30ff01");
  const bin = Buffer.from("3003020105", "hex");
  const pem = `-----BEGIN DATA-----\n${bin.toString("base64")}\n-----END DATA-----`;
  k("pem-encoder-decoder", "RFC7468 by hand", bin.toString("hex"), {}, (o) => expect(o.text.trim()).toBe(pem));
  k("pem-encoder-decoder", "RFC7468 by hand", pem, { mode: "decode" }, (o) => expect(o.text.trim().toLowerCase()).toBe("3003020105"));
  k("der-to-pem", "RFC7468 by hand", "3003020105", { label: "DATA" }, (o) => expect(o.text.trim()).toBe(pem));
  k("pem-to-der", "Buffer", pem, {}, (o) => expect(o.text.replace(/\s/g, "").toLowerCase()).toBe("3003020105"));
  const crt = spawnSync("openssl", [
    "req",
    "-x509",
    "-newkey",
    "ed25519",
    "-nodes",
    "-keyout",
    "/dev/null",
    "-subj",
    "/CN=kat.example.test",
    "-days",
    "30",
    "-outform",
    "DER",
  ]).stdout;
  k("certificate-base64-decoder", "openssl-generated certificate", crt.toString("base64"), {}, (o) => {
    expect(o.text).toContain("kat.example.test");
    expect(o.text.replace(/:/g, "").toUpperCase()).toContain(new X509Certificate(crt).serialNumber.replace(/^0+/, ""));
  });
  k("punycode-encoder-decoder", "RFC3492 / Node url", "bücher", {}, eq("bcher-kva"));
  k("punycode-encoder-decoder", "RFC3492", "bcher-kva", { mode: "decode" }, eq("bücher"));
  k("internationalized-domain-name-encoder-decoder", "node:url domainToASCII", "münchen.example", {}, eq(domainToASCII("münchen.example")));
  k(
    "internationalized-domain-name-encoder-decoder",
    "node:url domainToASCII",
    domainToASCII("ខ្មែរ.example"),
    { mode: "decode" },
    eq("ខ្មែរ.example"),
  );
  k("quoted-printable-encoder-decoder", "python quopri", "café = ok", {}, (o) => expect(o.text.trim()).toBe("caf=C3=A9 =3D ok"));
  k("quoted-printable-encoder-decoder", "python quopri", "caf=C3=A9 =3D ok", { mode: "decode" }, eq("café = ok"));
  k("mime-encoder-decoder", "Buffer", TXT, {}, has(enc(TXT).toString("base64")));
  k("mime-encoder-decoder", "Buffer", enc(TXT).toString("base64"), { mode: "decode" }, eq(TXT));
  for (const slug of ["rfc-2047-encoder-decoder", "mime-header-encoder-decoder"]) {
    const hp = slug === "mime-header-encoder-decoder" ? "Subject: " : "";
    k(slug, "Buffer RFC2047", hp + "=?UTF-8?B?" + enc("héllo ខ្មែរ").toString("base64") + "?=", { mode: "decode" }, has("héllo ខ្មែរ"));
    k(
      slug,
      "Buffer",
      hp + "héllo",
      { mode: "encode", encoding: "B" },
      has(new RegExp(`=\\?utf-8\\?B\\?${enc("héllo").toString("base64")}\\?=`, "i")),
    );
  }
  k("rfc-5987-encoder-decoder", "RFC5987 3.2.2 example", "£ rates", {}, eq("UTF-8''%C2%A3%20rates"));
  k("rfc-5987-encoder-decoder", "RFC5987 3.2.2 example", "UTF-8''%C2%A3%20rates", { mode: "decode" }, has("£ rates"));
  k(
    "http-basic-authentication-encoder-decoder",
    "RFC7617 example",
    "Aladdin:open sesame",
    { output: "header" },
    has("Basic QWxhZGRpbjpvcGVuIHNlc2FtZQ=="),
  );
  k(
    "http-basic-authentication-encoder-decoder",
    "RFC7617 example",
    "Basic QWxhZGRpbjpvcGVuIHNlc2FtZQ==",
    { mode: "decode" },
    has("Aladdin", "open sesame"),
  );
  k(
    "http-authorization-header-parser",
    "RFC7617 example",
    "Authorization: Basic QWxhZGRpbjpvcGVuIHNlc2FtZQ==",
    {},
    has("Basic", "Aladdin"),
  );
  k(
    "http-chunked-transfer-encoder-decoder",
    "RFC9112 7.1 format by hand",
    "4\r\nWiki\r\n5\r\npedia\r\n0\r\n\r\n",
    { mode: "decode" },
    eq("Wikipedia"),
  );
  k(
    "http-chunked-transfer-encoder-decoder",
    "RFC9112 7.1 format by hand",
    "Wikipedia",
    { chunkSize: 4 },
    has("4\r\nWiki\r\n4\r\npedi\r\n1\r\na\r\n0\r\n\r\n"),
  );
  k("http-content-encoding-inspector", "RFC9110 q-values by hand", "Accept-Encoding: gzip;q=0.5, br", {}, has("gzip", "br", "0.5"));
  k("http-transfer-encoding-inspector", "RFC9112 by hand", "Transfer-Encoding: gzip, chunked", {}, has("gzip", "chunked"));
  k(
    "multipart-form-data-encoder",
    "RFC7578 by hand",
    '{"a":"1"}',
    { boundary: "XyZ" },
    has("--XyZ", 'Content-Disposition: form-data; name="a"', "--XyZ--"),
  );
  k(
    "multipart-form-data-parser",
    "RFC7578 by hand",
    '--XyZ\r\nContent-Disposition: form-data; name="a"\r\n\r\nvalue-1\r\n--XyZ--\r\n',
    { boundary: "XyZ" },
    has('"a"', "value-1"),
  );
  k("mime-type-detector", "PNG signature", "89504e470d0a1a0a", {}, has("image/png"));
  k("file-signature-detector", "PDF signature", "255044462d312e34", {}, has(/pdf/i));
  k(
    "uuencoder-uudecoder",
    "python binascii.b2a_uu",
    "Cat",
    {},
    has(python("import binascii;print(binascii.b2a_uu(b'Cat').decode().strip(),end='')")),
  );
  k(
    "uuencoder-uudecoder",
    "python binascii.b2a_uu",
    "begin 644 data.bin\n" + python("import binascii;print(binascii.b2a_uu(b'Cat').decode(),end='')") + "`\nend\n",
    { mode: "decode" },
    has("Cat"),
  );
  k("xxencoder-xxdecoder", "hand: XX alphabet of 'Cat'", "Cat", { header: false }, has("1Eq3o"));
  k("xxencoder-xxdecoder", "hand: XX alphabet of 'Cat'", "1Eq3o\n+\n", { mode: "decode", header: false }, has("Cat"));
});

describe("URL", () => {
  const s = "a b&c=d/é?#!*'()~";
  k(
    "url-encoder-decoder",
    "RFC3986 (encodeURIComponent + !'()*)",
    s,
    { scope: "component" },
    eq(encodeURIComponent(s).replace(/[!'()*]/g, (c) => "%" + c.charCodeAt(0).toString(16).toUpperCase())),
  );
  k("url-encoder-decoder", "decodeURIComponent", encodeURIComponent(s), { mode: "decode", scope: "component" }, eq(s));
  k("url-encoder-decoder", "encodeURI", "http://x.test/a b?q=é&r=1", {}, eq(encodeURI("http://x.test/a b?q=é&r=1")));
  k("uri-component-encoder-decoder", "encodeURIComponent", s, {}, eq(encodeURIComponent(s)));
  k("uri-component-encoder-decoder", "decodeURIComponent", encodeURIComponent(s), { mode: "decode" }, eq(s));
  k("uri-encoder-decoder", "encodeURI", "http://x.test/a b?q=é&r=1", {}, eq(encodeURI("http://x.test/a b?q=é&r=1")));
  k("uri-encoder-decoder", "decodeURI", encodeURI("http://x.test/a b"), { mode: "decode" }, eq("http://x.test/a b"));
  k(
    "percent-encoder-decoder",
    "RFC3986 unreserved via python quote",
    TXT,
    {},
    eq(python("import sys,urllib.parse as u;print(u.quote(sys.stdin.buffer.read(),safe=''),end='')", TXT)),
  );
  k("percent-encoder-decoder", "python unquote", "%E1%9E%81%20x", { mode: "decode" }, eq("ខ x"));
  k("url-path-encoder-decoder", "RFC3986 pchar", "a b/c?d", {}, eq("a%20b/c%3Fd"));
  k("url-path-encoder-decoder", "RFC3986", "a%20b", { mode: "decode" }, eq("a b"));
  k("url-query-string-encoder-decoder", "python urlencode", '{"a":1,"b":"x y"}', {}, has("a=1&b=x%20y"));
  k("url-query-string-encoder-decoder", "python parse_qs", "a=1&b=x+y", { mode: "decode" }, has('"x y"'));
  k(
    "form-url-encoder-decoder",
    "URLSearchParams",
    "a=1\nb=x y&z",
    {},
    eq(
      new URLSearchParams([
        ["a", "1"],
        ["b", "x y&z"],
      ]).toString(),
    ),
  );
  k("form-url-encoder-decoder", "URLSearchParams", "a=1&b=x+y%26z", { mode: "decode" }, has('"x y&z"'));
  k("percent-encoding-validator", "RFC3986", "a%20b", {}, has(/"valid":\s*true/));
  k("percent-encoding-validator", "RFC3986", "a%2Gb%", {}, has(/"valid":\s*false/));
  k("url-encoding-validator", "RFC3986: space", "http://x.test/a b", {}, has(/"valid":\s*false/));
  k("url-encoding-validator", "RFC3986", "http://x.test/a%20b", {}, has(/"valid":\s*true/));
  k(
    "url-double-encoding-detector",
    "encodeURIComponent twice",
    encodeURIComponent(encodeURIComponent("a b")),
    {},
    has(/"doubleEncoded":\s*true|"layers":\s*2/),
  );
});

describe("HTML, XML, markdown", () => {
  k("html-escape-unescape", "HTML spec by hand", `<a href="x">&'</a>`, {}, eq("&lt;a href=&quot;x&quot;&gt;&amp;&#39;&lt;/a&gt;"));
  k("html-escape-unescape", "HTML spec by hand", "&lt;p&gt; &amp;amp;", { mode: "decode" }, eq("<p> &amp;"));
  k("html-entity-encoder-decoder", "WHATWG entity table", "© é", {}, eq("&copy; &eacute;"));
  k("html-entity-encoder-decoder", "WHATWG entity table", "&hellip;&euro;&#x1F600;&#65;", { mode: "decode" }, eq("…€😀A"));
  k("html-named-entity-encoder", "WHATWG entity table", "© → é", {}, eq("&copy; &rarr; &eacute;"));
  k("html-numeric-entity-encoder", "code points", "é😀", {}, eq("&#233;&#128512;"));
  k("html-numeric-entity-encoder", "code points", "&#233;&#x1F600;", { mode: "decode" }, eq("é😀"));
  escapePair(
    "xml-escape-unescape",
    "XML 1.0 predefined entities",
    `<a b="c">&'`,
    "&lt;a b=&quot;c&quot;&gt;&amp;&apos;",
    { context: "attribute" },
    ["encode", "decode"],
  );
  escapePair("xml-entity-encoder-decoder", "XML 1.0 predefined entities", `<é>&`, "&lt;é&gt;&amp;", {}, ["encode", "decode"]);
  escapePair("xml-attribute-encoder-decoder", "XML 1.0 predefined entities", `a"<&`, "a&quot;&lt;&amp;", {}, ["encode", "decode"]);
  k("markdown-escape-unescape", "CommonMark backslash escapes", "*a* _b_ `c`", { context: "inline" }, eq("\\*a\\* \\_b\\_ \\`c\\`"));
  k("markdown-escape-unescape", "CommonMark backslash escapes", "\\*a\\*", { mode: "unescape" }, eq("*a*"));
});

describe("language and shell string escapes (hand-written per language rules)", () => {
  const raw = 'a"b\\c\nd\té';
  const std = 'a\\"b\\\\c\\nd\\té';
  const off = { wrap: false };
  escapePair("json-string-escape-unescape", "JSON.stringify", raw, JSON.stringify(raw).slice(1, -1), off);
  for (const slug of [
    "java-string-escape-unescape",
    "kotlin-string-escape-unescape",
    "csharp-string-escape-unescape",
    "go-string-escape-unescape",
  ])
    escapePair(slug, "language lexical rules by hand", raw, std, off);
  for (const slug of ["c-string-escape-unescape", "cpp-string-escape-unescape"])
    escapePair(slug, "C lexical rules by hand", raw, 'a\\"b\\\\c\\nd\\t\\303\\251', off);
  escapePair("javascript-string-escape-unescape", "ECMAScript by hand", "a'b\\\n", "a\\'b\\\\\\n", off);
  escapePair("python-string-escape-unescape", "python repr", "a'b\\\n", "a\\'b\\\\\\n", { ...off, quote: "single" });
  escapePair("php-string-escape-unescape", "PHP double-quoted rules", 'a"$x\n', 'a\\"\\$x\\n', off);
  escapePair("ruby-string-escape-unescape", "Ruby double-quoted rules", 'a"#{x}\n', 'a\\"\\#{x}\\n', off);
  escapePair("css-escape-unescape", "CSSOM CSS.escape rules", "1a b", "\\31 a\\ b", off);
  escapePair("sql-string-escape-unescape", "SQL standard quote doubling", "O'Brien", "O''Brien", off);
  escapePair("regex-escape-unescape", "ECMAScript metacharacters", "a.b*c(1)", "a\\.b\\*c\\(1\\)", off);
  k("shell-argument-escaper", "POSIX sh: echoed by real sh", "it's $HOME `x`", {}, (o) =>
    expect(
      python(
        "import subprocess,sys;print(subprocess.run(['sh','-c','printf %s '+sys.stdin.read()],capture_output=True,text=True).stdout,end='')",
        o.text.trim(),
      ),
    ).toBe("it's $HOME `x`"),
  );
  k("shell-argument-escaper", "POSIX sh quoting rules", "'it'\\''s'", { mode: "unescape" }, eq("it's"));
  escapePair("powershell-argument-escaper", "PowerShell single-quote doubling", "it's", "'it''s'");
  k("csv-string-escape-unescape", "RFC4180", 'a,b\tc"d', {}, has('"a,b","c""d"'));
  k("csv-string-escape-unescape", "RFC4180", '"a,b","c""d"', { mode: "unescape" }, has("a,b", 'c"d'));
  k("yaml-string-escape-unescape", "YAML 1.2 single-quoted", "it's: x", { style: "single" }, has("'it''s: x'"));
  k("yaml-string-escape-unescape", "YAML 1.2 double-quoted", '"a\\nb"', { mode: "unescape" }, eq("a\nb"));
  for (const slug of ["json-string-escape-unescape", "java-string-escape-unescape", "python-string-escape-unescape"])
    rejects(run, slug, "bad \\", { mode: "unescape" });
});

describe("Unicode", () => {
  const cps = [...TXT].map((c) => c.codePointAt(0)!);
  k("unicode-encoder-decoder", "codePointAt", "A😀", {}, eq("U+0041 U+1F600"));
  k("unicode-encoder-decoder", "codePointAt", "U+0041 U+1F600", { mode: "decode" }, eq("A😀"));
  k("unicode-code-point-converter", "codePointAt", TXT, { to: "decimal" }, eq(cps.join(" ")));
  k("unicode-code-point-converter", "fromCodePoint", cps.join(" "), { from: "decimal", to: "text" }, eq(TXT));
  escapePair("unicode-escape-unescape", "UTF-16 code units", "é😀", "\\u00E9\\uD83D\\uDE00", {}, ["encode", "decode"]);
  k("unicode-surrogate-pair-converter", "UTF-16 formula", "😀", {}, has(/D83D/i, /DE00/i));
  k("unicode-surrogate-pair-converter", "UTF-16 formula", "D83D DE00", { mode: "from-pair", source: "text" }, has("😀"));
  k("unicode-normalizer", "String.prototype.normalize", "é①ﬁ", { form: "NFKC" }, eq("é①ﬁ".normalize("NFKC")));
  k("unicode-normalizer", "String.prototype.normalize", "é", { form: "NFD" }, eq("é".normalize("NFD")));
  k("unicode-character-counter", "Intl.Segmenter / spread", "ខ្មែរ👨‍👩‍👧", {}, has(String([..."ខ្មែរ👨‍👩‍👧"].length), "Khmer"));
  k(
    "unicode-character-inspector",
    "Unicode names (python unicodedata)",
    "Aក",
    {},
    has("LATIN CAPITAL LETTER A", "KHMER LETTER KA", "U+1780"),
  );
  k("unicode-character-finder", "python unicodedata name", "KHMER LETTER KA", {}, has("U+1780"));
  k("unicode-invisible-character-detector", "Unicode: U+200B", "a​b", {}, has("U+200B"));
  k("unicode-invisible-character-detector", "Unicode: U+200B removed", "a​b", { mode: "remove" }, eq("ab"));
  k("unicode-confusable-character-detector", "UTS39: Cyrillic a", "pаypal", {}, has("U+0430"));
  k("unicode-replacement-character-detector", "U+FFFD position", "ab�", {}, has(/"replacementCharacters":\s*1\b/));
  k("unicode-validator", "lone surrogate is invalid", "a\ud800", {}, has(/"(valid|wellFormed)":\s*false/));
  k("unicode-validator", "well-formed text", TXT, {}, has(/"(valid|wellFormed)":\s*true/));
  k("control-character-detector", "C0 table: BEL", "a\u0007b", {}, has(/U\+0007/, /BEL|BELL/i));
  k("control-character-remover", "C0 table", "a\u0007\u0000b\tc\nd", {}, eq("ab\tc\nd"));
  k("non-printable-character-remover", "Unicode categories", "a\u0007​b﻿", {}, eq("ab"));
  k("printable-character-detector", "Unicode categories", "a\u0007b", {}, has("U+0007"));
});

describe("ciphers and alphabets", () => {
  k(
    "rot13-encoder-decoder",
    "python codecs rot13",
    "Hello, World!",
    {},
    eq(python("import codecs;print(codecs.encode('Hello, World!','rot13'),end='')")),
  );
  k("rot47-encoder-decoder", "ROT47 by hand", "Hello!", {}, eq("w6==@P"));
  escapePair("caesar-cipher-encoder-decoder", "hand shift 3", "Attack at Dawn", "Dwwdfn dw Gdzq", {}, ["encode", "decode"]);
  k("atbash-cipher-encoder-decoder", "Atbash table", "Hello", {}, eq("Svool"));
  k("bacon-cipher-encoder-decoder", "Bacon 26-letter table", "ab", { group: false }, (o) =>
    expect(o.text.replace(/\s/g, "")).toBe("AAAAAAAAAB"),
  );
  k("bacon-cipher-encoder-decoder", "Bacon 26-letter table", "AAAAA AAAAB", { mode: "decode" }, eq("AB"));
  escapePair("morse-code-encoder-decoder", "ITU-R M.1677", "SOS 73", "... --- ... / --... ...--", {}, ["encode", "decode"]);
  escapePair("nato-phonetic-alphabet-converter", "ICAO alphabet", "AB", "Alfa Bravo", {}, ["encode", "decode"]);
  k("braille-text-converter", "Grade 1 braille dots", "abc", {}, eq("⠁⠃⠉"));
  k("braille-text-decoder", "Grade 1 braille dots", "⠁⠃⠉", {}, eq("abc"));
  k("tap-code-encoder-decoder", "tap code 5x5 square", "AB", { format: "numbers" }, has("11", "12"));
  k("tap-code-encoder-decoder", "tap code 5x5 square", ".. ...", { mode: "decode" }, eq("H"));
  k("leetspeak-encoder-decoder", "conventional basic map", "leet", {}, eq("l337"));
});

describe("analysis", () => {
  k("text-entropy-calculator", "Shannon by hand", "aabb", {}, has(/":\s*1(\.0+)?\b/));
  k(
    "binary-entropy-calculator",
    "Shannon by hand: 4 distinct bytes",
    "00010203",
    { inputFormat: "hex" },
    has(/entropy[^,]*":\s*2(\.0+)?\b/i),
  );
  k("character-frequency-analyzer", "count by hand", "banana", {}, has(/"a"[^}]*3/, /"n"[^}]*2/));
  k("byte-frequency-analyzer", "count by hand", "banana", {}, has(/61[^}]*3/));
  k("encoded-data-size-calculator", "base64 4*ceil(n/3)", "", { bytes: 100 }, has("136"));
  k("encoding-overhead-calculator", "base64 4*ceil(n/3)", "", { bytes: 100 }, has("136"));
  k("encoding-comparison-tool", "Buffer", "Hi!", {}, has(enc("Hi!").toString("base64"), enc("Hi!").toString("hex")));
  k("encoding-round-trip-tester", "lossless codecs must pass", TXT, {}, has(/"failed":\s*0|"allPassed":\s*true/));
  k("encoding-compatibility-checker", "Khmer not in latin1", "ខ", {}, has(/latin|8859/i, /false|no\b|not /i));
  k("encoded-text-analyzer", "Buffer base64", enc(TXT).toString("base64"), {}, has(/base64/i));
  k("encoding-error-troubleshooter", "mojibake cp1252", "cafÃ©", {}, has(/mojibake|UTF-8/i));
});
