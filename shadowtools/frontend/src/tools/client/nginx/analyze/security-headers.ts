/* The security header rule engine: one table of rules, each with what it checks, why it matters and the nginx line that fixes it. */
import { parseCsp, validateCsp, extractPolicy } from "./csp";
import type { HeaderSet } from "./headers";
import type { ScanFinding, Severity } from "./report-model";

export interface HeaderRuleContext {
  headers: HeaderSet;
  https: boolean;
}

type Check = (c: HeaderRuleContext) => ScanFinding[];

const pass = (id: string, title: string, detail: string, evidence?: string): ScanFinding => ({
  id,
  severity: "pass",
  title,
  detail,
  ...(evidence ? { evidence } : {}),
});
const miss = (id: string, severity: Severity, title: string, detail: string, fix: string): ScanFinding => ({
  id,
  severity,
  title,
  detail,
  fix,
});

const hsts: Check = ({ headers, https }) => {
  const v = headers.get("strict-transport-security");
  if (!https)
    return [
      miss(
        "HSTS_NOT_HTTPS",
        "high",
        "The site is not served over HTTPS",
        "HSTS only works on HTTPS responses, and plain HTTP traffic can be read and changed.",
        "Enable TLS and redirect HTTP to HTTPS (return 301 https://$host$request_uri;).",
      ),
    ];
  if (!v)
    return [
      miss(
        "HSTS_MISSING",
        "high",
        "Strict-Transport-Security is missing",
        "Without HSTS a browser can be tricked into using plain HTTP (SSL stripping) on the first or later visits.",
        'add_header Strict-Transport-Security "max-age=31536000; includeSubDomains" always;',
      ),
    ];
  const out: ScanFinding[] = [];
  const age = Number(/max-age\s*=\s*"?(\d+)/i.exec(v)?.[1] ?? NaN);
  if (!Number.isFinite(age))
    return [
      miss(
        "HSTS_NO_MAX_AGE",
        "high",
        "HSTS has no valid max-age",
        "Browsers ignore the header without max-age.",
        'add_header Strict-Transport-Security "max-age=31536000; includeSubDomains" always;',
      ),
    ];
  if (age === 0)
    out.push(
      miss(
        "HSTS_ZERO",
        "high",
        "HSTS max-age is 0",
        "max-age=0 switches HSTS off for returning browsers.",
        "Use at least max-age=31536000.",
      ),
    );
  else if (age < 15_552_000)
    out.push({
      ...miss(
        "HSTS_SHORT",
        "medium",
        `HSTS max-age is short (${age} s)`,
        "Under 6 months gives little protection; preload needs at least one year.",
        "Raise it to 31536000 (one year) once HTTPS works everywhere.",
      ),
      evidence: v,
    });
  else out.push(pass("HSTS_OK", "HSTS is enabled", `max-age=${age} seconds.`, v));
  if (!/includesubdomains/i.test(v))
    out.push(
      miss(
        "HSTS_NO_SUBDOMAINS",
        "low",
        "HSTS does not cover subdomains",
        "Subdomains can still be reached over HTTP and used to plant cookies.",
        "Add includeSubDomains if every subdomain supports HTTPS.",
      ),
    );
  if (/preload/i.test(v) && (age < 31_536_000 || !/includesubdomains/i.test(v)))
    out.push(
      miss(
        "HSTS_PRELOAD_INVALID",
        "medium",
        "preload is set but the preload requirements are not met",
        "The preload list needs max-age of at least 31536000 and includeSubDomains.",
        "Fix both before submitting to hstspreload.org (removal is slow).",
      ),
    );
  return out;
};

const csp: Check = ({ headers }) => {
  const v = headers.get("content-security-policy");
  const ro = headers.get("content-security-policy-report-only");
  if (!v && !ro)
    return [
      miss(
        "CSP_MISSING",
        "high",
        "Content-Security-Policy is missing",
        "CSP is the main defence that limits the damage of an XSS bug.",
        `add_header Content-Security-Policy "default-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'self'" always;`,
      ),
    ];
  if (!v && ro)
    return [
      miss(
        "CSP_REPORT_ONLY_ONLY",
        "medium",
        "Only Content-Security-Policy-Report-Only is set",
        "Report-only mode logs violations but blocks nothing.",
        "Promote it to Content-Security-Policy once the reports are clean.",
      ),
    ];
  const p = parseCsp(extractPolicy(v!).policy);
  const found = validateCsp(p).filter((f) => f.severity === "high" || f.severity === "medium");
  if (found.length === 0)
    return [
      pass(
        "CSP_OK",
        "Content-Security-Policy is present and has no serious weakness",
        "No high or medium issue found by the CSP validator.",
        v!.slice(0, 200),
      ),
    ];
  const worst = found.some((f) => f.severity === "high") ? "high" : "medium";
  return [
    {
      id: "CSP_WEAK",
      severity: worst,
      title: `Content-Security-Policy has ${found.length} weakness(es)`,
      detail: found.map((f) => f.title).join("; "),
      fix: "Run the policy through the Content Security Policy Validator for a fix per issue.",
      evidence: v!.slice(0, 200),
    },
  ];
};

const xcto: Check = ({ headers }) => {
  const v = headers.get("x-content-type-options");
  if (!v)
    return [
      miss(
        "XCTO_MISSING",
        "medium",
        "X-Content-Type-Options is missing",
        "Browsers may sniff a response as a script or style and run uploaded content as code.",
        'add_header X-Content-Type-Options "nosniff" always;',
      ),
    ];
  return v.trim().toLowerCase() === "nosniff"
    ? [pass("XCTO_OK", "X-Content-Type-Options: nosniff", "MIME sniffing is disabled.", v)]
    : [
        miss(
          "XCTO_BAD",
          "medium",
          `X-Content-Type-Options has an invalid value "${v.slice(0, 40)}"`,
          "Only nosniff is valid.",
          'add_header X-Content-Type-Options "nosniff" always;',
        ),
      ];
};

const frames: Check = ({ headers }) => {
  const xfo = headers.get("x-frame-options");
  const direct = headers.get("content-security-policy")
    ? parseCsp(extractPolicy(headers.get("content-security-policy")!).policy).directives.get("frame-ancestors")
    : undefined;
  if (direct)
    return [
      pass(
        "FRAME_OK",
        "Clickjacking protection (CSP frame-ancestors)",
        "frame-ancestors controls who can embed the page.",
        `frame-ancestors ${direct.join(" ")}`,
      ),
    ];
  if (!xfo)
    return [
      miss(
        "XFO_MISSING",
        "medium",
        "No clickjacking protection (X-Frame-Options / frame-ancestors)",
        "Other sites can embed the page in an invisible frame and trick users into clicking.",
        'add_header X-Frame-Options "SAMEORIGIN" always;  # or CSP frame-ancestors',
      ),
    ];
  const u = xfo.trim().toUpperCase();
  if (u === "DENY" || u === "SAMEORIGIN")
    return [pass("XFO_OK", `X-Frame-Options: ${u}`, "The page cannot be framed by other origins.", xfo)];
  return [
    miss(
      "XFO_BAD",
      "medium",
      `X-Frame-Options has an invalid or obsolete value "${xfo.slice(0, 40)}"`,
      "ALLOW-FROM is not supported by current browsers.",
      "Use DENY or SAMEORIGIN, or CSP frame-ancestors.",
    ),
  ];
};

const referrer: Check = ({ headers }) => {
  const v = headers.get("referrer-policy");
  if (!v)
    return [
      miss(
        "REFERRER_MISSING",
        "low",
        "Referrer-Policy is missing",
        "Full URLs (with tokens or private paths) may be sent to other sites in the Referer header.",
        'add_header Referrer-Policy "strict-origin-when-cross-origin" always;',
      ),
    ];
  const last = v.split(",").pop()!.trim().toLowerCase();
  if (["unsafe-url", "no-referrer-when-downgrade", "origin-when-cross-origin"].includes(last))
    return [
      miss(
        "REFERRER_WEAK",
        "low",
        `Referrer-Policy "${last}" leaks the full URL`,
        "This value sends more than the origin to other sites.",
        "Use strict-origin-when-cross-origin, same-origin or no-referrer.",
      ),
    ];
  return [pass("REFERRER_OK", `Referrer-Policy: ${last}`, "Referrer leakage is limited.", v)];
};

const permissions: Check = ({ headers }) =>
  headers.get("permissions-policy") || headers.get("feature-policy")
    ? [
        pass(
          "PERMISSIONS_OK",
          "Permissions-Policy is set",
          "Powerful browser features are restricted.",
          (headers.get("permissions-policy") ?? headers.get("feature-policy"))!.slice(0, 160),
        ),
      ]
    : [
        miss(
          "PERMISSIONS_MISSING",
          "low",
          "Permissions-Policy is missing",
          "Embedded content may request camera, microphone, geolocation and other features.",
          'add_header Permissions-Policy "camera=(), microphone=(), geolocation=()" always;',
        ),
      ];

const coop: Check = ({ headers }) => {
  const out: ScanFinding[] = [];
  if (!headers.get("cross-origin-opener-policy"))
    out.push(
      miss(
        "COOP_MISSING",
        "info",
        "Cross-Origin-Opener-Policy is missing",
        "COOP isolates the page from cross-origin pop-ups (protection against XS-Leaks and Spectre-style attacks).",
        'add_header Cross-Origin-Opener-Policy "same-origin" always;',
      ),
    );
  else
    out.push(
      pass("COOP_OK", "Cross-Origin-Opener-Policy is set", "Window isolation is enabled.", headers.get("cross-origin-opener-policy")!),
    );
  if (!headers.get("cross-origin-resource-policy"))
    out.push(
      miss(
        "CORP_MISSING",
        "info",
        "Cross-Origin-Resource-Policy is missing",
        "CORP stops other sites from loading your resources (images, scripts) cross-origin.",
        'add_header Cross-Origin-Resource-Policy "same-origin" always;  # use same-site or cross-origin for public assets',
      ),
    );
  else
    out.push(
      pass(
        "CORP_OK",
        "Cross-Origin-Resource-Policy is set",
        "Cross-origin loading is restricted.",
        headers.get("cross-origin-resource-policy")!,
      ),
    );
  return out;
};

const disclosure: Check = ({ headers }) => {
  const out: ScanFinding[] = [];
  const server = headers.get("server");
  if (server && /\d+\.\d+/.test(server))
    out.push({
      ...miss(
        "SERVER_VERSION",
        "low",
        "Server header reveals the version",
        "Attackers use the version to pick known exploits.",
        "server_tokens off;  (nginx) or the more_clear_headers Server module",
      ),
      evidence: `Server: ${server}`,
    });
  else if (server)
    out.push({
      id: "SERVER_HEADER",
      severity: "info",
      title: "Server header is present",
      detail: "It names the software but no version.",
      evidence: `Server: ${server}`,
    });
  else out.push(pass("SERVER_HIDDEN", "No Server header", "Software is not advertised."));
  const xpb = headers.get("x-powered-by");
  if (xpb)
    out.push({
      ...miss(
        "X_POWERED_BY",
        "low",
        "X-Powered-By reveals the technology",
        "It advertises the application stack and version.",
        "proxy_hide_header X-Powered-By;  (or disable it in the application)",
      ),
      evidence: `X-Powered-By: ${xpb}`,
    });
  for (const h of ["x-aspnet-version", "x-aspnetmvc-version", "x-generator"]) {
    const v = headers.get(h);
    if (v)
      out.push({
        ...miss(
          `DISCLOSE_${h.toUpperCase().replace(/-/g, "_")}`,
          "low",
          `${h} reveals software details`,
          "Version information helps attackers.",
          `proxy_hide_header ${h};`,
        ),
        evidence: `${h}: ${v}`,
      });
  }
  return out;
};

const legacy: Check = ({ headers }) => {
  const out: ScanFinding[] = [];
  const x = headers.get("x-xss-protection");
  if (x && !/^\s*0/.test(x))
    out.push({
      ...miss(
        "XXSS_ENABLED",
        "low",
        "X-XSS-Protection enables the old XSS auditor",
        "The auditor was removed from browsers and could itself create vulnerabilities; the recommended value is 0 or no header.",
        'add_header X-XSS-Protection "0" always;  # or remove it and rely on CSP',
      ),
      evidence: `X-XSS-Protection: ${x}`,
    });
  const acao = headers.get("access-control-allow-origin");
  const acac = headers.get("access-control-allow-credentials");
  if (acao === "*" && acac && /true/i.test(acac))
    out.push(
      miss(
        "CORS_WILDCARD_CREDS",
        "high",
        "CORS: * origin with credentials",
        "Browsers refuse this combination, which usually means a broken CORS config; echoing any Origin instead would be worse.",
        "Return one specific allowed origin and Vary: Origin.",
      ),
    );
  else if (acao === "*")
    out.push({
      id: "CORS_WILDCARD",
      severity: "info",
      title: "CORS allows any origin (*)",
      detail: "Fine for public, credential-free data; wrong for anything private.",
      fix: "Restrict Access-Control-Allow-Origin to the origins that need it.",
      evidence: "Access-Control-Allow-Origin: *",
    });
  const cache = headers.get("cache-control");
  if (headers.get("set-cookie") && cache && /public/i.test(cache))
    out.push({
      ...miss(
        "CACHE_PUBLIC_COOKIE",
        "medium",
        "A response that sets a cookie is marked Cache-Control: public",
        "A shared cache could store the response (and the cookie) and serve it to other users.",
        "Use Cache-Control: private or no-store for personalized responses.",
      ),
      evidence: `Cache-Control: ${cache}`,
    });
  return out;
};

const RULES: Check[] = [hsts, csp, xcto, frames, referrer, permissions, coop, disclosure, legacy];

/** Run every rule over a response's headers. */
export function runHeaderRules(ctx: HeaderRuleContext): ScanFinding[] {
  return RULES.flatMap((r) => r(ctx));
}
