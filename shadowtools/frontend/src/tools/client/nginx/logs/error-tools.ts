/* Error log analyzer and Nginx status analyzer (stub_status / NGINX Plus API JSON). */
import { ClientToolError } from "../../shared/report";
import { add, finish, newReport } from "../analyze/report-model";
import { httpCommands } from "../diagnose/commands";
import { collectHttp } from "../diagnose/evidence";
import { ERROR_PATTERNS, matchError } from "../diagnose/troubleshoot-db";
import { defineScanTool } from "../scan";
import { area, num, sel, txt } from "../tools/common";
import { bump, LOG_LIMITS, streamLogLines, topN } from "./engine";
import { parseErrorLine, type ErrorLevel } from "./parse";

const SAMPLE_ERROR_LOG = `2026/12/23 02:10:11 [error] 1234#1234: *5 connect() failed (111: Connection refused) while connecting to upstream, client: 203.0.113.9, server: example.com, request: "GET /api/items HTTP/1.1", upstream: "http://127.0.0.1:3000/api/items", host: "example.com"
2026/12/23 02:10:12 [error] 1234#1234: *6 connect() failed (111: Connection refused) while connecting to upstream, client: 203.0.113.10, server: example.com, request: "GET /api/orders HTTP/1.1", upstream: "http://127.0.0.1:3000/api/orders", host: "example.com"
2026/12/23 02:10:15 [error] 1234#1234: *9 open() "/var/www/html/wp-login.php" failed (2: No such file or directory), client: 198.51.100.7, server: example.com, request: "GET /wp-login.php HTTP/1.1", host: "example.com"
2026/12/23 02:11:02 [crit] 1234#1234: *12 SSL_do_handshake() failed (SSL: error:0A00010B:SSL routines::wrong version number) while SSL handshaking, client: 192.0.2.4, server: 0.0.0.0:443
2026/12/23 02:12:44 [warn] 1234#1234: *15 an upstream response is buffered to a temporary file /var/cache/nginx/proxy_temp/3/00/0000000003 while reading upstream, client: 203.0.113.9, server: example.com, request: "GET /export.csv HTTP/1.1", upstream: "http://127.0.0.1:3000/export.csv", host: "example.com"
2026/12/23 02:13:09 [error] 1234#1234: *20 upstream timed out (110: Connection timed out) while reading response header from upstream, client: 203.0.113.20, server: example.com, request: "GET /api/report HTTP/1.1", upstream: "http://127.0.0.1:3000/api/report", host: "example.com"
2026/12/23 02:14:00 [emerg] 1#1: bind() to 0.0.0.0:80 failed (98: Address already in use)
`;

const LEVEL_ORDER: ErrorLevel[] = ["emerg", "alert", "crit", "error", "warn", "notice", "info", "debug"];
const CRITICAL_LEVELS = new Set<ErrorLevel>(["emerg", "alert", "crit"]);

