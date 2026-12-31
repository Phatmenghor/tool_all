/* HTTP diagnostics: availability, headers, response, redirects and protocol. Public mode calls the scanner API, local mode parses pasted curl output. */
import { DEPRECATED_HEADERS, HEADER_INFO, statusInfo } from "./knowledge";
import { add, finish, newReport } from "../analyze/report-model";
import { defineScanTool } from "../scan";
import { bool, num, sel } from "../tools/common";
import { httpCommands, shellQuote } from "./commands";
import { collectHttp, type HttpEvidence } from "./evidence";
import { netOpts, readNet } from "./kit";

export const SAMPLE_CURL_I = `HTTP/1.1 301 Moved Permanently
Server: nginx/1.18.0
Date: Tue, 23 Dec 2026 02:10:11 GMT
Content-Type: text/html
Content-Length: 169
Connection: keep-alive
Location: https://www.example.com/

HTTP/2 200
server: nginx/1.18.0
content-type: text/html; charset=UTF-8
cache-control: max-age=0
etag: "6580a1b2-1f4"
alt-svc: h3=":443"; ma=86400
`;

/** curl -w key=value timing line: code=200 dns=0.012 connect=0.030 tls=0.061 ttfb=0.105 total=0.160 */
export function parseCurlTiming(text: string): {
  code: number | null;
  dnsMs: number | null;
  connectMs: number | null;
  tlsMs: number | null;
  ttfbMs: number | null;
  totalMs: number | null;
} | null {
  const m = /code=(\d{3})\s+dns=([\d.]+)\s+connect=([\d.]+)\s+tls=([\d.]+)\s+ttfb=([\d.]+)\s+total=([\d.]+)/.exec(text);
  if (!m) return null;
  const ms = (s: string) => Math.round(Number(s) * 1000);
  return { code: Number(m[1]), dnsMs: ms(m[2]!), connectMs: ms(m[3]!), tlsMs: ms(m[4]!), ttfbMs: ms(m[5]!), totalMs: ms(m[6]!) };
}

const title = (t: string) => t;

function baseRows(ev: HttpEvidence): [string, string | number | null][] {
  return [
    ["Final URL", ev.finalUrl],
    ["Status", ev.status ? `${ev.status} ${ev.statusText ?? statusInfo(ev.status)[0]}` : null],
    ["Protocol", ev.protocol],
    ["Remote address", ev.remoteAddress],
    ["TLS protocol", ev.tlsProtocol],
    ["HTTP/2", ev.http2 === null ? null : ev.http2 ? "yes" : "no"],
    ["HTTP/3 advertised", ev.http3Advertised ? "yes" : "no"],
  ];
}

