/* Network tools: DNS lookups, TLS configuration and RDAP domain data. */
import type { DnsScanResult, DnsType, TlsScanResult } from "@/features/scanner";
import type { Opts } from "../../shared/opts";
import { inputD, invalid, opt, tool } from "../core/c-kit";
import { NOT_SEEN, domainOf, failText, fetchDns, fetchRdap, fetchTls, hostOf, isIp, targetUrl, type RdapResult } from "../core/c-net";
import type { Pair, Sample, UrlTool } from "../core/spec";

const SCAN_LIMIT: Pair = [
  "The lookup is made by the ShadowTools server through public resolvers, so answers can differ from your own resolver (caches, split-horizon DNS, geo DNS).",
  "ការ lookup ត្រូវបានធ្វើដោយម៉ាស៊ីនបម្រើ ShadowTools តាម resolver សាធារណៈ ដូច្នេះចម្លើយអាចខុសពី resolver របស់អ្នក (cache, split-horizon DNS, geo DNS)។",
];
const lim = (a: Pair, b: Pair): Pair => [`${a[0]} ${b[0]}`, `${a[1]} ${b[1]}`];

const DNS_TYPES: DnsType[] = ["A", "AAAA", "CNAME", "MX", "TXT", "NS", "SOA", "CAA", "PTR"];
const dnsRows = (r: DnsScanResult) =>
  r.results.map((t) => ({ type: t.type, status: t.status, records: t.records.map((x) => ({ name: x.name, ttl: x.ttl, data: x.data })) }));

const dnsTool = (
  kh: string,
  ov: Pair,
  use: Pair,
  limit: Pair,
  related: string[],
  samples: [Sample, Sample],
  run: (o: Opts, text: string) => Promise<Record<string, unknown>>,
  options: ReturnType<typeof opt>[] = [],
): UrlTool =>
  tool({
    kh,
    ov,
    use,
    limit: lim(limit, SCAN_LIMIT),
    input: true,
    volatile: true,
    options: [
      inputD(["The domain name (a URL is also accepted: its host is used).", "ឈ្មោះដែន (ក៏ទទួល URL ដែរ៖ host របស់វាត្រូវបានប្រើ)។"]),
      ...options,
    ],
    samples,
    related,
    refs: ["rfc1123", "rfc3986", "iana-tld"],
    run,
  });

const ptrName = (ip: string): string => ip;

export function tlsReport(r: TlsScanResult): Record<string, unknown> {
  const leaf = r.certificates[0];
  const issues: string[] = [];
  const weak = Object.entries(r.protocols)
    .filter(([k, v]) => v === true && /^(SSLv|TLSv1(\.0|\.1)?$)/i.test(k))
    .map(([k]) => k);
  if (weak.length) issues.push(`old protocol versions still accepted: ${weak.join(", ")}`);
  if (r.trust && !r.trust.trusted) issues.push(`certificate not trusted${r.trust.errorCode ? ` (${r.trust.errorCode})` : ""}`);
  if (r.trust && !r.trust.hostnameMatches) issues.push("the certificate does not match the host name");
  if (!r.chainComplete) issues.push("the certificate chain is incomplete (intermediate missing)");
  if (r.daysToExpiry !== null && r.daysToExpiry < 0) issues.push("the certificate has expired");
  else if (r.daysToExpiry !== null && r.daysToExpiry < 14) issues.push(`the certificate expires in ${r.daysToExpiry} days`);
  if (r.hsts && r.hsts.checked && !r.hsts.present) issues.push("no HSTS header on https");
  return {
    outcome: r.outcome,
    host: r.host,
    port: r.port,
    address: r.remoteAddress,
    negotiated: r.negotiated,
    http2: r.alpn?.http2 ?? null,
    protocolsAccepted: r.protocols,
    certificate: leaf
      ? {
          subject: leaf.subject,
          issuer: leaf.issuer,
          validFrom: leaf.notBefore,
          validTo: leaf.notAfter,
          daysToExpiry: leaf.daysToExpiry,
          names: leaf.sans.map((s) => s.value),
          key: `${leaf.keyAlgorithm} ${leaf.keySize}`,
          signature: leaf.signatureAlgorithm,
          selfSigned: leaf.selfSigned,
        }
      : null,
    chainLength: r.certificates.length,
    chainComplete: r.chainComplete,
    trusted: r.trust?.trusted ?? null,
    hostnameMatches: r.trust?.hostnameMatches ?? null,
    hsts: r.hsts,
    partial: r.partial,
    issues,
    notSeen: [
      ...NOT_SEEN.slice(0, 1),
      "certificate transparency logs, OCSP stapling and revocation status",
      "what other clients (older browsers, other regions) negotiate",
    ],
  };
}

