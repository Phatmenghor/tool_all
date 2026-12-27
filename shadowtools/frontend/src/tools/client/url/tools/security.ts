/* URL Tools: security analyzers (heuristic rule engines, Unicode and hidden character tools, credentials, schemes, redirects, traversal).
 * Everything here is heuristic analysis: rules fired and a score, never a verdict. Network and signing tools live in security-net.ts and security-sign.ts. */
import { Opts } from "../../shared/opts";
import { cpsToString, punycodeDecode } from "../../encoding/tools/punycode";
import { HEURISTIC_EN, HEURISTIC_KH, bo, mk, perLine, readLines, se, clip, safeDecode, tx, type Pair } from "../core/b-kit";
import { evaluate, inspect, scoreOf, type Finding, type RuleGroup } from "../core/b-secrules";
import { REDIRECT_PARAMS, SECRET_VALUE_SHAPES, luhn, sensitiveLabel } from "../core/b-tracking";
import { BRANDS, findConfusables, findHidden, hex4, scriptsOf, skeleton, stripHidden } from "../core/b-unicode";
import { MASK, maskUrl } from "../core/url-common";
import { out, type UrlTool } from "../core/spec";
import { securityNetTools } from "./security-net";
import { securitySignTools } from "./security-sign";

const SEV = ["info", "low", "medium", "high"];
const sevOpt = se("minSeverity", SEV, "info", ["Hide findings below this severity.", "លាក់លទ្ធផលដែលមានកម្រិតទាបជាងនេះ។"]);
const HEUR: Pair = [HEURISTIC_EN, HEURISTIC_KH];
const note = { disclaimer: HEURISTIC_EN };

function analyze(line: string, groups: RuleGroup[], min: string) {
  const i = inspect(line);
  const all = evaluate(i, groups);
  const findings = all.filter((f) => SEV.indexOf(f.severity) >= SEV.indexOf(min));
  const { score, level } = scoreOf(all);
  return {
    url: maskUrl(line.length > 300 ? `${line.slice(0, 300)}` : line),
    heuristicScore: score,
    signalLevel: level,
    firedRules: findings.map((f: Finding) => ({ rule: f.rule, severity: f.severity, points: f.weight, detail: f.detail })),
    host: i.host,
    ...note,
  };
}

const heuristic = (groups: RuleGroup[]) => (o: Opts, text: string) => {
  const min = o.choice("minSeverity", SEV as ["info"], "info");
  return perLine(text, (l) => analyze(l, groups, min), {}, false);
};

const SIG_REFS = ["rfc3986", "whatwg-url", "owasp-redirects"];