// ------------------------------------------------------------------------------------------------ availability
defineScanTool({
  slug: "nginx-website-availability-checker",
  name: "Website Availability Checker",
  group: "Testing & Diagnostics",
  kind: "checker",
  options: [
    ...netOpts(
      `${SAMPLE_CURL_I}\ncode=200 dns=0.012 connect=0.030 tls=0.061 ttfb=0.105 total=0.160`,
      "curl -I output, optionally with the timing line (local mode)",
    ),
    num("slowMs", "Slow response above (ms)", 1500, 100, 30000),
    num("expectStatus", "Expected final status", 200, 100, 599),
  ],
  inline: ["mode", "target"],
  async run(input) {
    const n = readNet(input);
    const slow = n.o.int("slowMs", 1500, 100, 30000) ?? 1500;
    const expect = n.o.int("expectStatus", 200, 100, 599) ?? 200;
    const t = title("Website availability");
    const c = await collectHttp({
      mode: n.mode,
      target: n.target,
      pasted: n.pasted,
      title: t,
      commands: httpCommands(n.target),
      method: "GET",
    });
    if (c.stop) return c.stop;
    const ev = c.ev;
    const r = newReport(t, ev.mode);
    const timing = ev.mode === "local" ? parseCurlTiming(n.pasted) : null;
    const total = ev.totalMs ?? timing?.totalMs ?? null;
    const ttfb = ev.timing?.ttfbMs ?? timing?.ttfbMs ?? null;
    if (ev.status === null)
      add(r, {
        id: "NO_STATUS",
        severity: "high",
        title: "No status line found",
        detail: "Only headers were pasted, so the status cannot be judged.",
        fix: "Include the HTTP/ status line (curl -I does).",
      });
    else if (ev.status === expect)
      add(r, { id: "UP", severity: "pass", title: `Site is up (${ev.status})`, detail: statusInfo(ev.status)[1] });
    else if (ev.status >= 500)
      add(r, {
        id: "DOWN_5XX",
        severity: "critical",
        title: `Server error ${ev.status}`,
        detail: statusInfo(ev.status)[1],
        fix: "Read the nginx error log (/var/log/nginx/error.log) and the upstream application log.",
      });
    else if (ev.status >= 400)
      add(r, {
        id: "CLIENT_4XX",
        severity: "high",
        title: `The page answers ${ev.status} ${statusInfo(ev.status)[0]}`,
        detail: statusInfo(ev.status)[1],
        fix: "Check the URL, location blocks, root/alias paths and access rules.",
      });
    else
      add(r, {
        id: "STATUS_UNEXPECTED",
        severity: "medium",
        title: `Status ${ev.status}, expected ${expect}`,
        detail: statusInfo(ev.status)[1],
        fix: "Change the expected status or fix the redirect.",
      });
    if (total !== null) {
      if (total > slow)
        add(r, {
          id: "SLOW",
          severity: "medium",
          title: `Slow: ${total} ms total`,
          detail: `Slower than your ${slow} ms limit. High first-byte time usually points to the upstream or an unoptimized backend.`,
          fix: "Enable proxy_cache or fastcgi_cache, check upstream timings with $upstream_response_time in the access log.",
        });
      else add(r, { id: "FAST", severity: "pass", title: `Response time ${total} ms`, detail: "Within your limit." });
    } else if (ev.mode === "local")
      r.notes.push(
        "Add -w 'code=%{http_code} dns=%{time_namelookup} connect=%{time_connect} tls=%{time_appconnect} ttfb=%{time_starttransfer} total=%{time_total}' to curl to include timings.",
      );
    if (ev.hops.length > 3)
      add(r, {
        id: "MANY_REDIRECTS",
        severity: "low",
        title: `${ev.hops.length - 1} redirects before the final page`,
        detail: "Each redirect adds a round trip.",
        fix: "Point links and canonical URLs directly at the final address.",
      });
    r.summary = {
      up: ev.status !== null && ev.status < 400,
      status: ev.status,
      responseMs: total,
      ttfbMs: ttfb,
      redirects: Math.max(0, ev.hops.length - 1),
      remoteAddress: ev.remoteAddress,
    };
    const tm = ev.timing;
    r.charts.push({
      title: "Time spent (ms)",
      unit: "ms",
      items: [
        ["DNS", tm?.dnsMs ?? timing?.dnsMs],
        ["Connect", tm?.connectMs ?? timing?.connectMs],
        ["TLS", tm?.tlsMs ?? timing?.tlsMs],
        ["First byte", tm?.ttfbMs ?? timing?.ttfbMs],
        ["Total", total],
      ]
        .filter((x): x is [string, number] => typeof x[1] === "number")
        .map(([label, value]) => ({ label, value })),
    });
    r.tables.push({ title: "Response", columns: ["Field", "Value"], rows: baseRows(ev) as (string | number | null)[][] });
    r.notes.push(...ev.notes);
    return finish(r, "The website is available", "The website has availability problems");
  },
});

