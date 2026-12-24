/* Parsers for nginx access logs (combined/main + key=value, JSON lines, LEEF 1.0/2.0, custom log_format) and error logs. */

export type LogFormat = "auto" | "combined" | "json" | "leef" | "custom";

export interface AccessRecord {
  ip: string;
  user: string | null;
  time: number | null;
  timeRaw: string | null;
  method: string;
  uri: string;
  path: string;
  protocol: string;
  status: number;
  bytes: number;
  referer: string | null;
  userAgent: string | null;
  requestTime: number | null;
  /** One entry per upstream attempt; null where nginx logged "-". */
  upstreamResponseTime: (number | null)[] | null;
  upstreamConnectTime: (number | null)[] | null;
  upstreamAddr: string | null;
  upstreamStatus: string | null;
  cache: string | null;
  host: string | null;
  xff: string | null;
  requestId: string | null;
  tls: string | null;
  raw: string;
}

export type ErrorLevel = "debug" | "info" | "notice" | "warn" | "error" | "crit" | "alert" | "emerg";

export interface ErrorRecord {
  time: number | null;
  timeRaw: string;
  level: ErrorLevel;
  pid: number;
  tid: number;
  cid: number | null;
  message: string;
  client: string | null;
  server: string | null;
  request: string | null;
  upstream: string | null;
  host: string | null;
  raw: string;
}

const MONTHS: Record<string, number> = {
  Jan: 0,
  Feb: 1,
  Mar: 2,
  Apr: 3,
  May: 4,
  Jun: 5,
  Jul: 6,
  Aug: 7,
  Sep: 8,
  Oct: 9,
  Nov: 10,
  Dec: 11,
};

/** Parse nginx $time_local ("23/Dec/2026:02:10:11 +0000") or ISO 8601 into epoch ms. */
export function parseLogTime(raw: string | null | undefined): number | null {
  if (!raw || raw === "-") return null;
  const s = raw.trim();
  // $msec (seconds with milliseconds) or a millisecond epoch.
  if (/^\d{10}(?:\.\d+)?$/.test(s)) return Math.round(Number(s) * 1000);
  if (/^\d{13}$/.test(s)) return Number(s);
  const m = /^(\d{1,2})\/([A-Z][a-z]{2})\/(\d{4}):(\d{2}):(\d{2}):(\d{2})(?:\s+([+-]\d{2})(\d{2}))?$/.exec(s);
  if (m) {
    const mon = MONTHS[m[2]!];
    if (mon === undefined) return null;
    const utc = Date.UTC(Number(m[3]), mon, Number(m[1]), Number(m[4]), Number(m[5]), Number(m[6]));
    if (m[7] && m[8]) {
      const sign = m[7].startsWith("-") ? -1 : 1;
      const offMin = sign * (Math.abs(Number(m[7])) * 60 + Number(m[8]));
      return utc - offMin * 60_000;
    }
    return utc;
  }
  const iso = Date.parse(s);
  return Number.isFinite(iso) ? iso : null;
}

/** Parse nginx error log timestamp ("2026/12/23 02:10:11") into epoch ms. */
export function parseErrorTime(raw: string): number | null {
  const m = /^(\d{4})\/(\d{2})\/(\d{2})\s+(\d{2}):(\d{2}):(\d{2})$/.exec(raw.trim());
  if (!m) return null;
  return Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]), Number(m[4]), Number(m[5]), Number(m[6]));
}

function cleanStr(v: unknown): string | null {
  if (v === null || v === undefined) return null;
  const s = String(v).trim();
  return !s || s === "-" ? null : s;
}

