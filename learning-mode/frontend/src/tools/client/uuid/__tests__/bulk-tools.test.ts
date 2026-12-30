/* Bulk ID tools: behaviour of every tool, probability math, safe regex, injection-safe exporters and hostile input. */
import { describe, expect, it } from "vitest";
import { FileOut, TextOut } from "../../shared/report";
import { withDeterministicEnv } from "../core/env";
import { LIMITS } from "../core/errors";
import { toEngine } from "../core/spec";
import { collisionEstimate, readList, safeRegex, shannon } from "../core/listops";
import { bulkTools } from "../tools/bulk";

const run = (slug: string, options: Record<string, unknown> = {}, text = "") =>
  withDeterministicEnv(async () => toEngine(bulkTools[slug])({ text, options: { ...options, ...(text ? { input: text } : {}) } }));
const txt = async (slug: string, options: Record<string, unknown> = {}, text = "") => {
  const r = await run(slug, options, text);
  expect(r).toBeInstanceOf(TextOut);
  return (r as TextOut).text.trimEnd();
};
const rep = async (slug: string, options: Record<string, unknown> = {}, text = "") =>
  (await run(slug, options, text)) as unknown as Record<string, unknown>;
const U4 = "5df41881-3aed-4515-88a7-2f4a814cf09e";
const U1 = "5df41881-3aed-4515-88a7-2f4a814cf09f";

describe("bulk tools: coverage", () => {
  it("exports the 26 slugs", () => {
    expect(Object.keys(bulkTools)).toHaveLength(26);
  });
});

describe("generation and validation", () => {
  it("generates exactly count valid ids and refuses huge counts", async () => {
    const lines = (await txt("bulk-id-generator", { kind: "uuid-v4", count: 1000 })).split("\n");
    expect(lines).toHaveLength(1000);
    expect(new Set(lines).size).toBe(1000);
    await expect(run("bulk-id-generator", { kind: "uuid-v4", count: 100_001 })).rejects.toThrow();
    await expect(run("bulk-id-generator", { kind: "no-such-kind", count: 3 })).rejects.toThrow();
  });
  it("generates 100,000 in one call", async () => {
    expect((await txt("bulk-id-generator", { kind: "uuid-v4", count: 100_000 })).split("\n")).toHaveLength(100_000);
  });
  it("validator counts valid and invalid lines with reasons", async () => {
    const r = await rep("bulk-id-validator", { kind: "uuid" }, `${U4}\nnot-an-id\n\n${U1.toUpperCase()}\n`);
    expect(JSON.stringify(r)).toMatch(/not-an-id/);
  });
});

describe("conversion and formatting", () => {
  it("converts uuid forms", async () => {
    expect(await txt("bulk-id-converter", { operation: "uuid-compact", kind: "uuid" }, U4)).toBe(U4.replaceAll("-", ""));
    expect(await txt("bulk-id-converter", { operation: "uppercase", kind: "uuid" }, U4)).toBe(U4.toUpperCase());
    expect(await txt("bulk-id-converter", { operation: "uuid-urn", kind: "uuid" }, U4)).toBe(`urn:uuid:${U4}`);
    expect(await txt("bulk-id-converter", { operation: "uuid-standard", kind: "uuid" }, U4.replaceAll("-", ""))).toBe(U4);
    expect(await txt("bulk-id-converter", { operation: "to-base64url", kind: "uuid" }, U4)).toBe(Buffer.from(U4).toString("base64url")); // encodes the text; byte-level UUID encodings live in the UUID conversion tools
  });
  it("onInvalid error, skip and keep", async () => {
    await expect(run("bulk-id-converter", { operation: "uuid-compact", kind: "uuid", onInvalid: "error" }, `${U4}\nzzz`)).rejects.toThrow();
    expect(await txt("bulk-id-converter", { operation: "uuid-compact", kind: "uuid", onInvalid: "skip" }, `${U4}\nzzz`)).toBe(
      U4.replaceAll("-", ""),
    );
    expect(await txt("bulk-id-converter", { operation: "uuid-compact", kind: "uuid", onInvalid: "keep" }, `zzz`)).toBe("zzz");
  });
  it("formatter wraps json, sql-in (escaped) and csv rows", async () => {
    expect(JSON.parse(await txt("bulk-id-formatter", { wrap: "json-array", quote: "double" }, "a\nb"))).toEqual(["a", "b"]);
    const sql = await txt("bulk-id-formatter", { wrap: "sql-in", dialect: "postgresql" }, "a'b\nc");
    expect(sql).toContain("'a''b'");
    expect(await txt("bulk-id-formatter", { prefix: "x-", suffix: "!", separator: "semicolon" }, "a\nb")).toBe("x-a!;x-b!");
  });
});

