import { khActive } from "../kh";
/* Security group generators: headers, TLS, CORS, CSP, HSTS, rate and connection limits, IP rules, endpoint / method / user agent
 * blockers, basic auth, path traversal, hotlinks, request size, version hiding, hardening and mutual TLS. */
import { Block, hideServerHeader, limitConnZone, limitReqZone, proxyBody, securityHeaders, type SecurityHeaderOpts } from "../builders";
import { analyze } from "../analyzer";
import { analysisReport } from "../report";
import { htpasswdLine, type HtpasswdAlgo } from "../htpasswd";
import { textIn } from "../../shared/opts";
import { TextOut } from "../../shared/report";
import {
  TLS_OPTIONS,
  area,
  bool,
  defineTool,
  domainOpt,
  emitBundle,
  emitConfig,
  fail,
  genTool,
  headerValue,
  intOpt,
  lines,
  num,
  pathOpt,
  safeArg,
  scaffold,
  sel,
  targetOptions,
  tlsFromOptions,
  txt,
  words,
  type ToolCtx,
} from "./common";
import { REPORT_FORMATS } from "./configuration";
import { DEFAULT_SEC_HEADERS, denyHidden } from "./sites";

const G = "Security";

const BACKEND = txt("backend", "Backend URL (empty = serve static files)", "http://127.0.0.1:3000");

/** Content of the main location: a proxy when a backend is set, otherwise static files. */
function mainLocation(c: ToolCtx, s: Block, path = "/"): void {
  s.sub("location", [path], "l", (l) => serveContent(c, l));
}

function serveContent(c: ToolCtx, l: Block): void {
  const backend = (c.o.str("backend", "") ?? "").trim();
  if (backend) {
    if (!/^https?:\/\/[^\s;{}]+$/.test(backend)) fail("The backend must be a URL such as http://127.0.0.1:3000.");
    proxyBody(l, { pass: backend });
  } else {
    l.d("root", "/var/www/html");
    l.d("try_files", "$uri", "$uri/", "=404");
  }
}

const IP_RE = /^(?:\d{1,3}(?:\.\d{1,3}){3}(?:\/\d{1,2})?|[0-9a-fA-F:]+(?:\/\d{1,3})?|all|unix:)$/;
const checkIp = (v: string): string => {
  if (!IP_RE.test(v)) fail(`"${v}" is not an IP address or CIDR network.`);
  if (/^\d/.test(v) && v.includes(".")) {
    const [ip, mask] = v.split("/");
    if (ip.split(".").some((n) => Number(n) > 255) || (mask !== undefined && Number(mask) > 32))
      fail(`"${v}" is not a valid IPv4 address or network.`);
  }
  return v;
};

// ------------------------------------------------------------------------------------------------ security headers
genTool({
  slug: "nginx-security-headers-generator",
  name: "Security Headers Generator",
  group: G,
  modules: ["headers_more"],
  basic: ["style", "xFrame", "referrer", "csp", "hsts"],
  options: [
    sel("style", "Output", "server", [
      ["server", "Inside a server block"],
      ["snippet", "Reusable snippet (include in every location that uses add_header)"],
    ]),
    txt("domain", "Domain", "example.com"),
    sel("xFrame", "X-Frame-Options", "SAMEORIGIN", [
      ["DENY", "DENY"],
      ["SAMEORIGIN", "SAMEORIGIN"],
      ["", "Do not send"],
    ]),
    bool("xContentType", "X-Content-Type-Options: nosniff", true),
    sel("referrer", "Referrer-Policy", "strict-origin-when-cross-origin", [
      ["no-referrer", "no-referrer"],
      ["same-origin", "same-origin"],
      ["strict-origin", "strict-origin"],
      ["strict-origin-when-cross-origin", "strict-origin-when-cross-origin"],
      ["", "Do not send"],
    ]),
    txt("permissions", "Permissions-Policy", "camera=(), microphone=(), geolocation=(), payment=()"),
    txt("csp", "Content-Security-Policy", "default-src 'self'; frame-ancestors 'self'; base-uri 'self'; form-action 'self'", {
      help: "Leave empty to skip. The CSP generator builds one step by step.",
    }),
    bool("cspReportOnly", "CSP in report-only mode", false),
    bool("hsts", "Strict-Transport-Security (HTTPS sites)", true),
    num("hstsMaxAge", "HSTS max-age (seconds)", 63072000, 0, 63072000),
    bool("hstsSubdomains", "HSTS includeSubDomains", true),
    bool("hstsPreload", "HSTS preload", false),
    sel("coop", "Cross-Origin-Opener-Policy", "", [
      ["", "Do not send"],
      ["same-origin", "same-origin"],
      ["same-origin-allow-popups", "same-origin-allow-popups"],
      ["unsafe-none", "unsafe-none"],
    ]),
    sel("coep", "Cross-Origin-Embedder-Policy", "", [
      ["", "Do not send"],
      ["require-corp", "require-corp"],
      ["credentialless", "credentialless"],
    ]),
    sel("corp", "Cross-Origin-Resource-Policy", "", [
      ["", "Do not send"],
      ["same-origin", "same-origin"],
      ["same-site", "same-site"],
      ["cross-origin", "cross-origin"],
    ]),
    bool("hide", "Hide the nginx version", true),
    BACKEND,
  ],
  examples: [
    {
      label: "Strict API",
      options: {
        xFrame: "DENY",
        csp: "default-src 'none'; frame-ancestors 'none'",
        coop: "same-origin",
        corp: "same-origin",
        hstsPreload: true,
      },
    },
    { label: "Snippet", options: { style: "snippet" } },
  ],
  run(c) {
    const o: SecurityHeaderOpts = {
      xFrame: c.o.str("xFrame", "SAMEORIGIN") as SecurityHeaderOpts["xFrame"],
      xContentType: c.o.bool("xContentType", true),
      referrer: c.o.str("referrer", "") || undefined,
      permissions: headerValue(c.o.str("permissions", "") ?? "", "Permissions-Policy") || undefined,
      csp: headerValue(c.o.str("csp", "") ?? "", "CSP") || undefined,
      cspReportOnly: c.o.bool("cspReportOnly"),
      coop: c.o.str("coop", "") || undefined,
      coep: c.o.str("coep", "") || undefined,
      corp: c.o.str("corp", "") || undefined,
      hsts: c.o.bool("hsts", true)
        ? {
            maxAge: intOpt(c, "hstsMaxAge", 63072000, 0, 63072000),
            subdomains: c.o.bool("hstsSubdomains", true),
            preload: c.o.bool("hstsPreload"),
          }
        : false,
      hide: c.o.bool("hide", true),
    };
    if (c.o.bool("hstsPreload") && (intOpt(c, "hstsMaxAge", 63072000, 0, 63072000) < 31536000 || !c.o.bool("hstsSubdomains", true)))
      fail("HSTS preload needs max-age of at least 31536000 (1 year) and includeSubDomains.");
    if (c.o.str("style") === "snippet") {
      const b = c.g.block("h");
      securityHeaders(b, { ...o, hide: false });
      return emitConfig(c, b.nodes, "security-headers.conf", [
        khActive()
          ? "# រក្សាទុកជា /etc/nginx/snippets/security-headers.conf ហើយប្រើ 'include' នៅកន្លែងដែលត្រូវការ។"
          : "# Save as /etc/nginx/snippets/security-headers.conf and 'include' it where needed.",
        "# add_header is not inherited when a location defines its own add_header, so include this file in those locations.",
      ]);
    }
    const nodes = scaffold(c, {
      domain: domainOpt(c),
      http(h) {
        if (o.hide) h.d("server_tokens", "off");
      },
      server(s) {
        securityHeaders(s, { ...o, hide: false });
        if (o.hide) hideServerHeader(s);
        mainLocation(c, s);
      },
    });
    return emitConfig(c, nodes, "security-headers.conf");
  },
});

