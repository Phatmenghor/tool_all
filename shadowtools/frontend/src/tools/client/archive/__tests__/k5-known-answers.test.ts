import { File as NodeFile } from "node:buffer";
import { createHash } from "node:crypto";
import ExcelJS from "exceljs";
import JSZip from "jszip";
import { expect, it } from "vitest";
import { ARCHIVE_ENGINES } from "..";
import { FileOut, TextOut } from "../../shared/report";

const file = (name: string, value: string | Uint8Array) => new NodeFile([value], name) as unknown as File;
const run = async (slug: string, files: File[], options: Record<string, unknown> = {}) =>
  ARCHIVE_ENGINES[slug]({ text: "", files, options });

function bytes(blob: Blob): Promise<ArrayBuffer> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as ArrayBuffer);
    reader.onerror = reject;
    reader.readAsArrayBuffer(blob);
  });
}

it("create-zip-archive writes independently readable members with original bytes", async () => {
  const result = (await run("create-zip-archive", [file("label.txt", "café\n"), file("data.bin", Uint8Array.of(0, 255))])) as FileOut;
  const zip = await JSZip.loadAsync(await bytes(result.blob), { checkCRC32: true });
  expect(Object.keys(zip.files).sort()).toEqual(["data.bin", "label.txt"]);
  expect(await zip.file("label.txt")?.async("string")).toBe("café\n");
  expect(Array.from((await zip.file("data.bin")?.async("uint8array")) ?? [])).toEqual([0, 255]);
});

async function zipFile(name: string, entry: string, payload: string) {
  const zip = new JSZip();
  zip.file(entry, payload, { date: new Date("2024-01-02T00:00:00Z") });
  return file(name, await zip.generateAsync({ type: "uint8array", compression: "STORE" }));
}

it("extract-zip-archive extracts the requested entry", async () => {
  const input = await zipFile("fixture.zip", "readme.txt", "tea & rice\n");
  const out = (await run("extract-zip-archive", [input], { entry: "readme.txt" })) as TextOut;
  expect(out.text).toBe("tea & rice\n");
  await expect(run("extract-zip-archive", [file("broken.zip", "plain text")])).rejects.toThrow();
});

it("zip-inspector reads sizes and counts from a stored ZIP", async () => {
  const out = (await run("zip-inspector", [await zipFile("sample.zip", "a.txt", "123456789")])) as TextOut;
  expect(JSON.parse(out.text)).toMatchObject({ safe: true, files: 1, folders: 0, entries: 1 });
  expect(out.text).toContain('"crc32": "cbf43926"');
  expect(out.text).toContain('"bytes": 9');
});

it("csv-to-excel keeps quoted separators, blanks and typed values in worksheet XML", async () => {
  const out = (await run("csv-to-excel", [file("invoice.csv", 'name,qty,paid\n"Tea, green",12,true\nRice,,false\n')])) as FileOut;
  const zip = await JSZip.loadAsync(await bytes(out.blob));
  const parser = new DOMParser();
  const sheet = parser.parseFromString((await zip.file("xl/worksheets/sheet1.xml")?.async("string")) ?? "", "application/xml");
  const strings = parser.parseFromString((await zip.file("xl/sharedStrings.xml")?.async("string")) ?? "", "application/xml");
  const cells = Array.from(sheet.getElementsByTagName("c"));
  const read = (ref: string) => {
    const cell = cells.find((candidate) => candidate.getAttribute("r") === ref);
    const value = cell?.getElementsByTagName("v")[0]?.textContent;
    return cell?.getAttribute("t") === "s" ? strings.getElementsByTagName("si")[Number(value)]?.textContent : value;
  };
  expect([read("A2"), read("B2"), read("C2"), read("A3"), read("B3"), read("C3")]).toEqual([
    "Tea, green",
    "12",
    "1",
    "Rice",
    undefined,
    "0",
  ]);
});

it("excel-to-csv protects formula-like literal cells with or without quote-all", async () => {
  const book = new ExcelJS.Workbook();
  book.addWorksheet("Records").addRows([
    ["calc", "label"],
    ["=1+1", 'green, "tea"'],
  ]);
  const input = file("sheet.xlsx", new Uint8Array(await book.xlsx.writeBuffer()));
  const out = (await run("excel-to-csv", [input], { quoteAll: true, protect: true, bom: false })) as TextOut;
  expect(out.text).toBe('"calc","label"\n"\'=1+1","green, ""tea"""\n');
  const plain = (await run("excel-to-csv", [input], { protect: true, bom: false })) as TextOut;
  expect(plain.text).toBe('calc,label\n\'=1+1,"green, ""tea"""\n');
  const unprotected = (await run("excel-to-csv", [input], { quoteAll: true, protect: false, bom: false })) as TextOut;
  expect(unprotected.text).toContain('"=1+1"');
});

it("file-hash-generator matches Node SHA-256 for a large file", async () => {
  const payload = "café".repeat(80_000);
  const checksum = createHash("sha256").update(payload).digest("hex");
  const out = (await run("file-hash-generator", [file("label.txt", payload)], { algorithm: "sha256" })) as TextOut;
  expect(out.text).toBe(`${checksum}  label.txt\n`);
});

it("file-checksum-verifier matches the original bytes, detects a mismatch, and rejects empty uploads", async () => {
  const expected = createHash("sha256").update("abc").digest("hex");
  await expect(run("file-checksum-verifier", [file("empty.txt", "")], { algorithm: "sha256", expected })).rejects.toThrow(/empty/i);
  for (const payload of ["abc", "abd"]) {
    const out = (await run("file-checksum-verifier", [file("data.txt", payload)], { algorithm: "sha256", expected })) as TextOut;
    expect(JSON.parse(out.text)).toMatchObject({
      match: payload === "abc",
      expected,
      actual: createHash("sha256").update(payload).digest("hex"),
    });
  }
});
