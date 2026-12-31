/* A06: file generators are read back by independent readers (ffmpeg/ffprobe, python zipfile and csv, pdfjs, DOMParser,
 * zlib CRC); text formats are parsed per their published syntax. */
import { execFileSync } from "node:child_process";
import { crc32 } from "node:zlib";
import { describe, expect, it } from "vitest";
import { DG_ENGINES } from "..";
import { isDate, isReservedEmail } from "./a06-validators";

type Out = { text?: string; blob?: Blob; filename: string };
const run = async (slug: string, o: Record<string, unknown> = {}, text = "") =>
  (await DG_ENGINES[slug]({ options: { seed: "a06", locale: "en", ...o }, text })) as Out;
const bytesOf = (b: Blob) =>
  new Promise<Buffer>((ok) => {
    const r = new FileReader();
    r.onload = () => ok(Buffer.from(new Uint8Array(r.result as ArrayBuffer)));
    r.readAsArrayBuffer(b);
  });
const file = async (slug: string, o: Record<string, unknown> = {}, text = "") => {
  const out = await run(slug, o, text);
  return { name: out.filename, type: out.blob!.type, bytes: await bytesOf(out.blob!) };
};
/** Same seed gives the same bytes; another seed gives different ones. */
async function seeded(slug: string, o: Record<string, unknown> = {}, text = "") {
  const a = await file(slug, o, text);
  expect((await file(slug, o, text)).bytes.equals(a.bytes)).toBe(true);
  expect((await file(slug, { ...o, seed: "other" }, text)).bytes.equals(a.bytes)).toBe(false);
  return a;
}
const py = (code: string, input: Buffer | string) =>
  JSON.parse(execFileSync("python3", ["-I", "-c", code], { input, maxBuffer: 1 << 26 }).toString()) as never;
const unzip = (b: Buffer) =>
  py(
    "import sys,io,zipfile,json,base64\nz=zipfile.ZipFile(io.BytesIO(sys.stdin.buffer.read()))\nassert z.testzip() is None\nprint(json.dumps([[n,base64.b64encode(z.read(n)).decode()] for n in z.namelist() if not n.endswith('/')]))",
    b,
  ) as [string, string][];
const zipMap = (b: Buffer) => new Map(unzip(b).map(([n, d]) => [n, Buffer.from(d, "base64")]));
const ff = (args: string[], input: Buffer) =>
  execFileSync("ffmpeg", ["-v", "error", "-xerror", ...args], { input, maxBuffer: 1 << 28, stdio: ["pipe", "pipe", "pipe"] });
const DEMUX: Record<string, string> = { png: "png_pipe", jpg: "jpeg_pipe", gif: "gif", webp: "webp_pipe" };
/** Decodes every frame to RGBA with ffmpeg. */
const rgba = (b: Buffer, ext: string) =>
  ff(["-f", DEMUX[ext], "-i", "pipe:0", "-f", "rawvideo", "-pix_fmt", "rgba", "-fps_mode", "passthrough", "pipe:1"], b);
const px = (raw: Buffer, w: number, x: number, y: number) => [...raw.subarray((y * w + x) * 4, (y * w + x) * 4 + 3)];
const near = (a: number[], b: number[], tol: number) => a.every((v, i) => Math.abs(v - b[i]) <= tol);
function pngCheck(b: Buffer, w: number, h: number) {
  expect(b.subarray(0, 8).toString("hex")).toBe("89504e470d0a1a0a");
  let at = 8;
  const types: string[] = [];
  while (at < b.length) {
    const len = b.readUInt32BE(at);
    expect(b.readUInt32BE(at + 8 + len)).toBe(crc32(b.subarray(at + 4, at + 8 + len)));
    types.push(b.subarray(at + 4, at + 8).toString());
    at += 12 + len;
  }
  expect([types[0], types.at(-1)]).toEqual(["IHDR", "IEND"]);
  expect([b.readUInt32BE(16), b.readUInt32BE(20)]).toEqual([w, h]);
  const raw = rgba(b, "png");
  expect(raw.length).toBe(w * h * 4);
  return raw;
}
function xml(s: string) {
  const d = new DOMParser().parseFromString(s, "application/xml");
  expect(d.getElementsByTagName("parsererror")).toHaveLength(0);
  return d.documentElement;
}
function svg(b: Buffer, w: number, h: number) {
  const root = xml(b.toString("utf8"));
  expect([
    root.localName,
    root.namespaceURI,
    root.getAttribute("width"),
    root.getAttribute("height"),
    root.getAttribute("viewBox"),
  ]).toEqual(["svg", "http://www.w3.org/2000/svg", String(w), String(h), `0 0 ${w} ${h}`]);
  return root;
}
const RED = [255, 0, 0];

