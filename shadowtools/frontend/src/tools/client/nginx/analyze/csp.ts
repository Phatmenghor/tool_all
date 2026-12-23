/* Content-Security-Policy parser and validator (also reused by the security header scanner). */
import { splitCommaList } from "./headers";
import type { ScanFinding } from "./report-model";

export interface CspPolicy {
  /** directive name -> source list. */
  directives: Map<string, string[]>;
  duplicates: string[];
  reportOnly: boolean;
}

const KNOWN = new Set([
  "default-src",
  "script-src",
  "script-src-elem",
  "script-src-attr",
  "style-src",
  "style-src-elem",
  "style-src-attr",
  "img-src",
  "font-src",
  "connect-src",
  "media-src",
  "object-src",
  "frame-src",
  "child-src",
  "worker-src",
  "manifest-src",
  "prefetch-src",
  "base-uri",
  "form-action",
  "frame-ancestors",
  "sandbox",
  "report-uri",
  "report-to",
  "upgrade-insecure-requests",
  "block-all-mixed-content",
  "require-trusted-types-for",
  "trusted-types",
  "navigate-to",
  "plugin-types",
  "referrer",
  "reflected-xss",
  "require-sri-for",
]);
const DEPRECATED: Record<string, string> = {
  "block-all-mixed-content": "deprecated: upgrade-insecure-requests covers it",
  "plugin-types": "deprecated and removed from browsers",
  referrer: "removed: use the Referrer-Policy header",
  "reflected-xss": "removed: modern browsers ignore it",
  "require-sri-for": "removed from the specification",
  "navigate-to": "removed from the specification",
  "prefetch-src": "removed from the specification",
};
const KEYWORDS = new Set([
  "self",
  "none",
  "unsafe-inline",
  "unsafe-eval",
  "unsafe-hashes",
  "strict-dynamic",
  "report-sample",
  "wasm-unsafe-eval",
  "unsafe-allow-redirects",
]);
const NO_SOURCE_LIST = new Set(["upgrade-insecure-requests", "block-all-mixed-content"]);