// ------------------------------------------------------------------------------------------------ SSL / TLS
genTool({
  slug: "nginx-ssl-tls-config-generator",
  name: "SSL/TLS Config Generator",
  group: G,
  basic: ["domain", "profile", "certPath", "keyPath"],
  options: [
    txt("domain", "Domain name(s)", "example.com www.example.com"),
    sel("profile", "TLS profile (Mozilla)", "intermediate", [
      ["modern", "Modern (TLS 1.3 only)"],
      ["intermediate", "Intermediate (TLS 1.2 + 1.3, recommended)"],
      ["old", "Old (TLS 1.0+, legacy clients only)"],
    ]),
    txt("certPath", "Certificate (full chain)", "/etc/letsencrypt/live/example.com/fullchain.pem"),
    txt("keyPath", "Private key", "/etc/letsencrypt/live/example.com/privkey.pem"),
    txt("chainPath", "Chain for OCSP (trusted certificate)", "/etc/letsencrypt/live/example.com/chain.pem"),
    txt("dhparam", "DH parameters file (empty = none)", "/etc/nginx/ssl/dhparam.pem", {
      help: "Create with: openssl dhparam -out dhparam.pem 2048. Only used by the intermediate and old profiles.",
    }),
    bool("ocsp", "OCSP stapling", true),
    txt("resolver", "DNS resolver for OCSP", "1.1.1.1 8.8.8.8"),
    bool("sessionTickets", "TLS session tickets", false),
    bool("earlyData", "TLS 1.3 early data (0-RTT, replay risk)", false),
    bool("http2", "HTTP/2", true),
    bool("http3", "HTTP/3 (QUIC)", false),
    bool("hsts", "HSTS", true),
    bool("redirectHttp", "Redirect HTTP to HTTPS", true),
    BACKEND,
  ],
  examples: [
    { label: "Modern, HTTP/3", options: { profile: "modern", http3: true } },
    { label: "Legacy clients", options: { profile: "old", dhparam: "" } },
  ],
  run(c) {
    const profile = c.o.choice("profile", ["modern", "intermediate", "old"] as const, "intermediate");
    const nodes = scaffold(c, {
      domain: domainOpt(c),
      tls: {
        cert: pathOpt(c, "certPath", ""),
        key: pathOpt(c, "keyPath", ""),
        profile,
        http2: c.o.bool("http2", true),
        http3: c.o.bool("http3"),
        hsts: c.o.bool("hsts", true),
        redirectHttp: c.o.bool("redirectHttp", true),
        ocsp: false,
      },
      http() {},
      server(s) {
        // The scaffold writes the base TLS directives; extra options are appended here.
        if (c.o.bool("ocsp", true)) {
          s.d("ssl_stapling", "on");
          s.d("ssl_stapling_verify", "on");
          s.d("ssl_trusted_certificate", pathOpt(c, "chainPath", ""));
          s.d("resolver", ...(c.o.str("resolver", "1.1.1.1") ?? "1.1.1.1").split(/\s+/), "valid=300s");
          s.d("resolver_timeout", "5s");
        }
        const dh = (c.o.str("dhparam", "") ?? "").trim();
        if (dh && profile !== "modern") s.d("ssl_dhparam", safeArg(dh, "dhparam"));
        if (c.o.bool("sessionTickets")) s.d("ssl_session_tickets", "on");
        if (c.o.bool("earlyData")) {
          s.d("ssl_early_data", "on");
          s.d("proxy_set_header", "Early-Data", "$ssl_early_data");
          c.g.note(
            "ssl_early_data",
            "info",
            "0-RTT data can be replayed by an attacker. The Early-Data header is sent to the backend so it can answer 425 for non-idempotent requests.",
          );
        }
        mainLocation(c, s);
      },
    });
    // ssl_session_tickets off from the scaffold is replaced when the user asks for tickets.
    if (c.o.bool("sessionTickets")) dedupeFirst(nodes, "ssl_session_tickets");
    if (c.o.bool("ocsp", true)) dedupeFirst(nodes, "resolver");
    return emitConfig(c, nodes, "tls.conf");
  },
});

/** Keep only the last copy of a directive in each block (used where a generator overrides a default it wrote earlier). */
function dedupeFirst(nodes: ReturnType<typeof scaffold>, name: string): void {
  for (const n of nodes) {
    if (n.type !== "directive" || !n.block) continue;
    const idx = n.block.map((x, i) => (x.type === "directive" && x.name === name ? i : -1)).filter((i) => i >= 0);
    for (const i of idx.slice(0, -1).reverse()) n.block.splice(i, 1);
    dedupeFirst(n.block, name);
  }
}

// ------------------------------------------------------------------------------------------------ CORS
genTool({
  slug: "nginx-cors-config-generator",
  name: "CORS Config Generator",
  group: G,
  basic: ["origins", "methods", "headers", "credentials"],
  options: [
    txt("domain", "Server name", "api.example.com"),
    area("origins", "Allowed origins (one per line, or *)", "https://app.example.com\nhttps://*.example.org", {
      required: true,
      rows: 4,
      help: "Use * for any origin. A * wildcard in a host (https://*.example.org) becomes a regular expression.",
    }),
    txt("methods", "Allowed methods", "GET, POST, PUT, PATCH, DELETE, OPTIONS"),
    txt("headers", "Allowed request headers", "Authorization, Content-Type, X-Requested-With"),
    txt("exposeHeaders", "Exposed response headers", "X-Request-ID, Content-Length"),
    bool("credentials", "Allow credentials (cookies, Authorization)", false),
    num("maxAge", "Preflight cache (seconds)", 86400, 0, 604800),
    txt("path", "Location path", "/api/"),
    BACKEND,
  ],
  examples: [{ label: "Public read-only API", options: { origins: "*", methods: "GET, HEAD, OPTIONS", credentials: false } }],
  run(c) {
    const origins = lines(c.o.str("origins", "") ?? "");
    if (!origins.length) fail("Add at least one origin.");
    const any = origins.includes("*");
    const creds = c.o.bool("credentials");
    if (any && creds) fail("Credentials cannot be combined with a wildcard origin (browsers reject it). List the exact origins instead.");
    for (const o of origins)
      if (o !== "*" && !/^https?:\/\/[A-Za-z0-9*.-]+(:\d+)?$/.test(o))
        fail(`"${o}" is not a valid origin (scheme://host[:port], no path).`);
    const methods = safeArg(c.o.str("methods", "GET, POST, OPTIONS") ?? "", "Methods");
    const headers = safeArg(c.o.str("headers", "") ?? "", "Headers");
    const expose = safeArg(c.o.str("exposeHeaders", "") ?? "", "Exposed headers");
    const maxAge = intOpt(c, "maxAge", 86400, 0, 604800);
    const path = pathOpt(c, "path", "/api/");
    const q = (v: string) => `"${v}"`;
    const nodes = scaffold(c, {
      domain: domainOpt(c, "domain", "api.example.com"),
      http(h) {
        if (any) return;
        h.sub("map", ["$http_origin", "$cors_origin"], "free", (m) => {
          m.entry("default", '""');
          for (const o of origins) {
            if (o.includes("*")) m.entry(`"~^${o.replace(/[.+?^${}()|[\]\\]/g, "\\$&").replace(/\*/g, "[a-z0-9-]+")}$"`, "$http_origin");
            else m.entry(q(o), "$http_origin");
          }
        });
      },
      server(s) {
        const origin = any ? "*" : "$cors_origin";
        const common = (b: Block) => {
          b.d("add_header", "Access-Control-Allow-Origin", any ? q("*") : "$cors_origin", "always");
          if (!any) b.d("add_header", "Vary", "Origin", "always");
          if (creds) b.d("add_header", "Access-Control-Allow-Credentials", q("true"), "always");
          if (expose) b.d("add_header", "Access-Control-Expose-Headers", q(expose), "always");
        };
        void origin;
        s.sub("location", [path], "l", (l) => {
          l.sub("if", ["($request_method", "=", "OPTIONS)"], "i", (i) => {
            common(i);
            i.d("add_header", "Access-Control-Allow-Methods", q(methods), "always");
            if (headers) i.d("add_header", "Access-Control-Allow-Headers", q(headers), "always");
            i.d("add_header", "Access-Control-Max-Age", maxAge, "always");
            i.d("add_header", "Content-Length", 0);
            i.d("return", 204);
          });
          common(l);
          const backend = (c.o.str("backend", "") ?? "").trim();
          if (backend) {
            if (!/^https?:\/\/[^\s;{}]+$/.test(backend)) fail("The backend must be a URL.");
            proxyBody(l, { pass: backend });
          } else {
            l.d("root", "/var/www/html");
            l.d("try_files", "$uri", "=404");
          }
        });
      },
    });
    return emitConfig(c, nodes, "cors.conf");
  },
});

// ------------------------------------------------------------------------------------------------ CSP generator
const CSP_DIRECTIVES: [string, string, string][] = [
  ["default-src", "'self'", "Fallback for every fetch directive"],
  ["script-src", "'self'", "JavaScript"],
  ["style-src", "'self'", "CSS"],
  ["img-src", "'self' data: https:", "Images"],
  ["font-src", "'self' data:", "Fonts"],
  ["connect-src", "'self'", "fetch, XHR, WebSocket"],
  ["media-src", "'self'", "Audio and video"],
  ["object-src", "'none'", "Plugins"],
  ["frame-src", "", "Embedded frames"],
  ["worker-src", "", "Workers"],
  ["manifest-src", "", "Web app manifest"],
  ["frame-ancestors", "'self'", "Who may embed this site"],
  ["base-uri", "'self'", "Allowed <base> URLs"],
  ["form-action", "'self'", "Form targets"],
];

const CSP_KEYWORDS = new Set([
  "'self'",
  "'none'",
  "'unsafe-inline'",
  "'unsafe-eval'",
  "'strict-dynamic'",
  "'wasm-unsafe-eval'",
  "'unsafe-hashes'",
  "'report-sample'",
  "'inline-speculation-rules'",
]);

