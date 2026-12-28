/* Independent known-answer correctness tests for all 6 curated Data & CSV engines. */
import JSZip from "jszip";
import { describe, expect, it } from "vitest";
import { CSV_ENGINES } from "../index";
import { FileOut, TextOut } from "../../shared/report";

const csvFile = (content: string, name = "data.csv") => new File([content], name, { type: "text/csv" });

describe("Data & CSV engines correctness", () => {
  it("clean-csv-data trims, collapses spaces, removes invisible chars, normalizes null tokens and drops empties", async () => {
    const raw = [
      "id,name,emptyCol,note",
      '1,"  Sok   Dara\u200b ",,N/A',
      ",,,",
      "2,Chan  Nary,,-",
    ].join("\n");

    const res = await CSV_ENGINES["clean-csv-data"]({
      text: "",
      options: {
        header: true,
        trim: true,
        collapse: true,
        removeInvisible: true,
        removeEmptyRows: true,
        removeEmptyColumns: true,
        nullTokens: "N/A, -",
        bom: false,
      },
      files: [csvFile(raw)],
    });
    expect(res).toBeInstanceOf(TextOut);
    const out = res as TextOut;
    expect(out.text).toBe("id,name\n1,Sok Dara\n2,Chan Nary\n");
    expect(out.meta.rowsRemoved).toBe(1);
    expect(out.meta.columnsRemoved).toBe(2);
  });

  it("deduplicate-csv-rows keeps first or last row by selected key column", async () => {
    const raw = "id,email,score\n1,a@ex.com,10\n2,b@ex.com,20\n3,A@EX.COM,30\n";

    const first = (await CSV_ENGINES["deduplicate-csv-rows"]({
      text: "",
      options: { columns: "email", keep: "first", caseSensitive: false, bom: false },
      files: [csvFile(raw)],
    })) as TextOut;
    expect(first.text).toBe("id,email,score\n1,a@ex.com,10\n2,b@ex.com,20\n");
    expect(first.meta.rowsRemoved).toBe(1);

    const last = (await CSV_ENGINES["deduplicate-csv-rows"]({
      text: "",
      options: { columns: "email", keep: "last", caseSensitive: false, bom: false },
      files: [csvFile(raw)],
    })) as TextOut;
    expect(last.text).toBe("id,email,score\n2,b@ex.com,20\n3,A@EX.COM,30\n");
  });

  it("filter-csv-rows supports numeric between and remove action", async () => {
    const raw = "name,age\nA,18\nB,25\nC,40\nD,65\n";

    const between = (await CSV_ENGINES["filter-csv-rows"]({
      text: "",
      options: { action: "keep", column: "age", operator: "between", value: "20", valueTo: "45", bom: false },
      files: [csvFile(raw)],
    })) as TextOut;
    expect(between.text).toBe("name,age\nB,25\nC,40\n");
    expect(between.meta.rowsKept).toBe(2);
    expect(between.meta.rowsBefore).toBe(4);

    const removed = (await CSV_ENGINES["filter-csv-rows"]({
      text: "",
      options: { action: "remove", column: "age", operator: "gte", value: "40", bom: false },
      files: [csvFile(raw)],
    })) as TextOut;
    expect(removed.text).toBe("name,age\nA,18\nB,25\n");
  });

  it("sort-csv-rows sorts numerically descending with blank values placed last", async () => {
    const raw = "name,score\nA,9\nB,\nC,100\nD,20\n";

    const sorted = (await CSV_ENGINES["sort-csv-rows"]({
      text: "",
      options: { column: "score", order: "desc", type: "number", bom: false },
      files: [csvFile(raw)],
    })) as TextOut;
    expect(sorted.text).toBe("name,score\nC,100\nD,20\nA,9\nB,\n");
  });

  it("split-csv-file splits by row count and by column value into a ZIP archive", async () => {
    const raw = "id,city\n1,Phnom Penh\n2,Siem Reap\n3,Phnom Penh\n4,Kampot\n";

    const byRows = (await CSV_ENGINES["split-csv-file"]({
      text: "",
      options: { mode: "rows", rowsPerFile: 2, repeatHeader: true, bom: false },
      files: [csvFile(raw)],
    })) as FileOut;
    const rowsZip = await JSZip.loadAsync(await byRows.blob.arrayBuffer());
    expect(Object.keys(rowsZip.files).sort()).toEqual(["part-001.csv", "part-002.csv"]);
    expect(await rowsZip.file("part-001.csv")!.async("text")).toBe("id,city\n1,Phnom Penh\n2,Siem Reap\n");
    expect(await rowsZip.file("part-002.csv")!.async("text")).toBe("id,city\n3,Phnom Penh\n4,Kampot\n");

    const byCol = (await CSV_ENGINES["split-csv-file"]({
      text: "",
      options: { mode: "column", column: "city", repeatHeader: true, bom: false },
      files: [csvFile(raw)],
    })) as FileOut;
    const colZip = await JSZip.loadAsync(await byCol.blob.arrayBuffer());
    expect(Object.keys(colZip.files).sort()).toEqual(["Kampot.csv", "Phnom_Penh.csv", "Siem_Reap.csv"]);
    expect(await colZip.file("Phnom_Penh.csv")!.async("text")).toBe("id,city\n1,Phnom Penh\n3,Phnom Penh\n");
  });

  it("csv-to-sql-inserts quotes identifiers per dialect, writes NULLs and escapes single quotes", async () => {
    const raw = "id,name,note\n1,O'Brien,\n2,Sok,ok\n";

    const pg = (await CSV_ENGINES["csv-to-sql-inserts"]({
      text: "",
      options: { tableName: "users", dialect: "postgres", createTable: true, nullEmpty: true, batchSize: 10 },
      files: [csvFile(raw)],
    })) as TextOut;
    expect(pg.text).toContain('CREATE TABLE "users"');
    expect(pg.text).toContain('INSERT INTO "users" ("id", "name", "note") VALUES');
    expect(pg.text).toContain("(1, 'O''Brien', NULL)");
    expect(pg.text).toContain("(2, 'Sok', 'ok')");

    const mysql = (await CSV_ENGINES["csv-to-sql-inserts"]({
      text: "",
      options: { tableName: "users", dialect: "mysql", createTable: false, nullEmpty: true, batchSize: 10 },
      files: [csvFile(raw)],
    })) as TextOut;
    expect(mysql.text).not.toContain("CREATE TABLE");
    expect(mysql.text).toContain("INSERT INTO `users` (`id`, `name`, `note`) VALUES");
  });
});
