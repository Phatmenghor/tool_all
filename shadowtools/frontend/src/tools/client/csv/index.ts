/* All 24 Data & CSV Tools (100% browser-side, port of data_clean / data_transform / data_analyze / data_convert). */
import { sha256 } from "@noble/hashes/sha2.js";
import JSZip from "jszip";
import catalog from "../specs/data-csv-tools.json";
import { addDays, iso } from "../shared/dates";
import { commaNum, pyRound } from "../shared/py";
import { PyRandom, Rng } from "../shared/py-random";
import { FileOut, TextOut } from "../shared/report";
import {
  aggregate,
  asciiName,
  asciiStem,
  checkSize,
  cleanCell,
  colIndex,
  columnType,
  compileUserRx,
  csvBytesText,
  csvResult,
  decodeText,
  DELIMS,
  detectDelimiter,
  fmtNum,
  loadTable,
  looksBinary,
  MAX_COLS,
  MAX_PARTS,
  MAX_ROWS,
  mean,
  median,
  needInputs,
  resolveCols,
  stdev,
  toDateMs,
  toNum,
  uniqueHeaders,
} from "../shared/tabular";
import { csvRead } from "../shared/pytext";
import { xErr, xkitEngine } from "../shared/xkit";

const CSV_EXT = [".csv", ".tsv", ".txt"];
const ND_EXT = [".ndjson", ".jsonl", ".json", ".txt"];
const AGG_FUNCS = ["count", "sum", "avg", "min", "max", "median", "distinct", "first", "last"];

function toHex(b: Uint8Array): string {
  return Array.from(b)
    .map((x) => x.toString(16).padStart(2, "0"))
    .join("");
}

function tokens(spec: unknown): Set<string> {
  return new Set(
    String(spec ?? "")
      .split(/[,\n]/)
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean),
  );
}

function uniqueFilename(name: string, used: Set<string>): string {
  const dot = name.lastIndexOf(".");
  const stem = dot === -1 ? name : name.slice(0, dot);
  const ext = dot === -1 ? "" : name.slice(dot);
  let cand = name;
  let n = 1;
  while (used.has(cand.toLowerCase())) {
    n++;
    cand = `${stem} (${n})${ext}`;
  }
  used.add(cand.toLowerCase());
  return cand;
}

