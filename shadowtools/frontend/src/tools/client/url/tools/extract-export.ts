/* URL Tools: grouping, statistics and export of URL lists (JSON, CSV, Excel, Markdown, HTML links, text). */
import type { Opts } from "../../shared/opts";
import { FileOut } from "../../shared/report";
import { LIMITS } from "../core/errors";
import { bo, clip, fail, mk, parseWeb, readLines, se, tally, tx, type Pair } from "../core/b-kit";
import { hostInfo } from "../core/b-psl";
import { out, type UrlTool } from "../core/spec";

const LIST_LIMIT: Pair = [
  "Works on one URL per line, up to 100,000 lines, entirely in this browser. Lines that cannot be parsed are listed under their own group or flag, never silently dropped.",
  "ដំណើរការលើ URL មួយក្នុងមួយបន្ទាត់ រហូតដល់ ១០០,០០០ បន្ទាត់ ទាំងស្រុងក្នុងកម្មវិធីរុករកនេះ។ បន្ទាត់ដែលមិនអាចញែកត្រូវបានរាយក្រោមក្រុម ឬទង់ផ្ទាល់ខ្លួន មិនដែលត្រូវបានទម្លាក់ដោយស្ងៀមស្ងាត់ទេ។",
];
const REF = ["rfc3986", "whatwg-url"];

function lines(text: string): string[] {
  const l = readLines(text, false);
  const i = l.findIndex((x) => x.length > LIMITS.maxLine);
  if (i >= 0) fail("lineTooLong", { line: i + 1, max: LIMITS.maxLine });
  return l;
}

const groupOut = (groups: Map<string, string[]>, format: string, name: string, extra: Record<string, unknown> = {}) => {
  const sorted = [...groups.entries()].sort((a, b) => b[1].length - a[1].length || (a[0] < b[0] ? -1 : 1));
  const meta = { groups: sorted.length, urls: sorted.reduce((s, [, v]) => s + v.length, 0), ...extra };
  if (format === "json")
    return out(JSON.stringify(Object.fromEntries(sorted.map(([k, v]) => [k, v])), null, 2), `${name}.json`, meta, "application/json");
  return out(sorted.map(([k, v]) => `# ${k} (${v.length})\n${v.join("\n")}`).join("\n\n"), `${name}.txt`, meta);
};
const fmtOpt = se("format", ["text", "json"], "text", ["Output format.", "ទម្រង់លទ្ធផល។"]);

// ------------------------------------------------------------------------------------------------- status codes
const STATUS = /^[1-5]\d\d$/;

export function splitStatus(line: string): { url: string; status: string } {
  const combined = /^(\S+)\s+\S+\s+\S+\s+\[[^\]]+\]\s+"[A-Z]+\s+(\S+)[^"]*"\s+(\d{3})\b/.exec(line);
  if (combined) return { url: combined[2], status: combined[3] };
  const parts = line.split(/[\t,; ]+/).filter(Boolean);
  const si = parts.findIndex((p) => STATUS.test(p));
  const status = si >= 0 ? parts[si] : "";
  const url = parts.find((p, i) => i !== si && /^([a-z][a-z0-9+.-]*:|\/|[\w-]+\.)/i.test(p)) ?? parts.filter((_, i) => i !== si).join(" ");
  return { url, status: status || "unknown" };
}