// ------------------------------------------------------------------------------------------------- RDAP
const OUTCOME_TEXT: Record<string, string> = {
  OK: "RDAP answered with registration data.",
  NOT_FOUND: "Not found in RDAP (likely unregistered; not a guarantee).",
  RATE_LIMITED: "The RDAP server asked to slow down. Try again later.",
  UPSTREAM_ERROR: "The RDAP server returned an error.",
  REDIRECT_BLOCKED: "The RDAP server redirected to an address that is not allowed.",
  TOO_LARGE: "The RDAP answer was too large.",
  INVALID_RESPONSE: "The RDAP answer could not be read.",
  CONNECT_FAILED: "The RDAP server could not be reached.",
  TIMEOUT: "The RDAP server did not answer in time.",
};
const STATUS_TEXT: Record<string, string> = {
  "client transfer prohibited": "the registrar blocks transfers to another registrar (normal lock)",
  "client update prohibited": "the registrar blocks changes (normal lock)",
  "client delete prohibited": "the registrar blocks deletion (normal lock)",
  "server transfer prohibited": "the registry blocks transfers",
  "server update prohibited": "the registry blocks changes",
  "server delete prohibited": "the registry blocks deletion",
  "client hold": "the registrar has put the domain on hold: it does not resolve",
  "server hold": "the registry has put the domain on hold: it does not resolve",
  "redemption period": "deleted by the owner, can still be restored for a fee",
  "pending delete": "will be released soon",
  "pending transfer": "a transfer is in progress",
  active: "registered and in use",
  ok: "registered and in use",
  inactive: "registered but has no name servers",
};
const days = (iso: string | null): number | null => (iso ? Math.floor((Date.parse(iso) - Date.now()) / 86_400_000) : null);
const common = (r: RdapResult) => ({
  domain: r.domain,
  unicodeName: r.unicodeName,
  outcome: r.outcome,
  outcomeText: OUTCOME_TEXT[r.outcome] ?? r.outcome,
  registrationStatus: r.status,
  source: r.source,
  queryMs: r.totalMs,
});
const HINT: Pair = [
  "A domain that is not found in RDAP is a hint, not a guarantee: the registry may use a different RDAP server, restrict data, or the name may be reserved or blocked.",
  "ដែនដែលរកមិនឃើញក្នុង RDAP គឺជាសញ្ញាណែនាំ មិនមែនការធានាទេ៖ registry អាចប្រើម៉ាស៊ីនបម្រើ RDAP ផ្សេង កំណត់ទិន្នន័យ ឬឈ្មោះអាចត្រូវបានរក្សាទុក ឬរារាំង។",
];
const RDAP_LIMIT = lim(
  [
    "Registration data comes from the public RDAP service of the registry (through rdap.org). Contact details are not shown, many registries hide them, and some country codes have no RDAP.",
    "ទិន្នន័យចុះបញ្ជីមកពីសេវា RDAP សាធារណៈរបស់ registry (តាម rdap.org)។ ព័ត៌មានទំនាក់ទំនងមិនត្រូវបានបង្ហាញ ហើយ registry ជាច្រើនលាក់វា ហើយ country code ខ្លះគ្មាន RDAP។",
  ],
  HINT,
);