genTool({
  slug: "nginx-content-security-policy-generator",
  name: "Content Security Policy Generator",
  group: G,
  basic: ["preset", "reportOnly", "scriptSrc"],
  options: [
    sel("preset", "Start from", "custom", [
      ["custom", "The fields below"],
      ["strict", "Strict (no inline code, same origin only)"],
      ["spa", "Single page app with an API"],
      ["relaxed", "Relaxed (allows inline styles and scripts)"],
    ]),
    txt("domain", "Domain", "example.com"),
    ...CSP_DIRECTIVES.map(([d, def, help]) =>
      txt(
        d.replace(/-(\w)/g, (_, ch: string) => ch.toUpperCase()),
        d,
        def,
        { help, required: false },
      ),
    ),
    bool("upgradeInsecure", "upgrade-insecure-requests", true),
    bool("blockMixed", "block-all-mixed-content (obsolete, off by default)", false),
    txt("reportUri", "report-uri (URL, empty = none)", ""),
    bool("reportOnly", "Report-only mode (does not block, only reports)", false),
    BACKEND,
  ],
  examples: [
    { label: "Single page app", options: { preset: "spa" } },
    { label: "Report-only rollout", options: { preset: "relaxed", reportOnly: true, reportUri: "/csp-report" } },
  ],
  run(c) {
    const preset = c.o.str("preset", "custom");
    const camel = (d: string) => d.replace(/-(\w)/g, (_, ch: string) => ch.toUpperCase());
    const PRESETS: Record<string, Record<string, string>> = {
      strict: {
        "default-src": "'none'",
        "script-src": "'self'",
        "style-src": "'self'",
        "img-src": "'self'",
        "font-src": "'self'",
        "connect-src": "'self'",
        "frame-ancestors": "'none'",
        "base-uri": "'none'",
        "form-action": "'self'",
        "object-src": "'none'",
      },
      spa: {
        "default-src": "'self'",
        "script-src": "'self'",
        "style-src": "'self' 'unsafe-inline'",
        "img-src": "'self' data: https:",
        "font-src": "'self' data:",
        "connect-src": "'self' https:",
        "frame-ancestors": "'self'",
        "base-uri": "'self'",
        "form-action": "'self'",
        "object-src": "'none'",
      },
      relaxed: {
        "default-src": "'self' https:",
        "script-src": "'self' 'unsafe-inline' https:",
        "style-src": "'self' 'unsafe-inline' https:",
        "img-src": "'self' data: https:",
        "font-src": "'self' https: data:",
        "connect-src": "'self' https: wss:",
        "frame-ancestors": "'self'",
        "object-src": "'none'",
      },
    };
    const parts: string[] = [];
    for (const [d] of CSP_DIRECTIVES) {
      const v = preset && PRESETS[preset] ? (PRESETS[preset][d] ?? "") : (c.o.str(camel(d), "") ?? "").trim();
      if (!v) continue;
      headerValue(v, d);
      for (const tok of v.split(/\s+/)) {
        const okTok =
          CSP_KEYWORDS.has(tok) ||
          /^'(nonce|sha256|sha384|sha512)-[A-Za-z0-9+/=_-]+'$/.test(tok) ||
          /^[a-z][a-z0-9+.-]*:$/.test(tok) ||
          /^(\*|(https?|wss?):\/\/)?(\*\.)?[A-Za-z0-9.-]+(:\d+|:\*)?(\/[^\s;,]*)?$/.test(tok);
        if (!okTok) fail(`"${tok}" is not a valid ${d} source (quote keywords like 'self').`);
        if (tok === "'unsafe-inline'" || tok === "'unsafe-eval'")
          c.g.note("csp", "info", `${d} allows ${tok}, which weakens protection against XSS. Prefer nonces or hashes.`);
        if (tok === "*" || tok === "https:" || tok === "http:")
          c.g.note("csp", "info", `${d} allows ${tok}, which permits any matching host.`);
      }
      parts.push(`${d} ${v}`);
    }
    if (c.o.bool("upgradeInsecure", true)) parts.push("upgrade-insecure-requests");
    if (c.o.bool("blockMixed")) parts.push("block-all-mixed-content");
    const ru = headerValue((c.o.str("reportUri", "") ?? "").trim(), "report-uri");
    if (ru) parts.push(`report-uri ${ru}`);
    if (!parts.length) fail("Fill in at least one directive.");
    const name = c.o.bool("reportOnly") ? "Content-Security-Policy-Report-Only" : "Content-Security-Policy";
    const nodes = scaffold(c, {
      domain: domainOpt(c),
      server(s) {
        s.d("add_header", name, `"${parts.join("; ")}"`, "always");
        mainLocation(c, s);
        c.g.note(
          "add_header",
          "info",
          "add_header lines in a location replace the ones from the server block. Repeat the CSP header in locations that set their own add_header.",
        );
      },
    });
    return emitConfig(c, nodes, "csp.conf");
  },
});

// ------------------------------------------------------------------------------------------------ HSTS
genTool({
  slug: "nginx-hsts-generator",
  name: "HSTS Generator",
  group: G,
  basic: ["maxAge", "subdomains", "preload"],
  options: [
    txt("domain", "Domain name(s)", "example.com www.example.com"),
    sel("maxAge", "max-age", "63072000", [
      ["300", "5 minutes (first test)"],
      ["86400", "1 day"],
      ["604800", "1 week"],
      ["2592000", "30 days"],
      ["31536000", "1 year"],
      ["63072000", "2 years (recommended)"],
    ]),
    bool("subdomains", "includeSubDomains", true),
    bool("preload", "preload (submit at hstspreload.org)", false),
    txt("certPath", "Certificate path", "/etc/letsencrypt/live/example.com/fullchain.pem"),
    txt("keyPath", "Private key path", "/etc/letsencrypt/live/example.com/privkey.pem"),
    bool("redirectHttp", "Redirect HTTP to HTTPS (required for preload)", true),
    BACKEND,
  ],
  examples: [{ label: "Preload ready", options: { preload: true, maxAge: "63072000", subdomains: true } }],
  run(c) {
    const maxAge = Number(c.o.str("maxAge", "63072000"));
    const sub = c.o.bool("subdomains", true);
    const preload = c.o.bool("preload");
    if (preload && (maxAge < 31536000 || !sub || !c.o.bool("redirectHttp", true)))
      fail("HSTS preload needs max-age of at least 1 year, includeSubDomains and an HTTP to HTTPS redirect.");
    if (maxAge < 86400)
      c.g.note("add_header", "info", "A short max-age is good for a first test. Raise it step by step once everything works over HTTPS.");
    const nodes = scaffold(c, {
      domain: domainOpt(c),
      tls: {
        cert: pathOpt(c, "certPath", ""),
        key: pathOpt(c, "keyPath", ""),
        http2: true,
        hsts: false,
        redirectHttp: c.o.bool("redirectHttp", true),
      },
      server(s) {
        securityHeaders(s, { hsts: { maxAge, subdomains: sub, preload } });
        mainLocation(c, s);
      },
    });
    return emitConfig(c, nodes, "hsts.conf");
  },
});

// ------------------------------------------------------------------------------------------------ rate limit
genTool({
  slug: "nginx-rate-limit-generator",
  name: "Rate Limit Generator",
  group: G,
  basic: ["limits", "keyType", "status"],
  options: [
    txt("domain", "Domain", "api.example.com"),
    area("limits", "Limits (path rate burst)", "/ 20r/s 40\n/login 5r/m 5\n/api/ 100r/s 200", {
      required: true,
      rows: 5,
      help: "One per line: location path, rate (10r/s or 60r/m), burst size. Each distinct rate gets its own zone.",
    }),
    sel("keyType", "Count requests per", "ip", [
      ["ip", "Client IP ($binary_remote_addr)"],
      ["server", "Whole server (global)"],
      ["apikey", "API key header (X-API-Key)"],
      ["uri", "Client IP and URI"],
      ["custom", "Custom variable"],
    ]),
    txt("customKey", "Custom key", "$http_authorization"),
    txt("zoneSize", "Zone size", "10m"),
    sel("burstMode", "Burst handling", "nodelay", [
      ["nodelay", "Serve burst immediately (nodelay)"],
      ["delay", "Serve some immediately, delay the rest"],
      ["queue", "Queue and smooth (no nodelay)"],
    ]),
    num("status", "Status for rejected requests", 429, 400, 599),
    sel("logLevel", "Log level", "warn", [
      ["info", "info"],
      ["notice", "notice"],
      ["warn", "warn"],
      ["error", "error"],
    ]),
    bool("dryRun", "Dry run (log only, do not block)", false),
    area("allowIps", "Never limit these IPs/networks", "10.0.0.0/8\n127.0.0.1", { required: false, rows: 3 }),
    BACKEND,
  ],
  examples: [{ label: "Login brute-force protection", options: { limits: "/login 5r/m 3", burstMode: "queue" } }],
  run(c) {
    const specs = lines(c.o.str("limits", "") ?? "").map((l) => {
      const [path, rate, burst = "0"] = l.split(/\s+/);
      if (!path?.startsWith("/")) fail(`Path "${path}" must start with /.`);
      if (!/^\d+r\/[sm]$/.test(rate ?? "")) fail(`Rate "${rate}" must look like 10r/s or 60r/m.`);
      if (!/^\d+$/.test(burst)) fail(`Burst "${burst}" must be a number.`);
      return { path: safeArg(path, "Path"), rate, burst: Number(burst) };
    });
    if (!specs.length) fail("Add at least one limit.");
    const kt = c.o.str("keyType", "ip");
    const key =
      kt === "server"
        ? "$server_name"
        : kt === "apikey"
          ? "$http_x_api_key"
          : kt === "uri"
            ? "$binary_remote_addr$request_uri"
            : kt === "custom"
              ? safeArg(c.o.str("customKey", "$http_authorization") ?? "", "Key")
              : "$binary_remote_addr";
    const allow = lines(c.o.str("allowIps", "")).map(checkIp);
    const rates = [...new Set(specs.map((s) => s.rate))];
    const zoneOf = (r: string) => `rl_${r.replace("r/", "_")}`;
    const status = intOpt(c, "status", 429, 400, 599);
    const nodes = scaffold(c, {
      domain: domainOpt(c),
      http(h) {
        let limitKey = key;
        if (allow.length) {
          h.sub("geo", ["$rl_exempt"], "free", (g) => {
            g.entry("default", 0);
            for (const ip of allow) g.entry(ip, 1);
          });
          h.sub("map", ["$rl_exempt", "$rl_key"], "free", (m) => {
            m.entry("0", key);
            m.entry("1", '""');
          });
          limitKey = "$rl_key";
        }
        for (const r of rates) limitReqZone(h, { name: zoneOf(r), key: limitKey, size: c.o.str("zoneSize", "10m") ?? "10m", rate: r });
      },
      server(s) {
        s.d("limit_req_status", status);
        s.d("limit_req_log_level", c.o.str("logLevel", "warn") ?? "warn");
        if (c.o.bool("dryRun")) s.d("limit_req_dry_run", "on");
        const mode = c.o.str("burstMode", "nodelay");
        for (const sp of specs) {
          const body = (l: Block) => {
            l.d(
              "limit_req",
              `zone=${zoneOf(sp.rate)}`,
              sp.burst ? `burst=${sp.burst}` : false,
              mode === "nodelay" && sp.burst
                ? "nodelay"
                : mode === "delay" && sp.burst
                  ? `delay=${Math.max(1, Math.floor(sp.burst / 2))}`
                  : false,
            );
            const backend = (c.o.str("backend", "") ?? "").trim();
            if (backend) proxyBody(l, { pass: backend });
            else {
              l.d("root", "/var/www/html");
              l.d("try_files", "$uri", "$uri/", "=404");
            }
          };
          s.sub("location", [sp.path], "l", body);
        }
        if (!specs.some((x) => x.path === "/")) mainLocation(c, s);
      },
    });
    return emitConfig(c, nodes, "rate-limit.conf");
  },
});

