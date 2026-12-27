/* URL extraction from text and structured formats. Everything is parsed as text or in an inert DOM: nothing is executed, rendered or fetched.
 * Scanning uses bounded linear patterns and a hard cap on results so hostile input cannot freeze the tab. */
import { collectLinks, parseHtml, parseXml, resolve } from "./b-html";
import { parseSitemap } from "./b-sitemap";
import { LIMITS } from "./errors";

export interface Found {
  url: string;
  /** Where it was found: attribute, JSON path, CSV cell, log field, line number ... */
  where: string;
  line?: number;
}

export interface ExtractCtx {
  max: number;
  /** Count of results dropped by the cap. */
  dropped: number;
  includeRelative: boolean;
  includeBare: boolean;
  includeComments: boolean;
  includeData: boolean;
}

export const newCtx = (over: Partial<ExtractCtx> = {}): ExtractCtx => ({
  max: LIMITS.maxItems,
  dropped: 0,
  includeRelative: false,
  includeBare: false,
  includeComments: true,
  includeData: false,
  ...over,
});

const ABS = /\b(?:https?|ftps?|wss?|sftp):\/\/[^\s<>"'`\\^{}|[\]\u0000-\u001f]{1,2000}/gi;
const BARE = /(?<![\w@./-])(?:www\.)[a-z0-9-]{1,63}(?:\.[a-z0-9-]{1,63}){1,6}(?:\/[^\s<>"'`\\^{}|[\]]{0,1000})?/gi;
const PROTO_REL = /(?<![:\w])\/\/[a-z0-9-]{1,63}(?:\.[a-z0-9-]{1,63}){1,6}(?:\/[^\s<>"'`\\^{}|[\]]{0,1000})?/gi;

/** Removes trailing punctuation that belongs to the sentence, keeping a closing bracket when the URL has its opener. */
export function trimUrl(u: string): string {
  let s = u;
  for (;;) {
    const last = s[s.length - 1];
    if (!last) return s;
    if (/[.,;:!?'"*_~]/.test(last)) s = s.slice(0, -1);
    else if (last === ")" && (s.match(/\(/g) ?? []).length < (s.match(/\)/g) ?? []).length) s = s.slice(0, -1);
    else if ((last === "]" || last === "}") && s.indexOf(last === "]" ? "[" : "{") < 0) s = s.slice(0, -1);
    else return s;
  }
}

export function push(ctx: ExtractCtx, out: Found[], f: Found): void {
  if (out.length >= ctx.max) ctx.dropped += 1;
  else out.push(f);
}

/** Absolute URLs (and optionally bare www. and protocol-relative ones) in free text. */
export function scanText(text: string, ctx: ExtractCtx, where = "text", baseLine = 0, out: Found[] = []): Found[] {
  const lineOf = (index: number, base: number): number => {
    let n = base;
    for (let i = text.indexOf("\n"); i >= 0 && i < index; i = text.indexOf("\n", i + 1)) n += 1;
    return n;
  };
  const withLine = text.length < 2_000_000 && baseLine >= 0;
  const regs = [ABS, ...(ctx.includeBare ? [BARE, PROTO_REL] : [])];
  for (const re of regs) {
    re.lastIndex = 0;
    for (const m of text.matchAll(re)) {
      const url = trimUrl(m[0]);
      if (url.length > 8) push(ctx, out, { url, where, line: withLine ? lineOf(m.index ?? 0, baseLine + 1) : undefined });
      if (ctx.dropped > 0) return out;
    }
  }
  return out;
}

// ------------------------------------------------------------------------------------------------- formats
export function fromHtml(text: string, ctx: ExtractCtx, base: string | null): Found[] {
  const doc = parseHtml(text);
  const out: Found[] = [];
  for (const l of collectLinks(doc, base, null, ctx.max)) {
    if (!ctx.includeRelative && !/^[a-z][a-z0-9+.-]*:|^\/\//i.test(l.url)) continue;
    push(ctx, out, { url: l.url, where: `<${l.tag} ${l.attribute}>` });
  }
  const body = doc.body?.textContent ?? "";
  scanText(body, ctx, "text").forEach((f) => out.length < ctx.max && out.push(f));
  if (ctx.includeComments) {
    const walker = doc.createTreeWalker(doc, 128); // SHOW_COMMENT
    for (let n = walker.nextNode(); n; n = walker.nextNode()) scanText(n.nodeValue ?? "", ctx, "comment", -1, out);
  }
  return out;
}

export function fromXml(text: string, ctx: ExtractCtx, includeNamespaces = false): Found[] {
  const doc = parseXml(text);
  if (!doc) return scanText(text, ctx, "text (not well-formed XML)");
  const out: Found[] = [];
  const visit = (el: Element, depth: number): void => {
    if (depth > 200 || out.length >= ctx.max) return;
    for (const a of el.attributes) {
      if (!includeNamespaces && (a.name === "xmlns" || a.name.startsWith("xmlns:"))) continue;
      scanText(a.value, ctx, `@${a.name}`, -1, out);
    }
    for (const n of el.childNodes) {
      if (n.nodeType === 1) visit(n as Element, depth + 1);
      else if (n.nodeType === 3 || n.nodeType === 4) scanText(n.nodeValue ?? "", ctx, `<${el.localName}>`, -1, out);
      else if (n.nodeType === 8 && ctx.includeComments) scanText(n.nodeValue ?? "", ctx, "comment", -1, out);
    }
  };
  visit(doc.documentElement, 0);
  return out;
}

export function fromJson(text: string, ctx: ExtractCtx): { found: Found[]; parsed: boolean } {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return { found: scanText(text, ctx, "text (not valid JSON)"), parsed: false };
  }
  const out: Found[] = [];
  let nodes = 0;
  const walk = (v: unknown, path: string, depth: number): void => {
    if (depth > 100 || nodes++ > 2_000_000 || out.length >= ctx.max) return;
    if (typeof v === "string") {
      if (/^(https?|ftps?|wss?):\/\/\S+$/i.test(v.trim()) || (ctx.includeRelative && /^(\.{0,2}\/)[^\s]*$/.test(v)))
        push(ctx, out, { url: v.trim(), where: path || "$" });
      else scanText(v, ctx, path || "$", -1, out);
    } else if (Array.isArray(v)) v.forEach((x, i) => walk(x, `${path}[${i}]`, depth + 1));
    else if (v && typeof v === "object") for (const [k, x] of Object.entries(v)) walk(x, path ? `${path}.${k}` : k, depth + 1);
  };
  walk(data, "", 0);
  return { found: out, parsed: true };
}

export function parseCsv(text: string, delimiter: string, maxRows: number): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let inq = false;
  for (let i = 0; i < text.length; i += 1) {
    const c = text[i];
    if (inq) {
      if (c === '"') {
        if (text[i + 1] === '"') {
          cell += '"';
          i += 1;
        } else inq = false;
      } else cell += c;
    } else if (c === '"' && cell === "") inq = true;
    else if (c === delimiter) {
      row.push(cell);
      cell = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i += 1;
      row.push(cell);
      cell = "";
      rows.push(row);
      row = [];
      if (rows.length >= maxRows) return rows;
    } else cell += c;
  }
  if (cell !== "" || row.length) {
    row.push(cell);
    rows.push(row);
  }
  return rows;
}

export function detectDelimiter(text: string): string {
  const head = text.slice(0, 4000);
  const counts = [",", ";", "\t", "|"].map((d) => [d, head.split(d).length] as const);
  return counts.sort((a, b) => b[1] - a[1])[0][0];
}

export function fromCsv(text: string, ctx: ExtractCtx, delimiter: string, column: string): Found[] {
  const d = delimiter === "auto" ? detectDelimiter(text) : delimiter === "tab" ? "\t" : delimiter;
  const rows = parseCsv(text, d, ctx.max * 2);
  const out: Found[] = [];
  const header = rows[0] ?? [];
  const idx = column ? header.findIndex((h) => h.trim().toLowerCase() === column.trim().toLowerCase()) : -1;
  const only = column && /^\d+$/.test(column.trim()) ? Number(column) - 1 : idx;
  rows.forEach((r, ri) =>
    r.forEach((c, ci) => {
      if (column && ci !== only) return;
      const before = out.length;
      scanText(c, ctx, `row ${ri + 1} col ${ci + 1}${header[ci] ? ` (${header[ci].slice(0, 30)})` : ""}`, -1, out);
      if (out.length === before && ctx.includeRelative && /^\/[^\s]*$/.test(c.trim()))
        push(ctx, out, { url: c.trim(), where: `row ${ri + 1} col ${ci + 1}` });
    }),
  );
  return out;
}

export function fromMarkdown(text: string, ctx: ExtractCtx, skipCode: boolean): Found[] {
  let src = text;
  if (skipCode) src = src.replace(/^(```|~~~)[^\n]*\n[\s\S]*?^\1[ \t]*$/gm, (m) => "\n".repeat(m.split("\n").length - 1));
  const out: Found[] = [];
  const re = /!?\[[^\]\n]{0,500}\]\(\s*<?([^)\s>]{1,2000})>?(?:\s+(?:"[^"]*"|'[^']*'))?\s*\)/g;
  for (const m of src.matchAll(re))
    if (ctx.includeRelative || /^[a-z][a-z0-9+.-]*:|^\/\//i.test(m[1]))
      push(ctx, out, { url: m[1], where: m[0].startsWith("!") ? "image" : "link" });
  for (const m of src.matchAll(/^\s{0,3}\[[^\]\n]{1,200}\]:\s*<?(\S{1,2000}?)>?(?:\s+["'(].*)?$/gm))
    if (ctx.includeRelative || /^[a-z][a-z0-9+.-]*:|^\/\//i.test(m[1])) push(ctx, out, { url: m[1], where: "reference" });
  for (const m of src.matchAll(/<((?:https?|ftp|mailto):[^>\s]{1,2000})>/gi)) push(ctx, out, { url: m[1], where: "autolink" });
  const seen = new Set(out.map((o) => o.url));
  scanText(src, ctx, "text").forEach((f) => {
    if (!seen.has(f.url) && out.length < ctx.max) out.push(f);
  });
  return out;
}

export function fromCss(text: string, ctx: ExtractCtx): Found[] {
  const src = ctx.includeComments ? text : text.replace(/\/\*[\s\S]*?\*\//g, "");
  const out: Found[] = [];
  for (const m of src.matchAll(/url\(\s*(?:"([^"]{0,2000})"|'([^']{0,2000})'|([^)\s'"]{1,2000}))\s*\)/gi)) {
    const u = m[1] ?? m[2] ?? m[3] ?? "";
    if (!u || (u.startsWith("data:") && !ctx.includeData)) continue;
    if (ctx.includeRelative || /^[a-z][a-z0-9+.-]*:|^\/\//i.test(u)) push(ctx, out, { url: u, where: "url()" });
  }
  for (const m of src.matchAll(/@import\s+(?:url\(\s*)?["']([^"']{1,2000})["']/gi))
    if (ctx.includeRelative || /^[a-z][a-z0-9+.-]*:|^\/\//i.test(m[1])) push(ctx, out, { url: m[1], where: "@import" });
  const seen = new Set(out.map((o) => o.url));
  scanText(src, ctx, "text").forEach((f) => !seen.has(f.url) && out.length < ctx.max && out.push(f));
  return out;
}

/** Walks JavaScript source as text: collects string literals (never evaluates). Handles escapes, template literals without expressions, and comments. */
export function fromJavascript(text: string, ctx: ExtractCtx): Found[] {
  const out: Found[] = [];
  const n = text.length;
  let i = 0;
  let line = 1;
  while (i < n && out.length < ctx.max) {
    const c = text[i];
    if (c === "\n") {
      line += 1;
      i += 1;
    } else if (c === "/" && text[i + 1] === "/") {
      const end = text.indexOf("\n", i);
      const e = end < 0 ? n : end;
      if (ctx.includeComments) scanText(text.slice(i, e), ctx, "comment", line - 1, out);
      i = e;
    } else if (c === "/" && text[i + 1] === "*") {
      const end = text.indexOf("*/", i + 2);
      const e = end < 0 ? n : end + 2;
      if (ctx.includeComments) scanText(text.slice(i, e), ctx, "comment", line - 1, out);
      line += text.slice(i, e).split("\n").length - 1;
      i = e;
    } else if (c === '"' || c === "'" || c === "`") {
      let j = i + 1;
      let s = "";
      while (j < n && text[j] !== c && s.length < 20000) {
        if (text[j] === "\\") {
          s += text[j + 1] ?? "";
          j += 2;
        } else {
          if (text[j] === "\n" && c !== "`") break;
          s += text[j];
          j += 1;
        }
      }
      const clean = s.replace(/\$\{[^}]*\}/g, "");
      if (/^(https?|ftps?|wss?):\/\/\S+$/i.test(clean.trim())) push(ctx, out, { url: clean.trim(), where: "string literal", line });
      else {
        const before = out.length;
        scanText(clean, ctx, "string literal", line - 1, out);
        if (
          out.length === before &&
          ctx.includeRelative &&
          /^(\.{1,2}\/|\/)[\w@%.~+/-][^\s'"`]{0,500}$/.test(clean) &&
          !clean.startsWith("//")
        )
          push(ctx, out, { url: clean, where: "relative path literal", line });
      }
      line += s.split("\n").length - 1;
      i = j + 1;
    } else i += 1;
  }
  return out;
}

export function fromYaml(text: string, ctx: ExtractCtx): Found[] {
  const out: Found[] = [];
  text.split(/\r?\n/).forEach((raw, idx) => {
    if (out.length >= ctx.max) return;
    const t = raw.trimStart();
    if (t.startsWith("#") && !ctx.includeComments) return;
    // trailing " # comment" is not part of an unquoted scalar
    const body = ctx.includeComments ? raw : raw.replace(/\s#.*$/, "");
    scanText(body, ctx, "line", idx, out);
  });
  return out;
}

const LOG = /^(\S+)\s+\S+\s+\S+\s+\[([^\]]+)\]\s+"([A-Z]+)\s+(\S+)(?:\s+(HTTP\/[\d.]+))?"\s+(\d{3})\s+(\S+)(?:\s+"([^"]*)"\s+"([^"]*)")?/;

export function fromLog(
  text: string,
  ctx: ExtractCtx,
  host: string,
  includeRequests: boolean,
): (Found & { status?: string; method?: string })[] {
  const out: (Found & { status?: string; method?: string })[] = [];
  const lines = text.split(/\r?\n/);
  for (let i = 0; i < lines.length && out.length < ctx.max; i += 1) {
    const l = lines[i];
    if (l.length > LIMITS.maxLine * 4) continue;
    const m = LOG.exec(l);
    if (m) {
      if (includeRequests) {
        const u = host ? (resolve(m[4], host) ?? m[4]) : m[4];
        push(ctx, out, { url: u, where: "request", line: i + 1, status: m[6], method: m[3] } as Found);
      }
      if (m[8] && m[8] !== "-") push(ctx, out, { url: m[8], where: "referer", line: i + 1, status: m[6] } as Found);
      continue;
    }
    scanText(l, ctx, "line", i, out);
  }
  return out;
}

export function fromSitemap(text: string, ctx: ExtractCtx, alternates: boolean): Found[] | null {
  const sm = parseSitemap(text, ctx.max);
  if (!sm) return null;
  const out: Found[] = [];
  for (const e of sm.entries) {
    push(ctx, out, { url: e.loc, where: sm.kind === "sitemapindex" ? "sitemap" : "loc" });
    if (alternates) for (const a of e.alternates) push(ctx, out, { url: a.href, where: `hreflang ${a.hreflang}` });
  }
  return out;
}

/** Guesses the format of pasted file content. */
export function sniff(text: string, filename: string): string {
  const ext = /\.([a-z0-9]+)$/i.exec(filename.trim())?.[1]?.toLowerCase() ?? "";
  const map: Record<string, string> = {
    html: "html",
    htm: "html",
    xhtml: "html",
    json: "json",
    xml: "xml",
    yaml: "yaml",
    yml: "yaml",
    csv: "csv",
    tsv: "csv",
    md: "markdown",
    markdown: "markdown",
    css: "css",
    js: "javascript",
    mjs: "javascript",
    jsx: "javascript",
    ts: "javascript",
    log: "log",
    txt: "text",
  };
  if (map[ext]) return map[ext] === "xml" && /<(urlset|sitemapindex)\b/.test(text.slice(0, 2000)) ? "sitemap" : map[ext];
  const t = text.trimStart().slice(0, 2000);
  if (/<(urlset|sitemapindex)\b/.test(t)) return "sitemap";
  if (/^<!doctype html|^<html\b/i.test(t) || /<(a|div|body|head|p)\b[^>]*>/i.test(t)) return "html";
  if (/^<\?xml|^<[a-z][\w:-]*[\s>]/i.test(t)) return "xml";
  if ((t.startsWith("{") || t.startsWith("[")) && /["\]}]/.test(t)) return "json";
  if (/^\s*\S+\s+\S+\s+\S+\s+\[[^\]]+\]\s+"[A-Z]+ /m.test(t)) return "log";
  if (/^---\s*$/m.test(t) || /^[\w.-]+:\s/m.test(t)) return "yaml";
  if (/^#{1,6}\s|\]\(/.test(t)) return "markdown";
  if (/\{[^}]*\burl\(|@import\b/.test(t)) return "css";
  if (/\b(const|let|var|function|import|export)\b/.test(t)) return "javascript";
  return "text";
}