describe("a06 image generators", () => {
  for (const slug of ["placeholder-image-generator", "random-image-generator"])
    it(`[${slug}] writes the requested size in all five formats`, async () => {
      for (const format of ["png", "jpeg", "gif", "webp", "svg"]) {
        const o = { width: 120, height: 80, format, color: "#ff0000", label: "AB" };
        const f = await file(slug, o);
        const ext = f.name.split(".").pop()!;
        expect(ext).toBe(format === "jpeg" ? "jpg" : format);
        if (format === "svg") {
          const root = svg(f.bytes, 120, 80);
          expect(root.querySelector("rect")!.getAttribute("fill")).toBe("#ff0000");
          expect(root.querySelector("text")!.textContent).toBe("AB");
          continue;
        }
        const raw = format === "png" ? pngCheck(f.bytes, 120, 80) : rgba(f.bytes, ext);
        expect(raw.length).toBe(120 * 80 * 4);
        if (slug === "placeholder-image-generator") {
          // solid background with a white label in the middle
          expect(near(px(raw, 120, 1, 1), RED, format === "jpeg" || format === "gif" ? 8 : 0), `${format} ${px(raw, 120, 1, 1)}`).toBe(
            true,
          );
          let white = 0;
          for (let y = 0; y < 80; y++) for (let x = 0; x < 120; x++) if (near(px(raw, 120, x, y), [255, 255, 255], 40)) white++;
          expect(white > 100 && white < 4000, `${format} ${white}`).toBe(true);
        }
      }
      // the pattern is chosen from the seed
      if (slug === "random-image-generator") {
        const seen = new Set<string>();
        for (const seed of ["1", "2", "3", "4", "5"])
          seen.add((await file(slug, { width: 60, height: 40, format: "png", seed })).bytes.toString("base64"));
        expect(seen.size).toBe(5);
      }
    });

  for (const [slug, format] of [
    ["test-png-generator", "png"],
    ["test-jpeg-generator", "jpeg"],
    ["test-webp-generator", "webp"],
  ] as const)
    it(`[${slug}] is a ${format} that ffmpeg decodes at the requested size`, async () => {
      for (const [width, height] of [
        [1, 1],
        [64, 48],
        [301, 7],
      ]) {
        const f = await file(slug, { width, height, format, color: "#ff0000" });
        const raw = format === "png" ? pngCheck(f.bytes, width, height) : rgba(f.bytes, format === "jpeg" ? "jpg" : format);
        expect(raw.length).toBe(width * height * 4);
        if (format === "jpeg") expect([f.bytes.readUInt16BE(0), f.bytes.readUInt16BE(f.bytes.length - 2)]).toEqual([0xffd8, 0xffd9]);
        if (format === "webp")
          expect([f.bytes.subarray(0, 4).toString(), f.bytes.readUInt32LE(4), f.bytes.subarray(8, 16).toString()]).toEqual([
            "RIFF",
            f.bytes.length - 8,
            "WEBPVP8L",
          ]);
      }
    });

  it("[test-gif-generator] has the requested size, frame count and delay", async () => {
    for (const frames of [1, 6]) {
      const f = await file("test-gif-generator", { width: 50, height: 40, frames, delayMs: 100, color: "#ff0000" });
      expect(f.bytes.subarray(0, 6).toString()).toBe("GIF89a");
      const raw = rgba(f.bytes, "gif");
      expect(raw.length).toBe(50 * 40 * 4 * frames);
      const delays = [...f.bytes.toString("latin1").matchAll(/\x21\xf9\x04[\s\S]([\s\S]{2})/g)].map((m) =>
        Buffer.from(m[1], "latin1").readUInt16LE(0),
      );
      expect(delays).toEqual(Array(frames).fill(10));
    }
  });

  for (const slug of ["avatar-generator", "profile-picture-generator", "avatar-image-generator"])
    it(`[${slug}] draws an SVG or PNG face of the requested size, zipped when several`, async () => {
      const one = await seeded(slug, { size: 96, format: "svg", count: 1 });
      const root = svg(one.bytes, 96, 96);
      expect(root.querySelectorAll("circle").length).toBe(4);
      expect(root.querySelectorAll("path").length).toBe(2);
      for (const format of ["svg", "png"]) {
        const zip = await file(slug, { size: 64, format, count: 5 });
        expect(zip.name.endsWith(".zip")).toBe(true);
        const entries = unzip(zip.bytes);
        expect(entries.map(([n]) => n)).toEqual([1, 2, 3, 4, 5].map((i) => expect.stringMatching(new RegExp(`-${i}\\.${format}$`))));
        for (const [, d] of entries) {
          const b = Buffer.from(d, "base64");
          if (format === "svg") svg(b, 64, 64);
          else expect(new Set(Array.from({ length: 64 }, (_, i) => px(pngCheck(b, 64, 64), 64, 32, i).join())).size).toBeGreaterThan(2);
        }
        expect(new Set(entries.map((e) => e[1])).size).toBe(5);
      }
      // renders and decodes five PNG faces (about 10 s on a free machine), so allow for a busy one; assertions unchanged
    }, 120_000);

  it("[initials-avatar-generator] shows the first letters of the first two words", async () => {
    const zip = await file("initials-avatar-generator", { size: 80, format: "svg" }, "Sokha Chan\nmary jane watson\nPrince");
    const texts = unzip(zip.bytes).map(([, d]) => svg(Buffer.from(d, "base64"), 80, 80).querySelector("text")!.textContent);
    expect(texts).toEqual(["SC", "MJ", "P"]);
    const png = await file("initials-avatar-generator", { size: 80, format: "png" }, "Sokha Chan");
    const raw = pngCheck(png.bytes, 80, 80);
    expect(new Set(Array.from({ length: 6400 }, (_, i) => raw.subarray(i * 4, i * 4 + 3).join())).size).toBe(2);
    // The PNG font is Latin only: a Khmer name must not come out as a blank square.
    const kh = await file("initials-avatar-generator", { size: 80, format: "png" }, "ចាន់ សុខា");
    expect(kh.name.endsWith(".svg")).toBe(true);
    expect(svg(kh.bytes, 80, 80).querySelector("text")!.textContent).toBe("ចស");
  });

  it("[identicon-generator] is a deterministic, mirrored 5x5 pattern per key", async () => {
    const grid = async (key: string) => {
      const f = await file("identicon-generator", { size: 120, format: "svg", seed: "" }, key);
      const cells = [...svg(f.bytes, 120, 120).querySelectorAll("rect")]
        .slice(1)
        .map((r) => [(Number(r.getAttribute("x")) - 10) / 20, Number(r.getAttribute("y")) - 10].map((v, i) => (i ? v / 20 : v)).join());
      for (const c of cells) {
        const [x, y] = c.split(",").map(Number);
        expect(x >= 0 && x < 5 && y >= 0 && y < 5).toBe(true);
        expect(cells).toContain(`${4 - x},${y}`);
      }
      return f.bytes.toString();
    };
    const [a, b] = [await grid("alice@example.com"), await grid("bob@example.com")];
    expect(await grid("alice@example.com")).toBe(a);
    expect(a).not.toBe(b);
    const zip = await file("identicon-generator", { size: 120, format: "png" }, "a\nb");
    for (const [, d] of unzip(zip.bytes)) {
      const raw = pngCheck(Buffer.from(d, "base64"), 120, 120);
      for (let y = 10; y < 110; y += 20)
        for (let x = 10; x < 110; x += 20) expect(px(raw, 120, x + 10, y + 10)).toEqual(px(raw, 120, 119 - x - 10, y + 10));
    }
  });

  it("[svg-placeholder-generator] escapes the label", async () => {
    const f = await file("svg-placeholder-generator", {
      width: 300,
      height: 150,
      format: "svg",
      label: `<a & "b"> រូបភាព`,
      color: "#00ff00",
    });
    expect(svg(f.bytes, 300, 150).querySelector("text")!.textContent).toBe(`<a & "b"> រូបភាព`);
  });

  it("[random-svg-generator] draws the requested number of shapes", async () => {
    const f = await seeded("random-svg-generator", { width: 400, height: 200, shapes: 37 });
    const root = svg(f.bytes, 400, 200);
    const shapes = [...root.children].slice(1);
    expect(shapes).toHaveLength(37);
    for (const s of shapes) expect(["circle", "rect", "polygon"]).toContain(s.localName);
  });
});

