/* All 20 SEO & Website Management Tools (100% browser-side, port of seo_tools.py). */
import catalog from "../../../../../shadowtools-backend/src/main/resources/catalog/seo-website-tools.json";
import { addDays, daysInMonth, parseIsoDate, toOrdinal, weekday, type Ymd } from "../shared/dates";
import { pyRound } from "../shared/py";
import { linesOf, xErr, xkitEngine } from "../shared/xkit";

const rPy = (x: number, nd = 0) => Number(pyRound(x, nd));
const fN = (x: number, nd: number) => rPy(x, nd).toFixed(nd);
const utf8Len = (s: string) => new TextEncoder().encode(s).length;

const URL_RE = /^https?:\/\/[^\s<>"']+$/i;
const DOMAIN_RE = /^(?=.{1,253}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/i;
const CHANGEFREQ = ["always", "hourly", "daily", "weekly", "monthly", "yearly", "never"];
const W3C_DATE = /^\d{4}-\d{2}-\d{2}([T ]\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2})?)?$/;

const xesc = (s: string, escapeQuot = false) => {
  let out = s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  if (escapeQuot) out = out.replace(/"/g, "&quot;");
  return out;
};

function isUrl(u: string): boolean {
  if (!URL_RE.test(u) || u.length > 2048) return false;
  try {
    const host = new URL(u).hostname || "";
    return Boolean(host) && (host.includes(".") || host === "localhost");
  } catch {
    return false;
  }
}

function getHostname(u: string): string {
  try {
    return new URL(u, "https://placeholder.invalid").hostname.toLowerCase();
  } catch {
    return "";
  }
}

const HELV_WIDTHS = [
  761, 761, 761, 761, 761, 761, 761, 761, 761, 761, 761, 761, 761, 761, 761, 761,
  761, 761, 761, 761, 761, 761, 761, 761, 761, 761, 761, 761, 761, 761, 761, 761,
  278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278,
  556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 278, 278, 584, 584, 584, 556,
  1015, 667, 667, 722, 722, 667, 611, 778, 722, 278, 500, 667, 556, 833, 722, 778,
  667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 278, 278, 278, 469, 556,
  333, 556, 556, 500, 556, 556, 278, 556, 556, 222, 222, 500, 222, 833, 556, 556,
  556, 556, 333, 500, 278, 556, 500, 722, 500, 500, 500, 334, 260, 334, 584, 761,
  761, 761, 761, 761, 761, 761, 761, 761, 761, 761, 761, 761, 761, 761, 761, 761,
  761, 761, 761, 761, 761, 761, 761, 761, 761, 761, 761, 761, 761, 761, 761, 761,
  278, 333, 556, 556, 556, 556, 260, 556, 333, 737, 370, 556, 584, 333, 737, 333,
  400, 584, 333, 333, 333, 556, 537, 278, 333, 333, 365, 556, 834, 834, 834, 611,
  667, 667, 667, 667, 667, 667, 1000, 722, 667, 667, 667, 667, 278, 278, 278, 278,
  722, 722, 778, 778, 778, 778, 778, 584, 778, 722, 722, 722, 722, 667, 667, 611,
  556, 556, 556, 556, 556, 556, 889, 500, 556, 556, 556, 556, 278, 278, 278, 278,
  556, 556, 556, 556, 556, 556, 556, 584, 611, 556, 556, 556, 556, 500, 556, 500,
];

function pxWidth(s: string, size: number): number {
  let total = 0.0;
  for (const ch of s) {
    const code = ch.charCodeAt(0);
    total += code < 256 ? (HELV_WIDTHS[code] * size) / 1000 : size;
  }
  return total;
}

const AI_BOTS = [
  "GPTBot", "ChatGPT-User", "OAI-SearchBot", "CCBot", "ClaudeBot", "Claude-Web",
  "anthropic-ai", "Google-Extended", "PerplexityBot", "Bytespider", "Amazonbot",
  "Applebot-Extended", "cohere-ai", "Meta-ExternalAgent",
];

const ROBOTS_PRESETS: Record<string, [string[], string[]]> = {
  "allow-all": [[], []],
  wordpress: [["/wp-admin/", "/wp-login.php", "/?s=", "/search/"], ["/wp-admin/admin-ajax.php"]],
  nextjs: [["/api/", "/_next/static/chunks/"], ["/_next/static/"]],
  "block-all": [["/"], []],
  "disallow-ai": [[], []],
};

function parseRobots(raw: string): { agents: string[]; rules: [string, string][] }[] {
  const groups: { agents: string[]; rules: [string, string][] }[] = [];
  let cur: { agents: string[]; rules: [string, string][] } | null = null;
  let lastWasUa = false;
  for (const rawLn of raw.split(/\r?\n/)) {
    const ln = rawLn.split("#", 1)[0].trim();
    const idx = ln.indexOf(":");
    if (idx === -1) continue;
    const k = ln.slice(0, idx).trim().toLowerCase();
    const v = ln.slice(idx + 1).trim();
    if (k === "user-agent") {
      if (cur === null || !lastWasUa) {
        cur = { agents: [], rules: [] };
        groups.push(cur);
      }
      cur.agents.push(v.toLowerCase());
      lastWasUa = true;
    } else if ((k === "allow" || k === "disallow") && cur !== null) {
      cur.rules.push([k, v]);
      lastWasUa = false;
    } else {
      lastWasUa = false;
    }
  }
  return groups;
}

function ruleRe(path: string): RegExp {
  let pat = path.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\\\*/g, ".*");
  if (pat.endsWith("\\$")) pat = `${pat.slice(0, -2)}$`;
  return new RegExp(`^${pat}`);
}

function robotsDecide(groups: { agents: string[]; rules: [string, string][] }[], agent: string, path: string): [boolean, string] {
  const ag = agent.toLowerCase();
  let best: { agents: string[]; rules: [string, string][] } | null = null;
  let bestLen = -1;
  for (const g of groups) {
    for (const a of g.agents) {
      if (a === "*" || ag.includes(a) || a.includes(ag)) {
        const score = a === "*" ? 0 : a.length;
        if (score > bestLen) {
          best = g;
          bestLen = score;
        }
      }
    }
  }
  if (!best) return [true, "(no matching group: allowed)"];
  let verdict = true;
  let vlen = -1;
  let rule = "(no matching rule: allowed)";
  for (const [kind, val] of best.rules) {
    if (val === "") continue;
    if (ruleRe(val).test(path)) {
      const ln = val.replace(/\*/g, "").length;
      if (ln > vlen || (ln === vlen && kind === "allow")) {
        verdict = kind === "allow";
        vlen = ln;
        rule = `${kind[0].toUpperCase()}${kind.slice(1)}: ${val}`;
      }
    }
  }
  return [verdict, rule];
}

const STOP_WORDS = new Set(
  "a about above after again all am an and any are as at be because been before being below between both but by can could did do does doing down during each few for from further had has have having he her here hers him his how i if in into is it its me more most my no nor not of off on once only or other our out over own same she should so some such than that the their them then there these they this those through to too under until up us very was we were what when where which while who whom why will with would you your".split(" "),
);

const LANG_RE = /^[a-z]{2,3}(-[a-z0-9]{2,8})*$/i;
const BAD_PATH = /[\s"'`;{}$\\<>|]/;
const UTM_KEYS = ["utm_source", "utm_medium", "utm_campaign", "utm_term", "utm_content", "utm_id"];

function pyQuote(s: string, safe = "/"): string {
  return encodeURIComponent(s)
    .replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`)
    .replace(/%2F/g, safe.includes("/") ? "/" : "%2F");
}

function parseQsl(raw: string): [string, string][] {
  if (!raw) return [];
  const out: [string, string][] = [];
  for (const part of raw.split("&")) {
    if (!part) continue;
    const idx = part.indexOf("=");
    const kRaw = idx === -1 ? part : part.slice(0, idx);
    const vRaw = idx === -1 ? "" : part.slice(idx + 1);
    const dec = (x: string) => {
      try {
        return decodeURIComponent(x.replace(/\+/g, " "));
      } catch {
        return x.replace(/\+/g, " ");
      }
    };
    out.push([dec(kRaw), dec(vRaw)]);
  }
  return out;
}

function parseHeaders(raw: string): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  let last: string | null = null;
  for (const ln of linesOf(raw, 500, true)) {
    if (!ln.trim() || /^HTTP\/\d/i.test(ln.trim())) continue;
    if ((ln.startsWith(" ") || ln.startsWith("\t")) && last) {
      out[last][out[last].length - 1] += ` ${ln.trim()}`;
      continue;
    }
    const idx = ln.indexOf(":");
    if (idx === -1) continue;
    const name = ln.slice(0, idx).trim().toLowerCase();
    const val = ln.slice(idx + 1).trim();
    if (!/^[a-z0-9!#$%&'*+.^_`|~-]{1,100}$/.test(name)) continue;
    (out[name] ??= []).push(val);
    last = name;
  }
  return out;
}

