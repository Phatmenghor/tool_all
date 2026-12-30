/* 8 Excel Workbook Tools (port of office_excel.py). */
import ExcelJS from "exceljs";
import { styleTableSheet } from "@/lib/excel-style";
import { strToU8 } from "fflate";
import { FileOut, TextOut } from "../shared/report";
import { xErr } from "../shared/xkit";
import { khOffice, pageLang } from "./kh";
import {
  XLSX_MIME,
  asciiSafe,
  buildZipMap,
  escXml,
  needInputs,
  openOfficeZip,
  readCoreProps,
  stemOf,
  uniqueName,
  type OfficeHandler,
} from "./common";
import { runtimeT } from "@/i18n/runtime";

type Book = Array<{ title: string; state: string; rows: unknown[][] }>;

function colLetter(n: number): string {
  let s = "";
  let x = n;
  while (x > 0) {
    const r = (x - 1) % 26;
    s = String.fromCharCode(65 + r) + s;
    x = Math.floor((x - 1) / 26);
  }
  return s || "A";
}

function colLettersToIdx(s: string): number {
  let n = 0;
  for (const ch of s.toUpperCase()) n = n * 26 + (ch.charCodeAt(0) - 64);
  return n - 1;
}

function cellVal(raw: unknown): unknown {
  if (raw === null || raw === undefined) return null;
  if (typeof raw === "object") {
    if (raw instanceof Date) return raw.toISOString().slice(0, 10);
    const o = raw as Record<string, unknown>;
    if ("formula" in o) return "result" in o && o.result !== undefined ? o.result : null;
    if ("richText" in o && Array.isArray(o.richText)) return o.richText.map((x: { text?: string }) => x.text ?? "").join("");
    if ("text" in o) return String(o.text ?? "");
    if ("error" in o) return String(o.error);
  }
  return raw;
}

function cellText(v: unknown): string {
  if (v === null || v === undefined) return "";
  if (typeof v === "boolean") return v ? "TRUE" : "FALSE";
  if (typeof v === "number") return Number.isInteger(v) ? String(v) : String(v);
  return String(v);
}

async function readBook(data: Uint8Array, name = "workbook.xlsx"): Promise<Book> {
  await openOfficeZip(data, "xlsx");
  const wb = new ExcelJS.Workbook();
  try {
    await wb.xlsx.load(data.slice().buffer);
  } catch {
    throw xErr("XLSX_INVALID", runtimeT("engineErrors.office.theWorkbookCouldNotBe", { name }));
  }
  return wb.worksheets.map((ws) => {
    const rows: unknown[][] = [];
    ws.eachRow({ includeEmpty: false }, (row, rowNumber) => {
      while (rows.length < rowNumber - 1) rows.push([]);
      const vals = Array.isArray(row.values) ? row.values.slice(1) : [];
      rows.push(vals.map(cellVal));
    });
    return { title: ws.name, state: ws.state ?? "visible", rows };
  });
}

async function writeBook(sheets: Array<{ title: string; rows: unknown[][] }>, header = false, freeze = false): Promise<Uint8Array> {
  const wb = new ExcelJS.Workbook();
  const usedNames = new Set<string>();
  for (const sh of sheets) {
    let name = (sh.title || "Sheet").slice(0, 31) || "Sheet";
    while (usedNames.has(name.toLowerCase())) name = `${name.slice(0, 27)}_${usedNames.size}`;
    usedNames.add(name.toLowerCase());
    const ws = wb.addWorksheet(name, freeze ? { views: [{ state: "frozen", ySplit: 1 }] } : undefined);
    sh.rows.forEach((r) => ws.addRow(r));
    // sheets with a header row get the shared table look; plain sheets keep the user's data as is
    if (header && sh.rows.length > 0) {
      styleTableSheet(ws);
      if (!freeze) ws.views = [];
    }
  }
  const buf = await wb.xlsx.writeBuffer();
  return new Uint8Array(buf);
}

function pickSheets(book: Book, p: Record<string, unknown>, defaultAll = false): number[] {
  if (Boolean(p.allSheets ?? defaultAll)) return book.map((_, i) => i);
  const spec = String(p.sheet ?? "").trim();
  if (!spec) return [0];
  if (/^\d+$/.test(spec)) {
    const idx = Number(spec) - 1;
    if (idx < 0 || idx >= book.length) throw xErr("SHEET_NOT_FOUND", runtimeT("engineErrors.office.thereIsNoSheet", { spec }));
    return [idx];
  }
  const idx = book.findIndex((s) => s.title.toLowerCase() === spec.toLowerCase());
  if (idx < 0) throw xErr("SHEET_NOT_FOUND", runtimeT("engineErrors.office.sheetWasNotFound", { spec }));
  return [idx];
}

