/* URL Tools: domain and hostname tools. Public suffix data comes from the tldts snapshot (it can lag publicsuffix.org); nothing here
 * says whether a domain is registered or resolves: there is no DNS or RDAP lookup in this module. */
import type { Opts } from "../../shared/opts";
import { bo, clip, fail, mk, perLine, readLines, se, tally, type Pair } from "../core/b-kit";
import { hostInfo } from "../core/b-psl";
import { findConfusables, hex4, scriptsOf, findHidden } from "../core/b-unicode";
import { out, type UrlTool } from "../core/spec";
import { toAsciiHost, toUnicodeHost } from "../core/info";

const PSL_LIMIT: Pair = [
  "Suffix data is a snapshot of the Public Suffix List bundled with the tldts library, which can lag behind publicsuffix.org; new TLDs and private suffixes may be missing. The result is a syntax and list lookup: it does not say whether the domain is registered, resolves or is reachable.",
  "ទិន្នន័យ suffix ជា snapshot នៃ Public Suffix List ដែលភ្ជាប់ជាមួយបណ្ណាល័យ tldts ដែលអាចយឺតជាង publicsuffix.org៖ TLD ថ្មី និង suffix ឯកជនអាចបាត់។ លទ្ធផលជាការស្វែងរកវាក្យសម្ព័ន្ធ និងបញ្ជី៖ វាមិនប្រាប់ថាដូមេនត្រូវបានចុះឈ្មោះ ដោះស្រាយ ឬអាចចូលដល់ទេ។",
];
const REFS = ["public-suffix", "rfc1123", "rfc3986"];