defineScanTool({
  slug: "nginx-error-log-analyzer",
  name: "Error Log Analyzer",
  group: "Logging & Monitoring",
  kind: "analyzer",
  basic: ["topN"],
  options: [
    area("input", "Error log (paste, or use Open file for large logs)", SAMPLE_ERROR_LOG, {
      rows: 14,
      help: "Up to 200 MB in a file. Parsed in your browser.",
    }),
    num("topN", "Rows in each table", 10, 3, 100),
  ],
  async run(input) {
    const rawTop = Number(input.options.topN);
    const limit = Number.isFinite(rawTop) ? Math.min(100, Math.max(3, Math.trunc(rawTop))) : 10;

    const levelCounts = new Map<ErrorLevel, number>();
    const patternGroups = new Map<string, { count: number; example: string }>();
    const clients = new Map<string, number>();
    const upstreams = new Map<string, number>();
    const unknownSamples: string[] = [];
    let parsed = 0;
    let unparsed = 0;
    let criticalLines = 0;
    let unmatched = 0;

    const meta = await streamLogLines(input, (line) => {
      const rec = parseErrorLine(line);
      if (!rec) {
        unparsed += 1;
        return;
      }
      parsed += 1;
      levelCounts.set(rec.level, (levelCounts.get(rec.level) ?? 0) + 1);
      if (CRITICAL_LEVELS.has(rec.level)) criticalLines += 1;
      if (rec.client) bump(clients, rec.client);
      if (rec.upstream) bump(upstreams, rec.upstream);

      const m = matchError(rec.raw);
      if (m) {
        const g = patternGroups.get(m.pattern.id);
        if (g) g.count += 1;
        else patternGroups.set(m.pattern.id, { count: 1, example: rec.raw.slice(0, 300) });
      } else {
        unmatched += 1;
        if (unknownSamples.length < 5 && (rec.level === "error" || CRITICAL_LEVELS.has(rec.level))) {
          unknownSamples.push(rec.raw.slice(0, 260));
        }
      }
    });

    if (parsed === 0) {
      throw new ClientToolError(
        "PARSE_ERROR",
        "No line could be parsed as an nginx error_log entry. Expected lines like: YYYY/MM/DD HH:MM:SS [error] pid#tid: message.",
      );
    }

    const r = newReport("Error log analysis", "input");

    for (const [id, g] of [...patternGroups.entries()].sort((a, b) => b[1].count - a[1].count)) {
      const p = ERROR_PATTERNS.find((x) => x.id === id)!;
      add(r, {
        id,
        severity: p.severity,
        title: `${p.title}${g.count > 1 ? ` (x${g.count})` : ""}`,
        detail: `${p.cause}${p.status ? ` Visitors usually see HTTP ${p.status}.` : ""}`,
        fix: p.fixes.map((f, i) => `${i + 1}. ${f}`).join("\n"),
        evidence: g.example,
      });
    }

    for (const s of unknownSamples) {
      add(r, {
        id: "UNKNOWN_ERROR",
        severity: "info",
        title: "Unrecognized error line",
        detail: "This line did not match a bundled error pattern. Check the message after the colon and any quoted path or upstream.",
        evidence: s,
      });
    }

    if (!r.findings.length) {
      add(r, {
        id: "ERROR_LOG_CLEAN",
        severity: "pass",
        title: "No actionable nginx error patterns matched",
        detail: `Parsed ${parsed.toLocaleString()} error_log line(s).`,
      });
    }

    r.tables.push({
      title: "Lines by severity",
      columns: ["Severity", "Count"],
      rows: LEVEL_ORDER.filter((l) => (levelCounts.get(l) ?? 0) > 0).map((l) => [l, levelCounts.get(l)!]),
    });

    if (patternGroups.size) {
      r.tables.push({
        title: "Matched error kinds",
        columns: ["Kind", "Category", "Count", "HTTP status"],
        rows: [...patternGroups.entries()]
          .sort((a, b) => b[1].count - a[1].count)
          .slice(0, limit)
          .map(([id, g]) => {
            const p = ERROR_PATTERNS.find((x) => x.id === id)!;
            return [p.title, p.category, g.count, p.status ?? ""];
          }),
      });
    }

    if (clients.size) {
      r.tables.push({
        title: "Top client IPs in errors",
        columns: ["Client IP", "Lines"],
        rows: topN(clients, limit).map(([ip, cnt]) => [ip, cnt]),
      });
    }

    if (upstreams.size) {
      r.tables.push({
        title: "Top upstreams in errors",
        columns: ["Upstream", "Lines"],
        rows: topN(upstreams, limit).map(([u, cnt]) => [u, cnt]),
      });
    }

    r.charts.push({
      title: "Error log lines by severity",
      items: LEVEL_ORDER.filter((l) => (levelCounts.get(l) ?? 0) > 0).map((l) => ({ label: l, value: levelCounts.get(l)! })),
    });

    r.summary = {
      source: meta.source,
      parsed,
      unparsed,
      criticalLines,
      matchedPatterns: patternGroups.size,
      unmatchedLines: unmatched,
    };

    r.notes.push(`Parsed locally in your browser from ${meta.source}; nothing was uploaded.`);
    if (unparsed > 0) r.notes.push(`${unparsed} line(s) did not match the standard nginx error_log format and were skipped.`);
    if (meta.longLines > 0) r.notes.push(`${meta.longLines} line(s) longer than ${LOG_LIMITS.lineChars / 1024} KB were skipped.`);
    return finish(r, "Error log analyzed", "Errors found in nginx error log");
  },
});

