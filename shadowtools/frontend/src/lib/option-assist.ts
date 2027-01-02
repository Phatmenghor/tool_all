/* Suggestions for option boxes that expect an expression, a path or a field name. Everything offered here must be
 * accepted by the engine that reads the option (tools/client/json, tools/client/csv); option-assist.test.ts runs them. */

export type AssistKind =
  | "expression" // evaluator: paths from the whole document
  | "condition" // array filter: paths from one item
  | "jsonpath"
  | "jmespath"
  | "pointer"
  | "itemPath" // one dotted path inside each item
  | "numberPath" // the same, numbers only
  | "itemName" // one key of the items
  | "anyName" // one key, anywhere
  | "arrayKey" // one key of objects that sit in a list
  | "nameList" // key names anywhere
  | "leafNameList" // key names that hold a value
  | "nameOrPathList" // key names or dotted paths
  | "primaryKey"
  | "column" // one table column from JSON
  | "columnList"
  | "csvColumn"
  | "csvColumnList";

const OPTIONS: Record<string, Record<string, AssistKind>> = {
  "json-expression-evaluator": { expression: "expression" },
  "json-array-filter": { condition: "condition" },
  "jsonpath-tester": { query: "jsonpath" },
  "jmespath-tester": { query: "jmespath" },
  "json-query-editor": { query: "jsonpath" },
  "json-pointer-tester": { pointer: "pointer" },
  "json-sort-array": { by: "itemPath" },
  "json-remove-duplicates": { by: "itemPath" },
  "json-array-group-by": { key: "itemPath" },
  "json-array-aggregator": { field: "numberPath", groupBy: "itemPath" },
  "json-array-to-object": { key: "itemName" },
  "json-value-extractor": { key: "anyName" },
  "json-diff": { arrayKey: "arrayKey" },
  "json-compare": { arrayKey: "arrayKey" },
  "json-filter": { keys: "nameList" },
  "json-mask-sensitive-data": { fields: "leafNameList" },
  "json-anonymizer": { fields: "nameOrPathList" },
  "json-redactor": { fields: "nameOrPathList" },
  "json-table-viewer": { sortBy: "column" },
  "json-to-sql": { keys: "columnList", primaryKey: "primaryKey" },
  "json-to-sql-update": { keys: "columnList" },
  "json-to-sql-create-table": { primaryKey: "primaryKey" },
  "json-to-jpa-entity": { primaryKey: "primaryKey" },
  "json-to-prisma-schema": { primaryKey: "primaryKey" },
  "filter-csv-rows": { column: "csvColumn", column2: "csvColumn" },
  "sort-csv-rows": { column: "csvColumn", column2: "csvColumn" },
  "split-csv-file": { column: "csvColumn" },
  "deduplicate-csv-rows": { columns: "csvColumnList" },
};

export function assistKind(slug: string, name: string, values: Record<string, unknown>): AssistKind | null {
  const kind = OPTIONS[slug]?.[name] ?? null;
  if (slug === "json-query-editor" && kind) return values.language === "jmespath" ? "jmespath" : "jsonpath";
  return kind;
}

export const isListKind = (k: AssistKind) => k.endsWith("List");
export const isCsvKind = (k: AssistKind) => k.startsWith("csv");

export type RowGroup = "pick" | "calculate" | "compare" | "text" | "check" | "combine" | "sort";

/** One ready-to-run line: the code, and the message key under optionAssist.row that says what it does. */
export interface Row {
  code: string;
  desc: string;
  group: RowGroup;
}

export interface Suggestions {
  fields: string[];
  rows: Row[];
}

/** Used when neither the visitor nor the tool has data: query tools read the object, the rest read its list. */
export function fallbackSample(kind: AssistKind): string {
  const items = [
    { id: 1, name: "Sok", city: "Phnom Penh", price: 12.5, active: true },
    { id: 2, name: "Dara", city: "Siem Reap", price: 7, active: false },
  ];
  const doc = ["expression", "jsonpath", "jmespath", "pointer", "anyName", "nameList", "leafNameList", "nameOrPathList"].includes(kind);
  return JSON.stringify(doc ? { shop: "ShadowTools", items } : items, null, 2);
}