// ------------------------------------------------------------------------------------------------- exports
const q = (v: unknown, tsv = false): string => {
  const s = String(v ?? "");
  const guard = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return tsv ? guard.replace(/[\t\r\n]/g, " ") : /[",\n\r]/.test(guard) ? `"${guard.replace(/"/g, '""')}"` : guard;
};
const esc = (s: string): string => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

function rowsOf(ls: string[], details: boolean) {
  return ls.map((l, i) => {
    const u = parseWeb(l, false);
    return details
      ? {
          "#": i + 1,
          url: l,
          scheme: u?.protocol.replace(":", "") ?? "",
          host: u?.hostname ?? "",
          path: u?.pathname ?? "",
          query: u?.search.replace(/^\?/, "") ?? "",
          valid: u ? "yes" : "no",
        }
      : { "#": i + 1, url: l };
  });
}
const detailsOpt = bo("details", false, [
  "Add scheme, host, path, query and validity columns.",
  "បន្ថែមជួរឈរ scheme host ផ្លូវ query និងសុពលភាព។",
]);

export const bulkExportTools: Record<string, UrlTool> = {
  "url-list-group-by-domain": mk({
    kh: "កម្មវិធីដាក់ក្រុមបញ្ជី URL តាមដូមេន",
    ov: [
      "Groups URLs by host or by registrable domain (public suffix list) and shows each group with its count, largest first.",
      "ដាក់ក្រុម URL តាម host ឬតាមដូមេនចុះឈ្មោះ (បញ្ជី public suffix) ហើយបង្ហាញក្រុមនីមួយៗជាមួយចំនួន ធំបំផុតមុន។",
    ],
    use: ["Use it to see how a link list is spread over sites.", "ប្រើដើម្បីមើលថាបញ្ជីតំណត្រូវបានចែកចាយលើគេហទំព័រយ៉ាងណា។"],
    lim: [
      `Registrable domains use the public suffix list bundled with tldts (a snapshot). ${LIST_LIMIT[0]}`,
      `ដូមេនចុះឈ្មោះប្រើបញ្ជី public suffix ដែលភ្ជាប់ជាមួយ tldts (snapshot)។ ${LIST_LIMIT[1]}`,
    ],
    opts: [se("level", ["host", "registrable"], "host", ["Group by host or registrable domain.", "ដាក់ក្រុមតាម host ឬដូមេនចុះឈ្មោះ។"]), fmtOpt],
    s: [
      { input: "https://a.example.com/1\nhttps://b.example.com/2\nhttps://other.test/3\nhttps://a.example.com/4" },
      { input: "https://a.example.co.uk/1\nhttps://b.example.co.uk/2\nbad line", level: "registrable", format: "json" },
    ],
    rel: ["bulk-url-domain-extractor", "url-list-group-by-protocol", "url-list-splitter"],
    refs: ["public-suffix", "rfc3986"],
    run: async (o: Opts, text: string) => {
      const g = new Map<string, string[]>();
      const reg = o.choice("level", ["host", "registrable"] as const, "host") === "registrable";
      for (const l of lines(text)) {
        const u = parseWeb(l, true);
        const k = !u ? "(invalid)" : reg ? ((await hostInfo(u.hostname)).domain ?? u.hostname) : u.hostname;
        g.set(k, [...(g.get(k) ?? []), l]);
      }
      return groupOut(g, o.str("format", "text") ?? "text", "urls-by-domain");
    },
  }),
  "url-list-group-by-protocol": mk({
    kh: "កម្មវិធីដាក់ក្រុមបញ្ជី URL តាមពិធីការ",
    ov: [
      "Groups URLs by scheme (https, http, ftp, mailto, javascript, ...) and flags insecure or risky protocols such as plain http, javascript: and data:.",
      "ដាក់ក្រុម URL តាម scheme (https http ftp mailto javascript ...) ហើយចង្អុលពិធីការមិនសុវត្ថិភាព ឬប្រថុយដូចជា http ធម្មតា javascript: និង data:។",
    ],
    use: ["Use it to find http links to upgrade or unexpected schemes in a list.", "ប្រើដើម្បីរកតំណ http ត្រូវដំឡើង ឬ scheme មិនរំពឹងទុកក្នុងបញ្ជី។"],
    lim: LIST_LIMIT,
    opts: [fmtOpt],
    s: [
      { input: "https://a.test/\nhttp://b.test/\nftp://c.test/f\nmailto:x@y.test" },
      { input: "javascript:alert(1)\nhttps://ok.test/\nexample.com/no-scheme", format: "json" },
    ],
    rel: ["url-list-group-by-domain", "url-unsafe-scheme-detector", "url-list-statistics-analyzer"],
    refs: ["iana-uri-schemes", "rfc3986"],
    run: (o: Opts, text: string) => {
      const g = new Map<string, string[]>();
      for (const l of lines(text)) {
        const m = /^\s*([a-z][a-z0-9+.-]*):/i.exec(l.replace(/[\t\n\r]/g, ""));
        const k = m ? m[1].toLowerCase() : "(no scheme)";
        g.set(k, [...(g.get(k) ?? []), l]);
      }
      const risky = ["http", "javascript", "data", "vbscript", "file", "ftp"].filter((s) => g.has(s));
      return groupOut(g, o.str("format", "text") ?? "text", "urls-by-protocol", { insecureOrRisky: risky.join(", ") || "none" });
    },
  }),
  "url-list-group-by-status-code": mk({
    kh: "កម្មវិធីដាក់ក្រុមបញ្ជី URL តាមកូដស្ថានភាព",
    ov: [
      "Groups lines that carry an HTTP status code next to a URL (200 https://..., https://..., 404, CSV or tab separated, or access log lines) by code and by class (2xx, 3xx, 4xx, 5xx).",
      "ដាក់ក្រុមបន្ទាត់ដែលមានកូដស្ថានភាព HTTP នៅក្បែរ URL (200 https://... https://..., 404 CSV ឬបំបែកដោយ tab ឬបន្ទាត់កំណត់ហេតុចូលប្រើ) តាមកូដ និងតាមថ្នាក់ (2xx 3xx 4xx 5xx)។",
    ],
    use: [
      "Use it on crawler exports and access logs to see where the errors and redirects are.",
      "ប្រើលើការនាំចេញ crawler និងកំណត់ហេតុចូលប្រើ ដើម្បីមើលថាកំហុស និង redirect នៅទីណា។",
    ],
    lim: [
      "It does not request the URLs: the status codes must already be in your list (from a crawler, a log or a checker). A line without a three-digit code 100-599 goes to 'unknown'.",
      "វាមិនស្នើ URL ទេ៖ កូដស្ថានភាពត្រូវមានរួចហើយក្នុងបញ្ជីរបស់អ្នក (ពី crawler កំណត់ហេតុ ឬកម្មវិធីពិនិត្យ)។ បន្ទាត់ដែលគ្មានកូដ ៣ ខ្ទង់ 100-599 ទៅ 'unknown'។",
    ],
    opts: [
      se("by", ["code", "class"], "code", [
        "Group by exact code or by class (2xx, 3xx, ...).",
        "ដាក់ក្រុមតាមកូដពិតប្រាកដ ឬតាមថ្នាក់ (2xx 3xx ...)។",
      ]),
      fmtOpt,
    ],
    s: [
      { input: "200 https://a.test/\n404 https://a.test/missing\n301 https://a.test/old\n200 https://a.test/b" },
      { input: "https://a.test/x,500\nhttps://a.test/y,503\nhttps://a.test/z", by: "class", format: "json" },
    ],
    rel: ["url-extractor-from-log-files", "url-list-group-by-domain", "url-list-statistics-analyzer"],
    refs: ["mdn-http-status", "iana-http-status", "rfc9110"],
    run: (o: Opts, text: string) => {
      const g = new Map<string, string[]>();
      const byClass = o.choice("by", ["code", "class"] as const, "code") === "class";
      for (const l of lines(text)) {
        const { url, status } = splitStatus(l);
        const k = status === "unknown" ? "unknown" : byClass ? `${status[0]}xx` : status;
        g.set(k, [...(g.get(k) ?? []), url]);
      }
      return groupOut(
        new Map([...g.entries()].sort((a, b) => (a[0] < b[0] ? -1 : 1))),
        o.str("format", "text") ?? "text",
        "urls-by-status",
      );
    },
  }),
  "url-list-statistics-analyzer": mk({
    kh: "កម្មវិធីវិភាគស្ថិតិបញ្ជី URL",
    ov: [
      "Summarises a URL list: counts, valid and duplicate URLs, schemes, top hosts and top-level domains, ports, path depth, query use, file extensions, length statistics and the longest URLs.",
      "សង្ខេបបញ្ជី URL៖ ចំនួន URL ត្រឹមត្រូវ និងស្ទួន scheme host និង TLD កំពូល port ជម្រៅផ្លូវ ការប្រើ query ផ្នែកបន្ថែមឯកសារ ស្ថិតិប្រវែង និង URL វែងបំផុត។",
    ],
    use: [
      "Use it as a first look at a crawl export, a sitemap or a link inventory.",
      "ប្រើជាការមើលដំបូងលើការនាំចេញ crawl sitemap ឬបញ្ជីសារពើភ័ណ្ឌតំណ។",
    ],
    lim: LIST_LIMIT,
    s: [
      { input: "https://example.com/a?x=1\nhttp://example.com/b/c.html\nhttps://other.test:8443/\nhttps://example.com/a?x=1\nbroken" },
      { input: "https://a.test/\nhttps://b.test/x/y/z.pdf" },
    ],
    rel: ["bulk-url-parser", "url-duplicate-finder", "url-list-group-by-domain"],
    refs: REF,
    run: (_o: Opts, text: string) => {
      const ls = lines(text);
      const us = ls.map((l) => ({ l, u: parseWeb(l, false) }));
      const ok = us.filter((x): x is { l: string; u: URL } => x.u !== null);
      const lens = ls.map((l) => l.length).sort((a, b) => a - b);
      const mean = Math.round((lens.reduce((s, n) => s + n, 0) / lens.length) * 10) / 10;
      return {
        lines: ls.length,
        validUrls: ok.length,
        invalid: ls.length - ok.length,
        uniqueUrls: new Set(ls).size,
        duplicates: ls.length - new Set(ls).size,
        uniqueHosts: new Set(ok.map((x) => x.u.hostname)).size,
        schemes: tally(ok.map((x) => x.u.protocol.replace(":", ""))),
        topHosts: tally(ok.map((x) => x.u.hostname)).slice(0, 15),
        topLevelDomains: tally(ok.map((x) => x.u.hostname.split(".").pop() ?? "")).slice(0, 10),
        ports: tally(ok.filter((x) => x.u.port).map((x) => x.u.port)),
        withQuery: ok.filter((x) => x.u.search.length > 1).length,
        withFragment: ok.filter((x) => x.u.hash.length > 1).length,
        withCredentials: ok.filter((x) => x.u.username || x.u.password).length,
        pathDepth: tally(ok.map((x) => String(x.u.pathname.split("/").filter(Boolean).length))).sort(
          (a, b) => Number(a.value) - Number(b.value),
        ),
        extensions: tally(ok.map((x) => /\.([a-z0-9]{1,6})$/i.exec(x.u.pathname)?.[1]?.toLowerCase() ?? "").filter(Boolean)).slice(0, 10),
        length: { min: lens[0], median: lens[Math.floor(lens.length / 2)], mean, max: lens[lens.length - 1] },
        longest: [...ls]
          .sort((a, b) => b.length - a.length)
          .slice(0, 5)
          .map((l) => clip(l, 200)),
      };
    },
  }),
  "url-list-to-json": mk({
    kh: "កម្មវិធីបម្លែងបញ្ជី URL ទៅ JSON",
    ov: [
      "Converts a URL list to a JSON array of strings or of objects with parsed parts (scheme, host, path, query, valid).",
      "បម្លែងបញ្ជី URL ទៅជា array JSON នៃ string ឬនៃ object ដែលមានផ្នែកញែក (scheme host path query valid)។",
    ],
    use: ["Use it to feed a list into code, an API call or a config file.", "ប្រើដើម្បីបញ្ចូលបញ្ជីទៅក្នុងកូដ ការហៅ API ឬឯកសារ config។"],
    lim: LIST_LIMIT,
    opts: [detailsOpt, bo("pretty", true, ["Indent the JSON.", "ចូលបន្ទាត់ JSON។"])],
    s: [{ input: "https://a.test/1\nhttps://b.test/2?x=1" }, { input: "https://a.test/1\nnot a url", details: true, pretty: false }],
    rel: ["url-list-to-csv", "url-list-to-text", "bulk-url-parser"],
    refs: REF,
    run: (o: Opts, text: string) => {
      const ls = lines(text);
      const v = o.bool("details") ? rowsOf(ls, true).map(({ "#": _n, ...r }) => ({ ...r, valid: r.valid === "yes" })) : ls;
      return out(JSON.stringify(v, null, o.bool("pretty", true) ? 2 : 0), "urls.json", { items: ls.length }, "application/json");
    },
  }),
  "url-list-to-csv": mk({
    kh: "កម្មវិធីបម្លែងបញ្ជី URL ទៅ CSV",
    ov: [
      "Converts a URL list to CSV (RFC 4180 quoting) with a numbered column and optional parsed columns, protecting against spreadsheet formula injection.",
      "បម្លែងបញ្ជី URL ទៅ CSV (សញ្ញាសម្រង់ RFC 4180) ជាមួយជួរឈរលេខរៀង និងជួរឈរដែលបានញែកជាជម្រើស ដោយការពារការបញ្ចូលរូបមន្តសៀវភៅបញ្ជី។",
    ],
    use: [
      "Use it to open a URL list in Excel, Google Sheets or a database import.",
      "ប្រើដើម្បីបើកបញ្ជី URL ក្នុង Excel Google Sheets ឬការនាំចូលមូលដ្ឋានទិន្នន័យ។",
    ],
    lim: [
      "Cells that start with = + - @ get a leading apostrophe so spreadsheets do not run them as formulas; the apostrophe is part of the stored text. UTF-8 without a BOM: set the import encoding to UTF-8 for Khmer or accented text.",
      "ក្រឡាដែលចាប់ផ្តើមដោយ = + - @ ទទួលបាន apostrophe នៅមុខ ដើម្បីកុំឱ្យសៀវភៅបញ្ជីដំណើរការជារូបមន្ត៖ apostrophe ជាផ្នែកនៃអត្ថបទដែលរក្សាទុក។ UTF-8 គ្មាន BOM៖ កំណត់ការអ៊ិនកូដនាំចូលជា UTF-8 សម្រាប់អត្ថបទខ្មែរ ឬមានសញ្ញាសម្គាល់។",
    ],
    opts: [
      detailsOpt,
      se("delimiter", [",", ";", "tab"], ",", ["Field delimiter.", "សញ្ញាបំបែកវាល។"]),
      bo("header", true, ["Write a header row.", "សរសេរជួរក្បាល។"]),
    ],
    s: [
      { input: "https://a.test/1\nhttps://b.test/2" },
      { input: "https://a.test/1?x=\"1\"\n=cmd|' /C calc'!A0", details: true, delimiter: ";" },
    ],
    rel: ["url-list-to-excel", "url-list-to-json", "campaign-url-exporter"],
    refs: ["rfc3986", "whatwg-url"],
    run: (o: Opts, text: string) => {
      const rows = rowsOf(lines(text), o.bool("details"));
      const d =
        o.choice("delimiter", [",", ";", "tab"] as const, ",") === "tab" ? "\t" : o.choice("delimiter", [",", ";", "tab"] as const, ",");
      const cols = Object.keys(rows[0]);
      const body = rows.map((r) =>
        cols
          .map((c) =>
            d === "\t" ? q((r as Record<string, unknown>)[c], true) : q((r as Record<string, unknown>)[c]).replace(/^"?|"?$/g, (m) => m),
          )
          .join(d),
      );
      return out([...(o.bool("header", true) ? [cols.join(d)] : []), ...body].join("\n"), "urls.csv", { rows: rows.length }, "text/csv");
    },
  }),
  "url-list-to-excel": mk({
    kh: "កម្មវិធីបម្លែងបញ្ជី URL ទៅ Excel",
    ov: [
      "Creates a real .xlsx workbook with a numbered URL column (and optional parsed columns), a bold frozen header and clickable hyperlinks for web URLs.",
      "បង្កើតសៀវភៅការងារ .xlsx ពិតប្រាកដជាមួយជួរឈរ URL មានលេខរៀង (និងជួរឈរដែលបានញែកជាជម្រើស) ក្បាលដិតបង្កក និងតំណដែលចុចបានសម្រាប់ URL គេហទំព័រ។",
    ],
    use: ["Use it to hand a URL inventory to people who work in Excel.", "ប្រើដើម្បីប្រគល់បញ្ជីសារពើភ័ណ្ឌ URL ទៅអ្នកដែលធ្វើការក្នុង Excel។"],
    lim: [
      "The file is generated in the browser with the exceljs library and downloaded; it has one sheet and at most 100,000 rows. Hyperlinks are added only for http and https URLs (never javascript: or data:), and cells starting with = + - @ are stored as text.",
      "ឯកសារត្រូវបានបង្កើតក្នុងកម្មវិធីរុករកដោយបណ្ណាល័យ exceljs ហើយទាញយក៖ វាមានសន្លឹកមួយ និងអតិបរមា ១០០,០០០ ជួរ។ តំណត្រូវបានបន្ថែមសម្រាប់តែ URL http និង https (មិនមែន javascript: ឬ data:) ហើយក្រឡាចាប់ផ្តើមដោយ = + - @ ត្រូវបានរក្សាទុកជាអត្ថបទ។",
    ],
    opts: [
      detailsOpt,
      tx("sheetName", "URLs", [
        "Worksheet name (up to 31 characters, no : \\ / ? * [ ]).",
        "ឈ្មោះសន្លឹកការងារ (រហូតដល់ ៣១ តួអក្សរ គ្មាន : \\ / ? * [ ])។",
      ]),
    ],
    s: [
      { input: "https://a.test/1\nhttps://b.test/2" },
      { input: "https://a.test/1?x=1\njavascript:alert(1)", details: true, sheetName: "Audit" },
    ],
    rel: ["url-list-to-csv", "url-list-to-json", "campaign-url-exporter"],
    refs: REF,
    run: async (o: Opts, text: string) => {
      const rows = rowsOf(lines(text), o.bool("details"));
      const ExcelJS = (await import("exceljs")).default;
      const wb = new ExcelJS.Workbook();
      const name = (o.str("sheetName", "URLs") ?? "URLs").replace(/[:\\/?*[\]]/g, " ").slice(0, 31) || "URLs";
      const ws = wb.addWorksheet(name);
      const cols = Object.keys(rows[0]);
      ws.columns = cols.map((c) => ({ header: c, key: c, width: c === "url" ? 60 : c === "#" ? 8 : 24 }));
      ws.getRow(1).font = { bold: true };
      ws.views = [{ state: "frozen", ySplit: 1 }];
      for (const r of rows) {
        const rec = r as Record<string, string | number>;
        const row = ws.addRow(
          Object.fromEntries(cols.map((c) => [c, typeof rec[c] === "string" && /^[=+\-@]/.test(rec[c] as string) ? `'${rec[c]}` : rec[c]])),
        );
        if (/^https?:\/\//i.test(String(rec.url))) row.getCell("url").value = { text: String(rec.url), hyperlink: String(rec.url) };
      }
      const buf = await wb.xlsx.writeBuffer();
      return new FileOut(
        new Blob([buf as ArrayBuffer], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }),
        "urls.xlsx",
        { rows: rows.length, columns: cols.length, sheet: name },
      );
    },
  }),
  "url-list-to-markdown": mk({
    kh: "កម្មវិធីបម្លែងបញ្ជី URL ទៅ Markdown",
    ov: [
      "Converts a URL list to Markdown: a bullet list of links, a numbered list, or a table with parsed columns, escaping characters that would break the syntax.",
      "បម្លែងបញ្ជី URL ទៅ Markdown៖ បញ្ជីចំណុចនៃតំណ បញ្ជីលេខ ឬតារាងជាមួយជួរឈរដែលបានញែក ដោយ escape តួអក្សរដែលអាចបំបែកវាក្យសម្ព័ន្ធ។",
    ],
    use: [
      "Use it for README files, wikis, issue trackers and release notes.",
      "ប្រើសម្រាប់ឯកសារ README wiki កម្មវិធីតាមដានបញ្ហា និងកំណត់ត្រាចេញផ្សាយ។",
    ],
    lim: LIST_LIMIT,
    opts: [
      se("style", ["bullets", "numbered", "table"], "bullets", ["Markdown layout.", "ប្លង់ Markdown។"]),
      bo("showHost", true, ["Use the host as the link text (otherwise the full URL).", "ប្រើ host ជាអត្ថបទតំណ (បើមិនដូច្នេះទេ URL ពេញ)។"]),
    ],
    s: [{ input: "https://example.com/docs\nhttps://other.test/a_(b)" }, { input: "https://a.test/1\nhttps://b.test/2", style: "table" }],
    rel: ["url-list-to-html-links", "url-list-to-text", "url-list-to-csv"],
    refs: ["rfc3986", "whatwg-url"],
    run: (o: Opts, text: string) => {
      const ls = lines(text);
      const dest = (u: string) => (/[\s()<>]/.test(u) ? `<${u.replace(/>/g, "%3E")}>` : u);
      const label = (u: string) => (o.bool("showHost", true) ? (parseWeb(u, false)?.hostname ?? u) : u).replace(/([\\[\]*_`|])/g, "\\$1");
      const style = o.choice("style", ["bullets", "numbered", "table"] as const, "bullets");
      const body =
        style === "table"
          ? [
              "| # | URL | Host | Path |",
              "| --- | --- | --- | --- |",
              ...ls.map((l, i) => {
                const u = parseWeb(l, false);
                return `| ${i + 1} | [${label(l)}](${dest(l)}) | ${(u?.hostname ?? "").replace(/\|/g, "\\|")} | ${(u?.pathname ?? "").replace(/\|/g, "\\|")} |`;
              }),
            ]
          : ls.map((l, i) => `${style === "numbered" ? `${i + 1}.` : "-"} [${label(l)}](${dest(l)})`);
      return out(body.join("\n"), "urls.md", { items: ls.length }, "text/markdown");
    },
  }),
  "url-list-to-html-links": mk({
    kh: "កម្មវិធីបម្លែងបញ្ជី URL ទៅតំណ HTML",
    ov: [
      "Converts a URL list to HTML anchors (as a list, paragraphs or plain lines) with escaped attributes, optional rel and target, and removes javascript:, data: and other unsafe schemes.",
      "បម្លែងបញ្ជី URL ទៅ anchor HTML (ជាបញ្ជី កថាខណ្ឌ ឬបន្ទាត់ធម្មតា) ជាមួយ attribute ដែល escape rel និង target ជាជម្រើស ហើយដក javascript: data: និង scheme មិនសុវត្ថិភាពផ្សេងទៀត។",
    ],
    use: ["Use it to publish a link list in a CMS, e-mail or static page.", "ប្រើដើម្បីផ្សាយបញ្ជីតំណក្នុង CMS អ៊ីមែល ឬទំព័រស្ថិត។"],
    lim: [
      "Only http, https, mailto, tel and ftp links are written; other lines are reported as skipped. The result is markup text for you to review: it is never rendered here.",
      "មានតែតំណ http https mailto tel និង ftp ត្រូវបានសរសេរ៖ បន្ទាត់ផ្សេងត្រូវបានរាយការណ៍ជារំលង។ លទ្ធផលជាអត្ថបទ markup សម្រាប់អ្នកពិនិត្យ៖ វាមិនត្រូវបានបង្ហាញនៅទីនេះទេ។",
    ],
    opts: [
      se("layout", ["list", "paragraphs", "lines"], "list", ["HTML layout.", "ប្លង់ HTML។"]),
      se("rel", ["none", "noopener", "nofollow", "sponsored", "ugc"], "noopener", [
        "rel attribute (noopener is added automatically with target _blank).",
        "attribute rel (noopener ត្រូវបានបន្ថែមដោយស្វ័យប្រវត្តិជាមួយ target _blank)។",
      ]),
      bo("newTab", false, ["Open links in a new tab (target=_blank).", "បើកតំណក្នុងផ្ទាំងថ្មី (target=_blank)។"]),
      bo("showHost", false, ["Use the host as the link text.", "ប្រើ host ជាអត្ថបទតំណ។"]),
    ],
    s: [
      { input: "https://example.com/a?x=1&y=2\nhttps://other.test/" },
      { input: "https://a.test/\njavascript:alert(1)", layout: "paragraphs", rel: "nofollow", newTab: true, showHost: true },
    ],
    rel: ["url-list-to-markdown", "url-list-to-text", "url-list-to-json"],
    refs: ["whatwg-url", "rfc3986"],
    run: (o: Opts, text: string) => {
      const skipped: string[] = [];
      const rel = o.choice("rel", ["none", "noopener", "nofollow", "sponsored", "ugc"] as const, "noopener");
      const blank = o.bool("newTab");
      const relAttr = [...new Set([...(rel === "none" ? [] : [rel]), ...(blank ? ["noopener"] : [])])].join(" ");
      const anchors: string[] = [];
      for (const l of lines(text)) {
        const m = /^([a-z][a-z0-9+.-]*):/i.exec(l.replace(/[\t\n\r]/g, ""));
        if (!m || !["http", "https", "mailto", "tel", "ftp"].includes(m[1].toLowerCase())) {
          skipped.push(clip(l, 40));
          continue;
        }
        const text2 = o.bool("showHost") ? (parseWeb(l, false)?.hostname ?? l) : l;
        anchors.push(`<a href="${esc(l)}"${relAttr ? ` rel="${relAttr}"` : ""}${blank ? ' target="_blank"' : ""}>${esc(text2)}</a>`);
      }
      const layout = o.choice("layout", ["list", "paragraphs", "lines"] as const, "list");
      const html =
        layout === "list"
          ? `<ul>\n${anchors.map((a) => `  <li>${a}</li>`).join("\n")}\n</ul>`
          : layout === "paragraphs"
            ? anchors.map((a) => `<p>${a}</p>`).join("\n")
            : anchors.join("<br>\n");
      return out(html, "urls.html", { links: anchors.length, skipped: skipped.length ? skipped.join(" | ") : "none" }, "text/html");
    },
  }),
  "url-list-to-text": mk({
    kh: "កម្មវិធីបម្លែងបញ្ជី URL ទៅអត្ថបទ",
    ov: [
      "Rewrites a URL list as plain text with your choices: a separator (newline, comma, space, semicolon, pipe or tab), optional prefix and suffix, quotes, numbering and trimming, or the whole list on one line.",
      "សរសេរបញ្ជី URL ឡើងវិញជាអត្ថបទធម្មតាតាមជម្រើសរបស់អ្នក៖ សញ្ញាបំបែក (បន្ទាត់ថ្មី ក្បៀស ចន្លោះ semicolon pipe ឬ tab) បុព្វបទ និងបច្ច័យ សញ្ញាសម្រង់ លេខរៀង និងកាត់ ឬបញ្ជីទាំងមូលលើបន្ទាត់តែមួយ។",
    ],
    use: [
      "Use it to build values for SQL IN lists, command-line arguments or config files.",
      "ប្រើដើម្បីបង្កើតតម្លៃសម្រាប់បញ្ជី SQL IN អាគុយម៉ង់ command-line ឬឯកសារ config។",
    ],
    lim: [
      "Quoting wraps the values but does not escape quote characters inside them for any particular language; check the result before using it in SQL or a shell.",
      "សញ្ញាសម្រង់ព័ទ្ធតម្លៃ តែមិន escape តួអក្សរសម្រង់ខាងក្នុងសម្រាប់ភាសាណាមួយជាក់លាក់ទេ៖ សូមពិនិត្យលទ្ធផលមុនប្រើក្នុង SQL ឬ shell។",
    ],
    opts: [
      se("separator", ["newline", "comma", "space", "semicolon", "pipe", "tab"], "newline", [
        "Separator between URLs.",
        "សញ្ញាបំបែករវាង URL។",
      ]),
      se("quote", ["none", "double", "single", "backtick"], "none", ["Quote style around each URL.", "ស្ទីលសញ្ញាសម្រង់ជុំវិញ URL នីមួយៗ។"]),
      tx("prefix", "", ["Text before every URL.", "អត្ថបទមុន URL នីមួយៗ។"]),
      tx("suffix", "", ["Text after every URL.", "អត្ថបទក្រោយ URL នីមួយៗ។"]),
      bo("numbered", false, ["Prefix each URL with its number.", "ដាក់លេខរៀងមុន URL នីមួយៗ។"]),
    ],
    s: [
      { input: "https://a.test/1\nhttps://b.test/2\nhttps://c.test/3", separator: "comma", quote: "single" },
      { input: "https://a.test/1\nhttps://b.test/2", numbered: true, prefix: "- " },
    ],
    rel: ["url-list-to-json", "url-list-to-markdown", "url-list-to-html-links"],
    refs: REF,
    run: (o: Opts, text: string) => {
      const sep = { newline: "\n", comma: ",", space: " ", semicolon: ";", pipe: "|", tab: "\t" }[
        o.choice("separator", ["newline", "comma", "space", "semicolon", "pipe", "tab"] as const, "newline")
      ];
      const qc = { none: "", double: '"', single: "'", backtick: "`" }[
        o.choice("quote", ["none", "double", "single", "backtick"] as const, "none")
      ];
      const ls = lines(text);
      const res = ls.map(
        (l, i) => `${o.bool("numbered") ? `${i + 1}. ` : ""}${o.str("prefix", "") ?? ""}${qc}${l}${qc}${o.str("suffix", "") ?? ""}`,
      );
      return out(res.join(sep), "urls.txt", { items: ls.length });
    },
  }),
};
