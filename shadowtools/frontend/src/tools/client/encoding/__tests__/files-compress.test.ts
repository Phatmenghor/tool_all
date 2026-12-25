/* File & media and compression tools: samples, golden vectors from the real tools, round trips and hostile inputs. */
import { spawnSync } from "node:child_process";
import { describe, expect, it } from "vitest";
import pako from "pako";
import { FileOut, TextOut } from "../../shared/report";
import { bzip2Decompress } from "../core/compress/bzip2";
import { brotliDecompressBundled, zstdDecompressBundled } from "../core/compress/bundled";
import { compressWith, decompressWith, support } from "../core/compress/codecs";
import { Guard, crc32c, xxh32 } from "../core/compress/guard";
import { lz4CompressBlock, lz4CompressFrame, lz4DecompressFrame } from "../core/compress/lz4";
import { lzmaDecompressAlone } from "../core/compress/lzma";
import { snappyCompressBlock, snappyCompressFramed, snappyDecompressBlock, snappyDecompressFramed } from "../core/compress/snappy";
import { b64Decode, b64Encode, parseDataUri, dataUriBytes, buildDataUri } from "../core/filebytes";
import { detectFileType, SIGNATURES } from "../core/filesig";
import { detectTextEncoding } from "../core/filetext";
import { COMPRESS_TOOLS } from "../tools/compress";
import { VEC } from "../tools/compress-vectors";
import { FILE_TOOLS } from "../tools/files";
import { manifest } from "./manifest";

type Row = Record<string, unknown>;
const bytesOf = (b64: string): Uint8Array => new Uint8Array(Buffer.from(b64, "base64"));
const fileOf = (f: { name: string; type?: string; base64: string }): File =>
  new File([bytesOf(f.base64) as BlobPart], f.name, { type: f.type ?? "" });
const ALL = { ...FILE_TOOLS, ...COMPRESS_TOOLS };

async function run(slug: string, text: string, options: Record<string, unknown> = {}, file?: File) {
  return ALL[slug].run({ text, options: { input: text, ...options }, files: file ? [file] : undefined });
}
const rowOf = (r: unknown): Row =>
  r instanceof TextOut
    ? { text: r.text, ...r.meta }
    : r instanceof FileOut
      ? { ...(r.summary as Row), blob: r.blob, filename: r.filename }
      : (r as Row);
const go = async (slug: string, text: string, options: Record<string, unknown> = {}, file?: File) =>
  rowOf(await run(slug, text, options, file));
const blobBytes = async (r: Row) => new Uint8Array(await (r.blob as Blob).arrayBuffer());
const rejects = async (p: Promise<unknown>, re: RegExp) => {
  await expect(p).rejects.toThrow(re);
};

const groupSlugs = (g: string) =>
  (manifest as { tools: { slug: string; groupSlug: string }[] }).tools.filter((t) => t.groupSlug === g).map((t) => t.slug);
const FILE_SLUGS = groupSlugs("file-and-media-encoding");
const COMP_SLUGS = groupSlugs("compression-and-decompression");

describe("coverage", () => {
  it("implements exactly the manifest slugs", () => {
    expect(FILE_SLUGS).toHaveLength(29);
    expect(COMP_SLUGS).toHaveLength(17);
    expect(Object.keys(FILE_TOOLS).sort()).toEqual([...FILE_SLUGS].sort());
    expect(Object.keys(COMPRESS_TOOLS).sort()).toEqual([...COMP_SLUGS].sort());
  });
  for (const slug of [...FILE_SLUGS, ...COMP_SLUGS]) {
    it(`${slug}: metadata and both samples run`, async () => {
      const t = ALL[slug];
      expect(t.nameKh.length).toBeGreaterThan(3);
      expect(t.desc[0]).not.toEqual(t.desc[1]);
      expect(t.use[0].length).toBeGreaterThan(20);
      expect(t.limits?.[1]).toBeTruthy();
      for (const o of t.options) if (o.name !== "input" && o.name !== "mode") expect(o.desc, `${slug}.${o.name}`).toBeTruthy();
      expect(JSON.stringify(t.samples[0])).not.toEqual(JSON.stringify(t.samples[1]));
      for (const s of t.samples) {
        const r = await t.run({
          text: s.input ?? "",
          options: { input: s.input, ...s.options },
          files: s.file ? [fileOf(s.file)] : undefined,
        });
        expect(r).toBeTruthy();
        expect(JSON.stringify(r instanceof TextOut ? r.text : r instanceof FileOut ? r.summary : r)).not.toMatch(/NaN|Infinity/);
      }
    });
  }
});

