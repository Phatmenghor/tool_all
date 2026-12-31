import { File as NodeFile } from "node:buffer";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import ExcelJS from "exceljs";
import JSZip from "jszip";
import { expect } from "vitest";
import { kat, run } from "../../dev/__tests__/w4-harness";

const category = "file-archive-tools";
const file = (name: string, data: string | Uint8Array) => new NodeFile([data], name) as unknown as File;
const archive = (slug: string, files: File[], options: Record<string, unknown> = {}) => run(category, slug, options, "", files);
const bytes = (blob: Blob) =>
  new Promise<ArrayBuffer>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as ArrayBuffer);
    reader.onerror = () => reject(reader.error);
    reader.readAsArrayBuffer(blob);
  });

const zipContents = (input: ArrayBuffer) =>
  JSON.parse(
    execFileSync(
      "python3",
      [
        "-I",
        "-c",
        `
import io, json, sys, zipfile
with zipfile.ZipFile(io.BytesIO(sys.stdin.buffer.read())) as archive:
    assert archive.testzip() is None
    print(json.dumps({entry: list(archive.read(entry)) for entry in archive.namelist()}))
`,
      ],
      { input: Buffer.from(input), encoding: "utf8" },
    ),
  );

kat(category, "create-zip-archive", "Python zipfile CRC check and exact UTF-8 member names", async () => {
  const data = Uint8Array.of(255, 0, 1, 128, 13, 10);
  const output = await archive("create-zip-archive", [file("raw.bin", data), file("café.txt", "hi\r\n")]);
  expect(zipContents(await bytes(output.blob))).toEqual({ "raw.bin": [...data], "café.txt": [104, 105, 13, 10] });
});

const zipFixture = () => {
  const data = execFileSync("python3", [
    "-I",
    "-c",
    `
import io, sys, zipfile
payload = io.BytesIO()
with zipfile.ZipFile(payload, "w", zipfile.ZIP_DEFLATED) as archive:
    archive.writestr("notes.txt", "123456789")
    archive.writestr("café.txt", "discard")
sys.stdout.buffer.write(payload.getvalue())
`,
  ]);
  return file("fixture.zip", new Uint8Array(data));
};

kat(category, "extract-zip-archive", "Python zipfile fixture and selected content", async () => {
  expect(await archive("extract-zip-archive", [zipFixture()], { entry: "café.txt" })).toBe("discard");
});

kat(category, "zip-inspector", "Python zipfile fixture and CRC-32 check value for 123456789", async () => {
  const output = await archive("zip-inspector", [zipFixture()]);
  expect(JSON.parse(output)).toMatchObject({ safe: true, files: 2, folders: 0, entries: 2 });
  expect(output).toContain('"crc32": "cbf43926"');
});

kat(category, "csv-to-excel", "Hand-parsed CSV and independent OOXML cell values", async () => {
  const output = await archive("csv-to-excel", [file("rows.csv", 'label,qty,enabled\n"café, tea",9,false\nrice,,true\n')]);
  const workbook = await JSZip.loadAsync(await bytes(output.blob));
  const parser = new DOMParser();
  const sheet = parser.parseFromString(await workbook.file("xl/worksheets/sheet1.xml")!.async("string"), "application/xml");
  const strings = parser.parseFromString(await workbook.file("xl/sharedStrings.xml")!.async("string"), "application/xml");
  const cells = Array.from(sheet.getElementsByTagName("c"));
  const at = (ref: string) => {
    const cell = cells.find((element) => element.getAttribute("r") === ref);
    const value = cell?.getElementsByTagName("v")[0]?.textContent;
    return cell?.getAttribute("t") === "s" ? strings.getElementsByTagName("si")[Number(value)]?.textContent : value;
  };
  expect(["A1", "B1", "C1", "A2", "B2", "C2", "A3", "B3", "C3"].map(at)).toEqual([
    "label",
    "qty",
    "enabled",
    "café, tea",
    "9",
    "0",
    "rice",
    undefined,
    "1",
  ]);
});

kat(category, "excel-to-csv", "ExcelJS fixture and hand-escaped CSV", async () => {
  const book = new ExcelJS.Workbook();
  book.addWorksheet("Records").addRows([
    ["Name", "Count"],
    ['mix, "one"', 5],
    ["empty", null],
  ]);
  const input = file("rows.xlsx", new Uint8Array(await book.xlsx.writeBuffer()));
  expect(await archive("excel-to-csv", [input], { bom: false })).toBe('Name,Count\n"mix, ""one""",5\nempty,\n');
});

kat(category, "file-hash-generator", "Node SHA-512 over binary fixture", async () => {
  const data = Uint8Array.of(0, 1, 255, 127, 13, 10);
  const output = await archive("file-hash-generator", [file("raw.bin", data)], { algorithm: "sha512" });
  expect(output).toBe(createHash("sha512").update(data).digest("hex") + "  raw.bin\n");
});

kat(category, "file-checksum-verifier", "Node SHA-256 match and one changed byte", async () => {
  const valid = Uint8Array.of(9, 0, 255);
  const invalid = Uint8Array.of(9, 1, 255);
  const expected = createHash("sha256").update(valid).digest("hex");
  for (const [input, match] of [
    [valid, true],
    [invalid, false],
  ] as const) {
    const output = await archive("file-checksum-verifier", [file("raw.bin", input)], { algorithm: "sha256", expected });
    expect(JSON.parse(output)).toMatchObject({ match, expected, actual: createHash("sha256").update(input).digest("hex") });
  }
});
