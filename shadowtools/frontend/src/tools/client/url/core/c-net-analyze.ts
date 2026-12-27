/* Pure analysis of one scanner HTTP result: used by the network tools and tested with fixtures. */
import type { HttpScanResult } from "@/features/scanner";

export const hdr = (r: HttpScanResult, name: string): string | null =>
  r.headers.find((h) => h.name.toLowerCase() === name.toLowerCase())?.value ?? null;
export const hdrAll = (r: HttpScanResult, name: string): string[] =>
  r.headers.filter((h) => h.name.toLowerCase() === name.toLowerCase()).map((h) => h.value);

export const statusClass = (s: number | null): string =>
  s === null
    ? "no response"
    : s < 200
      ? "informational"
      : s < 300
        ? "success"
        : s < 400
          ? "redirect"
          : s < 500
            ? "client error"
            : "server error";

const MEANING: Record<number, string> = {
  200: "OK",
  201: "Created",
  204: "No Content",
  206: "Partial Content",
  301: "Moved Permanently",
  302: "Found (temporary)",
  303: "See Other",
  304: "Not Modified",
  307: "Temporary Redirect",
  308: "Permanent Redirect",
  400: "Bad Request",
  401: "Unauthorized (needs login)",
  403: "Forbidden",
  404: "Not Found",
  405: "Method Not Allowed",
  408: "Request Timeout",
  410: "Gone (removed for good)",
  429: "Too Many Requests",
  451: "Unavailable For Legal Reasons",
  500: "Internal Server Error",
  502: "Bad Gateway",
  503: "Service Unavailable",
  504: "Gateway Timeout",
};
export const meaning = (s: number | null): string => (s === null ? "no HTTP response" : (MEANING[s] ?? statusClass(s)));

export interface Hop {
  n: number;
  url: string;
  status: number | null;
  location: string | null;
  address: string | null;
  ms: number;
  note: string | null;
}
export const hopsOf = (r: HttpScanResult): Hop[] =>
  r.hops.map((h) => ({
    n: h.index + 1,
    url: h.url,
    status: h.status,
    location: h.location,
    address: h.remoteAddress,
    ms: Math.round(h.timing?.totalMs ?? 0),
    note: h.blocked ? `blocked: ${h.blockReason ?? "target not allowed"}` : (h.error ?? null),
  }));

const REDIRECT = new Set([301, 302, 303, 307, 308]);
export const isRedirect = (s: number | null) => s !== null && REDIRECT.has(s);
const resolve = (loc: string | null, base: string): string | null => {
  if (!loc) return null;
  try {
    return new URL(loc, base).href;
  } catch {
    return null;
  }
};