type Json = null | boolean | number | string | Json[] | { [k: string]: Json };
const ITEM = Symbol("item"); // "any item of this list"
type Seg = string | typeof ITEM;
interface Found {
  segs: Seg[];
  value: Json;
}

const MAX_PARSE = 1_000_000;
const MAX_FOUND = 300;
const IDENT = /^[A-Za-z_]\w*$/;
const isObj = (v: unknown): v is { [k: string]: Json } => typeof v === "object" && v !== null && !Array.isArray(v);
const isSimple = (v: Json) => v === null || typeof v !== "object";
const unique = <T>(list: T[]) => [...new Set(list)];

/** Every key in the document once, in reading order, with the first value seen for it. */
function collect(root: Json): Found[] {
  const found: Found[] = [];
  const seen = new Set<string>();
  const go = (v: Json, segs: Seg[]) => {
    if (segs.length > 8 || found.length >= MAX_FOUND) return;
    if (Array.isArray(v)) v.slice(0, 20).forEach((x) => go(x, [...segs, ITEM]));
    else if (isObj(v))
      for (const k of Object.keys(v)) {
        const path = [...segs, k];
        const id = JSON.stringify(path.map((s) => (s === ITEM ? 0 : s)));
        if (!seen.has(id) && found.length < MAX_FOUND) {
          seen.add(id);
          found.push({ segs: path, value: v[k] });
        }
        go(v[k], path);
      }
  };
  go(root, []);
  return found;
}

/** The evaluator's own paths: a dot steps through one list (not two); other names need ["..."]. */
export function expressionPath(segs: Seg[]): string | null {
  let out = "";
  let lists = 0;
  for (const s of segs) {
    if (s === ITEM) {
      if (++lists > 1) return null;
      if (!out) out = "$";
      continue;
    }
    // Across a list only plain ".name" works, and ".length" would count the list instead.
    if (lists && (!IDENT.test(s) || s === "length")) return null;
    if (!out) out = IDENT.test(s) && !["true", "false", "null"].includes(s) ? s : `$[${JSON.stringify(s)}]`;
    else out += IDENT.test(s) ? `.${s}` : `[${JSON.stringify(s)}]`;
  }
  return out || "$";
}

