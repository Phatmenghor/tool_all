/* Independent known answers for the Encoding & Decoding tools: codecs, numbers, charsets, escapes. */
import zlib from "node:zlib";
import { describe, expect } from "vitest";
import { ENCODING_TOOLS } from "..";
import { bytesAre, enc, eq, fakeFile, fields, has, makeKat, python, rejects, runner } from "./kat-helper";

const run = runner(ENCODING_TOOLS);
const k = makeKat(run);
const TXT = "Hello, ខ្មែរ 😀 <a&b>";
const U = enc(TXT);
const b64 = U.toString("base64");

const b32 = (b: Buffer, a = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567") => {
  let bits = "";
  for (const x of b) bits += x.toString(2).padStart(8, "0");
  let out = (bits.match(/.{1,5}/g) ?? []).map((g) => a[parseInt(g.padEnd(5, "0"), 2)]).join("");
  while (out.length % 8) out += "=";
  return out;
};
const baseN = (b: Buffer, a: string) => {
  let n = BigInt("0x" + (b.toString("hex") || "0"));
  let s = "";
  while (n > 0n) {
    s = a[Number(n % BigInt(a.length))] + s;
    n /= BigInt(a.length);
  }
  let z = 0;
  while (z < b.length && b[z] === 0) z++;
  return a[0].repeat(z) + s;
};
const B58 = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";