export interface ChainFacts {
  hops: Hop[];
  redirects: number;
  finalUrl: string | null;
  finalStatus: number | null;
  loop: boolean;
  tooMany: boolean;
  blocked: boolean;
  downgrades: string[];
  crossHost: string[];
  permanentOnly: boolean;
  temporaryOnly: boolean;
  issues: string[];
}
export function chainOf(r: HttpScanResult, start: string): ChainFacts {
  const hops = hopsOf(r);
  const seen = new Set<string>();
  let loop = false;
  const downgrades: string[] = [];
  const crossHost: string[] = [];
  const codes: number[] = [];
  for (const h of hops) {
    const key = h.url.replace(/#.*$/, "");
    if (seen.has(key)) loop = true;
    seen.add(key);
    const next = resolve(h.location, h.url);
    if (isRedirect(h.status) && next) {
      codes.push(h.status as number);
      if (new URL(h.url).protocol === "https:" && new URL(next).protocol === "http:") downgrades.push(`${h.url} -> ${next}`);
      if (new URL(h.url).hostname !== new URL(next).hostname) crossHost.push(`${new URL(h.url).hostname} -> ${new URL(next).hostname}`);
      if (seen.has(next.replace(/#.*$/, ""))) loop = true;
    }
  }
  const tooMany = r.outcome === "TOO_MANY_REDIRECTS";
  const blocked = r.outcome === "REDIRECT_BLOCKED";
  const issues: string[] = [];
  if (loop || tooMany) issues.push("redirect loop or more than 5 redirects");
  if (blocked) issues.push("a redirect pointed to an address the server refuses (private or not allowed)");
  if (r.outcome === "REDIRECT_INVALID") issues.push("a redirect had a missing or invalid Location header");
  if (downgrades.length) issues.push("a redirect goes from https to http");
  if (r.redirectCount > 1) issues.push(`${r.redirectCount} redirects in a row: point the first URL straight at the last one`);
  return {
    hops,
    redirects: r.redirectCount,
    finalUrl: r.finalUrl ?? start,
    finalStatus: r.status,
    loop: loop || tooMany,
    tooMany,
    blocked,
    downgrades,
    crossHost,
    permanentOnly: codes.length > 0 && codes.every((c) => c === 301 || c === 308),
    temporaryOnly: codes.length > 0 && codes.every((c) => c === 302 || c === 303 || c === 307),
    issues,
  };
}

export const SECURITY_HEADERS = [
  "strict-transport-security",
  "content-security-policy",
  "x-content-type-options",
  "x-frame-options",
  "referrer-policy",
  "permissions-policy",
];

export function mixedContent(sample: string): { active: string[]; passive: string[] } {
  const active: string[] = [];
  const passive: string[] = [];
  const tag = /<(script|iframe|link|img|audio|video|source|embed|object|form)\b[^>]*>/gi;
  for (const m of sample.matchAll(tag)) {
    const t = m[1].toLowerCase();
    const attr =
      t === "form"
        ? /\baction\s*=\s*["']?(http:\/\/[^"'\s>]+)/i
        : t === "link"
          ? /\bhref\s*=\s*["']?(http:\/\/[^"'\s>]+)/i
          : /\b(?:src|data|srcset)\s*=\s*["']?(http:\/\/[^"'\s>]+)/i;
    const u = attr.exec(m[0]);
    if (!u) continue;
    const isActive =
      t === "script" ||
      t === "iframe" ||
      t === "embed" ||
      t === "object" ||
      t === "form" ||
      (t === "link" && /rel\s*=\s*["']?(stylesheet|preload|modulepreload)/i.test(m[0]));
    (isActive ? active : passive).push(`<${t}> ${u[1]}`);
  }
  return { active: [...new Set(active)], passive: [...new Set(passive)] };
}

export function canonicalOf(sample: string, linkHeader: string | null, base: string): { fromHtml: string[]; fromHeader: string | null } {
  const fromHtml: string[] = [];
  for (const m of sample.matchAll(/<link\b[^>]*>/gi)) {
    if (!/\brel\s*=\s*["']?canonical\b/i.test(m[0])) continue;
    const h = /\bhref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i.exec(m[0]);
    const v = h?.[1] ?? h?.[2] ?? h?.[3];
    if (v) fromHtml.push(resolve(v, base) ?? v);
  }
  let fromHeader: string | null = null;
  if (linkHeader) {
    for (const part of linkHeader.split(/,(?=\s*<)/)) {
      const m = /<([^>]*)>\s*;(?=.*\brel\s*=\s*"?canonical"?)/i.exec(part);
      if (m) fromHeader = resolve(m[1], base) ?? m[1];
    }
  }
  return { fromHtml, fromHeader };
}

export const sameUrl = (a: string, b: string): boolean => {
  try {
    const x = new URL(a);
    const y = new URL(b);
    x.hash = "";
    y.hash = "";
    return x.href === y.href;
  } catch {
    return a === b;
  }
};

export const timing = (r: HttpScanResult) => ({
  dnsMs: r.timing?.dnsMs ?? null,
  connectMs: r.timing?.connectMs ?? null,
  tlsMs: r.timing?.tlsMs ?? null,
  firstByteMs: r.timing?.ttfbMs ?? null,
  totalMs: r.totalMs,
});
