/* Heuristic URL rule engine shared by the security analyzer, suspicious URL, phishing and reputation tools.
 * Every rule is a local check on the URL text; none of them consults a reputation database or the network, and a score is never a verdict. */
import { BRANDS, findConfusables, findHidden, scriptsOf, skeleton } from "./b-unicode";
import { classifyIp, classifyName, embeddedIp, parseIp } from "./b-ip";
import { entropy, levenshtein, rawHost, safeDecode } from "./b-kit";
import { REDIRECT_PARAMS, sensitiveLabel } from "./b-tracking";
import { punycodeDecode, cpsToString } from "../../encoding/tools/punycode";

export type Severity = "info" | "low" | "medium" | "high";
export type RuleGroup = "security" | "suspicious" | "phishing" | "reputation";

export interface Finding {
  rule: string;
  severity: Severity;
  weight: number;
  detail: string;
}

export const SHORTENERS = new Set([
  "bit.ly",
  "t.co",
  "tinyurl.com",
  "goo.gl",
  "ow.ly",
  "is.gd",
  "buff.ly",
  "rebrand.ly",
  "cutt.ly",
  "shorturl.at",
  "rb.gy",
  "t.ly",
  "tiny.cc",
  "bit.do",
  "lnkd.in",
  "s.id",
  "v.gd",
  "soo.gd",
]);
export const RISKY_TLDS = new Set([
  "zip",
  "mov",
  "top",
  "xyz",
  "click",
  "country",
  "gq",
  "tk",
  "ml",
  "cf",
  "ga",
  "work",
  "loan",
  "men",
  "kim",
  "rest",
  "support",
  "cam",
  "icu",
  "buzz",
  "monster",
  "cfd",
  "sbs",
  "quest",
  "bond",
]);
const PHISH_WORDS = [
  "login",
  "signin",
  "sign-in",
  "verify",
  "verification",
  "secure",
  "account",
  "update",
  "confirm",
  "banking",
  "password",
  "wallet",
  "suspended",
  "unlock",
  "billing",
  "invoice",
  "recover",
  "authenticate",
  "validate",
  "alert",
];
const UNSAFE_SCHEMES = new Set(["javascript", "data", "vbscript", "file", "blob", "jar", "ms-msdt", "search-ms"]);

export interface Inspection {
  raw: string;
  /** Raw text without tabs and line breaks (browsers drop them inside URLs). */
  cleaned: string;
  scheme: string;
  rawHost: string;
  host: string;
  userinfo: string;
  port: string;
  path: string;
  params: [string, string][];
  registrable: string;
  /** Last label of the host. */
  tld: string;
  url: URL | null;
}

const SECOND_LEVEL = new Set(["co", "com", "org", "net", "gov", "edu", "ac", "or", "ne", "go"]);

/** Approximate registrable domain without the public suffix list (the tools that need accuracy use core/b-psl). */
export function approxRegistrable(host: string): string {
  const parts = host.split(".");
  if (parts.length <= 2) return host;
  const last = parts[parts.length - 1];
  const second = parts[parts.length - 2];
  return last.length === 2 && SECOND_LEVEL.has(second) ? parts.slice(-3).join(".") : parts.slice(-2).join(".");
}

export function inspect(raw: string): Inspection {
  const cleaned = raw.replace(/[\t\n\r]/g, "").trim();
  const sm = /^([a-zA-Z][a-zA-Z0-9+.-]*):/.exec(cleaned.replace(/^[\u0000-\u0020]+/, ""));
  const scheme = sm ? sm[1].toLowerCase() : "";
  let url: URL | null = null;
  try {
    url = new URL(scheme ? cleaned : `https://${cleaned}`);
  } catch {
    url = null;
  }
  const rh = scheme && !/^(https?|ftp|wss?)$/.test(scheme) ? "" : rawHost(scheme ? cleaned : `https://${cleaned}`);
  const host = (url?.hostname ?? rh).toLowerCase();
  const params: [string, string][] = [];
  if (url) {
    let n = 0;
    for (const [k, v] of url.searchParams) {
      params.push([k, v]);
      if (++n >= 500) break;
    }
  }
  return {
    raw,
    cleaned,
    scheme,
    rawHost: rh,
    host,
    userinfo: url ? (url.username ? `${url.username}${url.password ? ":" + url.password : ""}` : "") : "",
    port: url?.port ?? "",
    path: url?.pathname ?? "",
    params,
    registrable: approxRegistrable(host),
    tld: host.split(".").pop() ?? "",
    url,
  };
}

