/* URL Tools: UTM editing, comparison, bulk and platform builders, referral and tracking parameter cleaners. */
import type { Opts } from "../../shared/opts";
import { clip, fail, mk, readLines, se, ta, tally, tx, type Pair } from "../core/b-kit";
import { joinUrl, removeWhere, setParam, splitUrl, type SpaceStyle } from "../core/b-utm";
import { TRACKING_PARAMS, trackingInfo, type Vendor } from "../core/b-tracking";
import { out, type UrlTool } from "../core/spec";
import {
  L_UTM,
  REFS,
  applyUtm,
  field,
  lowerOpt,
  overwriteOpt,
  requireBase,
  requiredMissing,
  spaceOpt,
  utmFieldOpts,
  utmValues,
} from "./utm-common";

const CLEAN_LIMIT: Pair = [
  "Removal is by well-known parameter names, so a site that reuses a name for real content (for example a page id called cid or ref) can break when it is removed, and new tracking parameters appear all the time: review the 'removed' list. Redirect-based trackers and path-embedded tracking are not detected.",
  "ការលុបតាមឈ្មោះប៉ារ៉ាម៉ែត្រដែលស្គាល់ ដូច្នេះគេហទំព័រដែលប្រើឈ្មោះឡើងវិញសម្រាប់មាតិកាពិត (ឧទាហរណ៍ id ទំព័រឈ្មោះ cid ឬ ref) អាចខូចពេលលុប ហើយប៉ារ៉ាម៉ែត្រតាមដាននៅតែលេចចេញជានិច្ច៖ សូមពិនិត្យបញ្ជី 'removed'។ ការតាមដានតាម redirect និងបង្កប់ក្នុងផ្លូវមិនត្រូវបានរកឃើញទេ។",
];
const spaces = (o: Opts): SpaceStyle => o.choice("spaces", ["percent", "plus", "hyphen", "underscore"] as const, "hyphen") as SpaceStyle;
const kv = (text: string): [string, string][] =>
  text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
    .map((l) => {
      const i = l.indexOf("=");
      if (i < 1) return fail("bBadKeyValue", { line: clip(l, 40) });
      return [l.slice(0, i).trim(), l.slice(i + 1).trim()] as [string, string];
    });
const names = (s: string): string[] =>
  s
    .split(/[\n,]+/)
    .map((x) => x.trim())
    .filter(Boolean);
const matches = (n: string, list: string[]): boolean =>
  list.some((p) => (p.endsWith("*") ? n.toLowerCase().startsWith(p.slice(0, -1).toLowerCase()) : n.toLowerCase() === p.toLowerCase()));

function cleaner(vendors: readonly Vendor[] | null, keepOpt = true) {
  return async (o: Opts, text: string) => {
    const keep = names(o.str("keep", "") ?? "");
    const extra = names(o.str("alsoRemove", "") ?? "");
    const rows = readLines(text, false).map((l) => {
      const p = splitUrl(l);
      const removed = removeWhere(
        p,
        (n) =>
          !(keepOpt && matches(n, keep)) &&
          (matches(n, extra) || (trackingInfo(n) !== null && (!vendors || vendors.includes(trackingInfo(n)!.vendor)))),
      );
      return { before: l, after: joinUrl(p), removed };
    });
    const all = rows.flatMap((r) => r.removed);
    return out(rows.map((r) => r.after).join("\n"), "clean-urls.txt", {
      urls: rows.length,
      changed: rows.filter((r) => r.removed.length).length,
      removedParameters: all.length,
      removed:
        tally(all)
          .map((t) => `${t.value}x${t.count}`)
          .join(", ") || "none",
    });
  };
}
const cleanOpts = [
  tx("keep", "", [
    "Parameter names to keep even if they are tracking parameters (comma or line separated, * at the end matches a prefix).",
    "ឈ្មោះប៉ារ៉ាម៉ែត្រត្រូវរក្សា ទោះជាប៉ារ៉ាម៉ែត្រតាមដានក៏ដោយ (បំបែកដោយក្បៀស ឬបន្ទាត់ * ចុងត្រូវនឹងបុព្វបទ)។",
  ]),
  tx("alsoRemove", "", ["Extra parameter names to remove.", "ឈ្មោះប៉ារ៉ាម៉ែត្របន្ថែមត្រូវលុប។"]),
];

