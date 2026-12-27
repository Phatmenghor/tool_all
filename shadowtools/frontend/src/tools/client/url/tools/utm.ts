/* URL Tools: UTM and campaign URL builders, parameter tools and tracking parameter cleaners. */
import type { Opts } from "../../shared/opts";
import { bo, clip, fail, mk, perLine, readLines, ta, tally } from "../core/b-kit";
import { splitUrl, joinUrl } from "../core/b-utm";
import { UTM_KEYS } from "../core/b-tracking";
import { out, type UrlTool } from "../core/spec";
import { utmMoreTools } from "./utm-more";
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

const builderRun =
  (keys?: string[], fixed: Record<string, string> = {}) =>
  (o: Opts, text: string) => {
    const vals = { ...utmValues(o, keys), ...fixed };
    const missing = requiredMissing(vals);
    const urls = readLines(text, false).map((l) => applyUtm(requireBase(l), vals, o));
    return out(urls.map((u) => u.url).join("\n"), "campaign-urls.txt", {
      urls: urls.length,
      missingRecommended: missing.length ? missing.map((m) => `utm_${m}`).join(", ") : "none",
      notes: [...new Set(urls.flatMap((u) => u.notes))].join("; ") || "none",
    });
  };

export const utmTools: Record<string, UrlTool> = {
  "utm-url-builder": mk({
    kh: "កម្មវិធីបង្កើត URL UTM",
    ov: [
      "Adds utm_source, utm_medium, utm_campaign, utm_term, utm_content and utm_id to each URL, keeping existing parameters and the #fragment, lowercasing values and writing spaces as you choose.",
      "បន្ថែម utm_source utm_medium utm_campaign utm_term utm_content និង utm_id ទៅ URL នីមួយៗ ដោយរក្សាប៉ារ៉ាម៉ែត្រដែលមានស្រាប់ និង #fragment ធ្វើតម្លៃអក្សរតូច និងសរសេរចន្លោះតាមដែលអ្នកជ្រើស។",
    ],
    use: [
      "Use it to tag links for newsletters, ads and social posts so analytics can attribute the visits.",
      "ប្រើដើម្បីដាក់ស្លាកតំណសម្រាប់ព្រឹត្តិបត្រ ការផ្សាយពាណិជ្ជកម្ម និងប្រកាសបណ្តាញសង្គម ដើម្បីឱ្យ analytics ផ្តល់ទិន្នន័យការចូលមើល។",
    ],
    lim: L_UTM,
    opts: [...utmFieldOpts, lowerOpt, spaceOpt, overwriteOpt],
    s: [
      {
        input: "https://example.com/landing?ref=1#pricing",
        source: "newsletter",
        medium: "email",
        campaign: "Spring Sale",
        content: "header-link",
      },
      {
        input: "example.com/shop\nhttps://example.com/blog",
        source: "google",
        medium: "cpc",
        campaign: "brand",
        term: "running shoes",
        spaces: "plus",
      },
    ],
    rel: ["utm-parameter-generator", "google-analytics-campaign-url-builder", "bulk-utm-url-generator", "utm-parameter-validator"],
    refs: REFS,
    run: builderRun(),
  }),
  "utm-campaign-url-generator": mk({
    kh: "កម្មវិធីបង្កើត URL យុទ្ធនាការ UTM",
    ov: [
      "Creates one tagged URL for every channel in a list (source and medium pairs) for the same campaign, so one landing page gets all its campaign links at once.",
      "បង្កើត URL ដែលមានស្លាកមួយសម្រាប់ឆានែលនីមួយៗក្នុងបញ្ជី (គូ source និង medium) សម្រាប់យុទ្ធនាការដូចគ្នា ដូច្នេះទំព័រចុះចតមួយទទួលបានតំណយុទ្ធនាការទាំងអស់ក្នុងពេលតែមួយ។",
    ],
    use: [
      "Use it at campaign launch to produce the full set of links for each channel.",
      "ប្រើពេលចាប់ផ្តើមយុទ្ធនាការ ដើម្បីបង្កើតសំណុំតំណពេញលេញសម្រាប់ឆានែលនីមួយៗ។",
    ],
    lim: L_UTM,
    opts: [
      ta("channels", [
        "One channel per line as source:medium (for example newsletter:email).",
        "ឆានែលមួយក្នុងមួយបន្ទាត់ជា source:medium (ឧ. newsletter:email)។",
      ]),
      field("campaign", "utm_campaign shared by all links.", "utm_campaign ដែលតំណទាំងអស់ចែករំលែក។"),
      field("content", "utm_content shared by all links (optional).", "utm_content ដែលតំណទាំងអស់ចែករំលែក (ជាជម្រើស)។"),
      lowerOpt,
      spaceOpt,
      overwriteOpt,
    ],
    s: [
      { input: "https://example.com/launch", channels: "newsletter:email\nfacebook:social\ngoogle:cpc", campaign: "Product Launch" },
      { input: "https://example.com/a\nhttps://example.com/b", channels: "linkedin:social", campaign: "q3", content: "cta" },
    ],
    rel: ["utm-url-builder", "bulk-utm-url-generator", "social-media-campaign-url-builder"],
    refs: REFS,
    run: (o: Opts, text: string) => {
      const channels = (o.str("channels", "") ?? "")
        .split(/\r?\n/)
        .map((s) => s.trim())
        .filter(Boolean)
        .map((c) => {
          const [source, medium] = c.split(":").map((x) => x.trim());
          if (!source || !medium) fail("bBadChannel", { line: clip(c, 40) });
          return { source, medium };
        });
      if (!channels.length) fail("bNeedChannels");
      const rows = readLines(text, false).flatMap((l) =>
        channels.map((c) => ({
          channel: `${c.source}:${c.medium}`,
          url: applyUtm(
            requireBase(l),
            { source: c.source, medium: c.medium, campaign: o.str("campaign", "") ?? "", content: o.str("content", "") ?? "" },
            o,
          ).url,
        })),
      );
      return out(rows.map((r) => r.url).join("\n"), "campaign-urls.txt", { urls: rows.length, channels: channels.length });
    },
  }),
  "utm-parameter-generator": mk({
    kh: "កម្មវិធីបង្កើតប៉ារ៉ាម៉ែត្រ UTM",
    input: false,
    ov: [
      "Builds just the UTM query string (utm_source=...&utm_medium=...) ready to append to any link, with the same lowercase and space rules.",
      "បង្កើតតែ query string UTM (utm_source=...&utm_medium=...) រួចរាល់ដើម្បីបន្ថែមទៅតំណណាមួយ ជាមួយច្បាប់អក្សរតូច និងចន្លោះដូចគ្នា។",
    ],
    use: [
      "Use it when the link is built elsewhere (a CMS, an ad platform template) and you only need the parameters.",
      "ប្រើពេលតំណត្រូវបានបង្កើតកន្លែងផ្សេង (CMS ឬគំរូវេទិកាផ្សាយពាណិជ្ជកម្ម) ហើយអ្នកត្រូវការតែប៉ារ៉ាម៉ែត្រ។",
    ],
    lim: L_UTM,
    opts: [...utmFieldOpts, lowerOpt, spaceOpt],
    s: [
      { source: "newsletter", medium: "email", campaign: "Spring Sale" },
      { source: "x", medium: "social", campaign: "launch", term: "new product", content: "a/b test", spaces: "percent", lowercase: false },
    ],
    rel: ["utm-url-builder", "utm-parameter-validator", "utm-parameter-extractor"],
    refs: REFS,
    run: (o: Opts) => {
      const r = applyUtm("x://p", utmValues(o), o);
      const q = r.url.slice(r.url.indexOf("?") + 1);
      if (!r.url.includes("?")) fail("bNeedValue");
      return out(q, "utm-parameters.txt", {
        parameters: q.split("&").length,
        missingRecommended:
          requiredMissing(utmValues(o))
            .map((m) => `utm_${m}`)
            .join(", ") || "none",
      });
    },
  }),
  "utm-parameter-extractor": mk({
    kh: "កម្មវិធីស្រង់ប៉ារ៉ាម៉ែត្រ UTM",
    ov: [
      "Reads every URL and lists its utm_ parameters (source, medium, campaign, term, content, id and others), the other parameters and the clean URL without them, with a count of each campaign across the list.",
      "អានរាល់ URL ហើយរាយប៉ារ៉ាម៉ែត្រ utm_ (source medium campaign term content id និងផ្សេងទៀត) ប៉ារ៉ាម៉ែត្រផ្សេង និង URL ស្អាតដែលគ្មានវា ជាមួយចំនួននៃយុទ្ធនាការនីមួយៗក្នុងបញ្ជី។",
    ],
    use: ["Use it to audit tagged links from a spreadsheet, an email or a crawl.", "ប្រើដើម្បីត្រួតពិនិត្យតំណដែលមានស្លាកពីសៀវភៅបញ្ជី អ៊ីមែល ឬ crawl។"],
    lim: [
      "Reads parameter text as written: percent-encoding and + are decoded, parameter names are matched exactly (UTM_Source is reported but not treated as utm_source), and values are never changed.",
      "អានអត្ថបទប៉ារ៉ាម៉ែត្រដូចសរសេរ៖ percent-encoding និង + ត្រូវបានឌិកូដ ឈ្មោះប៉ារ៉ាម៉ែត្រត្រូវគ្នាពិតប្រាកដ (UTM_Source ត្រូវរាយការណ៍ តែមិនចាត់ជា utm_source) ហើយតម្លៃមិនដែលត្រូវបានផ្លាស់ប្តូរទេ។",
    ],
    s: [
      { input: "https://example.com/a?utm_source=news&utm_medium=email&utm_campaign=spring&id=7#top" },
      { input: "https://x.test/?utm_source=a&utm_campaign=c1\nhttps://x.test/p?utm_campaign=c1&UTM_Medium=Social" },
    ],
    rel: ["utm-parameter-validator", "utm-parameter-remover", "campaign-url-exporter"],
    refs: REFS,
    run: (_o: Opts, text: string) => {
      const rows = readLines(text, false).map((l) => {
        const p = splitUrl(l);
        const utm: Record<string, string> = {};
        const other: Record<string, string> = {};
        const wrongCase: string[] = [];
        for (const s of p.segs) {
          if (s.name.startsWith("utm_")) utm[s.name] = s.value;
          else if (/^utm_/i.test(s.name)) wrongCase.push(s.name);
          else other[s.name] = s.value;
        }
        const clean = { ...p, segs: p.segs.filter((s) => !s.name.startsWith("utm_")) };
        return { url: clip(l, 200), utm, otherParameters: other, wrongCaseNames: wrongCase, cleanUrl: joinUrl(clean) };
      });
      return {
        urls: rows.length,
        tagged: rows.filter((r) => Object.keys(r.utm).length).length,
        campaigns: tally(rows.map((r) => r.utm.utm_campaign ?? "(none)")),
        sources: tally(rows.map((r) => r.utm.utm_source ?? "(none)")),
        results: rows.slice(0, 5000),
      };
    },
  }),
  "utm-parameter-validator": mk({
    kh: "កម្មវិធីផ្ទៀងផ្ទាត់ប៉ារ៉ាម៉ែត្រ UTM",
    ov: [
      "Checks UTM tags: the required source, medium and campaign, empty or repeated parameters, wrong-case names, uppercase and space or special characters in values, very long values, e-mail addresses in values and mediums outside the GA4 default channel names.",
      "ពិនិត្យស្លាក UTM៖ source medium និង campaign ចាំបាច់ ប៉ារ៉ាម៉ែត្រទទេ ឬដដែល ឈ្មោះអក្សរធំតូចខុស អក្សរធំ និងចន្លោះ ឬតួអក្សរពិសេសក្នុងតម្លៃ តម្លៃវែងពេក អាសយដ្ឋានអ៊ីមែលក្នុងតម្លៃ និង medium ក្រៅឈ្មោះឆានែលលំនាំដើម GA4។",
    ],
    use: ["Use it as a QA gate before links go into campaigns.", "ប្រើជាច្រកត្រួតពិនិត្យគុណភាពមុនតំណចូលក្នុងយុទ្ធនាការ។"],
    lim: [
      "The medium check uses the common GA4 default channel group names and is advisory: custom mediums are allowed but may land in 'Unassigned' unless you define a channel rule. Nothing is looked up online.",
      "ការពិនិត្យ medium ប្រើឈ្មោះក្រុមឆានែលលំនាំដើម GA4 ទូទៅ ហើយជាការណែនាំ៖ medium ផ្ទាល់ខ្លួនត្រូវបានអនុញ្ញាត តែអាចចូល 'Unassigned' លុះត្រាតែអ្នកកំណត់ក្បួនឆានែល។ គ្មានអ្វីត្រូវបានស្វែងរកតាមអ៊ីនធឺណិតទេ។",
    ],
    opts: [
      bo("strict", false, [
        "Treat advisory findings (uppercase, unknown medium) as failures.",
        "ចាត់ការរកឃើញណែនាំ (អក្សរធំ medium មិនស្គាល់) ជាការបរាជ័យ។",
      ]),
    ],
    s: [
      { input: "https://example.com/?utm_source=Newsletter&utm_medium=mail&utm_campaign=spring sale" },
      {
        input:
          "https://example.com/?utm_source=google&utm_medium=cpc&utm_campaign=brand\nhttps://example.com/?utm_source=a&utm_source=b&utm_campaign=",
        strict: true,
      },
    ],
    rel: ["utm-parameter-extractor", "utm-parameter-editor", "marketing-url-formatter"],
    refs: REFS,
    run: (o: Opts, text: string) => {
      const MEDIUMS = new Set([
        "organic",
        "cpc",
        "ppc",
        "paid",
        "email",
        "social",
        "referral",
        "display",
        "affiliate",
        "video",
        "sms",
        "push",
        "audio",
        "banner",
        "cpm",
        "(none)",
      ]);
      const strict = o.bool("strict");
      return perLine(
        text,
        (l) => {
          const p = splitUrl(l);
          const errors: string[] = [];
          const advice: string[] = [];
          const get = (n: string) => p.segs.filter((s) => s.name === n);
          for (const n of ["utm_source", "utm_medium", "utm_campaign"]) if (!get(n).length) errors.push(`missing ${n}`);
          for (const s of p.segs) {
            if (/^utm_/i.test(s.name) && s.name !== s.name.toLowerCase())
              errors.push(`${s.name}: names must be lowercase (utm_ prefix is case-sensitive)`);
            if (!s.name.startsWith("utm_")) continue;
            if (!s.value.trim()) errors.push(`${s.name} is empty`);
            if (!(UTM_KEYS as readonly string[]).includes(s.name)) advice.push(`${s.name} is not a standard GA parameter`);
            if (/[A-Z]/.test(s.value))
              advice.push(`${s.name}=${clip(s.value, 30)} has uppercase letters (Email and email are separate rows in reports)`);
            if (/\s/.test(s.value) || /%20|\+/.test(s.raw.split("=").slice(1).join("=")))
              advice.push(`${s.name} contains spaces: prefer hyphens`);
            if (/[^\w\-.~ ]/.test(s.value)) advice.push(`${s.name} has special characters`);
            if (/@.+\./.test(s.value)) errors.push(`${s.name} looks like an e-mail address: never put personal data in tags`);
            if (s.value.length > 100) advice.push(`${s.name} is long (${s.value.length} characters)`);
          }
          for (const n of new Set(p.segs.map((s) => s.name)))
            if (n.startsWith("utm_") && get(n).length > 1) errors.push(`${n} is repeated ${get(n).length} times`);
          const m = get("utm_medium")[0]?.value.toLowerCase();
          if (m && !MEDIUMS.has(m))
            advice.push(`medium "${m}" is not a GA4 default channel medium: define a custom channel group or it may show as Unassigned`);
          const failed = errors.length > 0 || (strict && advice.length > 0);
          return { url: clip(l, 160), result: failed ? "fail" : "pass", errors, advice };
        },
        {},
        false,
      );
    },
  }),
};

Object.assign(utmTools, utmMoreTools);