function escHtml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function mdCell(v: string): string {
  return v
    .replace(/\\/g, "\\\\")
    .replace(/\|/g, "\\|")
    .replace(/\r/g, "")
    .replace(/[`*_\[\]<>~]/g, (m) => `\\${m}`)
    .replace(/\n/g, "<br>");
}

const QUOTE_STYLES: Record<string, [string, string]> = {
  standard: ['"', '"'],
  postgres: ['"', '"'],
  sqlite: ['"', '"'],
  mysql: ["`", "`"],
  sqlserver: ["[", "]"],
};
const SQL_TYPES: Record<string, Record<string, string>> = {
  postgres: { integer: "BIGINT", number: "DOUBLE PRECISION", date: "TIMESTAMP", text: "TEXT" },
  mysql: { integer: "BIGINT", number: "DOUBLE", date: "DATETIME", text: "TEXT" },
  sqlite: { integer: "INTEGER", number: "REAL", date: "TEXT", text: "TEXT" },
  sqlserver: { integer: "BIGINT", number: "FLOAT", date: "DATETIME2", text: "NVARCHAR(MAX)" },
  standard: { integer: "BIGINT", number: "DOUBLE PRECISION", date: "TIMESTAMP", text: "TEXT" },
};
const CTRL_RX = /[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/g;

function sqlIdent(name: string, dialect: string): string {
  const [left, right] = QUOTE_STYLES[dialect];
  const n =
    name
      .replace(CTRL_RX, "")
      .replace(/[\n\r]/g, " ")
      .trim() || "column";
  return `${left}${n.replaceAll(right, right + right)}${right}`;
}

function sqlString(v: string, dialect: string): string {
  let s = v.replace(CTRL_RX, "");
  if (dialect === "mysql") s = s.replace(/\\/g, "\\\\");
  s = s.replace(/'/g, "''");
  return `${dialect === "sqlserver" ? "N'" : "'"}${s}'`;
}

function readNdjson(text: string): unknown[] {
  const out: unknown[] = [];
  const lines = text.split(/\r?\n/);
  for (let idx = 0; idx < lines.length; idx++) {
    const s = lines[idx].trim().replace(/^\ufeff/, "");
    if (!s) continue;
    try {
      out.push(JSON.parse(s));
    } catch {
      throw xErr("INVALID_NDJSON", `Line ${idx + 1} is not valid JSON.`);
    }
    if (out.length > MAX_ROWS) throw xErr("TOO_MANY_ROWS", `This file has more than ${commaNum(MAX_ROWS)} records.`);
  }
  if (!out.length) throw xErr("EMPTY_TABLE", "This file has no records in it.");
  return out;
}

const FIRST_EN =
  "James Mary Robert Patricia John Jennifer Michael Linda David Elizabeth William Barbara Richard Susan Joseph Jessica Thomas Sarah Daniel Karen Matthew Nancy Anthony Lisa Mark Betty Paul Emily Steven Anna".split(
    " ",
  );
const LAST_EN =
  "Smith Johnson Williams Brown Jones Garcia Miller Davis Martinez Lopez Wilson Anderson Taylor Thomas Moore Jackson Martin Lee Perez Thompson White Harris Clark Lewis Walker Hall Young King Wright Scott".split(
    " ",
  );
const FIRST_KH =
  "Sokha Sophea Dara Vannak Chantha Srey Rithy Bopha Sovann Kunthea Pisey Makara Vichea Sreyneang Channary Rotha Veasna Sothea Kosal Reaksmey Sreymom Vireak Sopheak Chenda Nary Piseth".split(
    " ",
  );
const LAST_KH = "Chea Sok Kim Heng Meas Chan Ly Sao Keo Phan Seng Ouk Nhem Pich Lim Touch Yim Hun Mao Men".split(" ");
const CITIES_EN = [
  "London",
  "New York",
  "Toronto",
  "Sydney",
  "Berlin",
  "Paris",
  "Tokyo",
  "Singapore",
  "Dubai",
  "Madrid",
  "Chicago",
  "Seattle",
];
const CITIES_KH = [
  "Phnom Penh",
  "Siem Reap",
  "Battambang",
  "Kampot",
  "Kep",
  "Sihanoukville",
  "Kampong Cham",
  "Kratie",
  "Pursat",
  "Takeo",
  "Kampong Thom",
  "Svay Rieng",
];
const COUNTRIES = [
  "Cambodia",
  "Thailand",
  "Vietnam",
  "Laos",
  "Singapore",
  "Japan",
  "Australia",
  "Canada",
  "Germany",
  "France",
  "Brazil",
  "India",
];
const WORDS =
  "river market bright signal garden window planet silver coffee rhythm anchor meadow lantern harbor canvas orbit pepper velvet quartz thunder ribbon summit marble breeze copper falcon island jungle kernel".split(
    " ",
  );
const SUFFIX = ["Ltd", "Group", "Trading", "Holdings", "Partners", "Logistics", "Foods", "Systems"];
const DEFAULT_COLUMNS =
  "id:sequence, firstName, lastName, email, phone, city, country, age:int(18-65), joined:date, active:bool, balance:decimal(0-5000)";

export const CSV_ENGINES = xkitEngine(catalog, {
  "clean-csv-data": async (p, files) => {
    const up = await needInputs(files, 1, 1, CSV_EXT, "CSV file");
    const t = loadTable(up[0], p);
    const trim = p.trim !== false,
      collapse = p.collapse !== false,
      invisible = p.removeInvisible !== false;
    const dropRows = p.removeEmptyRows !== false,
      dropCols = Boolean(p.removeEmptyColumns);
    const nulls = tokens(p.nullTokens);
    let changed = 0;
    let rows = t.rows.map((r) =>
      r.map((c) => {
        let n = cleanCell(c, trim, collapse, invisible);
        if (n !== "" && nulls.has(n.toLowerCase())) n = "";
        if (n !== c) changed++;
        return n;
      }),
    );
    let removedRows = 0;
    if (dropRows) {
      const kept = rows.filter((r) => r.some((c) => c !== ""));
      removedRows = rows.length - kept.length;
      rows = kept;
    }
    let header = t.header;
    let removedCols = 0;
    if (dropCols && rows.length) {
      const keep = header.map((_, i) => i).filter((i) => rows.some((r) => r[i] !== ""));
      removedCols = header.length - keep.length;
      header = keep.map((i) => header[i]);
      rows = rows.map((r) => keep.map((i) => r[i]));
    }
    return csvResult(t.name, header, rows, t.hasHeader, p, t.delim, "clean", {
      cellsChanged: changed,
      rowsRemoved: removedRows,
      columnsRemoved: removedCols,
      ...(t.padded ? { rowsPadded: t.padded } : {}),
    });
  },

  "deduplicate-csv-rows": async (p, files) => {
    const up = await needInputs(files, 1, 1, CSV_EXT, "CSV file");
    const t = loadTable(up[0], p);
    const resolved = resolveCols(p.columns, t.header, false, "columns");
    const cols = resolved.length ? resolved : t.header.map((_, i) => i);
    const cs = Boolean(p.caseSensitive),
      trim = p.trimSpaces !== false,
      keepFirst = p.keep !== "last";
    const key = (r: string[]) =>
      JSON.stringify(
        cols.map((i) => {
          let v = r[i];
          if (trim) v = v.trim();
          if (!cs) v = v.toLowerCase();
          return v;
        }),
      );
    const seen = new Set<string>();
    const keepIdx = new Set<number>();
    const indices = keepFirst ? t.rows.map((_, i) => i) : t.rows.map((_, i) => t.rows.length - 1 - i);
    for (const idx of indices) {
      const k = key(t.rows[idx]);
      if (seen.has(k)) continue;
      seen.add(k);
      keepIdx.add(idx);
    }
    const rows = t.rows.filter((_, i) => keepIdx.has(i));
    return csvResult(t.name, t.header, rows, t.hasHeader, p, t.delim, "unique", {
      rowsRemoved: t.rows.length - rows.length,
      rowsBefore: t.rows.length,
    });
  },

  "fill-missing-csv-values": async (p, files) => {
    const up = await needInputs(files, 1, 1, CSV_EXT, "CSV file");
    const t = loadTable(up[0], p);
    const resolved = resolveCols(p.columns, t.header, false, "columns");
    const cols = resolved.length ? resolved : t.header.map((_, i) => i);
    const method = String(p.method ?? "value");
    const fill = String(p.fillValue ?? "");
    const toks = tokens(p.missingTokens);
    if (method === "value" && fill === "") throw xErr("MISSING_OPTION", "Type the value to put in empty cells.");
    const isMissing = (c: string) => {
      const s = c.trim();
      return s === "" || toks.has(s.toLowerCase());
    };
    const rows = t.rows.map((r) => [...r]);
    let filled = 0;
    const skipped: string[] = [];
    for (const ci of cols) {
      const col = rows.map((r) => r[ci]);
      const gaps = col.map((c, i) => (isMissing(c) ? i : -1)).filter((i) => i !== -1);
      if (!gaps.length) continue;
      if (method === "mean" || method === "median") {
        const nums = col
          .filter((c) => !isMissing(c))
          .map(toNum)
          .filter((n): n is number => n !== null);
        if (!nums.length) {
          skipped.push(t.header[ci]);
          continue;
        }
        const val = fmtNum(method === "mean" ? mean(nums) : median(nums));
        for (const i of gaps) {
          rows[i][ci] = val;
          filled++;
        }
      } else if (method === "mode") {
        const present = col.filter((c) => !isMissing(c)).map((c) => c.trim());
        if (!present.length) {
          skipped.push(t.header[ci]);
          continue;
        }
        const counts = new Map<string, number>();
        for (const v of present) counts.set(v, (counts.get(v) ?? 0) + 1);
        let best = present[0],
          bestC = 0;
        for (const [k, v] of counts) {
          if (v > bestC) {
            best = k;
            bestC = v;
          }
        }
        for (const i of gaps) {
          rows[i][ci] = best;
          filled++;
        }
      } else if (method === "previous" || method === "next") {
        const order = method === "previous" ? rows.map((_, i) => i) : rows.map((_, i) => rows.length - 1 - i);
        let last: string | null = null;
        for (const i of order) {
          if (isMissing(rows[i][ci])) {
            if (last !== null) {
              rows[i][ci] = last;
              filled++;
            }
          } else {
            last = rows[i][ci];
          }
        }
      } else {
        const val = method === "zero" ? "0" : fill;
        for (const i of gaps) {
          rows[i][ci] = val;
          filled++;
        }
      }
    }
    return csvResult(t.name, t.header, rows, t.hasHeader, p, t.delim, "filled", {
      cellsFilled: filled,
      ...(skipped.length ? { skipped: skipped.slice(0, 10).join(", ") } : {}),
    });
  },

  "filter-csv-rows": async (p, files) => {
    const up = await needInputs(files, 1, 1, CSV_EXT, "CSV file");
    const t = loadTable(up[0], p);
    const cond = (suffix: string): [number, (c: string) => boolean] | null => {
      const colSpec = String(p[`column${suffix}`] ?? "").trim();
      if (!colSpec) return null;
      const ci = colIndex(colSpec, t.header);
      const op = String(p[`operator${suffix}`] ?? "equals");
      const val = String(p[`value${suffix}`] ?? "");
      const toVal = String(p[`valueTo${suffix}`] ?? "");
      const cs = Boolean(p.caseSensitive);
      if (["gt", "gte", "lt", "lte", "between"].includes(op)) {
        const n1 = toNum(val);
        if (n1 === null) throw xErr("INVALID_OPTION", "Type a number in the value box for this comparison.");
        const n2 = op === "between" ? toNum(toVal) : null;
        if (op === "between" && n2 === null) throw xErr("INVALID_OPTION", "Type the upper number in 'and up to'.");
        const lo = op === "between" ? Math.min(n1, n2!) : n1;
        const hi = op === "between" ? Math.max(n1, n2!) : n1;
        return [
          ci,
          (c) => {
            const n = toNum(c);
            if (n === null) return false;
            if (op === "gt") return n > n1;
            if (op === "gte") return n >= n1;
            if (op === "lt") return n < n1;
            if (op === "lte") return n <= n1;
            return n >= lo && n <= hi;
          },
        ];
      }
      if (op === "regex") {
        if (!val) throw xErr("MISSING_OPTION", "Type the pattern to look for.");
        const rx = compileUserRx(val, !cs);
        return [ci, (c) => rx.test(c.slice(0, 20000))];
      }
      if (op === "empty" || op === "notEmpty") {
        return [ci, (c) => (c.trim() === "") === (op === "empty")];
      }
      // For equals / starts / ends with, spaces around the cell or the typed value never decide a match (a stray " Kampot " still equals "Kampot").
      const plain = op === "contains" || op === "notContains";
      const typed = plain ? val : val.trim();
      const needle = cs ? typed : typed.toLowerCase();
      return [
        ci,
        (c) => {
          const cell = plain ? c : c.trim();
          const s = cs ? cell : cell.toLowerCase();
          if (op === "equals") return s === needle;
          if (op === "notEquals") return s !== needle;
          if (op === "contains") return s.includes(needle);
          if (op === "notContains") return !s.includes(needle);
          if (op === "startsWith") return s.startsWith(needle);
          return s.endsWith(needle);
        },
      ];
    };
    const conds = [cond(""), cond("2")].filter((x): x is NonNullable<typeof x> => x !== null);
    if (!conds.length) throw xErr("MISSING_OPTION", "Choose a column to filter on.");
    const allMatch = p.match !== "any";
    const keepMatches = p.action !== "remove";
    const rows = t.rows.filter((r) => {
      const ok = allMatch ? conds.every(([ci, fn]) => fn(r[ci])) : conds.some(([ci, fn]) => fn(r[ci]));
      return ok === keepMatches;
    });
    return csvResult(t.name, t.header, rows, t.hasHeader, p, t.delim, "filtered", {
      rowsKept: rows.length,
      rowsBefore: t.rows.length,
    });
  },

  "sort-csv-rows": async (p, files) => {
    const up = await needInputs(files, 1, 1, CSV_EXT, "CSV file");
    const t = loadTable(up[0], p);
    const cs = Boolean(p.caseSensitive);
    const specs: Array<[number, string, boolean]> = [];
    for (const suffix of ["", "2"]) {
      const spec = String(p[`column${suffix}`] ?? "").trim();
      if (!spec) continue;
      const ci = colIndex(spec, t.header);
      const want = String(p[`type${suffix}`] ?? "auto");
      let kind = want;
      if (want === "auto") {
        const ct = columnType(t.rows.map((r) => r[ci]));
        kind = ct === "integer" || ct === "number" ? "number" : ct === "date" ? "date" : "text";
      }
      specs.push([ci, kind, p[`order${suffix}`] === "desc"]);
    }
    if (!specs.length) throw xErr("MISSING_OPTION", "Choose a column to sort by.");
    let rows = [...t.rows];
    for (const [ci, kind, desc] of [...specs].reverse()) {
      const keyFn = (c: string): number | string | null => {
        if (kind === "number") return toNum(c);
        if (kind === "date") return toDateMs(c);
        const s = cs ? c.trim() : c.trim().toLowerCase();
        return s || null;
      };
      const tagged = rows.map((r) => [keyFn(r[ci]), r] as const);
      const have = tagged.filter((x) => x[0] !== null);
      const gone = tagged.filter((x) => x[0] === null).map((x) => x[1]);
      have.sort((a, b) => {
        const va = a[0]!,
          vb = b[0]!;
        const cmp =
          typeof va === "number" && typeof vb === "number" ? va - vb : String(va) < String(vb) ? -1 : String(va) > String(vb) ? 1 : 0;
        return desc ? -cmp : cmp;
      });
      rows = [...have.map((x) => x[1]), ...gone];
    }
    return csvResult(t.name, t.header, rows, t.hasHeader, p, t.delim, "sorted", {
      sortedBy: specs.map(([ci]) => t.header[ci]).join(", "),
    });
  },

  "select-reorder-csv-columns": async (p, files) => {
    const up = await needInputs(files, 1, 1, CSV_EXT, "CSV file");
    const t = loadTable(up[0], p);
    const picked = resolveCols(p.columns, t.header, true, "columns");
    let order: number[];
    if (p.mode === "remove") {
      const gone = new Set(picked);
      order = t.header.map((_, i) => i).filter((i) => !gone.has(i));
    } else {
      order = [];
      for (const i of picked) if (!order.includes(i)) order.push(i);
      if (p.appendRest) {
        for (let i = 0; i < t.header.length; i++) if (!order.includes(i)) order.push(i);
      }
    }
    if (!order.length) throw xErr("EMPTY_TABLE", "That would remove every column.");
    const header = order.map((i) => t.header[i]);
    for (const pair of String(p.rename ?? "")
      .split(/[,\n]/)
      .filter((x) => x.includes("="))
      .slice(0, 200)) {
      const idx = pair.indexOf("=");
      const oldN = pair.slice(0, idx).trim(),
        newN = pair.slice(idx + 1).trim();
      if (newN) header[colIndex(oldN, header)] = newN;
    }
    const rows = t.rows.map((r) => order.map((i) => r[i]));
    return csvResult(t.name, uniqueHeaders(header), rows, t.hasHeader, p, t.delim, "columns", {
      columnsKept: order.length,
      columnsBefore: t.header.length,
    });
  },

  "split-csv-file": async (p, files) => {
    const up = await needInputs(files, 1, 1, CSV_EXT, "CSV file");
    const t = loadTable(up[0], p);
    const mode = String(p.mode ?? "rows");
    const repeat = p.repeatHeader !== false;
    let groups: Array<[string, string[][]]> = [];
    if (mode === "rows") {
      const n = Math.floor(Number(p.rowsPerFile ?? 1000));
      for (let i = 0, k = 0; i < t.rows.length; i += n, k++) {
        groups.push([`part-${String(k + 1).padStart(3, "0")}`, t.rows.slice(i, i + n)]);
      }
    } else if (mode === "parts") {
      const n = Math.floor(Number(p.parts ?? 4));
      const size = Math.floor(t.rows.length / n);
      const extra = t.rows.length % n;
      let i = 0;
      for (let k = 0; k < n; k++) {
        const take = size + (k < extra ? 1 : 0);
        if (take) groups.push([`part-${String(k + 1).padStart(3, "0")}`, t.rows.slice(i, i + take)]);
        i += take;
      }
    } else {
      const ci = colIndex(String(p.column ?? "").trim(), t.header);
      const buckets = new Map<string, string[][]>();
      for (const r of t.rows) {
        const k = r[ci].trim() || "(empty)";
        if (!buckets.has(k)) {
          if (buckets.size >= MAX_PARTS)
            throw xErr("TOO_MANY_PARTS", `That column has more than ${MAX_PARTS} different values, so it would make too many files.`);
          buckets.set(k, []);
        }
        buckets.get(k)!.push(r);
      }
      groups = Array.from(buckets.entries());
    }
    if (groups.length > MAX_PARTS)
      throw xErr("TOO_MANY_PARTS", `This would make ${groups.length} files. The most allowed is ${MAX_PARTS}. Use more rows per file.`);
    if (!groups.length) throw xErr("EMPTY_TABLE", "There are no data rows to split.");
    const ext = t.delim === "\t" ? ".tsv" : ".csv";
    const zip = new JSZip();
    const used = new Set<string>();
    const names: string[] = [];
    for (const [label, rows] of groups) {
      const base = mode === "column" ? asciiStem(label, "part") : label;
      const fn = uniqueFilename(`${base}${ext}`, used);
      names.push(fn);
      zip.file(fn, csvBytesText(repeat && t.hasHeader ? t.header : null, rows, p, t.delim));
    }
    const bytes = await zip.generateAsync({ type: "uint8array", compression: "DEFLATE" });
    return new FileOut(new Blob([bytes as BlobPart], { type: "application/zip" }), `${asciiStem(t.name, "data")}-split.zip`, {
      files: names.length,
      rows: t.rows.length,
      preview: names.slice(0, 20),
    });
  },

  "transpose-csv": async (p, files) => {
    const up = await needInputs(files, 1, 1, CSV_EXT, "CSV file");
    const t = loadTable(up[0], p, false);
    const rows = t.rows;
    if (rows.length > 16384)
      throw xErr("TOO_MANY_COLUMNS", `Transposing would make ${commaNum(rows.length)} columns. A spreadsheet holds at most 16,384.`);
    const ncols = rows[0]?.length ?? 0;
    const flipped = Array.from({ length: ncols }, (_, c) => rows.map((r) => r[c]));
    return csvResult(
      t.name,
      Array.from({ length: rows.length }, (_, i) => `column_${i + 1}`),
      flipped,
      false,
      p,
      t.delim,
      "transposed",
      {
        rowsBefore: rows.length,
        columnsBefore: ncols,
      },
    );
  },

  "pivot-csv-table": async (p, files) => {
    const up = await needInputs(files, 1, 1, CSV_EXT, "CSV file");
    const t = loadTable(up[0], p);
    const idx = resolveCols(p.rows, t.header, true, "row column(s)");
    const pc = colIndex(String(p.pivotColumn ?? "").trim(), t.header);
    const vcSpec = String(p.valueColumn ?? "").trim();
    const vc = vcSpec ? colIndex(vcSpec, t.header) : null;
    const func = String(p.aggregate ?? "sum");
    if (idx.includes(pc) || (vc !== null && idx.includes(vc))) {
      throw xErr("INVALID_OPTION", "The column to spread and the value column must differ from the row columns.");
    }
    if (vc === null && func !== "count") {
      throw xErr("MISSING_OPTION", "Choose the value column (or use 'count' to count rows).");
    }
    const cols: string[] = [];
    const colSet = new Set<string>();
    const cells = new Map<string, { key: string[]; map: Map<string, string[]> }>();
    for (const r of t.rows) {
      const label = r[pc].trim() || "(empty)";
      if (!colSet.has(label)) {
        if (cols.length >= 500) throw xErr("TOO_MANY_COLUMNS", "The column to spread has more than 500 different values.");
        colSet.add(label);
        cols.push(label);
      }
      const rowKey = idx.map((i) => r[i]);
      const kStr = JSON.stringify(rowKey);
      let entry = cells.get(kStr);
      if (!entry) {
        entry = { key: rowKey, map: new Map() };
        cells.set(kStr, entry);
      }
      let arr = entry.map.get(label);
      if (!arr) {
        arr = [];
        entry.map.set(label, arr);
      }
      arr.push(vc !== null ? r[vc] : "x");
    }
    const orderedCols = p.sortColumns ? [...cols].sort((a, b) => a.toLowerCase().localeCompare(b.toLowerCase())) : cols;
    const blank = func === "count" || func === "distinct" ? "0" : String(p.fillValue ?? "");
    const header = uniqueHeaders([...idx.map((i) => t.header[i]), ...orderedCols]);
    const out = Array.from(cells.values()).map((g) => [
      ...g.key,
      ...orderedCols.map((c) => (g.map.has(c) ? aggregate(func, g.map.get(c)!) : blank)),
    ]);
    return csvResult(t.name, header, out, true, p, t.delim, "pivot", { pivotColumns: orderedCols.length, groups: out.length });
  },

  "unpivot-csv-table": async (p, files) => {
    const up = await needInputs(files, 1, 1, CSV_EXT, "CSV file");
    const t = loadTable(up[0], p);
    const ids = resolveCols(p.idColumns, t.header, false, "columns to keep");
    const idSet = new Set(ids);
    const rawVals = resolveCols(p.valueColumns, t.header, false, "columns to unpivot");
    const vals = (rawVals.length ? rawVals : t.header.map((_, i) => i)).filter((v) => !idSet.has(v));
    if (!vals.length) throw xErr("MISSING_OPTION", "There are no columns left to unpivot.");
    const varN = String(p.variableName ?? "variable") || "variable";
    const valN = String(p.valueName ?? "value") || "value";
    const skip = p.skipEmpty !== false;
    const out: string[][] = [];
    for (const r of t.rows) {
      const base = ids.map((i) => r[i]);
      for (const v of vals) {
        if (skip && r[v].trim() === "") continue;
        out.push([...base, t.header[v], r[v]]);
      }
      checkSize(out, ids.length + 2);
    }
    return csvResult(t.name, uniqueHeaders([...ids.map((i) => t.header[i]), varN, valN]), out, true, p, t.delim, "long", {
      columnsUnpivoted: vals.length,
    });
  },

  "join-csv-files": async (p, files) => {
    const up = await needInputs(files, 2, 2, CSV_EXT, "CSV file");
    const left = loadTable(up[0], p);
    const right = loadTable(up[1], p);
    const lkSpec = String(p.leftKey ?? "").trim();
    const lk = resolveCols(lkSpec, left.header, true, "key column(s) of file 1");
    const rkSpec = String(p.rightKey ?? "").trim() || lkSpec;
    const rk = resolveCols(rkSpec, right.header, true, "key column(s) of file 2");
    if (lk.length !== rk.length) throw xErr("INVALID_OPTION", "Both files need the same number of key columns.");
    const kind = String(p.joinType ?? "inner");
    const cs = p.caseSensitive !== false,
      trim = p.trimSpaces !== false;
    const suffix = String(p.suffix ?? "_2") || "_2";
    const norm = (r: string[], cols: number[]) =>
      JSON.stringify(
        cols.map((i) => {
          const v = trim ? r[i].trim() : r[i];
          return cs ? v : v.toLowerCase();
        }),
      );
    const index = new Map<string, number[]>();
    right.rows.forEach((r, n) => {
      const k = norm(r, rk);
      let arr = index.get(k);
      if (!arr) {
        arr = [];
        index.set(k, arr);
      }
      arr.push(n);
    });
    const rkSet = new Set(rk);
    const rKeep = right.header.map((_, i) => i).filter((i) => !rkSet.has(i));
    const taken = new Set(left.header.map((h) => h.toLowerCase()));
    const rNames = rKeep.map((i) => {
      let n = right.header[i];
      while (taken.has(n.toLowerCase())) n += suffix;
      taken.add(n.toLowerCase());
      return n;
    });
    const header = [...left.header, ...rNames];
    const blankR = Array<string>(rKeep.length).fill("");
    const blankL = Array<string>(left.header.length).fill("");
    const out: string[][] = [];
    const used = new Set<number>();
    for (const lrow of left.rows) {
      const matches = index.get(norm(lrow, lk));
      if (matches) {
        for (const n of matches) {
          used.add(n);
          out.push([...lrow, ...rKeep.map((i) => right.rows[n][i])]);
        }
      } else if (kind === "left" || kind === "full") {
        out.push([...lrow, ...blankR]);
      }
      if (out.length > MAX_ROWS)
        throw xErr(
          "TOO_MANY_ROWS",
          `The join would make more than ${commaNum(MAX_ROWS)} rows. Check that the key columns are really unique keys.`,
        );
    }
    if (kind === "right" || kind === "full") {
      right.rows.forEach((rrow, n) => {
        if (used.has(n)) return;
        const row = [...blankL];
        lk.forEach((a, idx) => {
          row[a] = rrow[rk[idx]];
        });
        out.push([...row, ...rKeep.map((i) => rrow[i])]);
      });
    }
    return csvResult(left.name, header, out, true, p, left.delim, "joined", {
      leftRows: left.rows.length,
      rightRows: right.rows.length,
      joinType: kind,
      matchedRightRows: used.size,
      unmatchedRightRows: right.rows.length - used.size,
    });
  },

  "group-aggregate-csv": async (p, files) => {
    const up = await needInputs(files, 1, 1, CSV_EXT, "CSV file");
    const t = loadTable(up[0], p);
    const by = resolveCols(p.groupBy, t.header, false, "group-by columns");
    const raw = String(p.aggregations ?? "count") || "count";
    const specs: Array<[number | null, string, string]> = [];
    for (const item of raw
      .split(/[,\n;]/)
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 100)) {
      const m = /^(?:(.+?)\s*:\s*)?([A-Za-z]+)$/.exec(item);
      const fn = (m ? m[2] : "").toLowerCase();
      if (!m || !AGG_FUNCS.includes(fn)) {
        throw xErr(
          "INVALID_OPTION",
          `Could not read '${item.slice(0, 40)}'. Write it like Amount:sum or count. Functions: ${AGG_FUNCS.join(", ")}.`,
        );
      }
      const col = m[1]?.trim();
      if (!col || col === "*") {
        if (fn !== "count") throw xErr("INVALID_OPTION", `'${fn}' needs a column, for example Amount:${fn}.`);
        specs.push([null, fn, "count"]);
      } else {
        const ci = colIndex(col, t.header);
        specs.push([ci, fn, `${t.header[ci]} (${fn})`]);
      }
    }
    const groups = new Map<string, { key: string[]; rows: string[][] }>();
    for (const r of t.rows) {
      const k = by.map((i) => r[i]);
      const ks = JSON.stringify(k);
      let g = groups.get(ks);
      if (!g) {
        g = { key: k, rows: [] };
        groups.set(ks, g);
      }
      g.rows.push(r);
    }
    const items = Array.from(groups.values());
    if (p.sortGroups !== false && by.length) {
      items.sort((a, b) => {
        for (let i = 0; i < a.key.length; i++) {
          const sa = a.key[i].toLowerCase(),
            sb = b.key[i].toLowerCase();
          if (sa < sb) return -1;
          if (sa > sb) return 1;
        }
        return 0;
      });
    }
    const out = items.map((g) => [
      ...g.key,
      ...specs.map(([ci, fn]) =>
        ci === null
          ? String(g.rows.length)
          : aggregate(
              fn,
              g.rows.map((r) => r[ci]),
            ),
      ),
    ]);
    const header = uniqueHeaders([...by.map((i) => t.header[i]), ...specs.map((s) => s[2])]);
    return csvResult(t.name, header, out, true, p, t.delim, "grouped", { groups: out.length, rowsBefore: t.rows.length });
  },

  "csv-profiler-summary": async (p, files) => {
    const up = await needInputs(files, 1, 1, CSV_EXT, "CSV file");
    if (looksBinary(up[0].bytes)) throw xErr("BINARY_FILE", "This does not look like a text CSV file (it contains binary data).");
    const [, encName] = decodeText(up[0].bytes, String(p.encoding ?? "auto"));
    const t = loadTable(up[0], p);
    const topN = Math.floor(Number(p.topValues ?? 5));
    const cols = t.header.slice(0, MAX_COLS).map((h, i) => {
      const vals = t.rows.map((r) => r[i]);
      const filled = vals.filter((v) => v.trim() !== "");
      const kind = columnType(vals);
      const counts = new Map<string, number>();
      for (const v of filled) counts.set(v.trim(), (counts.get(v.trim()) ?? 0) + 1);
      const prof: Record<string, unknown> = {
        name: h,
        type: kind,
        filled: filled.length,
        empty: vals.length - filled.length,
        emptyPercent: vals.length ? Number(pyRound((100 * (vals.length - filled.length)) / vals.length, 1)) : 0,
        distinct: counts.size,
        unique: filled.length > 0 && counts.size === filled.length,
      };
      if (filled.length) {
        const lens = filled.map((v) => v.length);
        prof.length = { min: Math.min(...lens), max: Math.max(...lens), avg: Number(pyRound(mean(lens), 1)) };
        if (topN) {
          prof.topValues = Array.from(counts.entries())
            .sort((a, b) => b[1] - a[1])
            .slice(0, topN)
            .map(([value, count]) => ({ value: value.slice(0, 80), count }));
        }
      }
      if (kind === "integer" || kind === "number") {
        const nums = filled.map(toNum).filter((n): n is number => n !== null);
        const desc: Record<string, unknown> = {
          count: nums.length,
          min: fmtNum(Math.min(...nums)),
          max: fmtNum(Math.max(...nums)),
          sum: fmtNum(nums.reduce((a, b) => a + b, 0)),
          mean: fmtNum(mean(nums)),
          median: fmtNum(median(nums)),
        };
        if (nums.length > 1) desc.stdev = fmtNum(stdev(nums));
        prof.numbers = desc;
      } else if (kind === "date") {
        const ds = filled
          .map(toDateMs)
          .filter((d): d is number => d !== null)
          .sort((a, b) => a - b);
        const fmtIso = (ms: number) => new Date(ms).toISOString().replace("T", " ").slice(0, 19);
        prof.dates = { earliest: fmtIso(ds[0]), latest: fmtIso(ds[ds.length - 1]) };
      }
      if (filled.some((v) => v !== v.trim())) prof.hasPaddingSpaces = true;
      return prof;
    });
    const dup = t.rows.length - new Set(t.rows.map((r) => JSON.stringify(r))).size;
    const dNames: Record<string, string> = { ",": "comma", ";": "semicolon", "\t": "tab", "|": "pipe" };
    const report = {
      file: asciiName(up[0].name),
      rows: t.rows.length,
      columns: t.header.length,
      delimiter: dNames[t.delim] ?? t.delim,
      encoding: encName,
      hasHeader: t.hasHeader,
      duplicateRows: dup,
      emptyCells: cols.reduce((s, c) => s + Number(c.empty), 0),
      columnProfiles: cols,
    };
    return new TextOut(JSON.stringify(report, null, 2), `${asciiStem(up[0].name, "data")}-profile.json`, "application/json", {
      rows: t.rows.length,
      columns: t.header.length,
      duplicateRows: dup,
    });
  },

  "validate-csv-structure": async (p, files) => {
    const up = await needInputs(files, 1, 1, CSV_EXT, "CSV file");
    const data = up[0].bytes;
    if (looksBinary(data)) throw xErr("BINARY_FILE", "This does not look like a text CSV file (it contains binary data).");
    const [text, encName] = decodeText(data, String(p.encoding ?? "auto"));
    const dChoice = String(p.delimiter ?? "auto");
    const d = DELIMS[dChoice] ?? detectDelimiter(text);
    const maxIssues = Math.floor(Number(p.maxIssues ?? 100));
    const expected = Math.floor(Number(p.expectedColumns ?? 0));
    const required = String(p.requiredColumns ?? "")
      .split(/[,\n]/)
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 200);
    const typeChecks: Record<string, (v: string) => boolean> = {
      integer: (v) => /^[+-]?\d+$/.test(v),
      number: (v) => toNum(v) !== null,
      date: (v) => toDateMs(v) !== null,
      boolean: (v) => ["true", "false", "yes", "no", "y", "n", "0", "1"].includes(v.toLowerCase()),
      email: (v) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v),
      text: () => true,
    };
    const typeRules: Record<string, string> = {};
    for (const item of String(p.columnTypes ?? "")
      .split(/[,\n]/)
      .filter((s) => s.includes(":"))
      .slice(0, 100)) {
      const idx = item.indexOf(":");
      const col = item.slice(0, idx).trim(),
        kind = item
          .slice(idx + 1)
          .trim()
          .toLowerCase();
      if (!(kind in typeChecks))
        throw xErr("INVALID_OPTION", `Unknown type '${kind.slice(0, 20)}'. Use: ${Object.keys(typeChecks).join(", ")}.`);
      typeRules[col] = kind;
    }
    const issues: Array<Record<string, unknown>> = [];
    const counts: Record<string, number> = {};
    const add = (line: number, kind: string, message: string) => {
      counts[kind] = (counts[kind] ?? 0) + 1;
      if (issues.length < maxIssues) issues.push({ line, type: kind, message });
    };
    let parsed: string[][] = [];
    try {
      parsed = csvRead(text, d);
    } catch (e) {
      add(1, "bad_quoting", `The file could not be read past this point: ${(e as Error).message}.`);
    }
    let header: string[] | null = null;
    const ruleCols = new Map<number, string>();
    let rows = 0,
      padded = 0;
    const seen = new Set<string>();
    parsed.forEach((row, idx) => {
      const line = idx + 1;
      if (!row.length) {
        add(line, "blank_line", "Blank line.");
        return;
      }
      if (!header) {
        header = row;
        const names = header.map((h) => h.trim());
        names.forEach((h, i) => {
          if (!h) add(line, "empty_header", `Column ${i + 1} has no name.`);
        });
        const nc = new Map<string, number>();
        for (const h of names) if (h) nc.set(h.toLowerCase(), (nc.get(h.toLowerCase()) ?? 0) + 1);
        for (const [h, c] of nc) if (c > 1) add(line, "duplicate_header", `The column name '${h.slice(0, 40)}' appears ${c} times.`);
        const nameSet = new Set(names.map((h) => h.toLowerCase()));
        for (const r of required)
          if (!nameSet.has(r.toLowerCase())) add(line, "missing_column", `Required column '${r.slice(0, 40)}' is missing.`);
        for (const [col, kind] of Object.entries(typeRules)) {
          try {
            ruleCols.set(colIndex(col, names), kind);
          } catch {
            add(line, "missing_column", `Column '${col.slice(0, 40)}' (type rule) was not found.`);
          }
        }
        if (expected && header.length !== expected)
          add(line, "column_count", `The header has ${header.length} columns but ${expected} were expected.`);
        return;
      }
      rows++;
      if (row.length !== header.length) add(line, "ragged_row", `This row has ${row.length} values but the header has ${header.length}.`);
      if (row.some((c) => c !== c.trim())) padded++;
      for (const [i, kind] of ruleCols) {
        const v = i < row.length ? row[i].trim() : "";
        if (v && !typeChecks[kind](v))
          add(line, "wrong_type", `'${v.slice(0, 30)}' in column '${header[i].trim().slice(0, 30)}' is not ${kind}.`);
      }
      if (p.checkDuplicates) {
        const key = JSON.stringify(row);
        if (seen.has(key)) add(line, "duplicate_row", "This row repeats an earlier row.");
        else seen.add(key);
      }
    });
    if (!header) throw xErr("EMPTY_TABLE", "This file has no rows in it.");
    const eol = text.slice(0, 100000).includes("\r\n") ? "CRLF" : text.slice(0, 100000).includes("\n") ? "LF" : "none";
    const dNames: Record<string, string> = { ",": "comma", ";": "semicolon", "\t": "tab", "|": "pipe" };
    const totalIssues = Object.values(counts).reduce((a, b) => a + b, 0);
    const bom =
      (data[0] === 0xef && data[1] === 0xbb && data[2] === 0xbf) ||
      (data[0] === 0xff && data[1] === 0xfe) ||
      (data[0] === 0xfe && data[1] === 0xff);
    const report = {
      file: asciiName(up[0].name),
      valid: totalIssues === 0,
      issueCount: totalIssues,
      issuesByType: counts,
      summary: {
        rows,
        columns: (header as string[]).length,
        delimiter: dNames[d] ?? d,
        encoding: encName,
        byteOrderMark: bom,
        lineEndings: eol,
        rowsWithPaddingSpaces: padded,
      },
      issues,
      ...(totalIssues > issues.length ? { issuesShown: issues.length } : {}),
    };
    return new TextOut(JSON.stringify(report, null, 2), `${asciiStem(up[0].name, "data")}-validation.json`, "application/json", {
      valid: totalIssues === 0,
      issues: totalIssues,
      rows,
      columns: (header as string[]).length,
    });
  },

  "compare-csv-files": async (p, files) => {
    const up = await needInputs(files, 2, 2, CSV_EXT, "CSV file");
    const a = loadTable(up[0], p),
      b = loadTable(up[1], p);
    const cs = !p.ignoreCase,
      trim = p.trimSpaces !== false,
      cap = Math.floor(Number(p.maxExamples ?? 200));
    const seenA = new Set<number>();
    const common: Array<[number, number]> = [];
    a.header.forEach((h, i) => {
      b.header.forEach((g, j) => {
        if (h.toLowerCase() === g.toLowerCase() && !seenA.has(i)) {
          seenA.add(i);
          common.push([i, j]);
        }
      });
    });
    if (!common.length) throw xErr("NO_COMMON_COLUMNS", "The two files have no column names in common, so there is nothing to compare.");
    const cA = new Set(common.map((x) => x[0])),
      cB = new Set(common.map((x) => x[1]));
    const onlyA = a.header.filter((_, i) => !cA.has(i));
    const onlyB = b.header.filter((_, j) => !cB.has(j));
    const norm = (v: string) => {
      const s = trim ? v.trim() : v;
      return cs ? s : s.toLowerCase();
    };
    const ra = a.rows.map((r) => common.map(([i]) => norm(r[i])));
    const rb = b.rows.map((r) => common.map(([, j]) => norm(r[j])));
    const names = common.map(([i]) => a.header[i]);
    const report: Record<string, unknown> = {
      fileA: asciiName(a.name),
      fileB: asciiName(b.name),
      rowsA: a.rows.length,
      rowsB: b.rows.length,
      columnsCompared: names,
      columnsOnlyInA: onlyA,
      columnsOnlyInB: onlyB,
    };
    const keySpec = String(p.key ?? "").trim();
    let meta: Record<string, unknown>;
    if (keySpec) {
      const kcols = resolveCols(keySpec, a.header, true);
      const kpos = kcols.map((k) => {
        const pos = common.findIndex(([i]) => i === k);
        if (pos === -1) throw xErr("COLUMN_NOT_FOUND", `The key column '${a.header[k].slice(0, 40)}' must exist in both files.`);
        return pos;
      });
      const index = (rows: string[][]) => {
        const idx = new Map<string, { k: string[]; r: string[] }>();
        let dups = 0;
        for (const r of rows) {
          const kv = kpos.map((pos) => r[pos]);
          const ks = JSON.stringify(kv);
          if (idx.has(ks)) dups++;
          else idx.set(ks, { k: kv, r });
        }
        return [idx, dups] as const;
      };
      const [ia, da] = index(ra),
        [ib, db] = index(rb);
      const added = Array.from(ib.entries())
        .filter(([ks]) => !ia.has(ks))
        .map(([, v]) => v.k);
      const removed = Array.from(ia.entries())
        .filter(([ks]) => !ib.has(ks))
        .map(([, v]) => v.k);
      const changed: unknown[] = [];
      let same = 0;
      for (const [ks, { k, r }] of ia) {
        const bEnt = ib.get(ks);
        if (!bEnt) continue;
        const diff = names
          .map((nm, n) => (r[n] !== bEnt.r[n] ? { column: nm, from: r[n].slice(0, 100), to: bEnt.r[n].slice(0, 100) } : null))
          .filter(Boolean);
        if (diff.length) changed.push({ key: k, changes: diff });
        else same++;
      }
      Object.assign(report, {
        mode: "by key",
        key: kcols.map((k) => a.header[k]),
        identicalRows: same,
        addedCount: added.length,
        removedCount: removed.length,
        changedCount: changed.length,
        duplicateKeysInA: da,
        duplicateKeysInB: db,
        added: added.slice(0, cap),
        removed: removed.slice(0, cap),
        changed: changed.slice(0, cap),
      });
      meta = {
        added: added.length,
        removed: removed.length,
        changed: changed.length,
        identical: !(added.length || removed.length || changed.length || onlyA.length || onlyB.length),
      };
    } else {
      const countMap = (rows: string[][]) => {
        const m = new Map<string, { r: string[]; c: number }>();
        for (const r of rows) {
          const ks = JSON.stringify(r);
          const cur = m.get(ks);
          if (cur) cur.c++;
          else m.set(ks, { r, c: 1 });
        }
        return m;
      };
      const ca = countMap(ra),
        cb = countMap(rb);
      const removed: string[][] = [],
        added: string[][] = [];
      let identicalRows = 0;
      for (const [ks, { r, c }] of ca) {
        const bc = cb.get(ks)?.c ?? 0;
        identicalRows += Math.min(c, bc);
        for (let i = 0; i < Math.max(0, c - bc); i++) removed.push(r);
      }
      for (const [ks, { r, c }] of cb) {
        const ac = ca.get(ks)?.c ?? 0;
        for (let i = 0; i < Math.max(0, c - ac); i++) added.push(r);
      }
      Object.assign(report, {
        mode: "whole rows",
        identicalRows,
        addedCount: added.length,
        removedCount: removed.length,
        added: added.slice(0, cap),
        removed: removed.slice(0, cap),
      });
      meta = { added: added.length, removed: removed.length, identical: !(added.length || removed.length || onlyA.length || onlyB.length) };
    }
    report.identical = meta.identical;
    return new TextOut(JSON.stringify(report, null, 2), "csv-comparison.json", "application/json", meta);
  },

  "anonymize-csv-columns": async (p, files) => {
    const up = await needInputs(files, 1, 1, CSV_EXT, "CSV file");
    const t = loadTable(up[0], p);
    const cols = resolveCols(p.columns, t.header, true, "columns to anonymize");
    const method = String(p.method ?? "hash");
    const salt = String(p.salt ?? ""),
      hlen = Math.floor(Number(p.hashLength ?? 12));
    const ks = Math.floor(Number(p.keepStart ?? 1)),
      ke = Math.floor(Number(p.keepEnd ?? 0));
    const ch = (String(p.maskChar ?? "*") || "*")[0];
    const prefix = String(p.prefix ?? "ID-") || "ID-",
      label = String(p.redactText ?? "[REDACTED]") || "[REDACTED]";
    const maskStr = (v: string, s: number, e: number) =>
      v.length <= s + e ? ch.repeat(v.length) : v.slice(0, s) + ch.repeat(v.length - s - e) + (e ? v.slice(-e) : "");
    if (method === "remove") {
      const gone = new Set(cols);
      const keep = t.header.map((_, i) => i).filter((i) => !gone.has(i));
      if (!keep.length) throw xErr("EMPTY_TABLE", "That would remove every column.");
      return csvResult(
        t.name,
        keep.map((i) => t.header[i]),
        t.rows.map((r) => keep.map((i) => r[i])),
        t.hasHeader,
        p,
        t.delim,
        "anonymized",
        {
          columnsAnonymized: cols.length,
          method,
        },
      );
    }
    const enc = new TextEncoder();
    const pseudo = new Map<string, string>();
    let changed = 0;
    const rows = t.rows.map((r) => {
      const nr = [...r];
      for (const ci of cols) {
        const v = nr[ci];
        if (!v.trim()) continue;
        let n: string;
        if (method === "hash") n = toHex(sha256(enc.encode(salt + v.trim()))).slice(0, hlen);
        else if (method === "mask") n = maskStr(v, ks, ke);
        else if (method === "maskEmail") {
          const atIdx = v.indexOf("@");
          n = atIdx !== -1 ? maskStr(v.slice(0, atIdx), Math.min(ks || 1, 3), 0) + v.slice(atIdx) : maskStr(v, ks, ke);
        } else if (method === "redact") n = label;
        else {
          const pk = `${ci}\0${v.trim().toLowerCase()}`;
          if (!pseudo.has(pk)) pseudo.set(pk, `${prefix}${String(pseudo.size + 1).padStart(4, "0")}`);
          n = pseudo.get(pk)!;
        }
        nr[ci] = n;
        changed++;
      }
      return nr;
    });
    return csvResult(t.name, t.header, rows, t.hasHeader, p, t.delim, "anonymized", {
      columnsAnonymized: cols.length,
      cellsChanged: changed,
      method,
      ...(method === "hash" && !salt
        ? {
            note: "No salt was set. Short or guessable values (such as phone numbers) can be recovered by trying every possibility. Add a secret salt for stronger protection.",
          }
        : {}),
    });
  },

  "csv-to-sql-inserts": async (p, files) => {
    const up = await needInputs(files, 1, 1, CSV_EXT, "CSV file");
    const t = loadTable(up[0], p);
    const dialect = String(p.dialect ?? "standard");
    const rawTable = (String(p.tableName ?? "").trim() || asciiStem(t.name, "data").replace(/-/g, "_") || "data").trim();
    const parts = rawTable
      .split(".")
      .filter((x) => x.trim())
      .slice(0, 3);
    const table = (parts.length ? parts : ["data"]).map((x) => sqlIdent(x, dialect)).join(".");
    const batch = Math.floor(Number(p.batchSize ?? 100));
    const nullEmpty = p.nullEmpty !== false;
    if (t.rows.length > 500_000) throw xErr("TOO_MANY_ROWS", "This file has more than 500,000 rows, which is too many for one SQL script.");
    const cols = t.header.map((h) => sqlIdent(h, dialect));
    const kinds = t.header.map((_, i) => {
      const k = columnType(t.rows.map((r) => r[i]));
      return k === "integer" || k === "number" || k === "date" ? k : "text";
    });
    const out = [`-- Generated by Shadow Tools: ${t.rows.length} rows, ${cols.length} columns (${dialect})`];
    if (p.createTable !== false) {
      const types = SQL_TYPES[dialect];
      out.push(`CREATE TABLE ${table} (\n  ${cols.map((c, i) => `${c} ${types[kinds[i]]}`).join(",\n  ")}\n);`);
    }
    const valFn = (i: number, v: string) => {
      if (v.trim() === "" && nullEmpty) return "NULL";
      const s = v.trim();
      if ((kinds[i] === "integer" || kinds[i] === "number") && /^[+-]?(0|[1-9]\d*)(\.\d+)?([eE][+-]?\d+)?$/.test(s)) {
        return s.replace(/^\+/, "");
      }
      return sqlString(v, dialect);
    };
    const head = `INSERT INTO ${table} (${cols.join(", ")}) VALUES`;
    for (let i = 0; i < t.rows.length; i += batch) {
      const chunk = t.rows.slice(i, i + batch);
      out.push(`${head}\n  ${chunk.map((r) => `(${r.map((c, j) => valFn(j, c)).join(", ")})`).join(",\n  ")};`);
    }
    return new TextOut(out.join("\n") + "\n", `${asciiStem(t.name, "data")}.sql`, "text/plain", {
      rows: t.rows.length,
      columns: cols.length,
      dialect,
      statements: Math.ceil(t.rows.length / batch),
    });
  },

  "csv-to-markdown-table": async (p, files) => {
    const up = await needInputs(files, 1, 1, CSV_EXT, "CSV file");
    const t = loadTable(up[0], p);
    if (t.rows.length > 50_000) throw xErr("TOO_MANY_ROWS", "Markdown tables are limited to 50,000 rows. Split the file first.");
    const align = String(p.align ?? "auto"),
      pretty = Boolean(p.pretty);
    const head = t.header.map(mdCell);
    const body = t.rows.map((r) => r.map(mdCell));
    const marks = head.map((_, i) =>
      align === "auto" ? (["integer", "number"].includes(columnType(t.rows.map((r) => r[i]))) ? "right" : "left") : align,
    );
    const widths = head.map((h, i) => (pretty ? Math.max(3, h.length, ...body.map((r) => r[i].length)) : 3));
    const line = (cells: string[]) => `| ${cells.map((c, i) => c.padEnd(widths[i])).join(" | ")} |`;
    const sep = (a: string, w: number) =>
      a === "left" ? ":" + "-".repeat(w - 1) : a === "right" ? "-".repeat(w - 1) + ":" : ":" + "-".repeat(w - 2) + ":";
    const lines = [line(head), `| ${marks.map((a, i) => sep(a, widths[i])).join(" | ")} |`, ...body.map(line)];
    return new TextOut(lines.join("\n") + "\n", `${asciiStem(t.name, "data")}.md`, "text/markdown", {
      rows: t.rows.length,
      columns: head.length,
    });
  },

  "csv-to-html-table": async (p, files) => {
    const up = await needInputs(files, 1, 1, CSV_EXT, "CSV file");
    const t = loadTable(up[0], p);
    if (t.rows.length > 100_000) throw xErr("TOO_MANY_ROWS", "HTML tables are limited to 100,000 rows. Split the file first.");
    const caption = String(p.caption ?? "").trim();
    const parts = ["<table>"];
    if (caption) parts.push(`<caption>${escHtml(caption)}</caption>`);
    parts.push(`<thead><tr>${t.header.map((h) => `<th>${escHtml(h)}</th>`).join("")}</tr></thead>`, "<tbody>");
    for (const r of t.rows) parts.push(`<tr>${r.map((c) => `<td>${escHtml(c)}</td>`).join("")}</tr>`);
    parts.push("</tbody>", "</table>");
    const table = parts.join("\n");
    const page =
      p.fullPage !== false
        ? `<!DOCTYPE html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width, initial-scale=1">\n<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'">\n<title>${escHtml(asciiStem(t.name, "data"))}</title>\n<style>body{font-family:system-ui,'Noto Sans','Noto Sans Khmer',sans-serif;margin:1.5rem}table{border-collapse:collapse}td,th{border:1px solid #bbb;padding:.3rem .6rem;text-align:left;vertical-align:top}th{background:#f2f2f2}${p.zebra !== false ? "tbody tr:nth-child(even){background:#fafafa}" : ""}</style>\n</head>\n<body>\n${table}\n</body>\n</html>\n`
        : table + "\n";
    return new FileOut(new Blob([page], { type: "application/octet-stream" }), `${asciiStem(t.name, "data")}.html`, {
      rows: t.rows.length,
      columns: t.header.length,
    });
  },

  "csv-to-ndjson": async (p, files) => {
    const up = await needInputs(files, 1, 1, CSV_EXT, "CSV file");
    const t = loadTable(up[0], p);
    const typed = p.types !== "text",
      emptyNull = Boolean(p.emptyAsNull);
    const coerce = (v: string): unknown => {
      if (v === "" && emptyNull) return null;
      if (!typed) return v;
      if (v === "true") return true;
      if (v === "false") return false;
      if (/^-?(0|[1-9]\d{0,14})$/.test(v)) return Number(v);
      if (/^-?(0|[1-9]\d{0,14})\.\d{1,14}$/.test(v)) return Number(v);
      return v;
    };
    if (!t.rows.length) throw xErr("EMPTY_TABLE", "There are no data rows to convert.");
    const lines = t.rows.map((r) => JSON.stringify(Object.fromEntries(t.header.map((h, i) => [h, coerce(r[i])]))));
    return new TextOut(lines.join("\n") + "\n", `${asciiStem(t.name, "data")}.ndjson`, "application/x-ndjson", {
      rows: lines.length,
      columns: t.header.length,
    });
  },

  "ndjson-to-csv": async (p, files) => {
    const up = await needInputs(files, 1, 1, ND_EXT);
    if (looksBinary(up[0].bytes)) throw xErr("BINARY_FILE", "This does not look like a text file (it contains binary data).");
    const [text] = decodeText(up[0].bytes, "auto");
    const records = readNdjson(text);
    const flatten = p.flatten !== false;
    const cols: string[] = [];
    const colSet = new Set<string>();
    const flatRows: Array<Record<string, unknown>> = [];
    const flat = (val: unknown, prefix: string, out: Record<string, unknown>, depth = 0) => {
      if (val && typeof val === "object" && !Array.isArray(val) && flatten && depth < 10 && Object.keys(val).length) {
        for (const [k, v] of Object.entries(val)) flat(v, prefix ? `${prefix}.${k}` : k, out, depth + 1);
      } else {
        out[prefix] = val;
      }
    };
    records.forEach((rec, idx) => {
      if (!rec || typeof rec !== "object" || Array.isArray(rec)) {
        throw xErr("NOT_TABULAR", `Line ${idx + 1} is not a JSON object. Each line must look like {"name": "value"} to become a CSV row.`);
      }
      const row: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(rec)) flat(v, k, row);
      for (const k of Object.keys(row)) {
        if (!colSet.has(k)) {
          if (cols.length >= 2000) throw xErr("TOO_MANY_COLUMNS", "The records have more than 2,000 different fields.");
          colSet.add(k);
          cols.push(k);
        }
      }
      flatRows.push(row);
    });
    const cell = (v: unknown) => {
      if (v === null || v === undefined) return "";
      if (typeof v === "boolean") return v ? "true" : "false";
      if (typeof v === "object") return JSON.stringify(v);
      return String(v);
    };
    const rows = flatRows.map((r) => cols.map((k) => cell(r[k])));
    const d = DELIMS[String(p.outDelimiter ?? "comma")] ?? ",";
    checkSize(rows, cols.length);
    const ext = d === "\t" ? ".tsv" : ".csv";
    return new TextOut(csvBytesText(cols, rows, p, d), `${asciiStem(up[0].name, "data")}${ext}`, "text/csv", {
      rows: rows.length,
      columns: cols.length,
    });
  },

  "json-to-ndjson": async (p, files) => {
    const up = await needInputs(files, 1, 1, [".json", ".txt"]);
    if (looksBinary(up[0].bytes)) throw xErr("BINARY_FILE", "This does not look like a text file (it contains binary data).");
    const [text] = decodeText(up[0].bytes, "auto");
    let doc: unknown;
    try {
      doc = JSON.parse(text.replace(/^\ufeff/, ""));
    } catch {
      throw xErr("INVALID_JSON", "This is not valid JSON.");
    }
    const path = String(p.arrayKey ?? "").trim();
    if (doc && typeof doc === "object" && !Array.isArray(doc)) {
      const obj = doc as Record<string, unknown>;
      if (path) {
        if (!Array.isArray(obj[path])) throw xErr("NOT_TABULAR", `The key '${path.slice(0, 40)}' is not a list in this JSON.`);
        doc = obj[path];
      } else {
        const lists = Object.keys(obj).filter((k) => Array.isArray(obj[k]));
        if (lists.length !== 1)
          throw xErr(
            "NOT_TABULAR",
            "This JSON is not a list of records. Use a file that starts with [ ... ], or type the key that holds the list.",
          );
        doc = obj[lists[0]];
      }
    }
    if (!Array.isArray(doc)) throw xErr("NOT_TABULAR", "This JSON is not a list of records. Use a file that starts with [ ... ].");
    if (!doc.length) throw xErr("EMPTY_TABLE", "The list is empty.");
    if (doc.length > MAX_ROWS) throw xErr("TOO_MANY_ROWS", `This list has more than ${commaNum(MAX_ROWS)} records.`);
    return new TextOut(
      doc.map((x) => JSON.stringify(x)).join("\n") + "\n",
      `${asciiStem(up[0].name, "data")}.ndjson`,
      "application/x-ndjson",
      {
        records: doc.length,
      },
    );
  },

  "ndjson-to-json": async (p, files) => {
    const up = await needInputs(files, 1, 1, [".ndjson", ".jsonl", ".txt", ".json"]);
    if (looksBinary(up[0].bytes)) throw xErr("BINARY_FILE", "This does not look like a text file (it contains binary data).");
    const [text] = decodeText(up[0].bytes, "auto");
    const records = readNdjson(text);
    const body = p.pretty !== false ? JSON.stringify(records, null, 2) : JSON.stringify(records);
    return new TextOut(body + "\n", `${asciiStem(up[0].name, "data")}.json`, "application/json", { records: records.length });
  },

  "generate-mock-csv-data": async (p, files) => {
    if (files.length) throw xErr("WRONG_FILE_COUNT", "This tool does not take files.");
    const n = Math.floor(Number(p.rows ?? 100));
    const seed = Math.floor(Number(p.seed ?? 1));
    const khmer = p.nameStyle === "khmer";
    const rnd = new Rng(new PyRandom(seed), false);
    const first = khmer ? FIRST_KH : FIRST_EN,
      last = khmer ? LAST_KH : LAST_EN,
      cities = khmer ? CITIES_KH : CITIES_EN;

    const spec = String(p.columns ?? DEFAULT_COLUMNS) || DEFAULT_COLUMNS;
    const items: string[] = [];
    let depth = 0,
      cur = "";
    for (const ch of spec) {
      if (ch === "(") depth++;
      else if (ch === ")") depth = Math.max(0, depth - 1);
      if ((ch === "," || ch === "\n") && depth === 0) {
        if (cur.trim()) items.push(cur.trim());
        cur = "";
      } else cur += ch;
    }
    if (cur.trim()) items.push(cur.trim());
    if (!items.length) throw xErr("MISSING_OPTION", "List the columns to generate.");
    if (items.length > 50) throw xErr("TOO_MANY_COLUMNS", "Choose at most 50 columns.");

    const parseRange = (args: string | undefined, def: [number, number]): [number, number] => {
      if (!args || !args.trim()) return def;
      const m = /^\s*(-?\d+(?:\.\d+)?)\s*(?:-|\.\.|,)\s*(-?\d+(?:\.\d+)?)\s*(?:,\s*(\d+))?\s*$/.exec(args);
      if (!m) throw xErr("INVALID_OPTION", `Could not read the range '(${args.slice(0, 30)})'. Write it like int(1-100).`);
      const a = Number(m[1]),
        b = Number(m[2]);
      return [Math.min(a, b), Math.max(a, b)];
    };
    const parseDateRange = (args: string | undefined): [{ y: number; m: number; d: number }, number] => {
      let d1 = { y: 2015, m: 1, d: 1 },
        d2 = { y: 2025, m: 12, d: 31 };
      if (args && args.trim()) {
        const m = /^\s*(\d{4})-(\d{2})-(\d{2})\s*(?:\.\.|,|to)\s*(\d{4})-(\d{2})-(\d{2})\s*$/.exec(args);
        if (!m)
          throw xErr("INVALID_OPTION", `Could not read the dates '(${args.slice(0, 40)})'. Write it like date(2020-01-01..2024-12-31).`);
        d1 = { y: Number(m[1]), m: Number(m[2]), d: Number(m[3]) };
        d2 = { y: Number(m[4]), m: Number(m[5]), d: Number(m[6]) };
      }
      const ms1 = Date.UTC(d1.y, d1.m - 1, d1.d),
        ms2 = Date.UTC(d2.y, d2.m - 1, d2.d);
      const lo = ms1 <= ms2 ? d1 : d2;
      const span = Math.round(Math.abs(ms2 - ms1) / 86400000);
      return [lo, span];
    };

    const names: string[] = [];
    const gens: Array<() => string> = [];
    for (const item of items) {
      const m = /^(?:([^:()]+?)\s*:\s*)?([A-Za-z]+)(?:\(([^)]*)\))?$/.exec(item);
      if (!m) throw xErr("INVALID_OPTION", `Could not read '${item.slice(0, 40)}'. Write it like age:int(18-65) or email.`);
      const typ = m[2].toLowerCase(),
        args = m[3],
        name = (m[1] ?? m[2]).trim();
      names.push(name);
      if (typ === "sequence" || typ === "id") {
        let lo = 1,
          step = 1;
        if (args && args.trim()) {
          const bits = args.split(",").map((b) => Number(b.trim()));
          if (bits.some((x) => !Number.isInteger(x))) throw xErr("INVALID_OPTION", "sequence(start, step) needs whole numbers.");
          lo = bits[0];
          step = bits.length > 1 ? bits[1] : 1;
        }
        let val = lo;
        gens.push(() => {
          const s = String(val);
          val += step;
          return s;
        });
      } else if (typ === "uuid") {
        gens.push(() => {
          const x = rnd.getrandbits(128);
          const hex = x.toString(16).padStart(32, "0");
          const vHex = hex.slice(0, 12) + "4" + hex.slice(13, 16) + ((parseInt(hex[16], 16) & 0x3) | 0x8).toString(16) + hex.slice(17);
          return `${vHex.slice(0, 8)}-${vHex.slice(8, 12)}-${vHex.slice(12, 16)}-${vHex.slice(16, 20)}-${vHex.slice(20)}`;
        });
      } else if (typ === "int" || typ === "integer") {
        const [a, b] = parseRange(args, [0, 1000]);
        gens.push(() => String(rnd.randint(Math.trunc(a), Math.trunc(b))));
      } else if (typ === "decimal" || typ === "float" || typ === "number") {
        const [a, b] = parseRange(args, [0, 1000]);
        const pm = /,\s*(\d+)\s*$/.exec(args ?? "");
        const places = pm ? Math.min(Number(pm[1]), 8) : 2;
        gens.push(() => (a + (b - a) * rnd.random()).toFixed(places));
      } else if (typ === "bool" || typ === "boolean") {
        gens.push(() => rnd.choice(["true", "false"]));
      } else if (typ === "date") {
        const [d0, span] = parseDateRange(args);
        gens.push(() => iso(addDays(d0, rnd.randint(0, span))));
      } else if (typ === "datetime") {
        const [d0, span] = parseDateRange(args);
        gens.push(() => {
          const dStr = iso(addDays(d0, rnd.randint(0, span)));
          const hh = String(rnd.randint(0, 23)).padStart(2, "0");
          const mm = String(rnd.randint(0, 59)).padStart(2, "0");
          const ss = String(rnd.randint(0, 59)).padStart(2, "0");
          return `${dStr} ${hh}:${mm}:${ss}`;
        });
      } else if (typ === "firstname") gens.push(() => rnd.choice(first));
      else if (typ === "lastname") gens.push(() => rnd.choice(last));
      else if (typ === "fullname" || typ === "name") gens.push(() => `${rnd.choice(first)} ${rnd.choice(last)}`);
      else if (typ === "email")
        gens.push(() => `${rnd.choice(first).toLowerCase()}.${rnd.choice(last).toLowerCase()}${rnd.randint(1, 99)}@example.com`);
      else if (typ === "phone") {
        gens.push(
          khmer
            ? () => `+855 ${rnd.choice([12, 15, 16, 17, 69, 77, 85, 92, 96])} ${rnd.randint(100, 999)} ${rnd.randint(100, 999)}`
            : () => `+1 555-01${String(rnd.randint(0, 99)).padStart(2, "0")}`,
        );
      } else if (typ === "city") gens.push(() => rnd.choice(cities));
      else if (typ === "country") gens.push(() => rnd.choice(COUNTRIES));
      else if (typ === "company") gens.push(() => `${rnd.choice(last)} ${rnd.choice(SUFFIX)}`);
      else if (typ === "word") gens.push(() => rnd.choice(WORDS));
      else if (typ === "sentence") {
        gens.push(() => {
          const k = rnd.randint(5, 10);
          const s = Array.from({ length: k }, () => rnd.choice(WORDS)).join(" ");
          return s[0].toUpperCase() + s.slice(1) + ".";
        });
      } else if (typ === "choice") {
        const opts = (args ?? "")
          .split("|")
          .map((x) => x.trim())
          .filter(Boolean);
        if (opts.length < 2) throw xErr("INVALID_OPTION", "choice(a|b|c) needs at least two options separated by |.");
        gens.push(() => rnd.choice(opts));
      } else {
        throw xErr(
          "INVALID_OPTION",
          `Unknown column type '${typ.slice(0, 30)}'. Types: sequence, uuid, int, decimal, bool, date, datetime, firstName, lastName, fullName, email, phone, city, country, company, word, sentence, choice.`,
        );
      }
    }
    if (n * gens.length > 2_000_000) throw xErr("TOO_MANY_ROWS", "That would make more than 2 million cells. Use fewer rows or columns.");
    const rows = Array.from({ length: n }, () => gens.map((g) => g()));
    const d = DELIMS[String(p.outDelimiter ?? "comma")] ?? ",";
    const ext = d === "\t" ? ".tsv" : ".csv";
    const outOpts = { protect: p.protect !== undefined ? Boolean(p.protect) : false, bom: p.bom !== undefined ? Boolean(p.bom) : true };
    return new TextOut(csvBytesText(uniqueHeaders(names), rows, outOpts, d), `mock-data${ext}`, "text/csv", {
      rows: n,
      columns: gens.length,
      seed,
    });
  },
});
