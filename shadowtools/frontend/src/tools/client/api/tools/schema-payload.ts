/* API Tools, schema group part 2: required fields, data types, field formats, payload size / comparison / masking / sensitive data,
 * and the response extractors (path, JSONPath, XPath) and transformation. Engines: core/an-data.ts, core/an-jsonpath.ts. */
import jmespath from "jmespath";
import { Opts } from "../../shared/opts";
import { LIMITS, defineTool, fail, fromBoth, fromText, out, type ApiToolMap } from "../core/spec";
import {
  ar,
  bo,
  box,
  fmtBytes,
  hasOwn,
  isObj,
  lines,
  longText,
  nu,
  parseDoc,
  parseStrictJson,
  pretty,
  round,
  se,
  setOwn,
  table,
  tx,
  type Obj,
} from "../core/an-kit";
import { compileSchema, detectDraft, formatCheck } from "../core/an-schema";
import {
  EXTRA_FORMATS,
  detectSensitive,
  diffValues,
  jtype,
  leaves,
  maskJson,
  maskText,
  scanString,
  parseFieldPath,
  resolveTokens,
  showDiffValue,
  sizesOf,
  utf8Length,
  xpathQuery,
  type MaskMode,
  type Tok,
} from "../core/an-data";
import { normalizedPath, queryJsonPath } from "../core/an-jsonpath";

const str = (o: Opts, name: string, def = ""): string => longText(o.str(name, def, false, null, LIMITS.inputChars), name);
const short = (v: unknown, n = 60): string => {
  const s = typeof v === "string" ? JSON.stringify(v) : (JSON.stringify(v) ?? "undefined");
  return s.length > n ? s.slice(0, n - 3) + "..." : s;
};

const ORDER = `{
  "id": 42,
  "name": "Dara",
  "email": "dara@example.com",
  "address": { "city": "Phnom Penh", "zip": "12000" },
  "items": [ { "sku": "A-1", "qty": 2 }, { "sku": "B-7", "qty": null } ],
  "password": "hunter2secret"
}`;

// ------------------------------------------------------------------------------------------------- types

const SIMPLE_TYPES = [
  "string",
  "number",
  "integer",
  "boolean",
  "null",
  "array",
  "object",
  "any",
  "date",
  "date-time",
  "uuid",
  "email",
  "uri",
];
function typeMatches(v: unknown, t: string): boolean {
  const jt = jtype(v);
  switch (t) {
    case "any":
      return true;
    case "number":
      return jt === "integer" || jt === "number";
    case "date":
    case "date-time":
    case "uuid":
    case "email":
    case "uri":
      return typeof v === "string" && (formatCheck(t)?.(v) ?? false);
    default:
      return jt === t;
  }
}

// ------------------------------------------------------------------------------------------------- jmespath helper

function jmes(value: unknown, expr: string): unknown {
  if (expr.length > 2000) fail("INVALID_EXPRESSION", ["The expression is longer than 2000 characters.", "កន្សោមវែងជាង 2000 តួអក្សរ។"]);
  try {
    return jmespath.search(value as never, expr) as unknown;
  } catch (e) {
    return fail("INVALID_EXPRESSION", ["Invalid JMESPath expression: {d}.", "កន្សោម JMESPath មិនត្រឹមត្រូវ៖ {d}។"], {
      d: (e instanceof Error ? e.message : String(e)).slice(0, 160),
    });
  }
}

function extractOne(root: unknown, expr: string, engine: string): { value: unknown; matches: number; engine: string } {
  const e = expr.trim();
  const which =
    engine !== "auto" ? engine : e.startsWith("$") ? "jsonpath" : /^[\w.[\]*'"-]+$/.test(e) && !/\.\./.test(e) ? "path" : "jmespath";
  if (which === "jsonpath") {
    const nodes = queryJsonPath(root, e);
    return {
      value: nodes.length === 1 && !/[*?:,]|\.\./.test(e) ? nodes[0].value : nodes.map((n) => n.value),
      matches: nodes.length,
      engine: which,
    };
  }
  if (which === "path") {
    const hits = resolveTokens(root, parseFieldPath(e));
    return {
      value: hits.length === 1 && !e.includes("*") && !e.includes("[]") ? hits[0].value : hits.map((h) => h.value),
      matches: hits.length,
      engine: which,
    };
  }
  const v = jmes(root, e);
  return { value: v, matches: v === null || v === undefined ? 0 : Array.isArray(v) ? v.length : 1, engine: "jmespath" };
}

const shq = (s: string): string => `'${s.replace(/'/g, `'\\''`)}'`;
const csvCell = (s: string): string =>
  /[",\n\r]/.test(s) || /^[=+\-@]/.test(s) ? `"${s.replace(/"/g, '""').replace(/^([=+\-@])/, "'$1")}"` : s;

// ------------------------------------------------------------------------------------------------- transform helpers

function pickPaths(v: unknown, paths: Tok[][]): unknown {
  if (Array.isArray(v)) return v.map((x) => pickPaths(x, paths));
  if (!isObj(v)) return v;
  const res: Obj = {};
  const heads = new Set(paths.map((p) => p[0]).filter((h): h is string => typeof h === "string"));
  const all = paths.some((p) => p[0] === "*");
  for (const k of Object.keys(v)) {
    if (!all && !heads.has(k)) continue;
    const rests = paths.filter((p) => p[0] === k || p[0] === "*").map((p) => p.slice(1));
    if (rests.some((r) => r.length === 0)) setOwn(res, k, v[k]);
    else setOwn(res, k, pickPaths(v[k], rests));
  }
  return res;
}
function omitPaths(v: unknown, paths: Tok[][]): unknown {
  if (Array.isArray(v)) return v.map((x) => omitPaths(x, paths));
  if (!isObj(v)) return v;
  const res: Obj = {};
  for (const k of Object.keys(v)) {
    const rests = paths.filter((p) => p[0] === k || p[0] === "*").map((p) => p.slice(1));
    if (rests.some((r) => r.length === 0)) continue;
    setOwn(res, k, rests.length ? omitPaths(v[k], rests) : v[k]);
  }
  return res;
}
function renameAt(v: unknown, toks: Tok[], to: string): unknown {
  if (Array.isArray(v)) return v.map((x) => renameAt(x, toks, to));
  if (!isObj(v) || !toks.length) return v;
  const res: Obj = {};
  for (const k of Object.keys(v)) {
    if (toks.length === 1 && (toks[0] === k || toks[0] === "*")) setOwn(res, to, v[k]);
    else setOwn(res, k, toks[0] === k && toks.length > 1 ? renameAt(v[k], toks.slice(1), to) : v[k]);
  }
  return res;
}
function flatten(v: unknown, sep: string, prefix = "", res: Obj = {}, depth = 0): Obj {
  if (depth > 100 || Object.keys(res).length > 100_000) return res;
  if (Array.isArray(v) && v.length) v.forEach((x, i) => flatten(x, sep, prefix ? `${prefix}${sep}${i}` : String(i), res, depth + 1));
  else if (isObj(v) && Object.keys(v).length)
    for (const k of Object.keys(v)) flatten(v[k], sep, prefix ? `${prefix}${sep}${k}` : k, res, depth + 1);
  else setOwn(res, prefix || "(root)", v);
  return res;
}
const pathList = (s: string): Tok[][] => {
  const l = s
    .split(",")
    .map((x) => x.trim())
    .filter(Boolean);
  if (!l.length) fail("INVALID_OPERATION", ["An operation needs at least one path.", "ប្រតិបត្តិការត្រូវការ path យ៉ាងតិចមួយ។"]);
  return l.map((p) => parseFieldPath(p).filter((t) => !(typeof t === "number")));
};