// ------------------------------------------------------------------------------------------------ header checker
defineScanTool({
  slug: "nginx-http-header-checker",
  name: "HTTP Header Checker",
  group: "Testing & Diagnostics",
  kind: "checker",
  options: [
    ...netOpts(SAMPLE_CURL_I),
    sel("method", "Request method", "HEAD", [
      ["HEAD", "HEAD (headers only)"],
      ["GET", "GET"],
    ]),
  ],
  inline: ["mode", "target"],
  async run(input) {
    const n = readNet(input);
    const t = title("HTTP headers");
    const method = n.o.choice("method", ["HEAD", "GET"] as const, "HEAD");
    const c = await collectHttp({ mode: n.mode, target: n.target, pasted: n.pasted, title: t, commands: httpCommands(n.target), method });
    if (c.stop) return c.stop;
    const ev = c.ev;
    const r = newReport(t, ev.mode);
    const seen = new Map<string, number>();
    for (const h of ev.headers.list) seen.set(h.name.toLowerCase(), (seen.get(h.name.toLowerCase()) ?? 0) + 1);
    r.tables.push({
      title: "Response headers",
      columns: ["Header", "Value", "Meaning"],
      rows: ev.headers.list.map((h) => [
        h.name,
        h.value.length > 300 ? `${h.value.slice(0, 300)}...` : h.value,
        DEPRECATED_HEADERS[h.name.toLowerCase()] ?? HEADER_INFO[h.name.toLowerCase()] ?? "",
      ]),
    });
    for (const [name, count] of seen) {
      if (count > 1 && !["set-cookie", "link", "www-authenticate", "vary", "via", "warning"].includes(name))
        add(r, {
          id: "HDR_DUPLICATE",
          severity: "low",
          title: `${name} is sent ${count} times`,
          detail: "Duplicate headers are often a double add_header (nginx and the application both set it).",
          fix: "Remove one source: proxy_hide_header before add_header, or fix the app.",
        });
      if (DEPRECATED_HEADERS[name])
        add(r, {
          id: "HDR_DEPRECATED",
          severity: "info",
          title: `${name} is obsolete`,
          detail: DEPRECATED_HEADERS[name]!,
          fix: "Remove it.",
        });
    }
    for (const h of ev.headers.list) {
      if (/^[^\x21-\x7e]|[^\x21-\x7e]$/.test(h.name) || /\s/.test(h.name))
        add(r, {
          id: "HDR_BAD_NAME",
          severity: "medium",
          title: `Invalid header name "${h.name}"`,
          detail: "Header names may not contain spaces or control characters.",
          fix: "Fix the header name.",
        });
      if (/_/.test(h.name))
        add(r, {
          id: "HDR_UNDERSCORE",
          severity: "info",
          title: `${h.name} contains an underscore`,
          detail: "nginx drops request headers with underscores unless underscores_in_headers on; some proxies drop them in responses.",
          fix: "Use hyphens.",
        });
    }
    if (!ev.headers.has("content-type") && ev.status !== null && ev.status !== 204 && ev.status !== 304 && ev.requestMethod !== "HEAD")
      add(r, {
        id: "HDR_NO_CONTENT_TYPE",
        severity: "low",
        title: "No Content-Type header",
        detail: "Browsers will sniff the type, which is slower and less safe.",
        fix: "Set default_type and include mime.types.",
      });
    if (!ev.headers.has("date"))
      add(r, { id: "HDR_NO_DATE", severity: "info", title: "No Date header", detail: "Caches use Date to compute age." });
    const total = ev.headers.list.reduce((a, h) => a + h.name.length + h.value.length + 4, 0);
    if (total > 8192)
      add(r, {
        id: "HDR_BIG",
        severity: "medium",
        title: `Headers are ${total} bytes`,
        detail: "Very large headers can exceed proxy_buffer_size (4k/8k) and cause 502 'upstream sent too big header'.",
        fix: "Raise proxy_buffer_size or reduce cookies.",
      });
    if (!r.findings.length)
      add(r, { id: "HDR_OK", severity: "pass", title: "No header problem found", detail: `${ev.headers.list.length} headers inspected.` });
    r.summary = { ...Object.fromEntries(baseRows(ev).filter(([, v]) => v !== null)), headers: ev.headers.list.length, bytes: total };
    r.notes.push(...ev.notes);
    return finish(r, "Headers look fine", "Header problems found");
  },
});