async function pdfText(b: Buffer) {
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const doc = await pdfjs.getDocument({ data: new Uint8Array(b), useSystemFonts: true }).promise;
  const pages: string[] = [];
  for (let i = 1; i <= doc.numPages; i++)
    pages.push((await (await doc.getPage(i)).getTextContent()).items.map((x) => ("str" in x ? x.str : "")).join("\n"));
  return pages;
}
function wav(b: Buffer) {
  const info = JSON.parse(
    execFileSync("ffprobe", ["-v", "error", "-show_streams", "-of", "json", "-f", "wav", "pipe:0"], { input: b }).toString(),
  ).streams[0];
  const raw = ff(["-f", "wav", "-i", "pipe:0", "-f", "s16le", "pipe:1"], b);
  return {
    codec: info.codec_name as string,
    rate: Number(info.sample_rate),
    channels: info.channels as number,
    samples: Array.from({ length: raw.length / 2 }, (_, i) => raw.readInt16LE(i * 2)),
  };
}
/** Goertzel power of one frequency. */
function power(s: number[], rate: number, f: number) {
  const k = 2 * Math.cos((2 * Math.PI * f) / rate);
  let a = 0,
    b = 0;
  for (const v of s) [a, b] = [v + k * a - b, a];
  return a * a + b * b - k * a * b;
}
/** RFC 4180 reader from the Python standard library. */
const csv = (s: string, delimiter = ",") =>
  py(
    `import sys,csv,io,json\ncsv.field_size_limit(1<<30)\nprint(json.dumps(list(csv.reader(io.StringIO(sys.stdin.buffer.read().decode('utf-8-sig'),newline=''),delimiter=${JSON.stringify(delimiter)},strict=True))))`,
    s,
  ) as string[][];