export const SCHEMA_PAYLOAD_TOOLS: ApiToolMap = {
  "api-required-field-checker": defineTool({
    nameKh: "កម្មវិធីពិនិត្យវាល required នៃ API",
    desc: [
      "Checks that a payload contains the fields you require: a list of paths (a.b, items[].sku) and/or every `required` list of a JSON Schema. Reports missing, null and empty-string fields with their JSON pointer.",
      "ពិនិត្យថា payload មានវាលដែលអ្នកតម្រូវ៖ បញ្ជី path (a.b items[].sku) និង/ឬបញ្ជី `required` ទាំងអស់នៃ JSON Schema។ រាយការណ៍វាលដែលខ្វះ null និង string ទទេជាមួយ JSON pointer។",
    ],
    use: [
      "Quickly see which mandatory fields a request or response is missing, without writing a full schema.",
      "មើលភ្លាមៗថាវាលចាំបាច់ណាខ្លះដែល request ឬ response ខ្វះ ដោយមិនបាច់សរសេរ schema ពេញលេញ។",
    ],
    kind: "validator",
    sensitive: true,
    options: [
      box("The JSON payload.", "payload JSON។"),
      ar(
        "required",
        "",
        "Required paths, one per line or comma separated: a.b, items[].sku, data[0].id.",
        "path ដែលតម្រូវ មួយក្នុងមួយបន្ទាត់ ឬបំបែកដោយក្បៀស៖ a.b, items[].sku, data[0].id។",
      ),
      ar(
        "schema",
        "",
        "Optional JSON Schema whose required lists are also enforced.",
        "JSON Schema ជាជម្រើស ដែលបញ្ជី required របស់វាក៏ត្រូវបានអនុវត្តដែរ។",
      ),
      bo("nullIsMissing", true, "Count a null value as missing.", "រាប់តម្លៃ null ជាខ្វះ។"),
      bo("emptyIsMissing", false, "Count an empty string, array or object as missing.", "រាប់ string array ឬ object ទទេជាខ្វះ។"),
    ],
    samples: [
      { input: ORDER, options: { required: "id, name, phone, address.city, items[].qty" } },
      {
        input: '{"user":{"id":1},"tags":[]}',
        options: {
          schema:
            '{"type":"object","required":["user","tags"],"properties":{"user":{"type":"object","required":["id","email"]},"tags":{"type":"array"}}}',
          emptyIsMissing: true,
        },
      },
    ],
    related: ["api-request-schema-validator", "api-data-type-validator"],
    ui: { inputLanguage: "json", outputLanguage: "markdown" },
    run: fromText((text, o) => {
      const data = parseStrictJson(text, "payload");
      const nullMissing = o.bool("nullIsMissing", true);
      const emptyMissing = o.bool("emptyIsMissing", false);
      const rows: string[][] = [];
      const judge = (v: unknown, missing: boolean): string =>
        missing || v === undefined
          ? "missing"
          : v === null && nullMissing
            ? "null"
            : emptyMissing && (v === "" || (Array.isArray(v) && !v.length) || (isObj(v) && !Object.keys(v).length))
              ? "empty"
              : "ok";
      let checked = 0;
      for (const p of lines(str(o, "required").replace(/,/g, "\n"))) {
        const hits = resolveTokens(data, parseFieldPath(p), true);
        for (const h of hits) {
          checked++;
          rows.push([
            p,
            h.pointer || "(root)",
            judge(h.value, !!(h as { missing?: boolean }).missing),
            h.value === undefined ? "" : short(h.value, 40),
          ]);
        }
        if (!hits.length) {
          checked++;
          rows.push([p, "(no match)", "missing", ""]);
        }
      }
      const schemaText = str(o, "schema").trim();
      if (schemaText) {
        const schema = parseDoc(schemaText, "schema");
        compileSchema(schema, detectDraft(schema, "auto").draft);
        const walk = (s: unknown, v: unknown, at: string, depth: number): void => {
          if (!isObj(s) || depth > 40) return;
          if (Array.isArray(s.required) && isObj(v))
            for (const k of s.required as string[]) {
              checked++;
              const st = judge(hasOwn(v, k) ? v[k] : undefined, !hasOwn(v, k));
              rows.push([`schema required`, `${at}/${k}`, st, hasOwn(v, k) ? short(v[k], 40) : ""]);
            }
          if (isObj(s.properties) && isObj(v))
            for (const k of Object.keys(s.properties)) if (hasOwn(v, k)) walk(s.properties[k], v[k], `${at}/${k}`, depth + 1);
          if (isObj(s.items) && Array.isArray(v)) v.slice(0, 200).forEach((x, i) => walk(s.items, x, `${at}/${i}`, depth + 1));
        };
        walk(schema, data, "", 0);
      }
      if (!checked) fail("MISSING_OPTION", ["Give required paths or a schema to check.", "សូមផ្តល់ path ដែលតម្រូវ ឬ schema ដើម្បីពិនិត្យ។"]);
      const bad = rows.filter((r) => r[2] !== "ok");
      return out(
        `Checked ${rows.length} field(s): ${bad.length ? `${bad.length} PROBLEM(S)` : "all present"}\n\n${table(["Rule", "Pointer", "Status", "Value"], rows)}\n`,
        "required-fields.md",
        "text/markdown",
        { checked: rows.length, problems: bad.length },
      );
    }),
  }),

  "api-data-type-validator": defineTool({
    nameKh: "កម្មវិធីផ្ទៀងផ្ទាត់ប្រភេទទិន្នន័យ API",
    desc: [
      "Checks that fields have the expected data type (string, integer, number, boolean, null, array, object, date, date-time, uuid, email, uri; `type?` allows null, `a|b` is a union). Without a type map it reports the actual type of every field and warns about numbers or booleans sent as strings.",
      "ពិនិត្យថាវាលមានប្រភេទទិន្នន័យដែលរំពឹង (string integer number boolean null array object date date-time uuid email uri; `type?` អនុញ្ញាត null `a|b` ជា union)។ បើគ្មានផែនទីប្រភេទ វារាយការណ៍ប្រភេទពិតនៃគ្រប់វាល និងព្រមានពីលេខ ឬ boolean ដែលផ្ញើជា string។",
    ],
    use: [
      'Find type drift such as "42" instead of 42, or null where a value is expected.',
      'រកការរសាត់ប្រភេទ ដូចជា "42" ជំនួស 42 ឬ null កន្លែងដែលរំពឹងតម្លៃ។',
    ],
    kind: "validator",
    sensitive: true,
    options: [
      box("The JSON payload.", "payload JSON។"),
      ar(
        "types",
        "",
        "Expected types, one per line: path: type (for example id: integer, email: email, items[].qty: integer?). Empty = report actual types.",
        "ប្រភេទរំពឹង មួយក្នុងមួយបន្ទាត់៖ path: type (ឧ. id: integer, email: email, items[].qty: integer?)។ ទទេ = រាយការណ៍ប្រភេទពិត។",
      ),
      bo("strict", false, "Also fail when a path in the map is absent from the payload.", "ក៏បរាជ័យផងពេល path ក្នុងផែនទីមិនមានក្នុង payload។"),
    ],
    samples: [
      {
        input: ORDER,
        options: { types: "id: integer\nname: string\nemail: email\naddress.zip: integer\nitems[].qty: integer\nitems[].sku: string" },
      },
      { input: '{"count":"12","active":"true","ratio":0.5,"when":"2024-02-30"}', options: { strict: false } },
    ],
    related: ["api-field-format-validator", "api-required-field-checker"],
    ui: { inputLanguage: "json", outputLanguage: "markdown" },
    run: fromText((text, o) => {
      const data = parseStrictJson(text, "payload");
      const spec = lines(str(o, "types"));
      if (!spec.length) {
        const rows = leaves(data).map((l) => {
          const t = jtype(l.value);
          const hint =
            typeof l.value === "string"
              ? /^-?\d+(\.\d+)?$/.test(l.value)
                ? "numeric string"
                : /^(true|false)$/i.test(l.value)
                  ? "boolean string"
                  : ""
              : "";
          return [l.pointer, t, hint ? `warning: ${hint}` : ""];
        });
        return out(
          `Actual types of ${rows.length} leaf value(s)\n\n${table(["Pointer", "Type", "Hint"], rows)}\n`,
          "types.md",
          "text/markdown",
          { fields: rows.length, warnings: rows.filter((r) => r[2]).length },
        );
      }
      const rows: string[][] = [];
      let bad = 0;
      for (const line of spec) {
        const m = /^(.+?)\s*:\s*([A-Za-z|?-]+)$/.exec(line);
        if (!m)
          fail("INVALID_INPUT", ["Cannot read the type rule `{l}`; use path: type.", "មិនអាចអានច្បាប់ប្រភេទ `{l}` ទេ ប្រើ path: type។"], {
            l: line.slice(0, 60),
          });
        const nullable = m![2].endsWith("?");
        const types = m![2].replace(/\?$/, "").split("|");
        for (const t of types)
          if (!SIMPLE_TYPES.includes(t))
            fail("INVALID_INPUT", ["Unknown type {t}. Use: {all}.", "ប្រភេទមិនស្គាល់ {t}។ ប្រើ៖ {all}។"], { t, all: SIMPLE_TYPES.join(", ") });
        if (nullable) types.push("null");
        const hits = resolveTokens(data, parseFieldPath(m![1]), true);
        if (!hits.length) hits.push({ pointer: "(no match)", value: undefined, parent: null, key: null, missing: true });
        for (const h of hits) {
          const absent = (h as { missing?: boolean }).missing;
          const ok = absent ? !o.bool("strict", false) : types.some((t) => typeMatches(h.value, t));
          if (!ok) bad++;
          rows.push([m![1], h.pointer || "(root)", types.join("|"), absent ? "(absent)" : jtype(h.value), ok ? "ok" : "MISMATCH"]);
        }
      }
      return out(
        `${bad ? `${bad} type mismatch(es)` : "All types match"} in ${rows.length} check(s)\n\n${table(["Rule", "Pointer", "Expected", "Actual", "Result"], rows)}\n`,
        "type-check.md",
        "text/markdown",
        { checks: rows.length, mismatches: bad },
      );
    }),
  }),

  "api-field-format-validator": defineTool({
    nameKh: "កម្មវិធីផ្ទៀងផ្ទាត់ format វាល API",
    desc: [
      "Validates field values against a format: every ajv-formats name (email, uri, uuid, date, date-time, time, duration, ipv4, ipv6, hostname, json-pointer, regex ...) plus e164 phone numbers, ISO 3166 country, ISO 4217 currency, IBAN (checksum), payment card (Luhn), hex-color, semver, mac-address and port.",
      "ផ្ទៀងផ្ទាត់តម្លៃវាលតាម format៖ ឈ្មោះ ajv-formats ទាំងអស់ (email uri uuid date date-time time duration ipv4 ipv6 hostname json-pointer regex ...) បូកលេខទូរស័ព្ទ e164 ប្រទេស ISO 3166 រូបិយប័ណ្ណ ISO 4217 IBAN (checksum) កាតបង់ប្រាក់ (Luhn) hex-color semver mac-address និង port។",
    ],
    use: [
      "Check individual values quickly (mode lines) or the formats of named fields in a payload.",
      "ពិនិត្យតម្លៃដាច់ដោយឡែកបានលឿន (mode lines) ឬ format នៃវាលដែលមានឈ្មោះក្នុង payload។",
    ],
    kind: "validator",
    sensitive: true,
    options: [
      box(
        "mode lines: one `format: value` per line. mode payload: a JSON payload.",
        "mode lines៖ មួយ `format: value` ក្នុងមួយបន្ទាត់។ mode payload៖ payload JSON។",
      ),
      se(
        "mode",
        ["lines", "payload"],
        "lines",
        "lines: each input line is `format: value`. payload: the input is JSON and `formats` maps paths to formats.",
        "lines៖ បន្ទាត់នីមួយៗជា `format: value`។ payload៖ input ជា JSON ហើយ `formats` ផែនទី path ទៅ format។",
      ),
      ar(
        "formats",
        "",
        "For payload mode: `path: format` per line (for example email: email, items[].country: iso-country).",
        "សម្រាប់ mode payload៖ `path: format` មួយក្នុងមួយបន្ទាត់ (ឧ. email: email, items[].country: iso-country)។",
      ),
    ],
    samples: [
      {
        input:
          "email: ada@example.com\nuuid: 123e4567-e89b-12d3-a456-426614174000\ne164: +855 12 345 678\niso-currency: KHR\niban: GB82 WEST 1234 5698 7654 32\ndate: 2024-02-30\nipv4: 10.0.0.256",
      },
      {
        input: '{"contact":{"mail":"x@y.io","phone":"+85512345678"},"lines":[{"country":"KH"},{"country":"XX"}],"card":"4111111111111111"}',
        options: { mode: "payload", formats: "contact.mail: email\ncontact.phone: e164\nlines[].country: iso-country\ncard: credit-card" },
      },
    ],
    limits: [
      "Format names follow ajv-formats (JSON Schema) and a fixed ISO country / currency table; they check syntax and checksums, not whether an e-mail, phone or card actually exists.",
      "ឈ្មោះ format តាម ajv-formats ហើយតារាងប្រទេស / រូបិយប័ណ្ណ ISO ថេរ។ វាពិនិត្យវាក្យសម្ព័ន្ធ និង checksum មិនមែនថា e-mail ទូរស័ព្ទ ឬកាតមានពិតទេ។",
    ],
    related: ["api-data-type-validator", "json-schema-validator"],
    ui: { inputLanguage: "text", outputLanguage: "markdown" },
    run: fromText((text, o) => {
      const check = (fmt: string, value: string): boolean | null => {
        const f = fmt.toLowerCase();
        const compact = f === "e164" ? value.replace(/[\s()-]/g, "") : f === "iban" ? value : value;
        if (hasOwn(EXTRA_FORMATS, f)) return EXTRA_FORMATS[f](compact);
        const c = formatCheck(fmt);
        return c ? c(value) : null;
      };
      const rows: string[][] = [];
      const add = (where: string, fmt: string, value: unknown): void => {
        if (typeof value !== "string") return void rows.push([where, fmt, short(value, 30), "INVALID", "value is not a string"]);
        const r = check(fmt, value);
        rows.push([
          where,
          fmt,
          short(value, 40),
          r === null ? "UNKNOWN FORMAT" : r ? "valid" : "INVALID",
          r === null ? "see the description for supported formats" : "",
        ]);
      };
      if (o.choice("mode", ["lines", "payload"] as const, "lines") === "lines") {
        for (const l of lines(text)) {
          const i = l.indexOf(":");
          if (i < 1)
            fail("INVALID_INPUT", ["Line `{l}` is not format: value.", "បន្ទាត់ `{l}` មិនមែន format: value ទេ។"], { l: l.slice(0, 40) });
          add(`line`, l.slice(0, i).trim(), l.slice(i + 1).trim());
        }
      } else {
        const data = parseStrictJson(text, "payload");
        for (const l of lines(str(o, "formats"))) {
          const m = /^(.+?)\s*:\s*([\w-]+)$/.exec(l);
          if (!m)
            fail("INVALID_INPUT", ["Cannot read `{l}`; use path: format.", "មិនអាចអាន `{l}` ទេ ប្រើ path: format។"], { l: l.slice(0, 40) });
          const hits = resolveTokens(data, parseFieldPath(m![1]), true);
          if (!hits.length) rows.push([m![1], m![2], "", "INVALID", "path not found"]);
          for (const h of hits)
            if ((h as { missing?: boolean }).missing) rows.push([h.pointer, m![2], "", "INVALID", "path not found"]);
            else add(h.pointer, m![2], h.value);
        }
      }
      if (!rows.length) fail("MISSING_INPUT", ["Nothing to check.", "គ្មានអ្វីត្រូវពិនិត្យទេ។"]);
      const bad = rows.filter((r) => r[3] !== "valid").length;
      return out(
        `${rows.length - bad} of ${rows.length} value(s) valid\n\n${table(["Where", "Format", "Value", "Result", "Note"], rows)}\n`,
        "format-check.md",
        "text/markdown",
        { checked: rows.length, invalid: bad },
      );
    }),
  }),

  "api-payload-size-calculator": defineTool({
    nameKh: "កម្មវិធីគណនាទំហំ payload API",
    desc: [
      "Measures a payload exactly: characters, UTF-8 and UTF-16 bytes, minified and pretty JSON size, gzip and deflate size (level 6), Base64 overhead, and the largest top-level fields. Compares against common gateway body limits.",
      "វាស់ payload ឲ្យច្បាស់លាស់៖ តួអក្សរ បៃ UTF-8 និង UTF-16 ទំហំ JSON បង្រួម និងរៀបចំ ទំហំ gzip និង deflate (កម្រិត 6) បន្ទុក Base64 និងវាលកម្រិតកំពូលធំបំផុត។ ប្រៀបធៀបជាមួយដែនកំណត់ body ទូទៅនៃ gateway។",
    ],
    use: [
      "Check whether a request fits a body limit, and how much compression or minifying would save.",
      "ពិនិត្យថា request សមនឹងដែនកំណត់ body ឬអត់ និងការបង្រួម ឬ minify នឹងសន្សំបានប៉ុន្មាន។",
    ],
    kind: "calculator",
    sensitive: true,
    options: [
      box("The payload text (JSON or any text).", "អត្ថបទ payload (JSON ឬអត្ថបទណាមួយ)។"),
      nu("limitKb", 0, 0, 1_000_000, "Your own limit in KiB to compare against (0 = none).", "ដែនកំណត់របស់អ្នកជា KiB សម្រាប់ប្រៀបធៀប (0 = គ្មាន)។"),
    ],
    samples: [
      { input: ORDER },
      {
        input: JSON.stringify({
          rows: Array.from({ length: 200 }, (_, i) => ({ id: i, name: `user-${i}`, note: "ការសាកល្បង", active: i % 2 === 0 })),
        }),
        options: { limitKb: 8 },
      },
    ],
    limits: [
      "gzip uses level 6 (pako); Brotli is not available in the browser engine, so it is not estimated. Limits listed are commonly documented defaults: confirm them in your gateway or cloud settings.",
      "gzip ប្រើកម្រិត 6 (pako)។ Brotli មិនមានទេ ដូច្នេះមិនបានប៉ាន់ស្មាន។ ដែនកំណត់ដែលបានរាយជាលំនាំដើមដែលមានឯកសារទូទៅ សូមបញ្ជាក់ក្នុងការកំណត់ gateway ឬ cloud របស់អ្នក។",
    ],
    related: ["api-response-size-analyzer", "api-compression-ratio-calculator"],
    ui: { inputLanguage: "json", outputLanguage: "markdown" },
    run: fromText((text, o) => {
      const s = sizesOf(text);
      const rows: (string | number)[][] = [
        ["Characters", s.chars, ""],
        ["UTF-8 bytes", s.utf8, fmtBytes(s.utf8)],
        ["UTF-16 bytes", s.utf16, fmtBytes(s.utf16)],
      ];
      if (s.minified !== null)
        rows.push(
          ["Minified JSON bytes", s.minified, `${round((1 - s.minified / s.utf8) * 100, 1)}% smaller than input`],
          ["Pretty JSON (2 spaces) bytes", s.pretty!, ""],
        );
      rows.push(
        ["gzip (level 6) bytes", s.gzip, `${round((s.gzip / Math.max(1, s.utf8)) * 100, 1)}% of original`],
        ["deflate (level 6) bytes", s.deflate, ""],
        [
          "Base64 of the UTF-8 bytes",
          s.base64,
          `+${round(((s.base64 - s.utf8) / Math.max(1, s.utf8)) * 100, 1)}% (formula 4 * ceil(n / 3))`,
        ],
      );
      let top = "";
      try {
        const v = JSON.parse(text);
        if (isObj(v)) {
          const parts = Object.keys(v)
            .map((k) => [k, utf8Length(JSON.stringify(v[k]) ?? "")] as [string, number])
            .sort((a, b) => b[1] - a[1])
            .slice(0, 8);
          top = `\n\nLargest top-level fields\n${table(
            ["Field", "Bytes", "Share"],
            parts.map(([k, n]) => [k, n, `${round((n / Math.max(1, s.minified ?? s.utf8)) * 100, 1)}%`]),
          )}`;
        }
      } catch {
        /* not JSON */
      }
      const limits: [string, number][] = [
        ["nginx client_max_body_size default", 1024 * 1024],
        ["AWS Lambda synchronous payload", 6 * 1024 * 1024],
        ["Amazon API Gateway payload", 10 * 1024 * 1024],
      ];
      const own = o.num("limitKb", 0, 0, 1_000_000) * 1024;
      if (own) limits.unshift(["Your limit", own]);
      const lim = table(
        ["Limit", "Bytes", "This payload (UTF-8)"],
        limits.map(([n, b]) => [n, b, s.utf8 <= b ? `fits (${round((s.utf8 / b) * 100, 1)}%)` : "TOO LARGE"]),
      );
      return out(`${table(["Measure", "Value", "Note"], rows)}${top}\n\n${lim}\n`, "payload-size.md", "text/markdown", {
        utf8: s.utf8,
        gzip: s.gzip,
        base64: s.base64,
      });
    }),
  }),

  "api-payload-comparison": defineTool({
    nameKh: "ការប្រៀបធៀប payload API",
    desc: [
      "Structural JSON diff of two payloads by JSON pointer: added, removed, changed and type-changed values, with options to ignore keys (timestamps, ids), ignore array order, tolerate small number differences and ignore key case.",
      "ភាពខុសគ្នារចនាសម្ព័ន្ធ JSON នៃ payload ពីរតាម JSON pointer៖ តម្លៃបន្ថែម លុប ផ្លាស់ប្តូរ និងប្តូរប្រភេទ ជាមួយជម្រើសមិនអើពើ key (ពេលវេលា id) លំដាប់ array ភាពខុសគ្នាលេខតូច និងអក្សរធំតូចនៃ key។",
    ],
    use: [
      "Compare an expected and an actual response, or two environments, ignoring noisy fields.",
      "ប្រៀបធៀប response ដែលរំពឹង និងពិត ឬបរិស្ថានពីរ ដោយមិនអើពើវាលរំខាន។",
    ],
    kind: "comparison",
    sensitive: true,
    options: [
      box("The first (expected / old) JSON payload.", "payload JSON ទីមួយ (រំពឹង / ចាស់)។"),
      ar("other", "", "The second (actual / new) JSON payload.", "payload JSON ទីពីរ (ពិត / ថ្មី)។"),
      tx(
        "ignoreKeys",
        "",
        "Comma-separated key names to ignore anywhere (for example updatedAt, requestId).",
        "ឈ្មោះ key បំបែកដោយក្បៀស ដែលមិនអើពើគ្រប់ទីកន្លែង (ឧ. updatedAt, requestId)។",
      ),
      bo("ignoreOrder", false, "Treat arrays as unordered (sorted before comparing).", "ចាត់ទុក array ជាគ្មានលំដាប់ (តម្រៀបមុនប្រៀបធៀប)។"),
      nu("tolerance", 0, 0, 1_000_000, "Numbers closer than this are equal.", "លេខដែលជិតជាងនេះត្រូវបានចាត់ទុកស្មើ។"),
      bo("caseInsensitive", false, "Ignore case of keys and string values.", "មិនអើពើអក្សរធំតូចនៃ key និងតម្លៃ string។"),
    ],
    samples: [
      {
        input: '{"id":1,"name":"A","tags":["x","y"],"updatedAt":"2024-01-01"}',
        options: { other: '{"id":1,"name":"B","tags":["x","y","z"],"updatedAt":"2024-02-02","new":true}', ignoreKeys: "updatedAt" },
      },
      {
        input: '{"items":[3,1,2],"price":9.99,"Owner":"Kim"}',
        options: { other: '{"items":[1,2,3],"price":10,"owner":"KIM"}', ignoreOrder: true, tolerance: 0.05, caseInsensitive: true },
      },
    ],
    related: ["json-schema-comparison", "api-contract-comparison"],
    ui: { inputLanguage: "json", outputLanguage: "markdown" },
    run: fromBoth((text, o) => {
      const a = parseStrictJson(text, "first payload");
      const b = parseStrictJson(
        str(o, "other") || fail("MISSING_OPTION", ["Provide the second payload in the other option.", "សូមផ្តល់ payload ទីពីរក្នុងជម្រើស other។"]),
        "second payload",
      );
      const diffs = diffValues(a, b, {
        ignoreKeys: new Set(
          (o.str("ignoreKeys", "", false, null, 2000) ?? "")
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean),
        ),
        ignoreOrder: o.bool("ignoreOrder", false),
        tolerance: o.num("tolerance", 0, 0, 1e6),
        caseInsensitive: o.bool("caseInsensitive", false),
      });
      const body = diffs.length
        ? table(
            ["Pointer", "Kind", "First", "Second"],
            diffs.map((d) => [d.pointer, d.kind, d.a === undefined ? "" : showDiffValue(d.a), d.b === undefined ? "" : showDiffValue(d.b)]),
          )
        : "The payloads are equivalent.";
      return out(`${diffs.length} difference(s)\n\n${body}\n`, "payload-diff.md", "text/markdown", { differences: diffs.length });
    }),
  }),

  "api-payload-masking-tool": defineTool({
    nameKh: "ឧបករណ៍បិទបាំង payload API",
    desc: [
      "Masks sensitive values in a JSON payload (or plain text) before sharing: named fields and wildcards (*token*), paths, the default list of secret-like field names, and secrets found inside strings (JWTs, keys, cards, e-mails ...). Modes: full, partial or remove.",
      "បិទបាំងតម្លៃរសើបក្នុង payload JSON (ឬអត្ថបទធម្មតា) មុនចែករំលែក៖ វាលដែលមានឈ្មោះ និង wildcard (*token*) path បញ្ជីឈ្មោះវាលស្រដៀងសម្ងាត់លំនាំដើម និងសម្ងាត់ក្នុង string (JWT សោ កាត e-mail ...)។ របៀប៖ full partial ឬ remove។",
    ],
    use: [
      "Make a captured request or log safe to paste into a ticket or chat.",
      "ធ្វើឲ្យ request ឬ log ដែលបានចាប់មានសុវត្ថិភាពសម្រាប់បិទភ្ជាប់ក្នុង ticket ឬ chat។",
    ],
    kind: "converter",
    sensitive: true,
    options: [
      box("JSON payload, or plain text.", "payload JSON ឬអត្ថបទធម្មតា។"),
      tx(
        "fields",
        "",
        "Extra fields to mask: names (password, *token*) or paths (user.card, items[].secret), comma separated.",
        "វាលបន្ថែមដែលត្រូវបិទបាំង៖ ឈ្មោះ (password, *token*) ឬ path (user.card, items[].secret) បំបែកដោយក្បៀស។",
      ),
      se(
        "mode",
        ["full", "partial", "remove"],
        "partial",
        "full: ***; partial: keep the last characters or the e-mail domain; remove: delete the field.",
        "full៖ ***; partial៖ រក្សាតួអក្សរចុងក្រោយ ឬដែន e-mail; remove៖ លុបវាល។",
      ),
      bo(
        "defaults",
        true,
        "Also mask fields whose NAME looks secret (password, token, apiKey, authorization, card ...).",
        "បិទបាំងវាលដែល ឈ្មោះ មើលទៅដូចសម្ងាត់ផងដែរ (password token apiKey authorization card ...)។",
      ),
      bo("patterns", true, "Also redact secrets found inside string values.", "លុបសម្ងាត់ដែលរកឃើញក្នុងតម្លៃ string ផងដែរ។"),
      nu("indent", 2, 0, 8, "JSON indentation (0 = minified).", "ការចូលបន្ទាត់ JSON (0 = បង្រួម)។"),
    ],
    samples: [
      { input: ORDER },
      {
        input:
          '{"headers":{"Authorization":"Bearer abcdefghijklmnopqrstuvwxyz012345"},"note":"call +85512345678 or mail me@corp.com, card 4111 1111 1111 1111","ids":[{"ssn":"123-45-6789","keep":"yes"}]}',
        options: { mode: "full", fields: "ids[].ssn" },
      },
    ],
    limits: [
      "Pattern detection is heuristic: it can miss unusual secrets or flag harmless values. Always review the result before sharing, and mask at the source for real data pipelines.",
      "ការរកឃើញតាមលំនាំជា heuristic អាចខកខានសម្ងាត់មិនធម្មតា ឬដាក់ទង់តម្លៃមិនអន្តរាយ។ ត្រូវពិនិត្យលទ្ធផលជានិច្ចមុនចែករំលែក។",
    ],
    related: ["api-sensitive-data-detector"],
    ui: { inputLanguage: "json", outputLanguage: "json" },
    run: fromText((text, o) => {
      const mode = o.choice("mode", ["full", "partial", "remove"] as const, "partial") as MaskMode;
      const fields = (o.str("fields", "", false, null, 5000) ?? "")
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
      let data: unknown;
      try {
        data = parseStrictJson(text);
      } catch {
        const m = maskText(text, mode);
        return out(m.text + "\n", "masked.txt", "text/plain", { masked: m.count, json: false });
      }
      const r = maskJson(data, { fields, mode, patterns: o.bool("patterns", true), defaults: o.bool("defaults", true) });
      return out(pretty(r.value, o.int("indent", 2, 0, 8)) + "\n", "masked.json", "application/json", { masked: r.count, json: true });
    }),
  }),

  "api-sensitive-data-detector": defineTool({
    nameKh: "កម្មវិធីរកទិន្នន័យរសើបក្នុង API",
    desc: [
      "Scans a payload, header dump or log for secrets and personal data: JWTs, private keys, AWS/GitHub/Slack/Stripe/Google keys, bearer and basic credentials, URLs with passwords, Luhn-valid cards, IBANs, SSNs, e-mails, phone numbers, IPs, and fields whose names look secret. Shows only a redacted preview.",
      "ស្កេន payload ការចម្លង header ឬ log រកសម្ងាត់ និងទិន្នន័យផ្ទាល់ខ្លួន៖ JWT សោឯកជន សោ AWS/GitHub/Slack/Stripe/Google ព័ត៌មានសម្គាល់ bearer និង basic URL មានពាក្យសម្ងាត់ កាត Luhn ត្រឹមត្រូវ IBAN SSN e-mail លេខទូរស័ព្ទ IP និងវាលដែលឈ្មោះមើលទៅដូចសម្ងាត់។ បង្ហាញតែការមើលជាមុនដែលបានលាក់។",
    ],
    use: [
      "Audit a response, log or HAR excerpt for leaks before it is stored or shared.",
      "ស្ទង់ response log ឬ HAR សម្រាប់ការលេចធ្លាយមុនរក្សាទុក ឬចែករំលែក។",
    ],
    kind: "analyzer",
    sensitive: true,
    options: [
      box("JSON, headers or any text to scan.", "JSON header ឬអត្ថបទណាមួយដែលត្រូវស្កេន។"),
      bo("names", true, "Also flag fields whose name looks secret.", "ដាក់ទង់វាលដែលឈ្មោះមើលទៅដូចសម្ងាត់ផងដែរ។"),
      se("minSeverity", ["low", "medium", "high"], "low", "Hide findings below this severity.", "លាក់លទ្ធផលក្រោមកម្រិតនេះ។"),
    ],
    samples: [
      { input: ORDER },
      {
        input:
          'GET /v1/pay HTTP/1.1\nAuthorization: Bearer eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjMifQ.c2lnbmF0dXJl\nX-Key: AKIAIOSFODNN7EXAMPLE\nbody: {"card":"4242 4242 4242 4242","iban":"DE89 3704 0044 0532 0130 00"}',
        options: { minSeverity: "medium" },
      },
    ],
    limits: [
      "Heuristic regular expressions and checksums; a clean report does not prove there are no secrets. Matches are shown only as a redacted preview and never leave the browser.",
      "regular expression heuristic និង checksum។ របាយការណ៍ស្អាតមិនបញ្ជាក់ថាគ្មានសម្ងាត់ទេ។ ការផ្គូផ្គងបង្ហាញជាការមើលជាមុនដែលបានលាក់ ហើយមិនចាកចេញពីកម្មវិធីរុករកទេ។",
    ],
    related: ["api-payload-masking-tool"],
    ui: { inputLanguage: "json", outputLanguage: "markdown" },
    run: fromText((text, o) => {
      const rank = { low: 0, medium: 1, high: 2 } as const;
      const min = rank[o.choice("minSeverity", ["low", "medium", "high"] as const, "low")];
      let findings;
      try {
        findings = detectSensitive(parseStrictJson(text), o.bool("names", true));
      } catch {
        findings = scanString(text).map((h) => ({
          pointer: `offset ${h.index}`,
          id: h.id,
          label: h.label,
          severity: h.severity,
          by: "value" as const,
          preview: `${h.match.slice(0, 2)}${"*".repeat(Math.min(8, Math.max(0, h.match.length - 4)))}${h.match.slice(-2)} (${h.match.length} chars)`,
        }));
      }
      const shown = findings.filter((f) => rank[f.severity] >= min);
      const hi = shown.filter((f) => f.severity === "high").length;
      return out(
        `${shown.length} finding(s), ${hi} high severity\n\n${
          shown.length
            ? table(
                ["Where", "Type", "Severity", "Found by", "Preview"],
                shown.map((f) => [f.pointer, f.label, f.severity, f.by, f.preview]),
              )
            : "No sensitive data detected."
        }\n`,
        "sensitive-data.md",
        "text/markdown",
        { findings: shown.length, high: hi },
      );
    }),
  }),

  "api-response-data-extractor": defineTool({
    nameKh: "កម្មវិធីទាញទិន្នន័យពី response API",
    desc: [
      "Pulls named values out of a JSON response with simple paths (a.b[0].c, items[].id), JSONPath ($..price) or JMESPath (items[?qty>`1`].sku), chosen per expression. Output as JSON, a table, CSV or shell-safe NAME=value lines for chaining requests.",
      "ទាញតម្លៃដែលមានឈ្មោះចេញពី response JSON ដោយ path សាមញ្ញ (a.b[0].c items[].id) JSONPath ($..price) ឬ JMESPath (items[?qty>`1`].sku) ជ្រើសតាមកន្សោម។ លទ្ធផលជា JSON តារាង CSV ឬបន្ទាត់ NAME=value សុវត្ថិភាព shell សម្រាប់ភ្ជាប់សំណើ។",
    ],
    use: [
      "Grab ids, tokens or counts from a response to feed the next request or a report.",
      "យក id token ឬចំនួនពី response ដើម្បីបញ្ចូលសំណើបន្ទាប់ ឬរបាយការណ៍។",
    ],
    kind: "parser",
    sensitive: true,
    options: [
      box("The JSON response.", "response JSON។"),
      ar(
        "extract",
        "",
        "One extraction per line: `name = expression` (or just the expression).",
        "ការទាញមួយក្នុងមួយបន្ទាត់៖ `name = expression` (ឬគ្រាន់តែកន្សោម)។",
      ),
      se(
        "engine",
        ["auto", "path", "jsonpath", "jmespath"],
        "auto",
        "Expression language. auto: $... is JSONPath, plain dotted paths are simple paths, anything else JMESPath.",
        "ភាសាកន្សោម។ auto៖ $... ជា JSONPath path ចុចធម្មតាជា path សាមញ្ញ ផ្សេងទៀតជា JMESPath។",
      ),
      se(
        "format",
        ["json", "table", "csv", "env"],
        "json",
        "Output format. env prints NAME='value' lines safe to eval in a shell.",
        "ទម្រង់លទ្ធផល។ env បោះពុម្ពបន្ទាត់ NAME='value' សុវត្ថិភាពសម្រាប់ eval ក្នុង shell។",
      ),
    ],
    samples: [
      {
        input: ORDER,
        options: { extract: "customer = name\ncity = address.city\nskus = items[].sku\nqty = $.items[?(@.qty != null)].qty" },
      },
      {
        input: '{"data":{"token":"abc123","users":[{"id":1,"tags":["a","b"]},{"id":2,"tags":[]}]}}',
        options: { extract: "TOKEN = data.token\nIDS = data.users[*].id\nTAGGED = data.users[?length(tags) > `0`].id", format: "env" },
      },
    ],
    limits: [
      "Runs on the pasted response only (no requests are sent). Results are capped at 10000 nodes and 400000 evaluation steps.",
      "ដំណើរការលើ response ដែលបិទភ្ជាប់តែប៉ុណ្ណោះ (មិនផ្ញើសំណើទេ)។ លទ្ធផលកំណត់ 10000 node និង 400000 ជំហានវាយតម្លៃ។",
    ],
    related: ["jsonpath-api-response-extractor", "api-response-transformation-tool"],
    ui: { inputLanguage: "json", outputLanguage: "json" },
    run: fromText((text, o) => {
      const data = parseStrictJson(text, "response");
      const engine = o.choice("engine", ["auto", "path", "jsonpath", "jmespath"] as const, "auto");
      const rows: { name: string; expr: string; value: unknown; matches: number; engine: string }[] = [];
      for (const l of lines(str(o, "extract"))) {
        const m = /^([A-Za-z_][\w-]*)\s*=\s*(.+)$/.exec(l);
        const name = m ? m[1] : `value${rows.length + 1}`;
        const expr = m ? m[2] : l;
        if (rows.length >= 200) fail("TOO_MANY", ["At most 200 extractions.", "អតិបរមា 200 ការទាញ។"]);
        rows.push({ name, expr, ...extractOne(data, expr, engine) });
      }
      if (!rows.length) fail("MISSING_OPTION", ["Add at least one expression to extract.", "សូមបន្ថែមកន្សោមយ៉ាងតិចមួយដើម្បីទាញ។"]);
      const fmt = o.choice("format", ["json", "table", "csv", "env"] as const, "json");
      const text1 = (v: unknown): string => (typeof v === "string" ? v : (JSON.stringify(v) ?? ""));
      let body: string;
      if (fmt === "table")
        body = table(
          ["Name", "Expression", "Engine", "Matches", "Value"],
          rows.map((r) => [r.name, r.expr, r.engine, r.matches, short(r.value, 80)]),
        );
      else if (fmt === "csv") body = ["name,value", ...rows.map((r) => `${csvCell(r.name)},${csvCell(text1(r.value))}`)].join("\n");
      else if (fmt === "env") body = rows.map((r) => `${r.name.replace(/[^A-Za-z0-9_]/g, "_")}=${shq(text1(r.value))}`).join("\n");
      else body = pretty(Object.fromEntries(rows.map((r) => [r.name, r.value])));
      return out(
        body + "\n",
        fmt === "csv" ? "extracted.csv" : fmt === "json" ? "extracted.json" : "extracted.txt",
        fmt === "json" ? "application/json" : "text/plain",
        { extractions: rows.length, empty: rows.filter((r) => r.matches === 0).length },
      );
    }),
  }),

  "jsonpath-api-response-extractor": defineTool({
    nameKh: "កម្មវិធីទាញ JSONPath ពី response API",
    desc: [
      "Evaluates a JSONPath query (RFC 9535 style: names, indexes, negative indexes, slices, wildcards, recursive descent, unions, filters with && || ! and length/count/match/search) and lists every match with its normalized path.",
      "វាយតម្លៃសំណួរ JSONPath (ស្ទីល RFC 9535៖ ឈ្មោះ លិបិក្រម លិបិក្រមអវិជ្ជមាន slice wildcard recursive descent union filter ជាមួយ && || ! និង length/count/match/search) ហើយរាយរាល់ការផ្គូផ្គងជាមួយ path ធម្មតា។",
    ],
    use: [
      "Select deep or repeated nodes in an API response, for example every price or all failed items.",
      "ជ្រើស node ជ្រៅ ឬដដែលៗក្នុង response API ឧទាហរណ៍តម្លៃទាំងអស់ ឬធាតុដែលបរាជ័យទាំងអស់។",
    ],
    kind: "parser",
    sensitive: true,
    options: [
      box("The JSON response.", "response JSON។"),
      tx("path", "$..price", "The JSONPath query, for example $.items[?(@.qty > 1)].sku", "សំណួរ JSONPath ឧទាហរណ៍ $.items[?(@.qty > 1)].sku"),
      se(
        "output",
        ["values", "paths", "both"],
        "both",
        "What to print: values, normalized paths or both.",
        "អ្វីដែលត្រូវបោះពុម្ព៖ តម្លៃ path ធម្មតា ឬទាំងពីរ។",
      ),
    ],
    samples: [
      {
        input:
          '{"store":{"book":[{"title":"A","price":8.95,"cat":"fiction"},{"title":"B","price":12.99,"cat":"ref"}],"bicycle":{"price":19.95}}}',
        options: { path: "$..price" },
      },
      {
        input:
          '{"store":{"book":[{"title":"A","price":8.95,"cat":"fiction"},{"title":"B","price":12.99,"cat":"ref"},{"title":"C","price":5,"cat":"fiction"}]}}',
        options: { path: "$.store.book[?(@.cat == 'fiction' && @.price < 9)].title", output: "values" },
      },
    ],
    limits: [
      "RFC 9535 subset: no custom functions. match/search refuse patterns that could backtrack catastrophically. Work is bounded (400000 steps, 10000 results).",
      "សំណុំរងនៃ RFC 9535៖ គ្មានអនុគមន៍ផ្ទាល់ខ្លួន។ match/search បដិសេធ pattern ដែលអាច backtrack ខ្លាំង។ ការងារមានដែនកំណត់ (400000 ជំហាន 10000 លទ្ធផល)។",
    ],
    related: ["api-response-data-extractor", "xpath-api-response-extractor"],
    ui: { inputLanguage: "json", outputLanguage: "json" },
    run: fromText((text, o) => {
      const nodes = queryJsonPath(parseStrictJson(text, "response"), str(o, "path", "$"));
      const mode = o.choice("output", ["values", "paths", "both"] as const, "both");
      const body =
        mode === "values"
          ? pretty(nodes.map((n) => n.value))
          : mode === "paths"
            ? nodes.map((n) => normalizedPath(n.path)).join("\n")
            : table(
                ["Path", "Value"],
                nodes.map((n) => [normalizedPath(n.path), short(n.value, 100)]),
              );
      return out(`${nodes.length} match(es)\n\n${body}\n`, "jsonpath-result.md", "text/markdown", { matches: nodes.length });
    }),
  }),

  "xpath-api-response-extractor": defineTool({
    nameKh: "កម្មវិធីទាញ XPath ពី response API",
    desc: [
      "Evaluates an XPath 1.0 expression on an XML or SOAP response with the browser DOM and lists the matching elements, attributes or text, or the number, string or boolean result. Namespace prefixes can be declared.",
      "វាយតម្លៃកន្សោម XPath 1.0 លើ response XML ឬ SOAP ដោយ DOM របស់កម្មវិធីរុករក ហើយរាយ element attribute ឬអត្ថបទដែលផ្គូផ្គង ឬលទ្ធផលជាលេខ string ឬ boolean។ អាចប្រកាស prefix namespace។",
    ],
    use: ["Read values from SOAP or XML APIs, including namespaced elements.", "អានតម្លៃពី API SOAP ឬ XML រួមទាំង element ដែលមាន namespace។"],
    kind: "parser",
    sensitive: true,
    options: [
      box("The XML response.", "response XML។"),
      tx(
        "xpath",
        "//item/@id",
        "The XPath 1.0 expression, for example //s:Body//m:price/text()",
        "កន្សោម XPath 1.0 ឧទាហរណ៍ //s:Body//m:price/text()",
      ),
      ar(
        "namespaces",
        "",
        "Namespace prefixes, one `prefix=uri` per line, used in the expression.",
        "prefix namespace មួយ `prefix=uri` ក្នុងមួយបន្ទាត់ ប្រើក្នុងកន្សោម។",
      ),
    ],
    samples: [
      {
        input: '<orders><item id="1"><price>9.5</price></item><item id="2"><price>12</price></item></orders>',
        options: { xpath: "//item/@id" },
      },
      {
        input:
          '<s:Envelope xmlns:s="http://schemas.xmlsoap.org/soap/envelope/"><s:Body><m:total xmlns:m="urn:shop">42.10</m:total></s:Body></s:Envelope>',
        options: { xpath: "number(//s:Body/m:total)", namespaces: "s=http://schemas.xmlsoap.org/soap/envelope/\nm=urn:shop" },
      },
    ],
    limits: [
      "Uses the browser DOMParser and document.evaluate (XPath 1.0 only). DOCTYPE and ENTITY declarations are refused to prevent XXE and entity-expansion attacks. Results are capped at 2000 nodes.",
      "ប្រើ DOMParser និង document.evaluate របស់កម្មវិធីរុករក (XPath 1.0 តែប៉ុណ្ណោះ)។ ការប្រកាស DOCTYPE និង ENTITY ត្រូវបានបដិសេធដើម្បីការពារ XXE។ លទ្ធផលកំណត់ 2000 node។",
    ],
    related: ["jsonpath-api-response-extractor", "api-response-data-extractor"],
    ui: { inputLanguage: "xml", outputLanguage: "markdown" },
    run: fromText((text, o) => {
      const ns: Record<string, string> = {};
      for (const l of lines(str(o, "namespaces"))) {
        const i = l.indexOf("=");
        if (i < 1)
          fail("INVALID_INPUT", ["Namespace line `{l}` must be prefix=uri.", "បន្ទាត់ namespace `{l}` ត្រូវតែជា prefix=uri។"], {
            l: l.slice(0, 40),
          });
        setOwn(ns, l.slice(0, i).trim(), l.slice(i + 1).trim());
      }
      const r = xpathQuery(text, str(o, "xpath", "/*"), ns);
      return out(
        `${r.type}: ${r.rows.length} result(s)\n\n${table(
          ["#", "Kind", "Value"],
          r.rows.map((x, i) => [i + 1, x.kind, x.value.length > 300 ? x.value.slice(0, 297) + "..." : x.value]),
        )}\n`,
        "xpath-result.md",
        "text/markdown",
        { results: r.rows.length, type: r.type },
      );
    }),
  }),

  "api-response-transformation-tool": defineTool({
    nameKh: "ឧបករណ៍បំប្លែង response API",
    desc: [
      "Reshapes a JSON response with a pipeline of operations: pick or omit fields (paths, applied to every item of arrays), rename a field, flatten to dotted keys, sort keys, or run any JMESPath expression.",
      "ផ្លាស់ប្តូររូបរាង response JSON ដោយខ្សែប្រតិបត្តិការ៖ ជ្រើស ឬលុបវាល (path អនុវត្តលើធាតុ array នីមួយៗ) ប្តូរឈ្មោះវាល flatten ទៅ key មានចុច តម្រៀប key ឬដំណើរការកន្សោម JMESPath ណាមួយ។",
    ],
    use: [
      "Trim a large response to the fields you need or adapt it to another shape before sharing or testing.",
      "កាត់ response ធំឲ្យនៅតែវាលដែលត្រូវការ ឬកែឲ្យត្រូវរូបរាងផ្សេងមុនចែករំលែក ឬសាកល្បង។",
    ],
    kind: "converter",
    sensitive: true,
    options: [
      box("The JSON response.", "response JSON។"),
      ar(
        "operations",
        "",
        "One operation per line, applied in order: pick a,b.c | omit a,b | rename path=newName | flatten [separator] | sort-keys | jmespath <expression>.",
        "មួយប្រតិបត្តិការក្នុងមួយបន្ទាត់ តាមលំដាប់៖ pick a,b.c | omit a,b | rename path=newName | flatten [separator] | sort-keys | jmespath <expression>។",
      ),
      nu("indent", 2, 0, 8, "JSON indentation (0 = minified).", "ការចូលបន្ទាត់ JSON (0 = បង្រួម)។"),
    ],
    samples: [
      {
        input: '{"total":2,"data":[{"id":1,"name":"A","secret":"x","meta":{"v":1}},{"id":2,"name":"B","secret":"y","meta":{"v":2}}]}',
        options: { operations: "jmespath data\npick id,name\nrename name=title" },
      },
      { input: '{"a":{"b":[1,{"c":2}]},"z":0}', options: { operations: "flatten .\nsort-keys", indent: 0 } },
    ],
    related: ["api-response-data-extractor", "jsonpath-api-response-extractor"],
    ui: { inputLanguage: "json", outputLanguage: "json" },
    run: fromText((text, o) => {
      let v = parseStrictJson(text, "response");
      const log: string[] = [];
      for (const l of lines(str(o, "operations"))) {
        const m = /^(\S+)\s*([\s\S]*)$/.exec(l)!;
        const [cmd, rest] = [m[1].toLowerCase(), m[2].trim()];
        if (cmd === "pick") v = pickPaths(v, pathList(rest));
        else if (cmd === "omit") v = omitPaths(v, pathList(rest));
        else if (cmd === "rename") {
          const i = rest.lastIndexOf("=");
          if (i < 1) fail("INVALID_OPERATION", ["rename needs path=newName.", "rename ត្រូវការ path=newName។"]);
          v = renameAt(
            v,
            parseFieldPath(rest.slice(0, i)).filter((t) => typeof t !== "number"),
            rest.slice(i + 1).trim(),
          );
        } else if (cmd === "flatten") v = flatten(v, rest || ".");
        else if (cmd === "sort-keys") {
          const sortDeep = (x: unknown, d = 0): unknown =>
            d > 100
              ? x
              : Array.isArray(x)
                ? x.map((y) => sortDeep(y, d + 1))
                : isObj(x)
                  ? Object.fromEntries(
                      Object.keys(x)
                        .sort()
                        .map((k) => [k, sortDeep(x[k], d + 1)]),
                    )
                  : x;
          v = sortDeep(v);
        } else if (cmd === "jmespath") v = jmes(v, rest);
        else
          fail(
            "INVALID_OPERATION",
            [
              "Unknown operation {c}. Use pick, omit, rename, flatten, sort-keys or jmespath.",
              "ប្រតិបត្តិការមិនស្គាល់ {c}។ ប្រើ pick omit rename flatten sort-keys ឬ jmespath។",
            ],
            { c: cmd.slice(0, 20) },
          );
        log.push(l);
      }
      return out(pretty(v, o.int("indent", 2, 0, 8)) + "\n", "transformed.json", "application/json", { operations: log.length });
    }),
  }),
};
