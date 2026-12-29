/* URL Tools: query parameter module, part 1 (build, parse, edit, validate, format, sort, extract, remove, replace, merge, compare). Part 2: query-more.ts. */
import { fail } from "../core/errors";
import { MASK, isSensitiveParam, readLines } from "../core/url-common";
import { O, bo, kvLines, limit, listOpt, mk, se, ta, tx, type Opts, type UrlOption, type UrlTool } from "../core/kit";
import { nameMatcher, newPair, queryText, readSrc, renderSrc, reencode, type RP, type Src } from "../core/qsrc";
import { ALLOWED } from "../core/rfc3986";
import { out } from "../core/spec";
import { queryMoreTools } from "./query-more";

const styleOf = (o: Opts): "rfc3986" | "form" => o.choice("style", ["rfc3986", "form"], "rfc3986");
const plusOf = (o: Opts): boolean => o.bool("plusAsSpace", true);
const lineList = (text: string): string[] => readLines(text, true);

/** Runs `fn` on every input line (URL or bare query) and prints the rebuilt lines. */
function editLines(o: Opts, text: string, fn: (pairs: RP[], src: Src) => RP[]): ReturnType<typeof out> {
  const lines = lineList(text);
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

const caseOpt = bo("caseSensitive", true, "Compare names case-sensitively.", "ប្រៀបធៀបឈ្មោះដោយប្រកាន់អក្សរធំតូច។");
const issuesOf = (raw: string): string[] => {
  const issues: string[] = [];
  if (/%(?![0-9A-Fa-f]{2})/.test(raw)) issues.push("malformedEscape");
  if (/;/.test(raw) && !raw.includes("&")) issues.push("semicolonSeparator");
  if (/\s/.test(raw)) issues.push("rawWhitespace");
  if (/[^\x21-\x7e]/.test(raw)) issues.push("nonAsciiOrControl");
  if (raw.startsWith("=") || raw === "") issues.push("emptyName");
  return issues;
};

export const queryTools: Record<string, UrlTool> = {
  ...queryMoreTools,
  "query-parameter-builder": mk({
    kh: "កម្មវិធីបង្កើតប៉ារ៉ាម៉ែត្រ query",
    ov: [
      "Adds name=value parameters to a URL or query string and encodes them. Existing parameters can be kept, replaced or left as duplicates, empty values can be skipped and the result can be sorted.",
      "បន្ថែមប៉ារ៉ាម៉ែត្រ name=value ទៅ URL ឬខ្សែ query ហើយអ៊ិនកូដវា។ ប៉ារ៉ាម៉ែត្រដែលមានស្រាប់អាចរក្សា ជំនួស ឬទុកជាស្ទួន តម្លៃទទេអាចរំលង ហើយលទ្ធផលអាចតម្រៀប។",
    ],
    use: [
      "Use it to extend a link with campaign, filter or paging parameters without breaking what is already there.",
      "ប្រើដើម្បីពង្រីកតំណដោយប៉ារ៉ាម៉ែត្រយុទ្ធនាការ តម្រង ឬទំព័រ ដោយមិនបំបែកអ្វីដែលមានស្រាប់។",
    ],
    lim: limit(
      "Parameter names and new values are encoded with the unreserved set (stricter than the browser), spaces become %20 or +, and parameters already in the base keep their text. A value that is already percent-encoded is encoded again, not interpreted.",
      "ឈ្មោះប៉ារ៉ាម៉ែត្រ និងតម្លៃថ្មីត្រូវបានអ៊ិនកូដដោយសំណុំ unreserved (តឹងជាងកម្មវិធីរុករក) ចន្លោះក្លាយជា %20 ឬ + ហើយប៉ារ៉ាម៉ែត្រដែលមានក្នុងមូលដ្ឋានរក្សាអត្ថបទរបស់វា។ តម្លៃដែលបាន percent-encode រួចត្រូវបានអ៊ិនកូដម្តងទៀត មិនមែនបកស្រាយទេ។",
    ),
    opts: [
      tx("base", "", "Optional base URL or query string to extend.", "URL ឬខ្សែ query មូលដ្ឋានជាជម្រើសដើម្បីពង្រីក។"),
      O.style,
      se(
        "onDuplicate",
        ["append", "replace", "skip"],
        "replace",
        "When a name already exists in the base: replace it, append another, or skip the new one.",
        "ពេលឈ្មោះមានរួចក្នុងមូលដ្ឋាន៖ ជំនួស បន្ថែមមួយទៀត ឬរំលងមួយថ្មី។",
      ),
      O.sort,
      bo("skipEmpty", false, "Drop new parameters with an empty value.", "លុបប៉ារ៉ាម៉ែត្រថ្មីដែលមានតម្លៃទទេ។"),
    ],
    s: [
      { input: "page=2\nq=cats & dogs", base: "https://example.com/search?q=old&lang=en" },
      { input: "tag=a\ntag=b\nempty=", base: "", onDuplicate: "append", skipEmpty: true, sort: true },
    ],
    rel: ["url-query-string-builder", "query-parameter-editor", "query-parameter-merger"],
    refs: ["rfc3986", "whatwg-url", "mdn-urlsearchparams"],
    run: (o, text) => {
      const src = readSrc(o.str("base", "", false, null, 100_000) ?? "", plusOf(o));
      let pairs = src.pairs.slice();
      const mode = o.choice("onDuplicate", ["append", "replace", "skip"], "replace");
      const baseKeys = new Set(src.pairs.map((p) => p.key));
      const replaced = new Set<string>();
      for (const [k, v] of kvLines(text)) {
        if (o.bool("skipEmpty", false) && v === "") continue;
        const np = newPair(k, v, styleOf(o));
        if (baseKeys.has(k)) {
          if (mode === "skip") continue;
          if (mode === "replace" && !replaced.has(k)) {
            replaced.add(k);
            let placed = false;
            pairs = pairs.flatMap((p) => (p.key !== k ? [p] : placed ? [] : ((placed = true), [np])));
            continue;
          }
        }
        pairs.push(np);
      }
      if (o.bool("sort", false))
        pairs = pairs
          .map((p, i) => ({ p, i }))
          .sort((a, b) => (a.p.key < b.p.key ? -1 : a.p.key > b.p.key ? 1 : a.i - b.i))
          .map((x) => x.p);
      return out(renderSrc(src, pairs), "query.txt", { parameters: pairs.length });
    },
  }),
  "query-parameter-parser": mk({
    kh: "កម្មវិធីញែកប៉ារ៉ាម៉ែត្រ query",
    ov: [
      "Parses the query string of a URL (or a bare query) into a table of parameters with decoded and raw name and value, flags for encoded or secret-looking values, duplicate counts and problems such as malformed escapes or ; separators.",
      "ញែកខ្សែ query នៃ URL (ឬ query ទទេ) ទៅជាតារាងប៉ារ៉ាម៉ែត្រជាមួយឈ្មោះ និងតម្លៃដែលបានឌីកូដ និងដើម ទង់សម្រាប់តម្លៃដែលអ៊ិនកូដ ឬមើលទៅសម្ងាត់ ចំនួនស្ទួន និងបញ្ហាដូច escape ខុសទម្រង់ ឬសញ្ញាបំបែក ;។",
    ],
    use: [
      "Use it to read a long tracking or API link at a glance and to see exactly what the server receives.",
      "ប្រើដើម្បីអានតំណតាមដាន ឬ API វែងភ្លាមៗ និងមើលថាម៉ាស៊ីនបម្រើទទួលអ្វីពិតប្រាកដ។",
    ],
    lim: limit(
      "Parsing follows the application/x-www-form-urlencoded rule used by browsers (+ is a space, & separates); servers differ on repeated names, ; separators and nested keys such as a[b]. Secret-looking values are masked by name only. Only the first line is parsed.",
      "ការញែកធ្វើតាមច្បាប់ application/x-www-form-urlencoded ដែលកម្មវិធីរុករកប្រើ (+ ជាចន្លោះ & ជាសញ្ញាបំបែក); ម៉ាស៊ីនបម្រើខុសគ្នាលើឈ្មោះស្ទួន សញ្ញា ; និងគន្លឹះច្រកដូច a[b]។ តម្លៃដែលមើលទៅសម្ងាត់ត្រូវបានបិទបាំងតាមឈ្មោះប៉ុណ្ណោះ។ មានតែបន្ទាត់ដំបូងទេដែលត្រូវបានញែក។",
    ),
    opts: [O.plus, O.reveal],
    sensitive: true,
    s: [{ input: "https://example.com/s?q=caf%C3%A9+au+lait&page=2&tag=a&tag=b&token=abc123&flag&bad=%ZZ" }, { input: "?a=1;b=2&c=" }],
    rel: ["url-query-parameter-extractor", "query-parameter-validator", "query-parameter-to-object"],
    refs: ["whatwg-url", "mdn-urlsearchparams", "rfc3986"],
    run: (o, text) => {
      const line = lineList(text)[0];
      const src = readSrc(line, plusOf(o));
      const reveal = o.bool("reveal", false);
      const count: Record<string, number> = {};
      for (const p of src.pairs) count[p.key] = (count[p.key] ?? 0) + 1;
      const rows = src.pairs.map((p, i) => {
        const sec = isSensitiveParam(p.key);
        return {
          index: i + 1,
          name: p.key,
          value: sec && !reveal ? MASK : p.value,
          raw: sec && !reveal ? `${p.raw.split("=")[0]}=${MASK}` : p.raw,
          flag: !p.hasEquals,
          secret: sec,
          repeated: count[p.key] > 1,
          problems: issuesOf(p.raw).join(", "),
        };
      });
      return {
        count: rows.length,
        uniqueNames: Object.keys(count).length,
        repeatedNames: Object.keys(count).filter((k) => count[k] > 1),
        parameters: rows.slice(0, 1000),
      };
    },
  }),
  "query-parameter-editor": mk({
    kh: "កម្មវិធីកែប្រែប៉ារ៉ាម៉ែត្រ query",
    ov: [
      "Edits the query of URLs in four steps: remove names, rename names, set values (replace all occurrences with one) and add new parameters (append).",
      "កែប្រែ query នៃ URL ក្នុងបួនជំហាន៖ លុបឈ្មោះ ប្តូរឈ្មោះ កំណត់តម្លៃ (ជំនួសការកើតឡើងទាំងអស់ដោយមួយ) និងបន្ថែមប៉ារ៉ាម៉ែត្រថ្មី (ភ្ជាប់នៅចុង)។",
    ],
    use: [
      "Use it for batch changes such as switching an API key name in a list of links or adding a source tag to every URL.",
      "ប្រើសម្រាប់ការផ្លាស់ប្តូរជាបណ្តុំដូចប្តូរឈ្មោះសោ API ក្នុងបញ្ជីតំណ ឬបន្ថែមស្លាកប្រភពទៅ URL ទាំងអស់។",
    ],
    lim: limit(
      "Steps run in the order remove, rename, set, add. Names are matched exactly (a trailing * in the remove list is a prefix). A new value is encoded with the chosen style; untouched parameters keep their text.",
      "ជំហានដំណើរការតាមលំដាប់ លុប ប្តូរឈ្មោះ កំណត់ បន្ថែម។ ឈ្មោះត្រូវផ្គូផ្គងយ៉ាងត្រឹមត្រូវ (* នៅចុងក្នុងបញ្ជីលុបជាបុព្វបទ)។ តម្លៃថ្មីត្រូវបានអ៊ិនកូដតាមរចនាប័ទ្មដែលបានជ្រើស; ប៉ារ៉ាម៉ែត្រដែលមិនបានប៉ះពាល់រក្សាអត្ថបទ។",
      { bulk: true },
    ),
    opts: [
      O.plus,
      O.style,
      ta("remove", "Names to remove, one per line.", "ឈ្មោះដែលត្រូវលុប មួយក្នុងមួយបន្ទាត់។"),
      ta("rename", "Renames as old=new lines.", "ការប្តូរឈ្មោះជាបន្ទាត់ old=new។"),
      ta(
        "set",
        "name=value lines: replace every occurrence by one parameter (added if missing).",
        "បន្ទាត់ name=value៖ ជំនួសការកើតឡើងទាំងអស់ដោយប៉ារ៉ាម៉ែត្រមួយ (បន្ថែមបើបាត់)។",
      ),
      ta("add", "name=value lines appended at the end.", "បន្ទាត់ name=value ភ្ជាប់នៅចុង។"),
    ],
    s: [
      { input: "https://example.com/?a=1&b=2&c=3", remove: "b", rename: "c=gamma", set: "a=10", add: "src=docs" },
      { input: "x=1&x=2&y=3\n?x=9", set: "x=only one", add: "z=1 2" },
    ],
    rel: ["query-parameter-replacer", "query-parameter-remover", "query-parameter-merger"],
    refs: ["whatwg-url", "mdn-urlsearchparams"],
    run: (o, text) => {
      const style = styleOf(o);
      const rm = nameMatcher(listOpt(o, "remove"));
      const ren = new Map(kvLines(o.str("rename", "", false, null, 100_000) ?? "").map(([a, b]) => [a, b]));
      const set = kvLines(o.str("set", "", false, null, 100_000) ?? "");
      const add = kvLines(o.str("add", "", false, null, 100_000) ?? "");
      return editLines(o, text, (pairs) => {
        let r = pairs
          .filter((p) => !rm(p.key))
          .map((p) => (ren.has(p.key) ? newPair(ren.get(p.key) as string, p.value, style, p.hasEquals) : p));
        for (const [k, v] of set) {
          const idx = r.findIndex((p) => p.key === k);
          if (idx < 0) r.push(newPair(k, v, style));
          else {
            r = r.filter((p, i) => p.key !== k || i === idx);
            r[r.findIndex((p) => p.key === k)] = newPair(k, v, style);
          }
        }
        for (const [k, v] of add) r.push(newPair(k, v, style));
        return r;
      });
    },
  }),
  "query-parameter-validator": mk({
    kh: "កម្មវិធីផ្ទៀងផ្ទាត់ប៉ារ៉ាម៉ែត្រ query",
    ov: [
      "Checks a query string against the RFC 3986 query grammar and common hygiene rules: malformed escapes, raw spaces, characters that must be encoded, empty names, ; separators, duplicates, plus required and allowed name lists.",
      "ពិនិត្យខ្សែ query តាមវេយ្យាករណ៍ query RFC 3986 និងច្បាប់អនាម័យទូទៅ៖ escape ខុសទម្រង់ ចន្លោះដើម តួអក្សរដែលត្រូវអ៊ិនកូដ ឈ្មោះទទេ សញ្ញាបំបែក ; ការស្ទួន ព្រមទាំងបញ្ជីឈ្មោះត្រូវការ និងអនុញ្ញាត។",
    ],
    use: [
      "Use it to find why a server rejects or misreads a query, or to validate generated links in a pipeline.",
      "ប្រើដើម្បីរកមូលហេតុដែលម៉ាស៊ីនបម្រើបដិសេធ ឬអានខុស query ឬផ្ទៀងផ្ទាត់តំណដែលបានបង្កើតក្នុង pipeline។",
    ],
    lim: limit(
      "Browsers accept raw spaces and many non-ASCII characters in a query (they encode them while sending), so those are reported as warnings against RFC 3986, not as errors a browser would raise. The required and allowed lists are exact name matches; the tool knows nothing about your API's value types.",
      "កម្មវិធីរុករកទទួលចន្លោះដើម និងតួអក្សរមិនមែន ASCII ជាច្រើនក្នុង query (វាអ៊ិនកូដពេលផ្ញើ) ដូច្នេះវាត្រូវបានរាយការណ៍ជាការព្រមានប្រឆាំង RFC 3986 មិនមែនជាកំហុសដែលកម្មវិធីរុករកលើកឡើងទេ។ បញ្ជីត្រូវការ និងអនុញ្ញាតគឺផ្គូផ្គងឈ្មោះយ៉ាងត្រឹមត្រូវ; ឧបករណ៍មិនដឹងអ្វីអំពីប្រភេទតម្លៃរបស់ API អ្នកទេ។",
      { bulk: true },
    ),
    opts: [
      O.plus,
      ta("required", "Names that must be present, one per line.", "ឈ្មោះដែលត្រូវតែមាន មួយក្នុងមួយបន្ទាត់។"),
      ta(
        "allowed",
        "If not empty, only these names are allowed (trailing * for prefixes).",
        "បើមិនទទេ មានតែឈ្មោះទាំងនេះទេដែលត្រូវបានអនុញ្ញាត (* នៅចុងសម្រាប់បុព្វបទ)។",
      ),
      bo("allowDuplicates", true, "Accept repeated names.", "ទទួលឈ្មោះដែលស្ទួន។"),
    ],
    s: [
      { input: "https://example.com/s?q=a b&page=2&page=3&x=%ZZ", required: "q\nsort" },
      { input: "a=1&b=2\n?utm_x=1&;c=3", allowed: "a\nb\nutm_*", allowDuplicates: false },
    ],
    rel: ["query-parameter-parser", "url-query-string-validator", "query-parameter-duplicate-detector"],
    refs: ["rfc3986", "whatwg-url"],
    run: (o, text) => {
      const req = listOpt(o, "required");
      const allow = listOpt(o, "allowed");
      const ok = nameMatcher(allow);
      const rows = lineList(text).map((l) => {
        const src = readSrc(l, plusOf(o));
        const raw = src.parts ? (src.parts.query ?? "") : l.replace(/^\?/, "");
        const issues: { level: "error" | "warning"; code: string; detail: string }[] = [];
        for (let i = 0; i < raw.length; i += 1) {
          if (raw[i] === "%" && !/^[0-9A-Fa-f]{2}$/.test(raw.slice(i + 1, i + 3)))
            issues.push({ level: "error", code: "malformedEscape", detail: raw.slice(i, i + 3) });
          else if (raw.charCodeAt(i) > 127 || (raw[i] !== "%" && !ALLOWED.query.has(raw.charCodeAt(i))))
            issues.push({
              level: "warning",
              code: raw[i] === " " ? "rawSpace" : "charNeedsEncoding",
              detail: JSON.stringify(raw[i]).slice(0, 12),
            });
          if (issues.length > 20) break;
        }
        if (/;/.test(raw)) issues.push({ level: "warning", code: "semicolonSeparator", detail: "; is not a separator for browsers" });
        for (const p of src.pairs) if (p.key === "") issues.push({ level: "warning", code: "emptyName", detail: p.raw });
        const names = src.pairs.map((p) => p.key);
        if (!o.bool("allowDuplicates", true))
          for (const k of new Set(names.filter((n, i) => names.indexOf(n) !== i)))
            issues.push({ level: "error", code: "duplicateName", detail: k });
        for (const r of req) if (!names.includes(r)) issues.push({ level: "error", code: "missingRequired", detail: r });
        if (allow.length) for (const k of new Set(names)) if (!ok(k)) issues.push({ level: "error", code: "notAllowed", detail: k });
        return {
          input: l.length > 160 ? `${l.slice(0, 160)}…` : l,
          valid: !issues.some((i) => i.level === "error"),
          parameters: src.pairs.length,
          issues,
        };
      });
      return rows.length === 1
        ? rows[0]
        : {
            total: rows.length,
            valid: rows.filter((r) => r.valid).length,
            invalid: rows.filter((r) => !r.valid).length,
            results: rows.slice(0, 1000),
          };
    },
  }),
  "query-parameter-formatter": mk({
    kh: "កម្មវិធីតម្រៀបទម្រង់ប៉ារ៉ាម៉ែត្រ query",
    ov: [
      "Rewrites queries in one consistent format: re-encoded with a chosen style, optional sorting, trimmed values, lower-cased names and either inline (a=1&b=2) or one parameter per line for reading.",
      "សរសេរ query ឡើងវិញក្នុងទម្រង់ស្មើគ្នា៖ អ៊ិនកូដឡើងវិញតាមរចនាប័ទ្មដែលបានជ្រើស តម្រៀបជាជម្រើស តម្លៃកាត់ ឈ្មោះអក្សរតូច និងជាបន្ទាត់តែមួយ (a=1&b=2) ឬមួយប៉ារ៉ាម៉ែត្រក្នុងមួយបន្ទាត់សម្រាប់អាន។",
    ],
    use: [
      "Use it to normalize queries before comparing or caching, or to make a long query readable in a code review.",
      "ប្រើដើម្បីធ្វើឲ្យ query ជាស្តង់ដារមុនប្រៀបធៀប ឬរក្សាឃ្លាំងសម្ងាត់ ឬធ្វើឲ្យ query វែងអានបានក្នុងការត្រួតពិនិត្យកូដ។",
    ],
    lim: limit(
      "Re-encoding decodes and encodes every parameter, so odd escapes (%ZZ stays literal, lower-case hex becomes upper-case) are normalized and a + may turn into %20 or the other way round; two forms the server treats differently are not distinguished. Lower-casing names can merge parameters a case-sensitive server keeps apart.",
      "ការអ៊ិនកូដឡើងវិញឌីកូដ និងអ៊ិនកូដប៉ារ៉ាម៉ែត្រនីមួយៗ ដូច្នេះ escape ចម្លែក (%ZZ នៅដដែល hex អក្សរតូចក្លាយជាអក្សរធំ) ត្រូវបានធ្វើឲ្យជាស្តង់ដារ ហើយ + អាចក្លាយជា %20 ឬផ្ទុយមកវិញ; ទម្រង់ពីរដែលម៉ាស៊ីនបម្រើចាត់ទុកខុសគ្នាមិនត្រូវបានបែងចែកទេ។ ការប្តូរឈ្មោះជាអក្សរតូចអាចបញ្ចូលប៉ារ៉ាម៉ែត្រដែលម៉ាស៊ីនបម្រើប្រកាន់អក្សរធំតូចរក្សាដាច់ពីគ្នា។",
      { bulk: true },
    ),
    opts: [
      O.plus,
      O.style,
      O.sort,
      bo("trimValues", false, "Trim spaces around values.", "កាត់ចន្លោះជុំវិញតម្លៃ។"),
      bo("lowercaseNames", false, "Lower-case parameter names.", "ប្តូរឈ្មោះប៉ារ៉ាម៉ែត្រជាអក្សរតូច។"),
      se(
        "layout",
        ["inline", "multiline"],
        "inline",
        "inline keeps the line as a URL or query; multiline prints name = value per line.",
        "inline រក្សាបន្ទាត់ជា URL ឬ query; multiline បោះពុម្ព name = value ក្នុងមួយបន្ទាត់។",
      ),
    ],
    s: [
      { input: "https://example.com/?B=2&a=caf%c3%a9&c=x+y&a=1", sort: true },
      { input: "z=1&y= two &x", layout: "multiline", trimValues: true, lowercaseNames: true, style: "form" },
    ],
    rel: ["query-parameter-sorter", "url-normalizer", "query-parameter-parser"],
    refs: ["whatwg-url", "rfc3986"],
    run: (o, text) => {
      const style = styleOf(o);
      const fix = (pairs: RP[]): RP[] => {
        let r = pairs.map((p) => ({
          ...p,
          key: o.bool("lowercaseNames", false) ? p.key.toLowerCase() : p.key,
          value: o.bool("trimValues", false) ? p.value.trim() : p.value,
        }));
        r = reencode(r, style);
        if (o.bool("sort", false))
          r = r
            .map((p, i) => ({ p, i }))
            .sort((a, b) => (a.p.key < b.p.key ? -1 : a.p.key > b.p.key ? 1 : a.i - b.i))
            .map((x) => x.p);
        return r;
      };
      if (o.choice("layout", ["inline", "multiline"], "inline") === "inline") return editLines(o, text, (p) => fix(p));
      const blocks = lineList(text).map((l) =>
        fix(readSrc(l, plusOf(o)).pairs)
          .map((p) => `${p.key} = ${p.value}`)
          .join("\n"),
      );
      return out(blocks.join("\n\n"), "queries.txt", { lines: blocks.length });
    },
  }),
  "query-parameter-sorter": mk({
    kh: "កម្មវិធីតម្រៀបប៉ារ៉ាម៉ែត្រ query",
    ov: [
      "Sorts query parameters by name (and optionally by value), ascending or descending, case-sensitive or not, with natural number ordering. Repeated names keep their relative order.",
      "តម្រៀបប៉ារ៉ាម៉ែត្រ query តាមឈ្មោះ (និងជាជម្រើសតាមតម្លៃ) ឡើង ឬចុះ ប្រកាន់ ឬមិនប្រកាន់អក្សរធំតូច ជាមួយលំដាប់លេខធម្មជាតិ។ ឈ្មោះដែលស្ទួនរក្សាលំដាប់ទាក់ទងរបស់វា។",
    ],
    use: [
      "Use it to build a canonical form for caching and signatures, or to make two queries comparable by eye.",
      "ប្រើដើម្បីបង្កើតទម្រង់ canonical សម្រាប់ឃ្លាំងសម្ងាត់ និងហត្ថលេខា ឬធ្វើឲ្យ query ពីរអាចប្រៀបធៀបដោយភ្នែក។",
    ],
    lim: limit(
      "Order is by UTF-16 code unit unless case-insensitive or natural ordering is chosen, which is not the byte order some signature schemes (for example AWS SigV4) require on the encoded name. Sorting changes the order only: servers that rely on order are affected.",
      "លំដាប់តាមឯកតាកូដ UTF-16 លុះត្រាតែជ្រើសលំដាប់មិនប្រកាន់អក្សរធំតូច ឬធម្មជាតិ ដែលមិនមែនជាលំដាប់បៃដែលគ្រោងហត្ថលេខាខ្លះ (ឧទាហរណ៍ AWS SigV4) ត្រូវការលើឈ្មោះដែលអ៊ិនកូដ។ ការតម្រៀបផ្លាស់ប្តូរតែលំដាប់៖ ម៉ាស៊ីនបម្រើដែលពឹងលើលំដាប់ត្រូវរងផលប៉ះពាល់។",
      { bulk: true },
    ),
    opts: [
      O.plus,
      se("direction", ["asc", "desc"], "asc", "Sort direction.", "ទិសដៅតម្រៀប។"),
      bo("byValue", false, "Break ties by value.", "បំបែកលំដាប់ស្មើគ្នាតាមតម្លៃ។"),
      bo("ignoreCase", false, "Ignore letter case.", "មិនអើពើអក្សរធំតូច។"),
      bo("natural", false, "Natural order (item2 before item10).", "លំដាប់ធម្មជាតិ (item2 មុន item10)។"),
    ],
    s: [
      { input: "https://example.com/?b=2&a=1&item10=x&item2=y&a=0" },
      { input: "z=1&Y=2&x=3", direction: "desc", ignoreCase: true, natural: true },
    ],
    rel: ["query-parameter-formatter", "url-normalizer", "query-parameter-comparison"],
    refs: ["rfc3986", "aws-sigv4"],
    run: (o, text) => {
      const dir = o.choice("direction", ["asc", "desc"], "asc") === "asc" ? 1 : -1;
      const ci = o.bool("ignoreCase", false);
      const nat = o.bool("natural", false);
      const key = (s: string): string => (ci ? s.toLowerCase() : s);
      const cmp = (a: string, b: string): number => (nat ? a.localeCompare(b, "en", { numeric: true }) : a < b ? -1 : a > b ? 1 : 0);
      return editLines(o, text, (pairs) =>
        pairs
          .map((p, i) => ({ p, i }))
          .sort(
            (a, b) => dir * (cmp(key(a.p.key), key(b.p.key)) || (o.bool("byValue", false) ? cmp(a.p.value, b.p.value) : 0)) || a.i - b.i,
          )
          .map((x) => x.p),
      );
    },
  }),
  "query-parameter-extractor": mk({
    kh: "កម្មវិធីទាញយកប៉ារ៉ាម៉ែត្រ query",
    ov: [
      "Keeps only the parameters you name (exact or prefix*) and prints them as a smaller query, name=value lines, bare values or a JSON array. Everything else is dropped.",
      "រក្សាតែប៉ារ៉ាម៉ែត្រដែលអ្នកដាក់ឈ្មោះ (ពិតប្រាកដ ឬ prefix*) ហើយបោះពុម្ពជា query តូចជាង បន្ទាត់ name=value តម្លៃទទេ ឬអារេ JSON។ អ្វីៗផ្សេងត្រូវបានលុប។",
    ],
    use: [
      "Use it to isolate the parameters that matter (id, page, filters) from a noisy link, or to turn a list of URLs into a list of ids.",
      "ប្រើដើម្បីញែកប៉ារ៉ាម៉ែត្រដែលសំខាន់ (id page តម្រង) ពីតំណរញ៉េរញ៉ៃ ឬបំប្លែងបញ្ជី URL ទៅជាបញ្ជីលេខសម្គាល់។",
    ],
    lim: limit(
      "Names match exactly (case-sensitive unless you untick it); values of secret-looking parameters are masked in every output format unless reveal is ticked, so an extracted token will show as ***. For a URL input the query format keeps the rest of the URL.",
      "ឈ្មោះផ្គូផ្គងយ៉ាងត្រឹមត្រូវ (ប្រកាន់អក្សរធំតូច លុះត្រាតែអ្នកដកធីក); តម្លៃនៃប៉ារ៉ាម៉ែត្រដែលមើលទៅសម្ងាត់ត្រូវបានបិទបាំងក្នុងគ្រប់ទម្រង់លទ្ធផល លុះត្រាតែ reveal ត្រូវបានធីក ដូច្នេះ token ដែលទាញយកនឹងបង្ហាញជា ***។ សម្រាប់ទិន្នន័យ URL ទម្រង់ query រក្សាផ្នែកដែលនៅសល់នៃ URL។",
      { bulk: true },
    ),
    opts: [O.plus, O.names, caseOpt, se("format", ["query", "lines", "values", "json"], "query", "Output format.", "ទម្រង់លទ្ធផល។"), O.reveal],
    sensitive: true,
    s: [
      { input: "https://example.com/?id=7&utm_source=n&page=2&id=8", names: "id\npage" },
      { input: "a=1&b=2&token=s3cr3t", names: "a\ntoken", format: "json" },
    ],
    rel: ["query-parameter-remover", "url-query-parameter-extractor", "query-parameter-to-object"],
    refs: ["whatwg-url", "mdn-urlsearchparams"],
    run: (o, text) => {
      const m = nameMatcher(listOpt(o, "names"), o.bool("caseSensitive", true));
      const fmt = o.choice("format", ["query", "lines", "values", "json"], "query");
      const reveal = o.bool("reveal", false);
      const val = (p: RP): string => (!reveal && isSensitiveParam(p.key) ? MASK : p.value);
      if (fmt === "query")
        return editLines(o, text, (pairs) =>
          pairs.filter((p) => m(p.key)).map((p) => (!reveal && isSensitiveParam(p.key) ? newPair(p.key, MASK, "rfc3986") : p)),
        );
      const rows: string[] = [];
      for (const l of lineList(text)) {
        const ps = readSrc(l, plusOf(o)).pairs.filter((p) => m(p.key));
        if (fmt === "json") rows.push(JSON.stringify(ps.map((p) => ({ name: p.key, value: val(p) }))));
        else rows.push(...ps.map((p) => (fmt === "values" ? val(p) : `${p.key}=${val(p)}`)));
      }
      return out(rows.join("\n"), "parameters.txt", { lines: rows.length });
    },
  }),
  "query-parameter-remover": mk({
    kh: "កម្មវិធីលុបប៉ារ៉ាម៉ែត្រ query",
    ov: [
      "Removes the parameters you name (exact names or prefix* patterns such as utm_*) from every URL or query in the list and leaves everything else untouched.",
      "លុបប៉ារ៉ាម៉ែត្រដែលអ្នកដាក់ឈ្មោះ (ឈ្មោះពិតប្រាកដ ឬគំរូ prefix* ដូច utm_*) ពី URL ឬ query នីមួយៗក្នុងបញ្ជី ហើយទុកអ្វីៗផ្សេងមិនប៉ះពាល់។",
    ],
    use: [
      "Use it to strip session ids, debug flags or campaign parameters from shared or logged links.",
      "ប្រើដើម្បីដកលេខ session ទង់ debug ឬប៉ារ៉ាម៉ែត្រយុទ្ធនាការចេញពីតំណដែលបានចែករំលែក ឬកត់ត្រា។",
    ],
    lim: limit(
      "Only the names you list are removed; the tool does not know which parameters a site needs, so removing a functional parameter breaks the link. For the standard list of advertising click ids use the Tracking Parameter Remover.",
      "មានតែឈ្មោះដែលអ្នករាយប៉ុណ្ណោះត្រូវបានលុប; ឧបករណ៍មិនដឹងថាប៉ារ៉ាម៉ែត្រណាដែលគេហទំព័រត្រូវការទេ ដូច្នេះការលុបប៉ារ៉ាម៉ែត្រមុខងារធ្វើឲ្យតំណខូច។ សម្រាប់បញ្ជីស្តង់ដារនៃលេខសម្គាល់ចុចផ្សាយពាណិជ្ជកម្ម សូមប្រើកម្មវិធីលុបប៉ារ៉ាម៉ែត្រតាមដាន។",
      { bulk: true },
    ),
    opts: [
      O.plus,
      O.names,
      caseOpt,
      bo("keepOnly", false, "Invert: keep only the listed names and remove the rest.", "ត្រឡប់៖ រក្សាតែឈ្មោះដែលបានរាយ ហើយលុបអ្វីផ្សេង។"),
    ],
    s: [
      { input: "https://example.com/p?id=7&utm_source=n&utm_medium=m&sid=abc", names: "utm_*\nsid" },
      { input: "a=1&b=2&c=3", names: "b", keepOnly: true },
    ],
    rel: ["url-tracking-parameter-remover", "query-parameter-extractor", "empty-query-parameter-remover"],
    refs: ["whatwg-url", "ga-utm"],
    run: (o, text) => {
      const m = nameMatcher(listOpt(o, "names"), o.bool("caseSensitive", true));
      const keep = o.bool("keepOnly", false);
      return editLines(o, text, (pairs) => pairs.filter((p) => (keep ? m(p.key) : !m(p.key))));
    },
  }),
  "query-parameter-replacer": mk({
    kh: "កម្មវិធីជំនួសប៉ារ៉ាម៉ែត្រ query",
    ov: [
      "Replaces parameter values: by name (name=newValue changes every parameter with that name) or by value (old=>new rewrites every value equal to old), optionally adding missing names.",
      "ជំនួសតម្លៃប៉ារ៉ាម៉ែត្រ៖ តាមឈ្មោះ (name=newValue ផ្លាស់ប្តូរប៉ារ៉ាម៉ែត្រទាំងអស់ដែលមានឈ្មោះនោះ) ឬតាមតម្លៃ (old=>new សរសេរតម្លៃទាំងអស់ដែលស្មើ old ឡើងវិញ) ជាជម្រើសបន្ថែមឈ្មោះដែលបាត់។",
    ],
    use: [
      "Use it to point test links at another environment (env=prod to env=staging) or to swap an id in a batch of URLs.",
      "ប្រើដើម្បីបង្ហាញតំណសាកល្បងទៅបរិស្ថានផ្សេង (env=prod ទៅ env=staging) ឬប្តូរលេខសម្គាល់ក្នុង URL ជាបណ្តុំ។",
    ],
    lim: limit(
      "Value matching is exact and case-sensitive on the decoded value; there is no regular-expression mode, so partial replacements need several rules. Names that appear several times are all replaced.",
      "ការផ្គូផ្គងតម្លៃគឺពិតប្រាកដ និងប្រកាន់អក្សរធំតូចលើតម្លៃដែលបានឌីកូដ; គ្មានរបៀបកន្សោមធម្មតាទេ ដូច្នេះការជំនួសផ្នែកខ្លះត្រូវការច្បាប់ច្រើន។ ឈ្មោះដែលលេចឡើងច្រើនដងត្រូវបានជំនួសទាំងអស់។",
      { bulk: true },
    ),
    opts: [
      O.plus,
      O.style,
      se(
        "mode",
        ["byName", "byValue"],
        "byName",
        "byName: lines name=newValue. byValue: lines old=>new.",
        "byName៖ បន្ទាត់ name=newValue។ byValue៖ បន្ទាត់ old=>new។",
      ),
      ta("rules", "Replacement rules, one per line.", "ច្បាប់ជំនួស មួយក្នុងមួយបន្ទាត់។"),
      bo("addMissing", false, "byName only: add the parameter when the name is absent.", "byName តែប៉ុណ្ណោះ៖ បន្ថែមប៉ារ៉ាម៉ែត្រពេលឈ្មោះបាត់។"),
    ],
    s: [
      { input: "https://example.com/?env=prod&id=7&ref=prod", rules: "env=staging", mode: "byName" },
      { input: "a=old&b=old&c=keep", rules: "old=>new", mode: "byValue" },
    ],
    rel: ["query-parameter-editor", "url-domain-replacer", "query-parameter-merger"],
    refs: ["whatwg-url"],
    run: (o, text) => {
      const style = styleOf(o);
      const rules = (o.str("rules", "", false, null, 100_000) ?? "").split(/\r?\n/).filter((l) => l.trim() !== "");
      const byValue = o.choice("mode", ["byName", "byValue"], "byName") === "byValue";
      if (byValue) {
        const map = new Map(
          rules.map((l) => {
            const i = l.indexOf("=>");
            if (i < 0) fail("badRule", { rule: l.slice(0, 40) });
            return [l.slice(0, i), l.slice(i + 2)] as [string, string];
          }),
        );
        return editLines(o, text, (pairs) =>
          pairs.map((p) => (map.has(p.value) ? newPair(p.key, map.get(p.value) as string, style, true) : p)),
        );
      }
      const map = new Map(kvLines(rules.join("\n")));
      return editLines(o, text, (pairs) => {
        const r = pairs.map((p) => (map.has(p.key) ? newPair(p.key, map.get(p.key) as string, style, true) : p));
        if (o.bool("addMissing", false)) for (const [k, v] of map) if (!r.some((p) => p.key === k)) r.push(newPair(k, v, style));
        return r;
      });
    },
  }),
  "query-parameter-merger": mk({
    kh: "កម្មវិធីបញ្ចូលប៉ារ៉ាម៉ែត្រ query",
    ov: [
      "Merges the query of a second URL or query string into the first one with a conflict rule: second wins, first wins, append both, or combine the values of a repeated name into one comma-separated value.",
      "បញ្ចូល query នៃ URL ឬខ្សែ query ទីពីរទៅទីមួយតាមច្បាប់ជម្លោះ៖ ទីពីរឈ្នះ ទីមួយឈ្នះ ភ្ជាប់ទាំងពីរ ឬបញ្ចូលតម្លៃនៃឈ្មោះស្ទួនជាតម្លៃមួយបំបែកដោយក្បៀស។",
    ],
    use: [
      "Use it to combine default filters with user filters, or to layer environment parameters over a base link.",
      "ប្រើដើម្បីបញ្ចូលតម្រងលំនាំដើមជាមួយតម្រងអ្នកប្រើ ឬដាក់ប៉ារ៉ាម៉ែត្របរិស្ថានលើតំណមូលដ្ឋាន។",
    ],
    lim: limit(
      "The result keeps the scheme, host, path and fragment of the first input only. Conflicts are decided by exact name; order inside each source is preserved and new names are appended after the first source's parameters.",
      "លទ្ធផលរក្សា scheme ម៉ាស៊ីន path និង fragment នៃទិន្នន័យទីមួយតែប៉ុណ្ណោះ។ ជម្លោះត្រូវបានសម្រេចតាមឈ្មោះពិតប្រាកដ; លំដាប់ក្នុងប្រភពនីមួយៗត្រូវបានរក្សា ហើយឈ្មោះថ្មីត្រូវភ្ជាប់បន្ទាប់ពីប៉ារ៉ាម៉ែត្រនៃប្រភពទីមួយ។",
    ),
    opts: [
      O.plus,
      O.style,
      O.other,
      se(
        "strategy",
        ["secondWins", "firstWins", "append", "combine"],
        "secondWins",
        "How to resolve a name that is in both: secondWins, firstWins, append (keep both) or combine (comma-joined).",
        "របៀបដោះស្រាយឈ្មោះដែលមានក្នុងទាំងពីរ៖ secondWins firstWins append (រក្សាទាំងពីរ) ឬ combine (ភ្ជាប់ដោយក្បៀស)។",
      ),
    ],
    s: [
      { input: "https://example.com/?a=1&b=2", other: "b=3&c=4", strategy: "secondWins" },
      { input: "tag=x&q=1", other: "tag=y", strategy: "combine" },
    ],
    rel: ["query-parameter-comparison", "query-parameter-editor", "query-parameter-builder"],
    refs: ["whatwg-url", "mdn-urlsearchparams"],
    run: (o, text) => {
      const style = styleOf(o);
      const a = readSrc(readLines(text)[0], plusOf(o));
      const b = readSrc(o.str("other", "", true, null, 1_000_000) as string, plusOf(o));
      const strat = o.choice("strategy", ["secondWins", "firstWins", "append", "combine"], "secondWins");
      let r = a.pairs.slice();
      for (const p of b.pairs) {
        const has = r.some((x) => x.key === p.key);
        if (!has || strat === "append") r.push(p);
        else if (strat === "secondWins")
          r = r.filter((x, i) => x.key !== p.key || i === r.findIndex((y) => y.key === p.key)).map((x) => (x.key === p.key ? p : x));
        else if (strat === "combine") r = r.map((x) => (x.key === p.key ? newPair(x.key, `${x.value},${p.value}`, style) : x));
      }
      return out(renderSrc(a, r), "merged.txt", { parameters: r.length, text: queryText(r).length });
    },
  }),
  "query-parameter-comparison": mk({
    kh: "កម្មវិធីប្រៀបធៀបប៉ារ៉ាម៉ែត្រ query",
    ov: [
      "Compares the query parameters of two URLs or query strings and lists what was added, removed, changed or unchanged, and whether they are identical, equal ignoring order, or different.",
      "ប្រៀបធៀបប៉ារ៉ាម៉ែត្រ query នៃ URL ឬខ្សែ query ពីរ ហើយរាយអ្វីដែលបានបន្ថែម លុប ផ្លាស់ប្តូរ ឬមិនផ្លាស់ប្តូរ និងថាតើវាដូចគ្នា ស្មើដោយមិនគិតលំដាប់ ឬខុសគ្នា។",
    ],
    use: [
      "Use it to diff a request before and after a change, or to see why two links hit different cache entries.",
      "ប្រើដើម្បីប្រៀបធៀបសំណើមុន និងក្រោយការផ្លាស់ប្តូរ ឬមើលមូលហេតុដែលតំណពីរប៉ះឃ្លាំងសម្ងាត់ខុសគ្នា។",
    ],
    lim: limit(
      "Names and decoded values are compared exactly (case-sensitive); the order of repeated names is ignored and only their multiset of values is compared. The URL parts outside the query are not compared here: use the URL comparison tool for that.",
      "ឈ្មោះ និងតម្លៃដែលបានឌីកូដត្រូវបានប្រៀបធៀបយ៉ាងត្រឹមត្រូវ (ប្រកាន់អក្សរធំតូច); លំដាប់នៃឈ្មោះស្ទួនត្រូវបានមិនអើពើ ហើយប្រៀបធៀបតែសំណុំតម្លៃរបស់វា។ ផ្នែក URL ក្រៅ query មិនត្រូវបានប្រៀបធៀបនៅទីនេះទេ៖ ប្រើឧបករណ៍ប្រៀបធៀប URL សម្រាប់នោះ។",
    ),
    opts: [O.plus, O.other, O.reveal],
    sensitive: true,
    s: [
      { input: "https://example.com/?a=1&b=2&c=3", other: "https://example.com/?c=3&a=1&b=9&d=4" },
      { input: "x=1&x=2", other: "x=2&x=1" },
    ],
    rel: ["url-comparison-tool", "query-parameter-merger", "query-parameter-duplicate-detector"],
    refs: ["whatwg-url"],
    run: (o, text) => {
      const a = readSrc(readLines(text)[0], plusOf(o)).pairs;
      const b = readSrc(o.str("other", "", true, null, 1_000_000) as string, plusOf(o)).pairs;
      const group = (ps: RP[]): Map<string, string[]> => {
        const m = new Map<string, string[]>();
        for (const p of ps) m.set(p.key, [...(m.get(p.key) ?? []), p.value]);
        return m;
      };
      const ga = group(a);
      const gb = group(b);
      const mask = (k: string, v: string): string => (!o.bool("reveal", false) && isSensitiveParam(k) ? MASK : v);
      const added: unknown[] = [];
      const removed: unknown[] = [];
      const changed: unknown[] = [];
      const same: string[] = [];
      for (const k of new Set([...ga.keys(), ...gb.keys()])) {
        const x = ga.get(k);
        const y = gb.get(k);
        if (!x) added.push({ name: k, values: (y as string[]).map((v) => mask(k, v)) });
        else if (!y) removed.push({ name: k, values: x.map((v) => mask(k, v)) });
        else if ([...x].sort().join("\u0000") !== [...y].sort().join("\u0000"))
          changed.push({ name: k, from: x.map((v) => mask(k, v)), to: y.map((v) => mask(k, v)) });
        else same.push(k);
      }
      const identical = a.map((p) => p.raw).join("&") === b.map((p) => p.raw).join("&");
      return {
        identical,
        equalIgnoringOrder: added.length + removed.length + changed.length === 0,
        added,
        removed,
        changed,
        unchanged: same,
      };
    },
  }),
};
export type { UrlOption };