function jsonPathOf(segs: Seg[]): string | null {
  let out = "$";
  for (const s of segs) {
    if (s === ITEM) out += "[*]";
    else if (/^[\p{L}\p{N}_$-]+$/u.test(s)) out += `.${s}`;
    else if (/["'\\\u0000-\u001f]/.test(s)) return null;
    else out += `["${s}"]`;
  }
  return out;
}

function jmesPathOf(segs: Seg[]): string {
  let out = "";
  for (const s of segs) {
    if (s === ITEM) out += "[*]";
    else out += (out ? "." : "") + (IDENT.test(s) ? s : JSON.stringify(s));
  }
  return out || "@";
}

const pointerOf = (segs: Seg[]) => segs.map((s) => "/" + (s === ITEM ? "0" : s.replace(/~/g, "~0").replace(/\//g, "~1"))).join("");

function dottedPath(segs: Seg[]): string | null {
  let out = "";
  for (const s of segs) {
    if (s === ITEM) return null;
    if (/[.[\]]/.test(s) || /^[/$]/.test(s)) out += `[${JSON.stringify(s)}]`;
    else out += (out ? "." : "") + s;
  }
  return out || null;
}

/** For a list of records, the paths of one record (the leading "any item" removed). */
const insideItems = (root: Json, found: Found[]) => (Array.isArray(root) ? found.map((f) => ({ ...f, segs: f.segs.slice(1) })) : []);

const str = (v: Json) => typeof v === "string" && v.length > 0 && v.length <= 24 && !/[\u0000-\u001f\\"'`\]]/.test(v);
const half = (n: number) => Math.floor(n / 2);

type Named = { path: string; value: Json };
const named = (found: Found[], make: (s: Seg[]) => string | null): Named[] =>
  found.flatMap((f) => {
    const path = f.segs.length ? make(f.segs) : null;
    return path ? [{ path, value: f.value }] : [];
  });

const row = (group: RowGroup, code: string, desc: string): Row => ({ group, code, desc });
const q = (v: Json) => JSON.stringify(v);
const first = (v: Json) => Array.from(v as string)[0];
const last = (v: Json) => Array.from(v as string).slice(-1)[0];

/** Ready lines built from real fields, for the two expression boxes. `list` is in the box's own path syntax. */
function expressionRows(list: Named[], numList: Named | undefined, condition: boolean): Row[] {
  const scalars = list.filter((f) => isSimple(f.value) && !f.path.includes("$."));
  const inList = (f: Named) => Boolean(numList) && f.path === numList!.path;
  const num = scalars.find((f) => typeof f.value === "number" && !inList(f));
  const text = scalars.find((f) => str(f.value) && !inList(f));
  const bool = scalars.find((f) => typeof f.value === "boolean");
  const arr = list.find((f) => Array.isArray(f.value));
  const obj = list.find((f) => isObj(f.value));
  const rows: (Row | false | undefined)[] = [];
  const n = num?.value as number;
  if (!condition) {
    rows.push(...list.map((f) => row("pick", f.path, Array.isArray(f.value) ? "wholeList" : "value")));
    if (numList) {
      const p = numList.path;
      const h = half(numList.value as number);
      rows.push(
        row("calculate", `sum(${p})`, "sum"),
        row("calculate", `avg(${p})`, "avg"),
        row("calculate", `max(${p})`, "max"),
        row("calculate", `min(${p})`, "min"),
        row("compare", `sum(${p}) > ${h}`, "greater"),
      );
    }
    if (arr) rows.push(row("calculate", `len(${arr.path})`, "count"));
    if (num) rows.push(row("calculate", `${num.path} * 2`, "times"));
  }
  rows.push(
    num && row("compare", `${num.path} >= ${n}`, "atLeast"),
    num && row("compare", `${num.path} > ${half(n)}`, "greater"),
    text && row("compare", `${text.path} == ${q(text.value)}`, "equals"),
    text && row("compare", `${text.path} != ${q(text.value)}`, "notEquals"),
    bool && row("compare", `${bool.path} == ${String(bool.value)}`, "equals"),
    text && row("text", `contains(${text.path}, ${q(first(text.value))})`, "contains"),
    text && row("text", `startsWith(${text.path}, ${q(first(text.value))})`, "starts"),
    text && row("text", `endsWith(${text.path}, ${q(last(text.value))})`, "ends"),
    text && /^[A-Za-z0-9]/.test(text.value as string) && row("text", `${text.path} =~ ${q("^" + first(text.value))}`, "pattern"),
    !condition && text && row("text", `upper(${text.path})`, "upper"),
    num && text && row("combine", `${num.path} >= ${n} && ${text.path} == ${q(text.value)}`, "and"),
    num && text && row("combine", `${num.path} > ${n} || ${text.path} == ${q(text.value)}`, "or"),
    text && row("combine", `!contains(${text.path}, ${q(first(text.value))})`, "not"),
    !condition && num && row("combine", `${num.path} > ${half(n)} ? "high" : "low"`, "choose"),
    (num ?? text) && row("check", `exists(${(num ?? text)!.path})`, "exists"),
    !condition && (num ?? text) && row("check", `type(${(num ?? text)!.path})`, "type"),
    !condition && obj && row("check", `keys(${obj.path})`, "keys"),
  );
  return rows.filter((r): r is Row => Boolean(r));
}

function queryRows(kind: "jsonpath" | "jmespath", found: Found[]): Row[] {
  const make = kind === "jsonpath" ? jsonPathOf : jmesPathOf;
  const rows: Row[] = named(found, make).map((f) => row("pick", f.path, f.path.includes("[*]") ? "everyItem" : "value"));
  const inList = found.filter((f) => f.segs.includes(ITEM) && f.segs.indexOf(ITEM) === f.segs.length - 2 && make(f.segs));
  const num = inList.find((f) => typeof f.value === "number");
  const anchor = num ?? inList[0];
  if (!anchor) return rows;
  const segs = anchor.segs.slice(0, anchor.segs.indexOf(ITEM));
  const text = inList.find((f) => str(f.value) && JSON.stringify(f.segs.slice(0, -2)) === JSON.stringify(anchor.segs.slice(0, -2)));
  const base = segs.length ? make(segs)! : kind === "jsonpath" ? "$" : "";
  rows.push(row("pick", `${base}[0]`, "firstItem"), row("pick", `${base}[-1]`, "lastItem"), row("pick", `${base}[0:2]`, "firstTwo"));
  const name = (f: Found) => f.segs[f.segs.length - 1] as string;
  if (num && IDENT.test(name(num))) {
    const k = name(num);
    const h = half(num.value as number);
    const all = make(num.segs)!;
    if (kind === "jsonpath") {
      rows.push(row("compare", `${base}[?(@.${k} >= ${h})]`, "whereAtLeast"), row("pick", `$..${k}`, "deep"));
    } else {
      rows.push(
        row("compare", `${base}[?${k} >= \`${h}\`]`, "whereAtLeast"),
        row("calculate", `sum(${all})`, "sum"),
        row("calculate", `avg(${all})`, "avg"),
        row("calculate", `max(${all})`, "max"),
        row("calculate", `min(${all})`, "min"),
        row("sort", `sort_by(${base || "@"}, &${k})`, "sortBy"),
        row("sort", `max_by(${base || "@"}, &${k})`, "maxBy"),
        row("sort", `${all} | [0]`, "pipe"),
      );
    }
  }
  if (text && IDENT.test(name(text))) {
    const k = name(text);
    rows.push(
      kind === "jsonpath"
        ? row("compare", `${base}[?(@.${k} == ${q(text.value)})]`, "whereEquals")
        : row("compare", `${base}[?${k} == '${text.value as string}']`, "whereEquals"),
    );
  }
  if (kind === "jmespath") rows.push(row("calculate", `length(${base || "@"})`, "count"));
  return rows;
}

/** Column names the way the table and SQL tools build them: nested objects joined with a dot. */
function tableColumns(root: Json): string[] {
  const items: Json[] = Array.isArray(root) ? root : [root];
  const cols = new Set<string>();
  for (const it of items.slice(0, 200)) {
    if (!isObj(it)) continue;
    const go = (x: { [k: string]: Json }, prefix: string) => {
      for (const [k, v] of Object.entries(x)) {
        if (isObj(v) && Object.keys(v).length) go(v, `${prefix}${k}.`);
        else cols.add(prefix + k);
      }
    };
    go(it, "");
  }
  return [...cols];
}

const listable = (name: string) => name.trim() === name && name !== "" && !/[,\n]/.test(name);
const NONE: Suggestions = { fields: [], rows: [] };

const fieldRows = (fields: string[]): Row[] => fields.map((f) => row("pick", f, "useField"));

/** null when the input is not JSON (yet). */
export function suggestJson(kind: AssistKind, input: string): Suggestions | null {
  if (input.length > MAX_PARSE) return null;
  let root: Json;
  try {
    root = JSON.parse(input) as Json;
  } catch {
    return null;
  }
  const found = collect(root);
  const key = (f: Found) => f.segs[f.segs.length - 1] as string;
  const only = (fields: string[]): Suggestions => ({ fields: unique(fields), rows: fieldRows(unique(fields)) });
  const built = (fields: string[], rows: Row[]): Suggestions => ({
    fields: unique(fields),
    rows: [...new Map(rows.map((r) => [r.code, r])).values()],
  });
  switch (kind) {
    case "expression": {
      const list = named(found, expressionPath);
      const listNum = found.find((f) => f.segs.includes(ITEM) && typeof f.value === "number" && expressionPath(f.segs));
      const numList = listNum && { path: expressionPath(listNum.segs)!, value: listNum.value };
      // A path that runs through a list gives all its values, not one, so it only serves the list functions.
      const single = named(
        found.filter((f) => !f.segs.includes(ITEM)),
        expressionPath,
      );
      const rows = [
        ...list.filter((f) => !single.some((s) => s.path === f.path)).map((f) => row("pick", f.path, "everyItem")),
        ...expressionRows(single, numList, false),
      ];
      return built(
        list.map((f) => f.path),
        rows,
      );
    }
    case "condition": {
      const list = named(
        insideItems(root, found).filter((f) => !f.segs.includes(ITEM)),
        expressionPath,
      );
      return built(
        list.map((f) => f.path),
        expressionRows(list, undefined, true),
      );
    }
    case "jsonpath":
    case "jmespath": {
      const make = kind === "jsonpath" ? jsonPathOf : jmesPathOf;
      return built(
        named(found, make).map((f) => f.path),
        queryRows(kind, found),
      );
    }
    case "pointer":
      return only(found.map((f) => pointerOf(f.segs)));
    case "itemPath":
    case "numberPath": {
      const list = named(insideItems(root, found), dottedPath);
      return only(list.filter((f) => (kind === "numberPath" ? typeof f.value === "number" : isSimple(f.value))).map((f) => f.path));
    }
    case "itemName":
      return only(
        insideItems(root, found)
          .filter((f) => f.segs.length === 1 && isSimple(f.value))
          .map(key),
      );
    case "anyName":
      return only(found.map(key).filter((k) => k.trim() === k));
    case "arrayKey":
      return only(found.filter((f) => f.segs[f.segs.length - 2] === ITEM && isSimple(f.value)).map(key));
    case "nameList":
      return only(found.map(key).filter(listable));
    case "leafNameList":
      return only(
        found
          .filter((f) => isSimple(f.value))
          .map(key)
          .filter(listable),
      );
    case "nameOrPathList": {
      // A path cannot point into a list here, so lists are reached by name.
      const paths = found.filter((f) => f.segs.length > 1 && !f.segs.includes(ITEM) && isSimple(f.value));
      return only([...found.filter((f) => isSimple(f.value)).map(key), ...paths.map((f) => f.segs.join("."))].filter(listable));
    }
    case "primaryKey": {
      const top = Array.isArray(root) ? 2 : 1;
      return only(found.filter((f) => f.segs.length === top && isSimple(f.value) && (top === 1 || f.segs[0] === ITEM)).map(key));
    }
    case "column":
    case "columnList":
      return only(tableColumns(root).filter(listable));
    default:
      return NONE;
  }
}

/** Column choices from a CSV header row. Without a header the tools take column numbers. */
export function suggestCsv(header: string[], hasHeader: boolean): Suggestions {
  const seen = new Set<string>();
  const fields = header.map((h, i) => {
    const usable = hasHeader && listable(h) && !h.includes(";") && !seen.has(h);
    seen.add(h);
    return usable ? h : String(i + 1);
  });
  return { fields, rows: fieldRows(fields) };
}

/** The new option value after picking a suggestion; `caret` is where the cursor is in the box. */
export function insertSuggestion(kind: AssistKind, current: string, picked: string, known: Suggestions, caret = current.length): string {
  if (isListKind(kind)) {
    const items = current
      .split(/[,\n]/)
      .map((s) => s.trim())
      .filter(Boolean);
    return items.includes(picked) ? current : [...items, picked].join(", ");
  }
  if (kind !== "expression" && kind !== "condition") return picked;
  const text = current.trim();
  if (!text || known.fields.includes(text) || known.rows.some((r) => r.code === text)) return picked;
  const before = current.slice(0, caret);
  // After an operator, "(" or "," a field belongs right there; anywhere else it starts a further condition.
  if (/([-+*/%<>!=&|(,?:]|=~)\s*$/.test(before)) return before + picked + current.slice(caret);
  return `${current.trimEnd()} && ${picked}`;
}
