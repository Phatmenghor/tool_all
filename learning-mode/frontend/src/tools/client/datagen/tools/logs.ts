/* Log & Monitoring Data Generators: one line-oriented engine with a formatter per log kind, plus metric time series. All hosts and IPs are reserved documentation values. */
import * as B from "../core/banks";
import { isoDateTime } from "../core/fields";
import type { Rng } from "../core/rng";
import { startRun, sel, text, type DgOption, type Run } from "../core/spec";
import { records, type Body, type RecCfg } from "./build";

const n = (name: string, def: number, min = 1, max = 100000): DgOption => ({ name, type: "number", default: def, min, max });
const pad = (v: number, w = 2) => String(v).padStart(w, "0");
const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const clf = (ms: number) => {
  const d = new Date(ms);
  return `${pad(d.getUTCDate())}/${MON[d.getUTCMonth()]}/${d.getUTCFullYear()}:${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())} +0000`;
};
const sysTs = (ms: number) => {
  const d = new Date(ms);
  return `${MON[d.getUTCMonth()]} ${String(d.getUTCDate()).padStart(2)} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())}`;
};
const LEVELS = ["INFO", "INFO", "INFO", "DEBUG", "WARN", "ERROR"];
const MSGS = [
  "Request completed",
  "Cache miss for key",
  "User signed in",
  "Order created",
  "Connection pool at 80%",
  "Retrying after timeout",
  "Payment gateway slow",
  "Job finished",
  "Config reloaded",
  "Health check ok",
];
const ERRS = [
  "Connection refused",
  "Timeout after 30000 ms",
  "Null value in required field",
  "Out of memory",
  "Disk quota exceeded",
  "Invalid token",
];
const SYSLOG_OK = [
  "Accepted publickey for deploy from 192.0.2.10 port 51022 ssh2",
  "Started Daily apt download activities.",
  "(root) CMD (run-parts /etc/cron.hourly)",
  "Reloading configuration",
];
const SYSLOG_ERRORS = [
  "Out of memory: Killed process 4242 (java)",
  "Failed password for invalid user admin from 192.0.2.10 port 51022 ssh2",
  "Failed to start nginx.service - A high performance web server.",
];
const SERVICES = ["api", "auth", "billing", "orders", "search", "gateway"];
const ts0 = (run: Run, i: number, step = 1500) => run.anchor - (run.count - i) * step - run.rng.fork(`t${i}`).int(0, 500);
const hex = (x: Rng, k: number) => x.chars(k, "0123456789abcdef");

interface LogCtx {
  run: Run;
  x: Rng;
  i: number;
  t: number;
  level: string;
  msg: string;
  ip: string;
  path: string;
  method: string;
  status: number;
  bytes: number;
  ua: string;
  service: string;
  user: string;
}
type LogFmt = (c: LogCtx) => string | Record<string, unknown>;

function ctx(run: Run, i: number): LogCtx {
  const x = run.rng.fork(`log${i}`);
  const errPct = run.o.num("errorPercent", 10, 0, 100) / 100;
  const isErr = x.bool(errPct);
  const status = isErr ? x.pick([400, 401, 403, 404, 500, 502, 503]) : x.pick([200, 200, 200, 201, 204, 301, 304]);
  const level = isErr ? "ERROR" : x.pick(LEVELS.filter((l) => l !== "ERROR"));
  return {
    run,
    x,
    i,
    t: ts0(run, i),
    level,
    msg: isErr ? x.pick(ERRS) : x.pick(MSGS),
    ip: `192.0.2.${x.int(1, 254)}`,
    path: x.pick(B.API_PATHS),
    method: x.pick(B.HTTP_METHODS.slice(0, 4)),
    status,
    // 204 and 304 responses carry no content (RFC 9110).
    bytes: status === 204 || status === 304 ? 0 : x.int(120, 90000),
    ua: x.pick(B.USER_AGENTS),
    service: x.pick(SERVICES),
    user: `user${x.int(1, 500)}`,
  };
}

/** A stack trace is always a failure, so its message is never a success line. */
const failure = (c: LogCtx) => (c.level === "ERROR" ? c.msg : c.x.pick(ERRS));

