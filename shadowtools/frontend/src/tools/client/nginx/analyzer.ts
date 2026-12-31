/* Best-practice analysis of a parsed nginx config: security, performance and reliability findings with a fix for each.
 * Syntax and context errors come from validator.ts; this file adds the judgement calls on top. */
import { parse, walk, type DirectiveNode, type Node } from "./parser";
import { validate, type Issue } from "./validator";
import type { Target } from "./target";
import { DEFAULT_TARGET, cmpVersion } from "./target";

export type FindingCategory = "security" | "performance" | "reliability";

export interface Finding {
  id: string;
  category: FindingCategory;
  severity: "high" | "medium" | "low" | "info";
  title: string;
  message: string;
  fix: string;
  line: number;
}

export interface AnalysisResult {
  score: number;
  grade: string;
  findings: Finding[];
  validation: { errors: number; warnings: number; issues: Issue[] };
  summary: Record<FindingCategory, number>;
}

const WEIGHT = { high: 12, medium: 6, low: 3, info: 1 } as const;

const kids = (n: DirectiveNode | undefined, name?: string): DirectiveNode[] =>
  (n?.block ?? []).filter((c): c is DirectiveNode => c.type === "directive" && (!name || c.name === name));

/** The value that applies at `chain` (innermost block first), like nginx inheritance. */
function effective(chain: DirectiveNode[], name: string): DirectiveNode | undefined {
  for (let i = chain.length - 1; i >= 0; i--) {
    const f = kids(chain[i], name);
    if (f.length) return f[f.length - 1];
  }
  return undefined;
}

const hasHeader = (chain: DirectiveNode[], header: string): boolean =>
  chain.some((b) => kids(b, "add_header").some((d) => d.args[0]?.value.toLowerCase() === header.toLowerCase()));

