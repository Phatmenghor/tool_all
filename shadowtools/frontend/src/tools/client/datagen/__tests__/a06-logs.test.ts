/* A06: every log generator line is parsed with the published layout of that log format (Apache/nginx combined, syslog
 * RFC 3164, CEF, LEEF 2.0, logfmt, pino, Docker json-file, klog, PostgreSQL, MySQL 8). Timestamps must be real and in
 * order, addresses reserved documentation ones, and errorPercent 0 / 100 must give no / only error lines. */
import { STATUS_CODES } from "node:http";
import { describe, expect, it } from "vitest";
import { DG_ENGINES } from "..";
import { isDocIp, isPrivateIp } from "./a06-validators";

const gen = async (slug: string, errorPercent: number, format = "lines", seed = "a06") =>
  ((await DG_ENGINES[slug]({ options: { count: 80, seed, errorPercent, format }, text: "" })) as { text: string }).text.trimEnd();

const MONTHS = "Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split(" ");
const IP = "(\\d+\\.\\d+\\.\\d+\\.\\d+)";
const ISO = "(\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}:\\d{2}\\.\\d{3}Z)";
const REQ = '"(GET|POST|PUT|PATCH|DELETE) (/[^ "]*) HTTP/1\\.1"';
const time = (s: string) => {
  const t = Date.parse(s);
  expect(Number.isNaN(t), s).toBe(false);
  return t;
};
const match = (line: string, pattern: string) => {
  const m = new RegExp(`^${pattern}$`, "s").exec(line);
  expect(m, line).not.toBeNull();
  return m!;
};
const clf = (s: string) => {
  const [, d, mon, y, clock] = match(s, "(\\d{2})/(\\w{3})/(\\d{4}):(\\d{2}:\\d{2}:\\d{2}) \\+0000");
  return time(`${y}-${String(MONTHS.indexOf(mon) + 1).padStart(2, "0")}-${d}T${clock}Z`);
};
const httpStatus = (s: string) => {
  expect(STATUS_CODES[+s], s).toBeDefined();
  return +s >= 400;
};