// ------------------------------------------------------------------------------------------------ response checker
defineScanTool({
  slug: "nginx-http-response-checker",
  name: "HTTP Response Checker",
  group: "Testing & Diagnostics",
  kind: "checker",
  options: [...netOpts(SAMPLE_CURL_I), bool("includeBody", "Show the first 1 KB of the body (public mode)", true)],
  inline: ["mode", "target"],
  async run(input) {
    const n = readNet(input);
    const t = title("HTTP response");
    const c = await collectHttp({
      mode: n.mode,
      target: n.target,
      pasted: n.pasted,
      title: t,
      commands: httpCommands(n.target),
      method: "GET",
      includeBody: n.o.bool("includeBody", true),
    });
    if (c.stop) return c.stop;
    const ev = c.ev;
    const r = newReport(t, ev.mode);
    if (ev.status !== null) {
      const [name, meaning] = statusInfo(ev.status);
      const sev = ev.status >= 500 ? "critical" : ev.status >= 400 ? "high" : ev.status >= 300 ? "info" : "pass";
      add(r, {
        id: `STATUS_${ev.status}`,
        severity: sev,
        title: `${ev.status} ${name}`,
        detail: meaning,
        ...(sev === "critical" || sev === "high"
          ? { fix: ev.status >= 500 ? "Check error.log and the upstream service." : "Check the URL, permissions and nginx location rules." }
          : {}),
      });
    }
    const ct = ev.headers.get("content-type");
    if (!ct && ev.status !== 204 && ev.status !== 304)
      add(r, {
        id: "NO_CONTENT_TYPE",
        severity: "low",
        title: "No Content-Type",
        detail: "Clients must guess the type.",
        fix: "include mime.types; default_type application/octet-stream;",
      });
    if (ct && /^text\/(html|css|plain)/i.test(ct) && !/charset=/i.test(ct))
      add(r, {
        id: "NO_CHARSET",
        severity: "low",
        title: "Text response without charset",
        detail: "Browsers may guess the encoding wrongly.",
        fix: "charset utf-8;",
      });
    const cl = ev.headers.get("content-length");
    if (cl && ev.bodyBytes !== null && ev.headers.get("content-encoding") === null && ev.bodyBytes !== Number(cl) && !ev.bodySample?.length)
      add(r, {
        id: "LENGTH_MISMATCH",
        severity: "low",
        title: "Content-Length differs from the bytes read",
        detail: `Header says ${cl}, the scanner counted ${ev.bodyBytes} (it stops reading at 1 MiB).`,
      });
    r.tables.push({
      title: "Response",
      columns: ["Field", "Value"],
      rows: [
        ...baseRows(ev),
        ["Content-Type", ct],
        ["Content-Length", cl],
        ["Content-Encoding", ev.headers.get("content-encoding")],
        ["Body bytes read", ev.bodyBytes],
        ["Server", ev.headers.get("server")],
      ] as (string | number | null)[][],
    });
    if (ev.hops.length > 1)
      r.tables.push({
        title: "Redirect chain",
        columns: ["#", "Status", "URL", "Location"],
        rows: ev.hops.map((h, i) => [i, h.status, h.url, h.location]),
      });
    if (ev.bodySample)
      r.tables.push({
        title: "Body sample (first bytes)",
        columns: ["Text"],
        rows: ev.bodySample
          .split("\n")
          .slice(0, 25)
          .map((l) => [l.slice(0, 200)]),
      });
    r.summary = Object.fromEntries(baseRows(ev).filter(([, v]) => v !== null));
    r.notes.push(...ev.notes);
    return finish(r, "The response is healthy", "The response has problems");
  },
});