export const securityTools: Record<string, UrlTool> = {
  "url-security-analyzer": mk({
    kh: "កម្មវិធីវិភាគសុវត្ថិភាព URL",
    ov: [
      "Runs every local security rule on one or many URLs (scheme, credentials, IP forms, Unicode tricks, encoding, traversal, injection, redirects, sensitive parameters) and lists the rules that fired with a heuristic score.",
      "ដំណើរការក្បួនសុវត្ថិភាពក្នុងកុំព្យូទ័រទាំងអស់លើ URL មួយ ឬច្រើន (scheme ព័ត៌មានសម្គាល់ទម្រង់ IPល្បិច Unicode ការអ៊ិនកូដ traversal injection redirect ប៉ារ៉ាម៉ែត្រងាយរងគ្រោះ) ហើយរាយក្បួនដែលត្រូវនឹងជាមួយពិន្ទុប៉ាន់ស្មាន។",
    ],
    use: [
      "Use it as a first review of links from emails, logs or user input before deciding what to inspect further.",
      "ប្រើជាការពិនិត្យដំបូងលើតំណពីអ៊ីមែល កំណត់ហេតុ ឬទិន្នន័យអ្នកប្រើ មុនសម្រេចថាត្រូវពិនិត្យអ្វីបន្ថែម។",
    ],
    lim: HEUR,
    opts: [sevOpt],
    s: [
      { input: "http://paypal.com.account-verify.top/login?next=http://evil.test/" },
      { input: "https://user:pw@0x7f.1/%252e%252e/admin?token=abcd1234efgh\nhttps://example.com/", minSeverity: "medium" },
    ],
    rel: ["suspicious-url-detector", "phishing-url-heuristic-analyzer", "url-ssrf-risk-analyzer", "url-sensitive-parameter-detector"],
    refs: SIG_REFS,
    sensitive: true,
    run: heuristic(["security", "suspicious", "phishing"]),
  }),
  "suspicious-url-detector": mk({
    kh: "កម្មវិធីរកឃើញ URL គួរឱ្យសង្ស័យ",
    ov: [
      "Scores one or many URLs on suspicious structure: unusual schemes, IP hosts, userinfo tricks, risky top-level domains, shorteners, long or heavily encoded URLs and script or SQL patterns.",
      "ដាក់ពិន្ទុ URL មួយ ឬច្រើនតាមរចនាសម្ព័ន្ធគួរឱ្យសង្ស័យ៖ scheme មិនធម្មតា host ជា IP ល្បិច userinfo TLD ប្រថុយ shortener URL វែង ឬអ៊ិនកូដច្រើន និងលំនាំ script ឬ SQL។",
    ],
    use: ["Use it to triage links quickly and see why each one looks odd.", "ប្រើដើម្បីតម្រៀបតំណយ៉ាងរហ័ស និងមើលថាហេតុអ្វីបានជាវាមើលទៅចម្លែក។"],
    lim: HEUR,
    opts: [sevOpt],
    s: [{ input: "https://bit.ly/3abcDEF" }, { input: "http://192.168.0.1:8080/index.php?id=1' or '1'='1\njavascript:alert(1)" }],
    rel: ["url-security-analyzer", "url-obfuscation-detector", "url-unsafe-scheme-detector"],
    refs: SIG_REFS,
    sensitive: true,
    run: heuristic(["suspicious"]),
  }),
  "phishing-url-heuristic-analyzer": mk({
    kh: "កម្មវិធីវិភាគ URL បន្លំតាមក្បួនប៉ាន់ស្មាន",
    ov: [
      "Looks for phishing-style signals: a brand name inside a different domain, one-letter typos, look-alike characters, account and login words, decoy names before @ and trusted-sounding subdomains.",
      "រកសញ្ញាបែបបន្លំ៖ ឈ្មោះម៉ាកក្នុងដូមេនផ្សេង ខុសអក្សរមួយ តួអក្សរស្រដៀងគ្នា ពាក្យគណនី និងចូលប្រើ ឈ្មោះបោកបញ្ឆោតមុន @ និងដែនរងដែលស្តាប់ទៅគួរទុកចិត្ត។",
    ],
    use: ["Use it on links in suspicious emails or messages before anyone clicks them.", "ប្រើលើតំណក្នុងអ៊ីមែល ឬសារគួរឱ្យសង្ស័យ មុនពេលមាននរណាចុច។"],
    lim: [
      `${HEURISTIC_EN} The brand list is a short built-in sample and the registrable domain is estimated without the public suffix list.`,
      `${HEURISTIC_KH} បញ្ជីម៉ាកជាគំរូខ្លីដែលភ្ជាប់មកជាមួយ ហើយដូមេនចុះឈ្មោះត្រូវបានប៉ាន់ស្មានដោយគ្មានបញ្ជី public suffix។`,
    ],
    opts: [sevOpt],
    s: [
      { input: "https://secure-paypal.com/login" },
      { input: "https://www.paypa1.com.verify-account.xyz/signin\nhttps://login.microsoftonline.com@evil.example/" },
    ],
    rel: ["url-homograph-detector", "url-reputation-checker", "url-security-analyzer"],
    refs: ["unicode-uts39", "rfc3986", "whatwg-url"],
    sensitive: true,
    run: heuristic(["phishing"]),
  }),
  "url-reputation-checker": mk({
    kh: "កម្មវិធីពិនិត្យកេរ្តិ៍ឈ្មោះ URL ក្នុងកុំព្យូទ័រ",
    ov: [
      "Combines local signals only (top-level domain, known shorteners, brand look-alikes, punycode, random-looking names, IP hosts) into a score. No reputation service is contacted.",
      "ផ្សំសញ្ញាក្នុងកុំព្យូទ័រតែប៉ុណ្ណោះ (TLD shortener ស្គាល់ ម៉ាកស្រដៀង punycode ឈ្មោះដូចចៃដន្យ host ជា IP) ជាពិន្ទុ។ មិនទាក់ទងសេវាកេរ្តិ៍ឈ្មោះណាមួយទេ។",
    ],
    use: [
      "Use it for an offline first impression; use a real reputation service for a verified answer.",
      "ប្រើសម្រាប់ចំណាប់អារម្មណ៍ដំបូងក្រៅបណ្តាញ ហើយប្រើសេវាកេរ្តិ៍ឈ្មោះពិតសម្រាប់ចម្លើយបញ្ជាក់។",
    ],
    lim: [
      "No external or verified reputation database is consulted and no domain age is known: this is a local heuristic and cannot say whether a URL is trustworthy or listed as malicious.",
      "មិនប្រើមូលដ្ឋានទិន្នន័យកេរ្តិ៍ឈ្មោះខាងក្រៅ ឬបានផ្ទៀងផ្ទាត់ ហើយមិនដឹងអាយុដូមេនឡើយ៖ នេះជាក្បួនប៉ាន់ស្មានក្នុងកុំព្យូទ័រ មិនអាចប្រាប់ថា URL គួរទុកចិត្ត ឬត្រូវបានចុះបញ្ជីថាមានគ្រោះថ្នាក់ទេ។",
    ],
    opts: [sevOpt],
    s: [{ input: "https://bit.ly/abc" }, { input: "https://xn--pple-43d.com/\nhttps://qzxkvjwmpltrnbd.top/" }],
    rel: ["suspicious-url-detector", "url-punycode-security-analyzer", "phishing-url-heuristic-analyzer"],
    refs: ["public-suffix", "unicode-uts39", "rfc3986"],
    sensitive: true,
    run: heuristic(["reputation"]),
  }),
};

// ------------------------------------------------------------------------------------------------- Unicode tools
function hostOf(line: string): string {
  const i = inspect(line);
  return i.rawHost || i.host || line;
}

function labelsDecoded(host: string): { label: string; unicode: string; punycode: boolean; valid: boolean }[] {
  return host.split(".").map((label) => {
    if (!/^xn--/i.test(label)) return { label, unicode: label, punycode: false, valid: true };
    try {
      return { label, unicode: cpsToString(punycodeDecode(label.slice(4))), punycode: true, valid: true };
    } catch {
      return { label, unicode: label, punycode: true, valid: false };
    }
  });
}