const F = (rule: string, severity: Severity, weight: number, detail: string): Finding => ({ rule, severity, weight, detail });

function brandChecks(i: Inspection): Finding[] {
  const out: Finding[] = [];
  if (!i.host || parseIp(i.host)) return out;
  const reg = i.registrable.split(".")[0];
  const labels = i.host.split(".");
  const others = labels.slice(0, Math.max(0, labels.length - i.registrable.split(".").length));
  const tokens = new Set<string>();
  for (const l of [...others, ...reg.split("-")]) tokens.add(l);
  for (const b of BRANDS) {
    if (reg === b) continue;
    if (tokens.has(b) || (b.length >= 6 && reg.includes(b))) {
      out.push(
        F("brand-in-host", "medium", 18, `The brand name "${b}" appears in the host but the registrable domain is "${i.registrable}"`),
      );
      return out;
    }
  }
  const sk = skeleton(reg);
  for (const b of BRANDS) {
    if (reg === b) continue;
    if (sk === b && sk !== reg) {
      out.push(F("brand-homoglyph", "high", 35, `"${reg}" is visually the same as "${b}" once look-alike characters are replaced`));
      return out;
    }
    if (b.length >= 6 && levenshtein(reg, b, 1) === 1) {
      out.push(F("brand-typosquat", "medium", 22, `"${reg}" is one character away from "${b}"`));
      return out;
    }
  }
  return out;
}

