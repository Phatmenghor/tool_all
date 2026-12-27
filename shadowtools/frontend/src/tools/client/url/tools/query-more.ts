/* URL Tools: query parameter module, part 2 (duplicates, empties, object / CSV / form data conversion, nested and array builders). */
import { csvCell, parseCsv } from "../core/csv";
import { fail } from "../core/errors";
import { O, bo, limit, listOpt, mk, nu, se, tx, type Opts, type UrlTool } from "../core/kit";
import { objectToPairs, keyPath, pairsToObject, type ArrayStyle, type JsonValue, type Nesting } from "../core/query-object";
import { nameMatcher, readSrc, renderSrc, type RP, type Src } from "../core/qsrc";
import { out } from "../core/spec";
import { parseQuery, readLines, serializeQuery, type QueryStyle } from "../core/url-common";

const styleOf = (o: Opts): QueryStyle => o.choice("style", ["rfc3986", "form"], "rfc3986");
const plusOf = (o: Opts): boolean => o.bool("plusAsSpace", true);
const first = (text: string): string => readLines(text, true)[0];

function editLines(o: Opts, text: string, fn: (pairs: RP[], src: Src) => RP[]): ReturnType<typeof out> {
  const lines = readLines(text, true);
  let before = 0;
  let after = 0;
  const rows = lines.map((l) => {
    const src = readSrc(l, plusOf(o));
    const next = fn(src.pairs, src);
    before += src.pairs.length;
    after += next.length;
    return renderSrc(src, next);
  });
  return out(rows.join("\n"), "queries.txt", {
    lines: lines.length,
    parametersBefore: before,
    parametersAfter: after,
    removed: Math.max(0, before - after),
  });
}

const shq = (s: string): string => `'${s.replace(/'/g, "'\\''")}'`;
const html = (s: string): string => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const BOUNDARY = "----UrlToolsBoundary7MA4YWxkTrZu0gW";

/** Shell-like tokenizer for curl commands (single and double quotes, backslash escapes, line continuations). */
function tokenize(s: string): string[] {
  const out_: string[] = [];
  let cur = "";
  let has = false;
  let i = 0;
  const t = s.replace(/\\\r?\n/g, " ");
  while (i < t.length) {
    const c = t[i];
    if (c === "'") {
      const e = t.indexOf("'", i + 1);
      cur += t.slice(i + 1, e < 0 ? t.length : e);
      has = true;
      i = e < 0 ? t.length : e + 1;
    } else if (c === '"') {
      i += 1;
      while (i < t.length && t[i] !== '"') {
        if (t[i] === "\\" && i + 1 < t.length) i += 1;
        cur += t[i];
        i += 1;
      }
      has = true;
      i += 1;
    } else if (c === "\\" && i + 1 < t.length) {
      cur += t[i + 1];
      has = true;
      i += 2;
    } else if (/\s/.test(c)) {
      if (has) out_.push(cur);
      cur = "";
      has = false;
      i += 1;
    } else {
      cur += c;
      has = true;
      i += 1;
    }
    if (out_.length > 10_000) fail("tooManyLines", { max: 10_000 });
  }
  if (has) out_.push(cur);
  return out_;
}

function parseMultipart(text: string): { pairs: [string, string][]; files: number } {
  const norm = text.replace(/\r\n/g, "\n");
  const m = /^--([^\n]+)\n/.exec(norm.trimStart());
  if (!m) fail("badMultipart");
  const b = (m as RegExpExecArray)[1].trim();
  const pairs: [string, string][] = [];
  let files = 0;
  for (const part of norm.split(`--${b}`).slice(1)) {
    if (part.startsWith("--")) break;
    const cut = part.indexOf("\n\n");
    if (cut < 0) continue;
    const head = part.slice(0, cut);
    const body = part.slice(cut + 2).replace(/\n$/, "");
    const name = /name="((?:[^"\\]|\\.)*)"/i.exec(head)?.[1];
    if (name === undefined) continue;
    if (/filename=/i.test(head)) files += 1;
    else pairs.push([name.replace(/%22/g, '"').replace(/%0D/gi, "\r").replace(/%0A/gi, "\n"), body]);
  }
  return { pairs, files };
}

function parseCurl(text: string): { pairs: [string, string][]; files: number } {
  const tk = tokenize(text);
  const pairs: [string, string][] = [];
  let files = 0;
  for (let i = 0; i < tk.length; i += 1) {
    const t = tk[i];
    const v = tk[i + 1] ?? "";
    if (t === "-d" || t === "--data" || t === "--data-raw" || t === "--data-binary" || t === "--data-ascii") {
      for (const p of parseQuery(v)) pairs.push([p.key, p.value]);
      i += 1;
    } else if (t === "--data-urlencode") {
      const eq = v.indexOf("=");
      pairs.push(eq < 0 ? ["", v] : [v.slice(0, eq), v.slice(eq + 1)]);
      i += 1;
    } else if (t === "-F" || t === "--form" || t === "--form-string") {
      const eq = v.indexOf("=");
      if (eq >= 0) {
        const val = v.slice(eq + 1);
        if (t !== "--form-string" && (val.startsWith("@") || val.startsWith("<"))) files += 1;
        else pairs.push([v.slice(0, eq), val]);
      }
      i += 1;
    }
  }
  return { pairs, files };
}