// ------------------------------------------------------------------------------------------------ connection limit
genTool({
  slug: "nginx-connection-limit-generator",
  name: "Connection Limit Generator",
  group: G,
  basic: ["perIp", "perServer"],
  options: [
    txt("domain", "Domain", "example.com"),
    num("perIp", "Simultaneous connections per IP", 20, 1, 100000),
    num("perServer", "Simultaneous connections for the whole server", 2000, 0, 1000000),
    txt("zoneSize", "Zone size", "10m"),
    num("status", "Status for rejected connections", 429, 400, 599),
    txt("rateLimit", "Download speed per connection (0 = unlimited)", "0"),
    txt("rateAfter", "Full speed for the first bytes", "10m"),
    txt("clientBodyTimeout", "Client body timeout (slow clients)", "12s"),
    txt("clientHeaderTimeout", "Client header timeout", "12s"),
    txt("sendTimeout", "Send timeout", "10s"),
    txt("keepaliveTimeout", "Keep-alive timeout", "15s"),
    num("keepaliveRequests", "Requests per keep-alive connection", 1000, 1, 100000),
    bool("resetTimedOut", "Reset timed out connections", true),
    bool("dryRun", "Dry run (log only)", false),
    BACKEND,
  ],
  run(c) {
    const status = intOpt(c, "status", 429, 400, 599);
    const nodes = scaffold(c, {
      domain: domainOpt(c),
      http(h) {
        limitConnZone(h, { name: "perip", size: c.o.str("zoneSize", "10m") ?? "10m" });
        if (intOpt(c, "perServer", 0, 0, 1000000) > 0) limitConnZone(h, { name: "perserver", key: "$server_name", size: "1m" });
        h.d("client_body_timeout", c.o.str("clientBodyTimeout", "12s") ?? "12s");
        h.d("client_header_timeout", c.o.str("clientHeaderTimeout", "12s") ?? "12s");
        h.d("send_timeout", c.o.str("sendTimeout", "10s") ?? "10s");
        h.d("keepalive_timeout", c.o.str("keepaliveTimeout", "15s") ?? "15s");
        h.d("keepalive_requests", intOpt(c, "keepaliveRequests", 1000, 1, 100000));
        if (c.o.bool("resetTimedOut", true)) h.d("reset_timedout_connection", "on");
      },
      server(s) {
        s.d("limit_conn", "perip", intOpt(c, "perIp", 20, 1, 100000));
        if (intOpt(c, "perServer", 0, 0, 1000000) > 0) s.d("limit_conn", "perserver", intOpt(c, "perServer", 0, 0, 1000000));
        s.d("limit_conn_status", status);
        s.d("limit_conn_log_level", "warn");
        if (c.o.bool("dryRun")) s.d("limit_conn_dry_run", "on");
        const rate = (c.o.str("rateLimit", "0") ?? "0").trim();
        if (rate !== "0") {
          s.d("limit_rate", safeArg(rate, "Rate"));
          s.d("limit_rate_after", safeArg(c.o.str("rateAfter", "10m") ?? "10m", "Rate after"));
        }
        mainLocation(c, s);
      },
    });
    return emitConfig(c, nodes, "connection-limit.conf");
  },
});

// ------------------------------------------------------------------------------------------------ IP allow / deny
genTool({
  slug: "nginx-ip-allow-deny-generator",
  name: "IP Allow/Deny Generator",
  group: G,
  basic: ["allow", "deny", "scope", "path"],
  options: [
    txt("domain", "Domain", "example.com"),
    area("allow", "Allow (one IP or network per line)", "203.0.113.0/24\n198.51.100.7\n2001:db8::/32", { required: false, rows: 4 }),
    area("deny", "Deny (one IP or network per line)", "192.0.2.0/24", { required: false, rows: 3 }),
    sel("policy", "Everything not listed", "deny", [
      ["deny", "Deny (allow-list mode)"],
      ["allow", "Allow (block-list mode)"],
    ]),
    sel("scope", "Apply to", "location", [
      ["server", "The whole server"],
      ["location", "One location"],
    ]),
    txt("path", "Location path", "/admin/"),
    sel("denyCode", "Response for denied clients", "403", [
      ["403", "403 Forbidden"],
      ["404", "404 Not Found (hide the page)"],
      ["444", "444 Close connection"],
    ]),
    txt("trustedProxy", "Trusted proxy / CDN networks (real client IP)", "", {
      help: "When nginx is behind a proxy, list its networks to use the real client address from X-Forwarded-For.",
    }),
    bool("satisfyAny", "Allow if IP is allowed OR basic auth succeeds", false),
    BACKEND,
  ],
  examples: [{ label: "Admin area for the office only", options: { path: "/admin/", allow: "203.0.113.0/24", deny: "", policy: "deny" } }],
  run(c) {
    const allow = lines(c.o.str("allow", "")).map(checkIp);
    const deny = lines(c.o.str("deny", "")).map(checkIp);
    if (!allow.length && !deny.length) fail("Add at least one IP or network.");
    const proxies = words(c.o.str("trustedProxy", "")).map(checkIp);
    const code = c.o.str("denyCode", "403") ?? "403";
    const rules = (b: Block) => {
      for (const ip of deny) b.d("deny", ip);
      for (const ip of allow) b.d("allow", ip);
      b.d(c.o.str("policy", "deny") === "deny" ? "deny" : "allow", "all");
      if (c.o.bool("satisfyAny")) {
        b.d("satisfy", "any");
        b.d("auth_basic", '"Restricted"');
        b.d("auth_basic_user_file", "/etc/nginx/.htpasswd");
      }
      if (code !== "403") b.d("error_page", 403, "=", code, code === "444" ? "@close" : "@hidden");
    };
    const nodes = scaffold(c, {
      domain: domainOpt(c),
      server(s) {
        for (const p of proxies) s.d("set_real_ip_from", p);
        if (proxies.length) {
          s.d("real_ip_header", "X-Forwarded-For");
          s.d("real_ip_recursive", "on");
        }
        if (code === "444") s.sub("location", ["@close"], "l", (l) => l.d("return", 444));
        if (code === "404") s.sub("location", ["@hidden"], "l", (l) => l.d("return", 404));
        if (c.o.str("scope") === "server") {
          rules(s);
          mainLocation(c, s);
        } else {
          s.sub("location", [pathOpt(c, "path", "/admin/")], "l", (l) => {
            rules(l);
            const backend = (c.o.str("backend", "") ?? "").trim();
            if (backend) proxyBody(l, { pass: backend });
            else {
              l.d("root", "/var/www/html");
              l.d("try_files", "$uri", "$uri/", "=404");
            }
          });
          mainLocation(c, s);
        }
      },
    });
    return emitConfig(c, nodes, "ip-rules.conf");
  },
});

// ------------------------------------------------------------------------------------------------ API endpoint blocker
const ENDPOINT_PRESETS: Record<string, string[]> = {
  actuator: ["/actuator", "/actuator/"],
  swagger: ["/swagger-ui", "/swagger-ui.html", "/v3/api-docs", "/api-docs", "/openapi.json"],
  admin: ["/admin", "/wp-admin", "/phpmyadmin", "/adminer"],
  debug: ["/debug", "/metrics", "/server-status", "/server-info", "/_profiler", "/telescope"],
  config: ["/.env", "/.git", "/config.json", "/composer.json", "/package.json", "/web.config"],
};

