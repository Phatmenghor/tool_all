/* Header based diagnostics: nginx version, MIME type, compression, caching, CORS and the localhost header analyzer. */
import { scanHttp, ScanError } from "@/features/scanner";
import { ClientToolError } from "../../shared/report";
import { runHeaderRules } from "../analyze/security-headers";
import { HeaderSet, splitCommaList } from "../analyze/headers";
import { add, finish, newReport } from "../analyze/report-model";
import { defineScanTool } from "../scan";
import { sel, txt } from "../tools/common";
import { cacheCompressCommands, corsCommands, httpCommands } from "./commands";
import { collectHttp, normalizeTarget, outcomeText, type HttpEvidence } from "./evidence";
import { COMPRESSIBLE, LATEST_MAINLINE, LATEST_STABLE, MIME_BY_EXT, NGINX_LINES, advisoriesFor, cmpVer } from "./knowledge";
import { MODE_OPT, netOpts, pasteOpt, readNet, targetOpt } from "./kit";
import { SAMPLE_CURL_I } from "./http-tools";

// ------------------------------------------------------------------------------------------------ nginx version
/** Version string from a Server header, `nginx -v` output or a bare version. */
export function extractNginxVersion(text: string): { version: string | null; product: string | null; openresty: boolean } {
  const or = /openresty\/(\d+(?:\.\d+){1,3})/i.exec(text);
  if (or) return { version: null, product: `OpenResty ${or[1]}`, openresty: true };
  const m = /nginx(?: version:)?[/\s]+(?:nginx\/)?(\d+\.\d+(?:\.\d+)?)/i.exec(text) ?? /^\s*(\d+\.\d+(?:\.\d+)?)\s*$/.exec(text);
  return { version: m?.[1] ?? null, product: /nginx/i.test(text) ? "nginx" : null, openresty: false };
}