/** Pulls a host out of a URL, an e-mail address, host:port or a bare name; null when nothing host-like is present. */
export function hostOf(line: string, keepHidden = false): string | null {
  let s = line.trim();
  if (!keepHidden) s = s.replace(/[\u200b-\u200d\u2060\ufeff]/g, "");
  if (!s) return null;
  s = s.replace(/^[a-z][a-z0-9+.-]*:\/\//i, "").replace(/^\/\//, "");
  s = s.replace(/^[^/?#@]*@/, "");
  s = s.split(/[/?#\\]/)[0];
  if (s.startsWith("[")) {
    const i = s.indexOf("]");
    return i > 0 ? s.slice(1, i) : null;
  }
  s = s.replace(/:\d*$/, "").replace(/\.$/, "");
  return s || null;
}

const privateOpt = bo("privateDomains", false, [
  "Treat private suffixes (github.io, blogspot.com, s3.amazonaws.com) as public suffixes, so user.github.io is a registrable domain.",
  "ចាត់ suffix ឯកជន (github.io blogspot.com s3.amazonaws.com) ជា public suffix ដូច្នេះ user.github.io ជាដូមេនចុះឈ្មោះ។",
]);

function unicodeSafe(h: string): string {
  try {
    return toAsciiHost(h);
  } catch {
    return h.toLowerCase();
  }
}

type Pick = (h: Awaited<ReturnType<typeof hostInfo>>, host: string) => Record<string, unknown>;

function extractor(
  kh: string,
  ov: Pair,
  use: Pair,
  s: readonly [Record<string, string | boolean | number>, Record<string, string | boolean | number>],
  rel: string[],
  pick: Pick,
  extra: Pair = ["", ""],
) {
  return mk({
    kh,
    ov,
    use,
    lim: [`${PSL_LIMIT[0]} ${extra[0]}`.trim(), `${PSL_LIMIT[1]} ${extra[1]}`.trim()],
    opts: [privateOpt],
    s: [s[0], s[1]],
    rel,
    refs: REFS,
    run: (o: Opts, text: string) =>
      perLine(text, async (line) => {
        const host = hostOf(line);
        if (!host) return { input: clip(line, 120), valid: false, reason: "no host found" };
        const ascii = unicodeSafe(host);
        const h = await hostInfo(ascii, o.bool("privateDomains"));
        return { input: clip(line, 120), host: ascii, ...pick(h, host) };
      }),
  });
}

// ------------------------------------------------------------------------------------------------- validation
export interface DomainCheck {
  valid: boolean;
  problems: string[];
  labels: number;
  length: number;
}

export function checkDomain(
  host: string,
  opts: { underscore: boolean; allowIp: boolean; singleLabel: boolean; idn: boolean },
): DomainCheck {
  const problems: string[] = [];
  let h = host;
  if (h.endsWith(".")) h = h.slice(0, -1);
  if (!h) return { valid: false, problems: ["empty name"], labels: 0, length: 0 };
  if (
    opts.allowIp &&
    ((/^\d{1,3}(\.\d{1,3}){3}$/.test(h) && h.split(".").every((o) => Number(o) <= 255)) || (h.includes(":") && /^[0-9a-f:.]+$/i.test(h)))
  )
    return { valid: true, problems: [], labels: 1, length: h.length };
  let a = h;
  if (/[^\x00-\x7f]/.test(h)) {
    if (!opts.idn) problems.push("contains non-ASCII characters (enable IDN to convert to Punycode first)");
    else {
      try {
        a = toAsciiHost(h);
      } catch {
        problems.push("cannot be converted to Punycode");
      }
    }
  }
  const labels = a.split(".");
  if (a.length > 253) problems.push(`name is ${a.length} characters; the limit is 253`);
  if (!opts.singleLabel && labels.length < 2) problems.push("needs at least two labels (a name and a TLD)");
  labels.forEach((l, i) => {
    const n = i + 1;
    if (!l) problems.push(`label ${n} is empty (two dots in a row or a leading dot)`);
    else {
      if (l.length > 63) problems.push(`label ${n} is ${l.length} characters; the limit is 63`);
      const body = opts.underscore ? /^[a-z0-9_-]+$/i : /^[a-z0-9-]+$/i;
      if (!body.test(l))
        problems.push(
          `label ${n} ("${clip(l, 20)}") has characters other than letters, digits and hyphen${opts.underscore ? " or underscore" : ""}`,
        );
      if (l.startsWith("-") || l.endsWith("-")) problems.push(`label ${n} starts or ends with a hyphen`);
      if (/^..--/.test(l) && !/^xn--/i.test(l))
        problems.push(`label ${n} has hyphens in positions 3 and 4 but is not an xn-- label (reserved by RFC 5891)`);
    }
  });
  const tld = labels[labels.length - 1];
  if (tld && /^\d+$/.test(tld) && labels.length > 1)
    problems.push("the last label is all digits, which looks like an IP address and is not a valid TLD");
  return { valid: problems.length === 0, problems, labels: labels.length, length: a.length };
}

const checkOpts = [
  bo("allowUnderscore", false, [
    "Allow underscores (valid in DNS names such as _dmarc, not in host names).",
    "អនុញ្ញាត underscore (ត្រឹមត្រូវក្នុងឈ្មោះ DNS ដូចជា _dmarc មិនមែនក្នុងឈ្មោះ host ទេ)។",
  ]),
  bo("convertIdn", true, ["Convert Unicode names to Punycode before checking.", "បម្លែងឈ្មោះ Unicode ទៅ Punycode មុនពិនិត្យ។"]),
];

const validator = (kind: "domain" | "host") =>
  mk({
    kh: kind === "domain" ? "កម្មវិធីផ្ទៀងផ្ទាត់ឈ្មោះដូមេន" : "កម្មវិធីផ្ទៀងផ្ទាត់ឈ្មោះ host",
    ov:
      kind === "domain"
        ? [
            "Checks a domain name against RFC 1035 and RFC 1123 syntax: total length 253, labels 1 to 63 characters of letters, digits and hyphens, no leading or trailing hyphen, at least two labels, non-numeric TLD, with Unicode names checked through Punycode.",
            "ពិនិត្យឈ្មោះដូមេនតាមវាក្យសម្ព័ន្ធ RFC 1035 និង RFC 1123៖ ប្រវែងសរុប 253 label 1 ដល់ 63 តួអក្សរនៃអក្សរ ខ្ទង់ និងសញ្ញាដក មិនចាប់ផ្តើម ឬបញ្ចប់ដោយសញ្ញាដក យ៉ាងតិចពីរ label TLD មិនមែនលេខ ហើយឈ្មោះ Unicode ពិនិត្យតាម Punycode។",
          ]
        : [
            "Checks a host name as used in a URL: a domain name, a single-label name such as localhost, an IPv4 address or a bracketed IPv6 address, with the same label rules as RFC 1123.",
            "ពិនិត្យឈ្មោះ host ដូចប្រើក្នុង URL៖ ឈ្មោះដូមេន ឈ្មោះ label តែមួយដូចជា localhost អាសយដ្ឋាន IPv4 ឬ IPv6 ក្នុងដង្កៀប ជាមួយក្បួន label ដូច RFC 1123។",
          ],
    use: [
      "Use it for form validation rules, config review and bulk list cleaning; the reasons tell you what to fix.",
      "ប្រើសម្រាប់ច្បាប់ផ្ទៀងផ្ទាត់ទម្រង់ ការពិនិត្យ config និងការសម្អាតបញ្ជីជាបណ្តុំ៖ មូលហេតុប្រាប់អ្វីដែលត្រូវកែ។",
    ],
    lim: [
      `Syntax only: a valid name may not exist, and the TLD is not checked against the Public Suffix List. IDNA 2008 context rules and the full UTS 46 mapping are not applied; confusable or mixed-script names are not flagged here. ${kind === "host" ? "" : "Underscores are rejected unless enabled."}`.trim(),
      "វាក្យសម្ព័ន្ធតែប៉ុណ្ណោះ៖ ឈ្មោះត្រឹមត្រូវអាចមិនមាន ហើយ TLD មិនត្រូវបានពិនិត្យនឹង Public Suffix List ទេ។ ក្បួនបរិបទ IDNA 2008 និងការផ្គូផ្គង UTS 46 ពេញលេញមិនត្រូវបានអនុវត្តទេ ឈ្មោះ confusable ឬអក្សរលាយមិនត្រូវបានចង្អុលនៅទីនេះ។",
    ],
    opts:
      kind === "domain"
        ? checkOpts
        : [
            ...checkOpts,
            bo("allowSingleLabel", true, [
              "Accept names with one label (localhost, intranet host).",
              "ទទួលឈ្មោះមាន label មួយ (localhost host intranet)។",
            ]),
          ],
    s:
      kind === "domain"
        ? [
            { input: "example.com\nbad_name.example.com\n-bad.example.com\nexample.c0m1" },
            { input: "bücher.example\n_dmarc.example.com", allowUnderscore: true },
          ]
        : [{ input: "localhost\n192.168.1.1\n[::1]\nexample.com" }, { input: "my host.example\nfoo..bar", convertIdn: false }],
    rel:
      kind === "domain"
        ? ["hostname-validator", "domain-name-normalizer", "internationalized-domain-name-inspector"]
        : ["domain-name-validator", "domain-name-extractor", "domain-name-normalizer"],
    refs: ["rfc1123", "rfc3986", "rfc5890"],
    run: (o: Opts, text: string) =>
      perLine(text, (line) => {
        const host = kind === "host" ? (hostOf(line) ?? line.trim()) : line.trim().replace(/\.$/, "");
        const r = checkDomain(host, {
          underscore: o.bool("allowUnderscore"),
          allowIp: kind === "host",
          singleLabel: kind === "host" && o.bool("allowSingleLabel", true),
          idn: o.bool("convertIdn", true),
        });
        return { input: clip(line, 120), valid: r.valid, labels: r.labels, length: r.length, problems: r.problems };
      }),
  });

export const domainTools: Record<string, UrlTool> = {
  "domain-name-extractor": mk({
    kh: "កម្មវិធីស្រង់ឈ្មោះដូមេន",
    ov: [
      "Extracts the host name from each URL, e-mail address, host:port or bare name, dropping scheme, credentials, port, path, query and fragment, and converts Unicode names to Punycode.",
      "ស្រង់ឈ្មោះ host ពី URL អាសយដ្ឋានអ៊ីមែល host:port ឬឈ្មោះទទេនីមួយៗ ដោយលុប scheme ព័ត៌មានសម្គាល់ port ផ្លូវ query និង fragment ហើយបម្លែងឈ្មោះ Unicode ទៅ Punycode។",
    ],
    use: ["Use it to turn links or e-mail addresses into a list of hosts.", "ប្រើដើម្បីបម្លែងតំណ ឬអាសយដ្ឋានអ៊ីមែលទៅជាបញ្ជី host។"],
    lim: [
      "Reads the host by structure only (no public suffix lookup) and accepts anything host-shaped; use the domain validator to check syntax. Lines with several URLs are read as one.",
      "អាន host តាមរចនាសម្ព័ន្ធតែប៉ុណ្ណោះ (គ្មានការស្វែងរក public suffix) ហើយទទួលអ្វីដែលមានរូបរាង host៖ ប្រើកម្មវិធីផ្ទៀងផ្ទាត់ដូមេនដើម្បីពិនិត្យវាក្យសម្ព័ន្ធ។ បន្ទាត់ដែលមាន URL ច្រើនត្រូវបានអានជាមួយ។",
    ],
    s: [
      { input: "https://user:pw@www.Example.com:8443/a?b=1#c\nmailto:bob@mail.example.org\nexample.net/path" },
      { input: "https://bücher.example/x" },
    ],
    rel: ["root-domain-extractor", "domain-name-validator", "bulk-url-domain-extractor"],
    refs: ["rfc3986", "rfc1123", "whatwg-url"],
    run: (_o: Opts, text: string) =>
      perLine(text, (line) => {
        const h = hostOf(line);
        if (!h) return { input: clip(line, 120), found: false };
        return { input: clip(line, 120), host: unicodeSafe(h), unicodeHost: toUnicodeHost(unicodeSafe(h)) };
      }),
  }),
  "root-domain-extractor": extractor(
    "កម្មវិធីស្រង់ដូមេនឫសគល់",
    [
      "Returns the root domain of each host: the registrable domain one label to the left of the public suffix (www.blog.example.co.uk gives example.co.uk) and the name label before the suffix.",
      "ត្រឡប់ដូមេនឫសនៃ host នីមួយៗ៖ ដូមេនចុះឈ្មោះមួយ label ខាងឆ្វេង public suffix (www.blog.example.co.uk ផ្តល់ example.co.uk) និង label ឈ្មោះមុន suffix។",
    ],
    ["Use it to group traffic or links by site, not by sub-site.", "ប្រើដើម្បីដាក់ក្រុមចរាចរណ៍ ឬតំណតាមគេហទំព័រ មិនមែនតាមគេហទំព័រកូន។"],
    [{ input: "www.blog.example.co.uk\nhttps://a.b.example.com/x" }, { input: "user.github.io", privateDomains: true }],
    ["registrable-domain-extractor", "subdomain-extractor", "public-suffix-detector"],
    (h) => ({
      rootDomain: h.domain,
      nameLabel: h.domain && h.publicSuffix ? h.domain.slice(0, h.domain.length - h.publicSuffix.length - 1) : null,
      note: h.isIp
        ? "IP address: no domain"
        : h.domain
          ? undefined
          : "no registrable domain (the host is itself a public suffix or has no known suffix)",
    }),
  ),
  "registrable-domain-extractor": extractor(
    "កម្មវិធីស្រង់ដូមេនចុះឈ្មោះបាន",
    [
      "Returns the registrable domain (eTLD+1) with the public suffix it was built on, its kind (ICANN or private) and whether a rule matched or the default rule applied.",
      "ត្រឡប់ដូមេនចុះឈ្មោះបាន (eTLD+1) ជាមួយ public suffix ដែលវាស្អាងលើ ប្រភេទរបស់វា (ICANN ឬឯកជន) និងថាតើក្បួនមួយត្រូវគ្នា ឬក្បួនលំនាំដើមត្រូវបានអនុវត្ត។",
    ],
    [
      "Use it for cookie scope, same-site checks, brand monitoring and allow-lists.",
      "ប្រើសម្រាប់វិសាលភាពខូគី ការពិនិត្យ same-site ការត្រួតពិនិត្យម៉ាក និងបញ្ជីអនុញ្ញាត។",
    ],
    [{ input: "https://www.example.co.uk/\nshop.example.com.au" }, { input: "me.blogspot.com\nme.blogspot.com", privateDomains: true }],
    ["root-domain-extractor", "public-suffix-detector", "subdomain-extractor"],
    (h) => ({
      registrableDomain: h.domain,
      publicSuffix: h.publicSuffix,
      suffixKind: h.isIcann ? "ICANN" : h.isPrivate ? "private" : "unknown (default rule)",
      ruleMatched: h.knownSuffix,
    }),
  ),
  "subdomain-extractor": extractor(
    "កម្មវិធីស្រង់ដូមេនរង",
    [
      "Returns the subdomain part (everything left of the registrable domain), its labels from right to left and its depth.",
      "ត្រឡប់ផ្នែកដូមេនរង (អ្វីៗនៅខាងឆ្វេងដូមេនចុះឈ្មោះបាន) label របស់វាពីស្តាំទៅឆ្វេង និងជម្រៅរបស់វា។",
    ],
    [
      "Use it to inventory hosts of a site or to spot deep, generated-looking names.",
      "ប្រើដើម្បីរៀបបញ្ជី host នៃគេហទំព័រ ឬរកឈ្មោះជ្រៅដែលមើលទៅដូចបង្កើតដោយម៉ាស៊ីន។",
    ],
    [{ input: "a.b.c.example.co.uk\nwww.example.com\nexample.com" }, { input: "x.y.github.io", privateDomains: true }],
    ["root-domain-extractor", "registrable-domain-extractor", "domain-name-extractor"],
    (h) => ({
      subdomain: h.subdomain || null,
      labels: h.subdomain ? h.subdomain.split(".").reverse() : [],
      depth: h.subdomain ? h.subdomain.split(".").length : 0,
      registrableDomain: h.domain,
    }),
  ),
  "top-level-domain-extractor": extractor(
    "កម្មវិធីស្រង់ដូមេនកម្រិតកំពូល",
    [
      "Returns the last label (the TLD) and the full public suffix (co.uk), and notes whether the TLD is two letters (country-code shaped), Punycode (internationalized) or another form.",
      "ត្រឡប់ label ចុងក្រោយ (TLD) និង public suffix ពេញ (co.uk) ហើយកត់សម្គាល់ថា TLD មានពីរអក្សរ (រូបរាងកូដប្រទេស) Punycode (អន្តរជាតិ) ឬទម្រង់ផ្សេង។",
    ],
    ["Use it to count or filter links by TLD.", "ប្រើដើម្បីរាប់ ឬត្រងតំណតាម TLD។"],
    [{ input: "https://example.co.uk/\nexample.travel\nexample.xn--p1ai" }, { input: "foo.test\nbar.invalidtld" }],
    ["public-suffix-detector", "registrable-domain-extractor", "domain-name-extractor"],
    (h) => ({
      tld: h.tld,
      publicSuffix: h.publicSuffix,
      shape: /^xn--/.test(h.tld)
        ? "internationalized (Punycode)"
        : /^[a-z]{2}$/.test(h.tld)
          ? "two letters (country-code shaped)"
          : /^\d+$/.test(h.tld)
            ? "numeric (not a TLD)"
            : "letters (generic or other)",
      inPublicSuffixList: h.knownSuffix,
    }),
    [
      "Two-letter TLDs are described by their shape only: this tool does not classify them as country codes from a table.",
      "TLD ពីរអក្សរត្រូវបានពិពណ៌នាតាមរូបរាងតែប៉ុណ្ណោះ៖ ឧបករណ៍នេះមិនចាត់ថ្នាក់វាជាកូដប្រទេសពីតារាងទេ។",
    ],
  ),
  "public-suffix-detector": extractor(
    "កម្មវិធីរក public suffix",
    [
      "Finds the public suffix of each host (the part under which people register names), says whether it comes from the ICANN or the private section of the list, and shows the registrable domain.",
      "រក public suffix នៃ host នីមួយៗ (ផ្នែកដែលមនុស្សចុះឈ្មោះនៅក្រោម) ប្រាប់ថាវាមកពីផ្នែក ICANN ឬឯកជននៃបញ្ជី ហើយបង្ហាញដូមេនចុះឈ្មោះបាន។",
    ],
    [
      "Use it to understand why a.b.co.uk and a.github.io behave differently for cookies and same-site.",
      "ប្រើដើម្បីយល់ពីមូលហេតុដែល a.b.co.uk និង a.github.io ដំណើរការខុសគ្នាសម្រាប់ខូគី និង same-site។",
    ],
    [{ input: "foo.bar.co.uk\nfoo.github.io\nexample.com" }, { input: "foo.github.io", privateDomains: true }],
    ["registrable-domain-extractor", "top-level-domain-extractor", "root-domain-extractor"],
    (h) => ({
      publicSuffix: h.publicSuffix,
      section: h.isIcann ? "ICANN" : h.isPrivate ? "private" : "none (unlisted: default rule)",
      registrableDomain: h.domain,
      isIp: h.isIp,
    }),
  ),
  "domain-name-validator": validator("domain"),
  "hostname-validator": validator("host"),
  "domain-name-normalizer": mk({
    kh: "កម្មវិធីធ្វើឈ្មោះដូមេនឱ្យមានស្តង់ដារ",
    ov: [
      "Normalizes a domain: trims, lowercases, converts to Punycode (ASCII) or Unicode, removes the trailing dot and optionally the www prefix and port, so two spellings of the same name compare equal.",
      "ធ្វើឈ្មោះដូមេនឱ្យមានស្តង់ដារ៖ កាត់ អក្សរតូច បម្លែងទៅ Punycode (ASCII) ឬ Unicode លុបចំណុចចុង និងជម្រើស www និង port ដូច្នេះការសរសេរពីរនៃឈ្មោះដូចគ្នាប្រៀបធៀបស្មើគ្នា។",
    ],
    use: ["Use it before storing, deduplicating or comparing domains.", "ប្រើមុនរក្សាទុក លុបស្ទួន ឬប្រៀបធៀបដូមេន។"],
    lim: [
      "Uses NFC and per-label Punycode, not the full UTS 46 mapping (case folding of special letters, deviation characters and bidi rules are not applied), so rare names may differ from what a browser resolves. A name that normalizes to the same text is not proof it is the same site.",
      "ប្រើ NFC និង Punycode ក្នុងមួយ label មិនមែនការផ្គូផ្គង UTS 46 ពេញលេញទេ (ការបត់អក្សរពិសេស តួអក្សរដែលខុសប្លែក និងច្បាប់ bidi មិនត្រូវបានអនុវត្ត) ដូច្នេះឈ្មោះកម្រអាចខុសពីអ្វីដែលកម្មវិធីរុករកដោះស្រាយ។ ឈ្មោះដែលធ្វើស្តង់ដារទៅអត្ថបទដូចគ្នាមិនមែនជាភស្តុតាងថាជាគេហទំព័រដូចគ្នាទេ។",
    ],
    opts: [
      se("form", ["ascii", "unicode"], "ascii", ["Output form.", "ទម្រង់លទ្ធផល។"]),
      bo("removeWww", false, ["Remove a leading www.", "លុប www នៅដើម។"]),
      bo("removePort", true, ["Remove a :port suffix.", "លុបបច្ច័យ :port។"]),
    ],
    s: [{ input: "WWW.Example.COM.\nBÜCHER.example:443" }, { input: "xn--bcher-kva.example", form: "unicode", removeWww: true }],
    rel: ["domain-name-comparison", "domain-name-validator", "internationalized-domain-name-inspector"],
    refs: ["rfc5890", "rfc3492", "unicode-uts46"],
    run: (o: Opts, text: string) =>
      perLine(text, (line) => {
        let h = hostOf(line);
        if (!h) return { input: clip(line, 120), found: false };
        if (!o.bool("removePort", true))
          h = line
            .trim()
            .replace(/^[a-z][a-z0-9+.-]*:\/\//i, "")
            .split(/[/?#]/)[0];
        let a = unicodeSafe(h.normalize("NFC")).replace(/\.+$/, "");
        if (o.bool("removeWww") && /^www\./.test(a)) a = a.slice(4);
        return {
          input: clip(line, 120),
          normalized: o.choice("form", ["ascii", "unicode"] as const, "ascii") === "unicode" ? toUnicodeHost(a) : a,
          ascii: a,
          changed: a !== line.trim(),
        };
      }),
  }),
  "domain-name-comparison": mk({
    kh: "កម្មវិធីប្រៀបធៀបឈ្មោះដូមេន",
    ov: [
      "Compares two domains (the box and the second field) after normalization and reports whether they are identical, differ only by case, trailing dot, www or Unicode/Punycode spelling, share a registrable domain, or are different.",
      "ប្រៀបធៀបដូមេនពីរ (ប្រអប់ និងវាលទីពីរ) បន្ទាប់ពីធ្វើស្តង់ដារ ហើយរាយការណ៍ថាវាដូចគ្នា ខុសគ្នាតែអក្សរធំតូច ចំណុចចុង www ឬការសរសេរ Unicode/Punycode មានដូមេនចុះឈ្មោះបាន ដូចគ្នា ឬខុសគ្នា។",
    ],
    use: [
      "Use it to check that two spellings of a host really are the same name, or to see when they are only related.",
      "ប្រើដើម្បីពិនិត្យថាការសរសេរពីរនៃ host ពិតជាឈ្មោះដូចគ្នា ឬមើលថាពេលណាវាគ្រាន់តែទាក់ទងគ្នា។",
    ],
    lim: PSL_LIMIT,
    opts: [{ name: "other", type: "text", default: "", desc: ["The second domain or URL.", "ដូមេន ឬ URL ទីពីរ។"] }, privateOpt],
    s: [
      { input: "www.Example.com.", other: "example.com" },
      { input: "blog.example.co.uk", other: "shop.example.co.uk" },
    ],
    rel: ["domain-name-normalizer", "internationalized-domain-name-inspector", "registrable-domain-extractor"],
    refs: REFS,
    run: async (o: Opts, text: string) => {
      const a0 = hostOf(readLines(text, true)[0] ?? "");
      const b0 = hostOf(o.str("other", "") ?? "");
      if (!a0 || !b0) fail("bNeedValue");
      const a = unicodeSafe(a0).replace(/\.+$/, "");
      const b = unicodeSafe(b0).replace(/\.+$/, "");
      const strip = (s: string) => s.replace(/^www\./, "");
      const [ia, ib] = [await hostInfo(a, o.bool("privateDomains")), await hostInfo(b, o.bool("privateDomains"))];
      const hasUnicode = (host: string) => /[^\x00-\x7f]/.test(host);
      const relation =
        a0 === b0
          ? "identical text"
          : a === b
            ? hasUnicode(a0) !== hasUnicode(b0)
              ? "same name, Unicode versus Punycode spelling"
              : "same name (case or trailing dot differs)"
            : strip(a) === strip(b)
              ? "same name apart from www"
              : ia.domain && ia.domain === ib.domain
                ? "different hosts of the same registrable domain"
                : "different names";
      return {
        first: a,
        second: b,
        relation,
        equalAfterNormalization: a === b,
        equalIgnoringWww: strip(a) === strip(b),
        sameRegistrableDomain: !!ia.domain && ia.domain === ib.domain,
        registrableDomains: [ia.domain, ib.domain],
      };
    },
  }),
  "internationalized-domain-name-inspector": mk({
    kh: "កម្មវិធីពិនិត្យឈ្មោះដូមេនអន្តរជាតិ",
    ov: [
      "Breaks an internationalized domain into labels and shows each one's Unicode and Punycode forms, scripts, code points, NFC/NFKC changes, hidden characters, confusable look-alikes and length in characters and bytes.",
      "បំបែកដូមេនអន្តរជាតិជា label ហើយបង្ហាញទម្រង់ Unicode និង Punycode របស់នីមួយៗ អក្សរ code point ការផ្លាស់ប្តូរ NFC/NFKC តួអក្សរលាក់ តួស្រដៀងគ្នា (confusable) និងប្រវែងជាតួអក្សរ និងបៃ។",
    ],
    use: [
      "Use it to examine a suspicious or unfamiliar name, or to see what an xn-- label really says.",
      "ប្រើដើម្បីពិនិត្យឈ្មោះគួរឱ្យសង្ស័យ ឬមិនធ្លាប់ស្គាល់ ឬមើលថា label xn-- ពិតជាចែងអ្វី។",
    ],
    lim: [
      "An inspection of what is in the text, not a ruling: the confusables table is a compact subset of Unicode UTS 39, so a clean result does not prove a name is not a look-alike, and nothing says whether a registry would accept the name.",
      "ការពិនិត្យអ្វីដែលមាននៅក្នុងអត្ថបទ មិនមែនការសម្រេចទេ៖ តារាង confusable ជាសំណុំរងតូចនៃ Unicode UTS 39 ដូច្នេះលទ្ធផលស្អាតមិនបញ្ជាក់ថាឈ្មោះមិនមែនជាការក្លែងបន្លំទេ ហើយគ្មានអ្វីប្រាប់ថាការចុះបញ្ជីនឹងទទួលឈ្មោះនោះទេ។",
    ],
    s: [{ input: "bücher.example" }, { input: "xn--80ak6aa92e.com" }],
    rel: ["url-homograph-detector", "url-punycode-security-analyzer", "domain-name-normalizer"],
    refs: ["rfc3492", "rfc5890", "unicode-uts39", "unicode-uts46"],
    run: (_o: Opts, text: string) =>
      perLine(text, (line) => {
        const h = hostOf(line, true) ?? line.trim();
        const uni = toUnicodeHost(h.normalize("NFC")).toLowerCase();
        let ascii = "";
        try {
          ascii = toAsciiHost(uni);
        } catch {
          ascii = "(cannot encode)";
        }
        const enc = new TextEncoder();
        return {
          input: clip(line, 120),
          unicode: uni,
          ascii,
          isInternationalized: /[^\x00-\x7f]/.test(uni),
          nfkcDiffers: uni.normalize("NFKC") !== uni,
          scripts: scriptsOf(uni),
          bytesUtf8: enc.encode(uni).length,
          hidden: findHidden(uni, 50).map((x) => `${hex4(x.cp)} ${x.name}`),
          confusables: findConfusables(uni, 50).map((c) => `${c.char} ${hex4(c.char.codePointAt(0) ?? 0)} looks like ${c.looksLike}`),
          labels: uni.split(".").map((l) => ({
            label: l,
            ascii: unicodeSafe(l),
            characters: [...l].length,
            scripts: scriptsOf(l),
            codePoints: [...l].map((c) => hex4(c.codePointAt(0) ?? 0)).slice(0, 40),
          })),
        };
      }),
  }),
  "domain-list-extractor": mk({
    kh: "កម្មវិធីស្រង់បញ្ជីដូមេន",
    ov: [
      "Finds every domain-looking name in free text (URLs, e-mail addresses, bare names), keeps only those whose last label is in the Public Suffix List, and lists each once, sorted or by frequency.",
      "រកគ្រប់ឈ្មោះដែលមើលទៅដូចដូមេនក្នុងអត្ថបទសេរី (URL អាសយដ្ឋានអ៊ីមែល ឈ្មោះទទេ) រក្សាតែឈ្មោះដែល label ចុងមាននៅក្នុង Public Suffix List ហើយរាយនីមួយៗម្តង តម្រៀប ឬតាមប្រេកង់។",
    ],
    use: [
      "Use it on logs, reports and e-mails to collect the domains they mention.",
      "ប្រើលើកំណត់ហេតុ របាយការណ៍ និងអ៊ីមែល ដើម្បីប្រមូលដូមេនដែលពួកគេនិយាយ។",
    ],
    lim: [
      `Pattern based: file names such as app.js can look like domains when .js is a listed TLD, and names split across lines are missed. ${PSL_LIMIT[0]}`,
      `ផ្អែកលើលំនាំ៖ ឈ្មោះឯកសារដូចជា app.js អាចមើលទៅដូចដូមេនពេល .js ជា TLD ក្នុងបញ្ជី ហើយឈ្មោះដែលបំបែកលើបន្ទាត់ត្រូវខកខាន។ ${PSL_LIMIT[1]}`,
    ],
    opts: [
      se("level", ["host", "registrable"], "host", ["List full hosts or registrable domains.", "រាយ host ពេញ ឬដូមេនចុះឈ្មោះបាន។"]),
      se("sort", ["alphabetical", "frequency", "first-seen"], "alphabetical", ["Order of the list.", "លំដាប់បញ្ជី។"]),
      bo("withCounts", false, ["Show a count for each domain.", "បង្ហាញចំនួនសម្រាប់ដូមេននីមួយៗ។"]),
      bo("onlyKnownTld", true, ["Keep only names whose TLD is in the Public Suffix List.", "រក្សាតែឈ្មោះដែល TLD នៅក្នុង Public Suffix List។"]),
    ],
    s: [
      { input: "Visit https://www.example.com/a and mail bob@mail.example.org. Also see docs.example.net, app.js and foo.invalidtld." },
      { input: "a.example.com a.example.com b.test.co.uk", level: "registrable", sort: "frequency", withCounts: true },
    ],
    rel: ["domain-list-duplicate-remover", "bulk-url-domain-extractor", "domain-name-extractor"],
    refs: REFS,
    run: async (o: Opts, text: string) => {
      const found: string[] = [];
      const re = /(?:[\p{L}\p{N}](?:[\p{L}\p{N}-]{0,61}[\p{L}\p{N}])?\.){1,10}[\p{L}\p{N}][\p{L}\p{N}-]{0,61}[\p{L}\p{N}]/gu;
      for (const m of text.slice(0, 5_000_000).matchAll(re)) {
        found.push(unicodeSafe(m[0]));
        if (found.length >= 100_000) break;
      }
      const level = o.choice("level", ["host", "registrable"] as const, "host");
      const vals: string[] = [];
      let skipped = 0;
      for (const h of found) {
        const i = await hostInfo(h);
        if (o.bool("onlyKnownTld", true) && !i.knownSuffix) {
          skipped += 1;
          continue;
        }
        vals.push(level === "registrable" ? (i.domain ?? h) : h);
      }
      let rows = tally(vals);
      const sort = o.choice("sort", ["alphabetical", "frequency", "first-seen"] as const, "alphabetical");
      if (sort === "alphabetical") rows = [...rows].sort((a, b) => (a.value < b.value ? -1 : 1));
      else if (sort === "first-seen") rows = [...new Set(vals)].map((value) => ({ value, count: vals.filter((v) => v === value).length }));
      return out(rows.map((r) => (o.bool("withCounts") ? `${r.value}\t${r.count}` : r.value)).join("\n"), "domains.txt", {
        domains: rows.length,
        mentions: vals.length,
        skippedUnknownTld: skipped,
      });
    },
  }),
  "domain-list-duplicate-remover": mk({
    kh: "កម្មវិធីលុបដូមេនស្ទួនពីបញ្ជី",
    ov: [
      "Removes duplicate domains from a list after normalization (case, trailing dot, Unicode versus Punycode and optionally www), keeping the first spelling or the normalized one, and reports the duplicates removed.",
      "លុបដូមេនស្ទួនពីបញ្ជីបន្ទាប់ពីធ្វើស្តង់ដារ (អក្សរធំតូច ចំណុចចុង Unicode ទល់នឹង Punycode និងជម្រើស www) ដោយរក្សាការសរសេរដំបូង ឬទម្រង់ស្តង់ដារ ហើយរាយការណ៍ស្ទួនដែលបានលុប។",
    ],
    use: ["Use it to merge blocklists, allow-lists and crawl seeds.", "ប្រើដើម្បីបញ្ចូលបញ្ជីរារាំង បញ្ជីអនុញ្ញាត និងចំណុចចាប់ផ្តើម crawl។"],
    lim: [
      "Syntax-level comparison only: example.com and www.example.com stay separate unless you ignore www, and two different names are never merged because they share a registrable domain.",
      "ការប្រៀបធៀបកម្រិតវាក្យសម្ព័ន្ធតែប៉ុណ្ណោះ៖ example.com និង www.example.com នៅដាច់ដោយឡែក លុះត្រាតែអ្នកមិនអើពើ www ហើយឈ្មោះពីរខុសគ្នាមិនដែលត្រូវបានបញ្ចូលគ្នាដោយសារវាមានដូមេនចុះឈ្មោះបាន ដូចគ្នាទេ។",
    ],
    opts: [
      bo("ignoreWww", false, ["Treat www.example.com and example.com as the same.", "ចាត់ www.example.com និង example.com ថាដូចគ្នា។"]),
      se("output", ["first", "normalized"], "first", [
        "Keep the first spelling or write the normalized ASCII name.",
        "រក្សាការសរសេរដំបូង ឬសរសេរឈ្មោះ ASCII ស្តង់ដារ។",
      ]),
      bo("sort", false, ["Sort the result.", "តម្រៀបលទ្ធផល។"]),
    ],
    s: [
      { input: "Example.com\nexample.com.\nwww.example.com\nbücher.example\nxn--bcher-kva.example" },
      { input: "www.a.test\na.test\nb.test", ignoreWww: true, output: "normalized" },
    ],
    rel: ["domain-list-extractor", "url-duplicate-remover", "domain-name-normalizer"],
    refs: ["rfc5890", "rfc3492", "rfc1123"],
    run: (o: Opts, text: string) => {
      const ls = readLines(text, false);
      const seen = new Map<string, string>();
      for (const l of ls) {
        const h = hostOf(l) ?? l.trim();
        let k = unicodeSafe(h).replace(/\.+$/, "");
        if (o.bool("ignoreWww") && k.startsWith("www.")) k = k.slice(4);
        if (!seen.has(k)) seen.set(k, l.trim());
      }
      let res = [...seen.entries()].map(([k, v]) =>
        o.choice("output", ["first", "normalized"] as const, "first") === "normalized" ? k : v,
      );
      if (o.bool("sort")) res = res.sort();
      return out(res.join("\n"), "unique-domains.txt", {
        inputLines: ls.length,
        unique: res.length,
        duplicatesRemoved: ls.length - res.length,
      });
    },
  }),
};