genTool({
  slug: "nginx-api-endpoint-blocker",
  name: "API Endpoint Blocker",
  group: G,
  basic: ["paths", "response"],
  options: [
    txt("domain", "Domain", "api.example.com"),
    area("paths", "Paths to block (one per line)", "/internal/\n/api/v1/debug\n~ ^/api/.*/export$", {
      required: false,
      rows: 5,
      help: "A plain path blocks that prefix. Start a line with = for an exact path or ~ for a regular expression.",
    }),
    bool("actuator", "Spring actuator", true),
    bool("swagger", "Swagger / OpenAPI docs", false),
    bool("admin", "Admin panels (admin, wp-admin, phpmyadmin)", false),
    bool("debug", "Debug and metrics endpoints", true),
    bool("config", "Config and secret files", true),
    sel("response", "Response", "403", [
      ["403", "403 Forbidden"],
      ["404", "404 Not Found"],
      ["410", "410 Gone"],
      ["401", "401 Unauthorized"],
      ["444", "444 Close connection without answer"],
    ]),
    area("allowIps", "Still allow these IPs", "10.0.0.0/8", { required: false, rows: 2 }),
    BACKEND,
  ],
  run(c) {
    const entries: { mod: string; path: string }[] = [];
    for (const [k, list] of Object.entries(ENDPOINT_PRESETS))
      if (c.o.bool(k, k === "actuator" || k === "debug" || k === "config")) for (const p of list) entries.push({ mod: "^~", path: p });
    for (const l of lines(c.o.str("paths", ""))) {
      safeArg(l, "Path");
      if (l.startsWith("~ ")) {
        const re = l.slice(2).trim();
        try {
          new RegExp(re);
        } catch {
          fail(`"${re}" is not a valid regular expression.`);
        }
        entries.push({ mod: "~", path: re });
      } else if (l.startsWith("= ")) entries.push({ mod: "=", path: l.slice(2).trim() });
      else if (l.startsWith("/")) entries.push({ mod: "^~", path: l });
      else fail(`Path "${l}" must start with /, = or ~.`);
    }
    if (!entries.length) fail("Choose a preset or add a path.");
    const allow = lines(c.o.str("allowIps", "")).map(checkIp);
    const code = c.o.str("response", "403") ?? "403";
    const nodes = scaffold(c, {
      domain: domainOpt(c, "domain", "api.example.com"),
      server(s) {
        const seen = new Set<string>();
        for (const e of entries) {
          const k = `${e.mod} ${e.path}`;
          if (seen.has(k)) continue;
          seen.add(k);
          s.sub("location", [e.mod, e.path], "l", (l) => {
            for (const ip of allow) l.d("allow", ip);
            if (allow.length) {
              l.d("deny", "all");
              if (code !== "403") l.d("error_page", 403, "=", code, "@blocked");
              serveContent(c, l);
            } else l.d("return", Number(code));
          });
        }
        if (allow.length && code !== "403") s.sub("location", ["@blocked"], "l", (l) => l.d("return", Number(code)));
        mainLocation(c, s);
      },
    });
    return emitConfig(c, nodes, "endpoint-blocker.conf");
  },
});

// ------------------------------------------------------------------------------------------------ HTTP method blocker
genTool({
  slug: "nginx-http-method-blocker",
  name: "HTTP Method Blocker",
  group: G,
  basic: ["allowed", "style"],
  options: [
    txt("domain", "Domain", "example.com"),
    txt("allowed", "Allowed methods", "GET HEAD POST"),
    sel("style", "Implementation", "map", [
      ["map", "map + if (works for the whole server)"],
      ["limit_except", "limit_except (one location)"],
    ]),
    sel("response", "Response for other methods", "405", [
      ["405", "405 Method Not Allowed"],
      ["403", "403 Forbidden"],
      ["444", "444 Close connection"],
      ["501", "501 Not Implemented"],
    ]),
    bool("blockTrace", "Always block TRACE, TRACK and CONNECT", true),
    area("perPath", "Extra rules (path methods)", "/api/ GET POST PUT DELETE PATCH OPTIONS", {
      required: false,
      rows: 3,
      help: "One per line: location path followed by the allowed methods.",
    }),
    BACKEND,
  ],
  examples: [{ label: "Read-only site", options: { allowed: "GET HEAD", perPath: "" } }],
  run(c) {
    const METHODS = [
      "GET",
      "HEAD",
      "POST",
      "PUT",
      "PATCH",
      "DELETE",
      "OPTIONS",
      "TRACE",
      "CONNECT",
      "PROPFIND",
      "PROPPATCH",
      "MKCOL",
      "COPY",
      "MOVE",
      "LOCK",
      "UNLOCK",
    ];
    const parse = (v: string) =>
      words(v)
        .map((m) => m.toUpperCase())
        .map((m) => (METHODS.includes(m) ? m : fail(`"${m}" is not a known HTTP method.`)));
    const allowed = parse(c.o.str("allowed", "GET HEAD POST") ?? "");
    if (!allowed.length) fail("List at least one allowed method.");
    const code = Number(c.o.str("response", "405"));
    const style = c.o.str("style", "map");
    const perPath = lines(c.o.str("perPath", "")).map((l) => {
      const [path, ...m] = l.split(/\s+/);
      if (!path?.startsWith("/")) fail(`Path "${path}" must start with /.`);
      return { path: safeArg(path, "Path"), methods: parse(m.join(" ")) };
    });
    const nodes = scaffold(c, {
      domain: domainOpt(c),
      http(h) {
        if (style !== "map") return;
        h.sub("map", ["$request_method", "$method_blocked"], "free", (m) => {
          m.entry("default", 1);
          for (const x of allowed) if (!(c.o.bool("blockTrace", true) && ["TRACE", "CONNECT"].includes(x))) m.entry(x, 0);
          if (c.o.bool("blockTrace", true)) {
            m.entry("TRACE", 1);
            m.entry("TRACK", 1);
            m.entry("CONNECT", 1);
          }
        });
      },
      server(s) {
        if (style === "map") {
          s.sub("if", ["($method_blocked)"], "i", (i) => i.d("return", code));
          if (code === 405) {
            s.d("error_page", 405, "@method_not_allowed");
            s.sub("location", ["@method_not_allowed"], "l", (l) => {
              l.d("add_header", "Allow", `"${allowed.join(", ")}"`, "always");
              l.d("return", 405);
            });
          }
          for (const r of perPath) {
            s.sub("location", [r.path], "l", (l) => {
              l.sub(
                "limit_except",
                r.methods.filter((m) => m !== "HEAD"),
                "x",
                (x) => x.d("deny", "all"),
              );
              const backend = (c.o.str("backend", "") ?? "").trim();
              if (backend) proxyBody(l, { pass: backend });
              else l.d("root", "/var/www/html");
            });
          }
          mainLocation(c, s);
        } else {
          s.sub("location", ["/"], "l", (l) => {
            l.sub(
              "limit_except",
              allowed.filter((m) => m !== "HEAD"),
              "x",
              (x) => x.d("deny", "all"),
            );
            const backend = (c.o.str("backend", "") ?? "").trim();
            if (backend) proxyBody(l, { pass: backend });
            else {
              l.d("root", "/var/www/html");
              l.d("try_files", "$uri", "$uri/", "=404");
            }
          });
        }
      },
    });
    return emitConfig(c, nodes, "method-blocker.conf");
  },
});

// ------------------------------------------------------------------------------------------------ user agent blocker
const BOT_PRESETS: Record<string, string[]> = {
  scanners: ["sqlmap", "nikto", "nmap", "masscan", "zgrab", "acunetix", "nessus", "dirbuster", "wpscan", "havij", "netsparker"],
  scrapers: ["scrapy", "httrack", "python-requests", "python-urllib", "go-http-client", "libwww-perl", "java/", "okhttp", "curl/", "wget/"],
  seo: ["semrushbot", "ahrefsbot", "mj12bot", "dotbot", "blexbot", "petalbot", "bytespider"],
};

