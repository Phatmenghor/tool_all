/* Data & CSV tools against hand-worked tables, python's csv module and sqlite3. */
import { File as NodeFile } from "node:buffer";
import { describe, expect } from "vitest";
import { kat, run, sh } from "../../dev/__tests__/w4-harness";

const C = "data-csv-tools" as const;
const text = (r: any) => (typeof r === "string" ? r : r);
const csvFile = (s: string) => [new NodeFile([s], "a.csv", { type: "text/csv" }) as unknown as File];
const R = async (slug: string, input: string, extra: Record<string, unknown> = {}) => {
  const r = await run(C, slug, { bom: false, ...extra }, undefined, csvFile(input));
  if (typeof r === "string") return text(r);
  return await new Promise<string>((ok) => {
    const f = new FileReader();
    f.onload = () => ok(f.result as string);
    f.readAsText(r.blob);
  });
};
/** RFC 4180 parse by python's csv module. */
const py = (s: string, delim = ",") =>
  JSON.parse(
    sh({ "a.csv": s }, "python3", [
      "-I",
      "-c",
      `import csv,json;print(json.dumps(list(csv.reader(open('a.csv',newline='',encoding='utf-8-sig'),delimiter=${JSON.stringify(delim)}))))`,
    ]),
  );

describe("data & csv", () => {
  kat(C, "clean-csv-data", "python csv + hand cleaning", async () => {
    const out = await R("clean-csv-data", 'a, b ,c\n  x   y ,"q,""r""",\n,,\n2,\u200bz,=1\n');
    expect(py(out)).toEqual([
      ["a", "b", "c"],
      ["x y", 'q,"r"', ""],
      ["2", "z", "'=1"],
    ]);
  });
  kat(C, "deduplicate-csv-rows", "hand dedup", async () => {
    const src = "id,name\n1,A\n2,b\n1, a \n2,B\n3,c\n";
    expect(py(await R("deduplicate-csv-rows", src))).toEqual([
      ["id", "name"],
      ["1", "A"],
      ["2", "b"],
      ["3", "c"],
    ]);
    expect(py(await R("deduplicate-csv-rows", src, { keep: "last", columns: "id" }))).toEqual([
      ["id", "name"],
      ["1", " a "],
      ["2", "B"],
      ["3", "c"],
    ]);
    expect(py(await R("deduplicate-csv-rows", src, { caseSensitive: true, trimSpaces: false }))).toHaveLength(6);
  });
  kat(C, "filter-csv-rows", "native Array.filter", async () => {
    const rows = [
      ["apple", "5", "x"],
      ["Banana", "12", ""],
      ["cherry", "7", "y"],
      ["date", "100", "x"],
    ];
    const src = "name,n,t\n" + rows.map((r) => r.join(",")).join("\n") + "\n";
    const cases: [Record<string, unknown>, (r: string[]) => boolean][] = [
      [{ column: "n", operator: "gt", value: "7" }, (r) => +r[1] > 7],
      [{ column: "n", operator: "between", value: "5", valueTo: "12" }, (r) => +r[1] >= 5 && +r[1] <= 12],
      [{ column: "name", operator: "equals", value: "banana" }, (r) => r[0].toLowerCase() === "banana"],
      [{ column: "t", operator: "empty" }, (r) => !r[2]],
      [{ column: "name", operator: "regex", value: "^[bc]" }, (r) => /^[bc]/i.test(r[0])],
      [
        { column: "t", operator: "equals", value: "x", column2: "n", operator2: "lt", value2: "50", match: "all" },
        (r) => r[2] === "x" && +r[1] < 50,
      ],
      [
        { column: "t", operator: "equals", value: "y", column2: "n", operator2: "gte", value2: "100", match: "any" },
        (r) => r[2] === "y" || +r[1] >= 100,
      ],
    ];
    for (const [opts, pred] of cases) {
      expect(py(await R("filter-csv-rows", src, opts)), JSON.stringify(opts)).toEqual([["name", "n", "t"], ...rows.filter(pred)]);
      expect(py(await R("filter-csv-rows", src, { ...opts, action: "remove" }))).toEqual([
        ["name", "n", "t"],
        ...rows.filter((r) => !pred(r)),
      ]);
    }
  });
  kat(C, "sort-csv-rows", "hand order", async () => {
    const src = "n,d\n10,2024-02-01\n9,2023-12-31\n-1.5,2024-01-15\n";
    expect(
      py(await R("sort-csv-rows", src, { column: "n" }))
        .slice(1)
        .map((r: string[]) => r[0]),
    ).toEqual(["-1.5", "9", "10"]);
    expect(
      py(await R("sort-csv-rows", src, { column: "n", type: "text", order: "desc" }))
        .slice(1)
        .map((r: string[]) => r[0]),
    ).toEqual(["9", "10", "-1.5"]);
    expect(
      py(await R("sort-csv-rows", src, { column: "d", type: "date" }))
        .slice(1)
        .map((r: string[]) => r[0]),
    ).toEqual(["9", "-1.5", "10"]);
  });
  kat(C, "split-csv-file", "rows re-join to the input", async () => {
    const rows = Array.from({ length: 7 }, (_, i) => [String(i), i % 2 ? "a" : "b"]);
    const src = "id,g\n" + rows.map((r) => r.join(",")).join("\n") + "\n";
    const { default: JSZip } = await import("jszip");
    for (const [opts, sizes] of [
      [{ mode: "rows", rowsPerFile: 3 }, [3, 3, 1]],
      [{ mode: "parts", parts: 2 }, [4, 3]],
      [{ mode: "column", column: "g" }, [3, 4]],
    ] as const) {
      const file = await run(C, "split-csv-file", { bom: false, ...opts }, undefined, csvFile(src));
      const bytes = await new Promise<ArrayBuffer>((ok) => {
        const r = new FileReader();
        r.onload = () => ok(r.result as ArrayBuffer);
        r.readAsArrayBuffer(file.blob);
      });
      const zip = await JSZip.loadAsync(bytes);
      const parts = await Promise.all(
        Object.keys(zip.files)
          .sort()
          .map(async (n) => py(await zip.file(n)!.async("string"))),
      );
      for (const p of parts) expect(p[0]).toEqual(["id", "g"]);
      expect(parts.map((p) => p.length - 1)).toEqual(sizes);
      expect(parts.flatMap((p) => p.slice(1)).sort()).toEqual([...rows].sort());
    }
  });
  kat(C, "csv-to-sql-inserts", "executed in sqlite3", async () => {
    const src = 'id,name,note\n1,O\'Brien,\n2,"a;b,""c""",x\n';
    for (const dialect of ["sqlite", "standard", "postgres"]) {
      const out = await R("csv-to-sql-inserts", src, { dialect, tableName: "t" });
      const got = JSON.parse(
        sh({ "a.sql": `${out}\nSELECT id,name,note FROM t ORDER BY id;\n` }, "sh", ["-c", "sqlite3 -json :memory: < a.sql"]),
      );
      expect(
        got.map((r: any) => [String(r.id), r.name, r.note]),
        dialect,
      ).toEqual([
        ["1", "O'Brien", null],
        ["2", 'a;b,"c"', "x"],
      ]);
    }
  });
});