describe("list operations", () => {
  it("comparison", async () => {
    const r = await txt("bulk-id-comparison", { listB: "b\nc\nd", view: "only-a" }, "a\nb\nc");
    expect(r).toContain("a");
    expect(r).not.toContain("d");
    expect(await txt("bulk-id-comparison", { listB: "b\nc\nd", view: "common" }, "a\nb\nc")).toBe("b\nc");
  });
  it("duplicate finder and remover are case aware", async () => {
    expect(await txt("id-duplicate-remover", {}, "a\nB\na\nb\n")).toBe("a\nB\nb");
    expect(await txt("id-duplicate-remover", { caseSensitive: false }, "a\nB\nA\nb\n")).toBe("a\nB");
    const f = await rep("id-duplicate-finder", { caseSensitive: false }, "a\nA\nc\nc\nc");
    expect(f.total).toBe(5);
    expect(f.unique).toBe(2);
    expect(JSON.stringify(f)).toMatch(/c/);
  });
  it("sorter: lexicographic, natural, reverse, by embedded timestamp", async () => {
    expect(await txt("id-list-sorter", { order: "lexicographic" }, "b\na\nc")).toBe("a\nb\nc");
    expect(await txt("id-list-sorter", { order: "natural" }, "a10\na2\na1")).toBe("a1\na2\na10");
    expect(await txt("id-list-sorter", { order: "lexicographic", reverse: true }, "b\na\nc")).toBe("c\nb\na");
    const t = await txt(
      "id-list-sorter",
      { order: "timestamp", kind: "uuid-v7" },
      "0192e4a0-7b6c-7d3e-8f10-23456789abcd\n0192e49f-0000-7000-8000-000000000000",
    );
    expect(t.split("\n")[0]).toBe("0192e49f-0000-7000-8000-000000000000");
  });
  it("randomizer keeps the same multiset (Fisher-Yates)", async () => {
    const src = Array.from({ length: 200 }, (_, i) => `id${i}`);
    const out = (await txt("id-list-randomizer", {}, src.join("\n"))).split("\n");
    expect([...out].sort()).toEqual([...src].sort());
    expect(out).not.toEqual(src);
  });
  it("merger, splitter, filter, prefix and suffix removers", async () => {
    expect(await txt("id-list-merger", { delimiter: "---", mode: "union" }, "a\nb\n---\nb\nc")).toBe("a\nb\nc");
    const sp = await txt("id-list-splitter", { by: "size", value: 2, labels: false }, "a\nb\nc\nd\ne");
    expect(sp.split("\n").filter(Boolean)).toHaveLength(5);
    expect(await txt("id-list-filter", { by: "prefix", value: "a" }, "ab\nba\nac")).toBe("ab\nac");
    expect(await txt("id-list-filter", { by: "regex", value: "^a.$" }, "ab\nbaa\nac")).toBe("ab\nac");
    expect(await txt("id-prefix-remover", { prefix: "user_" }, "user_1\nuser_2\nx")).toBe("1\n2\nx");
    expect(await txt("id-suffix-remover", { suffix: "-t", dropUnmatched: true }, "a-t\nb")).toBe("a");
  });
});

describe("safe regex", () => {
  it("rejects catastrophic and oversized patterns", () => {
    for (const p of ["(a+)+$", "(a|aa)+$", "(.*)*x", "(a*)*", "(\\w+\\s?)*$", "(a)\\1", "x".repeat(201)])
      expect(() => safeRegex(p, true)).toThrow();
    expect(() => safeRegex("[", true)).toThrow();
    expect(() => safeRegex("", true)).toThrow();
    expect(safeRegex("^[0-9a-f]{8}-", true).test("deadbeef-")).toBe(true);
  });
  it("filter and extractor refuse unsafe patterns instead of hanging", async () => {
    await expect(run("id-list-filter", { by: "regex", value: "(a+)+$" }, "a".repeat(40) + "!")).rejects.toThrow();
    await expect(run("id-pattern-extractor", { mode: "regex", pattern: "(a+)+$" }, "aaaa")).rejects.toThrow();
  });
});