function homographRow(line: string) {
  const host = hostOf(line);
  const labels = labelsDecoded(host.toLowerCase());
  const unicodeHost = labels.map((l) => l.unicode).join(".");
  const scripts = scriptsOf(unicodeHost);
  const perLabel = labels.map((l) => ({ label: l.unicode, scripts: scriptsOf(l.unicode) }));
  const mixedLabels = perLabel.filter((l) => l.scripts.length > 1).map((l) => l.label);
  const conf = findConfusables(unicodeHost);
  const sk = skeleton(unicodeHost);
  const brand = BRANDS.find((b) => sk.split(".").some((p) => p === b || p.split("-").includes(b)) && unicodeHost !== sk);
  const reasons: string[] = [];
  if (mixedLabels.length) reasons.push("a label mixes scripts");
  if (conf.length && scripts.some((s) => s !== "Latin")) reasons.push("non-Latin letters look like Latin ones");
  if (brand) reasons.push(`looks like the brand "${brand}"`);
  return {
    host,
    unicodeHost,
    asciiSkeleton: sk,
    scripts,
    mixedScriptLabels: mixedLabels,
    lookalikeCharacters: conf.map((c) => ({ char: c.char, codePoint: c.codePoint, script: c.script, looksLike: c.looksLike })),
    brandResemblance: brand ?? null,
    heuristicSignal: reasons.length ? reasons.join("; ") : "no homograph signal in the built-in tables",
    ...note,
  };
}