genTool({
  slug: "nginx-user-agent-blocker",
  name: "User Agent Blocker",
  group: G,
  basic: ["scanners", "scrapers", "custom", "blockEmpty"],
  options: [
    txt("domain", "Domain", "example.com"),
    bool("scanners", "Security scanners (sqlmap, nikto, nmap...)", true),
    bool("scrapers", "Scraping libraries and download tools", false),
    bool("seo", "SEO crawlers (SemrushBot, AhrefsBot...)", false),
    area("custom", "Your own patterns (one per line)", "badbot\nevilscraper", {
      required: false,
      rows: 4,
      help: "Matched anywhere in the User-Agent, ignoring case. Prefix a line with ~ to write a regular expression.",
    }),
    bool("blockEmpty", "Block empty User-Agent", true),
    area("allow", "Always allow these (substring)", "googlebot\nbingbot", { required: false, rows: 3 }),
    sel("response", "Response", "403", [
      ["403", "403 Forbidden"],
      ["444", "444 Close connection"],
      ["429", "429 Too Many Requests"],
    ]),
    bool("logBlocked", "Write blocked requests to a separate log", true),
    BACKEND,
  ],
  run(c) {
    const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&");
    const bad: string[] = [];
    for (const k of Object.keys(BOT_PRESETS)) if (c.o.bool(k, k === "scanners")) bad.push(...BOT_PRESETS[k].map(esc));
    for (const l of lines(c.o.str("custom", ""))) {
      safeArg(l, "Pattern");
      if (l.startsWith("~")) {
        const re = l.slice(1).trim();
        try {
          new RegExp(re);
        } catch {
          fail(`"${re}" is not a valid regular expression.`);
        }
        bad.push(re);
      } else bad.push(esc(l));
    }
    const allow = lines(c.o.str("allow", "")).map((l) => safeArg(esc(l), "Allow pattern"));
    if (!bad.length && !c.o.bool("blockEmpty", true)) fail("Choose at least one list or pattern.");
    const nodes = scaffold(c, {
      domain: domainOpt(c),
      http(h) {
        if (bad.length || c.o.bool("blockEmpty", true))
          h.sub("map", ["$http_user_agent", "$bad_ua"], "free", (m) => {
            m.entry("default", 0);
            if (c.o.bool("blockEmpty", true)) m.entry('""', 1);
            if (allow.length) m.entry(`"~*(${allow.join("|")})"`, 0);
            if (bad.length) m.entry(`"~*(${bad.join("|")})"`, 1);
          });
        if (c.o.bool("logBlocked", true)) h.d("log_format", "blocked", "'$time_iso8601 $remote_addr \"$http_user_agent\" $request'");
      },
      server(s) {
        if (c.o.bool("logBlocked", true)) s.d("access_log", "/var/log/nginx/blocked-bots.log", "blocked", "if=$bad_ua");
        s.sub("if", ["($bad_ua)"], "i", (i) => i.d("return", Number(c.o.str("response", "403"))));
        mainLocation(c, s);
      },
    });
    return emitConfig(c, nodes, "user-agent-blocker.conf");
  },
});