function parseNum(v: unknown): number | null {
  if (v === null || v === undefined) return null;
  if (typeof v === "number") return Number.isFinite(v) ? v : null;
  const s = String(v).trim();
  if (!s || s === "-") return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

/** Parse comma/colon separated upstream timings such as "60.000, 0.001" or "0.010". */
export function parseTimingList(v: unknown): (number | null)[] | null {
  if (v === null || v === undefined) return null;
  if (typeof v === "number") return Number.isFinite(v) ? [v] : null;
  const s = String(v).trim();
  if (!s || s === "-") return null;
  // "-" and unreadable entries stay as null so that times line up with upstream_addr.
  const nums: (number | null)[] = [];
  for (const part of s.split(/[,:\s]+/)) {
    if (!part) continue;
    const n = part === "-" ? NaN : Number(part);
    nums.push(Number.isFinite(n) && n >= 0 ? n : null);
  }
  return nums.some((n) => n !== null) ? nums : null;
}

/** Split an HTTP request line ("GET /a?x=1 HTTP/1.1") into method, uri, path and protocol. */
export function splitRequest(req: string | null | undefined): { method: string; uri: string; path: string; protocol: string } {
  const s = (req ?? "").trim();
  if (!s || s === "-") return { method: "-", uri: "-", path: "-", protocol: "-" };
  const parts = s.split(/\s+/);
  const method = parts[0] || "-";
  const uri = parts[1] || "-";
  const protocol = parts[2] || "-";
  const q = uri.indexOf("?");
  const path = q >= 0 ? uri.slice(0, q) : uri;
  return { method, uri, path: path || "/", protocol };
}

const SYSLOG_PREFIX_RE =
  /^(?:<\d{1,3}>)?(?:[A-Z][a-z]{2}\s+\d{1,2}\s\d{2}:\d{2}:\d{2}|\d{4}-\d{2}-\d{2}T\S+)\s+(?:\S+\s+)?[\w.-]+(?:\[\d+\])?:\s+/;

/** Drop a syslog header ("<190>Dec 23 02:10:11 host nginx: ") so the nginx message behind it can be parsed. */
function stripSyslog(line: string): string {
  return line.trim().replace(SYSLOG_PREFIX_RE, "");
}

function stripQuery(uri: string): string {
  const q = uri.indexOf("?");
  return (q >= 0 ? uri.slice(0, q) : uri) || "/";
}

/** Apply extra key=value tokens from trailing text or structured maps to a record. */
function applyExtraField(rec: AccessRecord, key: string, rawVal: string): void {
  const k = key.toLowerCase();
  const val = cleanStr(rawVal);
  if (k === "request_time" || k === "rt") rec.requestTime = parseNum(val);
  else if (k === "upstream_response_time" || k === "urt") rec.upstreamResponseTime = parseTimingList(val);
  else if (k === "upstream_connect_time" || k === "uct") rec.upstreamConnectTime = parseTimingList(val);
  else if (k === "upstream_addr" || k === "ua") rec.upstreamAddr = val;
  else if (k === "upstream_status" || k === "us") rec.upstreamStatus = val;
  else if (k === "upstream_cache_status" || k === "cache" || k === "cache_status") rec.cache = val;
  else if (k === "host" || k === "http_host") rec.host = val;
  else if (k === "xff" || k === "http_x_forwarded_for") rec.xff = val;
  else if (k === "request_id" || k === "req_id") rec.requestId = val;
  else if (k === "tls") rec.tls = val;
}

const COMBINED_RE =
  /^(\S+)\s+\S+\s+(\S+)\s+\[([^\]]+)\]\s+"((?:\\.|[^"\\])*)"\s+(\d{3})\s+(\d+|-)(?:\s+"((?:\\.|[^"\\])*)"\s+"((?:\\.|[^"\\])*)")?(.*)$/;

const KV_RE = /([A-Za-z_][\w-]*)=("(?:\\.|[^"\\])*"|\S+)/g;