function logTool(c: {
  what: [string, string];
  related: string[];
  fmt: LogFmt;
  name: string;
  ext?: string;
  json?: boolean;
  refs?: string[];
}): Body {
  return {
    options: [
      n("count", 20, 1, 50000),
      { name: "seed", type: "text", default: "" },
      n("errorPercent", 10, 0, 100),
      ...(c.json ? [] : [sel("format", ["lines", "json"], "lines")]),
    ],
    samples: [
      { count: 5, seed: "demo", errorPercent: 20 },
      { count: 6, seed: "errors", errorPercent: 60, ...(c.json ? {} : { format: "json" }) },
    ],
    related: c.related,
    refs: c.refs ?? ["http"],
    what: c.what,
    run: (o) => {
      const run = startRun(o, { count: 20, format: "lines" });
      const out = Array.from({ length: run.count }, (_, i) => c.fmt(ctx(run, i)));
      const asJson = c.json || run.format === "json";
      return text(
        asJson
          ? out.map((l) => (typeof l === "string" ? JSON.stringify({ line: l }) : JSON.stringify(l))).join("\n")
          : out.map((l) => (typeof l === "string" ? l : JSON.stringify(l))).join("\n"),
        `${c.name}.${asJson ? "jsonl" : (c.ext ?? "log")}`,
        { seed: run.seed, lines: out.length },
      );
    },
  };
}

const series = (c: {
  name: string;
  what: [string, string];
  related: string[];
  metric: string;
  unit: string;
  base: [number, number];
  max?: number;
  extra?: Record<string, (x: Rng, v: number) => unknown>;
}): Body => ({
  options: [
    n("points", 60, 2, 50000),
    { name: "seed", type: "text", default: "" },
    n("intervalSeconds", 60, 1, 86400),
    n("spikePercent", 3, 0, 100),
    sel("format", ["json", "csv", "jsonl", "prometheus"], "csv"),
  ],
  samples: [
    { points: 6, seed: "demo", intervalSeconds: 60, spikePercent: 10, format: "csv" },
    { points: 5, seed: "prom", intervalSeconds: 15, spikePercent: 0, format: "prometheus" },
  ],
  related: c.related,
  refs: ["distributions"],
  what: c.what,
  run: (o) => {
    const run = startRun(o, { count: 1, format: "csv" });
    const pts = o.int("points", 60, 2, 50000);
    const step = o.int("intervalSeconds", 60, 1, 86400) * 1000;
    let v = run.rng.float(c.base[0], c.base[1]);
    const spike = o.num("spikePercent", 3, 0, 100) / 100;
    const rows = Array.from({ length: pts }, (_, i) => {
      const x = run.rng.fork(`m${i}`);
      v = Math.min(c.max ?? Infinity, Math.max(0, v + x.normal() * (c.base[1] - c.base[0]) * 0.05 + ((c.base[0] + c.base[1]) / 2) * 0.0));
      const spiked = x.bool(spike);
      const val = +Math.min(c.max ?? Infinity, spiked ? v * x.float(1.8, 3) : v).toFixed(2);
      const row: Record<string, unknown> = {
        timestamp: isoDateTime(run.anchor - (pts - i) * step),
        metric: c.metric,
        value: val,
        unit: c.unit,
        host: "web-01.example.test",
      };
      for (const [k, f] of Object.entries(c.extra ?? {})) row[k] = f(x, val);
      return row;
    });
    const cols = Object.keys(rows[0]);
    if (run.format === "json")
      return text(JSON.stringify(rows, null, 2), `${c.name}.json`, { seed: run.seed, points: pts }, "application/json");
    if (run.format === "jsonl")
      return text(
        rows.map((r) => JSON.stringify(r)).join("\n"),
        `${c.name}.jsonl`,
        { seed: run.seed, points: pts },
        "application/x-ndjson",
      );
    if (run.format === "prometheus")
      return text(
        `# HELP ${c.metric} ${c.what[0]}\n# TYPE ${c.metric} gauge\n` +
          rows.map((r) => `${c.metric}{host="web-01.example.test"} ${r.value} ${Date.parse(String(r.timestamp))}`).join("\n"),
        `${c.name}.prom`,
        { seed: run.seed, points: pts },
      );
    return text(
      cols.join(",") + "\n" + rows.map((r) => cols.map((k) => r[k]).join(",")).join("\n"),
      `${c.name}.csv`,
      { seed: run.seed, points: pts },
      "text/csv",
    );
  },
});

