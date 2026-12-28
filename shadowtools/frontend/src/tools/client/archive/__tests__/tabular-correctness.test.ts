/* Independent known-answer correctness tests for File & Archive engines. */
import ExcelJS from "exceljs";
import JSZip from "jszip";
import { describe, expect, it } from "vitest";
import { ARCHIVE_ENGINES } from "../index";
import { FileOut, TextOut } from "../../shared/report";

async function makeXlsxFile(name: string, sheets: Array<{ name: string; rows: Array<Array<string | number>> }>): Promise<File> {
  const wb = new ExcelJS.Workbook();
  for (const sheet of sheets) {
    const ws = wb.addWorksheet(sheet.name);
    for (const row of sheet.rows) ws.addRow(row);
  }
  const buf = await wb.xlsx.writeBuffer();
  return new File([new Uint8Array(buf).slice().buffer], name, {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
}

describe("File & Archive engines correctness", () => {
  it("csv-to-excel coerces numbers and booleans while keeping leading zeros and long IDs as text", async () => {
    const csv = [
      "code,count,price,active,longId,negLead",
      "00123,42,3.14,true,1234567890123456,-007",
      "0,0,0.5,false,0000000000000001,+012",
    ].join("\n");
    const file = new File([csv], "orders.csv", { type: "text/csv" });

    const res = await ARCHIVE_ENGINES["csv-to-excel"]({
      text: "",
      options: { header: true, numbers: true, freeze: true, sheetName: "Orders" },
      files: [file],
    });
    expect(res).toBeInstanceOf(FileOut);
    const out = res as FileOut;
    expect(out.filename).toBe("orders.xlsx");

    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(await out.blob.arrayBuffer());
    const ws = wb.getWorksheet("Orders");
    expect(ws).toBeDefined();

    // Row 2: leading zero "00123", long 16-digit ID, and "-007" must stay strings; 42, 3.14, true coerce.
    expect(ws!.getRow(2).getCell(1).value).toBe("00123");
    expect(ws!.getRow(2).getCell(2).value).toBe(42);
    expect(ws!.getRow(2).getCell(3).value).toBe(3.14);
    expect(ws!.getRow(2).getCell(4).value).toBe(true);
    expect(ws!.getRow(2).getCell(5).value).toBe("1234567890123456");
    expect(ws!.getRow(2).getCell(6).value).toBe("-007");

    // Row 3: standalone "0" and "0.5" coerce to numbers; "+012" and 16-digit leading-zero ID stay strings.
    expect(ws!.getRow(3).getCell(1).value).toBe(0);
    expect(ws!.getRow(3).getCell(2).value).toBe(0);
    expect(ws!.getRow(3).getCell(3).value).toBe(0.5);
    expect(ws!.getRow(3).getCell(4).value).toBe(false);
    expect(ws!.getRow(3).getCell(5).value).toBe("0000000000000001");
    expect(ws!.getRow(3).getCell(6).value).toBe("+012");
  });

  it("excel-to-csv exports single sheet with formula protection and multi-sheet as ZIP", async () => {
    const file = await makeXlsxFile("report.xlsx", [
      {
        name: "Sales",
        rows: [
          ["Item", "Note", "Total"],
          ["Book", "=SUM(A1:A2)", 15],
        ],
      },
      {
        name: "Summary",
        rows: [
          ["Metric", "Value"],
          ["Count", 1],
        ],
      },
    ]);

    const single = await ARCHIVE_ENGINES["excel-to-csv"]({
      text: "",
      options: { sheet: "Sales", allSheets: false, delimiter: "semicolon", lineEnding: "crlf", protect: true, bom: false },
      files: [file],
    });
    expect(single).toBeInstanceOf(TextOut);
    const singleOut = single as TextOut;
    expect(singleOut.text).toBe("Item;Note;Total\r\nBook;'=SUM(A1:A2);15\r\n");

    const multi = await ARCHIVE_ENGINES["excel-to-csv"]({
      text: "",
      options: { allSheets: true, delimiter: "comma", bom: false },
      files: [file],
    });
    expect(multi).toBeInstanceOf(FileOut);
    const zip = await JSZip.loadAsync(await (multi as FileOut).blob.arrayBuffer());
    expect(Object.keys(zip.files).sort()).toEqual(["Sales.csv", "Summary.csv"]);
    expect(await zip.file("Summary.csv")!.async("text")).toBe("Metric,Value\nCount,1\n");
  });

  it("create-zip-archive, zip-inspector and extract-zip-archive round-trip cleanly", async () => {
    const f1 = new File(["alpha\n"], "a.txt", { type: "text/plain" });
    const f2 = new File(['{"ok":true}\n'], "b.json", { type: "application/json" });

    const created = await ARCHIVE_ENGINES["create-zip-archive"]({
      text: "",
      options: { archiveName: "bundle", level: "6" },
      files: [f1, f2],
    });
    expect(created).toBeInstanceOf(FileOut);
    const zipBlob = (created as FileOut).blob;
    const zipFile = new File([await zipBlob.arrayBuffer()], "bundle.zip", { type: "application/zip" });

    const inspected = await ARCHIVE_ENGINES["zip-inspector"]({
      text: "",
      options: { showEntries: 50 },
      files: [zipFile],
    });
    expect(inspected).toBeInstanceOf(TextOut);
    const report = JSON.parse((inspected as TextOut).text);
    expect(report.safe).toBe(true);
    expect(report.entries).toBe(2);
    expect(report.files).toBe(2);
    expect(report.uncompressedBytes).toBe(18);

    const extracted = await ARCHIVE_ENGINES["extract-zip-archive"]({
      text: "",
      options: { entry: "b.json", skipJunk: true },
      files: [zipFile],
    });
    expect(extracted).toBeInstanceOf(TextOut);
    expect((extracted as TextOut).text).toBe('{"ok":true}\n');
  });

  it("file-hash-generator and file-checksum-verifier match NIST/RFC/IEEE known test vectors", async () => {
    // NIST FIPS 180-4 / RFC 1321 vectors for ASCII "abc"
    const abc = new File(["abc"], "abc.txt", { type: "text/plain" });
    const expectedSha256 = "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad";
    const expectedMd5 = "900150983cd24fb0d6963f7d28e17f72";
    const expectedSha1 = "a9993e364706816aba3e25717850c26c9cd0d89d";

    const sha = await ARCHIVE_ENGINES["file-hash-generator"]({
      text: "",
      options: { algorithm: "sha256", uppercase: false },
      files: [abc],
    });
    expect((sha as TextOut).text).toBe(`${expectedSha256}  abc.txt\n`);

    const md5Res = await ARCHIVE_ENGINES["file-hash-generator"]({
      text: "",
      options: { algorithm: "md5", uppercase: true },
      files: [abc],
    });
    expect((md5Res as TextOut).text).toBe(`${expectedMd5.toUpperCase()}  abc.txt\n`);

    const sha1Res = await ARCHIVE_ENGINES["file-hash-generator"]({
      text: "",
      options: { algorithm: "sha1", uppercase: false },
      files: [abc],
    });
    expect((sha1Res as TextOut).text).toBe(`${expectedSha1}  abc.txt\n`);

    // IEEE 802.3 CRC32 standard check value for "123456789" is 0xcbf43926
    const digits = new File(["123456789"], "check.txt", { type: "text/plain" });
    const crcRes = await ARCHIVE_ENGINES["file-hash-generator"]({
      text: "",
      options: { algorithm: "crc32", uppercase: false },
      files: [digits],
    });
    expect((crcRes as TextOut).text).toBe("cbf43926  check.txt\n");

    // Checksum verifier match & mismatch
    const matchRes = await ARCHIVE_ENGINES["file-checksum-verifier"]({
      text: "",
      options: { expected: `${expectedSha256}  abc.txt`, algorithm: "auto" },
      files: [abc],
    });
    const matchJson = JSON.parse((matchRes as TextOut).text);
    expect(matchJson.match).toBe(true);
    expect(matchJson.algorithm).toBe("SHA-256");

    const badRes = await ARCHIVE_ENGINES["file-checksum-verifier"]({
      text: "",
      options: { expected: "0".repeat(64), algorithm: "sha256" },
      files: [abc],
    });
    const badJson = JSON.parse((badRes as TextOut).text);
    expect(badJson.match).toBe(false);
    expect(badJson.actual).toBe(expectedSha256);
  });
});
