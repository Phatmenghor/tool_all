/* URL Tools: URL migration mapping and redirect rule generators. Output is configuration text for you to review: nothing is deployed or tested against a server. */
import type { Opts } from "../../shared/opts";
import { bo, clip, fail, mk, readLines, se, tx, parseWeb, type Pair } from "../core/b-kit";
import { slugify } from "../core/b-slug";
import { out, type UrlTool } from "../core/spec";

const MAP_LIMIT: Pair = [
  "Produces a proposed mapping from address rules; it cannot know whether the new page exists or has equivalent content, so review every row (especially pages with no counterpart) before deploying and test the redirects on a staging server.",
  "បង្កើតការផ្គូផ្គងដែលបានស្នើពីច្បាប់អាសយដ្ឋាន៖ វាមិនអាចដឹងថាទំព័រថ្មីមានឬមានមាតិកាស្មើគ្នាទេ ដូច្នេះត្រូវពិនិត្យគ្រប់ជួរ (ជាពិសេសទំព័រដែលគ្មានគូ) មុនដាក់ ហើយសាកល្បង redirect លើម៉ាស៊ីនមេសាកល្បង។",
];

const q = (s: string) => (/[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);

function mappingProblems(pairs: { from: string; to: string }[]): string[] {
  const problems: string[] = [];
  const bySource = new Map<string, string[]>();
  for (const p of pairs) bySource.set(p.from, [...(bySource.get(p.from) ?? []), p.to]);
  for (const [f, t] of bySource)
    if (new Set(t).size > 1) problems.push(`source ${clip(f, 80)} maps to ${new Set(t).size} different targets`);
  const byTarget = new Map<string, number>();
  for (const p of pairs) byTarget.set(p.to, (byTarget.get(p.to) ?? 0) + 1);
  const many = [...byTarget.entries()].filter(([, n]) => n > 5);
  for (const [t, n] of many.slice(0, 10)) problems.push(`${n} sources point to ${clip(t, 80)} (many-to-one: check this is intended)`);
  const sources = new Set(pairs.map((p) => p.from));
  for (const p of pairs) {
    if (p.from === p.to) problems.push(`loop: ${clip(p.from, 80)} redirects to itself`);
    else if (sources.has(p.to)) problems.push(`chain: ${clip(p.from, 60)} -> ${clip(p.to, 60)} which is itself redirected`);
  }
  return problems.slice(0, 200);
}

const pathOf = (raw: string): string => {
  const u = parseWeb(raw, true);
  return u ? `${u.pathname}${u.search}` : raw;
};

export const seoMapTools: Record<string, UrlTool> = {
  "url-migration-mapping-generator": mk({
    kh: "កម្មវិធីបង្កើតការផ្គូផ្គង URL សម្រាប់ការផ្លាស់ប្តូរ",
    ov: [
      "Maps old URLs to new ones with rules (new host, path prefix replacement, lowercase, slugify, strip extension and index files, trailing slash, drop query) and outputs CSV or JSON, flagging duplicates, loops, chains and unchanged rows.",
      "ផ្គូផ្គង URL ចាស់ទៅថ្មីតាមច្បាប់ (host ថ្មី ជំនួសបុព្វបទផ្លូវ អក្សរតូច slugify លុបផ្នែកបន្ថែម និង index ស្លាសចុង លុប query) ហើយបញ្ចេញ CSV ឬ JSON ដោយចង្អុលស្ទួន loop chain និងជួរមិនផ្លាស់ប្តូរ។",
    ],
    use: [
      "Use it to draft the redirect map for a site move, replatform or URL restructure.",
      "ប្រើដើម្បីព្រាងផែនទី redirect សម្រាប់ការផ្លាស់ប្តូរគេហទំព័រ ការប្តូរវេទិកា ឬការរៀបចំ URL ឡើងវិញ។",
    ],
    lim: MAP_LIMIT,
    opts: [
      tx("newHost", "", [
        "New origin, for example https://www.example.org (empty keeps the old host).",
        "ប្រភពថ្មី ឧ. https://www.example.org (ទទេរក្សា host ចាស់)។",
      ]),
      tx("fromPrefix", "", ["Old path prefix to replace (for example /blog/2020/).", "បុព្វបទផ្លូវចាស់ត្រូវជំនួស (ឧ. /blog/2020/)។"]),
      tx("toPrefix", "", ["New path prefix.", "បុព្វបទផ្លូវថ្មី។"]),
      bo("lowercase", true, ["Lowercase the new path.", "ធ្វើផ្លូវថ្មីជាអក្សរតូច។"]),
      bo("slugify", false, [
        "Rewrite each path segment as a clean slug (underscores and spaces become hyphens).",
        "សរសេរផ្នែកផ្លូវនីមួយៗជា slug ស្អាត (underscore និងចន្លោះក្លាយជាសញ្ញាសហសម្ព័ន្ធ)។",
      ]),
      bo("stripExtension", true, ["Remove .html, .htm, .php, .asp, .aspx, .jsp.", "លុប .html .htm .php .asp .aspx .jsp។"]),
      bo("dropQuery", false, ["Remove the query string from the new URL.", "លុប query string ពី URL ថ្មី។"]),
      se("trailingSlash", ["keep", "add", "remove"], "keep", ["Trailing slash style of new paths.", "ស្ទីល slash ចុងនៃផ្លូវថ្មី។"]),
      se("format", ["csv", "json"], "csv", ["Output format.", "ទម្រង់លទ្ធផល។"]),
    ],
    s: [
      {
        input: "https://old.example.com/Blog_Posts/My_First_Post.html\nhttps://old.example.com/about.php?lang=en",
        newHost: "https://www.example.org",
        fromPrefix: "/Blog_Posts/",
        toPrefix: "/blog/",
        slugify: true,
      },
      { input: "/products/Item_1.aspx\n/products/Item_1.aspx\n/index.html", format: "json", trailingSlash: "add" },
    ],
    rel: ["seo-redirect-mapping-generator", "duplicate-url-detector", "url-list-comparison"],
    refs: ["google-url-structure", "rfc3986", "mdn-redirections"],
    run: (o: Opts, text: string) => {
      const host = (o.str("newHost", "") ?? "").replace(/\/+$/, "");
      const from = o.str("fromPrefix", "") ?? "";
      const to = o.str("toPrefix", "") ?? "";
      const pairs = readLines(text, false).map((line) => {
        const u = parseWeb(line, true);
        let path = u ? u.pathname : pathOf(line);
        let query = u && !o.bool("dropQuery") ? u.search : "";
        if (from && path.startsWith(from)) path = to + path.slice(from.length);
        if (o.bool("stripExtension", true))
          path = path.replace(/\/index\.(html?|php|aspx?|jsp)$/i, "/").replace(/\.(html?|php|aspx?|jsp)$/i, "");
        if (o.bool("slugify"))
          path = path
            .split("/")
            .map((s) =>
              s
                ? slugify(decodeURIComponent(s.replace(/%(?![0-9a-f]{2})/gi, "%25")), {
                    separator: "-",
                    lowercase: o.bool("lowercase", true),
                    maxLength: 0,
                    removeStopwords: false,
                    keepUnicode: false,
                    transliterate: true,
                  })
                : s,
            )
            .join("/");
        else if (o.bool("lowercase", true)) path = path.toLowerCase();
        const ts = o.choice("trailingSlash", ["keep", "add", "remove"] as const, "keep");
        if (ts === "remove" && path.length > 1) path = path.replace(/\/+$/, "");
        if (ts === "add" && !path.endsWith("/") && !/\.[a-z0-9]{2,5}$/i.test(path)) path += "/";
        if (!path.startsWith("/")) path = `/${path}`;
        if (!u && query === "") query = "";
        return { from: line, to: `${host || (u ? u.origin : "")}${path}${query}` };
      });
      const unchanged = pairs.filter((p) => p.from === p.to).length;
      const problems = mappingProblems(pairs.map((p) => ({ from: p.from, to: p.to })));
      const meta = { rows: pairs.length, unchanged, problems: problems.length };
      if (o.choice("format", ["csv", "json"] as const, "csv") === "json")
        return out(JSON.stringify({ mappings: pairs, problems }, null, 2), "url-migration-map.json", meta, "application/json");
      return out(
        ["old_url,new_url,note", ...pairs.map((p) => [p.from, p.to, p.from === p.to ? "unchanged" : ""].map(q).join(","))].join("\n"),
        "url-migration-map.csv",
        meta,
        "text/csv",
      );
    },
  }),
  "seo-redirect-mapping-generator": mk({
    kh: "កម្មវិធីបង្កើតការផ្គូផ្គង redirect សម្រាប់ SEO",
    ov: [
      "Turns 'old new' pairs into redirect rules for nginx, Apache (.htaccess), Netlify _redirects, IIS web.config or CSV with 301, 302, 307 or 308, escaping paths safely and reporting loops, chains and conflicting duplicates.",
      "បម្លែងគូ 'ចាស់ ថ្មី' ទៅជាច្បាប់ redirect សម្រាប់ nginx Apache (.htaccess) Netlify _redirects IIS web.config ឬ CSV ជាមួយ 301 302 307 ឬ 308 ដោយ escape ផ្លូវដោយសុវត្ថិភាព និងរាយការណ៍ loop chain និងស្ទួនដែលប្រឆាំងគ្នា។",
    ],
    use: [
      "Use it to turn a spreadsheet of moved pages into server configuration.",
      "ប្រើដើម្បីបម្លែងសៀវភៅបញ្ជីទំព័រដែលបានផ្លាស់ទៅជាការកំណត់រចនាសម្ព័ន្ធម៉ាស៊ីនមេ។",
    ],
    lim: [
      "Generates plain exact-path redirects (no regular expressions) so special characters cannot change the rule meaning; paths containing spaces, quotes, braces or semicolons are percent-encoded or rejected. The rules are not tested against a server: use 301/308 only when the move is permanent, and test before deploying.",
      "បង្កើត redirect ផ្លូវពិតប្រាកដធម្មតា (គ្មាន regular expression) ដូច្នេះតួអក្សរពិសេសមិនអាចផ្លាស់ប្តូរអត្ថន័យច្បាប់ទេ៖ ផ្លូវដែលមានចន្លោះ សញ្ញាសម្រង់ ដង្កៀប ឬ semicolon ត្រូវ percent-encode ឬបដិសេធ។ ច្បាប់មិនត្រូវបានសាកល្បងលើម៉ាស៊ីនមេទេ៖ ប្រើ 301/308 តែពេលការផ្លាស់ប្តូរជាអចិន្ត្រៃយ៍ ហើយសាកល្បងមុនដាក់។",
    ],
    opts: [
      se("target", ["nginx", "apache", "netlify", "iis", "csv"], "nginx", ["Output format.", "ទម្រង់លទ្ធផល។"]),
      se("status", ["301", "302", "307", "308"], "301", ["HTTP status code of the redirects.", "កូដស្ថានភាព HTTP នៃ redirect។"]),
    ],
    s: [
      { input: "/old-page /new-page\n/blog/a.html https://example.com/blog/a\n/x /y\n/y /z" },
      { input: "/a, /b\n/c -> /d", target: "apache", status: "308" },
    ],
    rel: ["url-migration-mapping-generator", "duplicate-url-detector", "url-list-to-csv"],
    refs: ["mdn-redirections", "rfc9110", "rfc3986"],
    run: (o: Opts, text: string) => {
      const target = o.choice("target", ["nginx", "apache", "netlify", "iis", "csv"] as const, "nginx");
      const code = o.choice("status", ["301", "302", "307", "308"] as const, "301");
      const pairs = readLines(text, false).map((l) => {
        const m = /^(\S+?)(?:\s*(?:,|->|=>|\t|\s)\s*)(\S+)$/.exec(l);
        if (!m) return fail("bBadPair", { line: clip(l, 60) });
        const enc = (s: string) =>
          /^https?:\/\//i.test(s)
            ? new URL(s).href
            : (s.startsWith("/") ? s : `/${s}`).replace(/[^\w\-./~%!$&'()*+,;=:@?#[\]]/g, (c) => encodeURIComponent(c));
        return { from: enc(m[1]), to: enc(m[2]) };
      });
      const bad = pairs.find((p) => /^https?:/i.test(p.from));
      if (bad) fail("bBadPair", { line: clip(bad.from, 60) });
      const problems = mappingProblems(pairs);
      const seen = new Set<string>();
      const uniq = pairs.filter((p) => (seen.has(p.from) ? false : (seen.add(p.from), true)));
      const safe = (s: string) => /^[\w\-./~%:@=,+!*()?&#]*$/.test(s) && !/["'\s;{}\\]/.test(s);
      const ok = uniq.filter((p) => safe(p.from) && safe(p.to));
      const rejected = uniq.length - ok.length;
      let body: string;
      if (target === "nginx") body = ok.map((p) => `location = ${p.from.split("?")[0]} { return ${code} ${p.to}; }`).join("\n");
      else if (target === "apache") body = ok.map((p) => `Redirect ${code} ${p.from.split("?")[0]} ${p.to}`).join("\n");
      else if (target === "netlify") body = ok.map((p) => `${p.from} ${p.to} ${code}`).join("\n");
      else if (target === "iis")
        body = `<rewrite>\n  <rules>\n${ok
          .map(
            (p, i) =>
              `    <rule name="redirect-${i + 1}" stopProcessing="true">\n      <match url="^${p.from
                .replace(/^\//, "")
                .split("?")[0]
                .replace(
                  /[.*+?^${}()|[\]\\]/g,
                  "\\$&",
                )}$" />\n      <action type="Redirect" url="${p.to.replace(/&/g, "&amp;")}" redirectType="${{ "301": "Permanent", "302": "Found", "307": "Temporary", "308": "Permanent" }[code]}" />\n    </rule>`,
          )
          .join("\n")}\n  </rules>\n</rewrite>`;
      else body = ["source,target,status", ...ok.map((p) => [p.from, p.to, code].map(q).join(","))].join("\n");
      return out(body, `redirects.${target === "csv" ? "csv" : target === "iis" ? "config" : "conf"}`, {
        rules: ok.length,
        rejectedUnsafe: rejected,
        duplicatesDropped: pairs.length - uniq.length,
        problems: problems.length ? problems.join("; ") : "none",
      });
    },
  }),
};