defineScanTool({
  slug: "nginx-version-checker",
  name: "Nginx Version Checker",
  group: "Testing & Diagnostics",
  kind: "checker",
  options: netOpts("nginx version: nginx/1.18.0 (Ubuntu)", "Server header, `nginx -v` output or a version number (local mode)"),
  inline: ["mode", "target"],
  sample: { label: "Old nginx 1.18.0", options: { mode: "local" } },
  async run(input) {
    const n = readNet(input);
    const title = "Nginx version";
    let text = n.pasted;
    let ev: HttpEvidence | null = null;
    if (n.mode === "public") {
      const c = await collectHttp({
        mode: "public",
        target: n.target,
        pasted: "",
        title,
        commands: httpCommands(n.target),
        method: "HEAD",
      });
      if (c.stop) return c.stop;
      ev = c.ev;
      text = [ev.headers.get("server"), ev.headers.get("x-powered-by")].filter(Boolean).join(" ");
    } else if (!text.trim()) throw new ClientToolError("MISSING_OPTION", "Paste the Server header, nginx -v output or a version first.");
    const r = newReport(title, n.mode);
    const found = extractNginxVersion(text);
    r.summary = {
      server: ev?.headers.get("server") ?? (text.split("\n")[0] ?? "").slice(0, 120),
      detected: found.version ?? found.product,
      latestStable: LATEST_STABLE,
      latestMainline: LATEST_MAINLINE,
    };
    if (found.openresty)
      add(r, {
        id: "OPENRESTY",
        severity: "info",
        title: `${found.product} detected`,
        detail: "OpenResty bundles its own nginx core; check its release notes for the matching nginx version.",
      });
    else if (!found.version) {
      if (found.product)
        add(r, {
          id: "VERSION_HIDDEN",
          severity: "pass",
          title: "nginx is running and the version is hidden",
          detail: "server_tokens off removes the version from the Server header. Use `nginx -v` on the server to check the real version.",
        });
      else
        add(r, {
          id: "NOT_NGINX",
          severity: "info",
          title: "No nginx version found",
          detail: ev
            ? `The Server header is "${ev.headers.get("server") ?? "(absent)"}". It may be hidden, rewritten or behind a CDN.`
            : "The text has no nginx version.",
        });
    } else {
      const v = found.version;
      const line = v.split(".").slice(0, 2).join(".");
      const known = NGINX_LINES.find((l) => l.line === line);
      add(r, {
        id: "VERSION_EXPOSED",
        severity: ev ? "low" : "info",
        title: `nginx ${v}`,
        detail: ev ? "The Server header reveals the exact version, which helps attackers pick exploits." : "Version read from your text.",
        ...(ev ? { fix: "server_tokens off;" } : {}),
      });
      if (!known && cmpVer(line, LATEST_MAINLINE) > 0)
        add(r, {
          id: "NEWER",
          severity: "info",
          title: `${v} is newer than the bundled table`,
          detail: `The table knows up to ${LATEST_MAINLINE}. Check nginx.org/en/CHANGES.`,
        });
      else if (known?.status === "eol")
        add(r, {
          id: "EOL",
          severity: "high",
          title: `nginx ${line} is end of life`,
          detail: `${known.note} Upstream publishes security fixes only for the newest stable (${LATEST_STABLE}) and mainline (${LATEST_MAINLINE}) lines. Distribution packages may still be patched: check your distro's changelog.`,
          fix: `Upgrade to ${LATEST_STABLE} (stable) from the official nginx.org repository, then nginx -t && systemctl reload nginx.`,
        });
      else if (known)
        add(r, { id: "SUPPORTED", severity: "pass", title: `nginx ${line} is a supported line (${known.kind})`, detail: known.note });
      if (known && known.status === "current") {
        const latestInLine = null as string | null;
        void latestInLine;
        if (v.split(".").length === 2)
          add(r, {
            id: "NO_PATCH",
            severity: "info",
            title: "No patch level in the version",
            detail: "Compare with the newest release of the line on nginx.org.",
          });
      }
      const adv = advisoriesFor(v);
      for (const a of adv) {
        const fixedIn =
          a.fixed.find((f) => cmpVer(f, v) > 0 && f.split(".").slice(0, 2).join(".") === line) ??
          a.fixed.find((f) => cmpVer(f, v) > 0) ??
          a.fixed[a.fixed.length - 1]!;
        add(r, {
          id: a.cve,
          severity: a.severity,
          title: `${a.cve}: ${a.title}`,
          detail: `Affects nginx ${a.from} to ${a.to}. Fixed in ${a.fixed.join(" / ")}. Some features (mp4, mail, HTTP/3, resolver) must be enabled for the bug to be reachable.`,
          fix: `Upgrade to ${fixedIn} or later, or backport-patched distro packages.`,
          evidence: `nginx ${v}`,
        });
      }
      if (!adv.length && known?.status === "current")
        add(r, {
          id: "NO_ADVISORY",
          severity: "pass",
          title: "No bundled advisory affects this version",
          detail: "The bundled list is not exhaustive.",
        });
      r.tables.push({
        title: "Release lines",
        columns: ["Line", "Kind", "Upstream support", "Note"],
        rows: NGINX_LINES.map((l) => [l.line, l.kind, l.status === "current" ? "supported" : "end of life", l.note]),
      });
    }
    r.notes.push(
      "The version table and advisories are bundled with this tool (reviewed 2026-12). Always confirm at https://nginx.org/en/security_advisories.html. Distribution builds backport fixes without changing the version number.",
      ...(ev?.notes ?? []),
    );
    if (n.mode === "local")
      r.commands = [
        { os: "Any", label: "On the server", command: "nginx -v   # or nginx -V for build options" },
        ...httpCommands("https://localhost/").slice(0, 1),
      ];
    return finish(r, "The nginx version is acceptable", "The nginx version needs attention");
  },
});