describe("a06 document, data, audio and video files", () => {
  it("[test-pdf-generator] has the requested pages and title", async () => {
    for (const pages of [1, 3]) {
      const f = await seeded("test-pdf-generator", { pages, title: "A06 Report" });
      expect(f.bytes.subarray(0, 5).toString()).toBe("%PDF-");
      const text = await pdfText(f.bytes);
      expect(text).toHaveLength(pages);
      text.forEach((t, i) => {
        expect(t).toContain("A06 Report");
        expect(t).toContain(`Page ${i + 1} of ${pages}`);
        expect(t.split("\n").filter(Boolean).length).toBeGreaterThan(20);
      });
    }
  });

  it("[test-word-document-generator] is a WordprocessingML package with title, paragraphs and table", async () => {
    const f = await file("test-word-document-generator", { paragraphs: 4, title: "T <&> ឯកសារ", table: true });
    const z = zipMap(f.bytes);
    for (const [name, data] of z) if (/\.(xml|rels)$/.test(name)) xml(data.toString("utf8"));
    expect(z.get("[Content_Types].xml")!.toString()).toContain("wordprocessingml.document.main+xml");
    const body = xml(z.get("word/document.xml")!.toString("utf8")).getElementsByTagName("w:body")[0];
    const paras = [...body.children].filter((e) => e.localName === "p" && e.textContent);
    expect(paras).toHaveLength(5);
    expect(paras[0].textContent).toBe("T <&> ឯកសារ");
    const rows = [...body.getElementsByTagName("w:tr")].map((r) => [...r.getElementsByTagName("w:tc")].map((c) => c.textContent));
    expect(rows[0]).toEqual(["ID", "Name", "City"]);
    expect(rows.slice(1).map((r) => r[0])).toEqual(["1", "2", "3", "4"]);
    expect(
      zipMap((await file("test-word-document-generator", { table: false })).bytes)
        .get("word/document.xml")!
        .toString(),
    ).not.toContain("<w:tbl>");
  });

  it("[test-excel-file-generator] is a SpreadsheetML package whose cells match the columns", async () => {
    const f = await file("test-excel-file-generator", { count: 9, fields: "id:seq(1),name:fullName,email,amount:price" });
    expect(f.name.endsWith(".xlsx")).toBe(true);
    const z = zipMap(f.bytes);
    for (const [name, data] of z) if (/\.(xml|rels)$/.test(name)) xml(data.toString("utf8"));
    const shared = z.has("xl/sharedStrings.xml")
      ? [...xml(z.get("xl/sharedStrings.xml")!.toString("utf8")).getElementsByTagName("si")].map((e) => e.textContent!)
      : [];
    const rows = [...xml(z.get("xl/worksheets/sheet1.xml")!.toString("utf8")).getElementsByTagName("row")].map((r) =>
      [...r.getElementsByTagName("c")].map((c) => (c.getAttribute("t") === "s" ? shared[Number(c.textContent)] : c.textContent!)),
    );
    expect(rows).toHaveLength(10);
    expect(rows[0]).toEqual(["id", "name", "email", "amount"]);
    rows.slice(1).forEach((r, i) => {
      expect(r[0]).toBe(String(i + 1));
      expect(isReservedEmail(r[2])).toBe(true);
      expect(Number(r[3])).toBeGreaterThan(0);
    });
  });

  it("[test-csv-file-generator] parses as CSV and TSV", async () => {
    for (const [format, d] of [
      ["csv", ","],
      ["tsv", "\t"],
    ]) {
      const out = await run("test-csv-file-generator", {
        format,
        count: 11,
        fields: `id:seq(1),name:fullName,email,note:constant(a, "b"\tc)`,
      });
      const rows = csv((out.text ?? (await bytesOf(out.blob!)).toString()).trimEnd(), d);
      expect(rows).toHaveLength(12);
      expect(rows[0]).toEqual(["id", "name", "email", "note"]);
      for (const r of rows.slice(1)) expect(r[3]).toBe(`a, "b"\tc`);
      expect(rows.slice(1).map((r) => r[0])).toEqual(Array.from({ length: 11 }, (_, i) => String(i + 1)));
    }
  });

  it("[test-text-file-generator] honours encoding, BOM and line endings", async () => {
    for (const encoding of ["utf-8", "utf-8-bom", "utf-16le"])
      for (const lineEnding of ["lf", "crlf"]) {
        const f = await seeded("test-text-file-generator", { encoding, lineEnding, paragraphs: 3, locale: "kh" });
        const bom = f.bytes.subarray(0, 3).toString("hex");
        if (encoding === "utf-8-bom") expect(bom).toBe("efbbbf");
        else if (encoding === "utf-16le") expect(bom.slice(0, 4)).toBe("fffe");
        else expect(bom).not.toBe("efbbbf");
        const s = new TextDecoder(encoding === "utf-16le" ? "utf-16le" : "utf-8", { fatal: true }).decode(f.bytes);
        expect(s.split(lineEnding === "crlf" ? "\r\n\r\n" : "\n\n")).toHaveLength(3);
        expect(s.includes("\r")).toBe(lineEnding === "crlf");
        expect(/[\u1780-\u17ff]/.test(s)).toBe(true);
      }
  });

  it("[test-binary-file-generator] has the exact size and content", async () => {
    const r = await seeded("test-binary-file-generator", { sizeKb: 16, content: "random", extension: "d!at" });
    expect([r.name, r.bytes.length]).toEqual(["test.dat", 16384]);
    expect(new Set(r.bytes).size).toBe(256);
    for (const [content, hex] of [
      ["zeros", "00000000"],
      ["ones", "ffffffff"],
      ["pattern", "efbeadde"],
    ])
      expect((await file("test-binary-file-generator", { sizeKb: 1, content })).bytes.equals(Buffer.from(hex.repeat(256), "hex"))).toBe(
        true,
      );
  });

  it("[custom-size-test-file-generator] is exactly the requested size", async () => {
    for (const [size, unit, n] of [
      [0, "bytes", 0],
      [1, "bytes", 1],
      [1234, "bytes", 1234],
      [3, "KB", 3072],
      [2, "MB", 2097152],
    ] as const)
      for (const type of ["txt", "bin", "csv", "json", "log"]) {
        const f = await file("custom-size-test-file-generator", { size, unit, type });
        expect([f.bytes.length, f.name]).toEqual([n, `size-${n}.${type}`]);
        if (type === "json" && n > 100) expect(typeof JSON.parse(f.bytes.toString()).data).toBe("string");
        if (type === "csv" && n > 100) expect(csv(f.bytes.toString())[0]).toEqual(["a", "b"]);
        if (type === "log" && n > 100) expect(f.bytes.toString().split("\n")[0]).toHaveLength(79);
      }
  });

  it("[empty-file-generator] makes zero-byte files", async () => {
    const one = await file("empty-file-generator", { extension: "csv", count: 1 });
    expect([one.name, one.bytes.length]).toEqual(["empty.csv", 0]);
    const z = unzip((await file("empty-file-generator", { extension: "log", count: 4 })).bytes);
    expect(z).toEqual([1, 2, 3, 4].map((i) => [`empty-${i}.log`, ""]));
  });

  it("[test-zip-file-generator] is a valid archive with the requested files", async () => {
    const z = zipMap((await seeded("test-zip-file-generator", { files: 5 })).bytes);
    expect([...z.keys()].filter((k) => !k.endsWith("/"))).toEqual([
      "README.txt",
      "docs/file-1.txt",
      "docs/file-2.csv",
      "docs/file-3.txt",
      "docs/file-4.csv",
      "docs/file-5.txt",
    ]);
    const rows = csv(z.get("docs/file-2.csv")!.toString());
    expect(rows).toHaveLength(4);
    for (const r of rows) expect(r).toHaveLength(3);
  });

  it("[file-upload-test-dataset-generator] valid files are valid and the manifest is accurate", async () => {
    const z = zipMap((await file("file-upload-test-dataset-generator")).bytes);
    const manifest = JSON.parse(z.get("manifest.json")!.toString()).files as { path: string; bytes: number }[];
    expect(manifest.map((m) => m.path).sort()).toEqual([...z.keys()].filter((k) => k !== "manifest.json").sort());
    for (const m of manifest) expect(z.get(m.path)!.length, m.path).toBe(m.bytes);
    pngCheck(z.get("valid/image.png")!, 32, 32);
    expect(rgba(z.get("valid/photo.jpg")!, "jpg").length).toBe(32 * 32 * 4);
    expect(await pdfText(z.get("valid/document.pdf")!)).toHaveLength(1);
    expect(csv(z.get("valid/data.csv")!.toString().trimEnd())).toEqual([
      ["id", "name"],
      ["1", "Test"],
    ]);
    expect(z.get("edge/empty.txt")!.length).toBe(0);
    expect(z.get("edge/mismatch.png")!.subarray(0, 4).toString("hex")).not.toBe("89504e47");
    expect(z.has("edge/ünïcödé-ឯកសារ.txt")).toBe(true);
  });

  it("[test-audio-file-generator] is a mono 16-bit sine at the requested pitch, length and volume", async () => {
    for (const [frequency, seconds, sampleRate, volumePercent] of [
      [440, 1, "8000", 40],
      [1000, 0.5, "16000", 60],
      [5000, 0.2, "44100", 100],
    ] as const) {
      const w = wav((await file("test-audio-file-generator", { frequency, seconds, sampleRate, volumePercent })).bytes);
      expect([w.codec, w.rate, w.channels, w.samples.length]).toEqual([
        "pcm_s16le",
        Number(sampleRate),
        1,
        Math.round(Number(sampleRate) * seconds),
      ]);
      const peak = Math.max(...w.samples.map(Math.abs));
      expect(Math.abs(peak - (volumePercent / 100) * 32767)).toBeLessThan(400);
      expect(power(w.samples, w.rate, frequency)).toBeGreaterThan(100 * power(w.samples, w.rate, frequency * 1.2));
    }
  });

  it("[sample-audio-generator] plays C-major notes of the requested length", async () => {
    const w = wav((await seeded("sample-audio-generator", { notes: 6, noteSeconds: 0.2, sampleRate: "8000" })).bytes);
    expect([w.codec, w.rate, w.channels, w.samples.length]).toEqual(["pcm_s16le", 8000, 1, 9600]);
    // equal-tempered C4..C5 from A4 = 440 Hz
    const scale = [-9, -7, -5, -4, -2, 0, 2, 3].map((n) => 440 * 2 ** (n / 12));
    for (let i = 0; i < 6; i++) {
      const note = w.samples.slice(i * 1600, (i + 1) * 1600);
      const p = scale.map((f) => power(note, 8000, f));
      const best = Math.max(...p);
      expect(p.filter((v) => v > best / 2)).toHaveLength(1);
    }
  });

  for (const slug of ["sample-video-generator", "test-video-file-generator"])
    it(`[${slug}] AVI decodes to the requested size, frame rate and frame count`, async () => {
      const f = await file(slug, { width: 96, height: 64, seconds: 2, fps: 5, format: "avi" });
      const s = JSON.parse(
        execFileSync("ffprobe", ["-v", "error", "-count_frames", "-show_streams", "-of", "json", "-f", "avi", "pipe:0"], {
          input: f.bytes,
        }).toString(),
      ).streams[0];
      expect([s.codec_name, s.width, s.height, s.r_frame_rate, s.nb_read_frames]).toEqual(["mjpeg", 96, 64, "5/1", "10"]);
      expect(ff(["-f", "avi", "-i", "pipe:0", "-f", "rawvideo", "-pix_fmt", "rgba", "pipe:1"], f.bytes).length).toBe(96 * 64 * 4 * 10);
    });

  const cues = (s: string, vtt: boolean) => {
    const out = ff(["-f", vtt ? "webvtt" : "srt", "-i", "pipe:0", "-f", "srt", "pipe:1"], Buffer.from(s))
      .toString()
      .trim()
      .split(/\r?\n\r?\n/);
    return out.map((block) => {
      const [, time, ...text] = block.split(/\r?\n/);
      const [a, b] = time
        .split(" --> ")
        .map((t) => t.split(/[:,]/).reduce((acc, v, i) => (i < 3 ? acc * 60 + Number(v) : acc * 1000 + Number(v)), 0));
      return { a, b, text: text.join("\n") };
    });
  };
  for (const slug of ["subtitle-test-data-generator", "test-subtitle-file-generator"])
    it(`[${slug}] SRT and VTT cues are read by ffmpeg, in order and not overlapping`, async () => {
      for (const format of ["srt", "vtt"]) {
        const out = await run(slug, { format, lines: 25, secondsPerLine: 4, locale: format === "vtt" ? "kh" : "en" });
        const s = out.text ?? (await bytesOf(out.blob!)).toString();
        expect(out.filename).toBe(`subtitles.${format}`);
        expect(s.startsWith("WEBVTT\n\n")).toBe(format === "vtt");
        const c = cues(s, format === "vtt");
        expect(c).toHaveLength(25);
        c.forEach((q, i) => {
          expect([q.a, q.b]).toEqual([i * 4000 + 500, (i + 1) * 4000 - 200]);
          expect(q.text.length).toBeGreaterThan(5);
        });
      }
    });
});