export const utmMoreTools: Record<string, UrlTool> = {
  "utm-parameter-editor": mk({
    kh: "កម្មវិធីកែប៉ារ៉ាម៉ែត្រ UTM",
    ov: [
      "Sets, renames and removes parameters on every URL in one pass: 'name=value' lines to set, 'old=new' lines to rename, and a list of names to delete; untouched parameters keep their exact spelling.",
      "កំណត់ ប្តូរឈ្មោះ និងលុបប៉ារ៉ាម៉ែត្រលើ URL នីមួយៗក្នុងលើកតែមួយ៖ បន្ទាត់ 'name=value' ដើម្បីកំណត់ 'old=new' ដើម្បីប្តូរឈ្មោះ និងបញ្ជីឈ្មោះដើម្បីលុប ចំណែកប៉ារ៉ាម៉ែត្រដែលមិនប៉ះពាល់រក្សាអក្ខរាវិរុទ្ធដើម។",
    ],
    use: [
      "Use it to fix a typo in a campaign name across hundreds of links or to move to a new naming scheme.",
      "ប្រើដើម្បីកែកំហុសអក្ខរាវិរុទ្ធឈ្មោះយុទ្ធនាការលើតំណរាប់រយ ឬប្តូរទៅគ្រោងដាក់ឈ្មោះថ្មី។",
    ],
    lim: L_UTM,
    opts: [
      ta("set", ["Parameters to set, one name=value per line.", "ប៉ារ៉ាម៉ែត្រត្រូវកំណត់ name=value មួយក្នុងមួយបន្ទាត់។"]),
      ta("rename", ["Parameters to rename, one old=new per line.", "ប៉ារ៉ាម៉ែត្រត្រូវប្តូរឈ្មោះ old=new មួយក្នុងមួយបន្ទាត់។"]),
      tx("remove", "", [
        "Names to delete (comma or line separated; * at the end matches a prefix).",
        "ឈ្មោះត្រូវលុប (បំបែកដោយក្បៀស ឬបន្ទាត់ * ចុងត្រូវនឹងបុព្វបទ)។",
      ]),
      spaceOpt,
    ],
    s: [
      { input: "https://example.com/?utm_source=news&utm_campaign=sprng", set: "utm_campaign=spring", remove: "utm_term" },
      { input: "https://example.com/?src=a&x=1", rename: "src=utm_source", set: "utm_medium=email" },
    ],
    rel: ["utm-parameter-remover", "utm-parameter-validator", "marketing-url-formatter"],
    refs: REFS,
    run: (o: Opts, text: string) => {
      const sets = kv(o.str("set", "") ?? "");
      const renames = kv(o.str("rename", "") ?? "");
      const drop = names(o.str("remove", "") ?? "");
      if (!sets.length && !renames.length && !drop.length) fail("bNeedEdit");
      const lines = readLines(text, false).map((l) => {
        const p = splitUrl(l);
        for (const [from, to] of renames)
          for (const s of p.segs)
            if (s.name === from)
              Object.assign(s, { name: to, raw: `${encodeURIComponent(to)}${s.hasEquals ? s.raw.slice(s.raw.indexOf("=")) : ""}` });
        removeWhere(p, (n) => matches(n, drop));
        for (const [k, v] of sets) setParam(p, k, v, spaces(o));
        return joinUrl(p);
      });
      return out(lines.join("\n"), "edited-urls.txt", { urls: lines.length });
    },
  }),
  "utm-parameter-remover": mk({
    kh: "កម្មវិធីលុបប៉ារ៉ាម៉ែត្រ UTM",
    ov: [
      "Removes utm_ parameters (all, or only the ones you list) from every URL and leaves every other parameter and the #fragment exactly as written.",
      "លុបប៉ារ៉ាម៉ែត្រ utm_ (ទាំងអស់ ឬតែអ្វីដែលអ្នករាយ) ពី URL នីមួយៗ ហើយទុកប៉ារ៉ាម៉ែត្រផ្សេងទៀត និង #fragment ដូចដែលបានសរសេរ។",
    ],
    use: ["Use it before sharing links, saving bookmarks or deduplicating URLs.", "ប្រើមុនចែករំលែកតំណ រក្សាទុកចំណាំ ឬលុប URL ស្ទួន។"],
    lim: [
      "Removes parameters by exact utm_ prefix only (UTM_SOURCE in capitals is not matched unless you list it). It does not touch click ids such as gclid or fbclid: use the tracking parameter cleaner for those.",
      "លុបប៉ារ៉ាម៉ែត្រតាមបុព្វបទ utm_ ពិតប្រាកដតែប៉ុណ្ណោះ (UTM_SOURCE អក្សរធំមិនត្រូវនឹងទេ លុះត្រាតែអ្នករាយវា)។ វាមិនប៉ះ click id ដូចជា gclid ឬ fbclid ទេ៖ សូមប្រើកម្មវិធីសម្អាតប៉ារ៉ាម៉ែត្រតាមដានសម្រាប់ទាំងនោះ។",
    ],
    opts: [
      tx("only", "", [
        "Remove only these utm names (comma or line separated). Empty removes every utm_ parameter.",
        "លុបតែឈ្មោះ utm ទាំងនេះ (បំបែកដោយក្បៀស ឬបន្ទាត់)។ ទទេលុបប៉ារ៉ាម៉ែត្រ utm_ ទាំងអស់។",
      ]),
      tx("keep", "", ["Names to keep (for example utm_source).", "ឈ្មោះត្រូវរក្សា (ឧ. utm_source)។"]),
    ],
    s: [
      { input: "https://example.com/p?id=7&utm_source=a&utm_medium=b#top" },
      { input: "https://x.test/?utm_source=a&utm_campaign=c&q=1", only: "utm_campaign" },
    ],
    rel: ["tracking-parameter-cleaner", "utm-parameter-extractor", "utm-parameter-editor"],
    refs: REFS,
    run: (o: Opts, text: string) => {
      const only = names(o.str("only", "") ?? "");
      const keep = names(o.str("keep", "") ?? "");
      const removedAll: string[] = [];
      const lines = readLines(text, false).map((l) => {
        const p = splitUrl(l);
        removedAll.push(...removeWhere(p, (n) => n.startsWith("utm_") && !matches(n, keep) && (only.length === 0 || matches(n, only))));
        return joinUrl(p);
      });
      return out(lines.join("\n"), "urls-without-utm.txt", { urls: lines.length, removedParameters: removedAll.length });
    },
  }),
  "utm-url-comparison": mk({
    kh: "កម្មវិធីប្រៀបធៀប URL UTM",
    ov: [
      "Compares two tagged URLs (first and second line, or the second in the box below): whether the page is the same, which parameters are added, removed or changed, and whether only the tracking differs.",
      "ប្រៀបធៀប URL មានស្លាកពីរ (បន្ទាត់ទីមួយ និងទីពីរ ឬទីពីរក្នុងប្រអប់ខាងក្រោម)៖ ថាទំព័រដូចគ្នាឬទេ ប៉ារ៉ាម៉ែត្រណាត្រូវបានបន្ថែម លុប ឬផ្លាស់ប្តូរ និងថាតែការតាមដានប៉ុណ្ណោះខុសគ្នា។",
    ],
    use: [
      "Use it to see exactly how two campaign links differ before merging reports.",
      "ប្រើដើម្បីមើលថាតំណយុទ្ធនាការពីរខុសគ្នាយ៉ាងណាមុនបញ្ចូលរបាយការណ៍។",
    ],
    lim: [
      "Compares the text of the two addresses (scheme and host case, default ports and trailing slash are normalized); it cannot tell whether the two pages show the same content.",
      "ប្រៀបធៀបអត្ថបទនៃអាសយដ្ឋានទាំងពីរ (អក្សរធំតូច scheme និង host ច្រកលំនាំដើម និង slash ចុងត្រូវធ្វើឱ្យទៅជាស្តង់ដារ) ហើយមិនអាចដឹងថាទំព័រទាំងពីរបង្ហាញមាតិកាដូចគ្នាទេ។",
    ],
    opts: [ta("other", ["The second URL (used when the box holds only one line).", "URL ទីពីរ (ប្រើពេលប្រអប់មានតែមួយបន្ទាត់)។"])],
    s: [
      { input: "https://example.com/p?utm_source=a&utm_medium=email&id=1\nhttps://example.com/p/?id=1&utm_source=b&utm_term=x" },
      { input: "https://example.com/p?id=1", other: "https://example.com/p?id=1&utm_source=a" },
    ],
    rel: ["utm-parameter-extractor", "duplicate-url-detector", "utm-parameter-editor"],
    refs: REFS,
    run: (o: Opts, text: string) => {
      const lines = readLines(text, false);
      const a = lines[0];
      const b = lines[1] ?? (o.str("other", "") ?? "").trim();
      if (!b) fail("bNeedTwoUrls");
      const norm = (u: string) => {
        const p = splitUrl(u);
        return {
          key: p.base
            .replace(/^(https?:\/\/)([^/]+)/i, (_m, s: string, h: string) => `${s.toLowerCase()}${h.toLowerCase()}`)
            .replace(/:(80|443)(?=\/|$)/, "")
            .replace(/\/+$/, ""),
          map: new Map(p.segs.map((s) => [s.name, s.value])),
          hash: p.hash,
        };
      };
      const x = norm(a);
      const y = norm(b);
      const added = [...y.map.keys()].filter((k) => !x.map.has(k));
      const removed = [...x.map.keys()].filter((k) => !y.map.has(k));
      const changed = [...x.map.keys()]
        .filter((k) => y.map.has(k) && x.map.get(k) !== y.map.get(k))
        .map((k) => ({ name: k, first: x.map.get(k), second: y.map.get(k) }));
      const nonUtm = [...added, ...removed, ...changed.map((c) => c.name)].filter((k) => !k.startsWith("utm_"));
      return {
        samePage: x.key === y.key,
        sameFragment: x.hash === y.hash,
        onlyTrackingDiffers: x.key === y.key && nonUtm.length === 0 && x.hash === y.hash,
        addedInSecond: added,
        removedInSecond: removed,
        changed,
        identical: x.key === y.key && !added.length && !removed.length && !changed.length && x.hash === y.hash,
      };
    },
  }),
  "bulk-utm-url-generator": mk({
    kh: "កម្មវិធីបង្កើត URL UTM ជាបណ្តុំ",
    ov: [
      "Builds tagged URLs from rows of a table (CSV or tab separated: url, source, medium, campaign, term, content, id), with defaults for empty cells, and outputs a list, CSV or JSON.",
      "បង្កើត URL មានស្លាកពីជួរនៃតារាង (CSV ឬបំបែកដោយ tab៖ url source medium campaign term content id) ដោយមានតម្លៃលំនាំដើមសម្រាប់ក្រឡាទទេ ហើយបញ្ចេញបញ្ជី CSV ឬ JSON។",
    ],
    use: ["Use it to turn a campaign spreadsheet into hundreds of tagged links.", "ប្រើដើម្បីបម្លែងសៀវភៅបញ្ជីយុទ្ធនាការទៅជាតំណមានស្លាករាប់រយ។"],
    lim: [
      "A first row starting with 'url' is a header and names the columns; without one they are read by position. Quoted CSV fields are supported, a cell with a line break is not. Up to 100,000 rows.",
      "ជួរទីមួយដែលផ្តើមដោយ 'url' ជាក្បាល ហើយកំណត់ឈ្មោះជួរឈរ បើគ្មានទេ ជួរឈរអានតាមទីតាំង។ ក្រឡា CSV ដែលមានសញ្ញាសម្រង់ត្រូវបានគាំទ្រ ក្រឡាដែលមានបន្ទាត់ថ្មីមិនគាំទ្រទេ។ រហូតដល់ ១០០,០០០ ជួរ។",
    ],
    opts: [
      field("source", "Default utm_source for empty cells.", "utm_source លំនាំដើមសម្រាប់ក្រឡាទទេ។"),
      field("medium", "Default utm_medium for empty cells.", "utm_medium លំនាំដើមសម្រាប់ក្រឡាទទេ។"),
      field("campaign", "Default utm_campaign for empty cells.", "utm_campaign លំនាំដើមសម្រាប់ក្រឡាទទេ។"),
      lowerOpt,
      spaceOpt,
      overwriteOpt,
      se("format", ["list", "csv", "json"], "list", ["Output format.", "ទម្រង់លទ្ធផល។"]),
    ],
    s: [
      {
        input:
          "url,source,medium,campaign,content\nhttps://example.com/a,newsletter,email,spring,hero\nhttps://example.com/b,facebook,social,spring,",
        medium: "social",
      },
      {
        input: "https://example.com/x\thttps://x.test\nhttps://example.com/y",
        source: "site",
        medium: "referral",
        campaign: "q3",
        format: "json",
      },
    ],
    rel: ["utm-url-builder", "utm-campaign-url-generator", "campaign-url-exporter"],
    refs: REFS,
    run: (o: Opts, text: string) => {
      const rows = readLines(text, false).map((l) => {
        const cells: string[] = [];
        if (l.includes("\t")) cells.push(...l.split("\t").map((c) => c.trim()));
        else {
          let cur = "";
          let inq = false;
          for (let i = 0; i < l.length; i += 1) {
            const c = l[i];
            if (c === '"') {
              if (inq && l[i + 1] === '"') {
                cur += '"';
                i += 1;
              } else inq = !inq;
            } else if (c === "," && !inq) {
              cells.push(cur.trim());
              cur = "";
            } else cur += c;
          }
          cells.push(cur.trim());
        }
        return cells;
      });
      const keys = ["source", "medium", "campaign", "term", "content", "id"];
      // A header row names the columns (utm_ prefix optional); without one they are read by position.
      let columns = keys.map((_, i) => i + 1);
      if (rows[0]?.[0]?.toLowerCase() === "url") {
        const header = rows.shift()!.map((h) => h.toLowerCase().replace(/^utm_/, ""));
        if (header.some((h) => keys.includes(h))) columns = keys.map((k) => header.indexOf(k));
      }
      if (!rows.length) fail("bEmptyInput");
      const def = utmValues(o, ["source", "medium", "campaign"]);
      const result = rows.map((c): Record<string, string> => {
        const vals: Record<string, string> = {};
        keys.forEach((k, i) => (vals[k] = c[columns[i]] || def[k] || ""));
        const r = applyUtm(requireBase(c[0] ?? ""), vals, o);
        return { url: r.url, ...vals };
      });
      const fmt = o.choice("format", ["list", "csv", "json"] as const, "list");
      const meta = { rows: result.length, missingRecommended: result.filter((r) => requiredMissing(r).length).length };
      if (fmt === "json") return out(JSON.stringify(result, null, 2), "bulk-utm.json", meta, "application/json");
      if (fmt === "csv")
        return out(
          [
            "url,source,medium,campaign,term,content,id",
            ...result.map((r) =>
              [r.url, r.source, r.medium, r.campaign, r.term, r.content, r.id]
                .map((v) => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v))
                .join(","),
            ),
          ].join("\n"),
          "bulk-utm.csv",
          meta,
          "text/csv",
        );
      return out(result.map((r) => r.url).join("\n"), "bulk-utm.txt", meta);
    },
  }),
  "campaign-tracking-url-generator": mk({
    kh: "កម្មវិធីបង្កើត URL តាមដានយុទ្ធនាការ",
    ov: [
      "Builds tracking URLs with any parameter naming scheme: choose the prefix (utm_, pk_, mtm_, or your own) and the names for source, medium and campaign, so the same tool works for Google Analytics, Matomo or an in-house tracker.",
      "បង្កើត URL តាមដានជាមួយគ្រោងដាក់ឈ្មោះប៉ារ៉ាម៉ែត្រណាមួយ៖ ជ្រើសបុព្វបទ (utm_ pk_ mtm_ ឬផ្ទាល់ខ្លួន) និងឈ្មោះសម្រាប់ source medium និង campaign ដូច្នេះឧបករណ៍តែមួយដំណើរការសម្រាប់ Google Analytics Matomo ឬកម្មវិធីតាមដានផ្ទៃក្នុង។",
    ],
    use: [
      "Use it when your analytics tool is not Google Analytics or uses custom campaign parameters.",
      "ប្រើពេលឧបករណ៍ analytics របស់អ្នកមិនមែន Google Analytics ឬប្រើប៉ារ៉ាម៉ែត្រយុទ្ធនាការផ្ទាល់ខ្លួន។",
    ],
    lim: [
      "The parameter names must match what your analytics tool reads (Matomo reads mtm_ and pk_, GA reads utm_); this tool cannot check your tracker's configuration.",
      "ឈ្មោះប៉ារ៉ាម៉ែត្រត្រូវត្រូវនឹងអ្វីដែលឧបករណ៍ analytics របស់អ្នកអាន (Matomo អាន mtm_ និង pk_ GA អាន utm_) ហើយឧបករណ៍នេះមិនអាចពិនិត្យការកំណត់រចនាសម្ព័ន្ធ tracker របស់អ្នកទេ។",
    ],
    opts: [
      tx("prefix", "utm_", ["Parameter prefix (utm_, mtm_, pk_ or empty).", "បុព្វបទប៉ារ៉ាម៉ែត្រ (utm_ mtm_ pk_ ឬទទេ)។"]),
      ...utmFieldOpts.slice(0, 5),
      tx("sourceName", "source", [
        "Name after the prefix for the source (for example source or src).",
        "ឈ្មោះក្រោយបុព្វបទសម្រាប់ source (ឧ. source ឬ src)។",
      ]),
      tx("mediumName", "medium", ["Name for the medium.", "ឈ្មោះសម្រាប់ medium។"]),
      tx("campaignName", "campaign", ["Name for the campaign.", "ឈ្មោះសម្រាប់ campaign។"]),
      lowerOpt,
      spaceOpt,
    ],
    s: [
      { input: "https://example.com/", source: "newsletter", medium: "email", campaign: "spring" },
      {
        input: "https://example.com/p",
        prefix: "mtm_",
        campaignName: "campaign",
        source: "x",
        medium: "social",
        campaign: "launch",
        term: "kw",
      },
    ],
    rel: ["utm-url-builder", "google-analytics-campaign-url-builder", "utm-parameter-generator"],
    refs: REFS,
    run: (o: Opts, text: string) => {
      const pre = o.str("prefix", "utm_") ?? "";
      const map: Record<string, string> = {
        source: o.str("sourceName", "source") ?? "source",
        medium: o.str("mediumName", "medium") ?? "medium",
        campaign: o.str("campaignName", "campaign") ?? "campaign",
        term: "term",
        content: "content",
      };
      const lines = readLines(text, false).map((l) => {
        const p = splitUrl(requireBase(l));
        for (const k of ["source", "medium", "campaign", "term", "content"]) {
          const v = (o.str(k, "") ?? "").trim();
          if (v) setParam(p, `${pre}${map[k]}`, o.bool("lowercase", true) ? v.toLowerCase() : v, spaces(o));
        }
        return joinUrl(p);
      });
      return out(lines.join("\n"), "tracking-urls.txt", { urls: lines.length });
    },
  }),
  "google-analytics-campaign-url-builder": mk({
    kh: "កម្មវិធីបង្កើត URL យុទ្ធនាការ Google Analytics",
    ov: [
      "Builds Google Analytics 4 campaign URLs with utm_source, utm_medium, utm_campaign (required) and utm_id, utm_term, utm_content, utm_source_platform, utm_creative_format and utm_marketing_tactic, and refuses to build when a required field is empty.",
      "បង្កើត URL យុទ្ធនាការ Google Analytics 4 ជាមួយ utm_source utm_medium utm_campaign (ចាំបាច់) និង utm_id utm_term utm_content utm_source_platform utm_creative_format និង utm_marketing_tactic ហើយបដិសេធមិនបង្កើតពេលវាលចាំបាច់ទទេ។",
    ],
    use: ["Use it to follow the GA4 manual tagging rules for campaign links.", "ប្រើដើម្បីអនុវត្តច្បាប់ដាក់ស្លាកដោយដៃរបស់ GA4 សម្រាប់តំណយុទ្ធនាការ។"],
    lim: [
      "Follows the documented GA4 campaign parameters; how reports group the traffic depends on your property's channel definitions. Use auto-tagging (gclid) for Google Ads instead of manual tags.",
      "អនុវត្តតាមប៉ារ៉ាម៉ែត្រយុទ្ធនាការ GA4 ដែលបានចងក្រងឯកសារ៖ របៀបរបាយការណ៍ដាក់ក្រុមចរាចរណ៍អាស្រ័យលើនិយមន័យឆានែលរបស់ property។ ប្រើ auto-tagging (gclid) សម្រាប់ Google Ads ជំនួសស្លាកដោយដៃ។",
    ],
    opts: [
      ...utmFieldOpts,
      field("source_platform", "utm_source_platform (optional).", "utm_source_platform (ជាជម្រើស)។"),
      field("creative_format", "utm_creative_format (optional).", "utm_creative_format (ជាជម្រើស)។"),
      field("marketing_tactic", "utm_marketing_tactic (optional).", "utm_marketing_tactic (ជាជម្រើស)។"),
      lowerOpt,
      spaceOpt,
      overwriteOpt,
    ],
    s: [
      { input: "https://example.com/offer", source: "newsletter", medium: "email", campaign: "summer_sale", id: "c-2025-06" },
      {
        input: "https://example.com/",
        source: "linkedin",
        medium: "paid-social",
        campaign: "b2b",
        source_platform: "linkedin",
        creative_format: "carousel",
        marketing_tactic: "prospecting",
      },
    ],
    rel: ["utm-url-builder", "utm-parameter-validator", "social-media-campaign-url-builder"],
    refs: ["ga-utm", "rfc3986"],
    run: (o: Opts, text: string) => {
      const vals = utmValues(o, [
        "source",
        "medium",
        "campaign",
        "term",
        "content",
        "id",
        "source_platform",
        "creative_format",
        "marketing_tactic",
      ]);
      const miss = requiredMissing(vals);
      if (miss.length) fail("bRequiredFields", { fields: miss.map((m) => `utm_${m}`).join(", ") });
      const lines = readLines(text, false).map((l) => applyUtm(requireBase(l), vals, o).url);
      return out(lines.join("\n"), "ga4-campaign-urls.txt", { urls: lines.length });
    },
  }),
};