describe("base encodings", () => {
  k("base64-encoder-decoder", "Buffer", TXT, {}, eq(b64));
  k("base64-encoder-decoder", "Buffer", b64, { mode: "decode" }, eq(TXT));
  k("base64-encoder-decoder", "RFC4648 vector", "foobar", {}, eq("Zm9vYmFy"));
  rejects(run, "base64-encoder-decoder", "@@@@", { mode: "decode", strict: true });
  k("base64url-encoder-decoder", "Buffer", TXT, {}, eq(U.toString("base64url")));
  k("base64url-encoder-decoder", "Buffer", U.toString("base64url"), { mode: "decode" }, eq(TXT));
  k("base16-encoder-decoder", "Buffer", TXT, {}, eq(U.toString("hex").toUpperCase()));
  k("base16-encoder-decoder", "Buffer", U.toString("hex"), { mode: "decode" }, eq(TXT));
  k("base32-encoder-decoder", "test reimplementation of RFC4648", TXT, {}, eq(b32(U)));
  k("base32-encoder-decoder", "RFC4648 vector", "MZXW6YTBOI======", { mode: "decode" }, eq("foobar"));
  k("base32hex-encoder-decoder", "RFC4648 vector", "foobar", {}, eq("CPNMUOJ1E8======"));
  k("base32hex-encoder-decoder", "RFC4648 vector", "CPNMUOJ1E8======", { mode: "decode" }, eq("foobar"));
  k("base36-encoder-decoder", "BigInt toString(36)", "Hello", {}, eq(BigInt("0x" + enc("Hello").toString("hex")).toString(36)));
  k(
    "base36-encoder-decoder",
    "BigInt toString(36)",
    BigInt("0x" + enc("Hello").toString("hex")).toString(36),
    { mode: "decode" },
    eq("Hello"),
  );
  k("base45-encoder-decoder", "RFC9285 vectors", "Hello!!", {}, eq("%69 VD92EX0"));
  k("base45-encoder-decoder", "RFC9285 vectors", "QED8WEX0", { mode: "decode" }, eq("ietf!"));
  k("base58-encoder-decoder", "published base58 vector", "Hello World!", {}, eq("2NEpo7TZRRrLZSi2U"));
  k("base58-encoder-decoder", "test BigInt reimplementation", TXT, {}, eq(baseN(U, B58)));
  k("base58-encoder-decoder", "published base58 vector", "2NEpo7TZRRrLZSi2U", { mode: "decode" }, eq("Hello World!"));
  k(
    "base58check-encoder-decoder",
    "Bitcoin genesis address",
    "62e907b15cbf27d5425399ebf6f0fb50ebb88f18",
    { inputFormat: "hex" },
    eq("1A1zP1eP5QGefi2DMPTfTL5SLmv7DivfNa"),
  );
  k(
    "base58check-encoder-decoder",
    "Bitcoin genesis address",
    "1A1zP1eP5QGefi2DMPTfTL5SLmv7DivfNa",
    { mode: "decode", outputFormat: "hex" },
    has("62e907b15cbf27d5425399ebf6f0fb50ebb88f18"),
  );
  rejects(run, "base58check-encoder-decoder", "1A1zP1eP5QGefi2DMPTfTL5SLmv7DivfNb", { mode: "decode" });
  k(
    "base62-encoder-decoder",
    "test BigInt reimplementation",
    "Hello World!",
    {},
    eq(baseN(enc("Hello World!"), "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz")),
  );
  k("base85-encoder-decoder", "python base64.b85encode", "Hello World!", {}, (o) =>
    expect(o.text.trim()).toBe(python("import base64;print(base64.b85encode(b'Hello World!').decode())").trim()),
  );
  k("base85-encoder-decoder", "python base64.a85encode", TXT, { alphabet: "ascii" }, (o) =>
    expect(o.text.trim()).toBe(python("import base64,sys;print(base64.a85encode(sys.stdin.buffer.read()).decode())", TXT).trim()),
  );
  k("ascii85-encoder-decoder", "python base64.a85encode", "Man is distinguished", {}, (o) =>
    expect(o.text.trim()).toBe(python("import base64;print(base64.a85encode(b'Man is distinguished').decode())").trim()),
  );
  k(
    "ascii85-encoder-decoder",
    "python base64.a85encode",
    python("import base64;print(base64.a85encode(b'round trip').decode(),end='')"),
    { mode: "decode" },
    eq("round trip"),
  );
  k("z85-encoder-decoder", "ZeroMQ spec 32/Z85 vector", "864fd26fb559f75b", { inputFormat: "hex" }, eq("HelloWorld"));
  k("z85-encoder-decoder", "ZeroMQ spec 32/Z85 vector", "HelloWorld", { mode: "decode", outputFormat: "hex" }, (o) =>
    expect(o.text.trim().toLowerCase()).toBe("864fd26fb559f75b"),
  );
  k("base91-encoder-decoder", "basE91 reference vector", "test", {}, eq("fPNKd"));
  k("base91-encoder-decoder", "basE91 reference vector", "fPNKd", { mode: "decode" }, eq("test"));
  k("base-encoding-converter", "Buffer + test base32", b64, {}, eq(b32(U)));
  k("base64-validator", "Buffer", b64, {}, has(/"valid":\s*true/));
  k("base64-validator", "hand: illegal chars", "SGVsbG8*", {}, has(/"valid":\s*false/));
  k("base32-validator", "RFC4648 vector", "MZXW6YTBOI======", {}, has(/"valid":\s*true/));
  k("base32-validator", "hand: '1' not in alphabet", "MZXW1YTB", {}, has(/"valid":\s*false/));
  k("base58-validator", "published base58 vector", "2NEpo7TZRRrLZSi2U", {}, has(/"valid":\s*true/));
  k("base58-validator", "hand: 0 O I l excluded", "0OIl", {}, has(/"valid":\s*false/));
  k("base-encoding-validator", "Buffer", b64, {}, has(/"valid":\s*true/));
  k("base-encoding-validator", "hand: bad length", "SGVsbG8", {}, has(/"valid":\s*false/));
  k("base-encoding-detector", "Buffer", b64, {}, has(/base64/i));
  k("automatic-encoding-detector", "Buffer", b64, {}, has(/base64/i));
  k(
    "automatic-encoding-decoder",
    "Buffer",
    Buffer.from(enc("Hello, World!").toString("base64")).toString("base64"),
    {},
    has("Hello, World!"),
  );
  k(
    "multiple-encoding-layer-analyzer",
    "Buffer two layers",
    Buffer.from(enc("Hello, World!").toString("base64")).toString("base64"),
    {},
    has(/"layerCount":2/, /"finalBytes":13/, /base64 > base64/),
  );
  k("encoding-chain-builder", "Buffer", "Hello", { chain: "utf8,base64" }, has(enc("Hello").toString("base64")));
  k("encoding-chain-decoder", "Buffer", enc("Hello").toString("base64"), { chain: "base64" }, has("Hello"));
});