const rec = (c: RecCfg): Body => records(c);
const iso = (t: number) => isoDateTime(t);

export const logTools: Record<string, Body> = {
  "application-log-generator": logTool({
    what: ["application log lines", "បន្ទាត់កំណត់ហេតុកម្មវិធី"],
    related: ["json-log-generator", "structured-log-generator", "spring-boot-log-generator"],
    name: "application",
    fmt: (c) => `${iso(c.t)} ${c.level.padEnd(5)} [${c.service}] ${c.msg} user=${c.user} requestId=${hex(c.x, 12)}`,
  }),
  "server-log-generator": logTool({
    what: ["server log lines", "បន្ទាត់កំណត់ហេតុម៉ាស៊ីនមេ"],
    related: ["linux-syslog-generator", "application-log-generator", "nginx-access-log-generator"],
    name: "server",
    fmt: (c) => `${iso(c.t)} web-01 ${c.service}[${c.x.int(100, 9999)}]: ${c.level} ${c.msg}`,
  }),
  "nginx-access-log-generator": logTool({
    what: ["Nginx access log lines (combined format)", "បន្ទាត់កំណត់ហេតុចូលប្រើ Nginx (ទម្រង់ combined)"],
    related: ["nginx-error-log-generator", "apache-access-log-generator", "http-request-log-generator"],
    name: "nginx-access",
    ext: "log",
    fmt: (c) => `${c.ip} - - [${clf(c.t)}] "${c.method} ${c.path} HTTP/1.1" ${c.status} ${c.bytes} "-" "${c.ua}"`,
  }),
  "nginx-error-log-generator": logTool({
    what: ["Nginx error log lines", "បន្ទាត់កំណត់ហេតុកំហុស Nginx"],
    related: ["nginx-access-log-generator", "apache-error-log-generator", "http-error-log-generator"],
    name: "nginx-error",
    fmt: (c) => {
      const d = new Date(c.t);
      return `${d.getUTCFullYear()}/${pad(d.getUTCMonth() + 1)}/${pad(d.getUTCDate())} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())} [${c.level === "ERROR" ? "error" : c.level === "WARN" ? "warn" : "notice"}] ${c.x.int(100, 9999)}#0: *${c.x.int(1, 99999)} ${c.x.pick(["connect() failed (111: Connection refused) while connecting to upstream", 'open() "/usr/share/nginx/html/missing" failed (2: No such file or directory)', "upstream timed out (110: Connection timed out)"])}, client: ${c.ip}, server: example.test, request: "${c.method} ${c.path} HTTP/1.1"`;
    },
  }),
  "apache-access-log-generator": logTool({
    what: ["Apache access log lines (combined)", "បន្ទាត់កំណត់ហេតុចូលប្រើ Apache (combined)"],
    related: ["nginx-access-log-generator", "apache-error-log-generator", "http-request-log-generator"],
    name: "apache-access",
    fmt: (c) =>
      `${c.ip} - ${c.user} [${clf(c.t)}] "${c.method} ${c.path} HTTP/1.1" ${c.status} ${c.bytes} "https://example.test/" "${c.ua}"`,
  }),
  "apache-error-log-generator": logTool({
    what: ["Apache error log lines", "បន្ទាត់កំណត់ហេតុកំហុស Apache"],
    related: ["apache-access-log-generator", "nginx-error-log-generator", "http-error-log-generator"],
    name: "apache-error",
    fmt: (c) =>
      `[${new Date(c.t).toUTCString().slice(0, 3)} ${MON[new Date(c.t).getUTCMonth()]} ${pad(new Date(c.t).getUTCDate())} ${new Date(c.t).toISOString().slice(11, 19)}.${pad(c.x.int(0, 999), 3)}000 ${new Date(c.t).getUTCFullYear()}] [${c.level === "ERROR" ? "error" : "warn"}] [pid ${c.x.int(100, 9999)}] [client ${c.ip}:${c.x.int(30000, 65000)}] ${c.x.pick(["AH01630: client denied by server configuration", "File does not exist: /var/www/html/missing", "AH00124: Request exceeded the limit of 10 internal redirects"])}`,
  }),
  "spring-boot-log-generator": logTool({
    what: ["Spring Boot log lines", "បន្ទាត់កំណត់ហេតុ Spring Boot"],
    related: ["java-exception-log-generator", "application-log-generator", "structured-log-generator"],
    name: "spring-boot",
    fmt: (c) =>
      `${iso(c.t).replace("Z", "").replace("T", " ")}  ${c.level.padEnd(5)} ${c.x.int(1000, 9999)} --- [${c.x.pick(["main", "http-nio-8080-exec-1", "scheduling-1", "task-2"])}] ${c.x.pick(["c.example.demo.OrderService", "o.s.web.servlet.DispatcherServlet", "com.zaxxer.hikari.HikariPool"])} : ${c.msg}`,
  }),
  "java-exception-log-generator": logTool({
    what: ["Java exception stack traces", "ដានស្តាក់ការលើកលែង Java"],
    related: ["spring-boot-log-generator", "python-error-log-generator", "node-js-log-generator"],
    name: "java-exception",
    fmt: (c) => {
      const [ex, msg] = c.x.pick([
        ["java.lang.NullPointerException", 'Cannot invoke "com.example.demo.model.Order.getId()" because "order" is null'],
        ["java.sql.SQLException", "Connection refused: could not reach jdbc:postgresql://db.example.test:5432/orders"],
        ["java.io.IOException", "Connection reset by peer"],
        ["java.lang.IllegalStateException", "Order is already shipped and cannot be changed"],
      ]);
      return `${iso(c.t)} ERROR ${ex}: ${msg}\n\tat com.example.demo.service.OrderService.place(OrderService.java:${c.x.int(20, 300)})\n\tat com.example.demo.web.OrderController.create(OrderController.java:${c.x.int(20, 120)})\n\tat java.base/java.lang.Thread.run(Thread.java:1583)`;
    },
  }),
  "python-error-log-generator": logTool({
    what: ["Python tracebacks", "ដានកំហុស Python"],
    related: ["java-exception-log-generator", "node-js-log-generator", "application-log-generator"],
    name: "python-error",
    fmt: (c) =>
      `${iso(c.t)} ERROR Traceback (most recent call last):\n  File "/app/main.py", line ${c.x.int(5, 200)}, in handle\n    result = service.run(payload)\n  File "/app/service.py", line ${c.x.int(5, 200)}, in run\n    raise ${c.x.pick(["ValueError", "KeyError", "TimeoutError", "RuntimeError"])}("${failure(c)}")`,
  }),
  "node-js-log-generator": logTool({
    what: ["Node.js log lines (pino style)", "បន្ទាត់កំណត់ហេតុ Node.js (បែប pino)"],
    related: ["json-log-generator", "application-log-generator", "python-error-log-generator"],
    name: "nodejs",
    json: true,
    fmt: (c) => ({
      level: ({ DEBUG: 20, INFO: 30, WARN: 40, ERROR: 50 } as Record<string, number>)[c.level],
      time: c.t,
      pid: c.x.int(1000, 9999),
      hostname: "web-01",
      reqId: hex(c.x, 8),
      msg: c.msg,
    }),
  }),
  "postgresql-log-generator": logTool({
    what: ["PostgreSQL log lines", "បន្ទាត់កំណត់ហេតុ PostgreSQL"],
    related: ["mysql-log-generator", "application-log-generator", "audit-log-generator"],
    name: "postgresql",
    fmt: (c) =>
      `${iso(c.t).replace("T", " ").replace("Z", " UTC")} [${c.x.int(100, 9999)}] ${c.level === "ERROR" ? "ERROR" : "LOG"}:  ${c.level === "ERROR" ? c.x.pick(['duplicate key value violates unique constraint "users_email_key"', 'relation "orders" does not exist', "deadlock detected"]) : `duration: ${c.x.float(0.1, 900).toFixed(3)} ms  statement: SELECT * FROM orders WHERE id = ${c.x.int(1, 9999)};`}`,
  }),
  "mysql-log-generator": logTool({
    what: ["MySQL log lines", "បន្ទាត់កំណត់ហេតុ MySQL"],
    related: ["postgresql-log-generator", "application-log-generator", "audit-log-generator"],
    name: "mysql",
    fmt: (c) =>
      `${iso(c.t)} ${c.x.int(1, 99)} [${c.level === "ERROR" ? "ERROR" : c.level === "WARN" ? "Warning" : "Note"}] [MY-${pad(c.x.int(10000, 15000), 6)}] [Server] ${c.x.pick(["Aborted connection to db: 'shop' user: 'app'", "Slow query: SELECT * FROM orders", "InnoDB: Buffer pool resized", "Access denied for user 'app'@'192.0.2.7'"])}`,
  }),
  "docker-log-generator": logTool({
    what: ["Docker container logs", "កំណត់ហេតុកុងតឺន័រ Docker"],
    related: ["kubernetes-log-generator", "application-log-generator", "json-log-generator"],
    name: "docker",
    json: true,
    fmt: (c) => ({
      log: `${c.level} ${c.msg}\n`,
      stream: c.level === "ERROR" ? "stderr" : "stdout",
      time: iso(c.t),
      container: `${c.service}-${hex(c.x, 4)}`,
    }),
  }),
  "kubernetes-log-generator": logTool({
    what: ["Kubernetes pod logs", "កំណត់ហេតុ pod Kubernetes"],
    related: ["docker-log-generator", "json-log-generator", "incident-test-data-generator"],
    name: "kubernetes",
    fmt: (c) => {
      const level = c.level === "ERROR" ? "E" : c.level === "WARN" ? "W" : "I";
      const date = new Date(c.t);
      const prefix = `${iso(c.t)} ${level}${pad(date.getUTCMonth() + 1)}${pad(date.getUTCDate())} ${c.x.int(1, 99)} ${c.x.pick(["kubelet.go", "controller.go", "reconciler.go"])}:${c.x.int(10, 900)}] pod=default/${c.service}-${hex(c.x, 5)}`;
      const message =
        level === "E"
          ? "Back-off restarting failed container"
          : level === "W"
            ? "Readiness probe failed"
            : c.x.pick(["Pod started", "Successfully pulled image"]);
      return `${prefix} ${message}`;
    },
  }),
  "linux-syslog-generator": logTool({
    what: ["Linux syslog lines", "បន្ទាត់ syslog Linux"],
    related: ["server-log-generator", "authentication-log-generator", "security-event-log-generator"],
    name: "syslog",
    fmt: (c) =>
      `${sysTs(c.t)} web-01 ${c.x.pick(["sshd", "systemd", "cron", "kernel", "nginx"])}[${c.x.int(100, 9999)}]: ${c.x.pick(c.level === "ERROR" ? SYSLOG_ERRORS : SYSLOG_OK)}`,
  }),
  "windows-event-log-test-data-generator": rec({
    fields:
      "EventID:pick(4624;4625;4634;4672;7036;1000),Level:pick(Information;Warning;Error),Computer:hostname,Channel:pick(Security;System;Application)",
    count: 10,
    what: ["Windows event log records", "កំណត់ត្រាព្រឹត្តិការណ៍ Windows"],
    related: ["authentication-log-generator", "security-event-log-generator", "audit-log-generator"],
    refs: ["http"],
    name: "windows-events",
    post: (rows, run) =>
      rows.map((r, i) => ({
        TimeCreated: iso(ts0(run, i)),
        ...r,
        Provider: r.Channel === "Security" ? "Microsoft-Windows-Security-Auditing" : "Service Control Manager",
        RecordId: 1000 + i,
        Message: `Synthetic event ${r.EventID}`,
      })),
  }),
  "json-log-generator": logTool({
    what: ["JSON log lines", "បន្ទាត់កំណត់ហេតុ JSON"],
    related: ["structured-log-generator", "node-js-log-generator", "application-log-generator"],
    name: "json-log",
    json: true,
    fmt: (c) => ({
      timestamp: iso(c.t),
      level: c.level,
      service: c.service,
      message: c.msg,
      requestId: hex(c.x, 12),
      user: c.user,
      durationMs: c.x.int(1, 2500),
    }),
  }),
  "structured-log-generator": logTool({
    what: ["logfmt structured log lines", "បន្ទាត់កំណត់ហេតុរចនាសម្ព័ន្ធ logfmt"],
    related: ["json-log-generator", "application-log-generator", "http-request-log-generator"],
    name: "structured",
    fmt: (c) =>
      `time=${iso(c.t)} level=${c.level.toLowerCase()} service=${c.service} msg="${c.msg}" user=${c.user} duration_ms=${c.x.int(1, 2500)} request_id=${hex(c.x, 12)}`,
  }),
  "audit-log-generator": rec({
    fields:
      "actor:username,action:pick(create;update;delete;login;export;permission-change),resource:pick(user;order;invoice;setting;report),ip:docIp",
    count: 12,
    what: ["audit log entries", "ធាតុកំណត់ហេតុសវនកម្ម"],
    related: ["authentication-log-generator", "security-event-log-generator", "application-log-generator"],
    refs: ["owasp"],
    name: "audit",
    post: (rows, run) =>
      rows.map((r, i) => ({
        time: iso(ts0(run, i, 60000)),
        ...r,
        resourceId: run.rng.fork(`r${i}`).int(1, 9999),
        result: run.rng.fork(`o${i}`).pick(["success", "success", "success", "denied"]),
      })),
  }),
  "authentication-log-generator": rec({
    fields: "user:username,ip:docIp,userAgent",
    count: 12,
    what: ["authentication log entries", "ធាតុកំណត់ហេតុការផ្ទៀងផ្ទាត់"],
    related: ["security-event-log-generator", "audit-log-generator", "mock-user-session-generator"],
    refs: ["owasp"],
    name: "auth-log",
    post: (rows, run) =>
      rows.map((r, i) => {
        const x = run.rng.fork(`au${i}`);
        const ok = x.bool(0.75);
        return {
          time: iso(ts0(run, i, 30000)),
          event: ok ? "login.success" : "login.failure",
          ...r,
          method: x.pick(["password", "password", "sso", "mfa-totp"]),
          reason: ok ? null : x.pick(["bad-password", "unknown-user", "account-locked", "mfa-failed"]),
        };
      }),
  }),
  "security-event-log-generator": rec({
    fields: "src:docIp,dst:privateIp",
    count: 12,
    what: ["security event records", "កំណត់ត្រាព្រឹត្តិការណ៍សុវត្ថិភាព"],
    related: ["cef-log-generator", "authentication-log-generator", "audit-log-generator"],
    refs: ["owasp"],
    name: "security-events",
    post: (rows, run) =>
      rows.map((r, i) => {
        const x = run.rng.fork(`se${i}`);
        const [type, sev] = x.pick([
          ["port-scan", 5],
          ["brute-force", 7],
          ["sql-injection-attempt", 8],
          ["malware-signature", 9],
          ["policy-violation", 3],
        ] as [string, number][]);
        return { time: iso(ts0(run, i, 20000)), type, severity: sev, ...r, action: x.pick(["blocked", "alerted", "allowed"]) };
      }),
  }),
  "cef-log-generator": logTool({
    what: ["CEF (Common Event Format) lines", "បន្ទាត់ CEF (Common Event Format)"],
    related: ["leef-log-generator", "security-event-log-generator", "audit-log-generator"],
    name: "cef",
    fmt: (c) => {
      // errorPercent picks how many events are severe (7 and above).
      const [sig, nm, sev] = c.x.pick(
        (
          [
            ["100", "Login failed", 5],
            ["200", "Port scan detected", 7],
            ["300", "Malware blocked", 9],
            ["400", "Policy change", 3],
          ] as [string, string, number][]
        ).filter(([, , s]) => s >= 7 === (c.level === "ERROR")),
      );
      return `CEF:0|ExampleVendor|TestSIEM|1.0|${sig}|${nm}|${sev}|src=${c.ip} dst=10.0.${c.x.int(0, 255)}.${c.x.int(1, 254)} spt=${c.x.int(1024, 65535)} dpt=${c.x.pick([22, 80, 443, 3389])} suser=${c.user} rt=${c.t}`;
    },
  }),
  "leef-log-generator": logTool({
    what: ["LEEF (Log Event Extended Format) lines", "បន្ទាត់ LEEF (Log Event Extended Format)"],
    related: ["cef-log-generator", "security-event-log-generator", "audit-log-generator"],
    name: "leef",
    fmt: (c) =>
      `LEEF:2.0|ExampleVendor|TestSIEM|1.0|${c.x.pick(["login", "scan", "malware", "policy"])}|^|src=${c.ip}^dst=10.0.${c.x.int(0, 255)}.${c.x.int(1, 254)}^usrName=${c.user}^devTime=${iso(c.t)}^sev=${c.level === "ERROR" ? c.x.int(7, 10) : c.x.int(1, 6)}`,
  }),
  "http-request-log-generator": logTool({
    what: ["HTTP request log lines with timings", "បន្ទាត់កំណត់ហេតុសំណើ HTTP ជាមួយពេលវេលា"],
    related: ["nginx-access-log-generator", "http-error-log-generator", "api-latency-data-generator"],
    name: "http-requests-log",
    fmt: (c) => `${iso(c.t)} ${c.method} ${c.path} ${c.status} ${c.x.int(1, 2500)}ms ${c.bytes}B ${c.ip} "${c.ua}"`,
  }),
  "http-error-log-generator": logTool({
    what: ["HTTP error log lines (4xx/5xx)", "បន្ទាត់កំណត់ហេតុកំហុស HTTP (4xx/5xx)"],
    related: ["http-request-log-generator", "nginx-error-log-generator", "api-error-response-generator"],
    name: "http-errors-log",
    fmt: (c) => {
      const s = c.x.pick([400, 401, 403, 404, 408, 429, 500, 502, 503, 504]);
      return `${iso(c.t)} ${c.method} ${c.path} ${s} ${B.HTTP_STATUS.find((h) => h[0] === s)?.[1]} client=${c.ip} trace=${hex(c.x, 16)}`;
    },
  }),
  "application-metrics-generator": rec({
    fields: "service:pick(api;auth;billing;orders;search)",
    count: 12,
    what: ["application metrics snapshots", "រូបថតមេទ្រិកកម្មវិធី"],
    related: ["cpu-usage-data-generator", "api-latency-data-generator", "monitoring-dashboard-dataset-generator"],
    refs: ["distributions"],
    name: "app-metrics",
    post: (rows, run) =>
      rows.map((r, i) => {
        const x = run.rng.fork(`am${i}`);
        return {
          time: iso(ts0(run, i, 60000)),
          ...r,
          requestsPerSecond: x.int(5, 900),
          errorRatePercent: +x.float(0, 5).toFixed(2),
          p50Ms: x.int(5, 80),
          p95Ms: x.int(80, 400),
          p99Ms: x.int(400, 1500),
          activeConnections: x.int(1, 800),
        };
      }),
  }),
  "cpu-usage-data-generator": series({
    name: "cpu",
    metric: "cpu_usage_percent",
    unit: "%",
    base: [10, 70],
    max: 100,
    what: ["CPU usage over time", "ការប្រើប្រាស់ CPU តាមពេលវេលា"],
    related: ["memory-usage-data-generator", "disk-usage-data-generator", "monitoring-dashboard-dataset-generator"],
    extra: { cores: () => 8 },
  }),
  "memory-usage-data-generator": series({
    name: "memory",
    metric: "memory_used_percent",
    unit: "%",
    base: [30, 80],
    max: 100,
    what: ["memory usage over time", "ការប្រើប្រាស់ទំនាក់ទំនងចងចាំតាមពេលវេលា"],
    related: ["cpu-usage-data-generator", "disk-usage-data-generator", "application-metrics-generator"],
    extra: { totalGb: () => 16 },
  }),
  "disk-usage-data-generator": series({
    name: "disk",
    metric: "disk_used_percent",
    unit: "%",
    base: [40, 70],
    max: 100,
    what: ["disk usage over time", "ការប្រើប្រាស់ថាសតាមពេលវេលា"],
    related: ["cpu-usage-data-generator", "memory-usage-data-generator", "network-usage-data-generator"],
    extra: { mount: () => "/var" },
  }),
  "network-usage-data-generator": series({
    name: "network",
    metric: "network_throughput_mbps",
    unit: "Mbps",
    base: [5, 300],
    what: ["network throughput over time", "កម្រិតបញ្ជូនបណ្តាញតាមពេលវេលា"],
    related: ["network-traffic-test-data-generator", "cpu-usage-data-generator", "api-latency-data-generator"],
    extra: { iface: () => "eth0", errors: (x) => x.int(0, 3) },
  }),
  "api-latency-data-generator": series({
    name: "latency",
    metric: "api_latency_ms",
    unit: "ms",
    base: [20, 250],
    what: ["API latency over time", "ភាពយឺតរបស់ API តាមពេលវេលា"],
    related: ["application-metrics-generator", "http-request-log-generator", "cpu-usage-data-generator"],
    extra: { endpoint: (x) => x.pick(B.API_PATHS), status: (x) => x.pick([200, 200, 200, 500]) },
  }),
  "monitoring-dashboard-dataset-generator": {
    options: [n("points", 30, 2, 5000), { name: "seed", type: "text", default: "" }, n("intervalSeconds", 60, 1, 86400)],
    samples: [
      { points: 5, seed: "demo", intervalSeconds: 60 },
      { points: 6, seed: "fast", intervalSeconds: 10 },
    ],
    related: ["cpu-usage-data-generator", "application-metrics-generator", "incident-test-data-generator"],
    refs: ["distributions"],
    what: ["a multi-metric monitoring dataset", "សំណុំទិន្នន័យតាមដានច្រើនមេទ្រិក"],
    run: (o) => {
      const run = startRun(o, { count: 1, format: "json" });
      const pts = o.int("points", 30, 2, 5000);
      const step = o.int("intervalSeconds", 60, 1, 86400) * 1000;
      const rows = Array.from({ length: pts }, (_, i) => {
        const x = run.rng.fork(`d${i}`);
        return {
          time: iso(run.anchor - (pts - i) * step),
          cpu: +x.float(5, 90).toFixed(1),
          memory: +x.float(30, 85).toFixed(1),
          disk: +x.float(40, 70).toFixed(1),
          networkMbps: +x.float(2, 300).toFixed(1),
          requestsPerSecond: x.int(5, 900),
          p95Ms: x.int(40, 600),
          errorRatePercent: +x.float(0, 5).toFixed(2),
        };
      });
      return text(
        JSON.stringify({ host: "web-01.example.test", interval_s: step / 1000, series: rows }, null, 2),
        "monitoring.json",
        { seed: run.seed, points: pts },
        "application/json",
      );
    },
  },
  "incident-test-data-generator": rec({
    fields: "incidentId:seq(1),title:sentence(5),service:pick(api;auth;billing;orders;search;gateway),assignee:fullName",
    what: ["incident records", "កំណត់ត្រាឧប្បត្តិហេតុ"],
    related: ["monitoring-dashboard-dataset-generator", "security-event-log-generator", "application-log-generator"],
    name: "incidents",
    post: (rows, run) =>
      rows.map((r, i) => {
        const x = run.rng.fork(`inc${i}`);
        const start = run.anchor - x.int(1, 30) * 86400000;
        const dur = x.int(5, 600);
        const severity = x.pick(["SEV1", "SEV2", "SEV3", "SEV4"]);
        const status = x.pick(["resolved", "resolved", "investigating", "monitoring"]);
        const rootCause = x.pick(["bad deploy", "database saturation", "expired certificate", "third-party outage", "config error"]);
        // An incident still under investigation has no end and no known cause yet.
        const open = status === "investigating";
        return {
          ...r,
          severity,
          status,
          startedAt: iso(start),
          resolvedAt: open ? null : iso(start + dur * 60000),
          durationMinutes: open ? null : dur,
          rootCause: open ? null : rootCause,
        };
      }),
  }),
};