/** Take the policy out of pasted text: a bare policy, a header line, an `add_header` directive or a meta tag. */
export function extractPolicy(text: string): { policy: string; reportOnly: boolean } {
  const t = text.trim();
  const ro = /content-security-policy-report-only/i.test(t);
  const hdr = /content-security-policy(?:-report-only)?\s*:\s*(.+)/i.exec(t);
  if (hdr) return { policy: hdr[1]!.trim(), reportOnly: ro };
  const add = /add_header\s+Content-Security-Policy(?:-Report-Only)?\s+(["'])([\s\S]*?)\1/i.exec(t);
  if (add) return { policy: add[2]!.trim(), reportOnly: ro };
  const meta = /http-equiv=["']Content-Security-Policy["'][^>]*content=(["'])([\s\S]*?)\1/i.exec(t);
  if (meta) return { policy: meta[2]!.trim(), reportOnly: false };
  return { policy: t.replace(/^["']|["']$/g, ""), reportOnly: ro };
}

export function parseCsp(policy: string, reportOnly = false): CspPolicy {
  const directives = new Map<string, string[]>();
  const duplicates: string[] = [];
  for (const part of policy.split(";")) {
    const tokens = part.trim().split(/\s+/).filter(Boolean);
    if (!tokens.length) continue;
    const name = tokens[0]!.toLowerCase();
    if (directives.has(name)) {
      duplicates.push(name);
      continue;
    }
    directives.set(name, tokens.slice(1));
  }
  return { directives, duplicates, reportOnly };
}

const FETCH_FALLBACK = [
  "script-src",
  "style-src",
  "img-src",
  "font-src",
  "connect-src",
  "media-src",
  "object-src",
  "frame-src",
  "worker-src",
  "child-src",
];

/** Effective source list of a fetch directive (falls back to default-src). */
export const effective = (p: CspPolicy, dir: string): string[] | undefined => p.directives.get(dir) ?? p.directives.get("default-src");

const quoted = (s: string) => `'${s}'`;

/** Validate a parsed policy. `nginx` says how to ship the fix. */
export function validateCsp(p: CspPolicy): ScanFinding[] {
  const out: ScanFinding[] = [];
  const push = (f: ScanFinding) => out.push(f);
  if (p.directives.size === 0) {
    push({
      id: "CSP_EMPTY",
      severity: "high",
      title: "The policy is empty",
      detail: "No directive was found, so nothing is restricted.",
      fix: "Start with: default-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'self'.",
    });
    return out;
  }
  if (p.reportOnly)
    push({
      id: "CSP_REPORT_ONLY",
      severity: "low",
      title: "Policy is Report-Only",
      detail: "Content-Security-Policy-Report-Only logs violations but blocks nothing.",
      fix: "Once the reports are clean, send the same policy as Content-Security-Policy.",
    });
  for (const d of p.duplicates)
    push({
      id: "CSP_DUPLICATE_DIRECTIVE",
      severity: "low",
      title: `Directive ${d} appears more than once`,
      detail: "Browsers use only the first occurrence and ignore the rest.",
      fix: `Merge all ${d} sources into one directive.`,
      evidence: d,
    });
  for (const [name, srcs] of p.directives) {
    if (!KNOWN.has(name))
      push({
        id: "CSP_UNKNOWN_DIRECTIVE",
        severity: "medium",
        title: `Unknown directive "${name}"`,
        detail: "Browsers ignore directives they do not know, so it protects nothing. Often a typo.",
        fix: "Check the spelling against the CSP specification.",
        evidence: name,
      });
    if (DEPRECATED[name])
      push({
        id: "CSP_DEPRECATED",
        severity: "info",
        title: `${name} is ${DEPRECATED[name]}`,
        detail: "It has no effect in current browsers.",
        fix: `Remove ${name}.`,
        evidence: name,
      });
    if (NO_SOURCE_LIST.has(name) && srcs.length)
      push({
        id: "CSP_DIRECTIVE_VALUE",
        severity: "low",
        title: `${name} takes no value`,
        detail: "Anything after it is ignored.",
        fix: `Write just "${name}".`,
        evidence: `${name} ${srcs.join(" ")}`,
      });
    for (const s of srcs) {
      const bare = s.toLowerCase();
      if (KEYWORDS.has(bare))
        push({
          id: "CSP_UNQUOTED_KEYWORD",
          severity: "high",
          title: `Keyword ${s} must be quoted`,
          detail: `Without quotes it is read as a host name "${s}", not the keyword.`,
          fix: `Write ${quoted(bare)}.`,
          evidence: `${name} ${s}`,
        });
      if (/^(nonce|sha256|sha384|sha512)-/i.test(bare) && !s.startsWith("'"))
        push({
          id: "CSP_UNQUOTED_HASH",
          severity: "high",
          title: `Nonce or hash source ${s.slice(0, 24)} must be quoted`,
          detail: "Unquoted, it is treated as a host name and never matches.",
          fix: `Wrap it in single quotes.`,
          evidence: `${name} ${s.slice(0, 40)}`,
        });
    }
  }
  if (!p.directives.has("default-src") && FETCH_FALLBACK.some((d) => !p.directives.has(d))) {
    push({
      id: "CSP_NO_DEFAULT_SRC",
      severity: "medium",
      title: "No default-src fallback",
      detail: "Resource types without their own directive are not restricted at all.",
      fix: "Add default-src 'self' (or 'none') and loosen only what you need.",
    });
  }
  const script = effective(p, "script-src");
  const style = effective(p, "style-src");
  const has = (list: string[] | undefined, v: string) => !!list?.some((x) => x.toLowerCase() === v);
  const nonceOrHash = (l: string[] | undefined) => !!l?.some((x) => /^'(nonce|sha(256|384|512))-/i.test(x));
  if (has(script, "'unsafe-inline'") && !nonceOrHash(script))
    push({
      id: "CSP_SCRIPT_UNSAFE_INLINE",
      severity: "high",
      title: "script-src allows 'unsafe-inline'",
      detail: "Any injected inline script runs, which defeats the main purpose of CSP against XSS.",
      fix: "Use nonces or hashes (with 'strict-dynamic') and remove 'unsafe-inline'.",
      evidence: (p.directives.has("script-src") ? "script-src " : "default-src ") + (script ?? []).join(" "),
    });
  if (has(script, "'unsafe-inline'") && nonceOrHash(script))
    push({
      id: "CSP_UNSAFE_INLINE_IGNORED",
      severity: "info",
      title: "'unsafe-inline' is ignored because a nonce or hash is present",
      detail: "Modern browsers ignore it; it only serves as a fallback for very old browsers.",
      fix: "Keep it only if you must support browsers without nonce support.",
    });
  if (has(script, "'unsafe-eval'"))
    push({
      id: "CSP_SCRIPT_UNSAFE_EVAL",
      severity: "high",
      title: "script-src allows 'unsafe-eval'",
      detail: "eval() and new Function() can run attacker strings.",
      fix: "Remove 'unsafe-eval'; use 'wasm-unsafe-eval' only if WebAssembly needs it.",
    });
  if (has(style, "'unsafe-inline'"))
    push({
      id: "CSP_STYLE_UNSAFE_INLINE",
      severity: "low",
      title: "style-src allows 'unsafe-inline'",
      detail: "Injected styles can leak data or redress the page; it is a smaller risk than for scripts.",
      fix: "Use nonces or hashes for inline styles where possible.",
    });
  for (const [name, srcs] of p.directives) {
    if (!/^(default|script|style|img|font|connect|media|object|frame|child|worker|manifest)-src/.test(name)) continue;
    if (srcs.includes("*"))
      push({
        id: "CSP_WILDCARD",
        severity: name.startsWith("script") || name === "default-src" || name === "object-src" ? "high" : "medium",
        title: `${name} allows any host (*)`,
        detail: "A wildcard source lets content load from anywhere, including attacker-controlled hosts.",
        fix: `List the exact hosts that ${name} needs.`,
        evidence: `${name} ${srcs.join(" ")}`,
      });
    if (srcs.some((s) => /^(https?:|data:|blob:)$/i.test(s) && (name === "script-src" || name === "default-src" || name === "object-src")))
      push({
        id: "CSP_SCHEME_SOURCE",
        severity: "high",
        title: `${name} allows a whole scheme (${srcs.filter((s) => /^(https?:|data:|blob:)$/i.test(s)).join(" ")})`,
        detail: "Any script served over that scheme (or any data: URL) is allowed, so XSS payloads can use it.",
        fix: "Remove scheme-only sources and use explicit hosts, nonces or hashes.",
        evidence: `${name} ${srcs.join(" ")}`,
      });
    if (srcs.some((s) => /^http:\/\//i.test(s)))
      push({
        id: "CSP_INSECURE_SOURCE",
        severity: "medium",
        title: `${name} lists an http:// source`,
        detail: "Plain HTTP sources can be tampered with by a network attacker.",
        fix: "Use https:// sources.",
        evidence: `${name} ${srcs.join(" ")}`,
      });
    if (srcs.length > 1 && srcs.some((s) => s.toLowerCase() === "'none'"))
      push({
        id: "CSP_NONE_COMBINED",
        severity: "low",
        title: `${name} combines 'none' with other sources`,
        detail: "'none' is ignored when other sources are present.",
        fix: "Use 'none' alone or remove it.",
        evidence: `${name} ${srcs.join(" ")}`,
      });
  }
  const obj = effective(p, "object-src");
  if (!obj || !obj.some((x) => x.toLowerCase() === "'none'"))
    push({
      id: "CSP_OBJECT_SRC",
      severity: "medium",
      title: "object-src is not 'none'",
      detail: "Plugins (Flash-style objects) can be used to bypass script restrictions.",
      fix: "Add object-src 'none'.",
    });
  if (!p.directives.has("base-uri"))
    push({
      id: "CSP_BASE_URI",
      severity: "medium",
      title: "base-uri is missing",
      detail: "An injected <base> tag can redirect every relative script URL to an attacker host.",
      fix: "Add base-uri 'self' (or 'none').",
    });
  if (!p.directives.has("frame-ancestors"))
    push({
      id: "CSP_FRAME_ANCESTORS",
      severity: "medium",
      title: "frame-ancestors is missing",
      detail:
        "Other sites can embed your pages in a frame (clickjacking). X-Frame-Options is the older equivalent and frame-ancestors cannot be set in a <meta> tag.",
      fix: "Add frame-ancestors 'self' (or 'none').",
    });
  if (!p.directives.has("form-action"))
    push({
      id: "CSP_FORM_ACTION",
      severity: "low",
      title: "form-action is missing",
      detail: "Injected forms can post credentials to another host, and default-src does not cover form-action.",
      fix: "Add form-action 'self'.",
    });
  if (!p.directives.has("upgrade-insecure-requests") && !out.some((f) => f.id === "CSP_INSECURE_SOURCE"))
    push({
      id: "CSP_UPGRADE",
      severity: "info",
      title: "upgrade-insecure-requests is not set",
      detail: "Optional: it rewrites http:// sub-resource URLs to https://.",
      fix: "Add upgrade-insecure-requests if the site is HTTPS only.",
    });
  if (!p.directives.has("report-uri") && !p.directives.has("report-to"))
    push({
      id: "CSP_NO_REPORTING",
      severity: "info",
      title: "No violation reporting",
      detail: "You will not hear about blocked resources or attacks.",
      fix: "Add report-to (with a Reporting-Endpoints header) or report-uri.",
    });
  if (out.every((f) => f.severity === "info" || f.severity === "low"))
    push({ id: "CSP_GOOD", severity: "pass", title: "No serious weakness found", detail: "The policy has no high or medium findings." });
  return out;
}

/** Split a CSP header value that may hold several comma-separated policies. */
export const splitPolicies = (v: string): string[] => splitCommaList(v);