/** Parse nginx combined or common (main) log line, plus optional trailing key=value fields. */
export function parseCombined(line: string): AccessRecord | null {
  const trimmed = stripSyslog(line);
  if (!trimmed || trimmed.startsWith("{") || trimmed.startsWith("LEEF:")) return null;
  const m = COMBINED_RE.exec(trimmed);
  if (!m) return null;
  const status = Number(m[5]);
  if (!Number.isFinite(status) || status < 100 || status > 599) return null;
  const req = splitRequest(m[4]);
  const bytes = m[6] === "-" ? 0 : Number(m[6]);
  const rec: AccessRecord = {
    ip: m[1]!,
    user: cleanStr(m[2]),
    time: parseLogTime(m[3]),
    timeRaw: m[3] ?? null,
    method: req.method,
    uri: req.uri,
    path: req.path,
    protocol: req.protocol,
    status,
    bytes: Number.isFinite(bytes) ? bytes : 0,
    referer: cleanStr(m[7]),
    userAgent: cleanStr(m[8]),
    requestTime: null,
    upstreamResponseTime: null,
    upstreamConnectTime: null,
    upstreamAddr: null,
    upstreamStatus: null,
    cache: null,
    host: null,
    xff: null,
    requestId: null,
    tls: null,
    raw: trimmed,
  };
  const tail = m[9]?.trim();
  if (tail) {
    KV_RE.lastIndex = 0;
    let kv: RegExpExecArray | null;
    while ((kv = KV_RE.exec(tail)) !== null) {
      let val = kv[2]!;
      if (val.startsWith('"') && val.endsWith('"')) val = val.slice(1, -1).replace(/\\"/g, '"');
      applyExtraField(rec, kv[1]!, val);
    }
  }
  return rec;
}

/** Parse one JSON-lines nginx access log entry. */
export function parseJsonLine(line: string): AccessRecord | null {
  const trimmed = stripSyslog(line);
  if (!trimmed.startsWith("{") || !trimmed.endsWith("}")) return null;
  let obj: Record<string, unknown>;
  try {
    const parsed: unknown = JSON.parse(trimmed);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
    obj = parsed as Record<string, unknown>;
  } catch {
    return null;
  }
  const status = parseNum(obj.status ?? obj.http_status ?? obj.httpStatus);
  if (status === null || status < 100 || status > 599) return null;
  const ip = cleanStr(obj.remote_addr ?? obj.client_ip ?? obj.ip ?? obj.src);
  if (!ip) return null;

  let method = "-";
  let uri = "-";
  let path = "-";
  let protocol = "-";
  if (typeof obj.request === "string" && obj.request.trim()) {
    const sp = splitRequest(obj.request);
    method = sp.method;
    uri = sp.uri;
    path = sp.path;
    protocol = sp.protocol;
  } else {
    method = cleanStr(obj.request_method ?? obj.method) ?? "-";
    uri = cleanStr(obj.request_uri ?? obj.uri ?? obj.url) ?? "-";
    path = uri === "-" ? "-" : stripQuery(uri);
    protocol = cleanStr(obj.server_protocol ?? obj.protocol) ?? "-";
  }

  const timeRaw = cleanStr(obj.time_iso8601 ?? obj.time_local ?? obj.time ?? obj.timestamp ?? obj.msec);
  const bytes = parseNum(obj.body_bytes_sent ?? obj.bytes_sent ?? obj.bytes) ?? 0;

  return {
    ip,
    user: cleanStr(obj.remote_user ?? obj.user),
    time: parseLogTime(timeRaw),
    timeRaw,
    method,
    uri,
    path,
    protocol,
    status: Math.trunc(status),
    bytes,
    referer: cleanStr(obj.http_referer ?? obj.referer),
    userAgent: cleanStr(obj.http_user_agent ?? obj.user_agent ?? obj.agent),
    requestTime: parseNum(obj.request_time ?? obj.rt),
    upstreamResponseTime: parseTimingList(obj.upstream_response_time ?? obj.urt),
    upstreamConnectTime: parseTimingList(obj.upstream_connect_time ?? obj.uct),
    upstreamAddr: cleanStr(obj.upstream_addr),
    upstreamStatus: cleanStr(obj.upstream_status),
    cache: cleanStr(obj.upstream_cache_status ?? obj.cache_status),
    host: cleanStr(obj.host ?? obj.http_host),
    xff: cleanStr(obj.http_x_forwarded_for ?? obj.xff),
    requestId: cleanStr(obj.request_id),
    tls: cleanStr(obj.ssl_protocol ? `${obj.ssl_protocol}${obj.ssl_cipher ? `/${obj.ssl_cipher}` : ""}` : obj.tls),
    raw: trimmed,
  };
}

/** Parse LEEF 1.0 or LEEF 2.0 access log line. */
export function parseLeef(line: string): AccessRecord | null {
  const trimmed = stripSyslog(line);
  if (!trimmed.startsWith("LEEF:")) return null;

  let delim = "\t";
  let attrStr = "";

  if (trimmed.startsWith("LEEF:2.0|")) {
    // Header: LEEF:2.0|vendor|product|version|eventId|delim|attrs
    const parts = trimmed.split("|");
    if (parts.length < 6) return null;
    const rawDelim = parts[5]!;
    if (rawDelim.length > 1 && rawDelim.includes("=")) {
      // The delimiter field is optional; without it the attributes are tab-delimited.
      attrStr = parts.slice(5).join("|");
    } else if (parts.length < 7) {
      return null;
    } else if (rawDelim === "") {
      // Pipe delimiter itself produces an empty slot between the two pipes: ...|eventId|||attrs
      delim = "|";
      attrStr = parts.slice(7).join("|");
    } else {
      if (/^0x[0-9a-fA-F]+$/i.test(rawDelim)) delim = String.fromCharCode(Number.parseInt(rawDelim, 16));
      else delim = rawDelim === "\\t" ? "\t" : rawDelim;
      attrStr = parts.slice(6).join("|");
    }
  } else if (trimmed.startsWith("LEEF:1.0|")) {
    // Header: LEEF:1.0|vendor|product|version|eventId|attrs (tab-delimited)
    const parts = trimmed.split("|");
    if (parts.length < 6) return null;
    delim = "\t";
    attrStr = parts.slice(5).join("|");
  } else {
    return null;
  }

  const attrs: Record<string, string> = {};
  for (const token of attrStr.split(delim)) {
    const eq = token.indexOf("=");
    if (eq <= 0) continue;
    attrs[token.slice(0, eq).trim()] = token.slice(eq + 1);
  }

  const status = parseNum(attrs.httpStatus ?? attrs.status);
  const ip = cleanStr(attrs.src ?? attrs.remote_addr);
  if (status === null || !ip) return null;

  const uri = cleanStr(attrs.url ?? attrs.request_uri) ?? "-";
  const timeRaw = cleanStr(attrs.devTime ?? attrs.time);

  return {
    ip,
    user: cleanStr(attrs.usrName ?? attrs.remote_user),
    time: parseLogTime(timeRaw),
    timeRaw,
    method: cleanStr(attrs.httpMethod ?? attrs.request_method) ?? "-",
    uri,
    path: uri === "-" ? "-" : stripQuery(uri),
    protocol: cleanStr(attrs.proto ?? attrs.server_protocol) ?? "-",
    status: Math.trunc(status),
    bytes: parseNum(attrs.bytesOut ?? attrs.body_bytes_sent) ?? 0,
    referer: cleanStr(attrs.referer ?? attrs.http_referer),
    userAgent: cleanStr(attrs.userAgent ?? attrs.http_user_agent),
    requestTime: parseNum(attrs.responseTime ?? attrs.request_time),
    upstreamResponseTime: parseTimingList(attrs.upstreamResponseTime ?? attrs.upstream_response_time),
    upstreamConnectTime: parseTimingList(attrs.upstreamConnectTime ?? attrs.upstream_connect_time),
    upstreamAddr: cleanStr(attrs.upstreamAddr ?? attrs.upstream_addr),
    upstreamStatus: cleanStr(attrs.upstreamStatus ?? attrs.upstream_status),
    cache: cleanStr(attrs.cacheStatus ?? attrs.upstream_cache_status),
    host: cleanStr(attrs.host),
    xff: cleanStr(attrs.xff ?? attrs.http_x_forwarded_for),
    requestId: cleanStr(attrs.requestId ?? attrs.request_id),
    tls: cleanStr(attrs.tls),
    raw: trimmed,
  };
}

/** Escape regex metacharacters in literal segments of a custom log_format. */
function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Read text made only of quoted strings ('a ' 'b'), the way nginx concatenates them; null when it is anything else. */
function quotedStrings(text: string): { quote: string; value: string }[] | null {
  const re = /\s*(?:'((?:\\.|[^'\\])*)'|"((?:\\.|[^"\\])*)")\s*/y;
  const escapes: Record<string, string> = { t: "\t", n: "\n", r: "\r" };
  const out: { quote: string; value: string }[] = [];
  while (re.lastIndex < text.length) {
    const m = re.exec(text);
    if (!m) return null;
    const value = (m[1] ?? m[2] ?? "").replace(/\\(['"\\tnr])/g, (_, c: string) => escapes[c] ?? c);
    out.push({ quote: m[1] !== undefined ? "'" : '"', value });
  }
  return out.length ? out : null;
}

/** The format text of a pasted `log_format` directive or quoted string; anything else is returned unchanged. */
function unwrapLogFormat(raw: string): string {
  let fmt = raw.trim();
  const directive = /^log_format\s+\S+\s+(?:escape=\w+\s+)?([\s\S]*?)\s*;?$/.exec(fmt);
  if (directive) fmt = directive[1]!;
  const parts = quotedStrings(fmt);
  // Without the directive, `"$remote_addr" "$status"` is the format itself, so only single-quoted lists are joined.
  if (parts && (directive || parts.length === 1 || parts.every((p) => p.quote === "'"))) return parts.map((p) => p.value).join("");
  return fmt;
}

/** Compile an nginx log_format string (e.g. '$remote_addr [$time_local] "$request" $status $body_bytes_sent $request_time') into a line parser. */
export function customParser(format: string): ((line: string) => AccessRecord | null) | null {
  const fmt = unwrapLogFormat(format);
  if (!fmt) return null;

  const varRe = /\$\{?([A-Za-z_][A-Za-z0-9_]*)\}?/g;
  const vars: string[] = [];
  let pattern = "^";
  let last = 0;
  let m: RegExpExecArray | null;

  while ((m = varRe.exec(fmt)) !== null) {
    const lit = fmt.slice(last, m.index);
    pattern += escapeRegex(lit);
    const name = m[1]!;
    vars.push(name);
    const prevChar = m.index > 0 ? fmt[m.index - 1] : "";
    const nextChar = fmt[varRe.lastIndex] ?? "";
    // Choose a tight capture group based on surrounding delimiter to avoid catastrophic backtracking.
    if (prevChar === '"' && nextChar === '"') {
      pattern += '((?:\\\\.|[^"\\\\])*)';
    } else if (prevChar === "[" && nextChar === "]") {
      pattern += "([^\\]]*)";
    } else if (name === "time_local") {
      pattern += "([^\\]]+)";
    } else if (name === "request" || name === "http_user_agent" || name === "http_referer" || name === "http_x_forwarded_for") {
      pattern += "(.+?)";
    } else {
      pattern += "(\\S+)";
    }
    last = varRe.lastIndex;
  }
  pattern += escapeRegex(fmt.slice(last)) + "$";

  if (!vars.length) return null;
  let re: RegExp;
  try {
    re = new RegExp(pattern);
  } catch {
    return null;
  }

  return (line: string): AccessRecord | null => {
    let trimmed = line.trim();
    if (!trimmed) return null;
    let match = re.exec(trimmed);
    if (!match) {
      trimmed = stripSyslog(trimmed);
      match = re.exec(trimmed);
    }
    if (!match) return null;

    const fields: Record<string, string> = {};
    for (let i = 0; i < vars.length; i++) fields[vars[i]!] = match[i + 1] ?? "";

    const status = parseNum(fields.status);
    if (status === null || status < 100 || status > 599) return null;

    let method = "-";
    let uri = "-";
    let path = "-";
    let protocol = "-";
    if (fields.request) {
      const sp = splitRequest(fields.request);
      method = sp.method;
      uri = sp.uri;
      path = sp.path;
      protocol = sp.protocol;
    } else {
      method = cleanStr(fields.request_method) ?? "-";
      uri = cleanStr(fields.request_uri ?? fields.uri) ?? "-";
      path = uri === "-" ? "-" : stripQuery(uri);
      protocol = cleanStr(fields.server_protocol) ?? "-";
    }

    const timeRaw = cleanStr(fields.time_iso8601 ?? fields.time_local ?? fields.msec);
    return {
      ip: cleanStr(fields.remote_addr) ?? "-",
      user: cleanStr(fields.remote_user),
      time: parseLogTime(timeRaw),
      timeRaw,
      method,
      uri,
      path,
      protocol,
      status: Math.trunc(status),
      bytes: parseNum(fields.body_bytes_sent ?? fields.bytes_sent) ?? 0,
      referer: cleanStr(fields.http_referer),
      userAgent: cleanStr(fields.http_user_agent),
      requestTime: parseNum(fields.request_time),
      upstreamResponseTime: parseTimingList(fields.upstream_response_time),
      upstreamConnectTime: parseTimingList(fields.upstream_connect_time),
      upstreamAddr: cleanStr(fields.upstream_addr),
      upstreamStatus: cleanStr(fields.upstream_status),
      cache: cleanStr(fields.upstream_cache_status),
      host: cleanStr(fields.host ?? fields.http_host),
      xff: cleanStr(fields.http_x_forwarded_for),
      requestId: cleanStr(fields.request_id),
      tls: cleanStr(fields.ssl_protocol ? `${fields.ssl_protocol}${fields.ssl_cipher ? `/${fields.ssl_cipher}` : ""}` : null),
      raw: trimmed,
    };
  };
}

/** Detect the access log format from a sample of non-empty lines. */
export function detectAccessFormat(sampleLines: string[]): Exclude<LogFormat, "auto" | "custom"> {
  let json = 0;
  let leef = 0;
  let combined = 0;
  for (const l of sampleLines.slice(0, 30)) {
    if (parseJsonLine(l)) json += 1;
    else if (parseLeef(l)) leef += 1;
    else if (parseCombined(l)) combined += 1;
  }
  if (json >= leef && json >= combined && json > 0) return "json";
  if (leef >= combined && leef > 0) return "leef";
  return "combined";
}

const ERROR_LINE_RE =
  /^(\d{4}\/\d{2}\/\d{2}\s+\d{2}:\d{2}:\d{2})\s+\[(debug|info|notice|warn|error|crit|alert|emerg)\]\s+(\d+)#(\d+):\s+(?:\*(\d+)\s+)?(.*)$/;

/** Parse one nginx error_log line. */
export function parseErrorLine(line: string): ErrorRecord | null {
  const trimmed = stripSyslog(line);
  if (!trimmed) return null;
  const m = ERROR_LINE_RE.exec(trimmed);
  if (!m) return null;
  const timeRaw = m[1]!;
  const level = m[2] as ErrorLevel;
  const pid = Number(m[3]);
  const tid = Number(m[4]);
  const cid = m[5] ? Number(m[5]) : null;
  const rest = m[6] ?? "";

  // Extract trailing metadata fields: ", client: ..., server: ..., request: "...", upstream: "...", host: "..."
  const clientM = /,\s*client:\s*([^,]+)/.exec(rest);
  const serverM = /,\s*server:\s*([^,]+)/.exec(rest);
  const requestM = /,\s*request:\s*"((?:\\.|[^"\\])*)"/.exec(rest);
  const upstreamM = /,\s*upstream:\s*"((?:\\.|[^"\\])*)"/.exec(rest);
  const hostM = /,\s*host:\s*"((?:\\.|[^"\\])*)"/.exec(rest);

  const cutIdx = clientM ? clientM.index : rest.length;
  const message = rest.slice(0, cutIdx).trim();

  return {
    time: parseErrorTime(timeRaw),
    timeRaw,
    level,
    pid,
    tid,
    cid,
    message,
    client: clientM ? cleanStr(clientM[1]) : null,
    server: serverM ? cleanStr(serverM[1]) : null,
    request: requestM ? cleanStr(requestM[1]) : null,
    upstream: upstreamM ? cleanStr(upstreamM[1]) : null,
    host: hostM ? cleanStr(hostM[1]) : null,
    raw: trimmed,
  };
}