const textOf = async (slug: string, o: Record<string, unknown> = {}, input = "") => (await run(slug, o, input)).text!;

describe("a06 remaining text generators", () => {
  it("[repeated-text-generator] is the input joined N times", async () => {
    expect(await textOf("repeated-text-generator", { repeat: 3, separator: " | " }, "ab")).toBe("ab | ab | ab\n");
    expect(await textOf("repeated-text-generator", { repeat: 2, separator: "\\n" }, "សួស្តី")).toBe("សួស្តី\nសួស្តី\n");
  });

  it("[json-lines-generator] has one JSON object per line", async () => {
    const out = await textOf("json-lines-generator", { count: 8, fields: "id:seq(1),name:fullName,email,active:boolean,d:date" });
    const rows = out
      .trimEnd()
      .split("\n")
      .map((l) => JSON.parse(l));
    expect(rows).toHaveLength(8);
    rows.forEach((r, i) => {
      expect(Object.keys(r)).toEqual(["id", "name", "email", "active", "d"]);
      expect([r.id, typeof r.active, isReservedEmail(r.email), isDate(r.d)]).toEqual([i + 1, "boolean", true, true]);
    });
    expect(await textOf("json-lines-generator", { count: 8, seed: "x" })).not.toBe(await textOf("json-lines-generator", { count: 8 }));
  });

  it("[xml-schema-data-generator] instances follow the XSD element order and types", async () => {
    const xsd = `<xs:schema xmlns:xs="http://www.w3.org/2001/XMLSchema"><xs:element name="person"><xs:complexType><xs:sequence><xs:element name="name" type="xs:string"/><xs:element name="age" type="xs:integer"/><xs:element name="born" type="xs:date"/><xs:element name="score" type="xs:decimal"/><xs:element name="ok" type="xs:boolean"/></xs:sequence></xs:complexType></xs:element></xs:schema>`;
    const root = xml(await textOf("xml-schema-data-generator", { count: 6 }, xsd));
    expect(root.localName).toBe("persons");
    expect(root.children).toHaveLength(6);
    for (const p of root.children) {
      expect(p.localName).toBe("person");
      const [name, age, born, score, ok] = [...p.children].map((c) => c.textContent!);
      expect([...p.children].map((c) => c.localName)).toEqual(["name", "age", "born", "score", "ok"]);
      expect(name.length).toBeGreaterThan(0);
      expect(age).toMatch(/^-?\d+$/);
      expect(isDate(born)).toBe(true);
      expect(score).toMatch(/^-?\d+(\.\d+)?$/);
      expect(["true", "false"]).toContain(ok);
    }
  });

  it("[soap-mock-data-generator] is a SOAP 1.2 envelope with one element per row", async () => {
    const root = xml(await textOf("soap-mock-data-generator", { count: 4 }));
    const NS = "http://www.w3.org/2003/05/soap-envelope";
    expect([root.localName, root.namespaceURI]).toEqual(["Envelope", NS]);
    expect([...root.children].map((c) => [c.localName, c.namespaceURI])).toEqual([["Body", NS]]);
    const response = root.children[0].children[0];
    expect(response.children).toHaveLength(4);
    [...response.children].forEach((u, i) => expect(u.children[0].textContent).toBe(String(i + 1)));
  });

  it("[server-sent-event-generator] follows the text/event-stream framing", async () => {
    const out = await textOf("server-sent-event-generator", { count: 4, event: "tick" });
    const events = out
      .split("\n\n")
      .filter(Boolean)
      .map((block) =>
        Object.fromEntries(
          block
            .split("\n")
            .filter(Boolean)
            .map((l) => [l.slice(0, l.indexOf(":")), l.slice(l.indexOf(":") + 2)]),
        ),
      );
    expect(events).toHaveLength(4);
    events.forEach((e, i) => {
      expect([e.id, e.event, e.retry]).toEqual([String(i + 1), "tick", "3000"]);
      const d = JSON.parse(e.data);
      expect(d.value >= 0 && d.value <= 100).toBe(true);
      expect(Date.parse(d.at)).toBe(Date.parse(JSON.parse(events[0].data).at) + i * 1000);
    });
    // a client dispatches an event only after a blank line, so the last one needs it too
    expect(out.endsWith("\n\n")).toBe(true);
  });

  it("[protocol-buffers-test-data-generator] declares proto3 fields matching every instance", async () => {
    const out = await textOf("protocol-buffers-test-data-generator", {
      count: 3,
      message: "Customer",
      fields: `id:seq(1),name:fullName,balance:decimal(1;100;2),ok:boolean`,
    });
    expect(out.startsWith('syntax = "proto3";\n\nmessage Customer {\n')).toBe(true);
    const fields = [...out.matchAll(/^ {2}(\w+) (\w+) = (\d+);$/gm)].map((m) => [m[1], m[2], Number(m[3])]);
    expect(fields).toEqual([
      ["int64", "id", 1],
      ["string", "name", 2],
      ["double", "balance", 3],
      ["bool", "ok", 4],
    ]);
    const instances = out.split("// text-format instances\n")[1].split(/\n\/\/ \n/);
    expect(instances).toHaveLength(3);
    instances.forEach((block, i) => {
      const kv = block
        .split("\n")
        .filter((l) => l && !l.startsWith("// #"))
        .map((l) => /^\/\/ (\w+): (.*)$/.exec(l)!);
      expect(kv.map((m) => m[1])).toEqual(["id", "name", "balance", "ok"]);
      expect(kv[0][2]).toBe(String(i + 1));
      expect(typeof JSON.parse(kv[1][2])).toBe("string");
    });
  });

  it("[invalid-csv-generator] each case really carries its defect", async () => {
    const get = (defect: string) => textOf("invalid-csv-generator", { defect });
    const open = await get("unclosed-quote");
    expect(() => csv(open)).toThrow();
    expect(new Set(csv(await get("ragged-rows")).map((r) => r.length))).toEqual(new Set([3, 2, 4]));
    const delim = await get("bad-delimiter");
    expect([csv(delim)[0].length, csv(delim)[1].length]).toEqual([2, 2]);
    expect(delim.split("\n")[0]).toBe("id;name,city");
    expect(csv(await get("embedded-newline"))[1][1]).toBe("line one\nline two");
    expect((await get("bom")).charCodeAt(0)).toBe(0xfeff);
    const all = await get("all");
    expect([...all.matchAll(/^# defect: (.*)$/gm)].map((m) => m[1])).toEqual([
      "unclosed-quote",
      "ragged-rows",
      "bad-delimiter",
      "embedded-newline",
      "bom",
    ]);
  });

  it("[custom-data-template-generator] fills every placeholder, one line per row", async () => {
    const out = await textOf("custom-data-template-generator", { count: 5 }, "Order {n}: <{email}> |{city}|");
    const lines = out.trimEnd().split("\n");
    expect(lines).toHaveLength(5);
    lines.forEach((l, i) => {
      const m = /^Order (\d+): <([^>]+)> \|([^|{}]+)\|$/.exec(l)!;
      expect(m, l).not.toBeNull();
      expect(Number(m[1])).toBe(i + 1);
      expect(isReservedEmail(m[2])).toBe(true);
    });
  });
});

it("seed reference claim: more rows or a field appended at the end leave earlier values unchanged", async () => {
  const rows = async (count: number, fields: string) =>
    (await textOf("json-lines-generator", { count, fields }))
      .trimEnd()
      .split("\n")
      .map((l) => JSON.parse(l));
  const base = await rows(5, "name:fullName,city");
  expect((await rows(9, "name:fullName,city")).slice(0, 5)).toEqual(base);
  expect((await rows(5, "name:fullName,city,age:int(1;99)")).map(({ name, city }) => ({ name, city }))).toEqual(base);
});