// ------------------------------------------------------------------------------------------------ basic authentication
genTool({
  slug: "nginx-basic-authentication-generator",
  name: "Nginx Basic Auth (htpasswd) Generator",
  group: G,
  basic: ["username", "password", "algorithm", "scope"],
  modules: [],
  noOutput: true,
  options: [
    txt("domain", "Domain", "example.com"),
    txt("username", "Username", "admin", { required: true }),
    {
      name: "password",
      label: "Password",
      type: "text",
      default: "change-me-please",
      required: true,
      help: "Hashed in your browser. It is never sent anywhere.",
    },
    sel("algorithm", "Hash algorithm", "bcrypt", [
      ["bcrypt", "bcrypt (recommended)"],
      ["apr1", "apr1 / Apache MD5 (works everywhere)"],
      ["sha1", "{SHA} (legacy, not salted)"],
    ]),
    num("cost", "bcrypt cost", 10, 4, 14),
    txt("realm", "Realm shown in the login dialog", "Restricted area"),
    sel("scope", "Protect", "server", [
      ["server", "The whole server"],
      ["location", "One location"],
    ]),
    txt("path", "Location path", "/admin/"),
    txt("userFile", "Password file path", "/etc/nginx/.htpasswd"),
    area("exempt", "Skip authentication for these IPs", "", { required: false, rows: 2 }),
    bool("limitFailures", "Rate limit login attempts (5 per minute per IP)", true),
    BACKEND,
  ],
  async run(c) {
    const user = (c.o.str("username", "admin") ?? "admin").trim();
    if (!/^[A-Za-z0-9._@-]{1,64}$/.test(user)) fail("The username may contain letters, digits and . _ @ - only (no colon or spaces).");
    const pass = c.o.str("password", "") ?? "";
    if (!pass) fail("Enter a password.", "MISSING_OPTION");
    const algo = c.o.choice("algorithm", ["bcrypt", "apr1", "sha1"] as const, "bcrypt") as HtpasswdAlgo;
    const line = await htpasswdLine(user, pass, algo, intOpt(c, "cost", 10, 4, 14));
    const file = pathOpt(c, "userFile", "/etc/nginx/.htpasswd");
    const realm = safeArg(c.o.str("realm", "Restricted area") ?? "", "Realm").replace(/"/g, "");
    const exempt = lines(c.o.str("exempt", "")).map(checkIp);
    if (algo === "sha1")
      c.g.note("auth_basic_user_file", "info", "{SHA} hashes are unsalted and fast to crack. Use bcrypt unless an old system needs it.");
    if (algo === "bcrypt")
      c.g.note(
        "auth_basic_user_file",
        "info",
        "bcrypt ($2y$) hashes need an nginx linked with a crypt() that supports them (Debian, Ubuntu, Alpine, RHEL 9 do). On older systems use apr1.",
      );
    const guard = (b: Block) => {
      if (exempt.length) {
        b.d("satisfy", "any");
        for (const ip of exempt) b.d("allow", ip);
        b.d("deny", "all");
      }
      b.d("auth_basic", `"${realm}"`);
      b.d("auth_basic_user_file", file);
      if (c.o.bool("limitFailures", true)) b.d("limit_req", "zone=auth_attempts", "burst=5", "nodelay");
    };
    const nodes = scaffold(c, {
      domain: domainOpt(c),
      http(h) {
        if (c.o.bool("limitFailures", true)) limitReqZone(h, { name: "auth_attempts", rate: "5r/m", size: "1m" });
      },
      server(s) {
        if (c.o.str("scope") === "server") {
          guard(s);
          mainLocation(c, s);
        } else {
          s.sub("location", [pathOpt(c, "path", "/admin/")], "l", (l) => {
            guard(l);
            const backend = (c.o.str("backend", "") ?? "").trim();
            if (backend) proxyBody(l, { pass: backend });
            else {
              l.d("root", "/var/www/html");
              l.d("try_files", "$uri", "$uri/", "=404");
            }
          });
          mainLocation(c, s);
        }
      },
    });
    const conf = emitConfig(c, nodes, "basic-auth.conf");
    const files = (conf.meta.files as { path: string; content: string; lang: string }[]).map((f) => ({
      ...f,
      path: "/etc/nginx/conf.d/basic-auth.conf",
    }));
    const bundle = emitBundle(c, [...(files as never[]), { path: file, content: line + "\n", lang: "text" }], "basic-auth.txt");
    bundle.meta.htpasswd = line;
    bundle.meta.algorithm = algo;
    return bundle;
  },
});

// ------------------------------------------------------------------------------------------------ path traversal
genTool({
  slug: "nginx-path-traversal-protection-generator",
  name: "Path Traversal Protection Generator",
  group: G,
  basic: ["root", "dotfiles", "extensions"],
  options: [
    txt("domain", "Domain", "example.com"),
    txt("root", "Document root", "/var/www/html"),
    bool("dotfiles", "Block hidden files and folders (.git, .env, .htaccess)", true),
    bool("extensions", "Block backup, source and config files (.bak, .sql, .log, .ini...)", true),
    bool("traversal", "Reject encoded traversal sequences (..%2f, %00)", true),
    bool("mergeSlashes", "Merge repeated slashes", true),
    bool("symlinks", "Do not follow symlinks owned by other users", true),
    bool("uploads", "Never execute PHP in the uploads folder", false),
    txt("uploadsPath", "Uploads folder", "/uploads/"),
    bool("methods", "Only allow GET, HEAD and POST", true),
    BACKEND,
  ],
  run(c) {
    const nodes = scaffold(c, {
      domain: domainOpt(c),
      http(h) {
        if (c.o.bool("traversal", true))
          h.sub("map", ["$request_uri", "$bad_uri"], "free", (m) => {
            m.entry("default", 0);
            m.entry('"~*(\\.\\./|\\.\\.\\\\\\\\|\\.\\.%2f|\\.\\.%5c|%2e%2e|%00)"', 1);
          });
      },
      server(s) {
        s.d("root", pathOpt(c, "root", "/var/www/html"));
        if (c.o.bool("mergeSlashes", true)) s.d("merge_slashes", "on");
        if (c.o.bool("symlinks", true)) s.d("disable_symlinks", "if_not_owner");
        s.d("autoindex", "off");
        if (c.o.bool("traversal", true)) s.sub("if", ["($bad_uri)"], "i", (i) => i.d("return", 400));
        if (c.o.bool("methods", true)) s.sub("if", ["($request_method", "!~", "^(GET|HEAD|POST)$)"], "i", (i) => i.d("return", 405));
        if (c.o.bool("dotfiles", true)) denyHidden(s);
        if (c.o.bool("extensions", true))
          s.sub(
            "location",
            ["~*", "\\.(?:bak|old|orig|save|swp|tmp|sql|sqlite|db|log|ini|conf|cfg|env|yml|yaml|toml|lock|git|svn|DS_Store)$|~$"],
            "l",
            (l) => {
              l.d("deny", "all");
              l.d("access_log", "off");
              l.d("log_not_found", "off");
            },
          );
        if (c.o.bool("uploads")) {
          const up = pathOpt(c, "uploadsPath", "/uploads/").replace(/\/?$/, "/");
          s.sub("location", ["~*", `^${up}.*\\.(?:php\\d?|phtml|phar|pl|py|cgi|sh)$`], "l", (l) => l.d("deny", "all"));
        }
        mainLocation(c, s);
      },
    });
    return emitConfig(c, nodes, "path-traversal.conf");
  },
});

// ------------------------------------------------------------------------------------------------ hotlink protection
genTool({
  slug: "nginx-hotlink-protection-generator",
  name: "Hotlink Protection Generator",
  group: G,
  basic: ["domain", "allowed", "extensions"],
  options: [
    txt("domain", "Your domain(s)", "example.com www.example.com"),
    area("allowed", "Other sites allowed to embed your files", "*.google.com\n*.bing.com\n*.facebook.com", { required: false, rows: 3 }),
    txt("extensions", "File types", "jpg|jpeg|png|gif|webp|avif|svg|mp4|webm|pdf"),
    bool("allowNone", "Allow requests without a Referer (direct visits, privacy tools)", true),
    bool("allowBlocked", "Allow requests with a stripped Referer", true),
    sel("action", "For hotlinked requests", "403", [
      ["403", "403 Forbidden"],
      ["404", "404 Not Found"],
      ["444", "444 Close connection"],
      ["image", "Serve a replacement image"],
    ]),
    txt("replacement", "Replacement image", "/images/hotlink.png"),
    txt("root", "Document root", "/var/www/html"),
    bool("cache", "Cache allowed files for 30 days", true),
  ],
  run(c) {
    const ext = safeArg(c.o.str("extensions", "jpg|png") ?? "", "File types");
    if (!/^[A-Za-z0-9|]+$/.test(ext)) fail("File types may contain letters, digits and | only.");
    const names = domainOpt(c).split(/\s+/);
    const allowed = lines(c.o.str("allowed", "")).map((a) => (/^[A-Za-z0-9*.-]+$/.test(a) ? a : fail(`"${a}" is not a valid host name.`)));
    const action = c.o.str("action", "403");
    const nodes = scaffold(c, {
      domain: names.join(" "),
      server(s) {
        s.d("root", pathOpt(c, "root", "/var/www/html"));
        s.sub("location", ["~*", `\\.(?:${ext})$`], "l", (l) => {
          l.d(
            "valid_referers",
            ...([
              c.o.bool("allowNone", true) ? "none" : false,
              c.o.bool("allowBlocked", true) ? "blocked" : false,
              "server_names",
              ...allowed,
            ] as (string | false)[]),
          );
          l.sub("if", ["($invalid_referer)"], "i", (i) => {
            if (action === "image") i.d("rewrite", "^", pathOpt(c, "replacement", "/images/hotlink.png"), "break");
            else i.d("return", Number(action));
          });
          if (c.o.bool("cache", true)) {
            l.d("expires", "30d");
            l.d("access_log", "off");
          }
          l.d("try_files", "$uri", "=404");
        });
        s.sub("location", ["/"], "l", (l) => l.d("try_files", "$uri", "$uri/", "=404"));
      },
    });
    return emitConfig(c, nodes, "hotlink.conf");
  },
});

// ------------------------------------------------------------------------------------------------ request size limit
genTool({
  slug: "nginx-request-size-limit-generator",
  name: "Request Size Limit Generator",
  group: G,
  basic: ["maxBody", "uploadPath", "uploadMax"],
  options: [
    txt("domain", "Domain", "example.com"),
    txt("maxBody", "Default max request body", "1m"),
    txt("uploadPath", "Upload location (empty = none)", "/upload/"),
    txt("uploadMax", "Max body for uploads", "100m"),
    txt("bodyBuffer", "client_body_buffer_size", "16k"),
    txt("headerBuffer", "client_header_buffer_size", "1k"),
    txt("largeHeaders", "large_client_header_buffers", "4 8k"),
    txt("bodyTimeout", "client_body_timeout", "30s"),
    txt("headerTimeout", "client_header_timeout", "30s"),
    bool("jsonError", "JSON answer for 413 Payload Too Large", true),
    bool("streamUploads", "Stream uploads to the backend (proxy_request_buffering off)", false),
    BACKEND,
  ],
  run(c) {
    const size = (name: string, def: string) => {
      const v = (c.o.str(name, def) ?? def).trim();
      if (!/^\d+[kKmMgG]?$/.test(v)) fail(`${name}: "${v}" must be a size such as 512k, 10m or 1g.`);
      return v;
    };
    const up = (c.o.str("uploadPath", "") ?? "").trim();
    const nodes = scaffold(c, {
      domain: domainOpt(c),
      server(s) {
        s.d("client_max_body_size", size("maxBody", "1m"));
        s.d("client_body_buffer_size", size("bodyBuffer", "16k"));
        s.d("client_header_buffer_size", size("headerBuffer", "1k"));
        const lh = (c.o.str("largeHeaders", "4 8k") ?? "4 8k").trim().split(/\s+/);
        if (lh.length !== 2) fail("large_client_header_buffers needs two values, for example 4 8k.");
        s.d("large_client_header_buffers", ...lh);
        s.d("client_body_timeout", c.o.str("bodyTimeout", "30s") ?? "30s");
        s.d("client_header_timeout", c.o.str("headerTimeout", "30s") ?? "30s");
        if (c.o.bool("jsonError", true)) {
          s.d("error_page", 413, "@too_large");
          s.sub("location", ["@too_large"], "l", (l) => {
            l.d("default_type", "application/json");
            l.d("return", 413, '\'{"error":"payload_too_large"}\'');
          });
        }
        if (up) {
          s.sub("location", [pathOpt(c, "uploadPath", "/upload/")], "l", (l) => {
            l.d("client_max_body_size", size("uploadMax", "100m"));
            const backend = (c.o.str("backend", "") ?? "").trim();
            if (backend) {
              proxyBody(l, { pass: backend, requestBuffering: c.o.bool("streamUploads") ? false : undefined });
            } else l.d("root", "/var/www/html");
          });
        }
        mainLocation(c, s);
      },
    });
    return emitConfig(c, nodes, "request-size.conf");
  },
});

// ------------------------------------------------------------------------------------------------ server version hiding
genTool({
  slug: "nginx-server-version-hiding-generator",
  name: "Server Version Hiding Generator",
  group: G,
  modules: ["headers_more"],
  basic: ["serverTokens", "hideBackend"],
  options: [
    txt("domain", "Domain", "example.com"),
    sel("serverTokens", "server_tokens", "off", [
      ["off", "off (hide the version number)"],
      ["build", "build (show the build name instead)"],
    ]),
    bool("hideBackend", "Hide backend headers (X-Powered-By, Server, X-AspNet-Version)", true),
    bool("customErrors", "Custom error pages (no nginx banner)", true),
    txt("fakeServer", "Replace the Server header with (needs headers-more)", ""),
    bool("hideVia", "Hide Via and X-Runtime headers", false),
    BACKEND,
  ],
  run(c) {
    const fake = safeArg((c.o.str("fakeServer", "") ?? "").trim(), "Server name");
    const nodes = scaffold(c, {
      domain: domainOpt(c),
      http(h) {
        h.d("server_tokens", c.o.str("serverTokens", "off") ?? "off");
      },
      server(s) {
        if (fake) {
          if (s.g.hasModule("headers_more")) s.d("more_set_headers", `"Server: ${fake.replace(/"/g, "")}"`);
          else s.g.note("more_set_headers", "module", "Replacing the Server header needs the headers-more module; it was left out.");
        } else hideServerHeader(s);
        if (c.o.bool("customErrors", true)) {
          s.d("error_page", 400, 401, 403, 404, "/error.html");
          s.d("error_page", 500, 502, 503, 504, "/error.html");
          s.sub("location", ["=", "/error.html"], "l", (l) => {
            l.d("root", "/var/www/errors");
            l.d("internal");
          });
        }
        s.sub("location", ["/"], "l", (l) => {
          const backend = (c.o.str("backend", "") ?? "").trim();
          if (backend) {
            proxyBody(l, { pass: backend });
            if (c.o.bool("hideBackend", true))
              for (const hd of ["X-Powered-By", "Server", "X-AspNet-Version", "X-AspNetMvc-Version"]) l.d("proxy_hide_header", hd);
            if (c.o.bool("hideVia")) for (const hd of ["Via", "X-Runtime"]) l.d("proxy_hide_header", hd);
          } else {
            l.d("root", "/var/www/html");
            l.d("try_files", "$uri", "$uri/", "=404");
          }
        });
        s.sub("location", ["~", "\\.php$"], "l", (l) => {
          l.d("fastcgi_pass", "unix:/run/php/php8.3-fpm.sock");
          l.d("include", "fastcgi_params");
          if (c.o.bool("hideBackend", true)) {
            l.d("fastcgi_hide_header", "X-Powered-By");
          }
        });
      },
    });
    return emitConfig(c, nodes, "hide-version.conf");
  },
});

// ------------------------------------------------------------------------------------------------ hardening
genTool({
  slug: "nginx-security-hardening-generator",
  name: "Security Hardening Generator",
  group: G,
  modules: ["headers_more"],
  basic: ["level", "domain"],
  options: [
    txt("domain", "Domain name(s)", "example.com www.example.com"),
    sel("level", "Hardening level", "strict", [
      ["basic", "Basic (safe for any site)"],
      ["strict", "Strict (recommended)"],
      ["paranoid", "Paranoid (may break old clients and embeds)"],
    ]),
    ...TLS_OPTIONS.map((o) => (o.name === "tls" ? { ...o, default: true } : o)),
    bool("rateLimit", "Rate limiting (20 requests/s per IP)", true),
    bool("catchAll", "Drop requests for unknown hosts (default server)", true),
    BACKEND,
  ],
  examples: [{ label: "Paranoid", options: { level: "paranoid" } }],
  run(c) {
    const level = c.o.choice("level", ["basic", "strict", "paranoid"] as const, "strict");
    const strict = level !== "basic";
    const para = level === "paranoid";
    const tlsBase = tlsFromOptions(c);
    // securityHeaders() below emits the single HSTS header (with preload when paranoid), so the TLS scaffold must not add a second one.
    const tls = tlsBase ? { ...tlsBase, hsts: false } : undefined;
    const nodes = scaffold(c, {
      domain: domainOpt(c),
      tls: tls && { ...tls, profile: para ? "modern" : "intermediate", ocsp: strict },
      http(h) {
        h.d("server_tokens", "off");
        h.d("client_max_body_size", para ? "2m" : "10m");
        h.d("client_body_timeout", "12s");
        h.d("client_header_timeout", "12s");
        h.d("send_timeout", "10s");
        h.d("keepalive_timeout", "15s");
        h.d("reset_timedout_connection", "on");
        if (strict) {
          h.d("large_client_header_buffers", 4, "8k");
          h.d("client_body_buffer_size", "16k");
        }
        if (c.o.bool("rateLimit", true)) limitReqZone(h, { name: "perip", rate: "20r/s" });
        if (strict) limitConnZone(h, { name: "connip", size: "10m" });
        if (c.o.bool("catchAll", true) && tls && !h.g.v("1.19.4"))
          h.g.note(
            "ssl_reject_handshake",
            "version",
            "Left out the catch-all HTTPS server: rejecting unknown TLS names needs nginx 1.19.4 or newer.",
          );
        if (c.o.bool("catchAll", true) && tls && h.g.v("1.19.4"))
          h.sub("server", [], "s", (s) => {
            s.d("listen", 443, "ssl", "default_server");
            s.d("ssl_reject_handshake", "on");
          });
        if (c.o.bool("catchAll", true))
          h.sub("server", [], "s", (s) => {
            s.d("listen", 80, "default_server");
            s.d("server_name", "_");
            s.d("return", 444);
          });
        h.sub("map", ["$request_method", "$bad_method"], "free", (m) => {
          m.entry("default", 1);
          m.entry("GET", 0);
          m.entry("HEAD", 0);
          m.entry("POST", 0);
          if (!para) {
            m.entry("PUT", 0);
            m.entry("PATCH", 0);
            m.entry("DELETE", 0);
            m.entry("OPTIONS", 0);
          }
        });
      },
      server(s) {
        securityHeaders(s, {
          ...DEFAULT_SEC_HEADERS,
          xFrame: para ? "DENY" : "SAMEORIGIN",
          csp: strict
            ? para
              ? "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; font-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'"
              : "default-src 'self'; frame-ancestors 'self'; base-uri 'self'; form-action 'self'"
            : undefined,
          coop: para ? "same-origin" : undefined,
          corp: para ? "same-origin" : undefined,
          hsts: tls ? { maxAge: 63072000, subdomains: true, preload: para } : false,
        });
        s.sub("if", ["($bad_method)"], "i", (i) => i.d("return", 405));
        if (c.o.bool("rateLimit", true)) s.d("limit_req", "zone=perip", "burst=40", "nodelay");
        if (strict) s.d("limit_conn", "connip", 30);
        s.d("autoindex", "off");
        if (strict) {
          s.d("merge_slashes", "on");
          s.d("disable_symlinks", "if_not_owner");
        }
        denyHidden(s);
        s.sub("location", ["~*", "\\.(?:bak|old|orig|sql|log|ini|conf|env|yml|lock|swp)$|~$"], "l", (l) => l.d("deny", "all"));
        hideServerHeader(s);
        mainLocation(c, s);
      },
    });
    return emitConfig(c, nodes, "hardening.conf");
  },
});

// ------------------------------------------------------------------------------------------------ mutual TLS
genTool({
  slug: "nginx-mutual-tls-config-generator",
  name: "Mutual TLS Config Generator",
  group: G,
  basic: ["domain", "caPath", "verify"],
  options: [
    txt("domain", "Domain", "mtls.example.com"),
    txt("certPath", "Server certificate", "/etc/nginx/ssl/server.crt"),
    txt("keyPath", "Server private key", "/etc/nginx/ssl/server.key"),
    txt("caPath", "CA that signs client certificates", "/etc/nginx/ssl/client-ca.crt"),
    sel("verify", "Client certificate", "on", [
      ["on", "Required (reject without a valid certificate)"],
      ["optional", "Optional (decide per location)"],
      ["optional_no_ca", "Optional, do not verify the CA (application checks)"],
    ]),
    num("depth", "Verification depth", 2, 1, 10),
    txt("crlPath", "Certificate revocation list (empty = none)", ""),
    bool("ocsp", "Check client certificates with OCSP", false),
    bool("passHeaders", "Pass client certificate details to the backend", true),
    txt("protectedPath", "Path that always needs a certificate (optional mode)", "/secure/"),
    bool("http2", "HTTP/2", true),
    BACKEND,
  ],
  examples: [{ label: "Optional with a protected path", options: { verify: "optional", protectedPath: "/api/" } }],
  run(c) {
    const verify = c.o.str("verify", "on") ?? "on";
    const crl = (c.o.str("crlPath", "") ?? "").trim();
    const protectedPath = (c.o.str("protectedPath", "") ?? "").trim();
    const nodes = scaffold(c, {
      domain: domainOpt(c),
      tls: {
        cert: pathOpt(c, "certPath", ""),
        key: pathOpt(c, "keyPath", ""),
        http2: c.o.bool("http2", true),
        hsts: true,
        redirectHttp: false,
        profile: "intermediate",
      },
      server(s) {
        s.d("ssl_client_certificate", pathOpt(c, "caPath", ""));
        s.d("ssl_verify_client", verify);
        s.d("ssl_verify_depth", intOpt(c, "depth", 2, 1, 10));
        if (crl) s.d("ssl_crl", safeArg(crl, "CRL"));
        if (c.o.bool("ocsp")) {
          s.d("ssl_ocsp", "on");
          s.d("resolver", "1.1.1.1", "valid=300s");
        }
        s.d("error_page", 495, 496, 497, "/cert-error");
        s.sub("location", ["=", "/cert-error"], "l", (l) => {
          l.d("internal");
          l.d("default_type", "text/plain");
          l.d("return", 403, '"A valid client certificate is required.\\n"');
        });
        const passthrough = (l: Block) => {
          const backend = (c.o.str("backend", "") ?? "").trim();
          if (backend) {
            const extra: [string, string][] = c.o.bool("passHeaders", true)
              ? [
                  ["X-SSL-Client-Verify", "$ssl_client_verify"],
                  ["X-SSL-Client-DN", "$ssl_client_s_dn"],
                  ["X-SSL-Client-Issuer", "$ssl_client_i_dn"],
                  ["X-SSL-Client-Serial", "$ssl_client_serial"],
                  ["X-SSL-Client-Fingerprint", "$ssl_client_fingerprint"],
                ]
              : [];
            proxyBody(l, { pass: backend, extraHeaders: extra });
          } else {
            l.d("root", "/var/www/html");
            l.d("try_files", "$uri", "$uri/", "=404");
          }
        };
        if (verify !== "on" && protectedPath) {
          s.sub("location", [safeArg(protectedPath, "Protected path")], "l", (l) => {
            l.sub("if", ["($ssl_client_verify", "!=", "SUCCESS)"], "i", (i) => i.d("return", 496));
            passthrough(l);
          });
        }
        s.sub("location", ["/"], "l", passthrough);
      },
    });
    return emitConfig(c, nodes, "mutual-tls.conf");
  },
});

// ------------------------------------------------------------------------------------------------ security config analyzer
defineTool({
  slug: "nginx-security-config-analyzer",
  name: "Security Config Analyzer",
  group: G,
  inputLanguage: "nginx",
  outputLanguage: "text",
  basic: ["reportFormat"],
  options: [
    area(
      "config",
      "nginx.conf",
      "http {\n  server {\n    listen 443 ssl;\n    server_name example.com;\n    ssl_certificate /etc/ssl/a.pem;\n    ssl_certificate_key /etc/ssl/a.key;\n    ssl_protocols TLSv1 TLSv1.1 TLSv1.2;\n    autoindex on;\n    location /files { alias /srv/files/; }\n  }\n}",
      { required: true, rows: 14 },
    ),
    REPORT_FORMATS,
    ...targetOptions(),
  ],
  run(c) {
    const src = textIn(c.o, "config", true, 1_000_000, "an nginx configuration");
    const a = analyze(src, c.t, ["security"]);
    const fmt = c.o.choice("reportFormat", ["text", "markdown", "json", "csv"] as const, "text");
    return new TextOut(
      analysisReport(a, fmt),
      `nginx-security-analysis.${fmt === "markdown" ? "md" : fmt === "text" ? "txt" : fmt}`,
      "text/plain",
      { score: a.score, grade: a.grade, security: a.summary.security, findings: a.findings },
    );
  },
});