/* Each parser returns the line's time and whether the line reports an error. */
type Parsed = { t: number; error: boolean };
const PARSERS: Record<string, (l: string) => Parsed> = {
  "application-log-generator": (l) => {
    const m = match(l, `${ISO} (INFO|DEBUG|WARN|ERROR) +\\[\\w+\\] .+ user=user\\d+ requestId=[0-9a-f]{12}`);
    return { t: time(m[1]), error: m[2] === "ERROR" };
  },
  "server-log-generator": (l) => {
    const m = match(l, `${ISO} web-01 \\w+\\[\\d+\\]: (INFO|DEBUG|WARN|ERROR) .+`);
    return { t: time(m[1]), error: m[2] === "ERROR" };
  },
  "nginx-access-log-generator": (l) => {
    const m = match(l, `${IP} - - \\[([^\\]]+)\\] ${REQ} (\\d{3}) \\d+ "-" "[^"]+"`);
    expect(isDocIp(m[1])).toBe(true);
    return { t: clf(m[2]), error: httpStatus(m[5]) };
  },
  "apache-access-log-generator": (l) => {
    const m = match(l, `${IP} - user\\d+ \\[([^\\]]+)\\] ${REQ} (\\d{3}) \\d+ "https://example\\.test/" "[^"]+"`);
    expect(isDocIp(m[1])).toBe(true);
    return { t: clf(m[2]), error: httpStatus(m[5]) };
  },
  "nginx-error-log-generator": (l) => {
    const m = match(
      l,
      `(\\d{4})/(\\d\\d)/(\\d\\d) (\\d\\d:\\d\\d:\\d\\d) \\[(error|warn|notice)\\] \\d+#0: \\*\\d+ .+, client: ${IP}, server: example\\.test, request: ${REQ}`,
    );
    expect(isDocIp(m[6])).toBe(true);
    return { t: time(`${m[1]}-${m[2]}-${m[3]}T${m[4]}Z`), error: m[5] === "error" };
  },
  "apache-error-log-generator": (l) => {
    const m = match(
      l,
      `\\[(\\w{3}) (\\w{3}) (\\d\\d) (\\d\\d:\\d\\d:\\d\\d)\\.\\d{6} (\\d{4})\\] \\[(error|warn)\\] \\[pid \\d+\\] \\[client ${IP}:\\d+\\] .+`,
    );
    const t = time(`${m[5]}-${String(MONTHS.indexOf(m[2]) + 1).padStart(2, "0")}-${m[3]}T${m[4]}Z`);
    expect(new Intl.DateTimeFormat("en", { weekday: "short", timeZone: "UTC" }).format(t)).toBe(m[1]);
    return { t, error: m[6] === "error" };
  },
  "spring-boot-log-generator": (l) => {
    const m = match(
      l,
      `(\\d{4}-\\d\\d-\\d\\d) (\\d\\d:\\d\\d:\\d\\d\\.\\d{3}) +(INFO|DEBUG|WARN|ERROR) +\\d+ --- \\[[\\w-]+\\] [\\w.]+ : .+`,
    );
    return { t: time(`${m[1]}T${m[2]}Z`), error: m[3] === "ERROR" };
  },
  "java-exception-log-generator": (l) => {
    const m = match(
      l,
      `${ISO} ERROR (java\\.[\\w.]+(?:Exception)): (Cannot invoke .+|Connection refused: .+|Connection reset by peer|Order is already shipped and cannot be changed|Connection refused|Timeout after \\d+ ms|Null value in required field|Out of memory|Disk quota exceeded|Invalid token)(\\n\\tat [\\w./$]+\\([\\w]+\\.java:\\d+\\)){3}`,
    );
    return { t: time(m[1]), error: true };
  },
  "python-error-log-generator": (l) => {
    const m = match(
      l,
      `${ISO} ERROR Traceback \\(most recent call last\\):\\n  File "[^"]+", line \\d+, in \\w+\\n    [^\\n]+\\n  File "[^"]+", line \\d+, in \\w+\\n    raise \\w+Error\\("(Connection refused|Timeout after \\d+ ms|Null value in required field|Out of memory|Disk quota exceeded|Invalid token)"\\)`,
    );
    return { t: time(m[1]), error: true };
  },
  "node-js-log-generator": (l) => {
    const o = JSON.parse(l);
    expect([20, 30, 40, 50]).toContain(o.level);
    expect([typeof o.pid, typeof o.hostname, typeof o.msg]).toEqual(["number", "string", "string"]);
    return { t: o.time, error: o.level === 50 };
  },
  "json-log-generator": (l) => {
    const o = JSON.parse(l);
    expect(["INFO", "DEBUG", "WARN", "ERROR"]).toContain(o.level);
    expect(o.requestId).toMatch(/^[0-9a-f]{12}$/);
    return { t: time(o.timestamp), error: o.level === "ERROR" };
  },
  "docker-log-generator": (l) => {
    const o = JSON.parse(l);
    expect(o.log.endsWith("\n")).toBe(true);
    expect(o.stream).toBe(o.log.startsWith("ERROR ") ? "stderr" : "stdout");
    return { t: time(o.time), error: o.stream === "stderr" };
  },
  "structured-log-generator": (l) => {
    const m = match(
      l,
      `time=${ISO} level=(info|debug|warn|error) service=\\w+ msg="[^"]+" user=user\\d+ duration_ms=\\d+ request_id=[0-9a-f]{12}`,
    );
    return { t: time(m[1]), error: m[2] === "error" };
  },
  "kubernetes-log-generator": (l) => {
    const m = match(l, `${ISO} ([IWE])(\\d{4}) \\d+ \\w+\\.go:\\d+\\] pod=default/[a-z]+-[0-9a-f]{5} (.+)`);
    expect(m[3]).toBe(m[1].slice(5, 7) + m[1].slice(8, 10));
    expect(m[4]).toMatch(
      {
        I: /^(Pod started|Successfully pulled image)$/,
        W: /^Readiness probe failed$/,
        E: /^Back-off restarting failed container$/,
      }[m[2] as "I" | "W" | "E"],
    );
    return { t: time(m[1]), error: m[2] === "E" };
  },
  "linux-syslog-generator": (l) => {
    const m = match(l, "(\\w{3}) ([ \\d]\\d) (\\d\\d:\\d\\d:\\d\\d) web-01 \\w+\\[\\d+\\]: (.+)");
    const month = MONTHS.indexOf(m[1]) + 1;
    expect(month).toBeGreaterThan(0);
    const t = time(`${month === 12 ? 2025 : 2026}-${String(month).padStart(2, "0")}-${m[2].trim().padStart(2, "0")}T${m[3]}Z`);
    return { t, error: /^(Out of memory|Failed )/.test(m[4]) };
  },
  "postgresql-log-generator": (l) => {
    const m = match(l, "(\\d{4}-\\d\\d-\\d\\d) (\\d\\d:\\d\\d:\\d\\d\\.\\d{3}) UTC \\[\\d+\\] (LOG|ERROR):  (.+)");
    if (m[3] === "LOG") expect(m[4]).toMatch(/^duration: \d+\.\d{3} ms {2}statement: SELECT .+;$/);
    return { t: time(`${m[1]}T${m[2]}Z`), error: m[3] === "ERROR" };
  },
  "mysql-log-generator": (l) => {
    const m = match(l, `${ISO} \\d+ \\[(ERROR|Warning|Note)\\] \\[MY-\\d{6}\\] \\[Server\\] .+`);
    return { t: time(m[1]), error: m[2] === "ERROR" };
  },
  "cef-log-generator": (l) => {
    // CEF:Version|Device Vendor|Device Product|Device Version|Signature ID|Name|Severity|Extension
    const parts = l.split("|");
    expect(parts).toHaveLength(8);
    expect(parts[0]).toBe("CEF:0");
    const ext = Object.fromEntries(parts[7].split(" ").map((kv) => kv.split("=")));
    expect(isDocIp(ext.src) && isPrivateIp(ext.dst), l).toBe(true);
    expect(+ext.spt >= 1024 && +ext.spt <= 65535 && +ext.dpt > 0).toBe(true);
    expect(+parts[6] >= 0 && +parts[6] <= 10).toBe(true);
    return { t: +ext.rt, error: +parts[6] >= 7 };
  },
  "leef-log-generator": (l) => {
    // LEEF:2.0|Vendor|Product|Version|EventID|Delimiter|attributes
    const parts = l.split("|");
    expect(parts).toHaveLength(7);
    expect([parts[0], parts[5]]).toEqual(["LEEF:2.0", "^"]);
    const ext = Object.fromEntries(parts[6].split("^").map((kv) => kv.split("=")));
    expect(isDocIp(ext.src) && isPrivateIp(ext.dst), l).toBe(true);
    return { t: time(ext.devTime), error: +ext.sev >= 7 };
  },
  "http-request-log-generator": (l) => {
    const m = match(l, `${ISO} (GET|POST|PUT|PATCH|DELETE) /\\S* (\\d{3}) \\d+ms \\d+B ${IP} "[^"]+"`);
    expect(isDocIp(m[4])).toBe(true);
    return { t: time(m[1]), error: httpStatus(m[3]) };
  },
  "http-error-log-generator": (l) => {
    const m = match(l, `${ISO} (GET|POST|PUT|PATCH|DELETE) /\\S* (\\d{3}) ([A-Za-z -]+) client=${IP} trace=[0-9a-f]{16}`);
    expect(m[4]).toBe(STATUS_CODES[+m[3]]);
    expect(isDocIp(m[5])).toBe(true);
    return { t: time(m[1]), error: httpStatus(m[3]) };
  },
};
/* These are error logs by name, so every line is an error whatever errorPercent says. */
const ALWAYS_ERRORS = new Set(["java-exception-log-generator", "python-error-log-generator", "http-error-log-generator"]);
const records = (slug: string, text: string) =>
  /exception|python-error/.test(slug) ? text.split(/\n(?=\d{4}-\d\d-\d\dT)/) : text.split("\n");

