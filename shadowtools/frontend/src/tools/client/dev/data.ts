/* Developer Tools - JSON / YAML / XML / TOML / CSV / SQL / .env (16 tools), ported from dev_data.py.
 * Exact ports for the custom logic; YAML (js-yaml), TOML (smol-toml), SQL formatting (sql-formatter) and JSON Schema (ajv) use
 * browser libraries, so their text layout or messages can differ slightly from the Python libraries (see the migration report). */
import { dump as yamlDump, loadAll as yamlLoadAll, YAML11_SCHEMA } from "js-yaml";
import { parse as tomlParse, stringify as tomlStringify } from "smol-toml";
import { format as sqlFormat } from "sql-formatter";
import Ajv2020 from "ajv/dist/2020";
import { ClientToolError, type TextOut } from "../shared/report";
import { Opts, R, dumpJson, textIn } from "../shared/opts";
import { PyFloat, pyFloatRepr } from "../shared/py";
import { PyDict, checkSize, isDict, loadJson, type PyVal } from "../shared/pyjson";
import { csvRead, csvRow } from "../shared/pytext";
import { runtimeT } from "@/i18n/runtime";

const E = (code: string, msg: string) => new ClientToolError(code, msg);
const DELIMS: Record<string, string> = { comma: ",", semicolon: ";", tab: "\t", pipe: "|" };
const indentOption = (o: Opts, def = "2"): number | string => {
  const v = o.choice("indent", ["2", "4", "8", "tab"] as const, def as "2");
  return v === "tab" ? "\t" : Number(v);
};
const linesOf = (t: string) => t.replace(/\r\n/g, "\n").replace(/\r/g, "\n").split("\n");
const utf8Len = (s: string) => new TextEncoder().encode(s).length;

// ------------------------------------------------------------------------------------------------- JSON
function countKeys(v: PyVal): number {
  let n = 0;
  const stack: PyVal[] = [v];
  while (stack.length) {
    const x = stack.pop()!;
    if (isDict(x)) {
      n += x.size;
      stack.push(...x.values());
    } else if (Array.isArray(x)) stack.push(...x);
  }
  return n;
}

function jsonFormatter(o: Opts): TextOut {
  const value = loadJson(textIn(o, "input", true, undefined, "some JSON"));
  return R(dumpJson(value, indentOption(o), o.bool("sortKeys", false)) + "\n", "formatted.json", { keys: countKeys(value) });
}

function jsonMinifier(o: Opts): TextOut {
  const text = textIn(o, "input", true, undefined, "some JSON");
  const out = dumpJson(loadJson(text), null, o.bool("sortKeys", false));
  return R(out, "minified.json", { originalBytes: utf8Len(text), minifiedBytes: utf8Len(out) });
}

/** PyVal -> plain JS value (for libraries); floats become numbers, big ints stay bigint-free strings of digits. */
export function toPlain(v: PyVal): unknown {
  if (v instanceof PyFloat) return v.v;
  if (typeof v === "bigint") return Number(v);
  if (Array.isArray(v)) return v.map(toPlain);
  if (isDict(v)) return Object.fromEntries([...v].map(([k, x]) => [k, toPlain(x)]));
  return v;
}

/** plain JS value (from a library parser) -> PyVal, so it is written the way Python would write it. */
export function fromPlain(v: unknown): PyVal {
  if (v === null || v === undefined) return null;
  if (typeof v === "number") return Number.isInteger(v) && !Object.is(v, -0) ? v : new PyFloat(v);
  if (typeof v === "bigint" || typeof v === "string" || typeof v === "boolean") return v;
  if (v instanceof Date)
    return v
      .toISOString()
      .replace(/\.000Z$/, "+00:00")
      .replace("Z", "+00:00")
      .replace("T", "T");
  if (Array.isArray(v)) return v.map(fromPlain);
  if (typeof v === "object") {
    const d = new PyDict();
    for (const [k, x] of Object.entries(v as object)) d.set(k, fromPlain(x));
    return d;
  }
  return String(v);
}