Object.assign(securityTools, {
  "url-homograph-detector": mk({
    kh: "កម្មវិធីរកឃើញ URL homograph",
    ov: [
      "Finds host names that imitate another name with look-alike letters, mixed scripts or xn-- labels, and shows the ASCII skeleton they would be confused with.",
      "រកឈ្មោះ host ដែលក្លែងតាមឈ្មោះផ្សេងដោយអក្សរស្រដៀងគ្នា ស្គ្រីបលាយ ឬស្លាក xn-- ហើយបង្ហាញ skeleton ASCII ដែលអាចច្រឡំ។",
    ],
    use: [
      "Use it before trusting an internationalized link or when a domain looks right but is not.",
      "ប្រើមុនទុកចិត្តតំណអន្តរជាតិ ឬពេលដូមេនមើលទៅត្រឹមត្រូវ តែមិនមែនជាដូមេនពិត។",
    ],
    lim: [
      `${HEURISTIC_EN} The confusable table is a curated subset of Unicode UTS #39, not the full data.`,
      `${HEURISTIC_KH} តារាង confusable ជាសំណុំរងដែលជ្រើសរើសពី Unicode UTS #39 មិនមែនទិន្នន័យពេញលេញទេ។`,
    ],
    s: [{ input: "https://аpple.com/" }, { input: "xn--pple-43d.com\nhttps://paypal.com/\nhttps://раураl.com/" }],
    rel: ["url-unicode-confusable-detector", "url-punycode-security-analyzer", "internationalized-domain-name-inspector"],
    refs: ["unicode-uts39", "unicode-uts46", "rfc5890"],
    sensitive: true,
    run: (_o: Opts, text: string) => perLine(text, homographRow, {}, false),
  }),
  "url-unicode-confusable-detector": mk({
    kh: "កម្មវិធីរកឃើញតួអក្សរ Unicode ស្រដៀងគ្នា",
    ov: [
      "Lists every character of the text that is a known look-alike of an ASCII letter, digit or URL punctuation mark, with its code point, script and the character it imitates.",
      "រាយតួអក្សរទាំងអស់ក្នុងអត្ថបទដែលស្គាល់ថាស្រដៀងអក្សរ ASCII លេខ ឬសញ្ញាវណ្ណយុត្តិ URL ជាមួយ code point ស្គ្រីប និងតួដែលវាក្លែង។",
    ],
    use: [
      "Use it on any URL, host name or identifier you suspect contains disguised characters.",
      "ប្រើលើ URL ឈ្មោះ host ឬអត្តសញ្ញាណដែលអ្នកសង្ស័យថាមានតួអក្សរក្លែងបន្លំ។",
    ],
    lim: [
      "Uses a curated subset of Unicode confusables (UTS #39), mainly Cyrillic, Greek, Armenian, fullwidth and punctuation look-alikes; absence of a hit does not prove the text is plain.",
      "ប្រើសំណុំរងនៃ Unicode confusables (UTS #39) ជាចម្បង Cyrillic Greek Armenian fullwidth និងសញ្ញាស្រដៀងគ្នា៖ មិនឃើញលទ្ធផលមិនបញ្ជាក់ថាអត្ថបទជាអក្សរធម្មតាទេ។",
    ],
    opts: [
      bo("replace", false, [
        "Also output the text with look-alikes replaced by their ASCII skeleton.",
        "បញ្ចេញអត្ថបទដែលជំនួសតួស្រដៀងដោយ skeleton ASCII ផងដែរ។",
      ]),
    ],
    s: [{ input: "pаypal.com" }, { input: "http://ｅｘａｍｐｌｅ.com／path", replace: true }],
    rel: ["url-homograph-detector", "url-hidden-character-detector"],
    refs: ["unicode-uts39", "unicode-uts46"],
    run: (o: Opts, text: string) => {
      const hits = findConfusables(text);
      return {
        total: hits.length,
        scripts: scriptsOf(text),
        characters: hits.map((h) => ({ index: h.index, char: h.char, codePoint: h.codePoint, script: h.script, looksLike: h.looksLike })),
        ...(o.bool("replace") ? { skeleton: skeleton(text) } : {}),
      };
    },
  }),
  "url-punycode-security-analyzer": mk({
    kh: "កម្មវិធីវិភាគសុវត្ថិភាព Punycode របស់ URL",
    ov: [
      "Decodes each xn-- label, checks that it is valid Punycode, reports the scripts, mixed-script and look-alike signals, and flags labels that decode to plain ASCII or use xn-- without need.",
      "ឌិកូដស្លាក xn-- នីមួយៗ ពិនិត្យថា Punycode ត្រឹមត្រូវ រាយការណ៍ស្គ្រីប សញ្ញាលាយ និងស្រដៀងគ្នា ហើយចង្អុលស្លាកដែលឌិកូដជា ASCII ធម្មតា។",
    ],
    use: [
      "Use it when a link shows xn-- in the address or when a browser displays raw Punycode.",
      "ប្រើពេលតំណបង្ហាញ xn-- ក្នុងអាសយដ្ឋាន ឬកម្មវិធីរុករកបង្ហាញ Punycode ដើម។",
    ],
    lim: [
      `${HEURISTIC_EN} It does not apply the full IDNA2008 / UTS #46 validity tables; it checks Punycode syntax and Unicode scripts.`,
      `${HEURISTIC_KH} វាមិនអនុវត្តតារាងសុពលភាព IDNA2008 / UTS #46 ពេញលេញទេ ប៉ុន្តែពិនិត្យវាក្យសម្ព័ន្ធ Punycode និងស្គ្រីប Unicode។`,
    ],
    s: [{ input: "xn--pple-43d.com" }, { input: "https://xn--80ak6aa92e.com/\nhttps://xn--example.com/" }],
    rel: ["url-homograph-detector", "internationalized-domain-name-inspector", "url-unicode-confusable-detector"],
    refs: ["rfc3492", "rfc5890", "unicode-uts46"],
    sensitive: true,
    run: (_o: Opts, text: string) =>
      perLine(
        text,
        (line) => {
          const host = hostOf(line).toLowerCase();
          const labels = labelsDecoded(host).map((l) => {
            const scripts = scriptsOf(l.unicode);
            const issues: string[] = [];
            if (l.punycode && !l.valid) issues.push("invalid Punycode");
            if (l.punycode && l.valid && !/[^\u0000-\u007f]/.test(l.unicode)) issues.push("decodes to ASCII only, so xn-- is unnecessary");
            if (scripts.length > 1) issues.push(`mixed scripts: ${scripts.join(", ")}`);
            if (findConfusables(l.unicode).length && scripts.some((s) => s !== "Latin")) issues.push("contains look-alike characters");
            if (l.label.length > 63) issues.push("label longer than 63 characters");
            return { label: l.label, unicode: l.unicode, isPunycode: l.punycode, scripts, issues };
          });
          return { host, labels, asciiLength: host.length, anyPunycode: labels.some((l) => l.isPunycode), ...note };
        },
        {},
        false,
      ),
  }),
  "url-hidden-character-detector": mk({
    kh: "កម្មវិធីរកឃើញតួអក្សរលាក់ក្នុង URL",
    ov: [
      "Finds invisible, zero-width, bidirectional-control, control, tag and unusual space characters in the text, with their position, code point and name, and can output a cleaned copy.",
      "រកតួអក្សរមើលមិនឃើញ zero-width ត្រួតទិស control tag និងចន្លោះមិនធម្មតាក្នុងអត្ថបទ ជាមួយទីតាំង code point និងឈ្មោះ ហើយអាចបញ្ចេញច្បាប់ចម្លងដែលសម្អាត។",
    ],
    use: [
      "Use it when a URL looks right but does not work, or to detect text-spoofing with bidi controls.",
      "ប្រើពេល URL មើលទៅត្រឹមត្រូវ តែមិនដំណើរការ ឬដើម្បីរកការក្លែងអត្ថបទដោយ bidi។",
    ],
    lim: [
      "Reports characters from a fixed list. Zero-width spaces and joiners are legitimate in some scripts (including Khmer), so a hit is a prompt to look, not proof of abuse.",
      "រាយការណ៍តួអក្សរពីបញ្ជីថេរ។ Zero-width space និង joiner ត្រឹមត្រូវក្នុងស្គ្រីបខ្លះ (រួមទាំងខ្មែរ) ដូច្នេះលទ្ធផលគ្រាន់តែជាការលើកឡើងឱ្យមើល មិនមែនភស្តុតាងនៃការប្រើខុសទេ។",
    ],
    opts: [
      bo("clean", false, [
        "Output the text with hidden characters removed (odd spaces become a normal space).",
        "បញ្ចេញអត្ថបទដែលលុបតួលាក់ (ចន្លោះចម្លែកក្លាយជាចន្លោះធម្មតា)។",
      ]),
    ],
    s: [{ input: "https://exa\u200Bmple.com/\u202Egpj.exe" }, { input: "https://example.com/a\u00a0b\u0000", clean: true }],
    rel: ["url-unicode-confusable-detector", "url-obfuscation-detector"],
    refs: ["unicode-uts39", "whatwg-url"],
    run: (o: Opts, text: string) => {
      const hits = findHidden(text);
      return {
        total: hits.length,
        byKind: hits.reduce<Record<string, number>>((m, h) => ({ ...m, [h.kind]: (m[h.kind] ?? 0) + 1 }), {}),
        characters: hits.map((h) => ({ index: h.index, codePoint: hex4(h.cp), name: h.name, kind: h.kind })),
        ...(o.bool("clean") ? { cleaned: stripHidden(text) } : {}),
      };
    },
  }),
});