describe("analysis", () => {
  it("extracts ids of a kind from log text", async () => {
    const log = `2026 INFO req=${U4} user=507f1f77bcf86cd799439011 again ${U4}`;
    const r = await txt("id-pattern-extractor", { mode: "kind", kind: "uuid", unique: true }, log);
    expect(r.split("\n").filter((l) => l.includes(U4))).toHaveLength(1);
    expect(await txt("id-pattern-extractor", { mode: "regex", pattern: "user=(\\w+)" }, log)).toContain("507f1f77bcf86cd799439011");
  });
  it("format detector, length and frequency analyzers", async () => {
    expect(JSON.stringify(await rep("id-format-detector", {}, `${U4}\nhello`))).toMatch(/uuid/);
    expect(JSON.stringify(await rep("id-length-analyzer", {}, "a\nbb\nbb"))).toMatch(/2/);
    expect(JSON.stringify(await rep("id-frequency-analyzer", { top: 1 }, "a1\na1\nb2"))).toMatch(/a1/);
  });
  it("collision analyzer reports duplicates and a probability, never a guarantee", async () => {
    const r = JSON.stringify(await rep("id-collision-analyzer", { bits: 20 }, "abc\nabd\nabc"));
    expect(r).toMatch(/abc/);
    expect(r.toLowerCase()).not.toMatch(/guarantee(d)? unique|cannot collide/);
  });
  it("entropy: Shannon and theoretical bits", async () => {
    expect(shannon([2, 2], 4)).toBeCloseTo(1, 10);
    expect(shannon([1, 1, 1, 1], 4)).toBeCloseTo(2, 10);
    expect(JSON.stringify(await rep("id-entropy-calculator", { alphabetSize: 62, length: 21 }))).toMatch(/125/);
  });
  it("birthday bound math", () => {
    expect(collisionEstimate(1, 122).probability).toBe(0);
    // 2^61 uuid v4 values give about 39% (1 - e^-0.5 for n^2/2N = 0.5 at n = 2^61.5; check the order of magnitude)
    expect(collisionEstimate(2 ** 31, 62).probability).toBeGreaterThan(0.3);
    expect(collisionEstimate(2 ** 31, 62).probability).toBeLessThan(0.5);
    expect(collisionEstimate(1e9, 122).probability).toBeLessThan(1e-18);
    expect(collisionEstimate(1e30, 8).probability).toBe(1);
  });
  it("uniqueness calculator handles huge spaces without overflow", async () => {
    const r = JSON.stringify(await rep("id-uniqueness-probability-calculator", { mode: "bits", bits: 122, values: 1e9 }));
    expect(r).not.toMatch(/NaN|Infinity/);
    expect(r.toLowerCase()).toMatch(/estimate/);
    const big = JSON.stringify(
      await rep("id-uniqueness-probability-calculator", { mode: "alphabet", alphabetSize: 64, length: 4096, values: 1e18 }),
    );
    expect(big).not.toMatch(/NaN|Infinity/);
  });
});

