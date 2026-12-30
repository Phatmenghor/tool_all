/* Agent B: parser for `docker logs` output (plain, `-t` timestamps, json-file raw lines and structured JSON application logs) and
 * for `docker stats`/`docker events` output. Pure functions; the text is never executed or sent anywhere. */
import { LIMITS, arr, cell, fail, isObj, num, obj, parseBytes, parseTable, str, type Json } from "./b-kit";

export const LEVELS = ["trace", "debug", "info", "notice", "warn", "error", "fatal"] as const;
export type Level = (typeof LEVELS)[number] | "unknown";
export const levelRank = (l: Level): number => (l === "unknown" ? -1 : LEVELS.indexOf(l));
const ANSI = /\u001b\[[0-9;?]*[ -/]*[@-~]/g;
export const stripAnsi = (s: string): string => s.replace(ANSI, "");

export interface LogLine {
  n: number;
  ts: number | null;
  tsRaw: string;
  stream: string;
  level: Level;
  msg: string;
  json: Json | null;
  raw: string;
}
const ISO = /^(\d{4}-\d{2}-\d{2})[T ](\d{2}:\d{2}:\d{2})(?:[.,](\d{1,9}))?(Z|[+-]\d{2}:?\d{2})?\s?/;
export function parseTs(s: string): number | null {
  const m = ISO.exec(s.trim());
  if (m) {
    const zone = m[4] ? (m[4] === "Z" ? "Z" : m[4].length === 5 ? `${m[4].slice(0, 3)}:${m[4].slice(3)}` : m[4]) : "Z";
    const t = Date.parse(`${m[1]}T${m[2]}.${(m[3] ?? "0").padEnd(3, "0").slice(0, 3)}${zone}`);
    return Number.isNaN(t) ? null : t;
  }
  return null;
}
const numTs = (v: unknown): number | null => {
  if (typeof v === "number" && Number.isFinite(v)) return v > 1e14 ? Math.round(v / 1e6) : v > 1e11 ? v : v > 1e8 ? v * 1000 : null;
  if (typeof v === "string") return parseTs(v) ?? (/^\d{9,19}(\.\d+)?$/.test(v) ? numTs(Number(v)) : null);
  return null;
};
const LEVEL_MAP: Record<string, Level> = {
  trace: "trace",
  debug: "debug",
  dbg: "debug",
  info: "info",
  information: "info",
  notice: "notice",
  warn: "warn",
  warning: "warn",
  wrn: "warn",
  error: "error",
  err: "error",
  severe: "error",
  fatal: "fatal",
  critical: "fatal",
  crit: "fatal",
  panic: "fatal",
  emerg: "fatal",
  alert: "fatal",
};
export function levelOf(msg: string): Level {
  const head = msg.slice(0, 160);
  const kv = /\b(?:level|lvl|severity|loglevel)["']?\s*[=:]\s*["']?([A-Za-z]+)/i.exec(head);
  if (kv && LEVEL_MAP[kv[1].toLowerCase()]) return LEVEL_MAP[kv[1].toLowerCase()];
  const br = /[[(<]\s*(trace|debug|info|notice|warn(?:ing)?|error|err|fatal|critical|crit|panic)\s*[\])>]/i.exec(head);
  if (br) return LEVEL_MAP[br[1].toLowerCase()];
  const w = /\b(TRACE|DEBUG|INFO|NOTICE|WARN(?:ING)?|ERROR|ERR|FATAL|CRITICAL|PANIC)\b/.exec(head);
  if (w) return LEVEL_MAP[w[1].toLowerCase()];
  const l = /\b(error|fatal|panic|exception|failed)\b/i.exec(head);
  return l ? (/failed|exception/i.test(l[1]) ? "error" : LEVEL_MAP[l[1].toLowerCase()]) : "unknown";
}

/** Parses log text into lines. At most LIMITS.maxItems lines; each line is clipped to 20,000 characters. */
export function parseLogs(text: string): LogLine[] {
  const rows = text.split(/\r?\n/);
  if (rows.length > LIMITS.maxItems + 1) fail("tooManyLines", { max: LIMITS.maxItems });
  const res: LogLine[] = [];
  rows.forEach((r0, i) => {
    let raw = stripAnsi(r0.length > 20000 ? r0.slice(0, 20000) : r0);
    if (raw.trim() === "") return;
    let stream = "";
    let ts: number | null = null;
    let tsRaw = "";
    let json: Json | null = null;
    const m = ISO.exec(raw);
    let msg = raw;
    if (m) {
      tsRaw = m[0].trim();
      ts = parseTs(tsRaw);
      msg = raw.slice(m[0].length);
    }
    const t = msg.trim();
    if (t.startsWith("{") && t.endsWith("}")) {
      try {
        const j: unknown = JSON.parse(t);
        if (isObj(j)) {
          json = j;
          if (typeof j.log === "string" && (j.stream !== undefined || j.time !== undefined)) {
            stream = str(j.stream);
            const tt = numTs(j.time);
            if (tt !== null) {
              ts = tt;
              tsRaw = str(j.time);
            }
            raw = j.log.replace(/\n$/, "");
            msg = raw;
            const inner = msg.trim();
            json = null;
            if (inner.startsWith("{") && inner.endsWith("}")) {
              try {
                const k: unknown = JSON.parse(inner);
                if (isObj(k)) json = k;
              } catch {
                /* plain text */
              }
            }
          }
        }
      } catch {
        json = null;
      }
    }
    let level: Level = "unknown";
    if (json) {
      const lv = str(json.level ?? json.severity ?? json.lvl ?? json.levelname ?? json.log_level);
      level = LEVEL_MAP[lv.toLowerCase()] ?? (lv ? levelOf(`level=${lv}`) : "unknown");
      const mm = json.message ?? json.msg ?? json.log ?? json.event;
      if (mm !== undefined) msg = str(mm);
      if (ts === null) {
        const tt = numTs(json.time ?? json.timestamp ?? json.ts ?? json["@timestamp"] ?? json.t);
        if (tt !== null) {
          ts = tt;
          tsRaw = str(json.time ?? json.timestamp ?? json.ts ?? json["@timestamp"] ?? json.t);
        }
      }
    }
    if (level === "unknown") level = levelOf(msg);
    res.push({ n: i + 1, ts, tsRaw, stream, level, msg, json, raw });
  });
  return res;
}
export const iso = (t: number): string => new Date(t).toISOString();
export function normalizeMsg(m: string): string {
  return m
    .replace(/\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi, "<uuid>")
    .replace(/\b0x[0-9a-f]+\b/gi, "<hex>")
    .replace(/\b[0-9a-f]{12,64}\b/gi, "<id>")
    .replace(/\b\d+(?:[.:]\d+)*\b/g, "<n>")
    .trim()
    .slice(0, 140);
}
export function countBy<T>(items: T[], key: (t: T) => string): [string, number][] {
  const m = new Map<string, number>();
  for (const i of items) m.set(key(i), (m.get(key(i)) ?? 0) + 1);
  return [...m.entries()].sort((a, b) => b[1] - a[1]);
}
/** Lines that continue the previous record: stack traces, indented lines. */
export const isContinuation = (m: string): boolean => /^(\s+at\s|\s+File\s|Traceback|Caused by:|\s{2,}\S|\t|\.\.\. \d+ more)/.test(m);

// ------------------------------------------------------------------------------------------------- docker stats
export interface StatRow {
  name: string;
  id: string;
  cpu: number;
  memUsed: number;
  memLimit: number;
  memPct: number;
  netIn: number;
  netOut: number;
  blkIn: number;
  blkOut: number;
  pids: number;
}
const pctNum = (s: string): number => {
  const n = Number(s.replace("%", "").trim());
  return Number.isFinite(n) ? n : 0;
};
const pair = (s: string): [number, number] => {
  const [a, b] = s.split("/").map((x) => x.trim());
  return [parseBytes(a ?? "") ?? 0, parseBytes(b ?? "") ?? 0];
};
export function parseStats(text: string): StatRow[] {
  const t = text.trim();
  if (t.startsWith("{")) {
    const rows: StatRow[] = [];
    for (const l of t.split(/\r?\n/).slice(0, LIMITS.maxItems)) {
      if (!l.trim()) continue;
      let j: unknown;
      try {
        j = JSON.parse(l);
      } catch {
        fail("bBadJson", { detail: "one JSON object per line expected (docker stats --format json)" });
      }
      const o = obj(j);
      const [mu, ml] = pair(str(o.MemUsage));
      const [ni, no] = pair(str(o.NetIO));
      const [bi, bo] = pair(str(o.BlockIO));
      rows.push({
        name: str(o.Name),
        id: str(o.ID ?? o.Container),
        cpu: pctNum(str(o.CPUPerc)),
        memUsed: mu,
        memLimit: ml,
        memPct: pctNum(str(o.MemPerc)),
        netIn: ni,
        netOut: no,
        blkIn: bi,
        blkOut: bo,
        pids: num(Number(str(o.PIDs))),
      });
    }
    if (rows.length === 0) fail("bNoData", { what: "docker stats row" });
    return rows;
  }
  const tb = parseTable(text);
  if (!tb.header.some((h) => /^CPU %$/i.test(h)))
    fail("bNoData", { what: "docker stats table (NAME, CPU %, MEM USAGE / LIMIT, MEM %, NET I/O, BLOCK I/O, PIDS)" });
  return tb.rows.map((r) => {
    const [mu, ml] = pair(cell(r, "MEM USAGE / LIMIT"));
    const [ni, no] = pair(cell(r, "NET I/O"));
    const [bi, bo] = pair(cell(r, "BLOCK I/O"));
    return {
      name: cell(r, "NAME"),
      id: cell(r, "CONTAINER ID", "ID", "CONTAINER"),
      cpu: pctNum(cell(r, "CPU %")),
      memUsed: mu,
      memLimit: ml,
      memPct: pctNum(cell(r, "MEM %")),
      netIn: ni,
      netOut: no,
      blkIn: bi,
      blkOut: bo,
      pids: Number(cell(r, "PIDS")) || 0,
    };
  });
}
export { arr };