/** Runs the rules of the requested groups. */
export function evaluate(i: Inspection, groups: readonly RuleGroup[]): Finding[] {
  const on = (...g: RuleGroup[]) => g.some((x) => groups.includes(x));
  const f: Finding[] = [];
  const text = i.cleaned;
  const decoded = safeDecode(text);

  if (on("security", "suspicious", "phishing", "reputation")) {
    if (!i.url)
      f.push(F("unparseable", "medium", 15, "The WHATWG URL parser rejects this input, so browsers and servers may read it differently"));
    const hidden = findHidden(i.raw);
    const bidi = hidden.filter((h) => h.kind === "bidi");
    if (bidi.length)
      f.push(F("bidi-control", "high", 30, `${bidi.length} bidirectional control character(s) can reorder how the URL is displayed`));
    const inv = hidden.filter((h) => h.kind !== "bidi" && h.kind !== "space");
    if (inv.length) f.push(F("hidden-characters", "medium", 18, `${inv.length} invisible or control character(s) (first ${inv[0].name})`));
    const lead = /^[\u0000-\u0020]/.test(i.raw) || /[\t\n\r]/.test(i.raw.trim());
    if (lead)
      f.push(
        F(
          "whitespace-inside",
          "low",
          8,
          "Tabs, line breaks or leading control characters are ignored by browsers and can hide a payload from filters",
        ),
      );
  }
  if (on("security", "suspicious", "reputation")) {
    if (UNSAFE_SCHEMES.has(i.scheme)) f.push(F("unsafe-scheme", "high", 40, `Scheme "${i.scheme}:" can run code or expose local content`));
    else if (i.scheme === "http") f.push(F("no-tls", "low", 6, "Plain HTTP is not encrypted or authenticated"));
    else if (i.scheme && !/^(https?|ftp|mailto|tel|sms|wss?)$/.test(i.scheme))
      f.push(F("uncommon-scheme", "low", 6, `Uncommon scheme "${i.scheme}:"`));
  }
  if (i.userinfo)
    f.push(
      F(
        "embedded-credentials",
        "high",
        30,
        "Credentials or a decoy name are placed before the @ sign (user:password@host or good.com@evil.com)",
      ),
    );
  const ip = parseIp(i.rawHost || i.host);
  if (ip) {
    const c = classifyIp(ip);
    f.push(F("ip-host", "medium", 20, `The host is an IP address (${ip.canonical})${ip.obfuscated ? ` written as ${ip.form}` : ""}`));
    if (ip.obfuscated && ip.version === 4)
      f.push(F("obfuscated-ip", "high", 25, `The IP is written in the ${ip.form} form instead of dotted decimal`));
    if (c.nonPublic) f.push(F("non-public-ip", "medium", 15, c.label));
  } else if (i.host) {
    if (/^[a-z0-9-]+\.[a-z0-9-]+\.[a-z0-9-]+\.[a-z0-9-]+\.[a-z0-9-]+/.test(i.host) && i.host.split(".").length > 4)
      f.push(F("many-subdomains", "low", 8, `${i.host.split(".").length} labels in the host`));
    const named = classifyName(i.host);
    if (named && (named.id === "loopback-dns" || named.id === "localhost-name")) f.push(F("local-name", "medium", 12, named.label));
    const lab = i.host.split(".");
    if (lab.some((l) => l.startsWith("xn--"))) {
      const decodedLabels = lab.map((l) => {
        if (!l.startsWith("xn--")) return l;
        try {
          return cpsToString(punycodeDecode(l.slice(4)));
        } catch {
          return l;
        }
      });
      const scripts = scriptsOf(decodedLabels.join(""));
      f.push(F("punycode", "medium", 14, `Punycode label(s) decode to ${decodedLabels.join(".")}`));
      if (scripts.length > 1) f.push(F("mixed-script", "high", 30, `The host mixes scripts: ${scripts.join(", ")}`));
    } else if (/[^\u0000-\u007f]/.test(i.host)) {
      const scripts = scriptsOf(i.host);
      if (scripts.length > 1) f.push(F("mixed-script", "high", 30, `The host mixes scripts: ${scripts.join(", ")}`));
    }
    const conf = findConfusables(i.host);
    if (conf.length)
      f.push(
        F(
          "confusable-characters",
          "high",
          28,
          `${conf.length} character(s) look like ASCII letters (first ${conf[0].codePoint} like "${conf[0].looksLike}")`,
        ),
      );
    if (RISKY_TLDS.has(i.tld))
      f.push(F("risky-tld", "low", 10, `The .${i.tld} top-level domain is frequently abused (an indicator, not a judgement of this site)`));
    if (SHORTENERS.has(i.registrable))
      f.push(F("shortener", "low", 10, `${i.registrable} is a URL shortener: the final destination is hidden`));
  }
  if (on("phishing", "suspicious", "reputation")) f.push(...brandChecks(i));
  if (on("phishing", "suspicious")) {
    const hay = `${i.host}${i.path}`.toLowerCase();
    const hits = PHISH_WORDS.filter((w) => hay.includes(w));
    if (hits.length >= 2)
      f.push(
        F(
          "phishing-words",
          "medium",
          12 + Math.min(10, hits.length * 2),
          `Account and login words in the host or path: ${hits.slice(0, 5).join(", ")}`,
        ),
      );
    else if (hits.length === 1) f.push(F("phishing-word", "low", 5, `The word "${hits[0]}" appears in the host or path`));
    if (i.userinfo && /[a-z0-9-]+\.[a-z]{2,}/i.test(i.userinfo.split(":")[0]))
      f.push(F("userinfo-decoy", "high", 25, "A domain-like name before @ can make a different host look trusted"));
    const subs = i.host.split(".").slice(0, -2);
    if (subs.some((s) => /^(www|login|secure|account|signin)$/.test(s)) && i.host.split(".").length > 3)
      f.push(F("trusted-subdomain", "low", 6, "A trusted-sounding subdomain on an unrelated domain"));
    if (i.host.split("-").length > 4) f.push(F("many-hyphens", "low", 8, "Many hyphens in the host"));
    if (/\d/.test(i.registrable.split(".")[0]) && /[a-z]/.test(i.registrable.split(".")[0]) && !parseIp(i.host))
      f.push(F("digits-in-domain", "info", 3, "Digits mixed into the registrable name"));
  }
  if (on("security", "suspicious")) {
    if (i.port && !["80", "443", ""].includes(i.port)) f.push(F("nonstandard-port", "low", 6, `Non-standard port ${i.port}`));
    if (text.length > 200)
      f.push(
        F(
          "long-url",
          "low",
          Math.min(12, Math.floor(text.length / 100) + 4),
          `${text.length} characters (long URLs can hide the real destination)`,
        ),
      );
    if (/%25[0-9a-fA-F]{2}/.test(text))
      f.push(F("double-encoding", "medium", 14, "Double percent-encoding (%25xx) is used to slip past filters"));
    const pct = (text.match(/%[0-9a-fA-F]{2}/g) ?? []).length;
    if (pct > 12 && pct / Math.max(1, text.length) > 0.25) f.push(F("heavy-encoding", "low", 8, `${pct} percent-encoded bytes`));
    if (/(\.\.|%2e%2e|%252e)[/\\%]/i.test(text)) f.push(F("path-traversal", "high", 25, "Directory traversal sequence"));
    if (/[\\]/.test(text.replace(/^[^/\\]*:/, "").slice(0, 12)))
      f.push(F("backslash", "low", 8, "Backslashes right after the scheme are treated like slashes by browsers"));
    if (/<\s*script|javascript:|onerror\s*=|onload\s*=|<\s*img[^>]*src/i.test(decoded))
      f.push(F("script-markup", "high", 30, "Script or event-handler markup inside the URL"));
    if (/(\bunion\b[\s+/*]+(all[\s+/*]+)?select\b|\bor\b[\s+]+1\s*=\s*1|'\s*or\s*'|;\s*drop\s+table|sleep\(\d+\))/i.test(decoded))
      f.push(F("sql-pattern", "high", 28, "SQL injection pattern"));
    for (const [k, v] of i.params) {
      if (REDIRECT_PARAMS.includes(k.toLowerCase() as (typeof REDIRECT_PARAMS)[number]) && /^(https?:)?\/\//i.test(v))
        f.push(F("redirect-parameter", "medium", 15, `Parameter "${k}" carries a full URL (possible open redirect)`));
      const sens = sensitiveLabel(k);
      if (sens && v)
        f.push(
          F("sensitive-parameter", "medium", 12, `Parameter "${k}" looks like a ${sens}; secrets in URLs leak through logs and referrers`),
        );
    }
    const emb = embeddedIp(i.host);
    if (emb) f.push(F("embedded-ip-dns", "medium", 12, `Wildcard DNS name embeds the IP ${emb.canonical}`));
  }
  if (on("reputation")) {
    const label = i.registrable.split(".")[0] ?? "";
    const h = entropy(label);
    if (label.length >= 12 && h >= 3.6)
      f.push(F("random-looking-name", "low", 10, `The domain name "${label}" looks randomly generated (entropy ${h} bits per character)`));
    if (!i.path.slice(1) && !i.params.length)
      f.push(F("bare-domain", "info", 0, "Bare domain with no path: nothing else to assess locally"));
  }
  return f;
}

export type Level = "few-signals" | "some-signals" | "many-signals" | "strong-signals";

export function scoreOf(findings: readonly Finding[]): { score: number; level: Level } {
  const score = Math.min(
    100,
    findings.reduce((s, x) => s + x.weight, 0),
  );
  return { score, level: score >= 70 ? "strong-signals" : score >= 40 ? "many-signals" : score >= 15 ? "some-signals" : "few-signals" };
}