// ------------------------------------------------------------------------------------------------ mime type
defineScanTool({
  slug: "nginx-mime-type-checker",
  name: "MIME Type Checker",
  group: "Testing & Diagnostics",
  kind: "checker",
  options: netOpts(
    `HTTP/1.1 200 OK\nContent-Type: application/octet-stream\nX-Content-Type-Options: nosniff\n`,
    "curl -I output (local mode)",
    "https://example.com/static/app.js",
  ),
  inline: ["mode", "target"],
  async run(input) {
    const n = readNet(input);
    const title = "MIME type";
    const c = await collectHttp({
      mode: n.mode,
      target: n.target,
      pasted: n.pasted,
      title,
      commands: httpCommands(n.target),
      method: "HEAD",
    });
    if (c.stop) return c.stop;
    const ev = c.ev;
    const r = newReport(title, ev.mode);
    const ctRaw = ev.headers.get("content-type");
    const ct = ctRaw?.split(";")[0]!.trim().toLowerCase() ?? null;
    let path = "";
    try {
      path = new URL(ev.finalUrl ?? ev.url ?? n.target).pathname;
    } catch {
      path = n.target.split(/[?#]/)[0] ?? "";
    }
    const ext = /\.([a-z0-9]+)$/i.exec(path)?.[1]?.toLowerCase() ?? null;
    if (!ct)
      add(r, {
        id: "MIME_MISSING",
        severity: "medium",
        title: "No Content-Type header",
        detail: "Browsers have to sniff the type, which can run uploaded files as scripts.",
        fix: "include mime.types; default_type application/octet-stream;",
      });
    else {
      const expected = ext ? MIME_BY_EXT[ext] : undefined;
      if (expected && !expected.includes(ct))
        add(r, {
          id: "MIME_MISMATCH",
          severity: ct === "application/octet-stream" || ct === "text/plain" ? "high" : "medium",
          title: `.${ext} is served as ${ct}`,
          detail: `Expected ${expected.join(" or ")}. ${ct === "application/octet-stream" ? "The browser downloads the file or refuses to run it (scripts and styles with the wrong type are blocked when nosniff is set)." : "The wrong type can break rendering."}`,
          fix: `Make sure the http block has: include /etc/nginx/mime.types; default_type application/octet-stream; and add the extension: types { ${expected[0]} ${ext}; }`,
          evidence: `Content-Type: ${ctRaw}`,
        });
      else if (expected)
        add(r, { id: "MIME_OK", severity: "pass", title: `.${ext} is served as ${ct}`, detail: "The type matches the extension." });
      else if (!ext)
        add(r, {
          id: "MIME_NO_EXT",
          severity: "info",
          title: `Content-Type ${ct} (no file extension to compare)`,
          detail: "The URL has no known extension, so the type cannot be judged from it.",
        });
      else
        add(r, {
          id: "MIME_UNKNOWN_EXT",
          severity: "info",
          title: `.${ext} is not in the bundled table (served as ${ct})`,
          detail: "Check it against mime.types.",
        });
      if (/^text\/|\/(json|javascript|xml)$|\+(json|xml)$/.test(ct) && !/charset=/i.test(ctRaw ?? "") && ct !== "application/json")
        add(r, {
          id: "MIME_NO_CHARSET",
          severity: "low",
          title: "Text type without charset",
          detail: "Browsers may guess a wrong encoding (mojibake).",
          fix: "charset utf-8; charset_types text/css application/javascript text/xml;",
        });
      if (ct === "text/html" && ext && ext !== "html" && ext !== "htm" && ext !== "php")
        add(r, {
          id: "MIME_HTML_FALLBACK",
          severity: "medium",
          title: `A .${ext} request returns HTML`,
          detail: "Usually the SPA fallback (try_files ... /index.html) answered a missing file, hiding a 404.",
          fix: "Serve static assets with try_files $uri =404; before the SPA fallback.",
        });
    }
    const nosniff = (ev.headers.get("x-content-type-options") ?? "").toLowerCase() === "nosniff";
    if (!nosniff)
      add(r, {
        id: "MIME_NO_NOSNIFF",
        severity: "low",
        title: "X-Content-Type-Options: nosniff is missing",
        detail: "Without it a browser may override the declared type.",
        fix: 'add_header X-Content-Type-Options "nosniff" always;',
      });
    r.summary = { contentType: ctRaw, extension: ext, nosniff };
    r.notes.push(...ev.notes);
    return finish(r, "MIME types are correct", "MIME type problems found");
  },
});

// ------------------------------------------------------------------------------------------------ compression
defineScanTool({
  slug: "nginx-compression-checker",
  name: "Compression Checker",
  group: "Testing & Diagnostics",
  kind: "checker",
  options: netOpts(
    `HTTP/2 200\ncontent-type: text/html; charset=utf-8\ncontent-encoding: gzip\nvary: Accept-Encoding\ncontent-length: 5120\n`,
    "curl -I output made with Accept-Encoding: gzip, br (local mode)",
  ),
  inline: ["mode", "target"],
  async run(input) {
    const n = readNet(input);
    const title = "Compression";
    const r = newReport(title, n.mode);
    const rows: (string | number | null)[][] = [];
    let evs: { label: string; ev: HttpEvidence }[] = [];
    if (n.mode === "public") {
      const url = normalizeTarget(n.target);
      for (const [label, enc] of [
        ["identity", "identity"],
        ["gzip", "gzip"],
        ["br", "br"],
      ] as const) {
        try {
          const res = await scanHttp({
            url,
            method: "GET",
            followRedirects: true,
            headers: { "Accept-Encoding": enc, "User-Agent": "Mozilla/5.0 (compatible; ShadowtoolsScanner)" },
          });
          if (res.outcome !== "OK") {
            const c = await collectHttp({
              mode: "public",
              target: n.target,
              pasted: "",
              title,
              commands: cacheCompressCommands(n.target),
              method: "GET",
            });
            if (c.stop) return c.stop;
            add(r, {
              id: `SCAN_${res.outcome}`,
              severity: "high",
              title: `Scan outcome: ${res.outcome}`,
              detail: outcomeText(res.outcome),
            });
            break;
          }
          const hs = new HeaderSet(res.headers);
          evs.push({
            label,
            ev: {
              mode: "public",
              url,
              finalUrl: res.finalUrl,
              status: res.status,
              statusText: res.statusText,
              protocol: res.protocol,
              headers: hs,
              hops: [],
              timing: res.timing,
              totalMs: res.totalMs,
              remoteAddress: res.remoteAddress,
              tlsProtocol: res.tlsProtocol,
              http2: res.http2Supported,
              http3Advertised: res.http3Advertised,
              altSvc: res.altSvc,
              bodySample: null,
              bodyBytes: res.bodyBytes,
              requestHeaders: [],
              requestMethod: "GET",
              outcome: res.outcome,
              notes: [],
            },
          });
        } catch (e) {
          if (e instanceof ScanError && e.failure.code === "TARGET_NOT_ALLOWED") {
            const c = await collectHttp({ mode: "public", target: n.target, pasted: "", title, commands: cacheCompressCommands(n.target) });
            if (c.stop) return c.stop;
          }
          throw e instanceof ScanError ? new ClientToolError(e.failure.code, e.failure.message) : e;
        }
      }
    } else {
      const c = await collectHttp({ mode: "local", target: "", pasted: n.pasted, title, commands: [] });
      if (c.stop) return c.stop;
      evs = [{ label: "pasted", ev: c.ev }];
      r.commands = cacheCompressCommands("https://localhost/");
    }
    for (const { label, ev } of evs) {
      const enc = ev.headers.get("content-encoding") ?? "none";
      rows.push([label, ev.status, enc, ev.bodyBytes ?? ev.headers.get("content-length"), ev.headers.get("vary")]);
    }
    const first = evs[evs.length > 1 ? 1 : 0]?.ev;
    const ct = (first?.headers.get("content-type") ?? "").split(";")[0]!.trim();
    const compressible = COMPRESSIBLE.test(ct);
    if (n.mode === "public" && evs.length === 3) {
      const [id, gz, br] = evs.map((e) => e.ev);
      const size = (e: HttpEvidence | undefined) => e?.bodyBytes ?? null;
      const gzEnc = (gz!.headers.get("content-encoding") ?? "").toLowerCase();
      const brEnc = (br!.headers.get("content-encoding") ?? "").toLowerCase();
      if (compressible) {
        if (gzEnc === "gzip")
          add(r, {
            id: "GZIP_OK",
            severity: "pass",
            title: "gzip works",
            detail:
              size(id) && size(gz)
                ? `${size(id)} bytes -> ${size(gz)} bytes (${Math.round((1 - size(gz)! / size(id)!) * 100)}% smaller).`
                : "The server compresses with gzip.",
          });
        else if (brEnc === "br" || brEnc === "zstd")
          add(r, {
            id: "GZIP_VIA_BR",
            severity: "info",
            title: "gzip was not chosen, but a better encoding is offered",
            detail: `The server answers ${brEnc}.`,
          });
        else
          add(r, {
            id: "NO_COMPRESSION",
            severity: "high",
            title: `${ct} is not compressed`,
            detail: "Text assets compress by 60-80%. Without it every visitor downloads far more data.",
            fix: "gzip on; gzip_vary on; gzip_comp_level 5; gzip_min_length 256; gzip_types text/plain text/css application/json application/javascript image/svg+xml;",
          });
        if (brEnc === "br")
          add(r, {
            id: "BROTLI_OK",
            severity: "pass",
            title: "Brotli works",
            detail: size(br) && size(id) ? `${size(id)} bytes -> ${size(br)} bytes.` : "Brotli is offered.",
          });
        else
          add(r, {
            id: "NO_BROTLI",
            severity: "info",
            title: "Brotli is not offered",
            detail: "Brotli compresses 15-20% better than gzip; it needs the ngx_brotli module.",
            fix: "brotli on; brotli_comp_level 5; brotli_types text/css application/javascript application/json image/svg+xml;",
          });
        const vary = [gz, br].map((e) => e!.headers.get("vary") ?? "");
        if ((gzEnc || brEnc) && !vary.some((v) => /accept-encoding/i.test(v)))
          add(r, {
            id: "NO_VARY",
            severity: "medium",
            title: "Vary: Accept-Encoding is missing",
            detail: "Caches may serve a compressed body to a client that cannot decode it.",
            fix: "gzip_vary on;",
          });
      } else
        add(r, {
          id: "NOT_COMPRESSIBLE",
          severity: "info",
          title: `${ct || "This type"} is not worth compressing`,
          detail: "Images, video and archives are already compressed.",
        });
      if (size(id) !== null && size(id)! < 256 && compressible)
        add(r, {
          id: "TOO_SMALL",
          severity: "info",
          title: "The body is very small",
          detail: "Tiny responses are not compressed (gzip_min_length).",
        });
      r.charts.push({
        title: "Body size by encoding (bytes)",
        unit: "bytes",
        items: evs.map((e) => ({ label: e.label, value: e.ev.bodyBytes ?? 0 })),
      });
    } else if (first) {
      const enc = (first.headers.get("content-encoding") ?? "").toLowerCase();
      if (enc)
        add(r, { id: "ENCODED", severity: "pass", title: `Response is compressed (${enc})`, detail: "Content-Encoding is present." });
      else if (compressible)
        add(r, {
          id: "NOT_ENCODED",
          severity: "high",
          title: `${ct} came back uncompressed`,
          detail: "Make sure the request sent Accept-Encoding: gzip, br (curl does not by default; use --compressed or -H).",
          fix: "gzip on; gzip_types ...;",
        });
      if (enc && !/accept-encoding/i.test(first.headers.get("vary") ?? ""))
        add(r, {
          id: "NO_VARY",
          severity: "medium",
          title: "Vary: Accept-Encoding is missing",
          detail: "Shared caches need it.",
          fix: "gzip_vary on;",
        });
    }
    r.tables.push({ title: "Responses", columns: ["Request", "Status", "Content-Encoding", "Bytes", "Vary"], rows });
    r.summary = { contentType: ct || null, compressible };
    r.notes.push("The scanner reads at most 1 MiB, so sizes of larger responses are capped.", ...(evs[0]?.ev.notes ?? []));
    return finish(r, "Compression is configured well", "Compression can be improved");
  },
});

// ------------------------------------------------------------------------------------------------ cache headers
defineScanTool({
  slug: "nginx-cache-header-checker",
  name: "Cache Header Checker",
  group: "Testing & Diagnostics",
  kind: "checker",
  options: netOpts(
    `HTTP/2 200\ncontent-type: application/javascript\ncache-control: no-cache, max-age=31536000\netag: "abc"\nx-cache: MISS\n`,
    "curl -I output (local mode)",
    "https://example.com/static/app.js",
  ),
  inline: ["mode", "target"],
  async run(input) {
    const n = readNet(input);
    const title = "Cache headers";
    const c = await collectHttp({
      mode: n.mode,
      target: n.target,
      pasted: n.pasted,
      title,
      commands: httpCommands(n.target),
      method: "HEAD",
    });
    if (c.stop) return c.stop;
    const ev = c.ev;
    const h = ev.headers;
    const r = newReport(title, ev.mode);
    const cc = h.get("cache-control");
    const dirs = new Map<string, string>();
    for (const d of cc ? splitCommaList(cc) : []) {
      const [k, ...v] = d.split("=");
      dirs.set(k!.trim().toLowerCase(), v.join("=").replace(/"/g, "").trim());
    }
    const ct = (h.get("content-type") ?? "").split(";")[0]!.trim().toLowerCase();
    const isHtml = ct === "text/html";
    const isStatic = /^(image|font)\/|javascript|text\/css|wasm/.test(ct);
    const maxAge = dirs.has("max-age") ? Number(dirs.get("max-age")) : null;
    const sMax = dirs.has("s-maxage") ? Number(dirs.get("s-maxage")) : null;
    if (!cc && !h.has("expires"))
      add(r, {
        id: "CACHE_NONE",
        severity: isStatic ? "high" : "medium",
        title: "No caching headers",
        detail: "Browsers use heuristics (10% of the age) and CDNs may not cache at all.",
        fix: isStatic
          ? 'location ~* \\.(js|css|png|jpg|svg|woff2)$ { expires 1y; add_header Cache-Control "public, immutable"; }'
          : 'add_header Cache-Control "no-cache" always;  # revalidate with ETag',
      });
    if (dirs.has("no-store") && maxAge !== null && maxAge > 0)
      add(r, {
        id: "CACHE_CONFLICT",
        severity: "medium",
        title: "no-store together with max-age",
        detail: "no-store wins: nothing is cached, so max-age is dead weight.",
        fix: "Remove the contradicting directive.",
      });
    if (dirs.has("no-cache") && maxAge !== null && maxAge > 60)
      add(r, {
        id: "CACHE_NOCACHE_MAXAGE",
        severity: "medium",
        title: "no-cache with a long max-age",
        detail: "no-cache forces revalidation on every use, defeating the max-age.",
        fix: "Pick one: immutable long caching for hashed assets, or no-cache with an ETag for HTML.",
      });
    if (isStatic && maxAge !== null && maxAge < 86_400 && !dirs.has("no-store"))
      add(r, {
        id: "STATIC_SHORT",
        severity: "medium",
        title: `Static asset cached only ${maxAge}s`,
        detail: "Fingerprinted assets can be cached for a year.",
        fix: 'expires 1y; add_header Cache-Control "public, immutable";',
      });
    if (isStatic && maxAge !== null && maxAge >= 31_536_000 && !dirs.has("immutable"))
      add(r, {
        id: "STATIC_NO_IMMUTABLE",
        severity: "info",
        title: "Long-lived asset without immutable",
        detail: "immutable stops browsers from revalidating on reload.",
        fix: 'add_header Cache-Control "public, max-age=31536000, immutable";',
      });
    if (isHtml && maxAge !== null && maxAge > 3600 && !dirs.has("no-cache"))
      add(r, {
        id: "HTML_LONG",
        severity: "medium",
        title: `HTML cached for ${maxAge}s`,
        detail: "Visitors may not see updates for a long time.",
        fix: 'add_header Cache-Control "no-cache" always;',
      });
    if (dirs.has("public") && h.has("set-cookie"))
      add(r, {
        id: "PUBLIC_COOKIE",
        severity: "high",
        title: "Cache-Control: public on a response that sets a cookie",
        detail: "A shared cache could hand one user's session to others.",
        fix: "Use private, or strip the cookie from cacheable responses.",
      });
    if (!h.has("etag") && !h.has("last-modified") && cc && !dirs.has("no-store"))
      add(r, {
        id: "NO_VALIDATOR",
        severity: "low",
        title: "No ETag or Last-Modified",
        detail: "After expiry the browser must re-download the whole file instead of a 304.",
        fix: "etag on;  (default) and avoid disabling it with gzip on proxies",
      });
    if (h.has("pragma") && /no-cache/i.test(h.get("pragma")!))
      add(r, { id: "PRAGMA", severity: "info", title: "Legacy Pragma: no-cache", detail: "Superseded by Cache-Control." });
    if (h.has("expires") && maxAge !== null)
      add(r, {
        id: "EXPIRES_IGNORED",
        severity: "info",
        title: "Expires is ignored when max-age is present",
        detail: "Keep one of them to avoid confusion.",
      });
    if (sMax !== null)
      add(r, {
        id: "SMAXAGE",
        severity: "info",
        title: `s-maxage=${sMax}`,
        detail: "Applies only to shared caches (CDN, nginx proxy_cache).",
      });
    const hit = h.get("x-cache") ?? h.get("cf-cache-status") ?? h.get("x-proxy-cache") ?? h.get("x-cache-status");
    if (hit)
      add(r, {
        id: "CACHE_STATUS",
        severity: /hit/i.test(hit) ? "pass" : "info",
        title: `Cache status: ${hit}`,
        detail: "Reported by the proxy or CDN in front of the origin.",
      });
    if (!r.findings.some((f) => f.severity !== "pass" && f.severity !== "info") && cc)
      add(r, { id: "CACHE_OK", severity: "pass", title: "Caching headers are consistent", detail: `Cache-Control: ${cc}` });
    r.tables.push({
      title: "Caching headers",
      columns: ["Header", "Value"],
      rows: [
        "cache-control",
        "expires",
        "etag",
        "last-modified",
        "age",
        "vary",
        "pragma",
        "x-cache",
        "cf-cache-status",
        "surrogate-control",
      ].map((k) => [k, h.get(k) ?? "(absent)"]),
    });
    r.summary = { contentType: ct || null, maxAge, sMaxAge: sMax, validators: h.has("etag") || h.has("last-modified") };
    r.notes.push(...ev.notes);
    return finish(r, "Caching headers are good", "Caching can be improved");
  },
});

// ------------------------------------------------------------------------------------------------ CORS
defineScanTool({
  slug: "nginx-cors-header-tester",
  name: "CORS Header Tester",
  group: "Testing & Diagnostics",
  kind: "checker",
  options: [
    MODE_OPT,
    targetOpt("https://api.example.com/v1/items", "URL (public mode)"),
    txt("origin", "Origin to test", "https://app.example.org", {
      help: "Compared with the Access-Control-Allow-Origin the server returns.",
    }),
    sel("kind", "Check as", "simple", [
      ["simple", "Simple / actual request"],
      ["preflight", "Preflight (OPTIONS)"],
    ]),
    pasteOpt(
      `> GET /v1/items HTTP/2\n> origin: https://app.example.org\n< HTTP/2 200\n< access-control-allow-origin: *\n< access-control-allow-credentials: true\n< access-control-allow-methods: GET, POST\n`,
      "curl -v / curl -I output made with an Origin header (local mode)",
    ),
  ],
  inline: ["mode", "target", "origin"],
  async run(input) {
    const n = readNet(input);
    const origin = (n.o.str("origin", "") ?? "").trim();
    const kind = n.o.choice("kind", ["simple", "preflight"] as const, "simple");
    const title = "CORS";
    const cmds = corsCommands(n.target || "https://api.example.com/", origin || "https://app.example.org");
    const c = await collectHttp({ mode: n.mode, target: n.target, pasted: n.pasted, title, commands: cmds, method: "GET" });
    if (c.stop) return c.stop;
    const ev = c.ev;
    const h = ev.headers;
    const r = newReport(title, ev.mode);
    const seenOrigin = ev.requestHeaders.find((x) => x.name.toLowerCase() === "origin")?.value ?? null;
    const testOrigin = origin || seenOrigin || "";
    const acao = h.get("access-control-allow-origin");
    const creds = (h.get("access-control-allow-credentials") ?? "").toLowerCase() === "true";
    if (ev.mode === "public")
      r.notes.push(
        "The public scanner cannot send an Origin header (it is not on the allow-list), so this shows what the server returns to a request without Origin. A server that only answers CORS when Origin is present will show nothing here: use the commands for a real Origin and preflight test.",
      );
    else if (testOrigin && seenOrigin && seenOrigin !== origin && origin)
      r.notes.push(`The pasted request used Origin ${seenOrigin}; the Origin field above is ${origin}. Results use the field.`);
    if (!acao)
      add(r, {
        id: "CORS_NONE",
        severity: ev.mode === "public" ? "info" : "high",
        title: "No Access-Control-Allow-Origin header",
        detail:
          ev.mode === "public"
            ? "Without an Origin request header many servers send no CORS headers at all. This is normal for same-origin sites."
            : "A browser at that origin cannot read the response.",
        fix: `add_header Access-Control-Allow-Origin "${testOrigin || "https://app.example.org"}" always; add_header Vary Origin always;`,
      });
    else {
      if (acao === "*") {
        if (creds)
          add(r, {
            id: "CORS_STAR_CREDS",
            severity: "critical",
            title: "Allow-Origin * with Allow-Credentials: true",
            detail: "Browsers reject this combination, so credentialed requests fail.",
            fix: "Return the exact allowed origin instead of * and add Vary: Origin.",
          });
        else
          add(r, {
            id: "CORS_STAR",
            severity: "low",
            title: "Any origin may read the response (*)",
            detail: "Acceptable for public data only.",
            fix: "Restrict it to your front-end origins if the response is not public.",
          });
      } else if (acao === "null")
        add(r, {
          id: "CORS_NULL",
          severity: "high",
          title: "Access-Control-Allow-Origin: null",
          detail: "Sandboxed iframes and file:// pages send Origin: null, so any attacker page can use it.",
          fix: "Never allow the null origin.",
        });
      else {
        if (testOrigin && acao !== testOrigin)
          add(r, {
            id: "CORS_MISMATCH",
            severity: ev.mode === "local" ? "high" : "info",
            title: `Origin ${testOrigin} is not allowed (server returns ${acao})`,
            detail: "The browser will block this origin from reading the response.",
            fix: `Allow it explicitly, for example with a map: map $http_origin $cors_origin { default ""; "${testOrigin}" $http_origin; }`,
          });
        else if (testOrigin)
          add(r, {
            id: "CORS_MATCH",
            severity: "pass",
            title: `Origin ${testOrigin} is allowed`,
            detail: "Access-Control-Allow-Origin matches.",
          });
        if (!/origin/i.test(h.get("vary") ?? ""))
          add(r, {
            id: "CORS_NO_VARY",
            severity: "medium",
            title: "A specific origin is returned without Vary: Origin",
            detail: "Caches may serve one origin's headers to another, causing random CORS failures.",
            fix: "add_header Vary Origin always;",
          });
      }
      if (creds && acao && acao !== "*")
        add(r, {
          id: "CORS_CREDS",
          severity: "info",
          title: "Credentials (cookies) are allowed for that origin",
          detail: "Make sure the origin list is strict, since it can act on behalf of logged-in users.",
        });
    }
    if (kind === "preflight") {
      const methods = h.get("access-control-allow-methods");
      const allowH = h.get("access-control-allow-headers");
      if (ev.status !== null && (ev.status < 200 || ev.status >= 300))
        add(r, {
          id: "PREFLIGHT_STATUS",
          severity: "high",
          title: `Preflight answered ${ev.status}`,
          detail: "A preflight must answer 200 or 204 with CORS headers.",
          fix: "if ($request_method = OPTIONS) { add_header Access-Control-Allow-Origin ...; return 204; }",
        });
      if (!methods)
        add(r, {
          id: "PREFLIGHT_NO_METHODS",
          severity: "high",
          title: "Access-Control-Allow-Methods is missing",
          detail: "Non-simple methods (PUT, DELETE, PATCH) fail.",
          fix: 'add_header Access-Control-Allow-Methods "GET, POST, PUT, DELETE, OPTIONS" always;',
        });
      if (!allowH)
        add(r, {
          id: "PREFLIGHT_NO_HEADERS",
          severity: "medium",
          title: "Access-Control-Allow-Headers is missing",
          detail: "Requests with Authorization or JSON Content-Type fail the preflight.",
          fix: 'add_header Access-Control-Allow-Headers "Authorization, Content-Type" always;',
        });
      if (allowH === "*" && creds)
        add(r, {
          id: "PREFLIGHT_STAR_HEADERS",
          severity: "medium",
          title: "Allow-Headers * is not a wildcard with credentials",
          detail: "With credentials, * is read literally.",
          fix: "List the headers explicitly.",
        });
      if (!h.has("access-control-max-age"))
        add(r, {
          id: "PREFLIGHT_NO_MAXAGE",
          severity: "low",
          title: "No Access-Control-Max-Age",
          detail: "Browsers repeat the preflight before every request (default 5 s).",
          fix: "add_header Access-Control-Max-Age 86400 always;",
        });
    }
    r.tables.push({
      title: "CORS headers",
      columns: ["Header", "Value"],
      rows: [
        "access-control-allow-origin",
        "access-control-allow-credentials",
        "access-control-allow-methods",
        "access-control-allow-headers",
        "access-control-expose-headers",
        "access-control-max-age",
        "vary",
      ].map((k) => [k, h.get(k) ?? "(absent)"]),
    });
    r.summary = { status: ev.status, testedOrigin: testOrigin || null, allowOrigin: acao, credentials: creds };
    r.commands = cmds;
    r.notes.push(...ev.notes);
    return finish(r, "CORS is configured correctly", "CORS problems found");
  },
});

// ------------------------------------------------------------------------------------------------ localhost header analyzer
defineScanTool({
  slug: "nginx-localhost-header-analyzer",
  name: "Localhost Header Analyzer",
  group: "Testing & Diagnostics",
  kind: "analyzer",
  options: [
    sel("mode", "Mode", "local", [
      ["local", "Local project (paste curl output from localhost)"],
      ["public", "Public website (real scan)"],
    ]),
    targetOpt(),
    pasteOpt(
      `> GET / HTTP/1.1\n> Host: localhost:8080\n< HTTP/1.1 200 OK\n< Server: nginx/1.28.0\n< Content-Type: text/html\n< X-Powered-By: Express\n< Set-Cookie: sid=1; Path=/\n< X-Forwarded-For: 10.0.0.5\n`,
      "curl -v http://localhost:8080/ output (local mode)",
    ),
  ],
  inline: ["mode", "target"],
  sample: { label: "Dev server response", options: { mode: "local" } },
  async run(input) {
    const n = readNet(input);
    const title = "Localhost / internal headers";
    const cmds = httpCommands("http://localhost:8080/");
    const c = await collectHttp({ mode: n.mode, target: n.target, pasted: n.pasted, title, commands: cmds, method: "GET" });
    if (c.stop) return c.stop;
    const ev = c.ev;
    const r = newReport(title, ev.mode);
    r.findings.push(
      ...runHeaderRules({ headers: ev.headers, https: false }).filter((f) => !["HSTS_NOT_HTTPS", "HSTS_MISSING"].includes(f.id)),
    );
    const h = ev.headers;
    for (const x of [
      "x-forwarded-for",
      "x-real-ip",
      "x-forwarded-host",
      "x-forwarded-proto",
      "via",
      "x-upstream",
      "x-backend",
      "x-served-by",
    ]) {
      const v = h.get(x);
      if (v)
        add(r, {
          id: `LEAK_${x}`,
          severity: "low",
          title: `Internal header ${x} is exposed to clients`,
          detail: "Proxy and topology headers reveal internal addresses.",
          fix: `proxy_hide_header ${x};`,
          evidence: `${x}: ${v}`,
        });
    }
    if (ev.requestHeaders.length) {
      const host = ev.requestHeaders.find((x) => x.name.toLowerCase() === "host")?.value;
      if (host && /^(localhost|127\.0\.0\.1|\[::1\])/.test(host))
        r.notes.push(
          `The request was sent to ${host}. In production behind nginx make sure proxy_set_header Host $host; and X-Forwarded-Proto are set so the app builds correct URLs.`,
        );
    }
    r.notes.push("HSTS is skipped for localhost checks because it only applies to HTTPS.", ...ev.notes);
    r.tables.push({ title: "Headers", columns: ["Header", "Value"], rows: ev.headers.list.map((x) => [x.name, x.value]) });
    r.summary = {
      ...Object.fromEntries([
        ["status", ev.status],
        ["protocol", ev.protocol],
      ]),
      headers: ev.headers.list.length,
    };
    r.commands = cmds;
    return finish(r, "Headers look fine for a local service", "Header problems found");
  },
});

export { SAMPLE_CURL_I };