describe("a06 log generators", () => {
  for (const [slug, parse] of Object.entries(PARSERS))
    it(`[${slug}] lines follow the format, are ordered and honour errorPercent`, async () => {
      for (const pct of [0, 30, 100]) {
        const text = await gen(slug, pct);
        const lines = records(slug, text).map(parse);
        expect(lines).toHaveLength(80);
        lines.reduce((last, l) => (expect(l.t).toBeGreaterThanOrEqual(last), l.t), 0);
        const errors = lines.filter((l) => l.error).length;
        if (ALWAYS_ERRORS.has(slug)) expect(errors).toBe(80);
        else if (pct === 0) expect(errors).toBe(0);
        else if (pct === 100) expect(errors).toBe(80);
        else expect(errors > 5 && errors < 55, `${errors} of 80`).toBe(true);
        expect(await gen(slug, pct)).toBe(text);
        expect(await gen(slug, pct, "lines", "other")).not.toBe(text);
      }
      // The JSON form wraps the very same lines, one object per line.
      const asJson = (await gen(slug, 30, "json")).split("\n").map((l) => JSON.parse(l));
      if (asJson[0].line !== undefined) expect(asJson.map((o) => o.line).join("\n")).toBe(await gen(slug, 30));
      else expect(asJson).toHaveLength(80);
    });
});
