/* Khmer mode for the File & Archive tools: report keys, verdicts and fixed sentences are Khmer; English stays byte-identical. */
import { File as NodeFile } from "node:buffer";
import ExcelJS from "exceljs";
import JSZip from "jszip";
import { afterEach, describe, expect, it } from "vitest";
import { ARCHIVE_ENGINES } from "../index";
import { FileOut, TextOut } from "../../shared/report";

const f = (n: string, d: string | Uint8Array) => new NodeFile([d], n) as unknown as File;
const setLang = (l: string) => document.documentElement.setAttribute("lang", l);
const KHMER = /[\u1780-\u17ff]/;
const go = (slug: string, files: File[], options: Record<string, unknown> = {}) =>
  ARCHIVE_ENGINES[slug]({ text: "", options, files } as never);
const zipBytes = async (extra?: (z: JSZip) => void) => {
  const z = new JSZip();
  z.file("a.txt", "hello");
  z.file("d/b.csv", "x,y\n1,2");
  extra?.(z);
  return new Uint8Array(await z.generateAsync({ type: "uint8array" }));
};

afterEach(() => setLang("en"));

describe("Khmer File & Archive reports", () => {
  it("zip-inspector: Khmer keys and verdict in km, English unchanged", async () => {
    const zb = await zipBytes();
    setLang("en");
    const en = (await go("zip-inspector", [f("t.zip", zb)])) as TextOut;
    expect(en.text).toContain('"verdict": "Safe to extract"');
    expect(en.text).toContain('"type": "folder"');
    expect(en.text).not.toMatch(KHMER);
    setLang("km");
    const km = (await go("zip-inspector", [f("t.zip", zb)])) as TextOut;
    expect(km.text).toMatch(KHMER);
    expect(km.text).not.toContain('"verdict"');
    expect(km.text).not.toContain("Safe to extract");
    expect(km.text).toContain("t.zip");
    expect(km.text).toContain("a.txt");
    expect(km.text).toContain("3610a686");
    expect(JSON.parse(km.text)["សេចក្តីសន្និដ្ឋាន"]).toBe("សុវត្ថិភាពក្នុងការពន្លាត");
    expect(JSON.stringify(km.meta)).not.toContain('"safe"');
  });

  it("zip-inspector: unsafe entry problem is Khmer and keeps the name", async () => {
    const zb = await zipBytes((z) => z.file("../evil.txt", "x"));
    setLang("km");
    const km = (await go("zip-inspector", [f("bad.zip", zb)])) as TextOut;
    expect(km.text).toContain("កុំពន្លាត");
    expect(km.text).not.toContain("Do not extract");
    expect(km.text).not.toMatch(/parent directory|traversal/);
  });

  it("file-checksum-verifier: verdict sentences are Khmer, hash kept", async () => {
    const sha = "8f434346648f6b96df89dda901c5176b10a6d83961dd3c1ac88b59b2dc327aa4";
    setLang("en");
    const en = (await go("file-checksum-verifier", [f("a.txt", "hi")], { expected: sha })) as TextOut;
    expect(en.text).toContain("MATCH: this file is exactly the one the SHA-256 checksum was made from.");
    setLang("km");
    const ok = (await go("file-checksum-verifier", [f("a.txt", "hi")], { expected: sha })) as TextOut;
    expect(ok.text).toMatch(KHMER);
    expect(ok.text).not.toMatch(/MATCH|verdict|expected/);
    expect(ok.text).toContain(sha);
    const bad = (await go("file-checksum-verifier", [f("a.txt", "hi")], { expected: "0".repeat(64) })) as TextOut;
    expect(bad.text).not.toContain("Do not trust it");
    expect(bad.text).toContain("កុំទុកចិត្តវា");
  });

  it("create-zip, csv-to-excel, excel-to-csv, hash: summaries and notes are Khmer", async () => {
    setLang("en");
    const enZip = (await go("create-zip-archive", [f("a.txt", "hi")])) as FileOut;
    expect(enZip.summary?.note).toBe("File dates are not stored, so the same files always give the same ZIP.");
    expect(Object.keys(enZip.summary ?? {})).toContain("sizeAfter");
    setLang("km");
    const zip = (await go("create-zip-archive", [f("a.txt", "hi")])) as FileOut;
    expect(zip.filename).toBe("archive.zip");
    expect(JSON.stringify(zip.summary)).toMatch(KHMER);
    expect(JSON.stringify(zip.summary)).not.toMatch(/File dates|sizeAfter|"files"/);
    const xl = (await go("csv-to-excel", [f("a.csv", "a,b\n1,2")])) as FileOut;
    expect(JSON.stringify(xl.summary)).not.toMatch(/"rows"|"columns"|"delimiter"|comma/);
    const wb = new ExcelJS.Workbook();
    wb.addWorksheet("S").addRow(["a", "b"]);
    const csv = (await go("excel-to-csv", [f("a.xlsx", new Uint8Array(await wb.xlsx.writeBuffer()))])) as TextOut;
    expect(csv.text).toContain("a,b");
    expect(JSON.stringify(csv.meta)).not.toContain('"sheet"');
    const all = (await go("file-hash-generator", [f("a.txt", "hi")], { algorithm: "all" })) as TextOut;
    expect(all.text).toContain("(2 បៃ)");
    expect(all.text).not.toContain(" bytes)");
  });

  it("upload errors use a Khmer file label", async () => {
    setLang("km");
    await expect(go("extract-zip-archive", [])).rejects.toThrow(/ឯកសារ ZIP/);
    setLang("en");
    await expect(go("extract-zip-archive", [])).rejects.toThrow(/ZIP file/);
  });
});