function headerNames(rows: unknown[][], header: boolean): { names: string[]; body: unknown[][] } {
  const ncols = Math.max(0, ...rows.map((r) => r.length));
  if (header && rows.length) {
    const first = Array.from({ length: ncols }, (_, i) => cellText(rows[0][i]));
    return { names: first.map((c, i) => c || colLetter(i + 1)), body: rows.slice(1) };
  }
  return { names: Array.from({ length: ncols }, (_, i) => colLetter(i + 1)), body: rows };
}

function toCsvText(rows: unknown[][]): string {
  return `${rows
    .map((r) =>
      r
        .map((v) => {
          const s = cellText(v);
          return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
        })
        .join(","),
    )
    .join("\n")}\n`;
}

function cleanCellStr(s: string, trim: boolean, collapse: boolean, inv: boolean, brks: boolean): string {
  if (inv) s = s.replace(/[\u200b-\u200f\u202a-\u202e\ufeff]/g, "").replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/g, "");
  if (brks) s = s.replace(/\s*[\r\n]+\s*/g, " ");
  if (collapse) s = s.replace(/[ \t\u00a0]+/g, " ").replace(/ *\n */g, "\n");
  else if (inv) s = s.replace(/\u00a0/g, " ");
  if (trim) s = s.replace(/^[ \t\r\n\u00a0]+|[ \t\r\n\u00a0]+$/g, "");
  return s;
}