// ------------------------------------------------------------------------------------------------- platform builders
const NETWORKS: Record<string, string> = {
  facebook: "facebook",
  instagram: "instagram",
  linkedin: "linkedin",
  x: "x",
  twitter: "twitter",
  tiktok: "tiktok",
  youtube: "youtube",
  pinterest: "pinterest",
  reddit: "reddit",
  whatsapp: "whatsapp",
  telegram: "telegram",
  snapchat: "snapchat",
  threads: "threads",
  other: "",
};

Object.assign(utmMoreTools, {
  "social-media-campaign-url-builder": mk({
    kh: "កម្មវិធីបង្កើត URL យុទ្ធនាការបណ្តាញសង្គម",
    ov: [
      "Builds campaign URLs for social posts: pick the network (Facebook, Instagram, LinkedIn, X, TikTok, YouTube and more) to set utm_source, choose organic or paid to set utm_medium, and add the campaign and post variant.",
      "បង្កើត URL យុទ្ធនាការសម្រាប់ប្រកាសបណ្តាញសង្គម៖ ជ្រើសបណ្តាញ (Facebook Instagram LinkedIn X TikTok YouTube ជាដើម) ដើម្បីកំណត់ utm_source ជ្រើសធម្មជាតិ ឬបង់ប្រាក់ដើម្បីកំណត់ utm_medium ហើយបន្ថែមយុទ្ធនាការ និងវ៉ារ្យ៉ង់ប្រកាស។",
    ],
    use: [
      "Use it so every social channel gets consistent source and medium names.",
      "ប្រើដើម្បីឱ្យឆានែលសង្គមនីមួយៗមានឈ្មោះ source និង medium ស៊ីសង្វាក់គ្នា។",
    ],
    lim: [
      `${L_UTM[0]} Networks also add their own tracking (fbclid, igshid) when links are clicked.`,
      `${L_UTM[1]} បណ្តាញក៏បន្ថែមការតាមដានរបស់ខ្លួន (fbclid igshid) ពេលចុចតំណដែរ។`,
    ],
    opts: [
      se("network", Object.keys(NETWORKS), "facebook", ["Social network (sets utm_source).", "បណ្តាញសង្គម (កំណត់ utm_source)។"]),
      field("customSource", "Source name when network is 'other'.", "ឈ្មោះ source ពេលបណ្តាញជា 'other'។"),
      se("kind", ["organic", "paid"], "organic", [
        "organic uses medium social, paid uses paid-social.",
        "organic ប្រើ medium social ចំណែក paid ប្រើ paid-social។",
      ]),
      field("campaign", "utm_campaign.", "utm_campaign។"),
      field("content", "utm_content: post or ad variant.", "utm_content៖ វ៉ារ្យ៉ង់ប្រកាស ឬការផ្សាយ។"),
      lowerOpt,
      spaceOpt,
      overwriteOpt,
    ],
    s: [
      { input: "https://example.com/blog/post", network: "linkedin", campaign: "thought-leadership", content: "post-3" },
      { input: "https://example.com/", network: "tiktok", kind: "paid", campaign: "launch" },
    ],
    rel: ["utm-url-builder", "google-analytics-campaign-url-builder", "utm-campaign-url-generator"],
    refs: REFS,
    run: (o: Opts, text: string) => {
      const net = o.choice("network", Object.keys(NETWORKS) as [string], "facebook");
      const source = net === "other" ? (o.str("customSource", "") ?? "") : NETWORKS[net];
      if (!source) fail("bNeedValue");
      const vals = {
        source,
        medium: o.choice("kind", ["organic", "paid"] as const, "organic") === "paid" ? "paid-social" : "social",
        campaign: o.str("campaign", "") ?? "",
        content: o.str("content", "") ?? "",
      };
      if (!vals.campaign) fail("bRequiredFields", { fields: "utm_campaign" });
      return out(
        readLines(text, false)
          .map((l) => applyUtm(requireBase(l), vals, o).url)
          .join("\n"),
        "social-campaign-urls.txt",
      );
    },
  }),
  "email-campaign-url-builder": mk({
    kh: "កម្មវិធីបង្កើត URL យុទ្ធនាការអ៊ីមែល",
    ov: [
      "Builds tagged links for e-mail: utm_medium=email, the newsletter or sender as source, the campaign, and the position of the link (header, button, footer) as content so click maps are readable.",
      "បង្កើតតំណមានស្លាកសម្រាប់អ៊ីមែល៖ utm_medium=email ព្រឹត្តិបត្រ ឬអ្នកផ្ញើជា source យុទ្ធនាការ និងទីតាំងតំណ (header ប៊ូតុង footer) ជា content ដើម្បីឱ្យផែនទីចុចអាចអាន។",
    ],
    use: [
      "Use it for newsletters and automated e-mail flows before importing links into your e-mail tool.",
      "ប្រើសម្រាប់ព្រឹត្តិបត្រ និងលំហូរអ៊ីមែលស្វ័យប្រវត្តិ មុននាំចូលតំណទៅឧបករណ៍អ៊ីមែលរបស់អ្នក។",
    ],
    lim: [
      `${L_UTM[0]} Many e-mail tools add their own tracking redirects, and mail clients may block or rewrite links; test the final e-mail.`,
      `${L_UTM[1]} ឧបករណ៍អ៊ីមែលច្រើនបន្ថែម redirect តាមដានរបស់ខ្លួន ហើយកម្មវិធីអ៊ីមែលអាចរារាំង ឬសរសេរតំណឡើងវិញ៖ សូមសាកល្បងអ៊ីមែលចុងក្រោយ។`,
    ],
    opts: [
      field("source", "Newsletter or sender name (utm_source).", "ឈ្មោះព្រឹត្តិបត្រ ឬអ្នកផ្ញើ (utm_source)។", "newsletter"),
      field("campaign", "utm_campaign.", "utm_campaign។"),
      field("content", "Link position or variant (utm_content).", "ទីតាំងតំណ ឬវ៉ារ្យ៉ង់ (utm_content)។"),
      field("id", "utm_id (optional).", "utm_id (ជាជម្រើស)។"),
      lowerOpt,
      spaceOpt,
      overwriteOpt,
    ],
    s: [
      { input: "https://example.com/offer", campaign: "June Newsletter", content: "hero-button" },
      { input: "https://example.com/a\nhttps://example.com/b", source: "welcome-flow", campaign: "onboarding", content: "step-2" },
    ],
    rel: ["utm-url-builder", "google-analytics-campaign-url-builder", "utm-parameter-validator"],
    refs: REFS,
    run: (o: Opts, text: string) => {
      const vals = {
        source: o.str("source", "newsletter") ?? "",
        medium: "email",
        campaign: o.str("campaign", "") ?? "",
        content: o.str("content", "") ?? "",
        id: o.str("id", "") ?? "",
      };
      if (!vals.campaign) fail("bRequiredFields", { fields: "utm_campaign" });
      return out(
        readLines(text, false)
          .map((l) => applyUtm(requireBase(l), vals, o).url)
          .join("\n"),
        "email-campaign-urls.txt",
      );
    },
  }),
  "affiliate-link-builder": mk({
    kh: "កម្មវិធីបង្កើតតំណសហការី",
    ov: [
      "Adds your affiliate or partner id (and optional sub id) to product URLs using the parameter name you choose (the Amazon Associates 'tag' preset or any custom name) and can output ready HTML anchors with rel=\"sponsored nofollow noopener\".",
      "បន្ថែមលេខសម្គាល់សហការី ឬដៃគូរបស់អ្នក (និង sub id ជាជម្រើស) ទៅ URL ផលិតផលដោយប្រើឈ្មោះប៉ារ៉ាម៉ែត្រដែលអ្នកជ្រើស (គំរូ 'tag' របស់ Amazon Associates ឬឈ្មោះផ្ទាល់ខ្លួន) ហើយអាចបញ្ចេញ anchor HTML រួចជាមួយ rel=\"sponsored nofollow noopener\"។",
    ],
    use: [
      "Use it to tag many product links with one affiliate id and mark them as sponsored for search engines.",
      "ប្រើដើម្បីដាក់ស្លាកតំណផលិតផលច្រើនជាមួយលេខសម្គាល់សហការីតែមួយ និងសម្គាល់ជាឧបត្ថម្ភសម្រាប់ម៉ាស៊ីនស្វែងរក។",
    ],
    lim: [
      "Each affiliate programme defines its own parameter names and rules, which this tool does not know or verify: use the name from your programme's documentation. It does not create an account or check that the id is valid. Affiliate links must be disclosed to readers (FTC and similar rules).",
      "កម្មវិធីសហការីនីមួយៗកំណត់ឈ្មោះប៉ារ៉ាម៉ែត្រ និងច្បាប់ផ្ទាល់ខ្លួន ដែលឧបករណ៍នេះមិនដឹង ឬផ្ទៀងផ្ទាត់៖ សូមប្រើឈ្មោះពីឯកសារកម្មវិធីរបស់អ្នក។ វាមិនបង្កើតគណនី ឬពិនិត្យថាលេខសម្គាល់ត្រឹមត្រូវទេ។ តំណសហការីត្រូវតែបង្ហាញដល់អ្នកអាន (ច្បាប់ FTC និងស្រដៀងគ្នា)។",
    ],
    opts: [
      se("preset", ["custom", "amazon-tag"], "custom", [
        "amazon-tag uses the parameter name 'tag'; custom uses the name below.",
        "amazon-tag ប្រើឈ្មោះប៉ារ៉ាម៉ែត្រ 'tag' ចំណែក custom ប្រើឈ្មោះខាងក្រោម។",
      ]),
      tx("param", "ref", ["Parameter name for the affiliate id (custom preset).", "ឈ្មោះប៉ារ៉ាម៉ែត្រសម្រាប់លេខសម្គាល់សហការី (គំរូ custom)។"]),
      tx("affiliateId", "", ["Your affiliate or partner id.", "លេខសម្គាល់សហការី ឬដៃគូរបស់អ្នក។"]),
      tx("subParam", "", ["Optional parameter name for a sub id (empty to skip).", "ឈ្មោះប៉ារ៉ាម៉ែត្រ sub id ជាជម្រើស (ទទេដើម្បីរំលង)។"]),
      tx("subId", "", ["Optional sub id value (for example the post name).", "តម្លៃ sub id ជាជម្រើស (ឧ. ឈ្មោះប្រកាស)។"]),
      se("format", ["url", "html"], "url", [
        'url prints links; html prints anchors with rel="sponsored nofollow noopener".',
        'url បោះពុម្ពតំណ ចំណែក html បោះពុម្ព anchor ជាមួយ rel="sponsored nofollow noopener"។',
      ]),
    ],
    s: [
      { input: "https://shop.example.com/item/123", affiliateId: "myid-20", param: "aff_id" },
      {
        input: "https://www.amazon.com/dp/B000000000",
        preset: "amazon-tag",
        affiliateId: "mysite-20",
        subParam: "ascsubtag",
        subId: "post-7",
        format: "html",
      },
    ],
    rel: ["referral-link-generator", "utm-url-builder", "tracking-parameter-detector"],
    refs: ["rfc3986", "whatwg-url"],
    run: (o: Opts, text: string) => {
      const id = (o.str("affiliateId", "") ?? "").trim();
      if (!id) fail("bNeedValue");
      const param =
        o.choice("preset", ["custom", "amazon-tag"] as const, "custom") === "amazon-tag" ? "tag" : (o.str("param", "ref") ?? "ref");
      const sub = (o.str("subParam", "") ?? "").trim();
      const lines = readLines(text, false).map((l) => {
        const p = splitUrl(requireBase(l));
        setParam(p, param, id);
        if (sub && o.str("subId", "")) setParam(p, sub, o.str("subId", "") ?? "");
        return joinUrl(p);
      });
      const html = o.choice("format", ["url", "html"] as const, "url") === "html";
      return out(
        html
          ? lines
              .map(
                (u) =>
                  `<a href="${u.replace(/&/g, "&amp;").replace(/"/g, "&quot;")}" rel="sponsored nofollow noopener" target="_blank">${u.replace(/&/g, "&amp;").replace(/</g, "&lt;").slice(0, 60)}</a>`,
              )
              .join("\n")
          : lines.join("\n"),
        html ? "affiliate-links.html" : "affiliate-links.txt",
        { links: lines.length },
        html ? "text/html" : "text/plain",
      );
    },
  }),
  "referral-link-generator": mk({
    kh: "កម្មវិធីបង្កើតតំណណែនាំ",
    ov: [
      "Adds a referral code to a landing URL (parameter name of your choice) and, with a list of codes, produces one link per person or partner.",
      "បន្ថែមកូដណែនាំទៅ URL ទំព័រចុះចត (ឈ្មោះប៉ារ៉ាម៉ែត្រតាមជម្រើស) ហើយជាមួយបញ្ជីកូដ បង្កើតតំណមួយសម្រាប់មនុស្ស ឬដៃគូម្នាក់ៗ។",
    ],
    use: ["Use it for invite, friend-referral and partner programmes.", "ប្រើសម្រាប់កម្មវិធីអញ្ជើញ ណែនាំមិត្ត និងដៃគូ។"],
    lim: [
      "Generates links only: codes are not issued, checked for uniqueness or tied to a user by this tool, and a code in a URL can be copied by anyone, so do not use it as a secret.",
      "បង្កើតតែតំណ៖ កូដមិនត្រូវបានចេញ ពិនិត្យភាពប្លែក ឬភ្ជាប់ជាមួយអ្នកប្រើដោយឧបករណ៍នេះទេ ហើយកូដក្នុង URL អាចត្រូវចម្លងដោយអ្នកណាក៏បាន ដូច្នេះកុំប្រើជាសម្ងាត់។",
    ],
    opts: [
      tx("param", "ref", ["Referral parameter name (ref, referral_code, invite).", "ឈ្មោះប៉ារ៉ាម៉ែត្រណែនាំ (ref referral_code invite)។"]),
      ta("codes", ["Referral codes, one per line.", "កូដណែនាំ មួយក្នុងមួយបន្ទាត់។"]),
    ],
    s: [
      { input: "https://example.com/signup", codes: "anna\nbob" },
      { input: "https://example.com/join?plan=pro", param: "invite", codes: "ABC123" },
    ],
    rel: ["referral-parameter-extractor", "affiliate-link-builder", "utm-url-builder"],
    refs: ["rfc3986", "whatwg-url"],
    run: (o: Opts, text: string) => {
      const codes = (o.str("codes", "") ?? "")
        .split(/\r?\n/)
        .map((s) => s.trim())
        .filter(Boolean);
      if (!codes.length) fail("bNeedCodes");
      const param = o.str("param", "ref") ?? "ref";
      const rows = readLines(text, false).flatMap((l) =>
        codes.map((c) => {
          const p = splitUrl(requireBase(l));
          setParam(p, param, c);
          return joinUrl(p);
        }),
      );
      return out(rows.join("\n"), "referral-links.txt", { links: rows.length });
    },
  }),
  "referral-parameter-extractor": mk({
    kh: "កម្មវិធីស្រង់ប៉ារ៉ាម៉ែត្រណែនាំ",
    ov: [
      "Finds referral and affiliate parameters (ref, referrer, referral_code, aff, affiliate, partner, invite, via, sponsor and more, or your own names) in each URL and counts the codes.",
      "រកប៉ារ៉ាម៉ែត្រណែនាំ និងសហការី (ref referrer referral_code aff affiliate partner invite via sponsor ជាដើម ឬឈ្មោះផ្ទាល់ខ្លួន) ក្នុង URL នីមួយៗ ហើយរាប់កូដ។",
    ],
    use: [
      "Use it to see which partners send traffic in a list of landing URLs or log lines.",
      "ប្រើដើម្បីមើលថាដៃគូណាបញ្ជូនចរាចរណ៍ក្នុងបញ្ជី URL ទំព័រចុះចត ឬបន្ទាត់កំណត់ហេតុ។",
    ],
    lim: [
      "Matches by parameter name, so a parameter named ref that means something else (a git ref, for instance) is reported too; extra names can be added. Codes are shown as written because they are meant to be public identifiers.",
      "ផ្គូផ្គងតាមឈ្មោះប៉ារ៉ាម៉ែត្រ ដូច្នេះប៉ារ៉ាម៉ែត្រឈ្មោះ ref ដែលមានន័យផ្សេង (ឧ. git ref) ក៏ត្រូវបានរាយការណ៍ដែរ៖ អាចបន្ថែមឈ្មោះបន្ថែម។ កូដបង្ហាញដូចសរសេរព្រោះវាជាអត្តសញ្ញាណសាធារណៈ។",
    ],
    opts: [tx("extraNames", "", ["Extra parameter names to treat as referral parameters.", "ឈ្មោះប៉ារ៉ាម៉ែត្របន្ថែមដែលចាត់ជាប៉ារ៉ាម៉ែត្រណែនាំ។"])],
    s: [
      { input: "https://example.com/signup?ref=anna&utm_source=x\nhttps://example.com/?partner=acme&aff_id=77" },
      { input: "https://example.com/?friend=bob", extraNames: "friend" },
    ],
    rel: ["referral-link-generator", "affiliate-link-builder", "utm-parameter-extractor"],
    refs: ["rfc3986", "whatwg-url"],
    run: (o: Opts, text: string) => {
      const known = [
        "ref",
        "referrer",
        "referral",
        "referral_code",
        "referralcode",
        "ref_code",
        "refcode",
        "refid",
        "ref_id",
        "aff",
        "aff_id",
        "affid",
        "affiliate",
        "affiliate_id",
        "partner",
        "partner_id",
        "invite",
        "invite_code",
        "via",
        "sponsor",
        "source_id",
        "tag",
        ...names(o.str("extraNames", "") ?? "").map((x) => x.toLowerCase()),
      ];
      const rows = readLines(text, false).map((l) => ({
        url: clip(l, 160),
        referral: Object.fromEntries(
          splitUrl(l)
            .segs.filter((s) => known.includes(s.name.toLowerCase()))
            .map((s) => [s.name, s.value]),
        ),
      }));
      const codes = rows.flatMap((r) => Object.values(r.referral));
      return {
        urls: rows.length,
        withReferral: rows.filter((r) => Object.keys(r.referral).length).length,
        topCodes: tally(codes).slice(0, 50),
        results: rows.slice(0, 5000),
      };
    },
  }),
  "tracking-parameter-detector": mk({
    kh: "កម្មវិធីរកឃើញប៉ារ៉ាម៉ែត្រតាមដាន",
    ov: [
      "Detects known tracking parameters in each URL (Google, Facebook and Instagram, Microsoft, Mailchimp, HubSpot, TikTok, X and more), names the vendor and purpose, and counts them across the list.",
      "រកប៉ារ៉ាម៉ែត្រតាមដានដែលស្គាល់ក្នុង URL នីមួយៗ (Google Facebook និង Instagram Microsoft Mailchimp HubSpot TikTok X ជាដើម) ដាក់ឈ្មោះអ្នកលក់ និងគោលបំណង ហើយរាប់ក្នុងបញ្ជី។",
    ],
    use: ["Use it to see how much tracking a link carries before you share or log it.", "ប្រើដើម្បីមើលថាតំណផ្ទុកការតាមដានប៉ុន្មានមុនចែករំលែក ឬកត់ត្រា។"],
    lim: [
      `The list is curated from public documentation and is not complete. ${CLEAN_LIMIT[0].split(". ")[0]}.`,
      `បញ្ជីត្រូវបានជ្រើសរើសពីឯកសារសាធារណៈ ហើយមិនពេញលេញទេ។ ${CLEAN_LIMIT[1].split("។ ")[0]}។`,
    ],
    s: [
      { input: "https://example.com/p?id=3&utm_source=a&fbclid=IwAR1&gclid=Cj0K&mc_cid=ab" },
      { input: "https://example.com/?msclkid=1\nhttps://example.com/clean" },
    ],
    rel: ["tracking-parameter-cleaner", "utm-parameter-extractor", "url-sensitive-parameter-detector"],
    refs: ["ga-utm", "rfc3986"],
    run: (_o: Opts, text: string) => {
      const rows = readLines(text, false).map((l) => {
        const found = splitUrl(l)
          .segs.map((s) => ({ s, i: trackingInfo(s.name) }))
          .filter((x) => x.i);
        return {
          url: clip(l, 160),
          trackingParameters: found.map((x) => ({ name: x.s.name, vendor: x.i!.vendor, purpose: x.i!.note })),
          count: found.length,
        };
      });
      return {
        urls: rows.length,
        withTracking: rows.filter((r) => r.count).length,
        byVendor: tally(rows.flatMap((r) => r.trackingParameters.map((t) => t.vendor))),
        byParameter: tally(rows.flatMap((r) => r.trackingParameters.map((t) => t.name))),
        knownParameters: TRACKING_PARAMS.length,
        results: rows.slice(0, 5000),
      };
    },
  }),
  "tracking-parameter-cleaner": mk({
    kh: "កម្មវិធីសម្អាតប៉ារ៉ាម៉ែត្រតាមដាន",
    ov: [
      "Removes all known tracking parameters (utm_, gclid, fbclid, msclkid, mc_cid, _hsenc and more) from every URL, keeps everything else as written, and reports what was removed.",
      "លុបប៉ារ៉ាម៉ែត្រតាមដានដែលស្គាល់ទាំងអស់ (utm_ gclid fbclid msclkid mc_cid _hsenc ជាដើម) ពី URL នីមួយៗ រក្សាអ្វីៗផ្សេងដូចសរសេរ ហើយរាយការណ៍អ្វីដែលបានលុប។",
    ],
    use: ["Use it before sharing, bookmarking or deduplicating links.", "ប្រើមុនចែករំលែក ចំណាំ ឬលុបតំណស្ទួន។"],
    lim: CLEAN_LIMIT,
    opts: cleanOpts,
    s: [
      { input: "https://example.com/p?id=3&utm_source=a&fbclid=IwAR1&gclid=Cj0K#top" },
      { input: "https://example.com/?ref=x&cid=9&utm_campaign=c", keep: "cid", alsoRemove: "ref" },
    ],
    rel: ["tracking-parameter-detector", "utm-parameter-remover", "bulk-url-parameter-remover"],
    refs: ["ga-utm", "rfc3986"],
    run: cleaner(null),
  }),
  "facebook-tracking-parameter-remover": mk({
    kh: "កម្មវិធីលុបប៉ារ៉ាម៉ែត្រតាមដាន Facebook",
    ov: [
      "Removes Facebook, Instagram and Meta tracking parameters (fbclid, fb_action_ids, fb_source, igshid, igsh, mibextid and similar) and leaves the rest untouched.",
      "លុបប៉ារ៉ាម៉ែត្រតាមដាន Facebook Instagram និង Meta (fbclid fb_action_ids fb_source igshid igsh mibextid និងស្រដៀងគ្នា) ហើយទុកអ្វីៗផ្សេងមិនប៉ះ។",
    ],
    use: ["Use it to clean links copied from Facebook or Instagram.", "ប្រើដើម្បីសម្អាតតំណដែលចម្លងពី Facebook ឬ Instagram។"],
    lim: CLEAN_LIMIT,
    opts: cleanOpts,
    s: [
      { input: "https://example.com/a?fbclid=IwAR0abc&id=5" },
      { input: "https://example.com/?igsh=MWx&mibextid=xyz&utm_source=ig", keep: "utm_source" },
    ],
    rel: ["tracking-parameter-cleaner", "google-tracking-parameter-remover", "microsoft-tracking-parameter-remover"],
    refs: ["ga-utm", "rfc3986"],
    run: cleaner(["facebook"]),
  }),
  "google-tracking-parameter-remover": mk({
    kh: "កម្មវិធីលុបប៉ារ៉ាម៉ែត្រតាមដាន Google",
    ov: [
      "Removes Google tracking parameters (utm_, gclid, gclsrc, dclid, gbraid, wbraid, gad_source, _ga, _gl, srsltid) and leaves the rest untouched.",
      "លុបប៉ារ៉ាម៉ែត្រតាមដាន Google (utm_ gclid gclsrc dclid gbraid wbraid gad_source _ga _gl srsltid) ហើយទុកអ្វីៗផ្សេងមិនប៉ះ។",
    ],
    use: [
      "Use it to clean links copied from ads, Google Search or Analytics-tagged campaigns.",
      "ប្រើដើម្បីសម្អាតតំណដែលចម្លងពីការផ្សាយ Google Search ឬយុទ្ធនាការដែលមានស្លាក Analytics។",
    ],
    lim: [
      `${CLEAN_LIMIT[0]} The utm_ prefix is treated as Google here, although other tools read it too.`,
      `${CLEAN_LIMIT[1]} បុព្វបទ utm_ ត្រូវបានចាត់ជា Google នៅទីនេះ ទោះជាឧបករណ៍ផ្សេងក៏អានវាដែរ។`,
    ],
    opts: cleanOpts,
    s: [
      { input: "https://example.com/a?gclid=Cj0&utm_source=g&page=2" },
      { input: "https://example.com/?_ga=2.1&_gl=1*abc&q=shoes", keep: "q" },
    ],
    rel: ["tracking-parameter-cleaner", "facebook-tracking-parameter-remover", "microsoft-tracking-parameter-remover"],
    refs: ["ga-utm", "rfc3986"],
    run: cleaner(["google", "utm"]),
  }),
  "microsoft-tracking-parameter-remover": mk({
    kh: "កម្មវិធីលុបប៉ារ៉ាម៉ែត្រតាមដាន Microsoft",
    ov: [
      "Removes Microsoft Advertising tracking (msclkid) and leaves every other parameter untouched.",
      "លុបការតាមដាន Microsoft Advertising (msclkid) ហើយទុកប៉ារ៉ាម៉ែត្រផ្សេងទាំងអស់មិនប៉ះ។",
    ],
    use: [
      "Use it to clean links that came from Bing ads or Microsoft Edge shopping.",
      "ប្រើដើម្បីសម្អាតតំណដែលមកពីការផ្សាយ Bing ឬ Microsoft Edge shopping។",
    ],
    lim: [
      `${CLEAN_LIMIT[0]} Only msclkid is a documented Microsoft click id here; other Microsoft products add their own parameters that are not listed.`,
      `${CLEAN_LIMIT[1]} នៅទីនេះមានតែ msclkid ជា click id Microsoft ដែលមានឯកសារ៖ ផលិតផល Microsoft ផ្សេងបន្ថែមប៉ារ៉ាម៉ែត្ររបស់ខ្លួនដែលមិនបានរាយ។`,
    ],
    opts: cleanOpts,
    s: [
      { input: "https://example.com/a?msclkid=abc123&id=2" },
      { input: "https://example.com/?q=1&msclkid=zz\nhttps://example.com/other", alsoRemove: "q" },
    ],
    rel: ["tracking-parameter-cleaner", "google-tracking-parameter-remover", "facebook-tracking-parameter-remover"],
    refs: ["ga-utm", "rfc3986"],
    run: cleaner(["microsoft"]),
  }),
  "marketing-url-formatter": mk({
    kh: "កម្មវិធីធ្វើទម្រង់ URL ទីផ្សារ",
    ov: [
      "Normalizes marketing URLs: puts utm_ parameters first in the standard order, lowercases their names and values, converts spaces to a single style, drops empty and duplicate tags and trims whitespace, leaving other parameters as they are.",
      "ធ្វើ URL ទីផ្សារឱ្យទៅជាស្តង់ដារ៖ ដាក់ប៉ារ៉ាម៉ែត្រ utm_ មុនតាមលំដាប់ស្តង់ដារ ធ្វើឈ្មោះ និងតម្លៃជាអក្សរតូច បម្លែងចន្លោះទៅជាស្ទីលតែមួយ លុបស្លាកទទេ និងស្ទួន និងកាត់ចន្លោះ ហើយទុកប៉ារ៉ាម៉ែត្រផ្សេងដូចដើម។",
    ],
    use: [
      "Use it to clean a messy campaign spreadsheet so reports group correctly.",
      "ប្រើដើម្បីសម្អាតសៀវភៅបញ្ជីយុទ្ធនាការរញ៉េរញ៉ៃ ដើម្បីឱ្យរបាយការណ៍ដាក់ក្រុមត្រឹមត្រូវ។",
    ],
    lim: [
      "Changes only utm_ parameters; whether lowercasing is right depends on your analytics naming (some teams keep case). The first value of a repeated tag is kept.",
      "ផ្លាស់ប្តូរតែប៉ារ៉ាម៉ែត្រ utm_ ប៉ុណ្ណោះ៖ ថាអក្សរតូចត្រឹមត្រូវឬអត់អាស្រ័យលើការដាក់ឈ្មោះ analytics របស់អ្នក (ក្រុមខ្លះរក្សាអក្សរធំតូច)។ តម្លៃទីមួយនៃស្លាកដដែលត្រូវបានរក្សា។",
    ],
    opts: [lowerOpt, spaceOpt],
    s: [
      { input: "https://example.com/p?id=1&UTM_Source=News&utm_medium=Email&utm_campaign=Spring Sale&utm_term=&utm_source=dup" },
      { input: "https://example.com/?utm_content=A B&utm_campaign=x", spaces: "underscore" },
    ],
    rel: ["utm-parameter-validator", "utm-parameter-editor", "utm-url-builder"],
    refs: REFS,
    run: (o: Opts, text: string) => {
      const order = [
        "utm_source",
        "utm_medium",
        "utm_campaign",
        "utm_id",
        "utm_term",
        "utm_content",
        "utm_source_platform",
        "utm_creative_format",
        "utm_marketing_tactic",
      ];
      const lines = readLines(text, false).map((l) => {
        const p = splitUrl(l);
        const utm = new Map<string, string>();
        for (const s of p.segs) {
          const n = s.name.trim().toLowerCase();
          if (!n.startsWith("utm_") || !s.value.trim() || utm.has(n)) continue;
          utm.set(n, s.value.trim());
        }
        p.segs = p.segs.filter((s) => !s.name.trim().toLowerCase().startsWith("utm_"));
        const q = { ...p, segs: [...p.segs] };
        const sorted = [...utm.entries()].sort(
          (a, b) => ((order.indexOf(a[0]) + 100) % 100) - ((order.indexOf(b[0]) + 100) % 100) || (a[0] < b[0] ? -1 : 1),
        );
        const tmp = splitUrl("x://p");
        for (const [k, v] of sorted) setParam(tmp, k, o.bool("lowercase", true) ? v.toLowerCase() : v, spaces(o));
        q.segs = [...tmp.segs, ...q.segs];
        return joinUrl(q);
      });
      return out(lines.join("\n"), "formatted-urls.txt", { urls: lines.length });
    },
  }),
  "campaign-url-exporter": mk({
    kh: "កម្មវិធីនាំចេញ URL យុទ្ធនាការ",
    ov: [
      "Exports a list of tagged URLs as a table with one column per UTM parameter (CSV, TSV, JSON, Markdown or HTML), plus the clean landing URL, ready for a campaign sheet or report.",
      "នាំចេញបញ្ជី URL មានស្លាកជាតារាងមួយជួរឈរក្នុងមួយប៉ារ៉ាម៉ែត្រ UTM (CSV TSV JSON Markdown ឬ HTML) បូកនឹង URL ទំព័រចុះចតស្អាត រួចរាល់សម្រាប់សៀវភៅបញ្ជី ឬរបាយការណ៍យុទ្ធនាការ។",
    ],
    use: ["Use it to document live campaign links or hand them to another team.", "ប្រើដើម្បីចងក្រងឯកសារតំណយុទ្ធនាការផ្ទាល់ ឬប្រគល់ឱ្យក្រុមផ្សេង។"],
    lim: [
      "Exports what is in the URLs; it does not know budgets, dates or owners. Values that start with = + - or @ are prefixed with an apostrophe in CSV and TSV so spreadsheets do not run them as formulas.",
      "នាំចេញអ្វីដែលមានក្នុង URL៖ វាមិនដឹងថវិកា កាលបរិច្ឆេទ ឬម្ចាស់ទេ។ តម្លៃដែលចាប់ផ្តើមដោយ = + - ឬ @ ត្រូវបានបន្ថែមសញ្ញា apostrophe ក្នុង CSV និង TSV ដើម្បីកុំឱ្យសៀវភៅបញ្ជីដំណើរការជារូបមន្ត។",
    ],
    opts: [se("format", ["csv", "tsv", "json", "markdown", "html"], "csv", ["Output format.", "ទម្រង់លទ្ធផល។"])],
    s: [
      {
        input:
          "https://example.com/a?utm_source=news&utm_medium=email&utm_campaign=spring\nhttps://example.com/b?utm_source=fb&utm_medium=social&utm_campaign=spring&utm_content=v2",
      },
      { input: "https://example.com/a?utm_source=news&utm_medium=email", format: "markdown" },
    ],
    rel: ["utm-parameter-extractor", "bulk-utm-url-generator", "url-list-to-csv"],
    refs: ["ga-utm", "rfc3986"],
    run: (o: Opts, text: string) => {
      const cols = ["utm_source", "utm_medium", "utm_campaign", "utm_id", "utm_term", "utm_content"];
      const rows = readLines(text, false).map((l) => {
        const p = splitUrl(l);
        const r: Record<string, string> = {
          landing_url: joinUrl({ ...p, segs: p.segs.filter((s) => !s.name.startsWith("utm_")) }),
          tagged_url: l,
        };
        for (const c of cols) r[c] = p.segs.find((s) => s.name === c)?.value ?? "";
        return r;
      });
      const head = ["landing_url", ...cols, "tagged_url"];
      const safe = (v: string) => (/^[=+\-@\t\r]/.test(v) ? `'${v}` : v);
      const fmt = o.choice("format", ["csv", "tsv", "json", "markdown", "html"] as const, "csv");
      const meta = { rows: rows.length };
      if (fmt === "json") return out(JSON.stringify(rows, null, 2), "campaign-urls.json", meta, "application/json");
      if (fmt === "markdown")
        return out(
          [
            `| ${head.join(" | ")} |`,
            `| ${head.map(() => "---").join(" | ")} |`,
            ...rows.map((r) => `| ${head.map((h) => r[h].replace(/\|/g, "\\|")).join(" | ")} |`),
          ].join("\n"),
          "campaign-urls.md",
          meta,
          "text/markdown",
        );
      if (fmt === "html") {
        const e = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
        return out(
          `<table>\n<thead><tr>${head.map((h) => `<th>${h}</th>`).join("")}</tr></thead>\n<tbody>\n${rows.map((r) => `<tr>${head.map((h) => `<td>${e(r[h])}</td>`).join("")}</tr>`).join("\n")}\n</tbody>\n</table>`,
          "campaign-urls.html",
          meta,
          "text/html",
        );
      }
      const sep = fmt === "tsv" ? "\t" : ",";
      const cell = (v: string) =>
        fmt === "csv" && /[",\n]/.test(safe(v)) ? `"${safe(v).replace(/"/g, '""')}"` : safe(v).replace(/[\t\r\n]/g, " ");
      return out(
        [head.join(sep), ...rows.map((r) => head.map((h) => cell(r[h])).join(sep))].join("\n"),
        `campaign-urls.${fmt}`,
        meta,
        fmt === "csv" ? "text/csv" : "text/tab-separated-values",
      );
    },
  }),
});