// ------------------------------------------------------------------------------------------------- obfuscation
function obfuscationRow(line: string) {
  const i = inspect(line);
  const sig: { signal: string; detail: string }[] = [];
  const add = (signal: string, detail: string) => sig.push({ signal, detail });
  const ipf = i.rawHost && /^[0-9a-fx.]+$/i.test(i.rawHost) ? i.rawHost : "";
  if (ipf && i.url && i.url.hostname !== i.rawHost.toLowerCase()) add("ip-form", `Host "${i.rawHost}" is read as ${i.url.hostname}`);
  if (i.userinfo) add("userinfo", "Text before @ is not the real destination");
  if (/%[0-9a-f]{2}/i.test(line.replace(/\?.*$/, "").split("//")[1]?.split("/")[0] ?? ""))
    add("encoded-host", "Percent-encoded characters in the host");
  if (/%25[0-9a-f]{2}/i.test(line)) add("double-encoding", "%25 followed by hex: encoded twice");
  if (/[\t\n\r]/.test(line.trim())) add("embedded-whitespace", "Tabs or line breaks inside the URL are removed by browsers");
  if (/^[a-z]+:\\|^[a-z]+:\/\\|^[a-z]+:\\\\/i.test(line.trim())) add("backslashes", "Backslashes after the scheme are treated as slashes");
  if (/^[A-Z]{2,}:/.test(line.trim()) && /[A-Z]/.test(line.trim().slice(0, line.indexOf(":"))) && /[a-z]/.test(line.trim().slice(0, 4)))
    add("mixed-case-scheme", "Mixed-case scheme");
  if (findHidden(line).length) add("hidden-characters", "Invisible characters present");
  if (findConfusables(i.host).length) add("lookalike-characters", "Look-alike characters in the host");
  if (/\.\.\/|\/\.\//.test(i.url?.pathname ?? "") === false && /\/\.\.?(\/|$)|%2e/i.test(line))
    add("dot-segments", "Encoded or raw dot segments");
  if ((line.match(/https?:\/\//gi) ?? []).length > 1) add("nested-url", "Several URLs in one (redirect or decoy)");
  if (/@.*@/.test(line.split("?")[0])) add("multiple-at", "More than one @");
  if (i.host.endsWith(".") && i.host.length > 1)
    add("trailing-dot", "Fully qualified host with a trailing dot bypasses simple host comparisons");
  return { url: maskUrl(line), signals: sig, count: sig.length, normalizedByBrowser: i.url ? maskUrl(i.url.href) : null, ...note };
}

Object.assign(securityTools, {
  "url-obfuscation-detector": mk({
    kh: "កម្មវិធីរកឃើញការបិទបាំង URL",
    ov: [
      "Detects tricks that hide the real destination: decimal, octal or hex IP hosts, text before @, double encoding, backslashes, embedded tabs or line breaks, nested URLs and look-alike characters.",
      "រកល្បិចដែលលាក់គោលដៅពិត៖ host IP ជាទសភាគ octal ឬ hex អត្ថបទមុន @ អ៊ិនកូដពីរដង backslash tab ឬបន្ទាត់ថ្មីបង្កប់ URL ដែលដាក់ក្នុងគ្នា និងតួអក្សរស្រដៀងគ្នា។",
    ],
    use: ["Use it on links that look strange or that a filter let through.", "ប្រើលើតំណដែលមើលទៅចម្លែក ឬដែលតម្រងអនុញ្ញាតឱ្យឆ្លងកាត់។"],
    lim: HEUR,
    s: [{ input: "http://0x7f.1/%252e%252e/" }, { input: "https://google.com@evil.example/\nhttp://2130706433/admin" }],
    rel: ["url-security-analyzer", "url-multiple-encoding-analyzer", "url-hidden-character-detector"],
    refs: ["whatwg-url", "rfc3986", "owasp-ssrf"],
    sensitive: true,
    run: (_o: Opts, text: string) => perLine(text, obfuscationRow, {}, false),
  }),
});

// ------------------------------------------------------------------------------------------------- sensitive data
interface SensHit {
  where: string;
  name: string;
  reason: string;
  masked: string;
}

function sensitiveHits(line: string): SensHit[] {
  const hits: SensHit[] = [];
  const i = inspect(line);
  if (i.userinfo)
    hits.push({
      where: "userinfo",
      name: i.url?.username ?? "",
      reason: "password in the URL",
      masked: i.url?.password ? MASK : "(no password)",
    });
  const frag = i.url?.hash.replace(/^#/, "") ?? "";
  const pairs: [string, string, string][] = i.params.map(([k, v]) => ["query", k, v]);
  if (frag.includes("=")) for (const [k, v] of new URLSearchParams(frag)) pairs.push(["fragment", k, v]);
  for (const [where, k, v] of pairs) {
    const byName = sensitiveLabel(k);
    const shape = v ? SECRET_VALUE_SHAPES.find((s) => s.re.test(v)) : undefined;
    const digits = v.replace(/[ -]/g, "");
    const card = /^\d{13,19}$/.test(digits) && luhn(digits);
    const email = /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v);
    const reason = byName
      ? `name suggests ${byName}`
      : shape
        ? `value looks like a ${shape.label}`
        : card
          ? "value passes the card number checksum"
          : email
            ? "value is an e-mail address"
            : "";
    if (reason) hits.push({ where, name: k, reason, masked: v ? MASK : "(empty)" });
  }
  return hits;
}

Object.assign(securityTools, {
  "url-sensitive-parameter-detector": mk({
    kh: "កម្មវិធីរកឃើញប៉ារ៉ាម៉ែត្រងាយរងគ្រោះក្នុង URL",
    ov: [
      "Finds query and fragment parameters that probably carry secrets or personal data, by name (token, password, key, session, signature) and by value shape (JWT, AWS key id, long hex, card number with valid checksum).",
      "រកប៉ារ៉ាម៉ែត្រ query និង fragment ដែលអាចផ្ទុកសម្ងាត់ ឬទិន្នន័យផ្ទាល់ខ្លួន តាមឈ្មោះ (token password key session signature) និងទម្រង់តម្លៃ (JWT លេខសម្គាល់ AWS hex វែង លេខកាតដែលមាន checksum ត្រឹមត្រូវ)។",
    ],
    use: ["Use it before sharing a URL, logging it or sending it in a ticket.", "ប្រើមុនចែករំលែក URL កត់ត្រា ឬផ្ញើក្នុងសំបុត្រជំនួយ។"],
    lim: [
      "Detection is by parameter name and value shape, so it can miss secrets under neutral names and can flag harmless values. Values are never shown, only masked.",
      "ការរកឃើញតាមឈ្មោះប៉ារ៉ាម៉ែត្រ និងទម្រង់តម្លៃ ដូច្នេះអាចខកខានសម្ងាត់ក្រោមឈ្មោះធម្មតា និងអាចចង្អុលតម្លៃគ្មានគ្រោះថ្នាក់។ តម្លៃមិនត្រូវបានបង្ហាញទេ មានតែបិទបាំង។",
    ],
    s: [
      { input: "https://api.example.com/cb?access_token=abc123def456&page=2" },
      { input: "https://x.test/?a=eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.c2ln&card=4242424242424242&mail=a@b.co\nhttps://u:p@h.test/" },
    ],
    rel: ["url-sensitive-data-masking-tool", "url-embedded-credentials-detector", "url-security-analyzer"],
    refs: ["rfc3986", "whatwg-url"],
    sensitive: true,
    run: (_o: Opts, text: string) =>
      perLine(
        text,
        (line) => {
          const hits = sensitiveHits(line);
          return {
            url: maskUrl(line),
            found: hits.length,
            parameters: hits,
            advice: hits.length
              ? "Move secrets to headers or a POST body and rotate any exposed value."
              : "No sensitive parameter found by name or value shape.",
          };
        },
        {},
        false,
      ),
  }),
  "url-sensitive-data-masking-tool": mk({
    kh: "ឧបករណ៍បិទបាំងទិន្នន័យងាយរងគ្រោះក្នុង URL",
    ov: [
      "Masks passwords before @ and the values of sensitive parameters (or all values, or removes them) in one URL per line so the link can be shared or logged safely.",
      "បិទបាំងពាក្យសម្ងាត់មុន @ និងតម្លៃប៉ារ៉ាម៉ែត្រងាយរងគ្រោះ (ឬតម្លៃទាំងអស់ ឬលុប) ក្នុង URL មួយក្នុងមួយបន្ទាត់ ដើម្បីចែករំលែក ឬកត់ត្រាបានសុវត្ថិភាព។",
    ],
    use: ["Use it to clean URLs from logs, screenshots and bug reports.", "ប្រើដើម្បីសម្អាត URL ពីកំណត់ហេតុ រូបថតអេក្រង់ និងរបាយការណ៍កំហុស។"],
    lim: [
      "Masking is by parameter name, so unusual names are not caught: use the 'all values' mode when in doubt. Masked output cannot be reversed, and the path is not scanned for secrets.",
      "ការបិទបាំងតាមឈ្មោះប៉ារ៉ាម៉ែត្រ ដូច្នេះឈ្មោះចម្លែកមិនត្រូវបានចាប់ទេ៖ ប្រើរបៀប 'តម្លៃទាំងអស់' ពេលមិនប្រាកដ។ លទ្ធផលបិទបាំងមិនអាចត្រឡប់វិញ ហើយផ្លូវមិនត្រូវបានស្កេនរកសម្ងាត់ទេ។",
    ],
    opts: [
      se("mode", ["sensitive", "all-values", "remove-sensitive"], "sensitive", [
        "sensitive masks known sensitive parameters, all-values masks every query value, remove-sensitive deletes them.",
        "sensitive បិទបាំងប៉ារ៉ាម៉ែត្រស្គាល់ all-values បិទបាំងគ្រប់តម្លៃ remove-sensitive លុបវា។",
      ]),
      tx("mask", "***", ["Text that replaces a masked value.", "អត្ថបទជំនួសតម្លៃដែលបិទបាំង។"]),
    ],
    s: [
      { input: "https://bob:hunter2@example.com/a?token=abc&page=1" },
      { input: "https://x.test/?a=1&b=2&password=zzz", mode: "all-values", mask: "XXX" },
    ],
    rel: ["url-sensitive-parameter-detector", "url-embedded-credentials-detector"],
    refs: ["rfc3986", "whatwg-url"],
    sensitive: true,
    run: (o: Opts, text: string) => {
      const mode = o.choice("mode", ["sensitive", "all-values", "remove-sensitive"] as const, "sensitive");
      const mask = o.str("mask", "***") ?? "***";
      const lines = readLines(text);
      const outLines = lines.map((line) => {
        const u = inspect(line).url;
        if (!u) return maskUrl(line).replaceAll(MASK, mask);
        if (u.password) u.password = encodeURIComponent(mask);
        const next = new URLSearchParams();
        for (const [k, v] of u.searchParams) {
          const sens = sensitiveLabel(k) !== null || SECRET_VALUE_SHAPES.some((s) => s.re.test(v));
          if (mode === "remove-sensitive" && sens) continue;
          next.append(k, mode === "all-values" || sens ? mask : v);
        }
        u.search = next.toString();
        return u.href;
      });
      return out(outLines.join("\n"), "masked-urls.txt", { lines: lines.length, mode });
    },
  }),
  "url-embedded-credentials-detector": mk({
    kh: "កម្មវិធីរកឃើញព័ត៌មានសម្គាល់បង្កប់ក្នុង URL",
    ov: [
      "Finds user:password@host credentials in URLs and in free text, reports the user name, whether a password exists and its length, and shows the URL with the password masked.",
      "រកព័ត៌មានសម្គាល់ user:password@host ក្នុង URL និងអត្ថបទ រាយការណ៍ឈ្មោះអ្នកប្រើ ថាមានពាក្យសម្ងាត់ឬអត់ និងប្រវែង ហើយបង្ហាញ URL ដែលបិទបាំងពាក្យសម្ងាត់។",
    ],
    use: [
      "Use it to audit configs, logs and documents for credentials stored in connection URLs.",
      "ប្រើដើម្បីត្រួតពិនិត្យ config កំណត់ហេតុ និងឯកសារ រកព័ត៌មានសម្គាល់ក្នុង URL ភ្ជាប់។",
    ],
    lim: [
      "Reports a password only as present and its length; the password is never printed. A name before @ without a colon may be a harmless user name or a decoy domain: read the signal text.",
      "រាយការណ៍ពាក្យសម្ងាត់ថាមាន និងប្រវែង មិនបោះពុម្ពវាទេ។ ឈ្មោះមុន @ ដែលគ្មាន colon អាចជាឈ្មោះអ្នកប្រើធម្មតា ឬដូមេនបោកបញ្ឆោត៖ សូមអានសញ្ញា។",
    ],
    s: [
      { input: "postgres://admin:s3cret@db.internal:5432/app" },
      { input: "see https://good.com@evil.example/x and ftp://anon@files.test/pub in the notes" },
    ],
    rel: ["url-sensitive-data-masking-tool", "url-obfuscation-detector"],
    refs: ["rfc3986", "whatwg-url"],
    sensitive: true,
    run: (_o: Opts, text: string) => {
      const found: Record<string, unknown>[] = [];
      for (const m of text.matchAll(/[A-Za-z][A-Za-z0-9+.-]{1,20}:\/\/[^\s"'<>]{1,2000}/g)) {
        const i = inspect(m[0]);
        if (!i.url || !(i.url.username || i.url.password)) continue;
        const decoy = /\.[a-z]{2,}$/i.test(i.url.username) && !i.url.password;
        found.push({
          url: maskUrl(m[0]),
          user: safeDecode(i.url.username),
          hasPassword: i.url.password !== "",
          passwordLength: safeDecode(i.url.password).length,
          host: i.url.hostname,
          signal: decoy
            ? "the name before @ looks like a domain: the real host is " + i.url.hostname
            : "credentials in the URL are exposed in logs, history and referrers",
        });
        if (found.length >= 2000) break;
      }
      return { found: found.length, urls: found };
    },
  }),
  "url-unsafe-scheme-detector": mk({
    kh: "កម្មវិធីរកឃើញ scheme URL មិនសុវត្ថិភាព",
    ov: [
      "Classifies the scheme of each URL (javascript, data, vbscript, file, blob, custom handlers) and sees through case changes, tabs, line breaks and leading control characters that browsers ignore.",
      "ចាត់ថ្នាក់ scheme នៃ URL នីមួយៗ (javascript data vbscript file blob ឬ handler ផ្ទាល់ខ្លួន) ហើយមើលឃើញតាមរយៈការផ្លាស់ប្តូរអក្សរធំតូច tab បន្ទាត់ថ្មី និងតួ control ដែលកម្មវិធីរុករកមិនអើពើ។",
    ],
    use: [
      "Use it to validate user-supplied links before putting them in href, src or a redirect.",
      "ប្រើដើម្បីផ្ទៀងផ្ទាត់តំណដែលអ្នកប្រើផ្តល់ មុនដាក់ក្នុង href src ឬ redirect។",
    ],
    lim: [
      "Classification is by a fixed scheme list; unknown custom schemes are reported as 'custom', not as safe. Always use an allow-list (http and https) in code rather than a block-list.",
      "ការចាត់ថ្នាក់តាមបញ្ជី scheme ថេរ៖ scheme ផ្ទាល់ខ្លួនមិនស្គាល់ត្រូវរាយការណ៍ជា 'custom' មិនមែនសុវត្ថិភាពទេ។ ក្នុងកូដត្រូវប្រើបញ្ជីអនុញ្ញាត (http និង https) ជាជាងបញ្ជីហាមឃាត់។",
    ],
    opts: [
      tx("allow", "http,https,mailto,tel", ["Schemes your application allows, comma separated.", "scheme ដែលកម្មវិធីអ្នកអនុញ្ញាត បំបែកដោយក្បៀស។"]),
    ],
    s: [
      { input: "javascript:alert(1)" },
      { input: "  JaVa\tScRiPt:alert(1)\nhttps://example.com\ndata:text/html;base64,PHNjcmlwdD4=\ncustom-app://open", allow: "https" },
    ],
    rel: ["url-security-analyzer", "url-obfuscation-detector"],
    refs: ["whatwg-url", "iana-uri-schemes", "rfc3986"],
    sensitive: true,
    run: (o: Opts, text: string) => {
      const allow = new Set(
        (o.str("allow", "http,https") ?? "")
          .split(",")
          .map((s) => s.trim().toLowerCase())
          .filter(Boolean),
      );
      const DANGER: Record<string, string> = {
        javascript: "runs script in the page origin (XSS)",
        data: "can carry an HTML or script document",
        vbscript: "legacy script scheme",
        file: "reads local files or exposes local paths",
        blob: "references in-memory content created by a page",
        about: "browser internal page",
        jar: "can load archive content",
        "ms-msdt": "Windows diagnostic handler (abused for code execution)",
        "search-ms": "Windows search handler (abused to show remote files)",
      };
      return perLine(
        text,
        (line) => {
          const raw = line.replace(/^[\u0000-\u0020]+/, "");
          const stripped = raw.replace(/[\t\n\r]/g, "");
          const m = /^([a-zA-Z][a-zA-Z0-9+.-]*):/.exec(stripped);
          const scheme = m ? m[1].toLowerCase() : "";
          const web = scheme === "http" || scheme === "https";
          const risk = !scheme
            ? "relative-or-no-scheme"
            : DANGER[scheme]
              ? "dangerous"
              : web || ["mailto", "tel", "sms", "ftp", "ws", "wss"].includes(scheme)
                ? "known"
                : "custom";
          return {
            input: clip(line, 80),
            scheme: scheme || null,
            category: risk,
            why: scheme
              ? (DANGER[scheme] ?? (risk === "custom" ? "unknown handler: depends on installed software" : "standard scheme"))
              : "no scheme: resolved against the current page",
            obfuscated: raw !== stripped || /[A-Z]/.test(m?.[1] ?? ""),
            allowed: scheme ? allow.has(scheme) : allow.has("relative"),
          };
        },
        {},
        false,
      );
    },
  }),
});

// ------------------------------------------------------------------------------------------------- redirect, traversal
Object.assign(securityTools, {
  "url-open-redirect-risk-analyzer": mk({
    kh: "កម្មវិធីវិភាគហានិភ័យ open redirect របស់ URL",
    ov: [
      "Looks at redirect-style parameters (next, url, redirect_uri, return_to and more) and reports values that are absolute URLs, protocol-relative, backslash tricks or encoded, and whether the target host differs from your own host.",
      "មើលប៉ារ៉ាម៉ែត្របែប redirect (next url redirect_uri return_to ជាដើម) ហើយរាយការណ៍តម្លៃដែលជា URL ពេញ protocol-relative ល្បិច backslash ឬអ៊ិនកូដ និងថា host គោលដៅខុសពី host របស់អ្នកឬទេ។",
    ],
    use: [
      "Use it to review login, logout and SSO links for open redirects before release.",
      "ប្រើដើម្បីពិនិត្យតំណចូល ចាកចេញ និង SSO រកការ open redirect មុនចេញផ្សាយ។",
    ],
    lim: [
      `${HEURISTIC_EN} It cannot know how the server validates the parameter: a flagged link is only a candidate to test.`,
      `${HEURISTIC_KH} វាមិនអាចដឹងថាម៉ាស៊ីនមេផ្ទៀងផ្ទាត់ប៉ារ៉ាម៉ែត្រយ៉ាងណាទេ៖ តំណដែលចង្អុលគ្រាន់តែជាបេក្ខភាពដើម្បីសាកល្បង។`,
    ],
    opts: [
      tx("ownHosts", "example.com", [
        "Hosts you consider your own, comma separated (subdomains count as own).",
        "host ដែលអ្នកចាត់ទុកជារបស់អ្នក បំបែកដោយក្បៀស (ដែនរងរាប់ជារបស់អ្នក)។",
      ]),
    ],
    s: [
      { input: "https://example.com/login?next=https://evil.test/phish" },
      {
        input: "https://example.com/out?url=//evil.test\nhttps://example.com/go?redirect=%2F%2Fevil.test&to=/home",
        ownHosts: "example.com",
      },
    ],
    rel: ["url-security-analyzer", "url-allowlist-validator", "url-obfuscation-detector"],
    refs: ["owasp-redirects", "rfc3986", "whatwg-url"],
    sensitive: true,
    run: (o: Opts, text: string) => {
      const own = (o.str("ownHosts", "") ?? "")
        .split(",")
        .map((s) => s.trim().toLowerCase())
        .filter(Boolean);
      const isOwn = (h: string) => own.some((x) => h === x || h.endsWith(`.${x}`));
      return perLine(
        text,
        (line) => {
          const i = inspect(line);
          const rows: Record<string, unknown>[] = [];
          for (const [k, v] of i.params) {
            const named = (REDIRECT_PARAMS as readonly string[]).includes(k.toLowerCase());
            const dec = safeDecode(safeDecode(v));
            const absolute = /^[a-z][a-z0-9+.-]*:\/\//i.test(dec) || /^\/\/|^\/\\|^\\\\|^\\\//.test(dec) || /^[a-z]+:/i.test(dec);
            if (!named && !absolute) continue;
            let target: URL | null = null;
            try {
              target = new URL(dec.replace(/\\/g, "/"), "https://own.invalid/");
            } catch {
              target = null;
            }
            const th = target && target.hostname !== "own.invalid" ? target.hostname : "";
            const external = th !== "" && !isOwn(th) && th !== i.host;
            const tricks: string[] = [];
            if (/^\/\//.test(dec) || /^\/\\|^\\/.test(dec)) tricks.push("protocol-relative or backslash form");
            if (v !== dec) tricks.push("encoded value");
            if (/^javascript:|^data:/i.test(dec)) tricks.push("script scheme");
            if (/@/.test(dec.split("?")[0].split("//")[1] ?? "")) tricks.push("@ in the target");
            rows.push({
              parameter: k,
              redirectName: named,
              valuePreview: clip(dec, 80),
              targetHost: th || null,
              pointsOutside: external,
              tricks,
              risk: external || tricks.includes("script scheme") ? "candidate" : named ? "review" : "low",
            });
          }
          return { url: maskUrl(line), candidates: rows.filter((r) => r.risk === "candidate").length, parameters: rows, ...note };
        },
        {},
        false,
      );
    },
  }),
});

Object.assign(securityTools, securityNetTools, securitySignTools);