const rdapTool = (
  kh: string,
  ov: Pair,
  use: Pair,
  extra: Pair,
  related: string[],
  analyze: (r: RdapResult) => Record<string, unknown>,
  samples: [Sample, Sample] = [{ input: "example.com" }, { input: "https://example.org/page" }],
): UrlTool =>
  tool({
    kh,
    ov,
    use,
    limit: lim(extra, RDAP_LIMIT),
    input: true,
    volatile: true,
    options: [
      inputD([
        "The domain name, for example example.com (a URL is also accepted). IP addresses and ports are refused.",
        "ឈ្មោះដែន ឧទាហរណ៍ example.com (ក៏ទទួល URL ដែរ)។ អាសយដ្ឋាន IP និង port ត្រូវបានបដិសេធ។",
      ]),
    ],
    samples,
    related,
    refs: ["rfc7480", "rfc5890", "iana-tld"],
    run: async (_o, text) => {
      const domain = domainOf(text);
      const f = await fetchRdap(domain);
      if (!f.ok) return invalid(failText(f));
      return { ...common(f.res), ...analyze(f.res), hint: f.res.outcome === "NOT_FOUND" ? HINT[0] : null };
    },
  });

function rdapTools(): Record<string, UrlTool> {
  return {
    "domain-rdap-lookup": rdapTool(
      "កម្មវិធី Lookup RDAP នៃដែន",
      [
        "Queries the RDAP service of the registry for a domain and shows the registrar, status codes, dates, name servers and DNSSEC flag.",
        "សួរសេវា RDAP របស់ registry សម្រាប់ដែន ហើយបង្ហាញ registrar កូដស្ថានភាព កាលបរិច្ឆេទ name server និងទង់ DNSSEC។",
      ],
      [
        "Use it to see registration facts of a domain in a standard, structured form.",
        "ប្រើដើម្បីមើលការពិតនៃការចុះបញ្ជីរបស់ដែនក្នុងទម្រង់ស្តង់ដារ និងមានរចនាសម្ព័ន្ធ។",
      ],
      [
        "Shows the data as the registry returns it; names of registrants are not included.",
        "បង្ហាញទិន្នន័យដូចដែល registry ត្រឡប់៖ ឈ្មោះអ្នកចុះបញ្ជីមិនត្រូវបានរួមបញ្ចូលទេ។",
      ],
      ["domain-whois-lookup", "domain-registration-information-checker", "domain-dns-lookup"],
      (r) => ({
        registrar: r.registrar,
        statuses: r.statuses,
        created: r.created,
        updated: r.updated,
        expires: r.expires,
        nameServers: r.nameServers,
        dnssecSigned: r.dnssec,
        note: r.note,
        redirects: r.redirects,
      }),
    ),
    "domain-whois-lookup": rdapTool(
      "កម្មវិធី Lookup WHOIS នៃដែន",
      [
        "Looks up who registered a domain and when, the modern way: through RDAP, the standard that replaces the WHOIS text protocol.",
        "រកថាអ្នកណាចុះបញ្ជីដែន និងពេលណា តាមវិធីទំនើប៖ តាម RDAP ស្តង់ដារដែលជំនួសពិធីការអត្ថបទ WHOIS។",
      ],
      [
        "Use it when you would normally run whois: registrar, creation and expiry date, name servers and status.",
        "ប្រើពេលអ្នកជាធម្មតារត់ whois៖ registrar កាលបរិច្ឆេទបង្កើត និងផុតកំណត់ name server និងស្ថានភាព។",
      ],
      [
        "This is not the port 43 WHOIS protocol and shows no registrant name, e-mail or phone: registries hide them. Some registries have no RDAP service.",
        "នេះមិនមែនជាពិធីការ WHOIS port 43 ទេ ហើយមិនបង្ហាញឈ្មោះអ្នកចុះបញ្ជី អ៊ីមែល ឬទូរស័ព្ទ៖ registry លាក់វា។ registry ខ្លះគ្មានសេវា RDAP។",
      ],
      ["domain-rdap-lookup", "domain-registration-information-checker", "domain-expiration-checker"],
      (r) => ({
        registrar: r.registrar,
        created: r.created,
        updated: r.updated,
        expires: r.expires,
        status: r.statuses,
        nameServers: r.nameServers,
        protocol: "RDAP (not port-43 WHOIS)",
      }),
    ),
    "domain-registration-information-checker": rdapTool(
      "កម្មវិធីពិនិត្យព័ត៌មានចុះបញ្ជីដែន",
      [
        "Explains the registration of a domain: age, registrar, what each status code means, name servers and whether DNSSEC is signed.",
        "ពន្យល់ការចុះបញ្ជីរបស់ដែន៖ អាយុ registrar អត្ថន័យនៃកូដស្ថានភាពនីមួយៗ name server និងថាតើ DNSSEC ត្រូវបានចុះហត្ថលេខាឬអត់។",
      ],
      [
        "Use it to check locks before a transfer and to see whether a domain is on hold.",
        "ប្រើដើម្បីពិនិត្យការចាក់សោមុនផ្ទេរ និងមើលថាដែនត្រូវបានផ្អាកឬអត់។",
      ],
      [
        "Age is counted from the creation date the registry reports; it can be reset by some registries after a deletion.",
        "អាយុត្រូវបានរាប់ពីកាលបរិច្ឆេទបង្កើតដែល registry រាយការណ៍៖ registry ខ្លះអាចកំណត់ឡើងវិញបន្ទាប់ពីការលុប។",
      ],
      ["domain-rdap-lookup", "domain-expiration-checker", "domain-availability-checker"],
      (r) => {
        const age = r.created ? Math.floor((Date.now() - Date.parse(r.created)) / 86_400_000) : null;
        return {
          registrar: r.registrar,
          ageDays: age,
          ageYears: age === null ? null : Math.round((age / 365.25) * 10) / 10,
          statusMeaning: r.statuses.map((s) => ({
            status: s,
            meaning: STATUS_TEXT[s.replace(/([a-z])([A-Z])/g, "$1 $2").toLowerCase()] ?? "see the status code list of ICANN",
          })),
          nameServers: r.nameServers,
          dnssecSigned: r.dnssec,
          resolves: !r.statuses.some((s) => /hold/i.test(s)),
        };
      },
    ),
    "domain-expiration-checker": rdapTool(
      "កម្មវិធីពិនិត្យការផុតកំណត់នៃដែន",
      [
        "Shows when a domain expires and how many days are left, with a warning band (expired, under 30 days, under 90 days, ok).",
        "បង្ហាញពេលដែលដែនផុតកំណត់ និងចំនួនថ្ងៃដែលនៅសល់ ជាមួយក្រុមព្រមាន (ផុតកំណត់ ក្រោម ៣០ ថ្ងៃ ក្រោម ៩០ ថ្ងៃ ធម្មតា)។",
      ],
      ["Use it to put renewals on a calendar.", "ប្រើដើម្បីដាក់ការបន្តកាលបរិច្ឆេទលើប្រតិទិន។"],
      [
        "Some registries do not publish the expiry date in RDAP; then no date is shown. A domain past its date may still be in a grace period before it is released.",
        "registry ខ្លះមិនផ្សព្វផ្សាយកាលបរិច្ឆេទផុតកំណត់ក្នុង RDAP៖ ពេលនោះមិនបង្ហាញកាលបរិច្ឆេទ។ ដែនដែលហួសកាលបរិច្ឆេទអាចនៅក្នុងរយៈពេលអនុគ្រោះមុនត្រូវបានដោះលែង។",
      ],
      ["domain-registration-information-checker", "domain-rdap-lookup", "domain-availability-checker"],
      (r) => {
        const d = days(r.expires);
        return {
          expires: r.expires,
          daysLeft: d,
          band:
            d === null
              ? "unknown (no expiry date published)"
              : d < 0
                ? "expired"
                : d < 30
                  ? "under 30 days"
                  : d < 90
                    ? "under 90 days"
                    : "ok",
          registrar: r.registrar,
        };
      },
    ),
    "domain-availability-checker": rdapTool(
      "កម្មវិធីពិនិត្យភាពអាចចុះបញ្ជីបាននៃដែន",
      [
        "Checks whether a domain is registered. A domain that RDAP does not know is reported as probably unregistered.",
        "ពិនិត្យថាតើដែនត្រូវបានចុះបញ្ជីឬអត់។ ដែនដែល RDAP មិនស្គាល់ត្រូវបានរាយការណ៍ថាប្រហែលមិនទាន់ចុះបញ្ជី។",
      ],
      ["Use it as a first look before you search for a name at a registrar.", "ប្រើជាការមើលដំបូងមុនស្វែងរកឈ្មោះនៅ registrar។"],
      [
        "Not found in RDAP is a hint, not a guarantee. Only a registrar can tell whether you can buy the name (reserved names, premium prices and pending delete are not visible here).",
        "រកមិនឃើញក្នុង RDAP គឺជាសញ្ញាណែនាំ មិនមែនការធានាទេ។ មានតែ registrar ប៉ុណ្ណោះដែលប្រាប់ថាតើអ្នកអាចទិញឈ្មោះបានឬអត់ (ឈ្មោះរក្សាទុក តម្លៃ premium និង pending delete មើលមិនឃើញទីនេះ)។",
      ],
      ["domain-registration-information-checker", "domain-expiration-checker", "domain-rdap-lookup"],
      (r) => ({
        registered: r.status === "REGISTERED" ? true : r.status === "NOT_FOUND" ? false : null,
        verdict:
          r.status === "REGISTERED"
            ? "registered"
            : r.status === "NOT_FOUND"
              ? "not found in RDAP: probably not registered (a hint, not a guarantee)"
              : "unknown: RDAP gave no clear answer",
      }),
      [{ input: "example.com" }, { input: "some-name-that-probably-does-not-exist-123456.com" }],
    ),
  };
}