const NESTED_QUANT = /\((?:[^()\\]|\\.)*[+*](?:[^()\\]|\\.)*\)\s*(?:[+*]|\{\d+,)/;

function checkSchemaSafe(schema: PyVal) {
  const stack: PyVal[] = [schema];
  while (stack.length) {
    const x = stack.pop()!;
    if (isDict(x)) {
      for (const [k, v] of x) {
        if (["$ref", "$dynamicRef", "$recursiveRef"].includes(k) && typeof v === "string" && !v.startsWith("#")) {
          throw E("UNSAFE_SCHEMA", runtimeT("engineErrors.dev.externalReferencesAreNotAllowedRef", { v: v.slice(0, 60) }));
        }
        if (k === "pattern" && typeof v === "string" && (v.length > 500 || NESTED_QUANT.test(v)))
          throw E("UNSAFE_SCHEMA", runtimeT("engineErrors.dev.aPatternInTheSchemaIs"));
        if (k === "patternProperties" && isDict(v) && [...v.keys()].some((p) => p.length > 500 || NESTED_QUANT.test(p))) {
          throw E("UNSAFE_SCHEMA", runtimeT("engineErrors.dev.aPatternpropertiesExpressionIsTooLong"));
        }
        stack.push(v);
      }
    } else if (Array.isArray(x)) stack.push(...x);
  }
}

function jsonSchemaValidator(o: Opts): TextOut {
  const doc = loadJson(textIn(o, "input", true, undefined, "the JSON document to check"), "JSON document");
  const schema = loadJson(textIn(o, "schema", true, undefined, "a JSON Schema"), "JSON Schema");
  if (!isDict(schema) && typeof schema !== "boolean") throw E("INVALID_SCHEMA", runtimeT("engineErrors.dev.aJsonSchemaMustBeAn"));
  checkSchemaSafe(schema);
  const ajv = new Ajv2020({ allErrors: true, strict: false, validateFormats: false });
  let validate;
  try {
    validate = ajv.compile(toPlain(schema) as object);
  } catch (e) {
    const msg = e instanceof Error ? e.message : "invalid";
    if (/can't resolve reference|resolve/i.test(msg)) throw E("UNSAFE_SCHEMA", runtimeT("engineErrors.dev.theSchemaUsesAReferenceThat"));
    throw E("INVALID_SCHEMA", runtimeT("engineErrors.dev.theSchemaItselfIsNotValid", { msg: msg.slice(0, 300) }));
  }
  validate(toPlain(doc));
  const found = (validate.errors ?? []).map((e) => ({
    path: e.instancePath || "/",
    keyword: e.keyword,
    message: `${e.message ?? "is not valid"}`.slice(0, 300),
  }));
  found.sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
  const report: Record<string, unknown> = {
    valid: !found.length,
    draft: "Draft202012",
    errorCount: found.length,
    errors: found.slice(0, 100),
  };
  if (found.length > 100) report.note = "Only the first 100 errors are listed.";
  return R(dumpJson(report) + "\n", "validation-report.json", { valid: !found.length, errors: found.length });
}

// ------------------------------------------------------------------------------------------------- YAML
function dumpYaml(value: PyVal, indent = 2, sortKeys = false): string {
  try {
    return yamlDump(toPlain(value), {
      indent,
      sortKeys,
      noRefs: true,
      lineWidth: 100,
      quotingType: "'",
      schema: YAML11_SCHEMA,
    } as Parameters<typeof yamlDump>[1]);
  } catch (e) {
    throw E("INVALID_YAML", `This data cannot be written as YAML: ${e instanceof Error ? e.message : e}.`);
  }
}

function loadYamlAll(text: string): PyVal[] {
  let docs: unknown[];
  try {
    docs = yamlLoadAll(text, { schema: YAML11_SCHEMA });
  } catch (e) {
    const m = e as { reason?: string; mark?: { line: number; column: number } };
    const where = m.mark ? ` (line ${m.mark.line + 1}, column ${m.mark.column + 1})` : "";
    throw E("INVALID_YAML", runtimeT("engineErrors.dev.invalidYaml", { m: m.reason ?? "invalid YAML", where }));
  }
  const out = docs.map(fromPlain);
  out.forEach((d) => checkSize(d));
  return out;
}

function jsonToYaml(o: Opts): TextOut {
  const value = loadJson(textIn(o, "input", true, undefined, "some JSON"));
  return R(dumpYaml(value, Number(o.choice("indent", ["2", "4"] as const, "2")), o.bool("sortKeys", false)), "converted.yaml");
}

function yamlToJson(o: Opts): TextOut {
  const docs = loadYamlAll(textIn(o, "input", true, undefined, "some YAML"));
  if (!docs.length) throw E("INVALID_YAML", runtimeT("engineErrors.dev.theYamlHasNoContent"));
  const value = docs.length === 1 ? docs[0] : docs;
  return R(dumpJson(value, indentOption(o), o.bool("sortKeys", false)) + "\n", "converted.json", { documents: docs.length });
}

function yamlFormatter(o: Opts): TextOut {
  const docs = loadYamlAll(textIn(o, "input", true, undefined, "some YAML"));
  if (!docs.length) throw E("INVALID_YAML", runtimeT("engineErrors.dev.theYamlHasNoContent"));
  const ind = Number(o.choice("indent", ["2", "4"] as const, "2"));
  const srt = o.bool("sortKeys", false);
  const out = docs.length > 1 ? docs.map((d) => dumpYaml(d, ind, srt)).join("---\n") : dumpYaml(docs[0], ind, srt);
  return R(out, "formatted.yaml", { documents: docs.length });
}

// ------------------------------------------------------------------------------------------------- CSV
function flatten(prefix: string, v: PyVal, out: PyDict, depth = 0) {
  if (isDict(v) && v.size && depth < 20) for (const [k, x] of v) flatten(prefix ? `${prefix}.${k}` : k, x, out, depth + 1);
  else out.set(prefix, v);
}

function cell(v: PyVal | undefined, guard: boolean): string {
  let s: string;
  if (v === null || v === undefined) s = "";
  else if (typeof v === "boolean") s = v ? "true" : "false";
  else if (isDict(v) || Array.isArray(v)) s = dumpJson(v, null);
  else if (v instanceof PyFloat) s = pyFloatRepr(v.v);
  else s = String(v);
  if (guard && ["=", "+", "-", "@", "\t", "\r"].includes(s.slice(0, 1))) s = "'" + s;
  return s;
}

function jsonToCsv(o: Opts): TextOut {
  let data = loadJson(textIn(o, "input", true, undefined, "a JSON array"));
  const delim = DELIMS[o.choice("delimiter", Object.keys(DELIMS), "comma")];
  const guard = o.bool("escapeFormulas", false);
  const flat = o.bool("flatten", true);
  if (isDict(data)) data = [data];
  if (!Array.isArray(data) || !data.length) throw E("INVALID_JSON", runtimeT("engineErrors.dev.csvNeedsAJsonArrayA"));
  const w = (cells: string[]) => csvRow(cells, delim, "\n") + "\n";
  if (data.every((r) => Array.isArray(r)))
    return R(data.map((r) => w((r as PyVal[]).map((c) => cell(c, guard)))).join(""), "converted.csv", { rows: data.length });
  const rows: PyDict[] = data.map((r) => {
    if (isDict(r)) {
      if (!flat) return new PyDict(r);
      const d = new PyDict();
      flatten("", r, d);
      return d;
    }
    if (Array.isArray(r)) throw E("INVALID_JSON", runtimeT("engineErrors.dev.mixedListsAndObjectsCannotBe"));
    return new PyDict([["value", r]]);
  });
  const cols: string[] = [];
  const seen = new Set<string>();
  for (const r of rows)
    for (const k of r.keys())
      if (!seen.has(k)) {
        seen.add(k);
        cols.push(k);
      }
  if (cols.length > 5000) throw E("INPUT_TOO_LARGE", runtimeT("engineErrors.dev.tooManyDifferentColumns"));
  const out = w(cols.map((c) => cell(c, guard))) + rows.map((r) => w(cols.map((c) => cell(r.get(c), guard)))).join("");
  return R(out, "converted.csv", { rows: rows.length, columns: cols.length });
}

export function infer(s: string): PyVal {
  const t = s.trim();
  if (t === "") return s;
  if (t === "true" || t === "false") return t === "true";
  if (t === "null") return null;
  if (/^-?(0|[1-9]\d{0,17})$/.test(t)) {
    const n = BigInt(t);
    return n <= BigInt(Number.MAX_SAFE_INTEGER) && n >= -BigInt(Number.MAX_SAFE_INTEGER) ? Number(n) : n;
  }
  if (/^-?(0|[1-9]\d{0,17})\.\d{1,17}([eE][+-]?\d{1,3})?$/.test(t)) return new PyFloat(Number(t));
  return s;
}

/** `csv.Sniffer().sniff(sample, delimiters=",;\t|").delimiter` (the common cases: the delimiter whose count per line is most consistent). */
function sniffDelimiter(sample: string): string {
  const lines = sample.split("\n").filter((l) => l.length);
  let best = "";
  let bestScore = -1;
  for (const d of [",", ";", "\t", "|"]) {
    const counts = lines.map((l) => l.split(d).length - 1);
    if (!counts.length || counts[0] === 0) continue;
    const consistent = counts.filter((c) => c === counts[0]).length / counts.length;
    if (consistent > bestScore) [best, bestScore] = [d, consistent];
  }
  return best || ",";
}

function csvToJson(o: Opts): TextOut {
  const text = textIn(o, "input", true, undefined, "some CSV");
  const choiceD = o.choice("delimiter", ["auto", ...Object.keys(DELIMS)], "auto");
  const delim = choiceD === "auto" ? sniffDelimiter(linesOf(text).slice(0, 10).join("\n")) : DELIMS[choiceD];
  let rows = csvRead(text, delim).filter((r) => r.length && r.some((c) => c.trim()));
  if (!rows.length) throw E("INVALID_CSV", runtimeT("engineErrors.dev.theCsvHasNoRows"));
  const conv = o.bool("inferTypes", false) ? infer : (c: string): PyVal => c;
  if (!o.bool("header", true))
    return R(
      dumpJson(
        rows.map((r) => r.map(conv)),
        indentOption(o),
      ) + "\n",
      "converted.json",
      { rows: rows.length },
    );
  const names: string[] = [];
  rows[0].forEach((h0, i) => {
    let h = h0.trim() || `column_${i + 1}`;
    const base = h;
    let n = 2;
    while (names.includes(h)) h = `${base}_${n++}`;
    names.push(h);
  });
  rows = rows.slice(1);
  const out = rows.map((r) => {
    const rec = new PyDict(names.map((nm, i) => [nm, conv(i < r.length ? r[i] : "")]));
    for (let j = names.length; j < r.length; j++) rec.set(`column_${j + 1}`, conv(r[j]));
    return rec;
  });
  return R(dumpJson(out, indentOption(o)) + "\n", "converted.json", { rows: out.length, columns: names.length });
}

// ------------------------------------------------------------------------------------------------- XML
const XML_BAD = /[^\x09\x0a\x0d\x20-퟿-�\u{10000}-\u{10ffff}]/gu;
const NAME_BAD = /[^A-Za-z0-9_.\-·À-˿Ͱ-῿]/g;
const xmlEscape = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const quoteattr = (s: string) => {
  let v = xmlEscape(s).replace(/\n/g, "&#10;").replace(/\r/g, "&#13;").replace(/\t/g, "&#9;");
  if (v.includes('"')) {
    if (v.includes("'")) v = `"${v.replace(/"/g, "&quot;")}"`;
    else v = `'${v}'`;
  } else v = `"${v}"`;
  return v;
};

function xmlName(k: string): string {
  let s = k.replace(NAME_BAD, "_") || "_";
  if (!(/^\p{L}/u.test(s) || s[0] === "_")) s = "_" + s;
  if (s.toLowerCase().startsWith("xml")) s = "_" + s;
  return [...s].slice(0, 200).join("");
}

function xmlText(v: PyVal | undefined): string {
  if (v === null || v === undefined) return "";
  if (typeof v === "boolean") return v ? "true" : "false";
  const s = v instanceof PyFloat ? pyFloatRepr(v.v) : isDict(v) || Array.isArray(v) ? dumpJson(v, null) : String(v);
  return xmlEscape(s.replace(XML_BAD, ""));
}

function toXml(name: string, v: PyVal, item: string, step: string, level: number, out: string[], depth = 0) {
  if (depth > 100) throw E("INPUT_TOO_LARGE", runtimeT("engineErrors.dev.theDataIsNestedTooDeeply"));
  const pad = step.repeat(level);
  const tag = xmlName(name);
  if (Array.isArray(v)) {
    if (!v.length) out.push(`${pad}<${tag}/>`);
    else for (const x of v) toXml(name, x, item, step, level, out, depth + 1);
    return;
  }
  if (isDict(v)) {
    const attrs = [...v]
      .filter(([k, x]) => k.startsWith("@") && !isDict(x) && !Array.isArray(x) && k.length > 1)
      .map(([k, x]) => ` ${xmlName(k.slice(1))}=${quoteattr(xmlText(x))}`)
      .join("");
    const text = v.has("#text") ? v.get("#text")! : undefined;
    const kids = [...v].filter(([k]) => !k.startsWith("@") && k !== "#text");
    if (!kids.length) {
      out.push(text !== undefined && text !== null ? `${pad}<${tag}${attrs}>${xmlText(text)}</${tag}>` : `${pad}<${tag}${attrs}/>`);
      return;
    }
    out.push(`${pad}<${tag}${attrs}>`);
    if (text !== undefined && text !== null) out.push(`${pad}${step}${xmlText(text)}`);
    for (const [k, x] of kids) {
      if (Array.isArray(x) && x.length && x.every((i) => Array.isArray(i))) {
        for (const i of x) {
          out.push(`${pad}${step}<${xmlName(k)}>`);
          toXml(item, i, item, step, level + 2, out, depth + 1);
          out.push(`${pad}${step}</${xmlName(k)}>`);
        }
      } else toXml(k, x, item, step, level + 1, out, depth + 1);
    }
    out.push(`${pad}</${tag}>`);
    return;
  }
  out.push(v !== null && xmlText(v) !== "" ? `${pad}<${tag}>${xmlText(v)}</${tag}>` : `${pad}<${tag}/>`);
}

function jsonToXml(o: Opts): TextOut {
  const value = loadJson(textIn(o, "input", true, undefined, "some JSON"));
  const root = xmlName(o.str("rootName", "root", false, null, 100) || "root");
  const item = xmlName(o.str("itemName", "item", false, null, 100) || "item");
  const step = { "2": "  ", "4": "    ", tab: "\t" }[o.choice("indent", ["2", "4", "tab"] as const, "2")];
  const out: string[] = [];
  if (Array.isArray(value)) {
    out.push(`<${root}>`);
    for (const x of value) toXml(item, x, item, step, 1, out);
    out.push(`</${root}>`);
  } else if (isDict(value) && value.size === 1 && !/^[@#]/.test([...value.keys()][0]) && o.bool("useSingleKeyAsRoot", false)) {
    const [k, x] = [...value][0];
    toXml(k, x, item, step, 0, out);
  } else toXml(root, value, item, step, 0, out);
  let body = out.join("\n") + "\n";
  if (o.bool("declaration", true)) body = '<?xml version="1.0" encoding="UTF-8"?>\n' + body;
  return R(body, "converted.xml");
}

/** `dev_common.parse_xml` with the browser's XML parser (DOCTYPE / ENTITY refused first, like defusedxml). */
export function parseXml(text: string): Element {
  const up = text.toUpperCase();
  if (up.includes("<!DOCTYPE") || up.includes("<!ENTITY")) {
    throw E("UNSAFE_XML", runtimeT("engineErrors.dev.doctypeAndEntityDeclarationsAreNot"));
  }
  const doc = new DOMParser().parseFromString(text.replace(/^\s*<\?xml[^>]*\?>/, ""), "application/xml");
  const err = doc.getElementsByTagName("parsererror")[0];
  if (err || !doc.documentElement) {
    const msg = (err?.textContent ?? "").replace(/\s+/g, " ").trim();
    const m = /line (\d+)[^\d]+(\d+)/i.exec(msg);
    throw E("INVALID_XML", `Invalid XML: not well-formed${m ? ` (line ${m[1]}, column ${Number(m[2])})` : ""}.`);
  }
  return doc.documentElement;
}

const local = (n: string) => n.slice(n.indexOf(":") + 1);
const isText = (n: Node) => n.nodeType === 3 || n.nodeType === 4;

/** ElementTree view of a DOM element: (text, [child, tail][]). Comments and PIs are dropped and their surrounding text joined. */
function etree(el: Element): [string, [Element, string][]] {
  let text = "";
  const kids: [Element, string][] = [];
  for (const n of Array.from(el.childNodes)) {
    if (n.nodeType === 1) kids.push([n as Element, ""]);
    else if (isText(n)) {
      if (kids.length) kids[kids.length - 1][1] += n.nodeValue ?? "";
      else text += n.nodeValue ?? "";
    }
  }
  return [text, kids];
}

function fromXml(el: Element, attrs: boolean, parse: boolean, depth = 0): PyVal {
  if (depth > 100) throw E("INPUT_TOO_LARGE", runtimeT("engineErrors.dev.theXmlIsNestedTooDeeply"));
  const [rawText, kids] = etree(el);
  const text = rawText.trim();
  const tailText = kids.map(([, t]) => t.trim()).join("");
  const val = (s: string): PyVal => (parse ? infer(s) : s);
  const node = new PyDict();
  const lists = new Set<string>();
  if (attrs) {
    for (const a of Array.from(el.attributes)) {
      if (a.name === "xmlns" || a.name.startsWith("xmlns:")) continue;
      node.set("@" + local(a.name), val(a.value));
    }
  }
  for (const [k] of kids) {
    const name = local(k.tagName);
    const v = fromXml(k, attrs, parse, depth + 1);
    if (node.has(name)) {
      if (!lists.has(name)) {
        node.set(name, [node.get(name)!]);
        lists.add(name);
      }
      (node.get(name) as PyVal[]).push(v);
    } else node.set(name, v);
  }
  if (!node.size) return text ? val(text) : null;
  if (text || tailText) node.set("#text", val(`${text} ${tailText}`.trim()));
  return node;
}

function xmlToJson(o: Opts): TextOut {
  const root = parseXml(textIn(o, "input", true, undefined, "some XML"));
  const value = new PyDict([[local(root.tagName), fromXml(root, o.bool("keepAttributes", true), o.bool("parseValues", false))]]);
  checkSize(value);
  return R(dumpJson(value, indentOption(o)) + "\n", "converted.json");
}

/** minidom `_write_data`. */
const mdEsc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;").replace(/>/g, "&gt;");

/** minidom `Element.writexml` / `toprettyxml` (after _strip_ws), for the formatter. */
function writeXml(n: Node, indent: string, addindent: string, newl: string, out: string[]) {
  if (n.nodeType === 1) {
    const el = n as Element;
    out.push(`${indent}<${el.tagName}`);
    for (const a of Array.from(el.attributes)) out.push(` ${a.name}="${mdEsc(a.value)}"`);
    const kids = Array.from(el.childNodes);
    if (kids.length) {
      out.push(">");
      if (kids.length === 1 && kids[0].nodeType === 3) writeXml(kids[0], "", "", "", out);
      else {
        out.push(newl);
        for (const c of kids) writeXml(c, indent + addindent, addindent, newl, out);
        out.push(indent);
      }
      out.push(`</${el.tagName}>${newl}`);
    } else out.push(`/>${newl}`);
  } else if (n.nodeType === 3) out.push(`${indent}${mdEsc(n.nodeValue ?? "")}${newl}`);
  else if (n.nodeType === 4) out.push(`${indent}<![CDATA[${n.nodeValue}]]>${newl}`);
  else if (n.nodeType === 8) out.push(`${indent}<!--${n.nodeValue}-->${newl}`);
  else if (n.nodeType === 7) out.push(`${indent}<?${(n as ProcessingInstruction).target} ${n.nodeValue}?>${newl}`);
}

function stripWs(node: Node) {
  for (const c of Array.from(node.childNodes)) {
    if (c.nodeType === 3 && !(c.nodeValue ?? "").trim()) node.removeChild(c);
    else if (c.nodeType === 3) c.nodeValue = (c.nodeValue ?? "").trim();
    else stripWs(c);
  }
}

function xmlFormatter(o: Opts): TextOut {
  const text = textIn(o, "input", true, undefined, "some XML");
  const root = parseXml(text);
  stripWs(root);
  const declared = text.trimStart().startsWith("<?xml");
  let body: string;
  if (o.choice("mode", ["pretty", "minify"] as const, "pretty") === "minify") {
    const out: string[] = [];
    writeXml(root, "", "", "", out);
    body = out.join("");
  } else {
    const step = { "2": "  ", "4": "    ", tab: "\t" }[o.choice("indent", ["2", "4", "tab"] as const, "2")];
    const out: string[] = [];
    writeXml(root, "", step, "\n", out);
    body = out
      .join("")
      .split("\n")
      .filter((l) => l.trim())
      .join("\n");
  }
  if (declared && o.bool("declaration", true)) body = '<?xml version="1.0" encoding="UTF-8"?>\n' + body;
  return R(body.trimEnd() + "\n", "formatted.xml");
}

// ------------------------------------------------------------------------------------------------- TOML
function dropNulls(v: PyVal): PyVal {
  if (isDict(v)) return new PyDict([...v].filter(([, x]) => x !== null).map(([k, x]) => [k, dropNulls(x)]));
  if (Array.isArray(v)) return v.filter((x) => x !== null).map(dropNulls);
  return v;
}

function jsonToToml(o: Opts): TextOut {
  let value = loadJson(textIn(o, "input", true, undefined, "a JSON object"));
  if (!isDict(value)) throw E("INVALID_JSON", runtimeT("engineErrors.dev.tomlNeedsAJsonObjectAt"));
  if (o.bool("skipNulls", true)) value = dropNulls(value);
  try {
    const hasNull = (v: PyVal): boolean =>
      v === null || (Array.isArray(v) ? v.some(hasNull) : isDict(v) ? [...v.values()].some(hasNull) : false);
    if (hasNull(value)) throw new TypeError("Object of type NoneType is not TOML serializable");
    return R(tomlStringify(toPlain(value) as Record<string, unknown>) + "\n", "converted.toml");
  } catch (e) {
    throw E(
      "INVALID_TOML",
      `This data cannot be written as TOML: ${(e instanceof Error ? e.message : String(e)).slice(0, 200)}. TOML has no null value - turn on 'Skip null values'.`,
    );
  }
}

function tomlToJson(o: Opts): TextOut {
  const text = textIn(o, "input", true, undefined, "some TOML");
  let value: unknown;
  try {
    value = tomlParse(text);
  } catch (e) {
    throw E("INVALID_TOML", `Invalid TOML: ${(e instanceof Error ? e.message.split("\n")[0] : String(e)).slice(0, 200)}.`);
  }
  const v = fromPlain(value);
  checkSize(v);
  return R(dumpJson(v, indentOption(o), o.bool("sortKeys", false)) + "\n", "converted.json");
}

// ------------------------------------------------------------------------------------------------- TypeScript
const IDENT = /^[A-Za-z_$][A-Za-z0-9_$]*$/;
const TS_RESERVED = new Set([
  "break",
  "case",
  "catch",
  "class",
  "const",
  "continue",
  "debugger",
  "default",
  "delete",
  "do",
  "else",
  "enum",
  "export",
  "extends",
  "false",
  "finally",
  "for",
  "function",
  "if",
  "import",
  "in",
  "instanceof",
  "new",
  "null",
  "return",
  "super",
  "switch",
  "this",
  "throw",
  "true",
  "try",
  "typeof",
  "var",
  "void",
  "while",
  "with",
]);

function pascal(s: string): string {
  const parts = s.match(/[A-Za-z0-9]+/g) ?? [];
  const name = parts.map((p) => p.slice(0, 1).toUpperCase() + p.slice(1)).join("") || "Item";
  return /^\d/.test(name) ? "T" + name : name;
}
const singular = (s: string) =>
  s.length > 3 && s.endsWith("ies") ? s.slice(0, -3) + "y" : s.length > 3 && s.endsWith("s") && !s.endsWith("ss") ? s.slice(0, -1) : s;

class TsBuilder {
  decls: [string, string][] = [];
  names = new Set<string>();
  constructor(
    readonly style: string,
    readonly readonly_: boolean,
    readonly exportTypes: boolean,
  ) {}
  unique(base: string) {
    let [n, name] = [2, base];
    while (this.names.has(name)) [name, n] = [`${base}${n}`, n + 1];
    this.names.add(name);
    return name;
  }
  union(values: PyVal[], name: string, depth = 0): string {
    if (depth > 60) return "unknown";
    const kinds: string[] = [];
    const objs = values.filter(isDict);
    const arrs = values.filter((v): v is PyVal[] => Array.isArray(v));
    if (values.some((v) => typeof v === "string")) kinds.push("string");
    if (values.some((v) => typeof v === "number" || typeof v === "bigint" || v instanceof PyFloat)) kinds.push("number");
    if (values.some((v) => typeof v === "boolean")) kinds.push("boolean");
    if (arrs.length) {
      const items = arrs.flat();
      if (items.length) {
        const el = this.union(items, singular(name), depth + 1);
        kinds.push(el.includes(" | ") ? `(${el})[]` : `${el}[]`);
      } else kinds.push("unknown[]");
    }
    if (objs.length) kinds.push(this.iface(objs, name, depth + 1));
    if (values.some((v) => v === null)) kinds.push("null");
    return kinds.length ? kinds.join(" | ") : "unknown";
  }
  iface(objs: PyDict[], name: string, depth: number): string {
    const iname = this.unique(pascal(name));
    const idx = this.decls.length;
    this.decls.push([iname, ""]);
    const keys: string[] = [];
    for (const d of objs) for (const k of d.keys()) if (!keys.includes(k)) keys.push(k);
    const ro = this.readonly_ ? "readonly " : "";
    const body = keys.map((k) => {
      const present = objs.filter((d) => d.has(k)).map((d) => d.get(k)!);
      const t = this.union(present, k, depth);
      const opt = present.length < objs.length ? "?" : "";
      const key = IDENT.test(k) && !TS_RESERVED.has(k) ? k : dumpJson(k, null);
      return `  ${ro}${key}${opt}: ${t};`;
    });
    const ex = this.exportTypes ? "export " : "";
    const inner = body.join("\n");
    const text =
      this.style === "type"
        ? body.length
          ? `${ex}type ${iname} = {\n${inner}\n};`
          : `${ex}type ${iname} = Record<string, never>;`
        : body.length
          ? `${ex}interface ${iname} {\n${inner}\n}`
          : `${ex}interface ${iname} {}`;
    this.decls[idx] = [iname, text];
    return iname;
  }
}

function jsonToTypescript(o: Opts): TextOut {
  const value = loadJson(textIn(o, "input", true, undefined, "some JSON"));
  const root = pascal(o.str("rootName", "Root", false, null, 60) || "Root");
  const b = new TsBuilder(
    o.choice("style", ["interface", "type"] as const, "interface"),
    o.bool("readonly", false),
    o.bool("exportTypes", true),
  );
  b.names.add(root);
  let out: string;
  if (isDict(value)) {
    b.names.delete(root);
    b.iface([value], root, 0);
    out = b.decls.map(([, t]) => t).join("\n\n");
  } else {
    const expr = b.union([value], root);
    const head = `${b.exportTypes ? "export " : ""}type ${root} = ${expr};`;
    out = [head, ...b.decls.map(([, t]) => t)].join("\n\n");
  }
  return R(out + "\n", "types.ts", { types: b.decls.length || 1 });
}

// ------------------------------------------------------------------------------------------------- SQL
/** SQL dialects the formatter understands; "auto" tries them in this order and keeps the first that reads the query. */
const SQL_DIALECTS = [
  "sql",
  "postgresql",
  "mysql",
  "mariadb",
  "tsql",
  "sqlite",
  "plsql",
  "bigquery",
  "snowflake",
  "redshift",
  "spark",
  "db2",
] as const;
const AUTO_ORDER = ["sql", "postgresql", "mysql", "tsql", "sqlite", "plsql", "bigquery"] as const;

function sqlFormatter(o: Opts): TextOut {
  const text = textIn(o, "input", true, undefined, "some SQL");
  const kc = o.choice("keywordCase", ["upper", "lower", "capitalize", "preserve"] as const, "upper");
  const wanted = o.choice("dialect", ["auto", ...SQL_DIALECTS] as const, "auto");
  let src = text;
  if (o.bool("stripComments", false)) src = src.replace(/--[^\n]*|\/\*[\s\S]*?\*\//g, "");
  const base = {
    tabWidth: Number(o.choice("indent", ["2", "4", "8"] as const, "2")),
    keywordCase: kc === "capitalize" ? "preserve" : kc,
    linesBetweenQueries: 1,
    indentStyle: o.choice("indentStyle", ["standard", "tabularLeft", "tabularRight"] as const, "standard"),
    logicalOperatorNewline: o.choice("logicalOperatorNewline", ["before", "after"] as const, "before"),
    denseOperators: o.bool("denseOperators", false),
    newlineBeforeSemicolon: o.bool("newlineBeforeSemicolon", false),
    expressionWidth: o.int("expressionWidth", 50, 20, 200) || 50,
    ...(o.bool("commaFirst", false) ? { commaPosition: "before" as const } : {}),
  };
  const tryDialects = wanted === "auto" ? AUTO_ORDER : [wanted];
  let firstError = "";
  for (const language of tryDialects) {
    try {
      let out = sqlFormat(src, { ...base, language } as Parameters<typeof sqlFormat>[1]);
      if (kc === "capitalize")
        out = out.replace(/\b[A-Za-z_]+\b/g, (w) => (/^[A-Z_]+$/.test(w) ? w.charAt(0) + w.slice(1).toLowerCase() : w));
      // the dialect is reported only when it is not plain SQL, so the usual result is unchanged
      return language === "sql" ? R(out.trim() + "\n", "formatted.sql") : R(out.trim() + "\n", "formatted.sql", { dialect: language });
    } catch (e) {
      if (!firstError)
        firstError = String((e as Error)?.message ?? "")
          .split("\n")[0]
          .replace(/^Parse error:?\s*/i, "");
    }
  }
  const where = firstError ? ` The reader stopped at: ${firstError}` : "";
  throw E("INVALID_SQL", runtimeT("engineErrors.dev.thisSqlCouldNotBeFormatted", { where }));
}

// ------------------------------------------------------------------------------------------------- .env
const ENV_LINE = /^([A-Za-z_][A-Za-z0-9_.\-]*)[ \t]*=[ \t]*(.*)$/;
const ESC: Record<string, string> = { n: "\n", t: "\t", r: "\r", '"': '"', "\\": "\\", $: "$" };

function envValue(rest: string, n: number): string {
  if (rest.startsWith('"')) {
    let out = "";
    for (let i = 1; i < rest.length;) {
      const c = rest[i];
      if (c === "\\" && i + 1 < rest.length) {
        out += ESC[rest[i + 1]] ?? "\\" + rest[i + 1];
        i += 2;
        continue;
      }
      if (c === '"') {
        const tail = rest.slice(i + 1).trim();
        if (tail && !tail.startsWith("#")) throw E("INVALID_ENV", runtimeT("engineErrors.dev.lineUnexpectedTextAfterTheClosing", { n }));
        return out;
      }
      out += c;
      i += 1;
    }
    throw E("INVALID_ENV", runtimeT("engineErrors.dev.lineTheDoubleQuoteIsNever", { n }));
  }
  if (rest.startsWith("'")) {
    const end = rest.indexOf("'", 1);
    if (end < 0) throw E("INVALID_ENV", runtimeT("engineErrors.dev.lineTheSingleQuoteIsNever", { n }));
    const tail = rest.slice(end + 1).trim();
    if (tail && !tail.startsWith("#")) throw E("INVALID_ENV", runtimeT("engineErrors.dev.lineUnexpectedTextAfterTheClosing", { n }));
    return rest.slice(1, end);
  }
  const m = /[ \t]+#/.exec(rest);
  return (m ? rest.slice(0, m.index) : rest).trim();
}

function typed(s: string): PyVal {
  if (s === "true" || s === "false") return s === "true";
  if (/^-?(0|[1-9]\d{0,17})$/.test(s)) return infer(s);
  if (/^-?(0|[1-9]\d{0,17})\.\d{1,17}$/.test(s)) return new PyFloat(Number(s));
  return s;
}

function envToJson(o: Opts): TextOut {
  const text = textIn(o, "input", true, undefined, "the contents of a .env file");
  const out = new PyDict();
  let dupes = 0;
  linesOf(text).forEach((raw, idx) => {
    let line = raw.trim();
    if (!line || line.startsWith("#")) return;
    if (line.startsWith("export ")) line = line.slice(7).trimStart();
    const m = ENV_LINE.exec(line);
    if (!m) throw E("INVALID_ENV", runtimeT("engineErrors.dev.lineExpectedKeyValue", { idx: idx + 1 }));
    const val = envValue(m[2].trim(), idx + 1);
    if (out.has(m[1])) dupes += 1;
    out.set(m[1], o.bool("parseTypes", false) && !["'", '"'].includes(m[2].trim().slice(0, 1)) ? typed(val) : val);
  });
  if (!out.size) throw E("INVALID_ENV", runtimeT("engineErrors.dev.noKeyValueLinesWereFound"));
  return R(dumpJson(out, indentOption(o), o.bool("sortKeys", false)) + "\n", "env.json", { variables: out.size, duplicates: dupes });
}

export const DATA_TOOLS: Record<string, (o: Opts) => TextOut> = {
  "json-formatter": jsonFormatter,
  "json-minifier": jsonMinifier,
  "json-schema-validator": jsonSchemaValidator,
  "json-to-yaml": jsonToYaml,
  "yaml-to-json": yamlToJson,
  "json-to-csv": jsonToCsv,
  "csv-to-json": csvToJson,
  "json-to-xml": jsonToXml,
  "xml-to-json": xmlToJson,
  "json-to-toml": jsonToToml,
  "toml-to-json": tomlToJson,
  "json-to-typescript": jsonToTypescript,
  "xml-formatter": xmlFormatter,
  "yaml-formatter": yamlFormatter,
  "sql-formatter": sqlFormatter,
  "env-to-json": envToJson,
};

/** Tools whose text layout comes from a different (JS) library than the worker's: golden tests compare their meaning, not every byte. */
export const DATA_SEMANTIC = [
  "json-schema-validator",
  "json-to-yaml",
  "yaml-to-json",
  "yaml-formatter",
  "json-to-toml",
  "toml-to-json",
  "sql-formatter",
  "xml-formatter",
];