/** Analyse configuration text. */
export function analyze(src: string, target: Target = DEFAULT_TARGET, categories?: FindingCategory[]): AnalysisResult {
  const { nodes } = parse(src);
  const findings: Finding[] = [];
  const add = (
    id: string,
    category: FindingCategory,
    severity: Finding["severity"],
    title: string,
    message: string,
    fix: string,
    line = 1,
  ) => {
    if (!categories || categories.includes(category)) findings.push({ id, category, severity, title, message, fix, line });
  };
  const root = {
    type: "directive",
    name: "main",
    args: [],
    block: nodes,
    line: 1,
    col: 1,
    endLine: 1,
    blankBefore: false,
  } as DirectiveNode;
  const http = kids(root, "http")[0];
  const servers: { node: DirectiveNode; chain: DirectiveNode[] }[] = [];
  const upstreams = new Map<string, DirectiveNode>();
  walk(nodes, (d, parents) => {
    if (d.name === "server" && d.block && parents[parents.length - 1]?.name === "http")
      servers.push({ node: d, chain: [root, ...parents, d] });
    if (d.name === "server" && d.block && parents.length === 0) servers.push({ node: d, chain: [root, d] });
    if (d.name === "upstream" && d.args[0]) upstreams.set(d.args[0].value, d);
  });
  const httpChain = http ? [root, http] : [root];

  // ---------------------------------------------------------------------------------------------- global
  const wp = kids(root, "worker_processes")[0];
  if (http && !wp)
    add(
      "R010",
      "performance",
      "medium",
      "worker_processes not set",
      "nginx defaults to one worker process, so extra CPU cores are unused.",
      "Add worker_processes auto; to the main context.",
    );
  const wc = kids(kids(root, "events")[0], "worker_connections")[0];
  const wcN = Number(wc?.args[0]?.value ?? 512);
  if (http && wcN > 1024 && !kids(root, "worker_rlimit_nofile").length)
    add(
      "R007",
      "reliability",
      "medium",
      "worker_rlimit_nofile missing",
      `worker_connections ${wcN} needs more open files than the default limit allows.`,
      "Add worker_rlimit_nofile 65535; (at least twice worker_connections).",
      wc?.line,
    );
  if (http && !effective(httpChain, "server_tokens") && servers.every((s) => !effective(s.chain, "server_tokens")))
    add(
      "S001",
      "security",
      "medium",
      "nginx version is visible",
      "server_tokens is on by default, so the Server header and error pages show the exact nginx version.",
      "Add server_tokens off; to the http block.",
    );
  for (const { chain, node } of servers) {
    const st = effective(chain, "server_tokens");
    if (st?.args[0]?.value === "on")
      add(
        "S001",
        "security",
        "medium",
        "nginx version is visible",
        "server_tokens on exposes the exact nginx version.",
        "Set server_tokens off;.",
        st.line,
      );
    void node;
  }
  if (http) {
    if (!effective(httpChain, "gzip") || effective(httpChain, "gzip")?.args[0]?.value !== "on") {
      if (servers.every((s) => effective(s.chain, "gzip")?.args[0]?.value !== "on"))
        add(
          "P001",
          "performance",
          "medium",
          "Compression is off",
          "Text responses (HTML, CSS, JS, JSON) are sent uncompressed.",
          "Enable gzip on; with gzip_types and gzip_comp_level 5.",
          http.line,
        );
    }
    if (effective(httpChain, "sendfile")?.args[0]?.value !== "on")
      add(
        "P002",
        "performance",
        "low",
        "sendfile is off",
        "Static files are copied through user space.",
        "Add sendfile on; tcp_nopush on; tcp_nodelay on;.",
        http.line,
      );
    if (!kids(http, "include").length && !kids(http, "types").length)
      add(
        "R011",
        "reliability",
        "low",
        "No MIME types",
        "Without include mime.types or a types block every file is served as the default type.",
        "Add include /etc/nginx/mime.types; in http.",
        http.line,
      );
    if (!kids(http, "error_log").length && !kids(root, "error_log").length)
      add(
        "R003",
        "reliability",
        "low",
        "error_log not set",
        "The default error log location is compiled in and may not be monitored.",
        "Set error_log /var/log/nginx/error.log warn;.",
        http.line,
      );
  }
  for (const e of kids(root, "error_log").concat(http ? kids(http, "error_log") : [])) {
    if (e.args[1]?.value === "debug")
      add(
        "R004",
        "reliability",
        "medium",
        "Debug logging enabled",
        "The debug level writes huge logs and slows nginx down.",
        "Use warn or error in production.",
        e.line,
      );
  }

  // ---------------------------------------------------------------------------------------------- servers
  for (const { node, chain } of servers) {
    const listens = kids(node, "listen");
    const tls = listens.some((l) => l.args.some((a) => a.value === "ssl"));
    const line = node.line;
    if (tls) {
      const protoDir = effective(chain, "ssl_protocols");
      const protos = protoDir?.args.map((a) => a.value) ?? [];
      const old = protos.filter((p) => ["SSLv2", "SSLv3", "TLSv1", "TLSv1.1"].includes(p));
      if (old.length)
        add(
          "S002",
          "security",
          "high",
          "Obsolete TLS versions",
          `ssl_protocols allows ${old.join(", ")}, which are broken or deprecated.`,
          "Use ssl_protocols TLSv1.2 TLSv1.3;.",
          protoDir?.line,
        );
      else if (!protoDir && cmpVersion(target.nginxVersion, "1.23.4") < 0)
        add(
          "S002",
          "security",
          "medium",
          "TLS versions not set",
          "Before nginx 1.23.4 the default includes TLSv1 and TLSv1.1.",
          "Add ssl_protocols TLSv1.2 TLSv1.3;.",
          line,
        );
      const ciphers = effective(chain, "ssl_ciphers")?.args[0]?.value ?? "";
      if (/(^|:)(RC4|DES|3DES|MD5|EXPORT|NULL|aNULL|eNULL|LOW)([:+]|$)/i.test(ciphers.replace(/![A-Za-z0-9-]+/g, "")))
        add(
          "S006",
          "security",
          "high",
          "Weak cipher suites",
          "ssl_ciphers enables ciphers that are known to be weak.",
          "Use a Mozilla intermediate cipher list.",
          effective(chain, "ssl_ciphers")?.line,
        );
      if (!hasHeader(chain, "Strict-Transport-Security"))
        add(
          "S003",
          "security",
          "medium",
          "HSTS missing",
          "Browsers are not told to always use HTTPS for this site.",
          'add_header Strict-Transport-Security "max-age=63072000; includeSubDomains" always;',
          line,
        );
      if (!effective(chain, "ssl_session_cache"))
        add(
          "P010",
          "performance",
          "medium",
          "No TLS session cache",
          "Every connection performs a full TLS handshake.",
          "Add ssl_session_cache shared:SSL:10m; ssl_session_timeout 1d;.",
          line,
        );
      if (
        cmpVersion(target.nginxVersion, "1.25.1") >= 0
          ? !effective(chain, "http2") || effective(chain, "http2")?.args[0]?.value !== "on"
          : !listens.some((l) => l.args.some((a) => a.value === "http2"))
      )
        add(
          "P011",
          "performance",
          "low",
          "HTTP/2 is not enabled",
          "HTTPS without HTTP/2 loads pages slower.",
          cmpVersion(target.nginxVersion, "1.25.1") >= 0 ? "Add http2 on;." : "Add http2 to the listen line.",
          line,
        );
      if (!effective(chain, "ssl_stapling"))
        add(
          "P012",
          "performance",
          "info",
          "OCSP stapling off",
          "Clients check certificate revocation themselves, which is slow.",
          "Add ssl_stapling on; ssl_stapling_verify on;.",
          line,
        );
    }
    const headers: [string, string][] = [
      ["X-Content-Type-Options", "add_header X-Content-Type-Options nosniff always;"],
      ["X-Frame-Options", "add_header X-Frame-Options SAMEORIGIN always; (or frame-ancestors in CSP)"],
      ["Content-Security-Policy", "add_header Content-Security-Policy \"default-src 'self'\" always;"],
      ["Referrer-Policy", "add_header Referrer-Policy strict-origin-when-cross-origin always;"],
    ];
    const isProxyOnly = kids(node, "location").some((l) => kids(l, "proxy_pass").length) && !kids(node, "root").length;
    for (const [h, fix] of headers) {
      if (!hasHeader(chain, h) && !isProxyOnly)
        add(
          `S004-${h}`,
          "security",
          h === "Content-Security-Policy" ? "low" : "medium",
          `${h} header missing`,
          `The response does not set ${h}.`,
          fix,
          line,
        );
    }
    if (!listens.length) continue;
    if (!kids(node, "location").some((l) => /\\\./.test(l.args[l.args.length - 1]?.value ?? "") && kids(l, "deny").length))
      add(
        "S010",
        "security",
        "low",
        "Hidden files are not blocked",
        "Files such as .git, .env or .htpasswd could be served if they are under the web root.",
        "Add location ~ /\\.(?!well-known) { deny all; }.",
        line,
      );
    const hasRoot = kids(node, "root").length > 0;
    const hasLimit = (b: DirectiveNode): boolean => kids(b, "limit_req").length > 0;
    const anyLimit = hasLimit(node) || kids(node, "location").some(hasLimit) || (http ? hasLimit(http) : false);
    if (!anyLimit && !isProxyOnly && hasRoot)
      add(
        "S007",
        "security",
        "info",
        "No request rate limit",
        "A single client can send unlimited requests.",
        "Define limit_req_zone and add limit_req on sensitive locations.",
        line,
      );
    if (!effective(chain, "client_max_body_size"))
      add(
        "S009",
        "security",
        "info",
        "client_max_body_size not set",
        "The default is 1m; set it explicitly for uploads and to document the limit.",
        "Add client_max_body_size 10m; where needed.",
        line,
      );
    else if (effective(chain, "client_max_body_size")?.args[0]?.value === "0")
      add(
        "S009",
        "security",
        "medium",
        "Unlimited request body",
        "client_max_body_size 0 disables the limit and allows memory/disk exhaustion.",
        "Set a realistic limit such as 50m.",
        effective(chain, "client_max_body_size")?.line,
      );
    if (kids(node, "access_log").some((a) => a.args[0]?.value === "off") === false && !effective(chain, "access_log"))
      add(
        "R012",
        "reliability",
        "info",
        "No access_log configured",
        "Requests are logged to the compiled-in default only.",
        "Set access_log /var/log/nginx/access.log;.",
        line,
      );
  }

  // ---------------------------------------------------------------------------------------------- locations
  walk(nodes, (d, parents) => {
    if (d.name === "autoindex" && d.args[0]?.value === "on")
      add(
        "S005",
        "security",
        "medium",
        "Directory listing is on",
        "autoindex on shows the content of directories to everyone.",
        "Remove autoindex on; unless listing is intended.",
        d.line,
      );
    if (d.name === "location") {
      const prefix = d.args.length === 1 ? d.args[0].value : "";
      const alias = kids(d, "alias")[0];
      if (alias && prefix && !prefix.endsWith("/") && alias.args[0]?.value.endsWith("/"))
        add(
          "S013",
          "security",
          "high",
          "alias path traversal",
          `location ${prefix} with alias ${alias.args[0].value} lets /${prefix.slice(1)}../ read files outside the alias directory.`,
          `Make both end with a slash: location ${prefix}/ { alias ${alias.args[0].value}; }`,
          d.line,
        );
      const parentChain = [root, ...parents];
      if (
        kids(d, "add_header").length &&
        hasAny(parentChain, "add_header") &&
        !kids(d, "add_header").every((h) => h.args[0]?.value.startsWith("Cache"))
      )
        add(
          "S011",
          "security",
          "medium",
          "add_header resets inherited headers",
          "add_header in a location replaces ALL add_header lines from the server and http level (security headers disappear here).",
          "Repeat the security headers in this location, or move them to an include.",
          d.line,
        );
      const pp = kids(d, "proxy_pass")[0];
      if (pp) {
        const chain = [root, ...parents, d];
        if (!effective(chain, "proxy_read_timeout") && !effective(chain, "proxy_connect_timeout"))
          add(
            "R001",
            "reliability",
            "info",
            "Proxy timeouts not set",
            "proxy_pass uses the 60 s defaults, which may be too long or too short for this backend.",
            "Set proxy_connect_timeout, proxy_read_timeout and proxy_send_timeout explicitly.",
            d.line,
          );
        if (
          !effective(chain, "proxy_set_header") ||
          !kids(d, "proxy_set_header")
            .concat(...parents.map((p) => kids(p, "proxy_set_header")))
            .some((h) => h.args[0]?.value.toLowerCase() === "host")
        )
          add(
            "S008",
            "reliability",
            "low",
            "Host header not forwarded",
            "Without proxy_set_header Host $host; the backend receives the proxy host name.",
            "Add proxy_set_header Host $host;.",
            d.line,
          );
        const m = /^https?:\/\/([^/:\s]+)/.exec(pp.args[0]?.value ?? "");
        const up = m ? upstreams.get(m[1]) : undefined;
        if (up && kids(up, "keepalive").length) {
          const ver = effective(chain, "proxy_http_version")?.args[0]?.value;
          if (ver !== "1.1")
            add(
              "R008",
              "performance",
              "medium",
              "Upstream keepalive is not used",
              "The upstream has keepalive, but proxy_http_version 1.1 is not set so connections are closed after each request.",
              'Add proxy_http_version 1.1; proxy_set_header Connection "";.',
              d.line,
            );
        }
      }
      if (
        /\\\.\(?(css|js|png|jpe?g|gif|svg|webp|woff2?|ico)/i.test(d.args[d.args.length - 1]?.value ?? "") &&
        !kids(d, "expires").length &&
        !kids(d, "add_header").some((h) => /cache-control/i.test(h.args[0]?.value ?? ""))
      )
        add(
          "P007",
          "performance",
          "low",
          "Static files have no cache headers",
          "Browsers re-download static assets on each visit.",
          'Add expires 30d; add_header Cache-Control "public, immutable";.',
          d.line,
        );
    }
    if (
      d.name === "if" &&
      parents[parents.length - 1]?.name === "location" &&
      (kids(parents[parents.length - 1], "proxy_pass").length || kids(d, "proxy_pass").length)
    )
      add(
        "S012",
        "reliability",
        "low",
        "if inside a proxy location",
        "if in a location is evaluated at an unexpected phase and often misbehaves with proxy_pass ('if is evil').",
        "Use map, try_files or separate locations.",
        d.line,
      );
  });
  for (const [name, up] of upstreams) {
    const servers2 = kids(up, "server");
    if (servers2.length === 1 && !servers2[0].args.some((a) => a.value === "backup"))
      add(
        "R002",
        "reliability",
        "info",
        `Upstream ${name} has one server`,
        "There is no failover if the only backend fails.",
        "Add a second server or a backup server.",
        up.line,
      );
  }
  const score = Math.max(0, 100 - findings.reduce((s, f) => s + WEIGHT[f.severity], 0));
  const v = validate(src, { target });
  const grade = score >= 90 ? "A" : score >= 80 ? "B" : score >= 65 ? "C" : score >= 50 ? "D" : "F";
  const summary: Record<FindingCategory, number> = { security: 0, performance: 0, reliability: 0 };
  for (const f of findings) summary[f.category]++;
  return {
    score,
    grade,
    findings,
    validation: { errors: v.errors, warnings: v.warnings, issues: v.issues.filter((i) => i.severity !== "info") },
    summary,
  };
}

function hasAny(chain: DirectiveNode[], name: string): boolean {
  return chain.some((b) => kids(b, name).length > 0);
}

export type { Node };
