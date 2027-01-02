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

export interface Suggestions {
  fields: string[];
  examples: string[];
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

/** Comparisons and counts built from real fields, for the two expression boxes. */
function expressionExamples(found: Found[], list: Named[]): string[] {
  const numList = found.find((f) => f.segs.includes(ITEM) && typeof f.value === "number" && expressionPath(f.segs));
  const arr = list.find((f) => Array.isArray(f.value));
  const num = list.find((f, i) => typeof f.value === "number" && !found[i]?.segs.includes(ITEM));
  const text = list.find((f) => str(f.value));
  const bool = list.find((f) => typeof f.value === "boolean");
  const out: string[] = [];
  if (arr) out.push(`len(${arr.path})`);
  if (numList) {
    const p = expressionPath(numList.segs)!;
    out.push(`sum(${p})`, `sum(${p}) > ${half(numList.value as number)}`, `max(${p})`);
  }
  if (num) out.push(`${num.path} > ${half(num.value as number)}`);
  if (text) out.push(`${text.path} == ${JSON.stringify(text.value)}`, `upper(${text.path})`);
  if (bool) out.push(`${bool.path} == ${String(bool.value)}`);
  return unique(out).slice(0, 5);
}

function conditionExamples(list: Named[]): string[] {
  const num = list.find((f) => typeof f.value === "number");
  const text = list.find((f) => str(f.value));
  const bool = list.find((f) => typeof f.value === "boolean");
  const a = num && `${num.path} >= ${num.value as number}`;
  const b = text && `${text.path} == ${JSON.stringify(text.value)}`;
  const c = text && `contains(${text.path}, ${JSON.stringify(Array.from(text.value as string)[0])})`;
  const d = bool && `${bool.path} == ${String(bool.value)}`;
  return [a, b, a && b && `${a} && ${b}`, c, d].filter((x): x is string => Boolean(x)).slice(0, 4);
}

function queryExamples(kind: "jsonpath" | "jmespath", found: Found[]): string[] {
  const make = kind === "jsonpath" ? jsonPathOf : jmesPathOf;
  const inList = found.filter((f) => f.segs.includes(ITEM) && make(f.segs));
  const num = inList.find((f) => typeof f.value === "number" && f.segs.indexOf(ITEM) === f.segs.length - 2);
  const pick = num ?? inList.find((f) => f.segs.indexOf(ITEM) === f.segs.length - 2);
  const out: string[] = [];
  if (pick) {
    const list = pick.segs.slice(0, pick.segs.indexOf(ITEM));
    const key = pick.segs[pick.segs.length - 1] as string;
    const base = list.length ? make(list)! : kind === "jsonpath" ? "$" : "";
    out.push(make(pick.segs)!, `${base}[0]`);
    if (num && IDENT.test(key)) {
      const limit = half(num.value as number);
      out.push(kind === "jsonpath" ? `${base}[?(@.${key} >= ${limit})]` : `${base}[?${key} >= \`${limit}\`]`);
      if (kind === "jsonpath") out.push(`$..${key}`);
      else out.push(`sum(${make(pick.segs)})`);
    }
    if (kind === "jmespath") out.push(`length(${base || "@"})`);
  } else {
    const first = found.find((f) => make(f.segs));
    if (first) out.push(make(first.segs)!);
    out.push(kind === "jsonpath" ? "$.*" : "keys(@)");
  }
  return unique(out).slice(0, 5);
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
const NONE: Suggestions = { fields: [], examples: [] };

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
  const only = (fields: string[]): Suggestions => ({ fields: unique(fields), examples: [] });
  switch (kind) {
    case "expression": {
      const list = named(found, expressionPath);
      const kept = found.filter((f) => expressionPath(f.segs));
      return { fields: unique(list.map((f) => f.path)), examples: expressionExamples(kept, list) };
    }
    case "condition": {
      const list = named(
        insideItems(root, found).filter((f) => !f.segs.includes(ITEM)),
        expressionPath,
      );
      return { fields: unique(list.map((f) => f.path)), examples: conditionExamples(list) };
    }
    case "jsonpath":
    case "jmespath": {
      const make = kind === "jsonpath" ? jsonPathOf : jmesPathOf;
      return { fields: unique(named(found, make).map((f) => f.path)), examples: queryExamples(kind, found) };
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
  return { fields, examples: [] };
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
  if (!text || known.fields.includes(text) || known.examples.includes(text)) return picked;
  const before = current.slice(0, caret);
  // After an operator, "(" or "," a field belongs right there; anywhere else it starts a further condition.
  if (/([-+*/%<>!=&|(,?:]|=~)\s*$/.test(before)) return before + picked + current.slice(caret);
  return `${current.trimEnd()} && ${picked}`;
}

const FUNCTIONS: [string, string][] = [
  ["len(list)", "count"],
  ["sum(list) avg(list) min(list) max(list)", "math"],
  ["round(n, 2) floor(n) ceil(n) abs(n)", "round"],
  ["upper(s) lower(s) trim(s)", "case"],
  ['contains(s, "a") startsWith(s, "a") endsWith(s, "a")', "search"],
  ["exists(x) type(x) keys(object)", "inspect"],
];
const OPERATORS: [string, string][] = [
  ["== != > < >= <=", "compare"],
  ["&& || !", "logic"],
  ["+ - * / %", "arithmetic"],
  ['name =~ "^S"', "regex"],
  ['a > 1 ? "yes" : "no"', "choose"],
];

/** "What can I write": code, and the message key that explains it. */
export const SYNTAX: Partial<Record<AssistKind, [string, string][]>> = {
  expression: [["$  list[0]  list.name", "paths"], ...OPERATORS, ...FUNCTIONS],
  condition: [["name  address.city", "itemFields"], ...OPERATORS, ...FUNCTIONS],
  jsonpath: [
    ["$", "root"],
    ['.name  ["two words"]', "child"],
    ["[0]  [-1]  [0:3]", "index"],
    ["[*]  .*", "all"],
    ["..name", "deep"],
    ["[?(@.price > 10)]", "where"],
  ],
  jmespath: [
    ['name  a.b  "two words"', "child"],
    ["[0]  [-1]  [0:3]", "index"],
    ["[*]", "all"],
    ["[?price > `10`]  [?city == 'x']", "where"],
    ["length(x) sum(x) max(x) keys(@)", "inspect"],
    ["sort_by(list, &price)", "sort"],
    ["list | [0]", "pipe"],
  ],
  pointer: [
    ["/name/0", "pointerStep"],
    ["~1 = /   ~0 = ~", "pointerEscape"],
  ],
};