// ------------------------------------------------------------------------------------------------ Nginx Status Analyzer
const SAMPLE_STUB_STATUS = `Active connections: 291
server accepts handled requests
 16630948 16630948 31070465
Reading: 6 Writing: 179 Waiting: 106
`;

interface StubStatus {
  active: number;
  accepts: number;
  handled: number;
  requests: number;
  reading: number;
  writing: number;
  waiting: number;
}

function parseStubStatus(text: string): StubStatus | null {
  const activeM = /Active connections:\s*(\d+)/i.exec(text);
  const numsM = /server\s+accepts\s+handled\s+requests\s*\r?\n\s*(\d+)\s+(\d+)\s+(\d+)/i.exec(text);
  const rwwM = /Reading:\s*(\d+)\s+Writing:\s*(\d+)\s+Waiting:\s*(\d+)/i.exec(text);
  if (!activeM || !numsM || !rwwM) return null;
  return {
    active: Number(activeM[1]),
    accepts: Number(numsM[1]),
    handled: Number(numsM[2]),
    requests: Number(numsM[3]),
    reading: Number(rwwM[1]),
    writing: Number(rwwM[2]),
    waiting: Number(rwwM[3]),
  };
}

interface PlusApiJson {
  connections?: { accepted?: number; dropped?: number; active?: number; idle?: number };
  http?: {
    server_zones?: Record<string, { requests?: number; processing?: number; discarded?: number; responses?: Record<string, number> }>;
    upstreams?: Record<
      string,
      { peers?: { server?: string; state?: string; fails?: number; unavail?: number; responses?: Record<string, number> }[] }
    >;
  };
}

const isObj = (v: unknown): v is Record<string, unknown> => Boolean(v) && typeof v === "object" && !Array.isArray(v);

/** Accepts a combined {connections, http} object or the raw body of one /api/<n>/... endpoint. */
function tryParsePlusJson(text: string): PlusApiJson | null {
  const s = text.trim();
  if (!s.startsWith("{")) return null;
  try {
    const obj: unknown = JSON.parse(s);
    if (!isObj(obj)) return null;
    if (obj.connections || obj.http) return obj as PlusApiJson;
    // /api/<n>/connections
    if (["accepted", "dropped", "active", "idle"].every((k) => typeof obj[k] === "number")) {
      return { connections: obj as PlusApiJson["connections"] };
    }
    const entries = Object.values(obj);
    if (!entries.length || !entries.every(isObj)) return null;
    // /api/<n>/http/upstreams
    if (entries.every((u) => Array.isArray(u.peers))) return { http: { upstreams: obj } } as PlusApiJson;
    // /api/<n>/http/server_zones
    if (entries.every((z) => typeof z.requests === "number" && typeof z.processing === "number" && isObj(z.responses))) {
      return { http: { server_zones: obj } } as PlusApiJson;
    }
    return null;
  } catch {
    return null;
  }
}