// ------------------------------------------------------------------------------------------------ redirect checker
defineScanTool({
  slug: "nginx-http-redirect-checker",
  name: "Nginx HTTP Redirect Checker",
  group: "Testing & Diagnostics",
  kind: "checker",
  options: netOpts(SAMPLE_CURL_I, "curl -IL output (local mode)", "http://example.com/"),
  inline: ["mode", "target"],
  async run(input) {
    const n = readNet(input);
    const t = title("Redirect chain");
    const c = await collectHttp({
      mode: n.mode,
      target: n.target,
      pasted: n.pasted,
      title: t,
      commands: [
        {
          os: "Linux / macOS",
          label: "Follow redirects, headers only",
          command: `curl -sSIL ${shellQuote(n.target || "http://example.com/")}`,
        },
        ...httpCommands(n.target),
      ],
      method: "HEAD",
      follow: true,
    });
    if (c.stop) return c.stop;
    const ev = c.ev;
    const r = newReport(t, ev.mode);
    const hops = ev.hops;
    r.tables.push({
      title: "Chain",
      columns: ["#", "Status", "URL", "Location", "Note"],
      rows: hops.map((h, i) => [
        i + 1,
        h.status,
        h.url ?? "(not shown in curl output)",
        h.location,
        h.blocked ? "blocked" : (h.error ?? ""),
      ]),
    });
    const redirects = hops.filter((h) => h.status !== null && h.status >= 300 && h.status < 400);
    if (!redirects.length) add(r, { id: "NO_REDIRECT", severity: "pass", title: "No redirect", detail: "The URL answers directly." });
    if (redirects.length >= 2)
      add(r, {
        id: "REDIRECT_CHAIN",
        severity: redirects.length > 4 ? "high" : redirects.length >= 3 ? "medium" : "low",
        title: `${redirects.length} redirects in a row`,
        detail: "Every hop costs a round trip and crawlers stop after a few hops.",
        fix: "Redirect straight to the final URL (one hop): return 301 https://www.example.com$request_uri;",
      });
    const urls = hops.map((h) => h.url).filter((u): u is string => !!u);
    if (new Set(urls).size < urls.length)
      add(r, {
        id: "REDIRECT_LOOP",
        severity: "critical",
        title: "Redirect loop",
        detail: "The same URL appears twice in the chain, so the browser will show ERR_TOO_MANY_REDIRECTS.",
        fix: "Check proxy_set_header X-Forwarded-Proto, rewrite rules and app-level HTTPS redirects (a redirect behind a TLS-terminating proxy that does not know it is HTTPS).",
      });
    for (const h of redirects) {
      if (h.status === 302 || h.status === 307) {
        const target = h.location ?? "";
        const from = h.url ?? "";
        if (from.startsWith("http://") && target.startsWith("https://"))
          add(r, {
            id: "TEMP_HTTPS_REDIRECT",
            severity: "low",
            title: `HTTP to HTTPS uses a temporary ${h.status}`,
            detail: "A permanent redirect lets browsers and search engines remember the HTTPS address.",
            fix: "return 301 https://$host$request_uri;",
          });
      }
      if (h.location?.startsWith("http://") && (h.url ?? "").startsWith("https://"))
        add(r, {
          id: "HTTPS_DOWNGRADE",
          severity: "high",
          title: "Redirect from HTTPS back to HTTP",
          detail: "The connection is downgraded to an unencrypted one.",
          fix: "Redirect to https:// URLs only.",
        });
    }
    const first = hops[0];
    const last = hops[hops.length - 1];
    if (redirects.length && first?.url?.startsWith("http://") && !hops.some((h) => h.location?.startsWith("https://")))
      add(r, {
        id: "NO_HTTPS",
        severity: "medium",
        title: "The chain never reaches HTTPS",
        detail: "The site is served over plain HTTP.",
        fix: "server { listen 80; return 301 https://$host$request_uri; }",
      });
    if (last?.status !== null && last && last.status !== undefined && last.status >= 400)
      add(r, {
        id: "REDIRECT_DEAD_END",
        severity: "high",
        title: `The chain ends in ${last.status}`,
        detail: "The final URL is an error page.",
        fix: "Fix the redirect target.",
      });
    if (ev.mode === "public" && redirects.length === hops.length && hops.length > 0)
      add(r, {
        id: "REDIRECT_OPEN_END",
        severity: "medium",
        title: "The chain ended on a redirect",
        detail: "The scanner stopped following (limit 5 redirects).",
      });
    r.summary = { redirects: redirects.length, hops: hops.length, finalStatus: last?.status ?? null, finalUrl: ev.finalUrl };
    r.notes.push(...ev.notes);
    return finish(r, "Redirects are clean", "Redirect problems found");
  },
});