export const EXCEL_HANDLERS: Record<string, OfficeHandler> = {
  "merge-excel-workbooks": async (p, files) => {
    const up = await needInputs(files, 2, 30, [".xlsx"], "Excel workbook");
    const books = await Promise.all(up.map(async (f) => ({ name: f.name, book: await readBook(f.bytes, f.name) })));
    const mode = String(p.mode ?? "sheets");
    const header = Boolean(p.header ?? true);
    const addSource = Boolean(p.addSource);
    if (mode === "stack") {
      const stacked: Array<{ values: unknown[]; source: string }> = [];
      let width = 0;
      for (const { name, book } of books) {
        const rows = book[0]?.rows ?? [];
        if (!rows.length) continue;
        if (header && !stacked.length) {
          stacked.push({ values: rows[0], source: "Source file" });
          width = rows[0].length;
        }
        const source = asciiSafe(name);
        for (const values of header ? rows.slice(1) : rows) {
          width = Math.max(width, values.length);
          stacked.push({ values, source });
        }
      }
      const outRows = stacked.map(({ values, source }) =>
        addSource ? [...values, ...Array(width - values.length).fill(""), source] : values,
      );
      if (!outRows.length) throw xErr("EMPTY_TABLE", runtimeT("engineErrors.office.theseWorkbooksHaveNoData"));
      const bytes = await writeBook([{ title: khOffice("Merged"), rows: outRows }], header, header);
      return new FileOut(new Blob([bytes.slice().buffer], { type: XLSX_MIME }), "merged-workbook.xlsx", {
        workbooks: books.length,
        rows: outRows.length,
        sheets: 1,
      });
    }
    const sheets: Array<{ title: string; rows: unknown[][] }> = [];
    for (const { name, book } of books) {
      const st = stemOf(name).slice(0, 20);
      for (const sh of book) sheets.push({ title: book.length === 1 ? st : `${st} - ${sh.title}`, rows: sh.rows });
    }
    const bytes = await writeBook(sheets);
    return new FileOut(new Blob([bytes.slice().buffer], { type: XLSX_MIME }), "merged-workbook.xlsx", {
      workbooks: books.length,
      sheets: sheets.length,
    });
  },

  "split-excel-sheets": async (p, files) => {
    const up = await needInputs(files, 1, 1, [".xlsx"], "Excel workbook");
    const book = await readBook(up[0].bytes, up[0].name);
    const fmt = String(p.format ?? "xlsx");
    const used = new Set<string>();
    const members: Array<{ name: string; data: Uint8Array }> = [];
    for (const sh of book) {
      const base = stemOf(sh.title, "sheet");
      if (fmt === "csv") {
        members.push({ name: uniqueName(`${base}.csv`, used), data: strToU8(`\ufeff${toCsvText(sh.rows)}`) });
      } else {
        members.push({ name: uniqueName(`${base}.xlsx`, used), data: await writeBook([sh]) });
      }
    }
    const zip = buildZipMap(members);
    return new FileOut(new Blob([zip.slice().buffer], { type: "application/zip" }), `${stemOf(up[0].name)}-sheets.zip`, {
      files: members.length,
      preview: members.slice(0, 20).map((m) => m.name),
    });
  },

  "excel-to-html": async (p, files) => {
    const up = await needInputs(files, 1, 1, [".xlsx"], "Excel workbook");
    const book = await readBook(up[0].bytes, up[0].name);
    const header = Boolean(p.header ?? true);
    const parts: string[] = [];
    let shown = 0;
    for (const idx of pickSheets(book, p)) {
      const sh = book[idx];
      const { names, body } = headerNames(sh.rows, header);
      if (!names.length) continue;
      const html = [
        `<h2>${escXml(sh.title)}</h2>`,
        "<table>",
        `<thead><tr>${names.map((n) => `<th>${escXml(n)}</th>`).join("")}</tr></thead>`,
        "<tbody>",
        ...body.map((r) => `<tr>${names.map((_, i) => `<td>${escXml(cellText(r[i]))}</td>`).join("")}</tr>`),
        "</tbody>",
        "</table>",
      ].join("\n");
      parts.push(html);
      shown += body.length;
    }
    if (!parts.length) throw xErr("EMPTY_TABLE", runtimeT("engineErrors.office.thereIsNoDataIn"));
    const bodyHtml = parts.join("\n");
    const full = Boolean(p.fullPage ?? true);
    const page = full
      ? `<!DOCTYPE html>\n<html lang="${pageLang()}">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width, initial-scale=1">\n<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'">\n<title>${escXml(stemOf(up[0].name))}</title>\n<style>body{font-family:system-ui,'Noto Sans','Noto Sans Khmer',sans-serif;margin:1.5rem}table{border-collapse:collapse;margin:.5rem 0 2rem}td,th{border:1px solid #bbb;padding:.3rem .6rem;text-align:left;vertical-align:top}th{background:#f2f2f2}</style>\n</head>\n<body>\n${bodyHtml}\n</body>\n</html>\n`
      : `${bodyHtml}\n`;
    return new FileOut(new Blob([page], { type: "application/octet-stream" }), `${stemOf(up[0].name)}.html`, {
      sheets: parts.length,
      rows: shown,
    });
  },

  "excel-to-markdown": async (p, files) => {
    const up = await needInputs(files, 1, 1, [".xlsx"], "Excel workbook");
    const book = await readBook(up[0].bytes, up[0].name);
    const header = Boolean(p.header ?? true);
    const multi = Boolean(p.allSheets);
    const mdCell = (v: unknown) =>
      cellText(v)
        .replace(/\\/g, "\\\\")
        .replace(/\|/g, "\\|")
        .replace(/\r/g, "")
        .replace(/([`*_[\]<>~])/g, "\\$1")
        .replace(/\n/g, "<br>");
    const parts: string[] = [];
    let shown = 0;
    for (const idx of pickSheets(book, p)) {
      const sh = book[idx];
      const { names, body } = headerNames(sh.rows, header);
      if (!names.length) continue;
      const lines = [
        ...(multi ? [`## ${mdCell(sh.title)}`, ""] : []),
        `| ${names.map(mdCell).join(" | ")} |`,
        `| ${names.map(() => "---").join(" | ")} |`,
        ...body.map((r) => `| ${names.map((_, i) => mdCell(r[i])).join(" | ")} |`),
      ];
      parts.push(lines.join("\n"));
      shown += body.length;
    }
    if (!parts.length) throw xErr("EMPTY_TABLE", runtimeT("engineErrors.office.thereIsNoDataIn"));
    return new TextOut(`${parts.join("\n\n")}\n`, `${stemOf(up[0].name)}.md`, "text/markdown", { sheets: parts.length, rows: shown });
  },

  "clean-excel-whitespace": async (p, files) => {
    const up = await needInputs(files, 1, 1, [".xlsx"], "Excel workbook");
    const book = await readBook(up[0].bytes, up[0].name);
    const trim = Boolean(p.trim ?? true),
      collapse = Boolean(p.collapse ?? true);
    const inv = Boolean(p.removeInvisible ?? true),
      brks = Boolean(p.removeLineBreaks);
    const selected = new Set(pickSheets(book, p, true));
    let changed = 0;
    const out = book.map((sh, idx) => {
      if (!selected.has(idx)) return sh;
      const rows = sh.rows.map((r) => {
        const nr = r.map((v) => {
          if (typeof v !== "string") return v;
          const c = cleanCellStr(v, trim, collapse, inv, brks);
          if (c !== v) changed++;
          return c;
        });
        while (nr.length && (nr[nr.length - 1] === null || nr[nr.length - 1] === "")) nr.pop();
        return nr;
      });
      return { title: sh.title, rows };
    });
    const bytes = await writeBook(out);
    return new FileOut(new Blob([bytes.slice().buffer], { type: XLSX_MIME }), `${stemOf(up[0].name)}-clean.xlsx`, {
      cellsChanged: changed,
      sheets: selected.size,
    });
  },

  "remove-duplicate-excel-rows": async (p, files) => {
    const up = await needInputs(files, 1, 1, [".xlsx"], "Excel workbook");
    const book = await readBook(up[0].bytes, up[0].name);
    const header = Boolean(p.header ?? true);
    const cs = Boolean(p.caseSensitive),
      trim = Boolean(p.trimSpaces ?? true);
    const keep = String(p.keep ?? "first");
    const spec = String(p.columns ?? "").trim();
    const selected = new Set(pickSheets(book, p));
    let removedTotal = 0;
    const out = book.map((sh, i) => {
      if (!selected.has(i) || !sh.rows.length) return sh;
      const head = header ? [sh.rows[0]] : [];
      const body = header ? sh.rows.slice(1) : sh.rows;
      const names = header ? sh.rows[0].map(cellText) : [];
      const cols: number[] = spec
        ? spec
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean)
            .map((part) => {
              if (/^\d+$/.test(part)) return Number(part) - 1;
              if (/^[A-Za-z]{1,3}$/.test(part)) return colLettersToIdx(part);
              const found = names.findIndex((n) => n.trim().toLowerCase() === part.toLowerCase());
              if (found < 0) throw xErr("COLUMN_NOT_FOUND", runtimeT("engineErrors.office.thereIsNoColumn", { part }));
              return found;
            })
        : [];
      const rowKey = (r: unknown[]) => {
        const vals = cols.length ? cols.map((c) => r[c] ?? null) : [...r];
        if (!cols.length) while (vals.length && (vals[vals.length - 1] === null || vals[vals.length - 1] === "")) vals.pop();
        return vals.map((v) => {
          let t = cellText(v);
          if (trim) t = t.trim();
          if (!cs) t = t.toLowerCase();
          return t;
        });
      };
      const seq = body.map((r, idx) => ({ idx, r }));
      const order = keep === "first" ? seq : [...seq].reverse();
      const seen = new Set<string>();
      const keepIdx = new Set<number>();
      for (const item of order) {
        const parts = rowKey(item.r);
        const k = JSON.stringify(parts);
        if (seen.has(k) && parts.some(Boolean)) continue;
        seen.add(k);
        keepIdx.add(item.idx);
      }
      const kept = seq.filter((x) => keepIdx.has(x.idx)).map((x) => x.r);
      removedTotal += body.length - kept.length;
      return { title: sh.title, rows: [...head, ...kept] };
    });
    const bytes = await writeBook(out);
    return new FileOut(new Blob([bytes.slice().buffer], { type: XLSX_MIME }), `${stemOf(up[0].name)}-unique.xlsx`, {
      rowsRemoved: removedTotal,
      sheets: selected.size,
    });
  },

  "excel-formula-to-values": async (_p, files) => {
    const up = await needInputs(files, 1, 1, [".xlsx"], "Excel workbook");
    await openOfficeZip(up[0].bytes, "xlsx");
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(up[0].bytes.slice().buffer);
    let formulas = 0,
      missing = 0;
    const sheets = wb.worksheets.map((ws) => {
      const rows: unknown[][] = [];
      ws.eachRow({ includeEmpty: false }, (row, rowNumber) => {
        while (rows.length < rowNumber - 1) rows.push([]);
        const vals = Array.isArray(row.values) ? row.values.slice(1) : [];
        rows.push(
          vals.map((v) => {
            if (v && typeof v === "object" && "formula" in v) {
              formulas++;
              const res = (v as { result?: unknown }).result;
              if (res === undefined || res === null) {
                missing++;
                return null;
              }
              return res;
            }
            return cellVal(v);
          }),
        );
      });
      return { title: ws.name, rows };
    });
    const bytes = await writeBook(sheets);
    return new FileOut(new Blob([bytes.slice().buffer], { type: XLSX_MIME }), `${stemOf(up[0].name)}-values.xlsx`, {
      formulas,
      sheets: sheets.length,
      ...(missing ? { withoutSavedValue: missing } : {}),
    });
  },

  "excel-sheet-inspector": async (p, files) => {
    const up = await needInputs(files, 1, 1, [".xlsx"], "Excel workbook");
    const zip = await openOfficeZip(up[0].bytes, "xlsx");
    const names = Object.keys(zip.files).filter((n) => !zip.files[n].dir);
    let formulas = 0;
    for (const n of names) {
      if (/^xl\/worksheets\/[^/]+\.xml$/.test(n)) {
        const xml = new TextDecoder("utf-8", { fatal: false }).decode(await zip.files[n].async("uint8array"));
        formulas += (xml.match(/<f[ >/]/g) ?? []).length;
      }
    }
    const book = await readBook(up[0].bytes, up[0].name);
    const previewRows = Math.max(0, Math.min(20, Math.round(Number(p.previewRows ?? 5))));
    let cellsTotal = 0;
    const sheets = book.map((sh) => {
      const ncols = Math.max(0, ...sh.rows.map((r) => r.length));
      let filled = 0;
      for (const r of sh.rows) for (const v of r) if (v !== null && v !== undefined && v !== "") filled++;
      cellsTotal += filled;
      const columnInfo = Array.from({ length: Math.min(ncols, 50) }, (_, ci) => {
        const types: Record<string, number> = {};
        const sample = sh.rows.length > 1 ? sh.rows.slice(1, 2001) : sh.rows;
        for (const r of sample) {
          const v = r[ci];
          if (v === null || v === undefined || v === "") continue;
          const k = typeof v === "boolean" ? "boolean" : typeof v === "number" ? "number" : "text";
          types[k] = (types[k] ?? 0) + 1;
        }
        return { column: colLetter(ci + 1), firstRow: sh.rows[0]?.[ci] !== undefined ? cellText(sh.rows[0][ci]).slice(0, 60) : "", types };
      });
      return {
        name: sh.title,
        state: sh.state,
        rows: sh.rows.length,
        columns: ncols,
        filledCells: filled,
        emptyCells: Math.max(0, sh.rows.length * ncols - filled),
        columnInfo,
        preview: sh.rows.slice(0, previewRows).map((r) => {
          const vals = r.slice(0, 30).map((v) => cellText(v).slice(0, 60));
          while (vals.length && vals[vals.length - 1] === "") vals.pop();
          return vals;
        }),
      };
    });
    const properties = await readCoreProps(zip, [
      ["title", "title"],
      ["creator", "creator"],
      ["lastModifiedBy", "lastModifiedBy"],
      ["created", "created"],
      ["modified", "modified"],
    ]);
    const report = {
      file: asciiSafe(up[0].name),
      kind: "Excel workbook (.xlsx)",
      properties,
      sheets,
      workbook: { sheetCount: sheets.length, filledCells: cellsTotal, formulaCells: formulas },
      safety: {
        macros: false,
        externalLinks: names.filter((n) => n.startsWith("xl/externalLinks/")).length,
        embeddedObjects: names.filter((n) => n.startsWith("xl/embeddings/")).length,
        pictures: names.filter((n) => n.startsWith("xl/media/")).length,
        charts: names.filter((n) => n.startsWith("xl/charts/chart")).length,
        comments: names.filter((n) => /^xl\/(comments|threadedComments\/)/.test(n)).length,
        pivotTables: names.filter((n) => n.startsWith("xl/pivotTables/pivotTable")).length,
        hiddenSheets: sheets.filter((s) => s.state !== "visible").length,
      },
    };
    return new TextOut(JSON.stringify(report, null, 2), `${stemOf(up[0].name)}-inspection.json`, "application/json", {
      sheets: sheets.length,
      cells: cellsTotal,
      formulas,
    });
  },
};