describe("signature table", () => {
  it("has 100+ signatures with valid hex and offsets", () => {
    expect(SIGNATURES.length).toBeGreaterThanOrEqual(100);
    for (const s of SIGNATURES) {
      expect(s.hex.length % 2, s.name).toBe(0);
      expect(s.hex).toMatch(/^[0-9A-F?]+$/);
    }
  });
  const sig = (hex: string, offset = 0, total = 0) => {
    const b = new Uint8Array(Math.max(total, offset + hex.length / 2 + 16));
    for (let i = 0; i < hex.length / 2; i++) b[offset + i] = parseInt(hex.slice(2 * i, 2 * i + 2), 16);
    return b;
  };
  const cases: [string, Uint8Array, string][] = [
    ["png", sig("89504E470D0A1A0A"), "image/png"],
    ["jpeg", sig("FFD8FFE0"), "image/jpeg"],
    ["gif", sig("474946383961"), "image/gif"],
    ["pdf", sig("255044462D31"), "application/pdf"],
    ["gzip", sig("1F8B0800"), "application/gzip"],
    ["bz2", sig("425A6839"), "application/x-bzip2"],
    ["xz", sig("FD377A585A00"), "application/x-xz"],
    ["zstd", sig("28B52FFD"), "application/zstd"],
    ["7z", sig("377ABCAF271C"), "application/x-7z-compressed"],
    ["rar", sig("526172211A0700"), "application/vnd.rar"],
    ["tar", sig("7573746172", 257, 512), "application/x-tar"],
    ["mp3", sig("494433"), "audio/mpeg"],
    ["flac", sig("664C6143"), "audio/flac"],
    ["wasm", sig("0061736D01000000"), "application/wasm"],
    ["elf", sig("7F454C46"), "application/x-elf"],
    ["sqlite", sig("53514C69746520666F726D6174203300"), "application/vnd.sqlite3"],
    ["woff2", sig("774F4632"), "font/woff2"],
    ["class", sig("CAFEBABE00000034"), "application/java-vm"],
    ["macho fat", sig("CAFEBABE00000002"), "application/x-mach-binary"],
    ["wav", new Uint8Array([...Buffer.from("RIFF"), 0, 0, 0, 0, ...Buffer.from("WAVEfmt ")]), "audio/wav"],
    ["webp", new Uint8Array([...Buffer.from("RIFF"), 0, 0, 0, 0, ...Buffer.from("WEBPVP8 ")]), "image/webp"],
    ["avi", new Uint8Array([...Buffer.from("RIFF"), 0, 0, 0, 0, ...Buffer.from("AVI LIST")]), "video/x-msvideo"],
    ["mp4", new Uint8Array([0, 0, 0, 24, ...Buffer.from("ftypisom"), 0, 0, 2, 0]), "video/mp4"],
    ["mov", new Uint8Array([0, 0, 0, 20, ...Buffer.from("ftypqt  "), 0, 0, 0, 0]), "video/quicktime"],
    ["heic", new Uint8Array([0, 0, 0, 24, ...Buffer.from("ftypheic"), 0, 0, 0, 0]), "image/heic"],
    ["webm", new Uint8Array([0x1a, 0x45, 0xdf, 0xa3, 0x84, 0x42, 0x82, 0x84, ...Buffer.from("webm")]), "video/webm"],
  ];
  for (const [name, bytes, mime] of cases) it(`detects ${name}`, () => expect(detectFileType(bytes).best?.mime).toBe(mime));
  it("tells OOXML, JSON, SVG and plain text apart", () => {
    const zipWith = (entry: string) => new Uint8Array([...Buffer.from("PK\x03\x04"), ...new Uint8Array(26), ...Buffer.from(entry)]);
    expect(detectFileType(zipWith("word/document.xml")).best?.ext).toBe("docx");
    expect(detectFileType(zipWith("xl/workbook.xml")).best?.ext).toBe("xlsx");
    expect(detectFileType(zipWith("META-INF/MANIFEST.MF")).best?.ext).toBe("jar");
    expect(detectFileType(new TextEncoder().encode('{"a":[1,2]}')).best?.mime).toBe("application/json");
    expect(detectFileType(new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"/>')).best?.ext).toBe("svg");
    expect(detectFileType(new TextEncoder().encode("just some text")).best?.mime).toBe("text/plain");
    expect(detectFileType(new Uint8Array([0, 1, 2, 3, 250, 251])).best).toBeNull();
  });
});

describe("file <-> text conversions", () => {
  it("base64 round trips a large file in slices without stack problems", async () => {
    const big = new Uint8Array(3 * 1024 * 1024 + 7).map((_, i) => (i * 31 + (i >> 8)) & 255);
    const t = b64Encode(big);
    expect(t).toBe(Buffer.from(big).toString("base64"));
    expect(Buffer.compare(Buffer.from(b64Decode(t)), Buffer.from(big))).toBe(0);
    const r = await go("file-to-base64", "", {}, new File([big as BlobPart], "big.bin"));
    expect(r.outputChars).toBe(t.length);
    const back = await go("base64-to-file", r.text as string);
    expect(Buffer.compare(Buffer.from(await blobBytes(back)), Buffer.from(big))).toBe(0);
  });
  it("matches the standard Base64 vectors and handles options", async () => {
    const r = await go(
      "file-to-base64",
      "",
      { urlSafe: true, padding: false },
      new File([new Uint8Array([0xfb, 0xff, 0xfe, 0x01])], "x.bin"),
    );
    expect(r.text).toBe("-__-AQ");
    const d = await go(
      "file-to-base64",
      "",
      { dataUri: true },
      fileOf({
        name: "a.png",
        type: "image/png",
        base64: "iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAFElEQVR4nGP4z8DAAMIM////ZwAAHu8E/KPItPcAAAAASUVORK5CYII=",
      }),
    );
    expect(d.text).toMatch(/^data:image\/png;base64,iVBOR/);
    expect(d.mimeType).toBe("image/png");
  });
  it("warns when the decoded type is not what the tool expects", async () => {
    const png = "iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAFElEQVR4nGP4z8DAAMIM////ZwAAHu8E/KPItPcAAAAASUVORK5CYII=";
    expect((await go("base64-to-image", png)).warning).toBeUndefined();
    const pdfFromPng = await go("base64-to-pdf", png);
    expect(pdfFromPng.warning).toMatch(/does not look like PDF.*%PDF/);
    expect(pdfFromPng.startsWithPdfHeader).toBe(false);
    expect((await go("base64-to-audio", png)).warning).toMatch(/audio/);
    const svg = await go("base64-to-svg", b64Encode(new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"/>')));
    expect(svg.filename).toBe("decoded.svg");
    expect((svg.blob as Blob).type).toBe("image/svg+xml");
    const png2 = await go("base64-to-file", png);
    expect(png2.filename).toBe("decoded.png");
  });
  it("hex and binary tools round trip and report bad characters", async () => {
    const f = new File([new Uint8Array([0, 15, 255, 128])], "b.bin");
    const hex = await go("file-to-hexadecimal", "", { upper: true, separator: "colon" }, f);
    expect(hex.text).toBe("00:0F:FF:80");
    const back = await go("hexadecimal-to-file", hex.text as string);
    expect(Array.from(await blobBytes(back))).toEqual([0, 15, 255, 128]);
    const bin = await go("file-to-binary", "", {}, f);
    expect(bin.text).toBe("00000000 00001111 11111111 10000000");
    expect(Array.from(await blobBytes(await go("binary-to-file", bin.text as string)))).toEqual([0, 15, 255, 128]);
    await rejects(run("hexadecimal-to-file", "0g"), /position 2/);
    await rejects(run("hexadecimal-to-file", "abc"), /even/);
    await rejects(run("binary-to-file", "0101"), /whole number of bytes/);
  });
  it("refuses oversized and empty input with friendly errors", async () => {
    await rejects(
      run("file-to-hexadecimal", "", {}, new File([new Uint8Array(12 * 1024 * 1024)], "big.bin")),
      /larger than the safe output limit/,
    );
    await rejects(run("file-to-base64", "", {}, new File([new Uint8Array(17 * 1024 * 1024)], "huge.bin")), /larger than the safe limit/);
    await rejects(run("base64-to-file", "A".repeat(25_000_000)), /safe limit/);
    await rejects(run("base64-to-file", "@@@@"), /Invalid character/);
    await rejects(run("base64-to-file", "A"), /Invalid length/);
  });
  it("sanitizes file names", async () => {
    const r = await go("base64-to-file", "aGVsbG8=", { filename: "../../etc/pass<wd>" });
    expect(r.filename).not.toMatch(/[/\\<>]/);
  });
});

describe("data URIs (RFC 2397)", () => {
  it("parses media type, parameters and base64", () => {
    const u = parseDataUri("data:text/plain;charset=utf-8;format=flowed;base64,SGVsbG8=");
    expect(u.mediaType).toBe("text/plain");
    expect(u.params).toEqual([
      ["charset", "utf-8"],
      ["format", "flowed"],
    ]);
    expect(u.base64).toBe(true);
    expect(new TextDecoder().decode(dataUriBytes(u)!)).toBe("Hello");
    const d = parseDataUri("data:,A%20brief%20note");
    expect(d.mediaType).toBe("text/plain");
    expect(d.issues.map((i) => i.code)).toContain("DEFAULT_TYPE");
    expect(new TextDecoder().decode(dataUriBytes(d)!)).toBe("A brief note");
    expect(Array.from(dataUriBytes(parseDataUri("data:application/octet-stream,%00%FFé"))!)).toEqual([0, 255, 0xc3, 0xa9]);
  });
  it("flags every malformed piece", () => {
    const codes = (s: string) => parseDataUri(s).issues.map((i) => i.code);
    expect(codes("hello")).toContain("NO_SCHEME");
    expect(codes("data:text/plain;base64")).toContain("NO_COMMA");
    expect(codes("data:text;base64,AA==")).toContain("BAD_MEDIA_TYPE");
    expect(codes("data:text/plain;base64;charset=x,AA==")).toContain("BASE64_NOT_LAST");
    expect(codes("data:text/plain;charset,hi")).toContain("BAD_PARAM");
    expect(codes("data:text/plain;base64,A$B=")).toContain("BASE64_CHAR");
    expect(codes("data:text/plain;base64,AAAAA")).toContain("BASE64_LENGTH");
    expect(codes("data:text/plain,%zz")).toContain("BAD_PERCENT");
    expect(codes("data:text/plain,a b")).toContain("UNESCAPED");
    expect(codes("data:text/plain,a#b")).toContain("FRAGMENT");
    expect(codes("data:text/plain;charset=nope,a")).toContain("UNKNOWN_CHARSET");
    expect(codes("data:text/plain;base64,SGVsbG8")).toContain("BASE64_NO_PADDING");
  });
  it("builds and round trips", async () => {
    const bytes = new TextEncoder().encode("héllo <b> & 100%");
    for (const base64 of [true, false]) {
      const uri = buildDataUri(bytes, "text/html", { charset: "utf-8", base64 });
      expect(parseDataUri(uri).issues.filter((i) => i.level === "error")).toEqual([]);
      expect(Buffer.from(dataUriBytes(parseDataUri(uri))!).toString("utf8")).toBe("héllo <b> & 100%");
    }
    const g = await go("data-uri-generator", "a b", { encoding: "percent", charset: "" });
    expect(g.text).toBe("data:text/plain,a%20b");
    const v = await go("data-uri-validator", "data:text/plain;base64,SGVsbG8");
    expect(v.valid).toBe(false);
    expect(v.structurallyValid).toBe(true);
    expect((await go("data-uri-validator", "data:text/plain;base64,SGVsbG8", { strict: false })).valid).toBe(true);
    const p = await go("data-uri-parser", "data:text/plain;base64,SGVsbG8=");
    expect(p.decodedBytes).toBe(5);
    expect(p.detectedType).toBe("Plain text");
    const img = await go("data-uri-to-image", "data:text/plain;base64,SGVsbG8=");
    expect(String(img.warning)).toMatch(/does not look like image/);
    const css = await go("data-uri-to-file", 'background: url("data:text/plain;base64,SGVsbG8=")');
    expect(Buffer.from(await blobBytes(css)).toString()).toBe("Hello");
  });
});

describe("detectors", () => {
  it("MIME detector compares with the declared extension", async () => {
    const png = "iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAFElEQVR4nGP4z8DAAMIM////ZwAAHu8E/KPItPcAAAAASUVORK5CYII=";
    const ok = await go("mime-type-detector", "", {}, fileOf({ name: "a.png", base64: png }));
    expect(ok).toMatchObject({ detectedMime: "image/png", extensionMatches: true, mismatch: false, confidence: "high" });
    const bad = await go("mime-type-detector", png, { fileName: "invoice.pdf" });
    expect(bad).toMatchObject({ detectedMime: "image/png", mismatch: true });
    expect(await go("mime-type-detector", "0xFFD8FFE000104A464946")).toMatchObject({ detectedMime: "image/jpeg" });
    await rejects(run("mime-type-detector", ""), /Choose a file/);
  });
  it("signature detector lists evidence", async () => {
    const r = await go("file-signature-detector", VEC.gzip, { inputFormat: "base64" });
    expect(r.bestMatch).toBe("Gzip");
    expect(r.firstBytesHex).toMatch(/^1F 8B 08/);
    expect((r.matches as Row[])[0]).toMatchObject({ extension: "gz", offset: 0 });
  });
  it("encoding detector separates BOM, ASCII, UTF-8 and legacy text", () => {
    const enc = (s: string) => new TextEncoder().encode(s);
    expect(detectTextEncoding(new Uint8Array([0xef, 0xbb, 0xbf, 0x41])).candidates[0]).toMatchObject({
      encoding: "utf-8",
      confidence: "certain",
    });
    expect(detectTextEncoding(new Uint8Array([0xff, 0xfe, 0x41, 0])).candidates[0].encoding).toBe("utf-16le");
    expect(detectTextEncoding(enc("plain")).candidates[0].encoding).toBe("us-ascii");
    expect(detectTextEncoding(enc("héllo wörld ✓")).candidates[0].encoding).toBe("utf-8");
    expect(detectTextEncoding(new Uint8Array([0x41, 0, 0x42, 0, 0x43, 0, 0x44, 0])).candidates[0].encoding).toBe("utf-16le");
    expect(detectTextEncoding(new Uint8Array([0x61, 0, 0, 0xff, 0x00])).candidates[0].encoding).toBe("binary");
    const sjis = Buffer.from("82b182f182c982bf82cd814190a28a45", "hex");
    expect(detectTextEncoding(new Uint8Array(sjis)).candidates[0].encoding).toBe("shift_jis");
    const cyr = Buffer.from("cff0e8e2e5f2202ce8ece5ede0", "hex");
    expect(detectTextEncoding(new Uint8Array(cyr)).candidates[0].encoding).toBe("windows-1251");
  });
  it("character encoding converter converts both ways with policies", async () => {
    const toLatin = await go(
      "file-character-encoding-converter",
      "",
      { from: "utf-8", to: "iso-8859-1" },
      new File([new TextEncoder().encode("Café")], "a.txt"),
    );
    expect(Array.from(await blobBytes(toLatin))).toEqual([0x43, 0x61, 0x66, 0xe9]);
    const toUtf = await go(
      "file-character-encoding-converter",
      "",
      { from: "windows-1251", to: "utf-8", bom: true },
      new File([new Uint8Array([0xcf, 0xf0, 0xe8])], "r.txt"),
    );
    expect(Buffer.from(await blobBytes(toUtf)).toString("utf8")).toBe("\uFEFFПри");
    const sj = await go(
      "file-character-encoding-converter",
      "",
      { from: "utf-8", to: "shift_jis" },
      new File([new TextEncoder().encode("こんにちは")], "j.txt"),
    );
    expect(Buffer.from(await blobBytes(sj)).toString("hex")).toBe("82b182f182c982bf82cd");
    await rejects(
      run("file-character-encoding-converter", "", { from: "utf-8", to: "iso-8859-1" }, new File([new TextEncoder().encode("€")], "e.txt")),
      /cannot be written/,
    );
    const repl = await go(
      "file-character-encoding-converter",
      "",
      { from: "utf-8", to: "iso-8859-1", unmappable: "numeric" },
      new File([new TextEncoder().encode("€")], "e.txt"),
    );
    expect(Buffer.from(await blobBytes(repl)).toString("latin1")).toBe("&#8364;");
    await rejects(
      run(
        "file-character-encoding-converter",
        "",
        { from: "utf-8", to: "windows-1252" },
        new File([new Uint8Array([0xff, 0xfe, 0xfd])], "bad.txt"),
      ),
      /Invalid|invalid/,
    );
    const auto = await go(
      "file-character-encoding-converter",
      "",
      { to: "utf-16le" },
      new File([new TextEncoder().encode("héllo")], "u.txt"),
    );
    expect(auto.detectedSource).toBe("utf-8");
  });
});

describe("compression golden vectors from real tools", () => {
  const text = new TextEncoder().encode(VEC.text);
  const cases: [string, string][] = [
    ["gzip", VEC.gzip],
    ["zlib", VEC.zlib],
    ["deflate-raw", VEC.deflate],
    ["lz4", VEC.lz4],
    ["bzip2", VEC.bzip2],
    ["lzma", VEC.lzmaAlone],
  ];
  for (const [id, b64] of cases) {
    it(`decodes ${id} byte-exact`, async () => {
      const r = await decompressWith(id as never, bytesOf(b64));
      expect(Buffer.from(r.data).toString()).toBe(VEC.text);
    });
  }
  it("decodes Brotli through the native stream when available", async () => {
    if (!support("brotli").decompress) return;
    expect(Buffer.from((await decompressWith("brotli", bytesOf(VEC.brotli))).data).toString()).toBe(VEC.text);
    const rt = await compressWith("brotli", text);
    expect(Buffer.from((await decompressWith("brotli", rt)).data).toString()).toBe(VEC.text);
  });
  it("decodes raw LZMA1 and checks the .lzma header details", async () => {
    const alone = bytesOf(VEC.lzmaAlone);
    const r = lzmaDecompressAlone(alone);
    expect(r.info).toMatchObject({ lc: 3, lp: 0, pb: 2, dictSize: 8388608, declaredSize: null, endMarker: true });
    const raw = await decompressWith("lzma-raw", bytesOf(VEC.lzmaRaw), { lzma: { lc: 3, lp: 0, pb: 2, dictSize: 1 << 23, size: null } });
    expect(Buffer.from(raw.data).toString()).toBe(VEC.text);
    const sized = await decompressWith("lzma-raw", bytesOf(VEC.lzmaRaw), {
      lzma: { lc: 3, lp: 0, pb: 2, dictSize: 1 << 23, size: text.length },
    });
    expect(sized.data.length).toBe(text.length);
  });
  it("decodes Snappy spec examples and the CRC-32C is the Castagnoli one", async () => {
    expect(crc32c(new TextEncoder().encode("123456789"))).toBe(0xe3069283);
    expect(Buffer.from(snappyDecompressBlock(bytesOf(VEC.snappyRawHello))).toString()).toBe("hello");
    expect(Buffer.from(snappyDecompressFramed(bytesOf(VEC.snappyFramedHello)).data).toString()).toBe("hello");
    // literal "ab" then a copy1 of length 6, offset 2 -> "abababab"
    expect(Buffer.from(snappyDecompressBlock(Uint8Array.of(8, 0x04, 0x61, 0x62, 0x09, 0x02))).toString()).toBe("abababab");
    expect(xxh32(new Uint8Array(0))).toBe(0x02cc5d05);
    expect(xxh32(new TextEncoder().encode("abc"))).toBe(0x32d153ff);
  });
  it("parses gzip, zlib and zstd structure", async () => {
    const r = await go("compression-format-detector", VEC.gzip, { inputFormat: "base64" });
    expect(r.detected).toBe("gzip");
    expect((r.formats as Row[])[0]).toMatchObject({ decodeResult: "ok", decodedBytes: text.length });
    const z = await go("zstandard-compressor-decompressor", VEC.zstdCheck);
    expect(z).toMatchObject({ frames: 1, contentChecksum: true, blocks: 1, compressedBlocks: 1 });
    const zd = await go("zstandard-compressor-decompressor", VEC.zstd);
    expect(zd.contentChecksum).toBe(false);
  });
  it("detects every container and says what it cannot", async () => {
    const detect = async (b64: string) =>
      (await go("compression-format-detector", b64, { inputFormat: "base64", tryDecode: false })).detected;
    expect(await detect(VEC.zlib)).toBe("zlib");
    expect(await detect(VEC.bzip2)).toBe("bzip2");
    expect(await detect(VEC.lz4)).toBe("LZ4 frame");
    expect(await detect(VEC.zstd)).toBe("Zstandard");
    expect(await detect(VEC.snappyFramedHello)).toBe("Snappy framing");
    expect(await detect(VEC.lzmaAlone)).toBe("LZMA (.lzma alone)");
    expect(await detect(Buffer.from("/Td6WFoAAATm1rRG", "base64").toString("base64"))).toBe("xz");
    const none = await go("compression-format-detector", VEC.brotli, { inputFormat: "base64" });
    expect(none.detected).toMatch(/none/);
    expect(String(none.note)).toMatch(/Brotli/);
  });
});

describe("encoders", () => {
  const samples = [
    new Uint8Array(0),
    new TextEncoder().encode("a"),
    new TextEncoder().encode(VEC.text.repeat(40)),
    new Uint8Array(70000).map((_, i) => (i * 2654435761) >>> 24),
    new Uint8Array(100000),
  ];
  for (const id of ["lz4", "lz4-block", "snappy", "snappy-raw", "gzip", "zlib", "deflate-raw"] as const) {
    it(`${id} round trips empty, tiny, text, random and zero data`, async () => {
      for (const data of samples) {
        const c = await compressWith(id, data, { level: 9 });
        const d = await decompressWith(id, c, {}, new Guard(c.length, 64 << 20));
        expect(Buffer.compare(Buffer.from(d.data), Buffer.from(data)), id).toBe(0);
      }
    });
  }
  it("gzip output is understood by node zlib and the system gzip", async () => {
    const gz = await compressWith("gzip", samples[2], { level: 6 });
    const sys = spawnSync("gzip", ["-dc"], { input: gz });
    if (sys.status === 0) expect(Buffer.compare(sys.stdout, Buffer.from(samples[2]))).toBe(0);
    expect(pako.ungzip(gz).length).toBe(samples[2].length);
  });
  it("LZ4 and Snappy compress repetitive data and are decoded by the real lz4", () => {
    const data = samples[2];
    expect(lz4CompressBlock(data).length).toBeLessThan(data.length / 4);
    expect(snappyCompressBlock(data).length).toBeLessThan(data.length / 4);
    expect(snappyDecompressFramed(snappyCompressFramed(data)).chunks).toBe(1);
    const frame = lz4CompressFrame(data, { blockSize: "64k" });
    expect(lz4DecompressFrame(frame).info).toMatchObject({ contentChecksum: true, checksumVerified: true, contentSize: data.length });
    const has = spawnSync("lz4", ["--version"]);
    if (has.status !== 0) return;
    const out = spawnSync("lz4", ["-d", "-c", "-q"], { input: frame });
    expect(out.status).toBe(0);
    expect(Buffer.compare(out.stdout, Buffer.from(data))).toBe(0);
    const big = spawnSync("lz4", ["-d", "-c", "-q"], {
      input: lz4CompressFrame(samples[3], { blockSize: "64k", contentChecksum: false, contentSize: false }),
    });
    expect(Buffer.compare(big.stdout, Buffer.from(samples[3]))).toBe(0);
  });
  it("Brotli round trips at every level with the bundled codec", async () => {
    expect(support("brotli")).toEqual({ compress: true, decompress: true });
    for (const level of [1, 3, 6, 9]) {
      const c = await compressWith("brotli", samples[2], { level });
      expect(Buffer.compare(Buffer.from((await decompressWith("brotli", c)).data), Buffer.from(samples[2]))).toBe(0);
    }
    const a = await compressWith("brotli", samples[2], { level: 9 });
    const b = await compressWith("brotli", samples[2], { level: 9 });
    expect(Buffer.compare(Buffer.from(a), Buffer.from(b))).toBe(0);
    expect(a.length).toBeLessThan(samples[2].length);
  });
  it("Brotli decodes the golden vector and Node's own encoder output", async () => {
    expect(Buffer.from((await decompressWith("brotli", bytesOf(VEC.brotli))).data).toString()).toBe(VEC.text);
    const zlib = await import("node:zlib");
    const big = Buffer.from("Brotli bundled decoder check ".repeat(2000) + "end ✓");
    const viaNode = zlib.brotliCompressSync(big);
    expect(Buffer.compare(Buffer.from((await decompressWith("brotli", viaNode)).data), big)).toBe(0);
    // Our encoder must be readable by the reference decoder.
    const ours = await compressWith("brotli", big, { level: 6 });
    expect(Buffer.compare(zlib.brotliDecompressSync(ours), big)).toBe(0);
    const empty = await compressWith("brotli", new Uint8Array(0), { level: 6 });
    expect((await decompressWith("brotli", empty)).data.length).toBe(0);
    expect((await brotliDecompressBundled(empty, new Guard(empty.length))).length).toBe(0);
    // Force the bundled decoder (Node has a native stream, so decompressWith would not reach it).
    for (const input of [bytesOf(VEC.brotli), viaNode]) {
      const out = await brotliDecompressBundled(input, new Guard(input.length));
      expect(Buffer.compare(Buffer.from(out), input === viaNode ? big : Buffer.from(VEC.text))).toBe(0);
    }
  });
  it("Brotli rejects corrupt input and stops a decompression bomb", async () => {
    const zlib = await import("node:zlib");
    const whole = zlib.brotliCompressSync(Buffer.from("hello world ".repeat(500)));
    for (const junk of [whole.subarray(0, whole.length - 5), Uint8Array.from({ length: 200 }, (_, i) => (i * 131 + 7) & 255)]) {
      await rejects(decompressWith("brotli", junk), /Brotli data is corrupt/);
      await rejects(brotliDecompressBundled(junk, new Guard(junk.length)), /Brotli data is corrupt/);
    }
    const bomb = zlib.brotliCompressSync(Buffer.alloc(40 * 1024 * 1024), { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 5 } });
    await rejects(decompressWith("brotli", bomb), /decompression bomb|safe limit/);
    await rejects(brotliDecompressBundled(bomb, new Guard(bomb.length)), /decompression bomb|safe limit/);
    expect(globalThis.Uint8Array).toBe(Uint8Array);
  });
  it("Zstandard decodes with the bundled decoder and encodes only with native support", async () => {
    expect(support("zstd").decompress).toBe(true);
    expect(Buffer.from((await decompressWith("zstd", bytesOf(VEC.zstd))).data).toString()).toBe(VEC.text);
    expect(Buffer.from((await decompressWith("zstd", bytesOf(VEC.zstdCheck))).data).toString()).toBe(VEC.text);
    const bad = Uint8Array.from([0x28, 0xb5, 0x2f, 0xfd, 0x00, 0x58]);
    await rejects(decompressWith("zstd", bad), /Zstandard data is corrupt/);
    await rejects(zstdDecompressBundled(bad, new Guard(bad.length)), /Zstandard data is corrupt/);
    const z = bytesOf(VEC.zstdCheck);
    expect(Buffer.from(await zstdDecompressBundled(z, new Guard(z.length))).toString()).toBe(VEC.text);
    if (!support("zstd").compress)
      await rejects(compressWith("zstd", samples[2]), /Zstandard compression is not supported in this browser.*decoder/);
  });
  it("bzip2 and lzma have no encoder and say so", async () => {
    await rejects(compressWith("bzip2", samples[2]), /only decodes/);
    await rejects(compressWith("lzma", samples[2]), /only decodes/);
    await rejects(run("bzip2-compressor-decompressor", VEC.text, { mode: "compress" }), /./);
  });
});

describe("compression tools end to end", () => {
  it("gzip tool compress then decompress is the identity, with stats", async () => {
    const c = await go("gzip-compressor-decompressor", "Hello hello hello hello hello ✓", { level: 9 });
    expect(c.inputBytes).toBe(Buffer.byteLength("Hello hello hello hello hello ✓"));
    const d = await go("gzip-compressor-decompressor", c.text as string, { mode: "decompress" });
    expect(d.text).toBe("Hello hello hello hello hello ✓");
    expect(d.decompressedBytes).toBe(c.inputBytes);
    const hex = await go("zlib-compressor-decompressor", "00".repeat(100), { inputFormat: "hex", dataFormat: "hex" });
    const back = await go("zlib-compressor-decompressor", hex.text as string, {
      mode: "decompress",
      dataFormat: "hex",
      outputFormat: "hex",
    });
    expect(back.text).toBe("00".repeat(100));
  });
  it("level changes the output for gzip, and lz4 / snappy formats switch", async () => {
    const text = "abcdefghij".repeat(500) + "zyxwvutsrq".repeat(3);
    const a = await go("deflate-compressor-decompressor", text, { level: 1 });
    const b = await go("deflate-compressor-decompressor", text, { level: 9 });
    expect(Number(b.compressedBytes)).toBeLessThanOrEqual(Number(a.compressedBytes));
    const blk = await go("lz4-compressor-decompressor", text, { format: "block" });
    const rt = await go("lz4-compressor-decompressor", blk.text as string, { format: "block", mode: "decompress" });
    expect(rt.text).toBe(text);
    const raw = await go("snappy-compressor-decompressor", text, { format: "raw" });
    expect((await go("snappy-compressor-decompressor", raw.text as string, { format: "raw", mode: "decompress" })).text).toBe(text);
  });
  it("text compression works with every compressible algorithm", async () => {
    for (const algorithm of ["gzip", "zlib", "deflate-raw", "lz4", "lz4-block", "snappy", "snappy-raw"]) {
      const c = await go("text-compression-decompression", "round trip ✓ ".repeat(30), { algorithm });
      expect((await go("text-compression-decompression", c.text as string, { algorithm, mode: "decompress" })).text).toBe(
        "round trip ✓ ".repeat(30),
      );
    }
    const lz = await go("text-compression-decompression", VEC.lzmaAlone, { algorithm: "lzma", mode: "decompress" });
    expect(lz.text).toBe(VEC.text);
    await rejects(run("text-compression-decompression", "x", { algorithm: "bzip2" }), /only decodes/);
  });
  it("ratio calculator and comparison tool", async () => {
    const sizes = await go("compression-ratio-calculator", "", { originalBytes: 1000, compressedBytes: 250 });
    expect(sizes).toMatchObject({ ratio: 4, savingsPercent: 75, bitsPerByte: 2, verdict: "smaller" });
    expect((await go("compression-ratio-calculator", "", { originalBytes: 10, compressedBytes: 20 })).savingsPercent).toBe(-100);
    await rejects(run("compression-ratio-calculator", "", { originalBytes: 0, compressedBytes: 10 }), /greater than zero/);
    const text = await go("compression-ratio-calculator", "ratio ".repeat(50), { algorithms: "gzip,snappy" });
    expect((text.results as Row[]).map((r) => r.algorithm)).toEqual(["gzip", "Snappy framed"]);
    const cmp = await go("compression-comparison-tool", "compare ".repeat(100));
    const results = cmp.results as Row[];
    expect(results.length).toBe(5);
    expect(results.map((r) => r.compressedBytes)).toEqual([...results.map((r) => Number(r.compressedBytes))].sort((a, b) => a - b));
    expect(results[0]).not.toHaveProperty("milliseconds");
    expect((await go("compression-comparison-tool", "compare ".repeat(100), { timing: true })).results).toSatisfy((r: Row[]) =>
      r.every((x) => typeof x.milliseconds === "number"),
    );
    await rejects(run("compression-comparison-tool", "x", { algorithms: "nope" }), /Unknown algorithm/);
  });
  it("gzip / zlib <-> Base64 file tools round trip and verify", async () => {
    const gz = fileOf({ name: "hello.gz", base64: VEC.gzip });
    const e = await go("gzip-to-base64", "", {}, gz);
    expect(e.text).toBe(VEC.gzip);
    expect(e.crcOk).toBe(true);
    expect(e.decompressedBytes).toBe(VEC.text.length);
    const raw = await go("gzip-to-base64", "", { source: "raw", level: 9 }, new File([VEC.text], "t.txt"));
    const plain = await go("base64-to-gzip", raw.text as string, { output: "decompressed" });
    expect(Buffer.from(await blobBytes(plain)).toString()).toBe(VEC.text);
    const file = await go("base64-to-gzip", VEC.gzip);
    expect(file.filename).toBe("data.gz");
    expect(Buffer.from(await blobBytes(file)).toString("base64")).toBe(VEC.gzip);
    const z = await go("zlib-to-base64", "", {}, fileOf({ name: "a.zz", base64: VEC.zlib }));
    expect(z.text).toBe(VEC.zlib);
    expect(Buffer.from(await blobBytes(await go("base64-to-zlib", VEC.zlib, { output: "decompressed" }))).toString()).toBe(VEC.text);
    await rejects(run("gzip-to-base64", "", {}, new File(["not gzip at all"], "x.gz")), /not a valid gzip/);
    await rejects(run("base64-to-zlib", VEC.gzip), /not a valid zlib/);
    const corrupt = bytesOf(VEC.gzip);
    corrupt[corrupt.length - 6] ^= 0xff;
    await rejects(run("base64-to-gzip", Buffer.from(corrupt).toString("base64")), /corrupt|incorrect|invalid/i);
  });
});

describe("hostile compressed input", () => {
  it("stops decompression bombs early with a friendly error", async () => {
    const bomb = pako.deflate(new Uint8Array(40 * 1024 * 1024), { level: 9 });
    expect(bomb.length).toBeLessThan(60000);
    const t0 = Date.now();
    await rejects(decompressWith("gzip", pako.gzip(new Uint8Array(40 * 1024 * 1024))), /decompression bomb/);
    await rejects(decompressWith("zlib", bomb), /decompression bomb/);
    expect(Date.now() - t0).toBeLessThan(8000);
    await rejects(run("zlib-compressor-decompressor", Buffer.from(bomb).toString("base64"), { mode: "decompress" }), /decompression bomb/);
  });
  it("applies the ratio guard to bzip2 and lzma and the size guard to LZ4", async () => {
    const zeros = new Uint8Array(3_000_000);
    const bz = spawnSync("bzip2", ["-c"], { input: zeros, maxBuffer: 1 << 24 });
    if (bz.status === 0) await rejects(decompressWith("bzip2", new Uint8Array(bz.stdout)), /decompression bomb/);
    const lz = lz4CompressFrame(new Uint8Array(40 * 1024 * 1024));
    expect(lz.length).toBeGreaterThan(100000);
    await rejects(decompressWith("lz4", lz), /decompression bomb/);
  });
  it("rejects truncated, corrupt and garbage input without raw exceptions", async () => {
    const good: [string, string][] = [
      ["gzip", VEC.gzip],
      ["zlib", VEC.zlib],
      ["lz4", VEC.lz4],
      ["bzip2", VEC.bzip2],
      ["lzma", VEC.lzmaAlone],
      ["snappy", VEC.snappyFramedHello],
    ];
    for (const [id, b64] of good) {
      const b = bytesOf(b64);
      for (const cut of [1, Math.floor(b.length / 2), b.length - 1]) {
        await expect(decompressWith(id as never, b.slice(0, cut)), `${id} cut ${cut}`).rejects.toMatchObject({ name: "ClientToolError" });
      }
      const flipped = b.slice();
      flipped[Math.floor(b.length / 2)] ^= 0x55;
      try {
        const r = await decompressWith(id as never, flipped);
        expect(r.data).toBeInstanceOf(Uint8Array);
      } catch (e) {
        expect((e as Error).name).toBe("ClientToolError");
      }
    }
    for (const id of ["gzip", "zlib", "deflate-raw", "lz4", "lz4-block", "snappy", "snappy-raw", "bzip2", "lzma"] as const) {
      for (const seed of [1, 2, 3]) {
        const junk = new Uint8Array(200).map((_, i) => (i * 131 * seed + 7) & 255);
        try {
          await decompressWith(id, junk);
        } catch (e) {
          expect((e as Error).name, id).toBe("ClientToolError");
        }
      }
    }
    await rejects(decompressWith("lz4", Uint8Array.of(0x04, 0x22, 0x4d, 0x18, 0x64, 0x40, 0x00)), /./);
    expect(() => bzip2Decompress(new TextEncoder().encode("BZh9garbage"))).toThrow(/bad block signature|unexpected end/);
  });
  it("tools never leak NaN and reject non-Base64 compressed text", async () => {
    await rejects(run("gzip-compressor-decompressor", "not base64!!", { mode: "decompress" }), /Invalid character/);
    await rejects(run("gzip-compressor-decompressor", "AAAA", { mode: "decompress" }), /corrupt|invalid|incorrect/i);
    await rejects(run("gzip-compressor-decompressor", "", {}), /Enter some input/);
    const lone = await go("gzip-compressor-decompressor", "a\uD800b");
    const back = await go("gzip-compressor-decompressor", lone.text as string, { mode: "decompress" });
    expect(back.text).toBe("a\uFFFDb");
  });
});