export const dnsRdapTools: Record<string, UrlTool> = {
  "domain-dns-lookup": dnsTool(
    "កម្មវិធី Lookup DNS នៃដែន",
    [
      "Looks up DNS records of a domain (A, AAAA, CNAME, MX, TXT, NS, SOA, CAA) and shows the status, TTL and data of each.",
      "រក DNS record នៃដែន (A AAAA CNAME MX TXT NS SOA CAA) ហើយបង្ហាញស្ថានភាព TTL និងទិន្នន័យនៃម្នាក់ៗ។",
    ],
    [
      "Use it to check mail, name servers, verification TXT records and CAA before and after a DNS change.",
      "ប្រើដើម្បីពិនិត្យ mail name server TXT សម្រាប់ផ្ទៀងផ្ទាត់ និង CAA មុន និងក្រោយការផ្លាស់ប្តូរ DNS។",
    ],
    [
      "Records that do not exist are shown as NODATA or NXDOMAIN, which is a normal answer. DNSSEC validation is not reported.",
      "record ដែលមិនមានត្រូវបានបង្ហាញជា NODATA ឬ NXDOMAIN ដែលជាចម្លើយធម្មតា។ ការផ្ទៀងផ្ទាត់ DNSSEC មិនត្រូវបានរាយការណ៍ទេ។",
    ],
    ["domain-ip-lookup", "reverse-dns-lookup", "domain-rdap-lookup"],
    [{ input: "example.com" }, { input: "https://example.org/page", types: "MX,TXT" }],
    async (o, text) => {
      const name = hostOf(text);
      const types = (o.str("types", "A,AAAA,MX,TXT,NS") ?? "")
        .split(/[,\s]+/)
        .filter(Boolean)
        .map((x) => x.toUpperCase());
      if (!types.length || types.length > 9 || types.some((x) => !DNS_TYPES.includes(x as DnsType)))
        invalid(`record types must be from: ${DNS_TYPES.join(", ")}`);
      const f = await fetchDns(name, types as DnsType[]);
      if (!f.ok) return invalid(failText(f));
      return {
        name: f.res.name,
        results: dnsRows(f.res),
        totalMs: f.res.totalMs,
        notSeen: ["DNSSEC validation status", "answers of your own resolver", "records of types that were not asked"],
      };
    },
    [
      opt(
        "types",
        "text",
        [
          "Record types, comma separated: A, AAAA, CNAME, MX, TXT, NS, SOA, CAA.",
          "ប្រភេទ record បំបែកដោយ comma៖ A AAAA CNAME MX TXT NS SOA CAA។",
        ],
        { default: "A,AAAA,MX,TXT,NS" },
      ),
    ],
  ),
  "domain-ip-lookup": dnsTool(
    "កម្មវិធី Lookup IP នៃដែន",
    [
      "Finds the IPv4 (A) and IPv6 (AAAA) addresses of a domain, following CNAMEs.",
      "រកអាសយដ្ឋាន IPv4 (A) និង IPv6 (AAAA) នៃដែន ដោយដើរតាម CNAME។",
    ],
    [
      "Use it to see where a name points before you change DNS or open a firewall.",
      "ប្រើដើម្បីមើលថាឈ្មោះចង្អុលទៅណា មុនផ្លាស់ប្តូរ DNS ឬបើក firewall។",
    ],
    [
      "Large sites answer with different addresses by region or resolver, so this is a sample, not the full list.",
      "គេហទំព័រធំឆ្លើយជាមួយអាសយដ្ឋានខុសគ្នាតាមតំបន់ ឬ resolver ដូច្នេះនេះជាគំរូ មិនមែនបញ្ជីពេញទេ។",
    ],
    ["domain-dns-lookup", "reverse-dns-lookup", "domain-rdap-lookup"],
    [{ input: "example.com" }, { input: "https://example.org/" }],
    async (_o, text) => {
      const name = hostOf(text);
      const f = await fetchDns(name, ["A", "AAAA"]);
      if (!f.ok) return invalid(failText(f));
      const get = (t: string) => f.res.results.find((x) => x.type === t)?.records.map((x) => x.data) ?? [];
      const v4 = get("A");
      const v6 = get("AAAA");
      return {
        name: f.res.name,
        ipv4: v4,
        ipv6: v6,
        total: v4.length + v6.length,
        status: Object.fromEntries(f.res.results.map((x) => [x.type, x.status])),
        notSeen: ["the address your own resolver or a visitor in another region gets"],
      };
    },
  ),
  "reverse-dns-lookup": dnsTool(
    "កម្មវិធី Reverse DNS Lookup",
    ["Finds the PTR record (host name) of an IPv4 or IPv6 address.", "រក PTR record (ឈ្មោះ host) នៃអាសយដ្ឋាន IPv4 ឬ IPv6។"],
    [
      "Use it to check that a mail server has a matching reverse name, or to see who runs an address.",
      "ប្រើដើម្បីពិនិត្យថាម៉ាស៊ីនបម្រើ mail មានឈ្មោះបញ្ច្រាសត្រូវគ្នា ឬមើលថាអ្នកណាគ្រប់គ្រងអាសយដ្ឋាន។",
    ],
    [
      "Many addresses have no PTR record or an unhelpful one. A PTR name is not proof of ownership: check that the name resolves back to the same address.",
      "អាសយដ្ឋានជាច្រើនគ្មាន PTR record ឬមានមួយគ្មានប្រយោជន៍។ ឈ្មោះ PTR មិនមែនភស្តុតាងនៃកម្មសិទ្ធិទេ៖ ពិនិត្យថាឈ្មោះ resolve ត្រឡប់ទៅអាសយដ្ឋានដដែល។",
    ],
    ["domain-ip-lookup", "domain-dns-lookup", "url-hostname-reference"],
    [{ input: "8.8.8.8" }, { input: "2001:4860:4860::8888" }],
    async (_o, text) => {
      const ip = text.trim().replace(/^\[|\]$/g, "");
      if (!isIp(ip) || ip.length > 45 || /[^0-9a-fA-F:.]/.test(ip)) invalid("enter an IPv4 or IPv6 address");
      const f = await fetchDns(ptrName(ip), ["PTR"]);
      if (!f.ok) return invalid(failText(f));
      const rec = f.res.results[0];
      return {
        address: ip,
        status: rec?.status ?? "NO_RESULT",
        names: rec?.records.map((x) => x.data) ?? [],
        ttl: rec?.records[0]?.ttl ?? null,
        note: rec?.records.length
          ? "Check that each name resolves back to this address (forward-confirmed reverse DNS)."
          : "No PTR record found.",
        notSeen: ["whether the name resolves back to the address"],
      };
    },
  ),
  "url-tls-configuration-checker": tool({
    kh: "កម្មវិធីពិនិត្យការកំណត់ TLS នៃ URL",
    ov: [
      "Connects to the host and reports the TLS version, cipher suite, certificate chain, expiry, host name match, supported protocol versions and HSTS.",
      "តភ្ជាប់ទៅ host ហើយរាយការណ៍កំណែ TLS cipher suite ច្រវ៉ាក់ certificate ការផុតកំណត់ ការត្រូវគ្នានៃឈ្មោះ host កំណែ protocol ដែលគាំទ្រ និង HSTS។",
    ],
    use: ["Use it before a certificate expires and after you change a TLS setting.", "ប្រើមុន certificate ផុតកំណត់ និងបន្ទាប់ពីផ្លាស់ប្តូរការកំណត់ TLS។"],
    limit: lim(
      [
        "Only a summary of what the server offers to the ShadowTools server; it is not a full TLS audit (no certificate transparency, OCSP stapling or key-exchange grading). Only ports 443 and the allowed alternative ports can be checked.",
        "គ្រាន់តែជាសេចក្តីសង្ខេបនៃអ្វីដែលម៉ាស៊ីនបម្រើផ្តល់ទៅម៉ាស៊ីនបម្រើ ShadowTools៖ វាមិនមែនជាសវនកម្ម TLS ពេញលេញទេ (គ្មាន certificate transparency, OCSP stapling ឬការដាក់ពិន្ទុ key-exchange)។ អាចពិនិត្យតែ port 443 និង port ជំនួសដែលអនុញ្ញាត។",
      ],
      SCAN_LIMIT,
    ),
    input: true,
    volatile: true,
    options: [
      inputD([
        "The https URL or host name to check (port 443 unless the URL has one).",
        "URL https ឬឈ្មោះ host ដែលត្រូវពិនិត្យ (port 443 លើកលែងតែ URL មាន)។",
      ]),
    ],
    samples: [{ input: "https://example.com/" }, { input: "example.org" }],
    related: ["http-to-https-redirect-checker", "url-mixed-content-checker", "domain-rdap-lookup"],
    refs: ["rfc9110", "rfc6454", "rfc5890"],
    run: async (_o, text) => {
      const u = targetUrl(text, "https");
      const port = u.port ? Number(u.port) : 443;
      const f = await fetchTls(u.hostname, port);
      if (!f.ok)
        return f.blocked
          ? { target: `${u.hostname}:${port}`, error: failText(f), hint: "This address is not public: the server will not connect to it." }
          : invalid(failText(f));
      return tlsReport(f.res);
    },
  }),
  ...rdapTools(),
};