describe("files and data URIs", () => {
  const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");
  const f = (bytes: Buffer, name: string, type: string) => [fakeFile(bytes, name, type)];
  for (const [slug, name, type] of [
    ["file-to-base64", "a.bin", "application/octet-stream"],
    ["image-to-base64", "a.png", "image/png"],
    ["pdf-to-base64", "a.pdf", "application/pdf"],
    ["audio-to-base64", "a.wav", "audio/wav"],
    ["video-to-base64", "a.mp4", "video/mp4"],
    ["font-to-base64", "a.ttf", "font/ttf"],
    ["svg-to-base64", "a.svg", "image/svg+xml"],
  ] as const) {
    const data =
      slug === "image-to-base64"
        ? png
        : slug === "svg-to-base64"
          ? enc('<svg xmlns="http://www.w3.org/2000/svg"/>')
          : slug === "pdf-to-base64"
            ? enc("%PDF-1.4\n%%EOF")
            : slug === "audio-to-base64"
              ? Buffer.concat([enc("RIFF"), Buffer.alloc(4), enc("WAVEfmt "), Buffer.alloc(16)])
              : slug === "video-to-base64"
                ? Buffer.concat([Buffer.from([0, 0, 0, 24]), enc("ftypisom"), Buffer.alloc(12)])
                : slug === "font-to-base64"
                  ? Buffer.from([0, 1, 0, 0, ...Array(12).fill(0)])
                  : U;
    k(slug, "Buffer", "", {}, (o) => expect(o.text.trim()).toBe(data.toString("base64")), f(data, name, type));
  }
  k("file-to-data-uri", "Buffer", "", {}, has(`data:text/plain;base64,${b64}`), [fakeFile(U, "a.txt", "text/plain")]);
  k("image-to-data-uri", "Buffer", "", {}, has(`data:image/png;base64,${png.toString("base64")}`), [fakeFile(png, "a.png", "image/png")]);
  k(
    "file-to-hexadecimal",
    "Buffer",
    "",
    { separator: "none", bytesPerLine: 0 },
    (o) => expect(o.text.replace(/\s/g, "").toLowerCase()).toBe(U.toString("hex")),
    [fakeFile(U)],
  );
  k(
    "file-to-binary",
    "Number.toString(2)",
    "",
    {},
    (o) => expect(o.text.trim().split(/\s+/).join(" ")).toBe([...U].map((x) => x.toString(2).padStart(8, "0")).join(" ")),
    [fakeFile(U)],
  );
  for (const slug of ["base64-to-file", "base64-to-audio", "base64-to-video", "base64-to-font"]) {
    const data =
      slug === "base64-to-file"
        ? U
        : slug === "base64-to-audio"
          ? Buffer.concat([enc("RIFF"), Buffer.alloc(4), enc("WAVEfmt "), Buffer.alloc(16)])
          : slug === "base64-to-video"
            ? Buffer.concat([Buffer.from([0, 0, 0, 24]), enc("ftypisom"), Buffer.alloc(12)])
            : Buffer.from([0, 1, 0, 0, ...Array(12).fill(0)]);
    k(slug, "Buffer", data.toString("base64"), {}, bytesAre(data));
  }
  k("base64-to-image", "Buffer", png.toString("base64"), {}, bytesAre(png));
  k("base64-to-pdf", "Buffer", enc("%PDF-1.4\n%%EOF").toString("base64"), {}, bytesAre(enc("%PDF-1.4\n%%EOF")));
  k(
    "base64-to-svg",
    "Buffer",
    enc('<svg xmlns="http://www.w3.org/2000/svg"/>').toString("base64"),
    {},
    has('<svg xmlns="http://www.w3.org/2000/svg"'),
  );
  k("base64-to-gzip", "node:zlib", zlib.gzipSync(U).toString("base64"), { output: "decompressed" }, bytesAre(U));
  k("base64-to-zlib", "node:zlib", zlib.deflateSync(U).toString("base64"), { output: "decompressed" }, bytesAre(U));
  for (const [slug, dec] of [
    ["gzip-to-base64", zlib.gunzipSync],
    ["zlib-to-base64", zlib.inflateSync],
  ] as const)
    k(
      slug,
      "node:zlib decompresses output",
      "",
      { source: "raw" },
      (o) => expect(dec(Buffer.from(o.text.trim(), "base64")).toString()).toBe(TXT),
      [fakeFile(U)],
    );
  const uri = `data:text/plain;base64,${b64}`;
  k(
    "data-uri-generator",
    "Buffer",
    "Hello, World!",
    { encoding: "base64", charset: "" },
    has(`data:text/plain;base64,${enc("Hello, World!").toString("base64")}`),
  );
  k("data-uri-parser", "hand (RFC2397)", uri, {}, has("text/plain", String(U.length)));
  k("data-uri-to-file", "Buffer", uri, {}, bytesAre(U));
  k("data-uri-to-image", "Buffer", `data:image/png;base64,${png.toString("base64")}`, {}, bytesAre(png));
  k(
    "data-uri-to-svg",
    "decodeURIComponent",
    "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg'/%3E",
    {},
    has("<svg xmlns='http://www.w3.org/2000/svg'/>"),
  );
  k("data-uri-validator", "hand (RFC2397)", uri, {}, has(/"valid":\s*true/));
  k("data-uri-validator", "hand (RFC2397)", "data:text/plain;base64,@@", {}, has(/"valid":\s*false/));
  k("svg-to-data-uri", "decodeURIComponent round trip", '<svg xmlns="http://www.w3.org/2000/svg"><rect fill="#f00"/></svg>', {}, (o) =>
    expect(decodeURIComponent(o.text.trim().replace(/^data:image\/svg\+xml(;charset=utf-8)?,/, "")).replace(/'/g, '"')).toContain(
      '<rect fill="#f00"/>',
    ),
  );
});

describe("compression (node:zlib and python as oracles)", () => {
  const T = TXT.repeat(20);
  const pairs = [
    ["gzip-compressor-decompressor", zlib.gzipSync, zlib.gunzipSync],
    ["zlib-compressor-decompressor", zlib.deflateSync, zlib.inflateSync],
    ["deflate-compressor-decompressor", zlib.deflateRawSync, zlib.inflateRawSync],
    ["brotli-compressor-decompressor", zlib.brotliCompressSync, zlib.brotliDecompressSync],
  ] as const;
  for (const [slug, c, d] of pairs) {
    k(slug, "node:zlib decompresses output", T, {}, (o) => expect(d(Buffer.from(o.text.trim(), "base64")).toString()).toBe(T));
    k(slug, "node:zlib compresses input", c(enc(T)).toString("base64"), { mode: "decompress" }, eq(T));
    rejects(run, slug, "AAAA////", { mode: "decompress" });
  }
  k("text-compression-decompression", "node:zlib decompresses output", T, {}, (o) =>
    expect(zlib.gunzipSync(Buffer.from(o.text.trim(), "base64")).toString()).toBe(T),
  );
  k(
    "bzip2-compressor-decompressor",
    "python bz2",
    python("import bz2,base64,sys;print(base64.b64encode(bz2.compress(sys.stdin.buffer.read())).decode(),end='')", T),
    {},
    eq(T),
  );
  k(
    "lzma-compressor-decompressor",
    "python lzma (alone format)",
    python(
      "import lzma,base64,sys;print(base64.b64encode(lzma.compress(sys.stdin.buffer.read(),format=lzma.FORMAT_ALONE)).decode(),end='')",
      T,
    ),
    {},
    eq(T),
  );
  k(
    "zstandard-compressor-decompressor",
    "node:zlib zstd",
    (zlib as any).zstdCompressSync(enc(T)).toString("base64"),
    { mode: "decompress", inputFormat: "base64" },
    eq(T),
  );
  k(
    "lz4-compressor-decompressor",
    "LZ4 block spec: literal-only block",
    Buffer.concat([Buffer.from([0x50]), enc("hello")]).toString("base64"),
    { mode: "decompress", format: "block" },
    eq("hello"),
  );
  k(
    "snappy-compressor-decompressor",
    "Snappy format spec: literal block",
    Buffer.concat([Buffer.from([5, 4 << 2]), enc("hello")]).toString("base64"),
    { mode: "decompress", format: "raw" },
    eq("hello"),
  );
  k("compression-format-detector", "node:zlib", zlib.gzipSync(U).toString("base64"), {}, has(/gzip/i));
  k(
    "compression-ratio-calculator",
    "hand 1e6/250e3",
    "",
    { originalBytes: 1000000, compressedBytes: 250000 },
    has(/4(\.0+)?[:x×]|"ratio[^,]*4/i, "75"),
  );
  k(
    "compression-comparison-tool",
    "node:zlib size",
    T,
    { algorithms: "gzip", level: 6 },
    has(String(zlib.gzipSync(enc(T), { level: 6 }).length)),
  );
});

describe("numbers and bytes", () => {
  const big = "1234567890123456789012345";
  const B = BigInt(big);
  k("binary-to-decimal", "BigInt", B.toString(2), {}, eq(big));
  k("binary-to-hexadecimal", "BigInt", B.toString(2), {}, eq(B.toString(16)));
  k("binary-to-octal", "BigInt", B.toString(2), {}, eq(B.toString(8)));
  k("decimal-to-binary", "BigInt", big, {}, eq(B.toString(2)));
  k("decimal-to-hexadecimal", "BigInt", big, {}, eq(B.toString(16)));
  k("decimal-to-octal", "BigInt", big, {}, eq(B.toString(8)));
  k("hexadecimal-to-binary", "BigInt", B.toString(16), {}, eq(B.toString(2)));
  k("hexadecimal-to-decimal", "BigInt", B.toString(16), {}, eq(big));
  k("hexadecimal-to-octal", "BigInt", B.toString(16), {}, eq(B.toString(8)));
  k("octal-to-binary", "BigInt", B.toString(8), {}, eq(B.toString(2)));
  k("octal-to-decimal", "BigInt", B.toString(8), {}, eq(big));
  k("octal-to-hexadecimal", "BigInt", B.toString(8), {}, eq(B.toString(16)));
  for (const s of ["binary-to-decimal", "decimal-to-binary", "octal-to-decimal", "hexadecimal-to-decimal"]) rejects(run, s, "12z9");
  k("number-base-converter", "BigInt toString(36)", big, { fromBase: "10", toBase: 36 }, has(B.toString(36)));
  k("custom-radix-converter", "BigInt toString(2)", big, {}, eq(B.toString(2)));
  const bytes = [...U];
  const hx = U.toString("hex");
  const join = (r: number, w: number) => bytes.map((x) => x.toString(r).padStart(w, "0")).join(" ");
  k("text-to-binary", "Number.toString", TXT, {}, eq(join(2, 8)));
  k("binary-to-text", "Buffer", join(2, 8), {}, eq(TXT));
  k("text-to-hexadecimal", "Buffer", TXT, {}, eq(join(16, 2)));
  k("hexadecimal-to-text", "Buffer", hx, {}, eq(TXT));
  k("text-to-octal", "Number.toString", TXT, {}, eq(join(8, 3)));
  k("octal-to-text", "Buffer", join(8, 3), {}, eq(TXT));
  k("text-to-decimal-ascii", "Buffer", "Hi!", {}, eq("72 105 33"));
  k("text-to-decimal-ascii", "hand padded", "Hi!", { padTo3: true }, eq("072 105 033"));
  k("decimal-ascii-to-text", "Buffer", "072 105 033", {}, eq("Hi!"));
  k("ascii-encoder-decoder", "ASCII table", "Hi!", {}, eq("72 105 33"));
  k("ascii-encoder-decoder", "ASCII table", "72 105 33", { mode: "decode" }, eq("Hi!"));
  rejects(run, "ascii-encoder-decoder", "ខ្មែរ");
  k("ascii-validator", "hand", "Hello, World!", {}, has(/"(valid|isAscii)":\s*true/));
  k("ascii-validator", "hand", "héllo", {}, has(/"(valid|isAscii)":\s*false/));
  k("text-to-byte-array", "JSON of Buffer", TXT, {}, (o) => expect(JSON.parse(o.text)).toEqual(bytes));
  k("byte-array-to-text", "Buffer", JSON.stringify(bytes), {}, eq(TXT));
  k("byte-array-to-hexadecimal", "Buffer", JSON.stringify(bytes), {}, eq(join(16, 2)));
  k("hexadecimal-to-byte-array", "Buffer", hx, {}, (o) => expect(JSON.parse(o.text)).toEqual(bytes));
  k("byte-array-converter", "Buffer", JSON.stringify(bytes), {}, eq(join(16, 2)));
  k("binary-to-file", "Buffer", join(2, 8), {}, bytesAre(U));
  k("hexadecimal-to-file", "Buffer", hx, {}, bytesAre(U));
  k("binary-validator", "hand", "01000001 01000010", {}, has(/"valid":\s*true/));
  k("binary-validator", "hand", "0102", {}, has(/"valid":\s*false/));
  k("hexadecimal-validator", "hand", "de ad be ef", {}, has(/"valid":\s*true/));
  k("hexadecimal-validator", "hand", "xyz", {}, has(/"valid":\s*false/));
  k(
    "hex-dump-generator",
    "xxd format by hand",
    "Hello, World!\n",
    { style: "xxd" },
    has("00000000: 4865 6c6c 6f2c 2057 6f72 6c64 210a       Hello, World!."),
  );
  k(
    "hex-dump-decoder",
    "xxd format by hand",
    "00000000: 4865 6c6c 6f21                           Hello!",
    { output: "text" },
    eq("Hello!"),
  );
  k("hexadecimal-viewer", "Buffer", "48656c6c6f", { inputFormat: "hex" }, has("48 65 6c 6c 6f", "Hello"));
  k("binary-data-viewer", "Buffer", "48 65 6c 6c 6f", {}, has("Hello", "48"));
  k("endianness-converter", "Buffer.swap32", "12345678", { width: "32" }, has("78563412"));
  k(
    "ieee-754-floating-point-converter",
    "DataView",
    "0.1",
    {},
    has(
      new RegExp(
        (() => {
          const b = Buffer.alloc(8);
          b.writeDoubleBE(0.1);
          return b.toString("hex");
        })(),
        "i",
      ),
    ),
  );
  k(
    "ieee-754-floating-point-converter",
    "DataView",
    "3f800000",
    { format: "binary32", inputType: "hex" },
    has(/"(value|decimal)[^"]*":\s*"?1(\.0)?"?[,}]/),
  );
  k("signed-and-unsigned-integer-converter", "BigInt.asIntN", "4294967295", { bits: "32" }, has("-1", "4294967295"));
  k("twos-complement-converter", "hand: -5 in 8 bits", "-5", { bits: 8 }, has("11111011"));
  k("twos-complement-converter", "hand", "11111011", { mode: "decode", bits: 8 }, has("-5"));
  rejects(run, "twos-complement-converter", "128", { bits: 8 });
  k("binary-coded-decimal-encoder-decoder", "hand packed BCD", "1234", {}, has(/12 34/));
  k(
    "byte-length-calculator",
    "Buffer.byteLength",
    TXT,
    {},
    has(new RegExp(`"(utf8|utf8Bytes|bytesUtf8|utf-8)[^"]*":\\s*"?${U.length}\\b`, "i")),
  );
});

describe("charsets (TextDecoder / Buffer / python codecs as oracles)", () => {
  const py = (codec: string, s: string) =>
    python(`import sys;print(sys.stdin.buffer.read().decode('utf-8').encode('${codec}').hex(' ').upper(),end='')`, s);
  const cs = [
    ["big5-converter", "big5", "中文"],
    ["gbk-converter", "gbk", "中文汉字"],
    ["gb18030-converter", "gb18030", "中文😀"],
    ["shift-jis-converter", "shift_jis", "日本語テキスト"],
    ["euc-jp-converter", "euc_jp", "日本語テキスト"],
    ["euc-kr-converter", "euc_kr", "한국어"],
    ["iso-8859-1-converter", "latin-1", "café naïve"],
    ["windows-1251-converter", "cp1251", "Привет"],
    ["windows-1252-converter", "cp1252", "€ café “q”"],
    ["tis-620-converter", "tis_620", "สวัสดี"],
    ["utf-8-encoder-decoder", "utf-8", TXT],
  ] as const;
  for (const [slug, codec, s] of cs) {
    k(slug, "python codecs", s, {}, (o) => expect(o.text.trim()).toBe(py(codec, s)));
    k(slug, "python codecs", py(codec, s), { mode: "decode" }, eq(s));
  }
  rejects(run, "iso-8859-1-converter", "ខ្មែរ");
  k("utf-16-encoder-decoder", "python codecs", TXT, {}, (o) => expect(o.text.trim()).toBe("FE FF " + py("utf-16-be", TXT)));
  k("utf-16be-encoder-decoder", "python codecs", TXT, {}, (o) => expect(o.text.trim()).toBe(py("utf-16-be", TXT)));
  k("utf-16le-encoder-decoder", "python codecs", TXT, {}, (o) => expect(o.text.trim()).toBe(py("utf-16-le", TXT)));
  k("utf-32-encoder-decoder", "python codecs", TXT, {}, (o) => expect(o.text.trim()).toBe("00 00 FE FF " + py("utf-32-be", TXT)));
  for (const [slug, codec] of [
    ["utf-16be-encoder-decoder", "utf-16-be"],
    ["utf-16le-encoder-decoder", "utf-16-le"],
    ["utf-32-encoder-decoder", "utf-32-be"],
    ["utf-16-encoder-decoder", "utf-16-be"],
  ])
    k(slug, "python codecs", py(codec, TXT), { mode: "decode" }, eq(TXT));
  k("utf-8-validator", "RFC3629 overlong", "C0 AF", {}, has(/"valid":\s*false/));
  k("utf-8-validator", "Buffer", U.toString("hex"), {}, has(/"valid":\s*true/));
  k("character-encoding-converter", "python shift_jis", "日本", {}, (o) => expect(o.text.trim()).toBe(py("shift_jis", "日本")));
  k("character-encoding-validator", "RFC3629", "ff fe fd", {}, has(/"valid":\s*false/));
  k("character-encoding-detector", "UTF-8 of Khmer", enc("សួស្តីពិភពលោក").toString("hex"), {}, has(/utf-8/i));
  k("file-encoding-detector", "UTF-16LE BOM", "fffe480069000a00", {}, has(/utf-16\s?le/i));
  k("file-character-encoding-converter", "Buffer utf16le", "", { to: "utf-16le" }, bytesAre(Buffer.from(TXT, "utf16le")), [
    fakeFile(U, "a.txt", "text/plain"),
  ]);
  k("byte-order-mark-detector", "Unicode BOM table", "efbbbf41", {}, has(/utf-8/i));
  k("byte-order-mark-remover", "Unicode BOM table", "efbbbf4869", { inputFormat: "hex" }, (o) =>
    expect(o.text.replace(/\s/g, "").toLowerCase()).toContain("4869"),
  );
  k(
    "mojibake-repair-tool",
    "python utf-8 read as cp1252",
    python("print('café naïve €'.encode('utf-8').decode('cp1252'),end='')"),
    {},
    has("café naïve €"),
  );
  k(
    "mojibake-detector",
    "python utf-8 read as cp1252",
    python("print('café naïve'.encode('utf-8').decode('cp1252'),end='')"),
    {},
    has("café naïve"),
  );
});