function cspDirectives(v: string): Record<string, string[]> {
  const d: Record<string, string[]> = {};
  for (const part of v.split(";")) {
    const bits = part.trim().split(/\s+/).filter(Boolean);
    if (bits.length) {
      const k = bits[0].toLowerCase();
      if (!(k in d)) d[k] = bits.slice(1);
    }
  }
  return d;
}

const GRADES: [number, string][] = [[90, "A"], [80, "B"], [65, "C"], [50, "D"], [0, "F"]];

function parseCookie(line: string): { name: string; value: string; attrs: Record<string, string> } {
  const cleaned = line.replace(/^\s*set-cookie\s*:\s*/i, "").trim();
  const parts = cleaned.split(";").map((x) => x.trim());
  const idx = parts[0].indexOf("=");
  const nm = idx === -1 ? parts[0] : parts[0].slice(0, idx);
  const val = idx === -1 ? "" : parts[0].slice(idx + 1);
  if (idx === -1 || !nm.trim()) throw xErr("INVALID_COOKIE", `'${cleaned.slice(0, 50)}' does not start with name=value.`);
  const attrs: Record<string, string> = {};
  for (const a of parts.slice(1)) {
    if (!a) continue;
    const eq = a.indexOf("=");
    const k = (eq === -1 ? a : a.slice(0, eq)).trim().toLowerCase();
    const v = (eq === -1 ? "" : a.slice(eq + 1)).trim();
    attrs[k] = v;
  }
  return { name: nm.trim(), value: val, attrs };
}

function colorOk(v: string, label: string): string {
  const s = v.trim();
  if (!/^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(s)) throw xErr("INVALID_COLOR", `${label} must be a HEX colour like #2563eb.`);
  return s.toLowerCase();
}

const WD_SHORT = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const MN_SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
function formatRfc2822Utc(d: Ymd): string {
  const wd = WD_SHORT[weekday(d)];
  const mn = MN_SHORT[d.m - 1];
  return `${wd}, ${String(d.d).padStart(2, "0")} ${mn} ${String(d.y).padStart(4, "0")} 00:00:00 +0000`;
}