// ------------------------------------------------------------------------------------------------ protocol checker
defineScanTool({
  slug: "nginx-http-protocol-checker",
  name: "HTTP Protocol Checker",
  group: "Testing & Diagnostics",
  kind: "checker",
  options: netOpts(SAMPLE_CURL_I, "curl -I / curl -v output (local mode)"),
  inline: ["mode", "target"],
  async run(input) {
    const n = readNet(input);
    const t = title("HTTP protocol support");
    const c = await collectHttp({
      mode: n.mode,
      target: n.target,
      pasted: n.pasted,
      title: t,
      commands: httpCommands(n.target),
      method: "HEAD",
    });
    if (c.stop) return c.stop;
    const ev = c.ev;
    const r = newReport(t, ev.mode);
    const https = (ev.finalUrl ?? ev.url ?? "").startsWith("https:") || ev.mode === "local";
    if (https) {
      if (ev.http2 === true)
        add(r, { id: "H2_OK", severity: "pass", title: "HTTP/2 is supported", detail: "Multiplexing and header compression are active." });
      else if (ev.http2 === false)
        add(r, {
          id: "H2_OFF",
          severity: "medium",
          title: "HTTP/2 is not offered",
          detail: "Browsers fall back to HTTP/1.1: more connections, slower page loads.",
          fix: "nginx 1.25.1+: listen 443 ssl; http2 on;   older: listen 443 ssl http2;",
        });
      else
        add(r, {
          id: "H2_UNKNOWN",
          severity: "info",
          title: "HTTP/2 could not be determined",
          detail: "Use curl -v (shows the ALPN result) or the public mode.",
        });
    } else
      add(r, {
        id: "NOT_HTTPS",
        severity: "high",
        title: "Plain HTTP only",
        detail: "Browsers use HTTP/2 and HTTP/3 only over TLS.",
        fix: "Serve the site over HTTPS first.",
      });
    if (ev.http3Advertised)
      add(r, {
        id: "H3_ADVERTISED",
        severity: "pass",
        title: "HTTP/3 is advertised through Alt-Svc",
        detail: "Clients that support QUIC can switch to HTTP/3.",
        evidence: ev.altSvc ?? undefined,
      });
    else
      add(r, {
        id: "H3_OFF",
        severity: "info",
        title: "HTTP/3 is not advertised",
        detail: "No h3 token in Alt-Svc. HTTP/3 itself is not probed (it needs UDP/QUIC).",
        fix: "nginx 1.25+ with http_v3_module: listen 443 quic reuseport; add_header Alt-Svc 'h3=\":443\"; ma=86400'; and open UDP 443.",
      });
    if (ev.tlsProtocol && /TLSv1(\.[01])?$|SSLv/.test(ev.tlsProtocol))
      add(r, {
        id: "OLD_TLS",
        severity: "high",
        title: `Negotiated ${ev.tlsProtocol}`,
        detail: "Deprecated protocol versions are insecure.",
        fix: "ssl_protocols TLSv1.2 TLSv1.3;",
      });
    else if (ev.tlsProtocol)
      add(r, { id: "TLS_OK", severity: "pass", title: `Negotiated ${ev.tlsProtocol}`, detail: "A modern TLS version is in use." });
    r.tables.push({
      title: "Protocols",
      columns: ["Item", "Value"],
      rows: [
        ["Wire protocol of the response", ev.protocol],
        ["HTTP/2 (ALPN)", ev.http2 === null ? "unknown" : ev.http2 ? "yes" : "no"],
        ["HTTP/3 advertised", ev.http3Advertised ? `yes (${ev.altSvc})` : "no"],
        ["TLS", ev.tlsProtocol],
      ],
    });
    r.summary = { http2: ev.http2, http3Advertised: ev.http3Advertised, tls: ev.tlsProtocol };
    r.notes.push(
      "The public scanner speaks HTTP/1.1 on the wire; HTTP/2 support comes from a separate TLS ALPN probe. HTTP/3 is judged from Alt-Svc only.",
      ...ev.notes,
    );
    if (ev.mode === "local")
      r.commands = [
        {
          os: "Any",
          label: "Force HTTP/2 and show the result",
          command: "curl -sSIv --http2 https://example.com/ 2>&1 | grep -iE 'ALPN|^< HTTP'",
        },
        { os: "Any", label: "Try HTTP/3 (curl built with HTTP/3)", command: "curl -sSI --http3 https://example.com/" },
      ];
    return finish(r, "Modern protocols are enabled", "Protocol improvements available");
  },
});