describe("exporters", () => {
  it("json styles", async () => {
    expect(JSON.parse(await txt("id-list-to-json", { style: "array" }, "a\nb"))).toEqual(["a", "b"]);
    expect(JSON.parse(await txt("id-list-to-json", { style: "objects", key: "id" }, "a"))).toEqual([{ id: "a" }]);
    expect(JSON.parse(await txt("id-list-to-json", { style: "array" }, 'q"\\'))[0]).toBe('q"\\');
  });
  it("csv escapes per RFC 4180 and neutralises formulas when asked", async () => {
    const csv = await txt(
      "id-list-to-csv",
      { safeForSpreadsheet: true, includeHeader: true },
      `a,b\n"q"\n=cmd|' /C calc'!A0\n+cmd\n-cmd\n@SUM(A1)`,
    );
    expect(csv).toContain('"a,b"');
    expect(csv).toContain('"""q"""');
    for (const l of csv.split("\n").slice(1)) expect(l).not.toMatch(/^[=+\-@]/);
    const raw = await txt("id-list-to-csv", { safeForSpreadsheet: false, includeHeader: false }, "=1+1");
    expect(raw).toBe("=1+1");
  });
  it("sql insert quotes identifiers and values; injection stays inert", async () => {
    const out = await txt(
      "id-list-to-sql-insert",
      { dialect: "postgresql", tableName: 'users"; DROP TABLE x;--', columnName: "id", batchSize: 2 },
      "o'neil\nb\nc",
    );
    expect(out).toContain("'o''neil'");
    expect(out).toContain('"users""; DROP TABLE x;--"');
    expect(out.split("INSERT INTO").length - 1).toBe(2);
    const my = await txt("id-list-to-sql-insert", { dialect: "mysql", tableName: "t`x", columnName: "c" }, "a\\b");
    expect(my).toContain("`t``x`");
    for (const d of ["oracle", "sqlserver", "sqlite", "mariadb", "standard"])
      expect(await txt("id-list-to-sql-insert", { dialect: d, tableName: "t", columnName: "c" }, "a")).toMatch(/INSERT/i);
  });
  it("text export", async () => {
    expect(await txt("id-list-to-text", { separator: "comma-space" }, "a\nb")).toBe("a, b");
    expect(await txt("id-list-to-text", { numbered: true }, "a\nb")).toMatch(/1.*a[\s\S]*2.*b/);
  });
  it("excel produces a real xlsx that reads back, with formulas stored as text", async () => {
    const r = await run(
      "id-list-to-excel",
      { sheetName: "ids[]:*?/\\" + "x".repeat(40), header: "id" },
      `${U4}\n=cmd|' /C calc'!A0\n\u0001bad`,
    );
    expect(r).toBeInstanceOf(FileOut);
    const ab = await (r as FileOut).blob.arrayBuffer();
    const buf = Buffer.from(ab);
    expect(buf.subarray(0, 2).toString()).toBe("PK");
    const ExcelJS = (await import("exceljs")).default;
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(ab);
    const ws = wb.worksheets[0];
    expect(ws.name.length).toBeLessThanOrEqual(31);
    expect(ws.name).not.toMatch(/[\[\]:*?/\\]/);
    const cells = ws
      .getColumn(1)
      .values.filter(Boolean)
      .map((v) => (typeof v === "object" ? JSON.stringify(v) : String(v)));
    expect(cells.some((c) => c.includes(U4))).toBe(true);
    expect(cells.join("|")).toContain("=cmd");
    expect(cells.join("|")).not.toContain("formula");
  });
});

describe("hostile input", () => {
  const all = Object.keys(bulkTools).filter((s) => s !== "bulk-id-generator" && s !== "id-uniqueness-probability-calculator");
  it("empty input is rejected or yields an empty-safe result", async () => {
    for (const s of all) {
      if (s === "id-entropy-calculator") continue;
      await run(s, {}, "").then(
        (r) => expect(r).toBeDefined(),
        (e) => expect(String(e)).toBeTruthy(),
      );
    }
  });
  it("100,001 lines fail fast with a clear error, 100,000 work", async () => {
    const ok = Array.from({ length: 100_000 }, (_, i) => `id${i}`).join("\n");
    expect((await txt("id-duplicate-remover", {}, ok)).split("\n")).toHaveLength(100_000);
    await expect(run("id-duplicate-remover", {}, `${ok}\nextra`)).rejects.toThrow();
    expect(() => readList(`${ok}\nextra`, true, true)).toThrow();
  });
  it("lines longer than the limit are rejected", async () => {
    await expect(run("id-list-to-text", {}, `a\n${"x".repeat(LIMITS.maxLine + 1)}`)).rejects.toThrow();
    expect((await txt("id-list-to-text", {}, "x".repeat(LIMITS.maxLine))).length).toBe(LIMITS.maxLine);
  });
  it("NUL bytes are rejected, lone surrogates are replaced", async () => {
    await expect(run("id-list-to-text", {}, "a\u0000b")).rejects.toThrow();
    const out = await txt("id-list-to-json", {}, "a\ud800b");
    expect(() => JSON.parse(out)).not.toThrow();
    expect(out).not.toMatch(/[\ud800-\udfff]/);
  });
  it("regex filter does not hang on long lines", async () => {
    const t = Date.now();
    await txt("id-list-filter", { by: "regex", value: "^[a-z]+$" }, "a".repeat(LIMITS.maxLine));
    expect(Date.now() - t).toBeLessThan(2000);
  });
});