export const SEO_ENGINES = xkitEngine(catalog, {
  "xml-sitemap-generator": (p) => {
    const rows: [string, string, string, string][] = [];
    const bad: Record<string, string>[] = [];
    const seen = new Set<string>();
    let dup = 0;
    for (const ln of linesOf(p.urls, 50000)) {
      const parts = ln.split("|").map((x) => x.trim());
      const u = parts[0];
      if (!isUrl(u)) {
        bad.push({ line: ln.slice(0, 100), problem: "Not a full http:// or https:// address" });
        continue;
      }
      if (p.dedupe && seen.has(u)) {
        dup += 1;
        continue;
      }
      seen.add(u);
      const lm = parts.length > 1 && parts[1] ? parts[1] : String(p.lastmod).trim();
      const cf = parts.length > 2 && parts[2] ? parts[2] : p.changefreq;
      const pr = parts.length > 3 && parts[3] ? parts[3] : p.priority > 0 ? fN(p.priority, 1) : "";
      if (lm && !W3C_DATE.test(lm)) {
        bad.push({ line: ln.slice(0, 100), problem: `Date '${lm}' must look like 2026-01-15` });
        continue;
      }
      if (![...CHANGEFREQ, "none", ""].includes(cf)) {
        bad.push({ line: ln.slice(0, 100), problem: `Change frequency '${cf}' is not one of ${CHANGEFREQ.join(", ")}` });
        continue;
      }
      if (pr) {
        const pn = Number(pr);
        if (Number.isNaN(pn) || pn < 0 || pn > 1) {
          bad.push({ line: ln.slice(0, 100), problem: `Priority '${pr}' must be between 0.0 and 1.0` });
          continue;
        }
      }
      rows.push([u, lm, cf !== "none" ? cf : "", pr]);
    }
    if (!rows.length) throw xErr("NO_VALID_URLS", "No valid addresses were found. Each line must start with http:// or https://.");
    if (rows.length > 50000) throw xErr("TOO_MANY_URLS", "A sitemap can hold at most 50,000 addresses. Split it into several sitemaps.");
    const out = ['<?xml version="1.0" encoding="UTF-8"?>', '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'];
    for (const [u, lm, cf, pr] of rows) {
      out.push("  <url>");
      out.push(`    <loc>${xesc(u)}</loc>`);
      if (lm) out.push(`    <lastmod>${xesc(lm)}</lastmod>`);
      if (cf) out.push(`    <changefreq>${cf}</changefreq>`);
      if (pr) out.push(`    <priority>${fN(Number(pr), 1)}</priority>`);
      out.push("  </url>");
    }
    out.push("</urlset>");
    const xml = `${out.join("\n")}\n`;
    const bLen = utf8Len(xml);
    const data: Record<string, unknown> = {
      answer: `sitemap.xml with ${rows.length} addresses (${bLen.toLocaleString("en-US")} bytes)`,
      addresses: rows.length,
      duplicatesRemoved: dup,
      skippedLines: bad.length,
      bytes: bLen,
      limitOf50000Ok: "yes",
      sitemapXml: xml,
    };
    if (bad.length) data.skipped = bad.slice(0, 50);
    return data;
  },

  "xml-sitemap-validator": (p) => {
    const raw = String(p.sitemap);
    const issues: Record<string, string>[] = [];
    const add = (level: string, where: string, message: string) => issues.push({ level, where, message });
    const doc = new DOMParser().parseFromString(raw.trim(), "application/xml");
    const parseErr = doc.querySelector("parsererror");
    if (parseErr) {
      return {
        answer: "Not valid XML",
        valid: "no",
        urls: 0,
        errors: 1,
        warnings: 0,
        issues: [{ level: "error", where: "document", message: (parseErr.textContent || "XML parse error").slice(0, 200) }],
      };
    }
    const root = doc.documentElement;
    const ns = root.namespaceURI || "";
    const name = root.localName || root.tagName;
    if (ns !== "http://www.sitemaps.org/schemas/sitemap/0.9") {
      add("error", "root", 'The root element needs xmlns="http://www.sitemaps.org/schemas/sitemap/0.9".');
    }
    if (name !== "urlset" && name !== "sitemapindex") {
      add("error", "root", `The root element must be urlset or sitemapindex, not ${name}.`);
    }
    const child = name === "urlset" ? "url" : "sitemap";
    const entries = Array.from(root.children).filter((e) => (e.localName || e.tagName) === child);
    if (!entries.length) add("error", "root", `No <${child}> entries found.`);
    if (entries.length > 50000) add("error", "root", `${entries.length.toLocaleString("en-US")} entries. A sitemap can hold at most 50,000.`);
    if (utf8Len(raw) > 50 * 1024 * 1024) add("error", "root", "The file is larger than 50 MB.");
    const seen: Record<string, number> = {};
    entries.forEach((e, idx) => {
      const i = idx + 1;
      const kids: Record<string, string> = {};
      for (const k of Array.from(e.children)) kids[k.localName || k.tagName] = (k.textContent || "").trim();
      const loc = kids.loc || "";
      const where = `${child} ${i}`;
      if (!loc) {
        add("error", where, "Missing <loc>.");
        return;
      }
      seen[loc] = (seen[loc] ?? 0) + 1;
      if (!URL_RE.test(loc)) add("error", where, `'${loc.slice(0, 80)}' is not a full http(s) address.`);
      else if (loc.startsWith("http://")) add("warning", where, `'${loc.slice(0, 80)}' uses http://. Use https:// if the site supports it.`);
      if (loc.length > 2048) add("error", where, "The address is longer than 2,048 characters.");
      if ("lastmod" in kids && !W3C_DATE.test(kids.lastmod)) add("error", where, `lastmod '${kids.lastmod}' is not a W3C date such as 2026-01-15.`);
      if ("changefreq" in kids && !CHANGEFREQ.includes(kids.changefreq)) {
        add("error", where, `changefreq '${kids.changefreq}' must be one of ${CHANGEFREQ.join(", ")}.`);
      }
      if ("priority" in kids) {
        const pv = Number(kids.priority);
        if (kids.priority === "" || Number.isNaN(pv) || pv < 0 || pv > 1) {
          add("error", where, `priority '${kids.priority}' must be a number from 0.0 to 1.0.`);
        }
      }
    });
    for (const [loc, n] of Object.entries(seen)) {
      if (n > 1) add("warning", "duplicates", `${loc.slice(0, 80)} appears ${n} times.`);
    }
    const errors = issues.filter((x) => x.level === "error").length;
    const warns = issues.length - errors;
    const data: Record<string, unknown> = {
      answer: errors === 0 ? "Valid sitemap" : `${errors} error(s) found`,
      valid: errors === 0 ? "yes" : "no",
      type: name,
      urls: entries.length,
      uniqueUrls: Object.keys(seen).length,
      errors,
      warnings: warns,
    };
    if (issues.length) data.issues = issues.slice(0, 200);
    return data;
  },

  "robots-txt-generator": (p) => {
    const ua = String(p.user_agent).trim() || "*";
    if (/[\s:#]/.test(ua)) throw xErr("INVALID_USER_AGENT", "A user-agent name cannot contain spaces, colons or #.");
    const dis = [...ROBOTS_PRESETS[p.preset][0]];
    const alw = [...ROBOTS_PRESETS[p.preset][1]];
    for (const [kind, src, rawKey] of [["Disallow", dis, "disallow"], ["Allow", alw, "allow"]] as const) {
      for (const ln of linesOf(p[rawKey], 500)) {
        if (!ln.startsWith("/") && !ln.startsWith("*")) {
          throw xErr("INVALID_PATH", `${kind} path '${ln.slice(0, 60)}' must start with / or *.`);
        }
        if (!src.includes(ln)) src.push(ln);
      }
    }
    const out: string[] = [];
    if (p.preset === "disallow-ai") {
      for (const b of AI_BOTS) out.push(`User-agent: ${b}`, "Disallow: /", "");
    }
    out.push(`User-agent: ${ua}`);
    for (const a of alw) out.push(`Allow: ${a}`);
    for (const d of dis) out.push(`Disallow: ${d}`);
    if (!dis.length) out.push("Disallow:");
    if (p.crawl_delay) out.push(`Crawl-delay: ${p.crawl_delay}`);
    const sm = linesOf(p.sitemaps, 100);
    for (const s of sm) {
      if (!URL_RE.test(s)) throw xErr("INVALID_URL", `Sitemap '${s.slice(0, 60)}' must be a full http(s) address.`);
    }
    if (sm.length) {
      out.push("");
      for (const s of sm) out.push(`Sitemap: ${s}`);
    }
    return {
      answer: `robots.txt with ${dis.length} Disallow and ${alw.length} Allow rules`,
      disallowRules: dis.length,
      allowRules: alw.length,
      sitemaps: sm.length,
      aiBotsBlocked: p.preset === "disallow-ai" ? AI_BOTS.length : 0,
      robotsTxt: `${out.join("\n")}\n`,
    };
  },

  "robots-txt-path-tester": (p) => {
    const groups = parseRobots(p.robots);
    if (!groups.length) throw xErr("NO_ROBOTS_RULES", "No User-agent groups were found in the robots.txt text.");
    const rows: Record<string, string>[] = [];
    let blocked = 0;
    const ua = p.user_agent || "*";
    for (const rawPath of linesOf(p.paths, 2000)) {
      const path = rawPath.startsWith("/") ? rawPath : `/${rawPath}`;
      const [ok, rule] = robotsDecide(groups, ua, path);
      if (!ok) blocked += 1;
      rows.push({ path, result: ok ? "allowed" : "blocked", "deciding rule": rule });
    }
    return {
      answer: `${blocked} of ${rows.length} paths are blocked for ${ua}`,
      crawler: ua,
      groupsFound: groups.length,
      allowed: rows.length - blocked,
      blocked,
      paths: rows,
    };
  },

  "open-graph-twitter-card-generator": (p) => {
    const title = String(p.title).trim();
    const desc = String(p.description).trim();
    if (!title) throw xErr("MISSING_TITLE", "Please enter a title.");
    for (const [lbl, v] of [["Page address", p.url], ["Image address", p.image]] as const) {
      if (String(v).trim() && !URL_RE.test(String(v).trim())) throw xErr("INVALID_URL", `${lbl} must start with http:// or https://.`);
    }
    const meta = (prop: string, content: string, attr = "property") => `<meta ${attr}="${prop}" content="${xesc(content, true)}">`;
    const tags = [meta("og:type", p.type), meta("og:title", title)];
    if (desc) tags.push(meta("og:description", desc));
    if (String(p.url).trim()) tags.push(meta("og:url", String(p.url).trim()));
    if (String(p.image).trim()) tags.push(meta("og:image", String(p.image).trim()));
    if (String(p.site_name).trim()) tags.push(meta("og:site_name", String(p.site_name).trim()));
    if (String(p.locale).trim()) tags.push(meta("og:locale", String(p.locale).trim()));
    tags.push(meta("twitter:card", p.card, "name"));
    tags.push(meta("twitter:title", title, "name"));
    if (desc) tags.push(meta("twitter:description", desc, "name"));
    if (String(p.image).trim()) tags.push(meta("twitter:image", String(p.image).trim(), "name"));
    if (String(p.twitter_site).trim()) tags.push(meta("twitter:site", `@${String(p.twitter_site).trim().replace(/^@+/, "")}`, "name"));
    const notes: Record<string, string>[] = [];
    if (title.length > 60) notes.push({ check: "Title", note: `${title.length} characters. Facebook and X may cut it near 60 to 70.` });
    if (desc && desc.length > 160) notes.push({ check: "Description", note: `${desc.length} characters. It is usually cut near 150 to 160.` });
    if (!String(p.image).trim()) notes.push({ check: "Image", note: "No image. Shared links look plain without one. Use 1200 x 630 pixels." });
    const data: Record<string, unknown> = {
      answer: `${tags.length} meta tags`,
      tagCount: tags.length,
      titleLength: title.length,
      descriptionLength: desc.length,
      previewTitle: title.slice(0, 70) + (title.length > 70 ? "..." : ""),
      previewDescription: desc.slice(0, 160) + (desc.length > 160 ? "..." : ""),
      previewDomain: getHostname(String(p.url)).toUpperCase(),
      metaTags: tags.join("\n"),
    };
    if (notes.length) data.checks = notes;
    return data;
  },

  "json-ld-schema-generator": (p) => {
    const t = p.type;
    const name = String(p.name).trim();
    if (!name && t !== "FAQPage") throw xErr("MISSING_NAME", "Please enter a name or headline.");
    const d: Record<string, unknown> = { "@context": "https://schema.org", "@type": t };
    const desc = String(p.description).trim();
    const url = String(p.url).trim();
    const img = String(p.image).trim();
    for (const [lbl, v] of [["Page address", url], ["Image address", img]] as const) {
      if (v && !URL_RE.test(v)) throw xErr("INVALID_URL", `${lbl} must start with http:// or https://.`);
    }
    if (t === "Article") {
      d.headline = name.slice(0, 110);
      if (String(p.author).trim()) d.author = { "@type": "Person", name: String(p.author).trim() };
      if (String(p.date).trim()) {
        if (!W3C_DATE.test(String(p.date).trim())) throw xErr("INVALID_DATE", "Date must look like 2026-01-15.");
        d.datePublished = String(p.date).trim();
      }
    } else if (t === "Product") {
      d.name = name;
      if (String(p.author).trim()) d.brand = { "@type": "Brand", name: String(p.author).trim() };
      if (String(p.price).trim()) {
        const pn = Number(p.price);
        if (Number.isNaN(pn)) throw xErr("INVALID_PRICE", "Price must be a number such as 19.99.");
        d.offers = {
          "@type": "Offer",
          price: String(p.price).trim(),
          priceCurrency: String(p.currency).trim().toUpperCase() || "USD",
          availability: "https://schema.org/InStock",
        };
      }
    } else if (t === "FAQPage") {
      const qa: Record<string, unknown>[] = [];
      for (const ln of linesOf(p.faq, 100)) {
        const idx = ln.indexOf("|");
        if (idx === -1) throw xErr("INVALID_FAQ", `'${ln.slice(0, 50)}' needs a question and an answer separated by |.`);
        const q = ln.slice(0, idx).trim();
        const a = ln.slice(idx + 1).trim();
        if (q && a) qa.push({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a } });
      }
      if (!qa.length) throw xErr("NO_QUESTIONS", "Please add at least one line like: question | answer.");
      d.mainEntity = qa;
    } else {
      d.name = name;
      if (t === "LocalBusiness") {
        if (String(p.address).trim()) d.address = { "@type": "PostalAddress", streetAddress: String(p.address).trim() };
        if (String(p.phone).trim()) d.telephone = String(p.phone).trim();
      }
    }
    if (desc && t !== "FAQPage") d.description = desc;
    if (url) d.url = url;
    if (img && t !== "FAQPage") d.image = img;
    const ld = `<script type="application/ld+json">\n${JSON.stringify(d, null, 2).replace(/<\//g, "<\\/")}\n</script>`;
    return {
      answer: `${t} structured data`,
      type: t,
      properties: Object.keys(d).length - 1,
      jsonLd: ld,
    };
  },

  "serp-snippet-pixel-previewer": (p) => {
    const title = String(p.title).trim();
    const desc = String(p.description).trim().split(/\s+/).filter(Boolean).join(" ");
    if (!title) throw xErr("MISSING_TITLE", "Please enter a title.");
    const [tmax, dmax] = p.device === "desktop" ? [600, 920] : [580, 680];
    const tw = pxWidth(title, 20);
    const dw = pxWidth(desc, 14);
    const cut = (s: string, size: number, lim: number) => {
      if (pxWidth(s, size) <= lim) return s;
      let out = "";
      for (const ch of s) {
        if (pxWidth(`${out}${ch}...`, size) > lim) break;
        out += ch;
      }
      return `${out.replace(/\s+$/, "")}...`;
    };
    return {
      answer: `Title ${fN(tw, 0)}px of ${tmax}px, description ${fN(dw, 0)}px of ${dmax}px`,
      titlePixels: rPy(tw),
      titleLimitPixels: tmax,
      titleCharacters: title.length,
      titleStatus: tw <= tmax ? "fits" : "will be cut",
      descriptionPixels: rPy(dw),
      descriptionLimitPixels: dmax,
      descriptionCharacters: desc.length,
      descriptionStatus: dw <= dmax ? "fits" : "will be cut",
      previewUrl: String(p.url).trim(),
      previewTitle: cut(title, 20, tmax),
      previewDescription: cut(desc, 14, dmax),
    };
  },

  "keyword-density-ngram-analyzer": (p) => {
    const raw = String(p.text);
    const src = p.lowercase ? raw.toLowerCase() : raw;
    const words = Array.from(src.matchAll(/[\p{L}\p{N}_'’-]+/gu))
      .map((m) => m[0].replace(/^['’-]+|['’-]+$/g, ""))
      .filter(Boolean);
    if (!words.length) throw xErr("NO_WORDS", "No words were found in the text.");
    const n = Number(p.n);
    const counts: Record<string, number> = {};
    for (let i = 0; i <= words.length - n; i++) {
      const g = words.slice(i, i + n);
      if (p.stopwords && (STOP_WORDS.has(g[0].toLowerCase()) || STOP_WORDS.has(g[g.length - 1].toLowerCase()) || (n === 1 && g[0].length < 2))) {
        continue;
      }
      const phrase = g.join(" ");
      counts[phrase] = (counts[phrase] ?? 0) + 1;
    }
    const total = Math.max(1, words.length - n + 1);
    const rows = Object.entries(counts)
      .filter(([, v]) => v >= p.min_count)
      .sort(([ak, av], [bk, bv]) => (bv !== av ? bv - av : ak < bk ? -1 : ak > bk ? 1 : 0))
      .slice(0, p.top)
      .map(([phrase, count]) => ({ phrase, count, "density %": rPy((count * 100) / total, 2) }));
    const distinct = Object.keys(counts).length;
    return {
      answer: `${words.length} words, ${distinct} distinct phrases${rows.length ? `, top phrase '${rows[0].phrase}'` : ""}`,
      totalWords: words.length,
      distinctPhrases: distinct,
      phraseLength: n,
      shown: rows.length,
      phrases: rows.length ? rows : [{ phrase: "(none reach the minimum count)", count: 0, "density %": 0 }],
    };
  },

  "canonical-hreflang-tag-generator": (p) => {
    const can = String(p.canonical).trim();
    if (!URL_RE.test(can)) throw xErr("INVALID_URL", "The canonical address must start with http:// or https://.");
    const alts: [string, string][] = [];
    const seen = new Set<string>();
    for (const ln of linesOf(p.alternates, 300)) {
      const idx = ln.indexOf("|");
      if (idx === -1) throw xErr("INVALID_ALTERNATE", `'${ln.slice(0, 50)}' needs a language and an address separated by |.`);
      const lang = ln.slice(0, idx).trim();
      const url = ln.slice(idx + 1).trim();
      if (!LANG_RE.test(lang)) throw xErr("INVALID_LANGUAGE", `'${lang}' is not a language code. Use codes like en, km or fr-CA.`);
      if (!URL_RE.test(url)) throw xErr("INVALID_URL", `'${url.slice(0, 60)}' must start with http:// or https://.`);
      if (seen.has(lang.toLowerCase())) throw xErr("DUPLICATE_LANGUAGE", `The language '${lang}' is listed twice.`);
      seen.add(lang.toLowerCase());
      alts.push([lang, url]);
    }
    const xd = String(p.x_default).trim();
    if (xd && !URL_RE.test(xd)) throw xErr("INVALID_URL", "The x-default address must start with http:// or https://.");
    const notes: Record<string, string>[] = [];
    if (!alts.some(([, u]) => u === can)) {
      notes.push({ check: "Self reference", note: "The canonical address is not in the language list. Every version should list itself and all others." });
    }
    const tags = [
      `<link rel="canonical" href="${xesc(can, true)}">`,
      ...alts.map(([l, u]) => `<link rel="alternate" hreflang="${l}" href="${xesc(u, true)}">`),
    ];
    if (xd) tags.push(`<link rel="alternate" hreflang="x-default" href="${xesc(xd, true)}">`);
    else notes.push({ check: "x-default", note: "No x-default tag. It tells search engines which page to show people whose language is not listed." });
    const data: Record<string, unknown> = {
      answer: `1 canonical and ${alts.length + (xd ? 1 : 0)} hreflang tags`,
      canonical: can,
      languages: alts.length,
      tags: tags.join("\n"),
    };
    if (notes.length) data.checks = notes;
    return data;
  },

  "html-heading-structure-auditor": (p) => {
    const doc = new DOMParser().parseFromString(p.html, "text/html");
    const hs = Array.from(doc.querySelectorAll("h1,h2,h3,h4,h5,h6"));
    if (!hs.length) throw xErr("NO_HEADINGS", "No H1 to H6 headings were found in the HTML.");
    const rows: Record<string, unknown>[] = [];
    const issues: Record<string, string>[] = [];
    const counts: Record<number, number> = {};
    let prev = 0;
    hs.forEach((h, idx) => {
      const i = idx + 1;
      const lvl = Number(h.tagName.slice(1));
      const txt = (h.textContent || "").trim().split(/\s+/).filter(Boolean).join(" ");
      counts[lvl] = (counts[lvl] ?? 0) + 1;
      rows.push({ "#": i, level: `H${lvl}`, outline: `${"  ".repeat(lvl - 1)}${txt || "(empty)"}`, length: txt.length });
      if (!txt) issues.push({ level: "error", message: `Heading ${i} (H${lvl}) is empty.` });
      if (prev && lvl > prev + 1) issues.push({ level: "warning", message: `Heading ${i} jumps from H${prev} to H${lvl}. Do not skip levels.` });
      if (!prev && lvl !== 1) issues.push({ level: "warning", message: `The first heading is H${lvl}. The page should start with an H1.` });
      prev = lvl;
    });
    if (!counts[1]) issues.push({ level: "error", message: "There is no H1." });
    if ((counts[1] ?? 0) > 1) issues.push({ level: "warning", message: `There are ${counts[1]} H1 tags. Use one per page.` });
    return {
      answer: `${hs.length} headings, ${counts[1] ?? 0} H1, ${issues.length} issue(s)`,
      headings: hs.length,
      h1: counts[1] ?? 0,
      h2: counts[2] ?? 0,
      h3: counts[3] ?? 0,
      h4: counts[4] ?? 0,
      h5: counts[5] ?? 0,
      h6: counts[6] ?? 0,
      issues: issues.length ? issues : [{ level: "ok", message: "No problems found." }],
      outline: rows.slice(0, 300),
    };
  },

  "html-link-extractor-auditor": (p) => {
    const doc = new DOMParser().parseFromString(p.html, "text/html");
    const host = getHostname(String(p.site).trim()).replace(/^www\./, "");
    const links = Array.from(doc.querySelectorAll("a"));
    if (!links.length) throw xErr("NO_LINKS", "No <a> links were found in the HTML.");
    const rows: Record<string, string>[] = [];
    const counts: Record<string, number> = {};
    for (const a of links.slice(0, 5000)) {
      const href = (a.getAttribute("href") || "").trim();
      const relStr = a.getAttribute("rel") || "";
      const rel = relStr.split(/\s+/).filter(Boolean).map((r) => r.toLowerCase());
      const img = a.querySelector("img");
      const txt = (a.textContent || "").trim().split(/\s+/).filter(Boolean).join(" ") || (img ? img.getAttribute("alt") || "" : "");
      let kind: string;
      if (!href) kind = "no href";
      else if (href.startsWith("#")) kind = "anchor";
      else if (href.toLowerCase().startsWith("mailto:")) kind = "email";
      else if (href.toLowerCase().startsWith("tel:")) kind = "phone";
      else if (href.toLowerCase().startsWith("javascript:")) kind = "javascript";
      else {
        const h = /^https?:/i.test(href) ? getHostname(href).replace(/^www\./, "") : "";
        kind = !h || h === host ? "internal" : "external";
      }
      counts[kind] = (counts[kind] ?? 0) + 1;
      const notes: string[] = [];
      if (!txt) notes.push("empty anchor text");
      if (rel.includes("nofollow")) notes.push("nofollow");
      if (a.getAttribute("target") === "_blank" && !rel.includes("noopener") && !rel.includes("noreferrer")) {
        notes.push("target=_blank without noopener");
      }
      if (kind === "javascript" || kind === "no href") notes.push("not crawlable");
      rows.push({ type: kind, link: href.slice(0, 120), text: txt.slice(0, 60), notes: notes.join(", ") });
    }
    const flagged = rows.filter((r) => r.notes && r.notes !== "nofollow").length;
    return {
      answer: `${rows.length} links, ${counts.internal ?? 0} internal, ${counts.external ?? 0} external, ${flagged} need attention`,
      totalLinks: rows.length,
      internal: counts.internal ?? 0,
      external: counts.external ?? 0,
      anchors: counts.anchor ?? 0,
      email: counts.email ?? 0,
      phone: counts.phone ?? 0,
      needAttention: flagged,
      links: rows,
    };
  },

  "html-image-alt-auditor": (p) => {
    const doc = new DOMParser().parseFromString(p.html, "text/html");
    const imgs = Array.from(doc.querySelectorAll("img"));
    if (!imgs.length) throw xErr("NO_IMAGES", "No <img> tags were found in the HTML.");
    const rows: Record<string, unknown>[] = [];
    let miss = 0;
    let empty = 0;
    let nolazy = 0;
    let nodim = 0;
    imgs.slice(0, 3000).forEach((im, idx) => {
      const i = idx + 1;
      const alt = im.getAttribute("alt");
      const status = alt === null ? "missing" : !alt.trim() ? "empty (decorative)" : "ok";
      if (status === "missing") miss += 1;
      if (status.startsWith("empty")) empty += 1;
      const lazy = (im.getAttribute("loading") || "").toLowerCase() === "lazy";
      const dims = Boolean(im.getAttribute("width") && im.getAttribute("height"));
      if (!lazy) nolazy += 1;
      if (!dims) nodim += 1;
      const notes: string[] = [];
      if (status === "missing") notes.push("add alt text");
      if (alt && alt.length > 125) notes.push("alt is long (over 125 characters)");
      if (!dims) notes.push("no width and height (layout shift)");
      rows.push({
        "#": i,
        image: (im.getAttribute("src") || im.getAttribute("data-src") || "").slice(0, 80),
        alt: status !== "ok" ? status : alt!.slice(0, 60),
        lazy: lazy ? "yes" : "no",
        "size set": dims ? "yes" : "no",
        notes: notes.join(", "),
      });
    });
    return {
      answer: `${imgs.length} images: ${miss} without alt, ${empty} empty alt`,
      images: imgs.length,
      missingAlt: miss,
      emptyAlt: empty,
      notLazy: nolazy,
      noDimensions: nodim,
      details: rows,
    };
  },

  "redirect-rules-generator": (p) => {
    const pairs: [string, string][] = [];
    const seen = new Set<string>();
    for (const ln of linesOf(p.pairs, 2000)) {
      const m = /^(\S+)\s*(?:->|=>|,|\t)\s*(.+)$/.exec(ln) ?? /^(\S+)\s+(.+)$/.exec(ln);
      if (!m || !m[1] || !m[2]) throw xErr("INVALID_PAIR", `'${ln.slice(0, 60)}' needs an old and a new address, like /old -> /new.`);
      const old = m[1].trim();
      const neu = m[2].trim();
      if (!old.startsWith("/")) throw xErr("INVALID_PATH", `The old address '${old.slice(0, 50)}' must start with /.`);
      if (!neu.startsWith("/") && !URL_RE.test(neu)) {
        throw xErr("INVALID_PATH", `The new address '${neu.slice(0, 50)}' must start with / or http(s)://.`);
      }
      for (const v of [old, neu]) {
        if (BAD_PATH.test(v)) {
          throw xErr(
            "UNSAFE_PATH",
            `'${v.slice(0, 50)}' has spaces or characters that are not safe in server rules (quotes, semicolons, braces, $, backslash, angle brackets, |).`,
          );
        }
      }
      if (seen.has(old)) throw xErr("DUPLICATE_SOURCE", `The old address '${old}' is listed twice.`);
      seen.add(old);
      pairs.push([old, neu]);
    }
    const code = Number(p.code);
    const olds = new Set(pairs.map(([o]) => o));
    const notes: Record<string, string>[] = [];
    for (const [o, n] of pairs) {
      if (o === n) notes.push({ problem: "loop", rule: `${o} -> ${n}` });
      else if (olds.has(n)) notes.push({ problem: "chain (the target is redirected again)", rule: `${o} -> ${n}` });
    }
    const perm = code === 301 || code === 308;
    const blocks: Record<string, string> = {
      apache: pairs.map(([o, n]) => `Redirect ${code} ${o} ${n}`).join("\n"),
      nginx: pairs.map(([o, n]) => `location = ${o} { return ${code} ${n}; }`).join("\n"),
      vercel: JSON.stringify({ redirects: pairs.map(([o, n]) => ({ source: o, destination: n, permanent: perm })) }, null, 2),
      netlify: pairs.map(([o, n]) => `${o} ${n} ${code}`).join("\n"),
    };
    const names: Record<string, string> = { apache: "htaccess", nginx: "nginxConf", vercel: "vercelJson", netlify: "netlifyRedirects" };
    const data: Record<string, unknown> = {
      answer: `${pairs.length} redirect rules`,
      rules: pairs.length,
      type: code,
      problemsFound: notes.length,
    };
    const targets = p.target === "all" ? ["apache", "nginx", "vercel", "netlify"] : [p.target];
    for (const k of targets) data[names[k]] = blocks[k];
    if (notes.length) data.problems = notes;
    return data;
  },

  "utm-campaign-url-builder": (p) => {
    const urls = linesOf(p.urls, 1000);
    const utmClean = (v: string) => v.trim().replace(/\s+/g, "-");
    if (p.mode === "parse") {
      const rows: Record<string, string>[] = [];
      for (const u of urls) {
        if (!URL_RE.test(u)) {
          const r: Record<string, string> = { url: u.slice(0, 80) };
          for (const k of UTM_KEYS) r[k] = "";
          r.note = "not a full address";
          rows.push(r);
          continue;
        }
        const qIdx = u.indexOf("?");
        const hIdx = u.indexOf("#");
        const queryStr = qIdx === -1 ? "" : hIdx !== -1 && hIdx > qIdx ? u.slice(qIdx + 1, hIdx) : u.slice(qIdx + 1);
        const q = Object.fromEntries(parseQsl(queryStr));
        const r: Record<string, string> = { url: u.slice(0, 80) };
        for (const k of UTM_KEYS) r[k] = q[k] ?? "";
        r.note = UTM_KEYS.some((k) => k in q) ? "" : "no UTM parameters";
        rows.push(r);
      }
      const tagged = rows.filter((r) => !r.note).length;
      return { answer: `${tagged} of ${rows.length} links have UTM parameters`, links: rows.length, tagged, parsed: rows };
    }
    const rawVals: Record<string, string> = {
      utm_source: p.source,
      utm_medium: p.medium,
      utm_campaign: p.campaign,
      utm_term: p.term,
      utm_content: p.content,
      utm_id: p.campaign_id,
    };
    for (const k of ["utm_source", "utm_medium", "utm_campaign"]) {
      if (!String(rawVals[k]).trim()) throw xErr("MISSING_UTM", `Please fill in ${k.slice(4)}. Source, medium and campaign are required.`);
    }
    const vals: [string, string][] = [];
    for (const [k, v] of Object.entries(rawVals)) {
      if (String(v).trim()) vals.push([k, p.lowercase ? utmClean(v).toLowerCase() : utmClean(v)]);
    }
    const out: string[] = [];
    for (const u of urls) {
      if (!URL_RE.test(u)) throw xErr("INVALID_URL", `'${u.slice(0, 60)}' must start with http:// or https://.`);
      const hIdx = u.indexOf("#");
      const frag = hIdx === -1 ? "" : u.slice(hIdx);
      const base = hIdx === -1 ? u : u.slice(0, hIdx);
      const qIdx = base.indexOf("?");
      const prefix = qIdx === -1 ? base : base.slice(0, qIdx);
      const queryStr = qIdx === -1 ? "" : base.slice(qIdx + 1);
      const q = [...parseQsl(queryStr).filter(([k]) => !UTM_KEYS.includes(k)), ...vals];
      const encQ = q.map(([k, v]) => `${pyQuote(k, "")}=${pyQuote(v, "")}`).join("&");
      out.push(`${prefix}${encQ ? `?${encQ}` : ""}${frag}`);
    }
    return {
      answer: `${out.length} tagged address(es)`,
      addresses: out.length,
      parameters: vals.length,
      taggedUrls: out.join("\n"),
    };
  },

  "security-txt-generator": (p) => {
    const contacts = linesOf(p.contact, 20);
    if (!contacts.length) throw xErr("MISSING_CONTACT", "Please add at least one contact.");
    for (const c of contacts) {
      if (!/^(mailto:[^@\s]+@[^@\s]+\.[^@\s]+|https:\/\/\S+|tel:\+?[0-9 ()-]{5,})$/.test(c)) {
        throw xErr(
          "INVALID_CONTACT",
          `Contact '${c.slice(0, 60)}' must be mailto:name@host, https://... or tel:+number (RFC 9116 asks for https for web addresses).`,
        );
      }
    }
    const nowMs = Math.floor(Date.now() / 1000) * 1000;
    let expMs: number;
    if (String(p.expires).trim()) {
      const d = parseIsoDate(String(p.expires).trim());
      if (!d) throw xErr("INVALID_DATE", "The expiry date must be a real date like 2030-06-30.");
      expMs = Date.UTC(d.y, d.m - 1, d.d, 23, 59, 59);
      if (expMs <= nowMs) throw xErr("DATE_IN_PAST", "The expiry date is already in the past.");
    } else {
      expMs = nowMs + p.days * 86400 * 1000;
    }
    const expDt = new Date(expMs);
    const expIso = `${expDt.getUTCFullYear()}-${String(expDt.getUTCMonth() + 1).padStart(2, "0")}-${String(expDt.getUTCDate()).padStart(2, "0")}T${String(expDt.getUTCHours()).padStart(2, "0")}:${String(expDt.getUTCMinutes()).padStart(2, "0")}:${String(expDt.getUTCSeconds()).padStart(2, "0")}Z`;
    const expDate = expIso.slice(0, 10);
    const out = [...contacts.map((c) => `Contact: ${c}`), `Expires: ${expIso}`];
    for (const [key, val] of [
      ["Encryption", p.encryption],
      ["Acknowledgments", p.acknowledgments],
      ["Policy", p.policy],
      ["Hiring", p.hiring],
      ["Canonical", p.canonical],
    ] as const) {
      const v = String(val).trim();
      if (v) {
        if (!v.startsWith("https://")) throw xErr("INVALID_URL", `${key} must be an https:// address.`);
        out.push(`${key}: ${v}`);
      }
    }
    if (String(p.languages).trim()) {
      const langs = String(p.languages).split(",").map((x) => x.trim()).filter(Boolean);
      if (!langs.every((x) => LANG_RE.test(x))) throw xErr("INVALID_LANGUAGE", "Preferred languages must be codes like en, km, fr.");
      out.push(`Preferred-Languages: ${langs.join(", ")}`);
    }
    const days = Math.floor((expMs - nowMs) / 86400000);
    const notes = [
      { check: "Expiry", note: `Expires in ${days} days.${days > 366 ? " RFC 9116 recommends under one year." : ""}` },
      { check: "Location", note: "Serve it at /.well-known/security.txt over HTTPS." },
    ];
    return {
      answer: `security.txt with ${contacts.length} contact(s), expires ${expDate}`,
      contacts: contacts.length,
      expires: expDate,
      daysValid: days,
      checks: notes,
      securityTxt: `${out.join("\n")}\n`,
    };
  },

  "ads-txt-app-ads-generator": (p) => {
    const VARS = new Set(["contact", "subdomain", "inventorypartnerdomain", "ownerdomain", "managerdomain"]);
    const rows: Record<string, string>[] = [];
    const issues: Record<string, unknown>[] = [];
    const seen = new Set<string>();
    const out: [number, string, string][] = [];
    const lines = linesOf(p.lines, 20000);
    lines.forEach((ln, idx) => {
      const i = idx + 1;
      if (ln.startsWith("#")) {
        if (p.comments) out.push([1, "", ln]);
        return;
      }
      const hIdx = ln.indexOf("#");
      const body = (hIdx === -1 ? ln : ln.slice(0, hIdx)).trim();
      const cm = hIdx === -1 ? "" : ln.slice(hIdx + 1);
      if (body.includes("=") && !body.includes(",")) {
        const eq = body.indexOf("=");
        const k = body.slice(0, eq).trim();
        const v = body.slice(eq + 1).trim();
        if (!VARS.has(k.toLowerCase()) || !v) {
          issues.push({ line: i, level: "error", message: `Unknown or empty variable '${k}'.` });
          return;
        }
        if (["subdomain", "inventorypartnerdomain", "ownerdomain", "managerdomain"].includes(k.toLowerCase()) && !DOMAIN_RE.test(v)) {
          issues.push({ line: i, level: "error", message: `'${v}' is not a valid domain.` });
          return;
        }
        out.push([2, `~${k}`, `${k.toUpperCase()}=${v}`]);
        return;
      }
      const parts = body.split(",").map((x) => x.trim());
      if (parts.length < 3 || parts.length > 4) {
        issues.push({ line: i, level: "error", message: "Needs 3 or 4 fields: domain, account ID, DIRECT or RESELLER, optional certification ID." });
        return;
      }
      const dom = parts[0].toLowerCase();
      const acct = parts[1];
      const rel = parts[2].toUpperCase();
      const cert = parts.length === 4 ? parts[3] : "";
      if (!DOMAIN_RE.test(dom)) {
        issues.push({ line: i, level: "error", message: `'${dom}' is not a valid advertising system domain.` });
        return;
      }
      if (!acct || /\s/.test(acct)) {
        issues.push({ line: i, level: "error", message: "The account ID is empty or has spaces." });
        return;
      }
      if (rel !== "DIRECT" && rel !== "RESELLER") {
        issues.push({ line: i, level: "error", message: `The relationship must be DIRECT or RESELLER, not '${parts[2]}'.` });
        return;
      }
      if (cert && !/^[0-9a-fA-F]{8,32}$/.test(cert)) {
        issues.push({ line: i, level: "warning", message: `Certification ID '${cert}' is not a typical hex value.` });
      }
      const line = [dom, acct, rel, ...(cert ? [cert.toLowerCase()] : [])].join(", ");
      const key = `${dom}|${acct}|${rel}`;
      if (seen.has(key)) {
        issues.push({ line: i, level: "warning", message: `Duplicate line${p.dedupe ? " (removed)." : "."}` });
        if (p.dedupe) return;
      }
      seen.add(key);
      rows.push({ domain: dom, account: acct, relationship: rel, certification: cert });
      out.push([0, dom, line + (cm.trim() && p.comments ? ` #${cm.trim()}` : "")]);
    });
    if (!rows.length && !out.some((o) => o[0] === 2)) throw xErr("NO_VALID_LINES", "No valid lines were found.");
    if (p.sort === "domain") {
      out.sort((a, b) => {
        const ka = a[0] !== 0 ? 1 : 0;
        const kb = b[0] !== 0 ? 1 : 0;
        if (ka !== kb) return ka - kb;
        return a[1] < b[1] ? -1 : a[1] > b[1] ? 1 : 0;
      });
    }
    const errors = issues.filter((x) => x.level === "error").length;
    const data: Record<string, unknown> = {
      answer: `${rows.length} valid lines, ${errors} error(s)`,
      validLines: rows.length,
      errors,
      warnings: issues.length - errors,
      direct: rows.filter((r) => r.relationship === "DIRECT").length,
      reseller: rows.filter((r) => r.relationship === "RESELLER").length,
      cleanedFile: `${out.map((o) => o[2]).join("\n")}\n`,
    };
    if (issues.length) data.issues = issues.slice(0, 200);
    return data;
  },

  "http-security-headers-checker": (p) => {
    const h = parseHeaders(p.headers);
    if (!Object.keys(h).length) throw xErr("NO_HEADERS", "No headers were found. Paste lines like 'Name: value'.");
    const rows: Record<string, unknown>[] = [];
    const add = (name: string, weight: number, state: string, value: string, advice: string) => {
      const pts = state === "pass" ? weight : state === "warn" ? weight / 2 : 0;
      rows.push({ header: name, status: state, points: pts, max: weight, value: (value || "").slice(0, 120), advice });
    };
    const first = (k: string) => (h[k] ?? [""])[0];

    const hs = first("strict-transport-security");
    const mAge = /max-age\s*=\s*(\d+)/i.exec(hs);
    const age = mAge ? Number(mAge[1]) : 0;
    if (!hs) {
      add("Strict-Transport-Security", 20, "missing", "", "Add 'Strict-Transport-Security: max-age=31536000; includeSubDomains' so browsers always use HTTPS.");
    } else if (age < 15552000) {
      add("Strict-Transport-Security", 20, "warn", hs, `max-age is ${age} s. Use at least 15552000 (180 days), ideally 31536000 (1 year).`);
    } else {
      add("Strict-Transport-Security", 20, "pass", hs, `Good.${hs.toLowerCase().includes("includesubdomains") ? "" : " Consider adding includeSubDomains."}`);
    }

    const csp = first("content-security-policy");
    const dirs = csp ? cspDirectives(csp) : {};
    if (!csp) {
      add("Content-Security-Policy", 25, "missing", "", "Add a Content-Security-Policy that limits where scripts, styles and frames may load from.");
    } else {
      const risky: string[] = [];
      for (const k of ["default-src", "script-src"]) {
        const vals = dirs[k] ?? [];
        if (vals.includes("'unsafe-inline'") || vals.includes("'unsafe-eval'")) {
          risky.push(`${k} allows ${vals.includes("'unsafe-inline'") ? "unsafe-inline" : "unsafe-eval"}`);
        }
        if (vals.includes("*") || (vals.includes("data:") && k === "script-src")) risky.push(`${k} is too open`);
      }
      if (!("default-src" in dirs) && !("script-src" in dirs)) risky.push("no default-src or script-src");
      add("Content-Security-Policy", 25, risky.length ? "warn" : "pass", csp, risky.length ? `Weak: ${risky.join("; ")}.` : "Good.");
    }

    const xfo = first("x-frame-options").toUpperCase();
    if (xfo === "DENY" || xfo === "SAMEORIGIN" || "frame-ancestors" in dirs) {
      add("X-Frame-Options", 10, "pass", xfo || "frame-ancestors in CSP", "Clickjacking is covered.");
    } else if (xfo) {
      add("X-Frame-Options", 10, "warn", xfo, "ALLOW-FROM is obsolete. Use DENY, SAMEORIGIN or CSP frame-ancestors.");
    } else {
      add("X-Frame-Options", 10, "missing", "", "Add 'X-Frame-Options: DENY' (or SAMEORIGIN), or CSP frame-ancestors, to stop clickjacking.");
    }

    const xc = first("x-content-type-options").toLowerCase();
    add("X-Content-Type-Options", 10, xc === "nosniff" ? "pass" : "missing", xc, xc === "nosniff" ? "Good." : "Add 'X-Content-Type-Options: nosniff'.");

    const rp = first("referrer-policy").toLowerCase();
    const good = new Set(["no-referrer", "same-origin", "strict-origin", "strict-origin-when-cross-origin"]);
    const ok = new Set(["no-referrer-when-downgrade", "origin", "origin-when-cross-origin"]);
    const lastRp = rp ? rp.split(",").map((x) => x.trim()).pop()! : "";
    if (!rp) add("Referrer-Policy", 10, "missing", "", "Add 'Referrer-Policy: strict-origin-when-cross-origin'.");
    else if (good.has(lastRp)) add("Referrer-Policy", 10, "pass", rp, "Good.");
    else add("Referrer-Policy", 10, ok.has(lastRp) ? "warn" : "fail", rp, "This policy can leak full addresses. Prefer strict-origin-when-cross-origin.");

    const pp = first("permissions-policy");
    if (pp) add("Permissions-Policy", 10, "pass", pp, "Good.");
    else if (h["feature-policy"]) add("Permissions-Policy", 10, "warn", first("feature-policy"), "Feature-Policy is the old name. Use Permissions-Policy.");
    else add("Permissions-Policy", 10, "missing", "", "Add a Permissions-Policy such as 'camera=(), microphone=(), geolocation=()'.");

    const coop = first("cross-origin-opener-policy").toLowerCase();
    add(
      "Cross-Origin-Opener-Policy",
      5,
      coop === "same-origin" || coop === "same-origin-allow-popups" ? "pass" : coop ? "warn" : "missing",
      coop,
      coop === "same-origin" || coop === "same-origin-allow-popups"
        ? "Good."
        : "Add 'Cross-Origin-Opener-Policy: same-origin' to isolate the window from other sites.",
    );

    const leaks: string[] = [];
    if (/\d/.test(first("server"))) leaks.push(`Server: ${first("server").slice(0, 40)}`);
    if (h["x-powered-by"]) leaks.push(`X-Powered-By: ${first("x-powered-by").slice(0, 40)}`);
    add("No version disclosure", 10, leaks.length ? "warn" : "pass", leaks.join(", "), leaks.length ? "Good." : "Hide the software name and version (Server, X-Powered-By).");
    if (leaks.length) rows[rows.length - 1].advice = "Hide the software name and version (Server, X-Powered-By).";
    else rows[rows.length - 1].advice = "Good.";

    const score = rPy(rows.reduce((a, r) => a + Number(r.points), 0));
    const grade = GRADES.find(([t]) => score >= t)![1];
    const missing = rows.filter((r) => r.status === "missing" || r.status === "fail").map((r) => String(r.header));
    return {
      answer: `Grade ${grade}: ${score}/100`,
      score,
      grade,
      headersFound: Object.keys(h).length,
      missing: missing.join(", ") || "none",
      checks: rows,
    };
  },

  "cookie-set-cookie-parser": (p) => {
    const rows: Record<string, unknown>[] = [];
    let issuesTotal = 0;
    for (const ln of linesOf(p.cookies, 200)) {
      const ck = parseCookie(ln);
      const a = ck.attrs;
      const name = ck.name;
      const issues: string[] = [];
      const samesite = (a.samesite ?? "").toLowerCase();
      const secure = "secure" in a;
      const httponly = "httponly" in a;
      const sensitive = /(sess|sid|token|auth|jwt|login|csrf|xsrf)/i.test(name);
      if (samesite === "none" && !secure) issues.push("SameSite=None requires Secure (browsers reject it)");
      if (!secure) issues.push("missing Secure: the cookie can be sent over plain HTTP");
      if (!httponly) issues.push(`missing HttpOnly: scripts can read it${sensitive ? " (looks sensitive)" : ""}`);
      if (!samesite) issues.push("no SameSite: browsers default to Lax");
      else if (!["lax", "strict", "none"].includes(samesite)) issues.push(`invalid SameSite value '${a.samesite}'`);
      if (name.startsWith("__Host-") && !(secure && a.path === "/" && !("domain" in a))) {
        issues.push("__Host- prefix needs Secure, Path=/ and no Domain");
      }
      if (name.startsWith("__Secure-") && !secure) issues.push("__Secure- prefix needs Secure");
      let life: number | null = null;
      if ("max-age" in a) {
        if (/^-?\d+$/.test(a["max-age"])) life = Number(a["max-age"]);
        else issues.push("Max-Age is not a number");
      }
      if (life !== null && life > 400 * 86400) issues.push("lifetime is over 400 days (Chrome caps it at 400 days)");
      const kind = !("max-age" in a) && !("expires" in a) ? "session" : "persistent";
      if ("domain" in a && !name.startsWith("__Host-")) issues.push(`Domain=${a.domain} shares the cookie with all sub-domains`);
      issuesTotal += issues.length;
      rows.push({
        name: name.slice(0, 40),
        type: kind,
        lifetimeDays: life !== null ? rPy(life / 86400, 2) : "",
        secure: secure ? "yes" : "no",
        httpOnly: httponly ? "yes" : "no",
        sameSite: samesite || "(not set)",
        domain: a.domain ?? "",
        path: a.path ?? "",
        issues: issues.length,
        problems: issues.join("; "),
      });
    }
    const worst = rows.reduce((best, r) => (Number(r.issues) > Number(best.issues) ? r : best), rows[0]);
    return {
      answer: `${rows.length} cookie(s), ${issuesTotal} issue(s)`,
      cookies: rows.length,
      issues: issuesTotal,
      cookiesWithoutSecure: rows.filter((r) => r.secure === "no").length,
      cookiesWithoutHttpOnly: rows.filter((r) => r.httpOnly === "no").length,
      mostIssues: worst.name,
      details: rows,
    };
  },

  "manifest-webmanifest-generator": (p) => {
    const name = String(p.name).trim();
    const short = String(p.short_name).trim();
    if (!name) throw xErr("MISSING_NAME", "Please enter the app name.");
    if (name.length > 45) throw xErr("NAME_TOO_LONG", "The name should be at most 45 letters.");
    const sizes: number[] = [];
    for (const s of String(p.sizes).trim().split(/[,\s]+/).filter(Boolean)) {
      const n = Number(s);
      if (!/^\d+$/.test(s) || n < 16 || n > 1024) throw xErr("INVALID_SIZE", `Icon size '${s.slice(0, 10)}' must be a number from 16 to 1024.`);
      if (!sizes.includes(n)) sizes.push(n);
    }
    if (!sizes.length) throw xErr("INVALID_SIZE", "Please enter at least one icon size, for example 192,512.");
    if (!String(p.icon_path).includes("{size}")) {
      throw xErr("INVALID_ICON_PATH", "The icon path must contain {size}, for example /icons/icon-{size}.png.");
    }
    const start = String(p.start_url).trim() || "/";
    const scope = String(p.scope).trim() || "/";
    if (start.startsWith("/") && scope.startsWith("/") && !start.startsWith(scope)) {
      throw xErr("START_OUTSIDE_SCOPE", `The start address ${start} is outside the scope ${scope}.`);
    }
    const theme = colorOk(p.theme_color, "Theme colour");
    const bg = colorOk(p.background_color, "Background colour");
    const icons = [...sizes].sort((a, b) => a - b).map((s) => ({
      src: String(p.icon_path).replace(/\{size\}/g, String(s)),
      sizes: `${s}x${s}`,
      type: "image/png",
      purpose: "any",
    }));
    if (p.maskable) {
      const big = Math.max(...sizes);
      icons.push({
        src: String(p.icon_path).replace(/\{size\}/g, String(big)),
        sizes: `${big}x${big}`,
        type: "image/png",
        purpose: "maskable",
      });
    }
    const rawMan: Record<string, unknown> = {
      name,
      short_name: short || name.slice(0, 12),
      description: String(p.description).trim(),
      start_url: start,
      scope,
      display: p.display,
      orientation: p.orientation,
      theme_color: theme,
      background_color: bg,
      lang: String(p.lang).trim() || "en",
      icons,
    };
    const man = Object.fromEntries(Object.entries(rawMan).filter(([, v]) => v !== ""));
    const notes: string[] = [];
    if (short.length > 12) notes.push("The short name is over 12 letters and may be cut off on home screens.");
    if (!(sizes.some((s) => s >= 192) && sizes.some((s) => s >= 512))) {
      notes.push("Chrome needs a 192x192 and a 512x512 icon to offer installation.");
    }
    notes.push("Serve the file with the content type application/manifest+json.");
    const head = `<link rel="manifest" href="/manifest.webmanifest">\n<meta name="theme-color" content="${theme}">`;
    return {
      answer: `Manifest with ${icons.length} icon(s)`,
      icons: icons.length,
      installable: !notes.some((n) => n.includes("Chrome needs")) ? "yes" : "needs 192 and 512 icons",
      manifestJson: JSON.stringify(man, null, 2),
      headTags: head,
      notes: notes.join("\n"),
    };
  },

  "rss-atom-feed-generator": (p) => {
    const title = String(p.title).trim();
    const link = String(p.link).trim();
    if (!title) throw xErr("MISSING_TITLE", "Please enter the feed title.");
    if (!isUrl(link)) throw xErr("INVALID_URL", "The website address must start with http:// or https://.");
    const items: [string, string, Ymd, string][] = [];
    for (const ln of linesOf(p.items, 500)) {
      const bits = ln.split("|").map((b) => b.trim());
      if (bits.length < 3) throw xErr("INVALID_ITEM", `'${ln.slice(0, 50)}' needs Title | Address | Date.`);
      const [t, u, d] = bits;
      if (!t || !isUrl(u)) throw xErr("INVALID_ITEM", `'${ln.slice(0, 50)}' needs a title and a full address.`);
      const day = parseIsoDate(d);
      if (!day) throw xErr("INVALID_DATE", `'${d.slice(0, 20)}' must be a real date like 2026-01-31.`);
      items.push([t, u, day, bits.slice(3).join(" | ")]);
    }
    if (!items.length) throw xErr("NO_ITEMS", "Please add at least one post.");
    items.sort((a, b) => toOrdinal(b[2]) - toOrdinal(a[2]));
    const latest = items[0][2];
    let out: string[];
    if (p.format === "rss") {
      out = [
        '<?xml version="1.0" encoding="UTF-8"?>',
        '<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">',
        "  <channel>",
        `    <title>${xesc(title)}</title>`,
        `    <link>${xesc(link)}</link>`,
        `    <description>${xesc(String(p.description).trim() || title)}</description>`,
        `    <language>${xesc(String(p.language).trim() || "en")}</language>`,
        `    <lastBuildDate>${formatRfc2822Utc(latest)}</lastBuildDate>`,
      ];
      if (isUrl(String(p.feed_url).trim())) {
        out.push(`    <atom:link href="${xesc(String(p.feed_url).trim(), true)}" rel="self" type="application/rss+xml"/>`);
      }
      for (const [t, u, d, s] of items) {
        out.push("    <item>", `      <title>${xesc(t)}</title>`, `      <link>${xesc(u)}</link>`, `      <guid isPermaLink="true">${xesc(u)}</guid>`, `      <pubDate>${formatRfc2822Utc(d)}</pubDate>`);
        if (s) out.push(`      <description>${xesc(s)}</description>`);
        if (String(p.author).trim()) out.push(`      <dc:creator xmlns:dc="http://purl.org/dc/elements/1.1/">${xesc(String(p.author).trim())}</dc:creator>`);
        out.push("    </item>");
      }
      out.push("  </channel>", "</rss>");
    } else {
      const isoDt = (d: Ymd) => `${String(d.y).padStart(4, "0")}-${String(d.m).padStart(2, "0")}-${String(d.d).padStart(2, "0")}T00:00:00Z`;
      out = [
        '<?xml version="1.0" encoding="UTF-8"?>',
        `<feed xmlns="http://www.w3.org/2005/Atom" xml:lang="${xesc(String(p.language).trim() || "en", true)}">`,
        `  <title>${xesc(title)}</title>`,
        `  <link href="${xesc(link, true)}"/>`,
      ];
      if (isUrl(String(p.feed_url).trim())) out.push(`  <link href="${xesc(String(p.feed_url).trim(), true)}" rel="self"/>`);
      out.push(`  <id>${xesc(link)}</id>`, `  <updated>${isoDt(latest)}</updated>`);
      if (String(p.description).trim()) out.push(`  <subtitle>${xesc(String(p.description).trim())}</subtitle>`);
      if (String(p.author).trim()) out.push(`  <author><name>${xesc(String(p.author).trim())}</name></author>`);
      for (const [t, u, d, s] of items) {
        out.push("  <entry>", `    <title>${xesc(t)}</title>`, `    <link href="${xesc(u, true)}"/>`, `    <id>${xesc(u)}</id>`, `    <updated>${isoDt(d)}</updated>`);
        if (s) out.push(`    <summary>${xesc(s)}</summary>`);
        out.push("  </entry>");
      }
      out.push("</feed>");
    }
    const xml = `${out.join("\n")}\n`;
    const newest = `${String(latest.y).padStart(4, "0")}-${String(latest.m).padStart(2, "0")}-${String(latest.d).padStart(2, "0")}`;
    return {
      answer: `${p.format.toUpperCase()} feed with ${items.length} post(s)`,
      posts: items.length,
      format: p.format,
      newest,
      feedXml: xml,
    };
  },
});