export const queryMoreTools: Record<string, UrlTool> = {
  "query-parameter-duplicate-detector": mk({
    kh: "កម្មវិធីរកប៉ារ៉ាម៉ែត្រ query ស្ទួន",
    ov: [
      "Finds repeated parameter names, exact duplicate name=value pairs and names that differ only by letter case (Id and id) in a URL or query string, with the values each repeated name carries.",
      "រកឈ្មោះប៉ារ៉ាម៉ែត្រដែលស្ទួន គូ name=value ស្ទួនពិតប្រាកដ និងឈ្មោះដែលខុសគ្នាតែអក្សរធំតូច (Id និង id) ក្នុង URL ឬខ្សែ query ជាមួយតម្លៃដែលឈ្មោះស្ទួននីមួយៗផ្ទុក។",
    ],
    use: [
      "Use it to debug frameworks that read only the first or last value of a repeated name, or to find accidental double appends.",
      "ប្រើដើម្បីដោះស្រាយក្របខ័ណ្ឌដែលអានតែតម្លៃដំបូង ឬចុងក្រោយនៃឈ្មោះស្ទួន ឬរកការបន្ថែមពីរដងដោយចៃដន្យ។",
    ],
    lim: limit(
      "A repeated name is not always a mistake (checkbox groups and filters repeat names on purpose), so the tool reports it without judging. Servers disagree on which repeated value wins (first, last or a list).",
      "ឈ្មោះស្ទួនមិនមែនតែងតែជាកំហុសទេ (ក្រុមប្រអប់ធីក និងតម្រងស្ទួនឈ្មោះដោយចេតនា) ដូច្នេះឧបករណ៍រាយការណ៍វាដោយមិនវិនិច្ឆ័យ។ ម៉ាស៊ីនបម្រើមិនយល់ស្របលើតម្លៃស្ទួនណាឈ្នះ (ដំបូង ចុងក្រោយ ឬបញ្ជី)។",
    ),
    opts: [O.plus],
    sensitive: true,
    s: [{ input: "https://example.com/?a=1&b=2&a=3&a=3&Id=7&id=8" }, { input: "x=1&y=2" }],
    rel: ["query-parameter-duplicate-remover", "query-parameter-parser", "query-parameter-validator"],
    refs: ["whatwg-url", "rfc3986"],
    run: (o, text) => {
      const ps = readSrc(first(text), plusOf(o)).pairs;
      const byName = new Map<string, string[]>();
      for (const p of ps) byName.set(p.key, [...(byName.get(p.key) ?? []), p.value]);
      const pairCount = new Map<string, number>();
      for (const p of ps) pairCount.set(`${p.key}=${p.value}`, (pairCount.get(`${p.key}=${p.value}`) ?? 0) + 1);
      const lower = new Map<string, Set<string>>();
      for (const k of byName.keys()) lower.set(k.toLowerCase(), new Set([...(lower.get(k.toLowerCase()) ?? []), k]));
      const dups = [...byName].filter(([, v]) => v.length > 1).map(([name, values]) => ({ name, count: values.length, values }));
      const exact = [...pairCount].filter(([, n]) => n > 1).map(([pair, count]) => ({ pair, count }));
      const cases = [...lower.values()].filter((s) => s.size > 1).map((s) => [...s]);
      return {
        parameters: ps.length,
        hasDuplicates: dups.length + cases.length > 0,
        repeatedNames: dups,
        exactDuplicatePairs: exact,
        caseVariants: cases,
      };
    },
  }),
  "query-parameter-duplicate-remover": mk({
    kh: "កម្មវិធីលុបប៉ារ៉ាម៉ែត្រ query ស្ទួន",
    ov: [
      "Removes duplicate parameters from URLs or queries: keep the first value of a repeated name, keep the last, or only drop exact duplicate name=value pairs. Optionally limited to names you list.",
      "លុបប៉ារ៉ាម៉ែត្រស្ទួនពី URL ឬ query៖ រក្សាតម្លៃដំបូងនៃឈ្មោះស្ទួន រក្សាចុងក្រោយ ឬលុបតែគូ name=value ស្ទួនពិតប្រាកដ។ ជាជម្រើសកំណត់ត្រឹមឈ្មោះដែលអ្នករាយ។",
    ],
    use: [
      "Use it to clean links built by repeated appends, or before sending a query to a server that rejects repeated names.",
      "ប្រើដើម្បីសម្អាតតំណដែលបង្កើតដោយការភ្ជាប់ម្តងហើយម្តងទៀត ឬមុនផ្ញើ query ទៅម៉ាស៊ីនបម្រើដែលបដិសេធឈ្មោះស្ទួន។",
    ],
    lim: limit(
      "Removing repeated names changes what a multi-value parameter means (tags=a&tags=b becomes one tag); use the exact-duplicates strategy to stay safe. Names are compared exactly, case-sensitively.",
      "ការលុបឈ្មោះស្ទួនផ្លាស់ប្តូរអត្ថន័យនៃប៉ារ៉ាម៉ែត្រច្រើនតម្លៃ (tags=a&tags=b ក្លាយជាស្លាកមួយ); ប្រើយុទ្ធសាស្ត្រស្ទួនពិតប្រាកដដើម្បីរក្សាសុវត្ថិភាព។ ឈ្មោះត្រូវបានប្រៀបធៀបយ៉ាងត្រឹមត្រូវ ប្រកាន់អក្សរធំតូច។",
      { bulk: true },
    ),
    opts: [
      O.plus,
      se(
        "strategy",
        ["keepFirst", "keepLast", "exactOnly"],
        "exactOnly",
        "keepFirst or keepLast collapse repeated names; exactOnly removes only identical name=value pairs.",
        "keepFirst ឬ keepLast បង្រួមឈ្មោះស្ទួន; exactOnly លុបតែគូ name=value ដូចគ្នា។",
      ),
      O.names,
    ],
    s: [
      { input: "https://example.com/?a=1&b=2&a=3&a=3", strategy: "exactOnly" },
      { input: "a=1&a=2&a=3&b=1&b=2", strategy: "keepLast", names: "a" },
    ],
    rel: ["query-parameter-duplicate-detector", "query-parameter-merger", "empty-query-parameter-remover"],
    refs: ["whatwg-url"],
    run: (o, text) => {
      const strat = o.choice("strategy", ["keepFirst", "keepLast", "exactOnly"], "exactOnly");
      const names = listOpt(o, "names");
      const m = names.length ? nameMatcher(names) : () => true;
      return editLines(o, text, (pairs) => {
        if (strat === "keepLast") return pairs.filter((p, i) => !m(p.key) || pairs.findLastIndex((x) => x.key === p.key) === i);
        const seen = new Set<string>();
        return pairs.filter((p) => {
          if (!m(p.key)) return true;
          const k = strat === "keepFirst" ? p.key : `${p.key}=${p.value}`;
          if (seen.has(k)) return false;
          seen.add(k);
          return true;
        });
      });
    },
  }),
  "empty-query-parameter-remover": mk({
    kh: "កម្មវិធីលុបប៉ារ៉ាម៉ែត្រ query ទទេ",
    ov: [
      "Drops parameters with an empty value (a=), optionally also flags without = (?debug), whitespace-only values and the literal strings null, undefined and NaN that sloppy front-end code leaves behind.",
      "លុបប៉ារ៉ាម៉ែត្រដែលមានតម្លៃទទេ (a=) ជាជម្រើសរួមទាំងទង់គ្មាន = (?debug) តម្លៃចន្លោះតែប៉ុណ្ណោះ និងអក្សរ null, undefined និង NaN ដែលកូដ front-end មិនល្អទុកចោល។",
    ],
    use: [
      "Use it to shorten links produced by search forms, and to clean cache keys.",
      "ប្រើដើម្បីបង្រួមតំណដែលបង្កើតដោយទម្រង់ស្វែងរក និងសម្អាតគន្លឹះឃ្លាំងសម្ងាត់។",
    ],
    lim: limit(
      "An empty value can be meaningful (filter=  clears a filter, flags like ?debug switch features on), so check the target application before removing them. The literal-string option removes only the exact words null, undefined and NaN.",
      "តម្លៃទទេអាចមានន័យ (filter= សម្អាតតម្រង ទង់ដូច ?debug បើកមុខងារ) ដូច្នេះពិនិត្យកម្មវិធីគោលដៅមុនលុប។ ជម្រើសអក្សរលុបតែពាក្យ null, undefined និង NaN ពិតប្រាកដ។",
      { bulk: true },
    ),
    opts: [
      O.plus,
      bo("removeFlags", true, "Also remove names written without = (?debug).", "លុបឈ្មោះដែលសរសេរគ្មាន = ផងដែរ (?debug)។"),
      bo("removeBlank", true, "Also remove values that are only spaces.", "លុបតម្លៃដែលមានតែចន្លោះផងដែរ។"),
      bo("removeLiterals", false, "Also remove the values null, undefined and NaN.", "លុបតម្លៃ null, undefined និង NaN ផងដែរ។"),
    ],
    s: [
      { input: "https://example.com/?q=cats&page=&sort=%20&debug&x=null" },
      { input: "a=1&b=&c=undefined&d= ", removeLiterals: true, removeFlags: false },
    ],
    rel: ["query-parameter-remover", "query-parameter-duplicate-remover", "url-cleaner"],
    refs: ["whatwg-url"],
    run: (o, text) =>
      editLines(o, text, (pairs) =>
        pairs.filter((p) => {
          if (!p.hasEquals) return !o.bool("removeFlags", true);
          if (p.value === "") return false;
          if (o.bool("removeBlank", true) && p.value.trim() === "") return false;
          if (o.bool("removeLiterals", false) && ["null", "undefined", "NaN"].includes(p.value)) return false;
          return true;
        }),
      ),
  }),
  "query-parameter-to-object": mk({
    kh: "កម្មវិធីបំប្លែងប៉ារ៉ាម៉ែត្រ query ទៅជាវត្ថុ",
    ov: [
      "Converts a query string into a JSON object. Repeated names become arrays, and bracket (a[b]=1, tags[]=x) or dot (a.b=1) keys can be expanded into nested objects and arrays. Values can be typed (numbers, true, false, null).",
      "បំប្លែងខ្សែ query ទៅជាវត្ថុ JSON។ ឈ្មោះស្ទួនក្លាយជាអារេ ហើយគន្លឹះតង្កៀប (a[b]=1, tags[]=x) ឬចុច (a.b=1) អាចពង្រីកទៅជាវត្ថុ និងអារេដែលជាប់គ្នា។ តម្លៃអាចមានប្រភេទ (លេខ true false null)។",
    ],
    use: [
      "Use it to inspect what a framework such as qs, PHP or Rails will build from a request, or to turn a link into a test fixture.",
      "ប្រើដើម្បីពិនិត្យអ្វីដែលក្របខ័ណ្ឌដូច qs, PHP ឬ Rails នឹងបង្កើតពីសំណើ ឬបំប្លែងតំណទៅជាទិន្នន័យសាកល្បង។",
    ],
    lim: limit(
      "Nested parsing follows the common qs/PHP convention, but frameworks differ (depth limits, sparse arrays, array index caps), so the shape may not match yours. Keys __proto__, constructor and prototype are refused and nesting is limited to 12 levels. Typed values only recognise plain decimal numbers up to 15 digits.",
      "ការញែកជាប់គ្នាធ្វើតាមទម្លាប់ qs/PHP ទូទៅ ប៉ុន្តែក្របខ័ណ្ឌខុសគ្នា (ដែនកំណត់ជម្រៅ អារេរាយប៉ាយ ដែនកំណត់លិបិក្រមអារេ) ដូច្នេះរូបរាងអាចមិនត្រូវនឹងរបស់អ្នក។ គន្លឹះ __proto__ constructor និង prototype ត្រូវបានបដិសេធ ហើយការជាប់គ្នាត្រូវកំណត់ត្រឹម ១២ កម្រិត។ តម្លៃមានប្រភេទស្គាល់តែលេខទសភាគធម្មតារហូតដល់ ១៥ ខ្ទង់។",
    ),
    opts: [
      O.plus,
      se(
        "nesting",
        ["none", "brackets", "dots"],
        "brackets",
        "How keys expand: none (flat), brackets (a[b]) or dots (a.b).",
        "របៀបពង្រីកគន្លឹះ៖ none (រាបស្មើ) brackets (a[b]) ឬ dots (a.b)។",
      ),
      se(
        "duplicates",
        ["array", "last", "first"],
        "array",
        "Repeated names: array, last or first value.",
        "ឈ្មោះស្ទួន៖ អារេ តម្លៃចុងក្រោយ ឬដំបូង។",
      ),
      bo("coerce", false, "Turn true, false, null and numbers into JSON types.", "បំប្លែង true false null និងលេខទៅជាប្រភេទ JSON។"),
    ],
    sensitive: true,
    s: [
      { input: "https://example.com/?user[name]=Ann&user[tags][]=a&user[tags][]=b&page=2&flag=true", coerce: true },
      { input: "a.b=1&a.c=2&x=1&x=2", nesting: "dots" },
    ],
    rel: ["object-to-query-parameter", "query-parameter-parser", "nested-query-parameter-builder"],
    refs: ["whatwg-url", "mdn-urlsearchparams"],
    run: (o, text) => {
      const nesting = o.choice("nesting", ["none", "brackets", "dots"], "brackets") as Nesting;
      const dupes = o.choice("duplicates", ["array", "last", "first"], "array");
      const objs = readLines(text, true).map((l) =>
        pairsToObject(
          readSrc(l, plusOf(o)).pairs.map((p) => ({
            key: p.key,
            value: p.value,
            rawKey: p.key,
            rawValue: p.value,
            hasEquals: p.hasEquals,
          })),
          { nesting, coerce: o.bool("coerce", false), dupes },
        ),
      );
      return out(JSON.stringify(objs.length === 1 ? objs[0] : objs, null, 2), "query.json", { objects: objs.length }, "application/json");
    },
  }),
  "object-to-query-parameter": mk({
    kh: "កម្មវិធីបំប្លែងវត្ថុទៅជាប៉ារ៉ាម៉ែត្រ query",
    ov: [
      "Turns a JSON object into an encoded query string. Nested objects use brackets (a[b]=1) or dots (a.b=1), arrays use repeated names, brackets, indices, commas, pipes, spaces or JSON, and null values can be skipped, empty or literal.",
      "បំប្លែងវត្ថុ JSON ទៅជាខ្សែ query ដែលអ៊ិនកូដ។ វត្ថុជាប់គ្នាប្រើតង្កៀប (a[b]=1) ឬចុច (a.b=1) អារេប្រើឈ្មោះស្ទួន តង្កៀប លិបិក្រម ក្បៀស បន្ទាត់ឈរ ចន្លោះ ឬ JSON ហើយតម្លៃ null អាចរំលង ទទេ ឬអក្សរ។",
    ],
    use: [
      "Use it to build GET requests from a payload, to document an API call or to reproduce what a client library sends.",
      "ប្រើដើម្បីបង្កើតសំណើ GET ពី payload ចងក្រងឯកសារការហៅ API ឬបង្កើតឡើងវិញនូវអ្វីដែលបណ្ណាល័យអតិថិជនផ្ញើ។",
    ],
    lim: limit(
      "The input must be a JSON object (or an array of objects, one query per line); there is no single standard for nested data in queries, so check the style against your server. Date and special values are not interpreted: they must already be strings. Numbers keep JSON's decimal text.",
      "ទិន្នន័យត្រូវតែជាវត្ថុ JSON (ឬអារេនៃវត្ថុ មួយ query ក្នុងមួយបន្ទាត់); គ្មានស្តង់ដារតែមួយសម្រាប់ទិន្នន័យជាប់គ្នាក្នុង query ទេ ដូច្នេះពិនិត្យរចនាប័ទ្មជាមួយម៉ាស៊ីនបម្រើរបស់អ្នក។ កាលបរិច្ឆេទ និងតម្លៃពិសេសមិនត្រូវបានបកស្រាយទេ៖ ពួកវាត្រូវតែជាអក្សររួចហើយ។ លេខរក្សាអត្ថបទទសភាគរបស់ JSON។",
    ),
    opts: [
      O.style,
      se("nesting", ["brackets", "dots"], "brackets", "Nested objects: brackets or dots.", "វត្ថុជាប់គ្នា៖ តង្កៀប ឬចុច។"),
      se("arrays", ["repeat", "brackets", "indices", "comma", "pipe", "space", "json"], "repeat", "Array style.", "រចនាប័ទ្មអារេ។"),
      se("nulls", ["skip", "empty", "literal"], "skip", "null values: skip, empty or the word null.", "តម្លៃ null៖ រំលង ទទេ ឬពាក្យ null។"),
      tx("base", "", "Optional URL to append the query to.", "URL ជាជម្រើសដើម្បីភ្ជាប់ query។"),
    ],
    s: [
      { input: '{"q":"cats & dogs","page":2,"tags":["a","b"],"user":{"name":"Ann","ok":true},"none":null}' },
      { input: '{"ids":[1,2,3],"sort":"asc"}', arrays: "comma", base: "https://api.example.com/items" },
    ],
    rel: ["query-parameter-to-object", "nested-query-parameter-builder", "array-query-parameter-builder"],
    refs: ["whatwg-url", "mdn-urlsearchparams"],
    run: (o, text) => {
      let v: JsonValue;
      try {
        v = JSON.parse(text) as JsonValue;
      } catch {
        return fail("badJson");
      }
      const list = Array.isArray(v) ? v : [v];
      if (list.length > 100_000) fail("tooManyLines", { max: 100_000 });
      const rows = list.map((obj) =>
        serializeQuery(
          objectToPairs(obj, {
            nesting: o.choice("nesting", ["brackets", "dots"] as const, "brackets"),
            arrays: o.choice("arrays", ["repeat", "brackets", "indices", "comma", "pipe", "space", "json"], "repeat") as ArrayStyle,
            nulls: o.choice("nulls", ["skip", "empty", "literal"] as const, "skip"),
          }),
          styleOf(o),
        ),
      );
      const base = (o.str("base", "", false, null, 10_000) ?? "").trim();
      return out(rows.map((q) => (base ? `${base}${base.includes("?") ? "&" : "?"}${q}` : q)).join("\n"), "query.txt", {
        queries: rows.length,
      });
    },
  }),
  "query-parameter-to-csv": mk({
    kh: "កម្មវិធីបំប្លែងប៉ារ៉ាម៉ែត្រ query ទៅជា CSV",
    ov: [
      "Exports the parameters of one or many URLs to CSV with name and value columns (and a line number column for lists), choosing the delimiter and decoded or raw text. Cells that start with = + - @ are guarded against spreadsheet formula injection.",
      "នាំចេញប៉ារ៉ាម៉ែត្រនៃ URL មួយ ឬច្រើនទៅ CSV ជាមួយជួរឈរឈ្មោះ និងតម្លៃ (និងជួរលេខបន្ទាត់សម្រាប់បញ្ជី) ជ្រើសសញ្ញាបំបែក និងអត្ថបទដែលបានឌីកូដ ឬដើម។ ក្រឡាដែលចាប់ផ្តើមដោយ = + - @ ត្រូវបានការពារពីការចាក់រូបមន្តសៀវភៅបញ្ជី។",
    ],
    use: ["Use it to analyse campaign links or API logs in a spreadsheet.", "ប្រើដើម្បីវិភាគតំណយុទ្ធនាការ ឬកំណត់ហេតុ API ក្នុងសៀវភៅបញ្ជី។"],
    lim: limit(
      "The formula guard prefixes a single quote to cells that start with =, +, -, @, tab or carriage return, which changes the visible text but is the standard defence; turn it off only for data that never opens in a spreadsheet. Secret-looking values are not masked in the export, so remove tokens first.",
      "ការការពាររូបមន្តដាក់សញ្ញាសម្រង់តែមួយមុនក្រឡាដែលចាប់ផ្តើមដោយ = + - @ tab ឬ carriage return ដែលផ្លាស់ប្តូរអត្ថបទដែលមើលឃើញ ប៉ុន្តែជាការការពារស្តង់ដារ; បិទវាតែសម្រាប់ទិន្នន័យដែលមិនដែលបើកក្នុងសៀវភៅបញ្ជី។ តម្លៃដែលមើលទៅសម្ងាត់មិនត្រូវបានបិទបាំងក្នុងការនាំចេញទេ ដូច្នេះលុប token មុន។",
      { bulk: true },
    ),
    opts: [
      O.plus,
      se("delimiter", ["comma", "semicolon", "tab"], "comma", "Column delimiter.", "សញ្ញាបំបែកជួរឈរ។"),
      bo("header", true, "Write a header row.", "សរសេរជួរក្បាល។"),
      bo("decoded", true, "Write decoded text (off: the raw encoded text).", "សរសេរអត្ថបទដែលបានឌីកូដ (បិទ៖ អត្ថបទអ៊ិនកូដដើម)។"),
      bo("guard", true, "Guard cells against formula injection.", "ការពារក្រឡាពីការចាក់រូបមន្ត។"),
    ],
    sensitive: true,
    s: [{ input: "https://example.com/?a=1&b=hello%20world&c=%3Dcmd" }, { input: "x=1&y=2\nz=3", delimiter: "semicolon", header: false }],
    rel: ["csv-to-query-parameter", "query-parameter-parser", "query-parameter-to-object"],
    refs: ["whatwg-url", "rfc3986"],
    run: (o, text) => {
      const d = ({ comma: ",", semicolon: ";", tab: "\t" } as const)[o.choice("delimiter", ["comma", "semicolon", "tab"], "comma")];
      const lines = readLines(text, true);
      const multi = lines.length > 1;
      const g = o.bool("guard", true);
      const rows: string[] = [];
      if (o.bool("header", true)) rows.push((multi ? ["line", "name", "value"] : ["name", "value"]).join(d));
      lines.forEach((l, i) => {
        for (const p of readSrc(l, plusOf(o)).pairs) {
          const k = o.bool("decoded", true) ? p.key : p.raw.split("=")[0];
          const v = o.bool("decoded", true) ? p.value : p.hasEquals ? p.raw.slice(p.raw.indexOf("=") + 1) : "";
          rows.push([...(multi ? [String(i + 1)] : []), csvCell(k, d, g), csvCell(v, d, g)].join(d));
        }
      });
      return out(rows.join("\r\n"), "parameters.csv", { rows: rows.length }, "text/csv");
    },
  }),
  "csv-to-query-parameter": mk({
    kh: "កម្មវិធីបំប្លែង CSV ទៅជាប៉ារ៉ាម៉ែត្រ query",
    ov: [
      "Turns CSV into query strings: in pairs mode each row is name,value of one query; in rows mode the header row gives the parameter names and every following row becomes one query string.",
      "បំប្លែង CSV ទៅជាខ្សែ query៖ ក្នុងរបៀប pairs ជួរនីមួយៗគឺ name,value នៃ query មួយ; ក្នុងរបៀប rows ជួរក្បាលផ្តល់ឈ្មោះប៉ារ៉ាម៉ែត្រ ហើយជួរបន្ទាប់នីមួយៗក្លាយជាខ្សែ query មួយ។",
    ],
    use: [
      "Use it to generate many links from a spreadsheet export, for example one tracking link per row.",
      "ប្រើដើម្បីបង្កើតតំណច្រើនពីការនាំចេញសៀវភៅបញ្ជី ឧទាហរណ៍តំណតាមដានមួយក្នុងមួយជួរ។",
    ],
    lim: limit(
      "The CSV reader supports RFC 4180 quoting (doubled quotes, line breaks inside quotes) but not encodings other than the text you paste, and an unterminated quote is an error. Empty cells give empty values unless skip-empty is ticked.",
      "កម្មវិធីអាន CSV គាំទ្រការដាក់សម្រង់ RFC 4180 (សម្រង់ទ្វេដង ការបំបែកបន្ទាត់ក្នុងសម្រង់) ប៉ុន្តែមិនគាំទ្រការអ៊ិនកូដក្រៅពីអត្ថបទដែលអ្នកបិទភ្ជាប់ទេ ហើយសម្រង់ដែលមិនបិទគឺជាកំហុស។ ក្រឡាទទេផ្តល់តម្លៃទទេ លុះត្រាតែ skip-empty ត្រូវបានធីក។",
      { bulk: true },
    ),
    opts: [
      O.style,
      se(
        "mode",
        ["pairs", "rows"],
        "pairs",
        "pairs: name,value rows. rows: header row = names, each row = one query.",
        "pairs៖ ជួរ name,value។ rows៖ ជួរក្បាល = ឈ្មោះ ជួរនីមួយៗ = query មួយ។",
      ),
      se("delimiter", ["comma", "semicolon", "tab"], "comma", "Column delimiter.", "សញ្ញាបំបែកជួរឈរ។"),
      bo("header", true, "pairs mode: the first row is a header and is skipped.", "របៀប pairs៖ ជួរដំបូងជាក្បាល ហើយត្រូវបានរំលង។"),
      bo("skipEmpty", false, "Skip parameters with an empty value.", "រំលងប៉ារ៉ាម៉ែត្រដែលមានតម្លៃទទេ។"),
      tx("base", "", "Optional URL to put in front of each query.", "URL ជាជម្រើសដាក់មុន query នីមួយៗ។"),
    ],
    s: [
      { input: "name,value\nq,cats & dogs\npage,2" },
      { input: 'id,source\n1,mail\n2,"ads, paid"', mode: "rows", base: "https://example.com/p" },
    ],
    rel: ["query-parameter-to-csv", "url-query-string-builder", "custom-url-generator"],
    refs: ["rfc3986", "whatwg-url"],
    run: (o, text) => {
      const d = ({ comma: ",", semicolon: ";", tab: "\t" } as const)[o.choice("delimiter", ["comma", "semicolon", "tab"], "comma")];
      const rows = parseCsv(text, d);
      if (rows.length === 0) fail("emptyList");
      const style = styleOf(o);
      const skip = o.bool("skipEmpty", false);
      const base = (o.str("base", "", false, null, 10_000) ?? "").trim();
      const put = (q: string): string => (base ? `${base}${base.includes("?") ? "&" : "?"}${q}` : q);
      if (o.choice("mode", ["pairs", "rows"], "pairs") === "pairs") {
        const body = o.bool("header", true) ? rows.slice(1) : rows;
        const pairs = body.map((r) => ({ key: r[0] ?? "", value: r[1] ?? "" })).filter((p) => p.key !== "" && !(skip && p.value === ""));
        return out(put(serializeQuery(pairs, style)), "query.txt", { parameters: pairs.length });
      }
      const [head, ...data] = rows;
      const qs = data.map((r) =>
        put(
          serializeQuery(
            head.map((k, i) => ({ key: k, value: r[i] ?? "" })).filter((p) => p.key !== "" && !(skip && p.value === "")),
            style,
          ),
        ),
      );
      return out(qs.join("\n"), "queries.txt", { queries: qs.length });
    },
  }),
  "query-parameter-to-form-data": mk({
    kh: "កម្មវិធីបំប្លែងប៉ារ៉ាម៉ែត្រ query ទៅជា Form Data",
    ov: [
      "Writes the parameters of a query as a form submission: an application/x-www-form-urlencoded body, a raw multipart/form-data body with a boundary, a curl command, a JavaScript FormData fetch call or an HTML form with hidden fields.",
      "សរសេរប៉ារ៉ាម៉ែត្រនៃ query ជាការបញ្ជូនទម្រង់៖ តួ application/x-www-form-urlencoded តួ multipart/form-data ដើមជាមួយ boundary ពាក្យបញ្ជា curl ការហៅ fetch JavaScript FormData ឬទម្រង់ HTML ជាមួយវាលលាក់។",
    ],
    use: [
      "Use it to turn a GET link into the equivalent POST request, or to reproduce a form in a bug report.",
      "ប្រើដើម្បីបំប្លែងតំណ GET ទៅជាសំណើ POST ស្មើគ្នា ឬបង្កើតទម្រង់ឡើងវិញក្នុងរបាយការណ៍កំហុស។",
    ],
    lim: limit(
      "Only text fields are produced; files need a real form. The multipart boundary is a fixed example, so pick a random one in production, and the body uses CRLF line endings as RFC 7578 requires. The curl output uses --form-string so values starting with @ or < are never read as files.",
      "ផលិតតែវាលអត្ថបទ; ឯកសារត្រូវការទម្រង់ពិត។ boundary multipart គឺជាឧទាហរណ៍ថេរ ដូច្នេះជ្រើសចៃដន្យនៅ production ហើយតួប្រើចុងបន្ទាត់ CRLF ដូច RFC 7578 តម្រូវ។ លទ្ធផល curl ប្រើ --form-string ដូច្នេះតម្លៃដែលចាប់ផ្តើមដោយ @ ឬ < មិនដែលត្រូវបានអានជាឯកសារទេ។",
    ),
    opts: [
      O.plus,
      se("format", ["urlencoded", "multipart", "curl", "fetch", "htmlForm"], "urlencoded", "Output format.", "ទម្រង់លទ្ធផល។"),
      tx("action", "https://example.com/submit", "Target URL for curl, fetch and the HTML form.", "URL គោលដៅសម្រាប់ curl fetch និងទម្រង់ HTML។"),
      tx("boundary", BOUNDARY, "Multipart boundary.", "boundary multipart។"),
    ],
    sensitive: true,
    s: [
      { input: "https://example.com/?name=Ann&note=hello world&tag=a&tag=b", format: "multipart" },
      { input: "a=1&b=x y", format: "curl", action: "https://api.example.com/post" },
    ],
    rel: ["form-data-to-query-parameter", "form-url-encoder-decoder", "query-parameter-to-object"],
    refs: ["rfc7578", "whatwg-url"],
    run: (o, text) => {
      const ps = readSrc(first(text), plusOf(o)).pairs;
      const fmt = o.choice("format", ["urlencoded", "multipart", "curl", "fetch", "htmlForm"], "urlencoded");
      const action = (o.str("action", "", false, null, 10_000) ?? "").trim();
      if (fmt === "urlencoded") return out(serializeQuery(ps, "form"), "form.txt", { fields: ps.length });
      if (fmt === "multipart") {
        const b = (o.str("boundary", BOUNDARY, false, null, 70) ?? BOUNDARY).trim();
        if (!/^[0-9A-Za-z'()+_,./:=?-]{1,70}$/.test(b)) fail("badBoundary");
        const esc = (s: string): string => s.replace(/\r/g, "%0D").replace(/\n/g, "%0A").replace(/"/g, "%22");
        const body =
          ps
            .map((p) => `--${b}\r\nContent-Disposition: form-data; name="${esc(p.key)}"\r\n\r\n${p.value.replace(/\r?\n/g, "\r\n")}\r\n`)
            .join("") + `--${b}--\r\n`;
        return out(`Content-Type: multipart/form-data; boundary=${b}\r\n\r\n${body}`, "form.txt", { fields: ps.length });
      }
      if (fmt === "curl")
        return out(
          `curl -X POST ${shq(action)} \\\n${ps.map((p) => `  --form-string ${shq(`${p.key}=${p.value}`)}`).join(" \\\n")}`,
          "form.txt",
          { fields: ps.length },
        );
      if (fmt === "fetch")
        return out(
          `const form = new FormData();\n${ps.map((p) => `form.append(${JSON.stringify(p.key)}, ${JSON.stringify(p.value)});`).join("\n")}\nawait fetch(${JSON.stringify(action)}, { method: "POST", body: form });`,
          "form.js",
          { fields: ps.length },
        );
      return out(
        `<form method="post" action="${html(action)}">\n${ps.map((p) => `  <input type="hidden" name="${html(p.key)}" value="${html(p.value)}">`).join("\n")}\n  <button type="submit">Send</button>\n</form>`,
        "form.html",
        { fields: ps.length },
      );
    },
  }),
  "form-data-to-query-parameter": mk({
    kh: "កម្មវិធីបំប្លែង Form Data ទៅជាប៉ារ៉ាម៉ែត្រ query",
    ov: [
      "Reads form data in any of three forms and writes a query string: a urlencoded body (a=1&b=2), a raw multipart/form-data body, or a curl command with -d, --data-urlencode, -F or --form-string options. File parts are skipped and counted.",
      "អានទិន្នន័យទម្រង់ក្នុងទម្រង់ណាមួយក្នុងចំណោមបី ហើយសរសេរខ្សែ query៖ តម្រង់ urlencoded (a=1&b=2) តួ multipart/form-data ដើម ឬពាក្យបញ្ជា curl ជាមួយជម្រើស -d --data-urlencode -F ឬ --form-string។ ផ្នែកឯកសារត្រូវបានរំលង និងរាប់។",
    ],
    use: [
      "Use it to convert a copied request into a GET link or to extract the fields from a captured POST body.",
      "ប្រើដើម្បីបំប្លែងសំណើដែលបានចម្លងទៅជាតំណ GET ឬទាញយកវាលពីតួ POST ដែលចាប់បាន។",
    ],
    lim: limit(
      "The curl reader understands the common data and form options and shell quoting, but not variables, command substitution, @file data or config files. Binary parts and files are skipped, never read. Do not paste live credentials: the text stays in this tab, but the output query would carry them.",
      "កម្មវិធីអាន curl យល់ជម្រើសទិន្នន័យ និងទម្រង់ទូទៅ និងការដាក់សម្រង់ shell ប៉ុន្តែមិនយល់អថេរ ការជំនួសពាក្យបញ្ជា ទិន្នន័យ @file ឬឯកសារកំណត់ទេ។ ផ្នែកគោលពីរ និងឯកសារត្រូវបានរំលង មិនដែលអានទេ។ កុំបិទភ្ជាប់ព័ត៌មានផ្ទៀងផ្ទាត់ពិត៖ អត្ថបទនៅក្នុងផ្ទាំងនេះ ប៉ុន្តែ query លទ្ធផលនឹងផ្ទុកវា។",
    ),
    opts: [O.plus, O.style, tx("base", "", "Optional URL to put in front of the query.", "URL ជាជម្រើសដាក់មុន query។")],
    sensitive: true,
    s: [
      { input: "a=1&b=hello+world&c=%C3%A9" },
      {
        input: "curl -X POST https://example.com/post -d 'a=1&b=2' -F 'note=hi there' -F 'f=@/tmp/x.png' --data-urlencode 'q=cats & dogs'",
      },
    ],
    rel: ["query-parameter-to-form-data", "form-url-encoder-decoder", "query-parameter-parser"],
    refs: ["rfc7578", "whatwg-url"],
    run: (o, text) => {
      const raw = text.trim();
      let pairs: [string, string][];
      let files = 0;
      let source: string;
      if (/^--[^\r\n]+\r?\n/.test(raw)) {
        ({ pairs, files } = parseMultipart(raw));
        source = "multipart";
      } else if (/^curl\b/i.test(raw)) {
        ({ pairs, files } = parseCurl(raw));
        source = "curl";
      } else {
        pairs = parseQuery(raw.replace(/\r?\n/g, "&"), plusOf(o)).map((p) => [p.key, p.value] as [string, string]);
        source = "urlencoded";
      }
      const q = serializeQuery(
        pairs.map(([key, value]) => ({ key, value })),
        styleOf(o),
      );
      const base = (o.str("base", "", false, null, 10_000) ?? "").trim();
      return out(base ? `${base}${base.includes("?") ? "&" : "?"}${q}` : q, "query.txt", {
        source,
        fields: pairs.length,
        filesSkipped: files,
      });
    },
  }),
  "nested-query-parameter-builder": mk({
    kh: "កម្មវិធីបង្កើតប៉ារ៉ាម៉ែត្រ query ជាប់គ្នា",
    ov: [
      "Builds a nested query from path=value lines (user.name=Ann, user.tags[0]=x) or from a JSON object and writes it with bracket (user[name]=Ann) or dot (user.name=Ann) keys, showing the object that the keys describe.",
      "បង្កើត query ជាប់គ្នាពីបន្ទាត់ path=value (user.name=Ann, user.tags[0]=x) ឬពីវត្ថុ JSON ហើយសរសេរវាជាមួយគន្លឹះតង្កៀប (user[name]=Ann) ឬចុច (user.name=Ann) ដោយបង្ហាញវត្ថុដែលគន្លឹះពណ៌នា។",
    ],
    use: [
      "Use it to produce filter[status]=open&filter[owner]=me style queries for JSON:API, Rails, PHP and qs-based back ends.",
      "ប្រើដើម្បីបង្កើត query រចនាប័ទ្ម filter[status]=open&filter[owner]=me សម្រាប់ back end JSON:API Rails PHP និងផ្អែកលើ qs។",
    ],
    lim: limit(
      "Nesting depth is capped at 12 and __proto__, constructor and prototype are refused. Frameworks differ in how they read arrays and numeric keys (sparse arrays, index limits), so test the exact style against your server.",
      "ជម្រៅជាប់គ្នាត្រូវកំណត់ត្រឹម ១២ ហើយ __proto__ constructor និង prototype ត្រូវបានបដិសេធ។ ក្របខ័ណ្ឌខុសគ្នាក្នុងរបៀបអានអារេ និងគន្លឹះជាលេខ (អារេរាយប៉ាយ ដែនកំណត់លិបិក្រម) ដូច្នេះសាកល្បងរចនាប័ទ្មពិតប្រាកដជាមួយម៉ាស៊ីនបម្រើរបស់អ្នក។",
    ),
    opts: [
      O.style,
      se("inputFormat", ["lines", "json"], "lines", "lines: path=value, or a JSON object.", "lines៖ path=value ឬវត្ថុ JSON។"),
      se("output", ["brackets", "dots"], "brackets", "Key style of the result.", "រចនាប័ទ្មគន្លឹះនៃលទ្ធផល។"),
      se("arrays", ["repeat", "brackets", "indices", "comma"], "indices", "How arrays are written.", "របៀបសរសេរអារេ។"),
    ],
    s: [
      { input: "filter.status=open\nfilter.owner=me\nsort[0]=name\nsort[1]=-date" },
      { input: '{"user":{"name":"Ann","tags":["a","b"]}}', inputFormat: "json", output: "dots", arrays: "brackets" },
    ],
    rel: ["array-query-parameter-builder", "object-to-query-parameter", "query-parameter-to-object"],
    refs: ["whatwg-url", "rfc3986"],
    run: (o, text) => {
      let obj: JsonValue;
      if (o.choice("inputFormat", ["lines", "json"], "lines") === "json") {
        try {
          obj = JSON.parse(text) as JsonValue;
        } catch {
          return fail("badJson");
        }
      } else {
        const pairs = readLines(text, true).map((l) => {
          const i = l.indexOf("=");
          const k = i < 0 ? l : l.slice(0, i);
          const path = k.includes("[") ? keyPath(k, "brackets") : k.split(".");
          return {
            key:
              path.length > 1 || k.includes("[")
                ? `${path[0]}${path
                    .slice(1)
                    .map((s) => `[${s}]`)
                    .join("")}`
                : k,
            value: i < 0 ? "" : l.slice(i + 1),
            rawKey: k,
            rawValue: "",
            hasEquals: true,
          };
        });
        obj = pairsToObject(pairs, { nesting: "brackets" });
      }
      const flat = objectToPairs(obj, {
        nesting: o.choice("output", ["brackets", "dots"] as const, "brackets"),
        arrays: o.choice("arrays", ["repeat", "brackets", "indices", "comma"], "indices") as ArrayStyle,
      });
      return { query: serializeQuery(flat, styleOf(o)), parameters: flat.length, object: obj };
    },
  }),
  "array-query-parameter-builder": mk({
    kh: "កម្មវិធីបង្កើតប៉ារ៉ាម៉ែត្រ query ជាអារេ",
    ov: [
      "Writes a list of values as an array parameter in every common style at once: repeated names (a=1&a=2), brackets (a[]=1), indices (a[0]=1), comma, pipe and space separated values, and a JSON array. One style is selected as the result.",
      "សរសេរបញ្ជីតម្លៃជាប៉ារ៉ាម៉ែត្រអារេក្នុងរចនាប័ទ្មទូទៅទាំងអស់ក្នុងពេលតែមួយ៖ ឈ្មោះស្ទួន (a=1&a=2) តង្កៀប (a[]=1) លិបិក្រម (a[0]=1) តម្លៃបំបែកដោយក្បៀស បន្ទាត់ឈរ និងចន្លោះ និងអារេ JSON។ រចនាប័ទ្មមួយត្រូវបានជ្រើសជាលទ្ធផល។",
    ],
    use: [
      "Use it to find which array style your API expects (OpenAPI form explode true/false, spaceDelimited, pipeDelimited, PHP and Rails brackets).",
      "ប្រើដើម្បីរកថារចនាប័ទ្មអារេណាដែល API របស់អ្នករំពឹងទុក (OpenAPI form explode true/false, spaceDelimited, pipeDelimited តង្កៀប PHP និង Rails)។",
    ],
    lim: limit(
      "There is no standard for arrays in queries: each style is a convention (OpenAPI 3 style/explode, PHP, Rails, qs), and the server decides what it accepts. A comma inside a value is not escaped in comma style, so such values need the repeat style.",
      "គ្មានស្តង់ដារសម្រាប់អារេក្នុង query ទេ៖ រចនាប័ទ្មនីមួយៗជាទម្លាប់ (OpenAPI 3 style/explode, PHP, Rails, qs) ហើយម៉ាស៊ីនបម្រើសម្រេចអ្វីដែលវាទទួល។ ក្បៀសក្នុងតម្លៃមិនត្រូវបាន escape ក្នុងរចនាប័ទ្មក្បៀសទេ ដូច្នេះតម្លៃបែបនេះត្រូវការរចនាប័ទ្មស្ទួន។",
      { bulk: true },
    ),
    opts: [
      O.style,
      tx("name", "ids", "Parameter name.", "ឈ្មោះប៉ារ៉ាម៉ែត្រ។"),
      se(
        "result",
        ["repeat", "brackets", "indices", "comma", "pipe", "space", "json"],
        "repeat",
        "Style used for the main result.",
        "រចនាប័ទ្មប្រើសម្រាប់លទ្ធផលសំខាន់។",
      ),
      nu("limit", 100000, 1, 100000, "Maximum number of values.", "ចំនួនតម្លៃអតិបរមា។"),
    ],
    s: [
      { input: "1\n2\n3", name: "ids" },
      { input: "red\ngreen blue\nyellow", name: "color", result: "pipe" },
    ],
    rel: ["nested-query-parameter-builder", "object-to-query-parameter", "query-parameter-builder"],
    refs: ["rfc3986", "whatwg-url"],
    run: (o, text) => {
      const name = (o.str("name", "", true) as string).trim();
      const values = readLines(text, true).slice(0, o.int("limit", 100000, 1, 100000));
      const style = styleOf(o);
      const kinds: ArrayStyle[] = ["repeat", "brackets", "indices", "comma", "pipe", "space", "json"];
      const variants: Record<string, string> = {};
      for (const k of kinds) variants[k] = serializeQuery(objectToPairs({ [name]: values }, { arrays: k }), style);
      const sel = o.choice("result", kinds, "repeat");
      return { result: variants[sel], values: values.length, variants };
    },
  }),
};