defineScanTool({
  slug: "nginx-status-analyzer",
  name: "Nginx Status Analyzer",
  group: "Logging & Monitoring",
  kind: "analyzer",
  inline: ["mode", "target"],
  basic: ["capacity"],
  options: [
    sel("mode", "Mode", "local", [
      ["local", "Local project (paste stub_status or NGINX Plus API JSON)"],
      ["public", "Public status URL (real request)"],
    ]),
    txt("target", "Status URL (public mode)", "https://status.example.com/nginx_status", {
      placeholder: "https://status.example.com/nginx_status",
      help: "http:// or https:// address, or just the host name. Localhost and private addresses are refused by the public scanner.",
    }),
    area("input", "stub_status text or NGINX Plus API JSON", SAMPLE_STUB_STATUS, {
      rows: 10,
      help: "Paste the page from `curl http://127.0.0.1/nginx_status`, or the JSON from one of /api/<n>/connections, /api/<n>/http/server_zones or /api/<n>/http/upstreams.",
    }),
    num("capacity", "worker_processes x worker_connections (optional)", 0, 0, 10000000),
  ],
  async run(input) {
    const mode = String(input.options.mode ?? "local") === "public" ? "public" : "local";
    const target = String(input.options.target ?? "").trim();
    const capRaw = Number(input.options.capacity);
    const capacity = Number.isFinite(capRaw) && capRaw > 0 ? Math.trunc(capRaw) : 0;

    let body = "";
    if (mode === "public") {
      const c = await collectHttp({
        mode: "public",
        target,
        pasted: "",
        title: "Nginx status",
        commands: httpCommands(target),
        method: "GET",
        includeBody: true,
      });
      if (c.stop) return c.stop;
      body = c.ev.bodySample ?? "";
    } else {
      body = String(input.options.input ?? "") || input.text || "";
    }

    if (!body.trim()) {
      throw new ClientToolError("MISSING_OPTION", "Paste nginx stub_status text or NGINX Plus API JSON first.");
    }

    const stub = parseStubStatus(body);
    if (stub) {
      const r = newReport("Nginx stub_status analysis", mode);
      const dropped = Math.max(0, stub.accepts - stub.handled);
      const reqPerConn = stub.handled > 0 ? stub.requests / stub.handled : 0;

      if (dropped > 0) {
        add(r, {
          id: "DROPPED",
          severity: "high",
          title: `${dropped.toLocaleString()} connection(s) dropped (accepts > handled)`,
          detail: `nginx accepted ${stub.accepts.toLocaleString()} connections but only handled ${stub.handled.toLocaleString()}.`,
          fix: "Increase worker_connections and worker_rlimit_nofile, and check OS ulimit -n / net.core.somaxconn.",
        });
      }
      if (capacity > 0 && stub.active / capacity >= 0.8) {
        add(r, {
          id: "NEAR_LIMIT",
          severity: stub.active / capacity >= 0.95 ? "critical" : "high",
          title: `Active connections (${stub.active}) at ${((stub.active / capacity) * 100).toFixed(1)}% of capacity (${capacity})`,
          detail: "Running close to worker_processes × worker_connections risks refused or queued connections.",
          fix: "Raise worker_connections (and worker_rlimit_nofile) or lower keepalive_timeout to free idle slots.",
        });
      }
      if (stub.active > 0 && stub.waiting / stub.active >= 0.8) {
        add(r, {
          id: "MANY_KEEPALIVE",
          severity: "low",
          title: `${((stub.waiting / stub.active) * 100).toFixed(1)}% of active connections are idle (Waiting: ${stub.waiting})`,
          detail: "Most connection slots are held open in keep-alive state.",
          fix: "If connection slots are tight, lower keepalive_timeout (e.g. 15s-30s) or raise worker_connections.",
        });
      }
      if (!r.findings.length) {
        add(r, {
          id: "STUB_OK",
          severity: "pass",
          title: "stub_status counters look healthy",
          detail: `0 dropped connections, ${stub.active} active (${stub.reading} reading, ${stub.writing} writing, ${stub.waiting} waiting).`,
        });
      }

      r.tables.push({
        title: "stub_status counters",
        columns: ["Metric", "Value"],
        rows: [
          ["Active connections", stub.active],
          ["Reading", stub.reading],
          ["Writing", stub.writing],
          ["Waiting (keep-alive)", stub.waiting],
          ["Accepts", stub.accepts],
          ["Handled", stub.handled],
          ["Dropped (accepts - handled)", dropped],
          ["Requests", stub.requests],
          ["Requests per connection", reqPerConn.toFixed(2)],
        ],
      });
      r.charts.push({
        title: "Active connection states",
        items: [
          { label: "Reading", value: stub.reading },
          { label: "Writing", value: stub.writing },
          { label: "Waiting", value: stub.waiting },
        ],
      });
      r.summary = {
        format: "stub_status",
        active: stub.active,
        reading: stub.reading,
        writing: stub.writing,
        waiting: stub.waiting,
        dropped,
        requestsPerConn: Number(reqPerConn.toFixed(2)),
      };
      r.notes.push("Parsed stub_status metrics locally in your browser.");
      return finish(r, "Nginx status looks healthy", "Nginx status issues detected");
    }

    const plus = tryParsePlusJson(body);
    if (plus) {
      const r = newReport("NGINX Plus API status analysis", mode);
      const dropped = plus.connections?.dropped ?? 0;
      if (dropped > 0) {
        add(r, {
          id: "PLUS_DROPPED",
          severity: "high",
          title: `${dropped.toLocaleString()} dropped connection(s) reported`,
          detail: "NGINX Plus connections.dropped is non-zero, meaning worker_connections or file descriptor limits were reached.",
          fix: "Raise worker_connections and worker_rlimit_nofile.",
        });
      }

      const zoneRows: (string | number | null)[][] = [];
      for (const [name, z] of Object.entries(plus.http?.server_zones ?? {})) {
        const reqs = z.requests ?? 0;
        const r5xx = z.responses?.["5xx"] ?? 0;
        const r4xx = z.responses?.["4xx"] ?? 0;
        zoneRows.push([name, reqs, z.processing ?? 0, z.responses?.["2xx"] ?? 0, r4xx, r5xx, z.discarded ?? 0]);
        if (r5xx > 0 && (reqs === 0 || r5xx / reqs >= 0.01)) {
          add(r, {
            id: "PLUS_ZONE_5XX",
            severity: reqs > 0 && r5xx / reqs >= 0.05 ? "high" : "medium",
            title: `Server zone "${name}" has ${r5xx} 5xx responses`,
            detail: `${r5xx} of ${reqs} requests in zone "${name}" returned 5xx errors.`,
            fix: "Check upstreams serving this server_zone and inspect error.log.",
          });
        }
      }

      const peerRows: (string | number | null)[][] = [];
      for (const [uName, u] of Object.entries(plus.http?.upstreams ?? {})) {
        for (const peer of u.peers ?? []) {
          const state = peer.state ?? "unknown";
          peerRows.push([uName, peer.server ?? "-", state, peer.fails ?? 0, peer.responses?.["5xx"] ?? 0]);
          if (state !== "up" && state !== "draining") {
            add(r, {
              id: "PLUS_PEER_DOWN",
              severity: "high",
              title: `Upstream peer ${peer.server ?? "(unknown)"} in "${uName}" is ${state}`,
              detail: `Peer reported state "${state}" with ${peer.fails ?? 0} failure(s).`,
              fix: "Check backend health, network connectivity and active health_check configuration.",
            });
          }
        }
      }

      if (!r.findings.length) {
        add(r, {
          id: "PLUS_OK",
          severity: "pass",
          title: "NGINX Plus API status looks healthy",
          detail: "No dropped connections, unhealthy peers or elevated 5xx server zones found.",
        });
      }

      if (zoneRows.length) {
        r.tables.push({
          title: "HTTP server zones",
          columns: ["Zone", "Requests", "Processing", "2xx", "4xx", "5xx", "Discarded"],
          rows: zoneRows,
        });
      }
      if (peerRows.length) {
        r.tables.push({
          title: "Upstream peers",
          columns: ["Upstream", "Peer", "State", "Fails", "5xx"],
          rows: peerRows,
        });
      }
      r.summary = {
        format: "nginx_plus_api",
        active: plus.connections?.active ?? null,
        idle: plus.connections?.idle ?? null,
        dropped,
        serverZones: zoneRows.length,
        upstreamPeers: peerRows.length,
      };
      r.notes.push("Parsed NGINX Plus API JSON locally in your browser.");
      return finish(r, "NGINX Plus status looks healthy", "NGINX Plus status issues detected");
    }

    throw new ClientToolError("PARSE_ERROR", "Input is neither nginx stub_status text nor NGINX Plus API JSON.");
  },
});
