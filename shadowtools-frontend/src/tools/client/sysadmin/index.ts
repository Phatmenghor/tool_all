/* All 20 System Administration Tools (100% browser-side, port of sysadmin_tools.py). */
import { loadAll as yamlLoadAll } from "js-yaml";
import catalog from "../../../../../shadowtools-backend/src/main/resources/catalog/system-admin-tools.json";
import { addDays, parseIsoDate, weekday, type Ymd } from "../shared/dates";
import { pyRound } from "../shared/py";
import { linesOf, xErr, xkitEngine } from "../shared/xkit";

const rPy = (x: number, nd = 0) => Number(pyRound(x, nd));
const fN = (x: number, nd: number) => rPy(x, nd).toFixed(nd);

const NAME_RE = /^[A-Za-z0-9][A-Za-z0-9_.-]{0,62}$/;
const HOST_RE = /^(?=.{1,253}$)([A-Za-z0-9]([A-Za-z0-9-]{0,61}[A-Za-z0-9])?\.)*[A-Za-z0-9]([A-Za-z0-9-]{0,61}[A-Za-z0-9])?$/;
const PATHSAFE_RE = /^[\w@%+=:,./~ -]{1,200}$/;

function checkRx(rx: RegExp, value: unknown, label: string, code = "INVALID_VALUE"): string {
  const v = String(value ?? "").trim();
  if (!rx.test(v)) {
    throw xErr(code, `${label} has characters that are not allowed. Use letters, numbers, dots, dashes and underscores.`);
  }
  return v;
}

function parseIpv4(s: string): number | null {
  const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(s);
  if (!m) return null;
  let val = 0;
  for (let i = 1; i <= 4; i++) {
    if (m[i].length > 1 && m[i].startsWith("0")) return null;
    const n = Number(m[i]);
    if (n > 255) return null;
    val = (val * 256 + n) >>> 0;
  }
  return val;
}

function fmtIpv4(n: number): string {
  return [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255].join(".");
}

function parseIpv6(s: string): bigint | null {
  if (!s || s.includes(".")) return null;
  const parts = s.split("::");
  if (parts.length > 2) return null;
  const left = parts[0] ? parts[0].split(":") : [];
  const right = parts.length === 2 && parts[1] ? parts[1].split(":") : [];
  if (parts.length === 1 && left.length !== 8) return null;
  if (parts.length === 2 && left.length + right.length >= 8) return null;
  const parseGrp = (g: string) => {
    if (!/^[0-9a-fA-F]{1,4}$/.test(g)) return null;
    return BigInt(Number.parseInt(g, 16));
  };
  const lVals: bigint[] = [];
  for (const g of left) {
    const v = parseGrp(g);
    if (v === null) return null;
    lVals.push(v);
  }
  const rVals: bigint[] = [];
  for (const g of right) {
    const v = parseGrp(g);
    if (v === null) return null;
    rVals.push(v);
  }
  const zeros = 8 - lVals.length - rVals.length;
  const groups = [...lVals, ...Array(zeros).fill(0n), ...rVals];
  let res = 0n;
  for (const g of groups) res = (res << 16n) | g;
  return res;
}

function fmtIpv6(v: bigint): string {
  const groups: number[] = [];
  for (let i = 7; i >= 0; i--) {
    groups.push(Number((v >> BigInt(i * 16)) & 0xffffn));
  }
  let bestStart = -1;
  let bestLen = 0;
  let curStart = -1;
  let curLen = 0;
  for (let i = 0; i < 8; i++) {
    if (groups[i] === 0) {
      if (curStart === -1) curStart = i;
      curLen += 1;
      if (curLen > bestLen) {
        bestStart = curStart;
        bestLen = curLen;
      }
    } else {
      curStart = -1;
      curLen = 0;
    }
  }
  if (bestLen < 2) return groups.map((g) => g.toString(16)).join(":");
  const left = groups.slice(0, bestStart).map((g) => g.toString(16)).join(":");
  const right = groups.slice(bestStart + bestLen).map((g) => g.toString(16)).join(":");
  return `${left}::${right}`;
}

type IpAddr = { version: 4; num: number; str: string } | { version: 6; num: bigint; str: string };

function parseIpAddress(s: string): IpAddr | null {
  const v4 = parseIpv4(s.trim());
  if (v4 !== null) return { version: 4, num: v4, str: fmtIpv4(v4) };
  const v6 = parseIpv6(s.trim());
  if (v6 !== null) return { version: 6, num: v6, str: fmtIpv6(v6) };
  return null;
}

function parseIpNetworkOrAddr(s: string): string | null {
  const t = s.trim();
  if (!t.includes("/")) return parseIpAddress(t)?.str ?? null;
  const [ipStr, pStr] = t.split("/", 2);
  if (!/^\d{1,3}$/.test(pStr)) return null;
  const prefix = Number(pStr);
  const v4 = parseIpv4(ipStr);
  if (v4 !== null) {
    if (prefix > 32) return null;
    const mask = prefix === 0 ? 0 : (~0 << (32 - prefix)) >>> 0;
    return `${fmtIpv4((v4 & mask) >>> 0)}/${prefix}`;
  }
  const v6 = parseIpv6(ipStr);
  if (v6 !== null) {
    if (prefix > 128) return null;
    const mask = prefix === 0 ? 0n : (((1n << 128n) - 1n) >> BigInt(128 - prefix)) << BigInt(128 - prefix);
    return `${fmtIpv6(v6 & mask)}/${prefix}`;
  }
  return null;
}

function yamlLoadAllDocs(raw: string): unknown[] {
  try {
    const out: unknown[] = [];
    yamlLoadAll(raw, (d) => {
      if (d !== null && d !== undefined) out.push(d);
    });
    return out;
  } catch (e: any) {
    throw xErr("INVALID_YAML", `The YAML could not be read: ${String(e?.message ?? e).split(/\r?\n/)[0].slice(0, 140)}`);
  }
}

const MONTHS: Record<string, number> = {
  jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6,
  jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12,
};
const DOWS: Record<string, number> = { sun: 0, mon: 1, tue: 2, wed: 3, thu: 4, fri: 5, sat: 6 };
const DOWN = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MON_SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function cronField(tok: string, lo: number, hi: number, names?: Record<string, number>, dow = false): [Set<number>, boolean] {
  const cv = (raw: string) => {
    const x = raw.toLowerCase();
    if (names && x in names) return names[x];
    if (!/^\d{1,2}$/.test(x)) throw xErr("INVALID_CRON", `'${x.slice(0, 12)}' is not a valid value here.`);
    let v = Number(x);
    if (dow && v === 7) v = 0;
    if (v < lo || v > hi) throw xErr("INVALID_CRON", `${v} is outside ${lo}-${hi}.`);
    return v;
  };
  const vals = new Set<number>();
  let star = true;
  for (const rawPart of tok.split(",")) {
    let part = rawPart;
    let step: number | null = null;
    if (part.includes("/")) {
      const idx = part.indexOf("/");
      const s = part.slice(idx + 1);
      part = part.slice(0, idx);
      if (!/^\d+$/.test(s) || Number(s) < 1) throw xErr("INVALID_CRON", "A step must be a positive number.");
      step = Number(s);
    }
    let a: number;
    let b: number;
    if (part === "*" || part === "?") {
      a = lo;
      b = hi;
    } else if (part.includes("-")) {
      const idx = part.indexOf("-");
      a = cv(part.slice(0, idx));
      b = cv(part.slice(idx + 1));
      star = false;
    } else {
      a = cv(part);
      b = step ? hi : a;
      star = false;
    }
    if (step) star = star && (part === "*" || part === "?") && step === 1;
    else if (part !== "*" && part !== "?") star = false;
    if (a > b) throw xErr("INVALID_CRON", "A range goes backwards.");
    for (let v = a; v <= b; v += step ?? 1) vals.add(v);
  }
  return [vals, star && (tok === "*" || tok === "?" || tok === "*/1")];
}

function parseCron(expr: string): [string[], [Set<number>, boolean][]] {
  const f = expr.trim().split(/\s+/);
  if (f.length !== 5) throw xErr("INVALID_CRON", "A cron expression has 5 fields: minute hour day-of-month month day-of-week.");
  return [
    f,
    [
      cronField(f[0], 0, 59),
      cronField(f[1], 0, 23),
      cronField(f[2], 1, 31),
      cronField(f[3], 1, 12, MONTHS),
      cronField(f[4], 0, 7, DOWS, true),
    ],
  ];
}

type CronDt = { y: number; m: number; d: number; hh: number; mm: number; dow: number };

function cronNext(parsed: [Set<number>, boolean][], start: CronDt, n: number): CronDt[] {
  const [[mi], [ho], [dom, dstar], [mon], [dow, wstar]] = parsed;
  const out: CronDt[] = [];
  const startDay: Ymd = { y: start.y, m: start.m, d: start.d };
  const startKey = start.hh * 60 + start.mm;
  for (let i = 0; i < 366 * 8; i++) {
    const d = addDays(startDay, i);
    if (!mon.has(d.m)) continue;
    const pyWd = (weekday(d) + 1) % 7; // Sunday = 0
    const dm = dom.has(d.d);
    const dw = dow.has(pyWd);
    if (!(!dstar && !wstar ? dm || dw : dm && dw)) continue;
    const hours = Array.from(ho).sort((a, b) => a - b);
    const mins = Array.from(mi).sort((a, b) => a - b);
    for (const hh of hours) {
      for (const mm of mins) {
        if (i === 0 && hh * 60 + mm <= startKey) continue;
        out.push({ y: d.y, m: d.m, d: d.d, hh, mm, dow: pyWd });
        if (out.length >= n) return out;
      }
    }
  }
  return out;
}

function nmVal(x: string, names?: Record<string, number>, dow = false): string {
  if (dow) {
    const v = DOWS[x.toLowerCase()] ?? (/^\d+$/.test(x) ? Number(x) : 0);
    return DOWN[v % 7];
  }
  if (names && x.toLowerCase() in names) return String(names[x.toLowerCase()]);
  return String(Number(x));
}

function calField(tok: string, lo: number, names?: Record<string, number>, dow = false): string {
  const out: string[] = [];
  for (const rawPart of tok.split(",")) {
    let part = rawPart;
    let step = "";
    if (part.includes("/")) {
      const idx = part.indexOf("/");
      step = `/${part.slice(idx + 1)}`;
      part = part.slice(0, idx);
    }
    if (part === "*" || part === "?") out.push(step ? `${lo}${step}` : "*");
    else if (part.includes("-")) {
      const idx = part.indexOf("-");
      out.push(`${nmVal(part.slice(0, idx), names, dow)}..${nmVal(part.slice(idx + 1), names, dow)}${step}`);
    } else {
      out.push(`${nmVal(part, names, dow)}${step}`);
    }
  }
  return out.join(",");
}

function cronToCal(f: string[]): [string, string] {
  let note = "";
  let [mi, ho, dom, mon, dw] = f;
  if (dom !== "*" && dom !== "?" && dw !== "*" && dw !== "?") {
    note = "Cron runs when EITHER day-of-month OR day-of-week matches. OnCalendar needs both to match, so only the weekday is used here.";
    dom = "*";
  }
  const date = `*-${mon !== "*" ? calField(mon, 1, MONTHS) : "*"}-${dom !== "*" && dom !== "?" ? calField(dom, 1) : "*"}`;
  const tm = `${ho !== "*" ? calField(ho, 0) : "*"}:${mi !== "*" ? calField(mi, 0) : "*"}:00`;
  const dwp = dw !== "*" && dw !== "?" ? `${calField(dw, 0, DOWS, true)} ` : "";
  return [`${dwp}${date} ${tm}`, note];
}

const CAL_SHORT: Record<string, string> = {
  minutely: "* * * * *",
  hourly: "0 * * * *",
  daily: "0 0 * * *",
  weekly: "0 0 * * 1",
  monthly: "0 0 1 * *",
  yearly: "0 0 1 1 *",
  annually: "0 0 1 1 *",
};

function calTokToCron(tok: string, kind: string): string {
  const out: string[] = [];
  for (const rawPart of tok.split(",")) {
    let part = rawPart.replace(/\.\./g, "-");
    if (kind === "dow") {
      part = part.replace(/[a-z]{3}[a-z]*/gi, (m) => String(DOWS[m.slice(0, 3).toLowerCase()] ?? "?"));
    }
    part = part.replace(/^(0|1)\/(\d+)$/, (full, a, b) =>
      (a === "0" && (kind === "min" || kind === "hour")) || (a === "1" && (kind === "dom" || kind === "mon")) ? `*/${b}` : full,
    );
    out.push(part);
  }
  const res = out.join(",").replace(/\b0+(\d)/g, "$1");
  if (res.includes("?")) throw xErr("UNSUPPORTED_CALENDAR", "A weekday name was not understood.");
  return res;
}

function calToCron(expr: string): string {
  const e = expr.trim();
  if (e.toLowerCase() in CAL_SHORT) return CAL_SHORT[e.toLowerCase()];
  const toks = e.split(/\s+/);
  let dw = "*";
  let date = "*-*-*";
  let tm = "00:00:00";
  for (const t of toks) {
    if (/^[a-z]{3}/i.test(t)) dw = t;
    else if (t.includes("-") && !t.includes(":") && /^[\d*,/.-]+$/.test(t)) date = t;
    else if (t.includes(":")) tm = t;
    else throw xErr("UNSUPPORTED_CALENDAR", `'${t.slice(0, 20)}' is not supported. Use forms like 'Mon..Fri *-*-* 09:30:00'.`);
  }
  const dparts = date.split("-");
  let mon: string;
  let dom: string;
  if (dparts.length === 3) [, mon, dom] = dparts;
  else if (dparts.length === 2) [mon, dom] = dparts;
  else throw xErr("UNSUPPORTED_CALENDAR", "The date part should be like *-*-* or *-01-15.");
  const tp = tm.split(":");
  if (tp.length === 2) tp.push("00");
  if (tp.length !== 3) throw xErr("UNSUPPORTED_CALENDAR", "The time part should be like 09:30:00.");
  if (tp[2] !== "0" && tp[2] !== "00") throw xErr("UNSUPPORTED_SECONDS", "Cron cannot do seconds. Use a time that ends in :00.");
  return [
    calTokToCron(tp[1], "min"),
    calTokToCron(tp[0], "hour"),
    calTokToCron(dom, "dom"),
    calTokToCron(mon, "mon"),
    calTokToCron(dw, "dow"),
  ].join(" ");
}

function parseEnv(raw: string): Record<string, string> {
  const out: Record<string, string> = {};
  const lines = raw.replace(/\r/g, "").split("\n");
  lines.forEach((ln, idx) => {
    const no = idx + 1;
    let s = ln.trim();
    if (!s || s.startsWith("#")) return;
    s = s.replace(/^export\s+/, "");
    const eq = s.indexOf("=");
    if (eq === -1) throw xErr("INVALID_LINE", `Line ${no} has no '='. Each line should be KEY=value.`);
    const k = s.slice(0, eq).trim();
    let v = s.slice(eq + 1).trim();
    if (!/^[A-Za-z_][A-Za-z0-9_.]*$/.test(k)) throw xErr("INVALID_LINE", `Line ${no}: '${k.slice(0, 30)}' is not a valid variable name.`);
    if (v.length >= 2 && v[0] === v[v.length - 1] && (v[0] === "'" || v[0] === '"')) v = v.slice(1, -1);
    out[k] = v;
  });
  return out;
}

const SECRET_RE = /(pass(word|wd)?|secret|token|api_?key|private|credential|auth|signature|salt|dsn|cert)/i;
const ACCESS_RE = /^(\S+) \S+ \S+ \[([^\]]+)\] "(\S+) (\S+)(?: [^"]*)?" (\d{3}) (\d+|-)/;

function hb(bIn: number): string {
  let b = bIn;
  for (const u of ["B", "KB", "MB", "GB", "TB"] as const) {
    if (b < 1024 || u === "TB") return u === "B" ? `${fN(b, 0)} B` : `${fN(b, 2)} ${u}`;
    b /= 1024;
  }
  return `${fN(b, 2)} TB`;
}

const SAFE_ARG_RE = /^[\w@%+=:,./~-]{1,200}$/;
const SAFE_PAT_RE = /^[\w@%+=:,./~*?[\]-]{1,100}$/;
const shellQ = (s: string) => (/^[\w@%+=:,./~-]+$/.test(s) ? s : `'${s.replace(/'/g, "'\\''")}'`);

const CIPHERS_INT =
  "ECDHE-ECDSA-AES128-GCM-SHA256:ECDHE-RSA-AES128-GCM-SHA256:ECDHE-ECDSA-AES256-GCM-SHA384:ECDHE-RSA-AES256-GCM-SHA384:ECDHE-ECDSA-CHACHA20-POLY1305:ECDHE-RSA-CHACHA20-POLY1305:DHE-RSA-AES128-GCM-SHA256:DHE-RSA-AES256-GCM-SHA384";
const CIPHERS_13 = "TLS_AES_128_GCM_SHA256:TLS_AES_256_GCM_SHA384:TLS_CHACHA20_POLY1305_SHA256";

const GI_STACKS: Record<string, string[]> = {
  python: ["# Python", "__pycache__/", "*.py[cod]", "*.egg-info/", ".venv/", "venv/", ".pytest_cache/", ".mypy_cache/", ".ruff_cache/", "dist/", "build/", ".coverage", "htmlcov/"],
  node: ["# Node", "node_modules/", "npm-debug.log*", "yarn-error.log*", "pnpm-debug.log*", ".npm/", "coverage/", "*.tsbuildinfo"],
  nextjs: ["# Next.js", ".next/", "out/", "next-env.d.ts", ".vercel"],
  java: ["# Java / Maven", "target/", "*.class", "*.jar", "*.war", "*.log", "hs_err_pid*", ".mvn/wrapper/maven-wrapper.jar", ".gradle/", "build/"],
  go: ["# Go", "*.exe", "*.test", "*.out", "vendor/", "bin/", "go.work"],
  docker: ["# Docker", "docker-compose.override.yml", ".docker/"],
  macos: ["# macOS", ".DS_Store", ".AppleDouble", ".LSOverride", "._*"],
  windows: ["# Windows", "Thumbs.db", "ehthumbs.db", "Desktop.ini", "$RECYCLE.BIN/", "*.lnk"],
  jetbrains: ["# JetBrains", ".idea/", "*.iml", "*.iws", "out/"],
  vscode: ["# VS Code", ".vscode/*", "!.vscode/settings.json", "!.vscode/extensions.json", "*.code-workspace"],
  env: ["# Secrets", ".env", ".env.*", "!.env.example", "*.pem", "*.key"],
};

const LVL_RE = /\b(TRACE|DEBUG|INFO|WARN(?:ING)?|ERROR|SEVERE|FATAL|CRITICAL)\b/;
const EXC_RE = /([A-Za-z_][\w.$]*(?:Exception|Error))(?::\s*(.*))?/;

const PORTS: [number, string, string, string][] = [
  [20, "tcp", "FTP data", "Cleartext file transfer. Prefer SFTP."], [21, "tcp", "FTP control", "Cleartext logins. Use SFTP or FTPS."],
  [22, "tcp", "SSH / SFTP", "Use keys, disable passwords, limit by source IP."], [23, "tcp", "Telnet", "Cleartext. Replace with SSH."],
  [25, "tcp", "SMTP", "Mail between servers. Often blocked for clients. Do not run an open relay."], [53, "tcp/udp", "DNS", "Restrict zone transfers. Do not run an open resolver."],
  [67, "udp", "DHCP server", "Keep on the trusted LAN only."], [68, "udp", "DHCP client", "Normal on clients."],
  [69, "udp", "TFTP", "No authentication. Avoid on public networks."], [80, "tcp", "HTTP", "Cleartext. Redirect to HTTPS."],
  [88, "tcp/udp", "Kerberos", "Core of Active Directory logins."], [110, "tcp", "POP3", "Cleartext. Use POP3S (995)."],
  [111, "tcp/udp", "RPC portmapper", "Do not expose to the internet."], [119, "tcp", "NNTP", "Rare today."],
  [123, "udp", "NTP", "Time sync. Public servers can be abused for amplification."], [135, "tcp", "Microsoft RPC", "Block from the internet."],
  [137, "udp", "NetBIOS name", "Block from the internet."], [139, "tcp", "NetBIOS session", "Block from the internet."],
  [143, "tcp", "IMAP", "Cleartext. Use IMAPS (993) or STARTTLS."], [161, "udp", "SNMP", "Change default community strings. Prefer SNMPv3."],
  [162, "udp", "SNMP trap", "Internal only."], [179, "tcp", "BGP", "Routers only, filter peers."],
  [389, "tcp/udp", "LDAP", "Cleartext. Use LDAPS (636) or StartTLS."], [443, "tcp/udp", "HTTPS / QUIC", "Standard secure web. Keep TLS up to date."],
  [445, "tcp", "SMB", "Never expose to the internet. Frequent attack target."], [465, "tcp", "SMTPS", "Mail submission over TLS."],
  [514, "udp", "Syslog", "Cleartext logs. Keep internal."], [515, "tcp", "LPD printing", "Internal only."],
  [587, "tcp", "SMTP submission", "Mail clients with STARTTLS and login."], [631, "tcp/udp", "IPP / CUPS", "Printing. Internal only."],
  [636, "tcp", "LDAPS", "LDAP over TLS."], [873, "tcp", "rsync", "Restrict by IP, use SSH where possible."],
  [993, "tcp", "IMAPS", "IMAP over TLS."], [995, "tcp", "POP3S", "POP3 over TLS."],
  [1080, "tcp", "SOCKS proxy", "Open proxies get abused."], [1194, "udp", "OpenVPN", "VPN. Use certificates and keep updated."],
  [1433, "tcp", "Microsoft SQL Server", "Never expose to the internet."], [1521, "tcp", "Oracle DB listener", "Internal only."],
  [1723, "tcp", "PPTP VPN", "Weak. Replace it."], [1812, "udp", "RADIUS auth", "Use a strong shared secret."],
  [1883, "tcp", "MQTT", "Cleartext. Use 8883 for TLS."], [2049, "tcp/udp", "NFS", "Internal only."],
  [2181, "tcp", "ZooKeeper", "No auth by default. Internal only."], [2375, "tcp", "Docker API (no TLS)", "Full host control. Never expose."],
  [2376, "tcp", "Docker API (TLS)", "Only with client certificates."], [2379, "tcp", "etcd client", "Holds cluster secrets. Internal only."],
  [3000, "tcp", "Dev web servers (Node, Grafana)", "Common development port."], [3128, "tcp", "Squid proxy", "Restrict clients."],
  [3306, "tcp", "MySQL / MariaDB", "Do not expose. Bind to localhost or a private network."], [3389, "tcp/udp", "Remote Desktop (RDP)", "Heavily attacked. Use VPN, MFA and limit access."],
  [3478, "udp", "STUN / TURN", "WebRTC helpers."], [4369, "tcp", "Erlang port mapper (RabbitMQ)", "Internal only."],
  [4443, "tcp", "Alternate HTTPS", "Check what it serves."], [5000, "tcp", "Dev servers (Flask, Docker registry)", "Common development port."],
  [5060, "tcp/udp", "SIP", "VoIP. Often scanned."], [5061, "tcp", "SIP over TLS", "VoIP with TLS."],
  [5432, "tcp", "PostgreSQL", "Do not expose. Use private network and TLS."], [5601, "tcp", "Kibana", "Put behind login and VPN."],
  [5671, "tcp", "AMQP over TLS", "RabbitMQ with TLS."], [5672, "tcp", "AMQP (RabbitMQ)", "Internal only."],
  [5900, "tcp", "VNC", "Weak by default. Tunnel over SSH."], [5984, "tcp", "CouchDB", "Internal only."],
  [6379, "tcp", "Redis", "No auth by default. Never expose."], [6443, "tcp", "Kubernetes API server", "Restrict by IP."],
  [6667, "tcp", "IRC", "Rare today."], [7001, "tcp", "WebLogic", "Patch quickly. Frequent target."],
  [8000, "tcp", "Dev web servers (Django)", "Common development port."], [8080, "tcp", "HTTP alternate / proxy", "Common for app servers and dev."],
  [8081, "tcp", "HTTP alternate", "Common for app servers."], [8086, "tcp", "InfluxDB", "Internal only."],
  [8088, "tcp", "Hadoop / HTTP alternate", "Internal only."], [8443, "tcp", "HTTPS alternate", "Common for admin panels."],
  [8500, "tcp", "Consul HTTP", "Internal only."], [8883, "tcp", "MQTT over TLS", "Secure MQTT."],
  [8888, "tcp", "Jupyter / HTTP alternate", "Never expose Jupyter without a token."], [9000, "tcp", "SonarQube / PHP-FPM / MinIO", "Check which service runs here."],
  [9042, "tcp", "Cassandra", "Internal only."], [9090, "tcp", "Prometheus / Cockpit", "Put behind login."],
  [9092, "tcp", "Kafka", "Internal only, enable auth and TLS."], [9100, "tcp", "Node exporter / JetDirect", "Internal only."],
  [9200, "tcp", "Elasticsearch HTTP", "Never expose without security."], [9300, "tcp", "Elasticsearch transport", "Internal only."],
  [9418, "tcp", "Git protocol", "Unauthenticated read."], [10000, "tcp", "Webmin", "Restrict by IP."],
  [10250, "tcp", "Kubelet API", "Never expose."], [11211, "tcp/udp", "Memcached", "No auth. UDP is abused for DDoS. Never expose."],
  [15672, "tcp", "RabbitMQ management", "Put behind login."], [25565, "tcp", "Minecraft", "Game server."],
  [27017, "tcp", "MongoDB", "Never expose without auth."], [27018, "tcp", "MongoDB shard", "Internal only."],
  [33060, "tcp", "MySQL X protocol", "Internal only."], [50000, "tcp", "SAP / Jenkins agents", "Check which service runs here."],
  [51820, "udp", "WireGuard", "Modern VPN."],
];

export const SYSADMIN_ENGINES = xkitEngine(catalog, {
  "dockerfile-linter-best-practices": (p) => {
    const raw = String(p.dockerfile).replace(/\r/g, "");
    const items: [number, string][] = [];
    let buf = "";
    let start = 0;
    raw.split("\n").forEach((ln, idx) => {
      const no = idx + 1;
      const s = ln.trim();
      if (!buf && (!s || s.startsWith("#"))) return;
      if (!buf) start = no;
      if (s.endsWith("\\")) {
        buf += `${s.slice(0, -1).replace(/\s+$/, "")} `;
        return;
      }
      buf += s;
      items.push([start, buf.trim()]);
      buf = "";
    });
    if (buf) items.push([start, buf.trim()]);
    if (!items.length) throw xErr("EMPTY_INPUT", "Please paste a Dockerfile.");
    const out: Record<string, unknown>[] = [];
    const add = (line: number, severity: string, rule: string, message: string) => out.push({ line, severity, rule, message });
    if (!/^(from|arg)\b/i.test(items[0][1])) {
      add(items[0][0], "high", "first-instruction", "A Dockerfile must start with FROM (or ARG before FROM).");
    }
    let user: string | null = null;
    let copyAllLine: number | null = null;
    let installedAfterCopy = false;
    let hasHealth = false;
    let cmds = 0;
    let multiStage = 0;
    for (const [no, ln] of items) {
      const sp = ln.indexOf(" ");
      const ins = (sp === -1 ? ln : ln.slice(0, sp)).toUpperCase();
      const rest = (sp === -1 ? "" : ln.slice(sp + 1)).trim();
      if (ins === "FROM") {
        multiStage += 1;
        const img = rest.replace(/--platform=\S+\s*/g, "").replace(/\s+as\s+\S+$/i, "").trim();
        if (img.toLowerCase() !== "scratch" && !img.includes("$") && !img.includes("@sha256:")) {
          const lastSeg = img.split("/").pop()!;
          const cIdx = lastSeg.lastIndexOf(":");
          const tag = cIdx !== -1 ? lastSeg.slice(cIdx + 1) : null;
          if (tag === null) add(no, "high", "image-tag", `'${img}' has no tag, so it means :latest. Pin a version.`);
          else if (tag === "latest") add(no, "high", "image-tag", `'${img}' uses :latest. Pin a version so builds are repeatable.`);
          else if (/^(stable|edge|current|lts|rolling)$/i.test(tag)) add(no, "low", "image-tag", `'${tag}' moves over time. A fixed version is safer.`);
        }
        user = null;
      } else if (ins === "USER") {
        user = rest.split(":")[0].trim().toLowerCase();
      } else if (ins === "ADD" && !/^https?:\/\//i.test(rest.split(" ")[0]) && !/\.(tar|tgz|tar\.gz|txz|tbz2)\b/.test(rest)) {
        add(no, "medium", "add-vs-copy", "Use COPY instead of ADD for plain files. ADD also unpacks archives and fetches URLs.");
      } else if (ins === "COPY" && /^(--\S+\s+)*\.\s+\S+/.test(rest)) {
        copyAllLine = copyAllLine || no;
      } else if (ins === "ENV" || ins === "ARG") {
        const m = /^([A-Za-z_]\w*)[= ]\s*(\S+)/.exec(rest);
        if (m && /(pass(word)?|secret|token|api_?key|private_?key)/i.test(m[1]) && m[2] !== '""' && m[2] !== "''") {
          add(no, "high", "secret-in-image", `${m[1]} looks like a secret. Values in ENV or ARG stay in the image history. Pass it at run time instead.`);
        }
      } else if (ins === "WORKDIR" && !rest.startsWith("/") && !rest.startsWith("$")) {
        add(no, "low", "workdir-absolute", "Use an absolute path in WORKDIR.");
      } else if (ins === "HEALTHCHECK") {
        hasHealth = true;
      } else if (ins === "CMD" || ins === "ENTRYPOINT") {
        if (ins === "CMD") {
          cmds += 1;
          if (!rest.startsWith("[")) add(no, "low", "exec-form", "Use the JSON (exec) form for CMD so signals reach your program.");
        }
      } else if (ins === "MAINTAINER") {
        add(no, "low", "deprecated", "MAINTAINER is deprecated. Use a LABEL.");
      }
      if (ins === "RUN") {
        if (/\bsudo\b/.test(rest)) add(no, "medium", "no-sudo", "Avoid sudo in a Dockerfile. Switch USER only when needed.");
        if (/(curl|wget)[^|;&]*\|\s*(sudo\s+)?(ba)?sh\b/.test(rest)) {
          add(no, "high", "pipe-to-shell", "Piping a download into a shell runs unchecked code. Download, verify a checksum, then run.");
        }
        if (/apt-get\s+update/.test(rest) && !/apt-get\s+(-\S+\s+)*install/.test(rest)) {
          add(no, "medium", "apt-update-alone", "apt-get update on its own line can leave a stale cache layer. Put it in the same RUN as install.");
        }
        if (/apt-get\s+(-\S+\s+)*install/.test(rest)) {
          if (!rest.includes("--no-install-recommends")) add(no, "low", "apt-recommends", "Add --no-install-recommends to keep the image small.");
          if (!rest.includes("/var/lib/apt/lists")) add(no, "medium", "apt-cleanup", "Clean up in the same RUN: rm -rf /var/lib/apt/lists/*");
          if (!/\s-y\b|--yes|-qq/.test(rest)) add(no, "medium", "apt-yes", "apt-get install needs -y in a build.");
        }
        if (/\bpip3?\s+install\b/.test(rest) && !rest.includes("--no-cache-dir")) {
          add(no, "low", "pip-cache", "Add --no-cache-dir to pip install to keep the layer small.");
        }
        if (/\b(npm|yarn|pnpm|pip3?|mvn|gradle|go\s+mod|composer)\s+(install|ci|download|dependency)/.test(rest) && copyAllLine && !installedAfterCopy) {
          installedAfterCopy = true;
          add(
            no,
            "medium",
            "layer-cache",
            `Dependencies are installed after COPY . . (line ${copyAllLine}), so every code change rebuilds them. Copy only the package file first, install, then copy the rest.`,
          );
        }
        if (/\bchmod\s+(-R\s+)?777\b/.test(rest)) add(no, "medium", "chmod-777", "chmod 777 makes files writable by everyone.");
      }
    }
    if (user === null || user === "root" || user === "0") {
      add(items[items.length - 1][0], "high", "root-user", "The image runs as root. Add a non-root USER before CMD.");
    }
    if (copyAllLine) {
      add(copyAllLine, "info", "dockerignore", "COPY . copies the whole folder. Keep a .dockerignore (.git, node_modules, .env) so secrets and junk stay out.");
    }
    if (!hasHealth) add(items[items.length - 1][0], "info", "healthcheck", "No HEALTHCHECK. Add one if the container runs a service.");
    if (cmds > 1) add(items[items.length - 1][0], "low", "multiple-cmd", "Only the last CMD is used.");
    const order: Record<string, number> = { high: 0, medium: 1, low: 2, info: 3 };
    out.sort((a, b) => (order[String(a.severity)] - order[String(b.severity)]) || (Number(a.line) - Number(b.line)));
    const c = { high: 0, medium: 0, low: 0, info: 0 };
    for (const r of out) c[r.severity as keyof typeof c] += 1;
    return {
      answer: !out.length ? "No problems found" : `${out.length} finding(s): ${c.high} high, ${c.medium} medium, ${c.low} low, ${c.info} info`,
      ...c,
      stages: multiStage,
      findings: out,
    };
  },

  "docker-compose-validator-mapper": (p) => {
    const docs = yamlLoadAllDocs(p.compose);
    const d0 = docs[0] as Record<string, any> | undefined;
    if (!d0 || typeof d0 !== "object" || Array.isArray(d0) || !d0.services || typeof d0.services !== "object" || !Object.keys(d0.services).length) {
      throw xErr("NO_SERVICES", "No 'services:' section was found. A Compose file needs at least one service.");
    }
    const svcs = d0.services as Record<string, any>;
    const declaredVol = new Set(Object.keys(d0.volumes ?? {}));
    const declaredNet = new Set(Object.keys(d0.networks ?? {}));
    const issues: Record<string, string>[] = [];
    const rows: Record<string, unknown>[] = [];
    const deps: Record<string, string[]> = {};
    const hostports: Record<string, string[]> = {};
    const warn = (severity: string, service: string, message: string) => issues.push({ severity, service, message });

    for (const [name, s] of Object.entries(svcs)) {
      if (!s || typeof s !== "object" || Array.isArray(s)) throw xErr("INVALID_SERVICE", `Service '${name}' must be a mapping.`);
      if (!s.image && !s.build) warn("high", name, "Has neither image nor build.");
      const img = String(s.image ?? "");
      if (img && (!img.split("/").pop()!.includes(":") || img.endsWith(":latest")) && !img.includes("@")) {
        warn("low", name, `Image '${img}' is not pinned to a version.`);
      }
      const ports: string[] = [];
      for (const pt of s.ports ?? []) {
        let host: string | null = null;
        let cont: string = "";
        if (pt && typeof pt === "object") {
          host = pt.published != null ? String(pt.published) : null;
          cont = String(pt.target ?? "");
        } else {
          const parts = String(pt).split("/")[0].split(":");
          host = parts.length >= 2 ? parts[parts.length - 2] : null;
          cont = parts[parts.length - 1];
        }
        ports.push(`${host || "-"}->${cont}`);
        if (host) (hostports[host] ??= []).push(name);
      }
      const vols: string[] = [];
      const named: string[] = [];
      for (const v of s.volumes ?? []) {
        const src = (v && typeof v === "object" ? v.source : String(v).split(":")[0]) || "";
        vols.push(v && typeof v === "object" && v.target ? String(v.target) : String(v));
        if (src && !["/", ".", "~", "$"].some((ch) => src.startsWith(ch)) && /^[\w.-]+$/.test(src)) named.push(src);
      }
      for (const nv of named) {
        if (!declaredVol.has(nv)) warn("high", name, `Volume '${nv}' is used but not declared under top-level volumes.`);
      }
      const nets: string[] = Array.isArray(s.networks) ? s.networks : s.networks && typeof s.networks === "object" ? Object.keys(s.networks) : [];
      for (const nn of nets) {
        if (!declaredNet.has(nn)) warn("high", name, `Network '${nn}' is used but not declared under top-level networks.`);
      }
      const dp = s.depends_on ?? [];
      const dlist = Array.isArray(dp) ? dp.map(String) : Object.keys(dp);
      deps[name] = dlist;
      for (const x of dlist) {
        if (!(x in svcs)) warn("high", name, `depends_on '${x}' is not a service in this file.`);
      }
      if (!s.restart && !s.deploy?.restart_policy) warn("info", name, "No restart policy.");
      rows.push({
        service: name,
        image: img || "(build)",
        ports: ports.join(", ") || "-",
        volumes: vols.length,
        networks: nets.join(", ") || "default",
        dependsOn: dlist.join(", ") || "-",
      });
    }
    for (const [hp, owners] of Object.entries(hostports)) {
      if (owners.length > 1) warn("high", owners.join(", "), `Host port ${hp} is published more than once.`);
    }
    const order: string[] = [];
    const state: Record<string, number> = {};
    const visit = (n: string, trail: string[]) => {
      if (state[n] === 2) return;
      if (state[n] === 1) {
        warn("high", n, `Circular dependency: ${[...trail, n].join(" -> ")}`);
        return;
      }
      state[n] = 1;
      for (const x of deps[n] ?? []) {
        if (x in svcs) visit(x, [...trail, n]);
      }
      state[n] = 2;
      order.push(n);
    };
    for (const n of Object.keys(svcs)) visit(n, []);
    const circs = issues.filter((i) => i.message.startsWith("Circular"));
    if (circs.length > 1) {
      const nonCirc = issues.filter((i) => !i.message.startsWith("Circular"));
      issues.length = 0;
      issues.push(...nonCirc, circs[0]);
    }
    const usedVols = new Set<string>();
    for (const s of Object.values(svcs)) {
      if (s && typeof s === "object") {
        for (const x of s.volumes ?? []) usedVols.add(String(x).split(":")[0]);
      }
    }
    for (const uv of Array.from(declaredVol).filter((v) => !usedVols.has(v)).sort()) {
      warn("low", "(top level)", `Volume '${uv}' is declared but no service uses it.`);
    }
    const graph = Object.keys(svcs).map((n) => (deps[n].length ? `${n} -> ${deps[n].join(", ")}` : `${n} (no dependencies)`)).join("\n");
    const hi = issues.filter((i) => i.severity === "high").length;
    return {
      answer: `${Object.keys(svcs).length} service(s), ${hi} error(s), ${issues.length - hi} warning(s)`,
      services: Object.keys(svcs).length,
      errors: hi,
      startOrder: order.join(" -> "),
      serviceTable: rows,
      issues,
      dependencyGraph: graph,
    };
  },

  "nginx-server-block-generator": (p) => {
    const names = String(p.server_name).trim().split(/\s+/).filter(Boolean);
    if (!names.length || names.some((n) => !(HOST_RE.test(n) || (n.startsWith("*.") && HOST_RE.test(n.slice(2)))))) {
      throw xErr("INVALID_NAME", "Server names must be host names like example.com, separated by spaces.");
    }
    const sn = names.join(" ");
    for (const k of ["root", "cert", "key"]) {
      if (String(p[k]).trim()) checkRx(PATHSAFE_RE, p[k], k);
    }
    if (p.mode === "redirect") {
      const conf = `server {\n    listen 80;\n    listen [::]:80;\n    server_name ${sn};\n    return 301 https://$host$request_uri;\n}\n`;
      return { answer: "HTTP to HTTPS redirect", config: conf, saveAs: `/etc/nginx/conf.d/${names[0]}.conf` };
    }
    const parts: string[] = [];
    if (p.ssl) {
      if (!String(p.cert).trim() || !String(p.key).trim()) {
        throw xErr("MISSING_CERT", "HTTPS needs a certificate file and a private key file path.");
      }
      parts.push(`server {\n    listen 80;\n    listen [::]:80;\n    server_name ${sn};\n    return 301 https://$host$request_uri;\n}\n`);
    }
    const L: string[] = [];
    if (p.ssl) L.push("    listen 443 ssl http2;", "    listen [::]:443 ssl http2;");
    else L.push("    listen 80;", "    listen [::]:80;");
    L.push(`    server_name ${sn};`);
    if (p.ssl) {
      L.push(
        `    ssl_certificate ${String(p.cert).trim()};`,
        `    ssl_certificate_key ${String(p.key).trim()};`,
        "    ssl_protocols TLSv1.2 TLSv1.3;",
        "    ssl_session_cache shared:SSL:10m;",
        "    ssl_session_timeout 1d;",
      );
      if (p.hsts) L.push('    add_header Strict-Transport-Security "max-age=63072000; includeSubDomains" always;');
    }
    L.push(
      '    add_header X-Content-Type-Options "nosniff" always;',
      '    add_header X-Frame-Options "SAMEORIGIN" always;',
      '    add_header Referrer-Policy "strict-origin-when-cross-origin" always;',
      `    client_max_body_size ${p.max_body}m;`,
    );
    if (p.gzip) {
      L.push(
        "    gzip on;",
        "    gzip_comp_level 5;",
        "    gzip_min_length 256;",
        "    gzip_types text/plain text/css application/json application/javascript text/xml application/xml image/svg+xml;",
      );
    }
    if (p.mode === "proxy") {
      const up = String(p.upstream).trim();
      if (!/^https?:\/\/[\w.-]+(:\d{1,5})?(\/[\w./-]*)?$/.test(up)) {
        throw xErr("INVALID_UPSTREAM", "The proxy target should look like http://127.0.0.1:3000");
      }
      L.push(
        "    location / {",
        `        proxy_pass ${up};`,
        "        proxy_set_header Host $host;",
        "        proxy_set_header X-Real-IP $remote_addr;",
        "        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;",
        "        proxy_set_header X-Forwarded-Proto $scheme;",
        "        proxy_read_timeout 60s;",
      );
      if (p.ws) {
        L.push("        proxy_http_version 1.1;", "        proxy_set_header Upgrade $http_upgrade;", '        proxy_set_header Connection "upgrade";');
      }
      L.push("    }");
    } else {
      if (!String(p.root).trim()) throw xErr("MISSING_ROOT", "Enter the web root folder for the static site.");
      L.push(
        `    root ${String(p.root).trim()};`,
        "    index index.html;",
        "    location / {",
        "        try_files $uri $uri/ /index.html;",
        "    }",
        "    location ~* \\.(?:css|js|woff2?|png|jpe?g|gif|svg|ico|webp)$ {",
        "        expires 30d;",
        '        add_header Cache-Control "public, immutable";',
        "    }",
      );
    }
    parts.push(`server {\n${L.join("\n")}\n}\n`);
    return {
      answer: `Nginx ${p.mode} config for ${names[0]}`,
      config: parts.join("\n"),
      saveAs: `/etc/nginx/conf.d/${names[0]}.conf`,
      next: "Run nginx -t to test, then reload nginx.",
    };
  },

  "apache-htaccess-rule-generator": (p) => {
    const ips = (raw: string) => {
      const out: string[] = [];
      for (const ln of linesOf(raw, 200)) {
        const res = parseIpNetworkOrAddr(ln);
        if (!res) throw xErr("INVALID_IP", `'${ln.slice(0, 40)}' is not a valid IP address or CIDR range.`);
        out.push(res);
      }
      return out;
    };
    const allow = ips(p.allow);
    const deny = ips(p.deny);
    const o = ["# Generated by ShadowTools. Test on a staging site first.", ""];
    const rewrite: string[] = [];
    if (p.https) rewrite.push("RewriteCond %{HTTPS} off", "RewriteRule ^ https://%{HTTP_HOST}%{REQUEST_URI} [L,R=301]");
    if (p.www === "add") rewrite.push("RewriteCond %{HTTP_HOST} !^www\\. [NC]", "RewriteRule ^ https://www.%{HTTP_HOST}%{REQUEST_URI} [L,R=301]");
    else if (p.www === "remove") rewrite.push("RewriteCond %{HTTP_HOST} ^www\\.(.+)$ [NC]", "RewriteRule ^ https://%1%{REQUEST_URI} [L,R=301]");
    if (p.spa) rewrite.push("RewriteCond %{REQUEST_FILENAME} !-f", "RewriteCond %{REQUEST_FILENAME} !-d", "RewriteRule ^ /index.html [L]");
    if (rewrite.length) o.push("<IfModule mod_rewrite.c>", "RewriteEngine On", ...rewrite, "</IfModule>", "");
    if (p.gzip) {
      o.push(
        "<IfModule mod_deflate.c>",
        "AddOutputFilterByType DEFLATE text/html text/plain text/css text/xml application/json application/javascript application/xml image/svg+xml",
        "</IfModule>",
        "",
      );
    }
    if (p.cache_days) {
      const secs = p.cache_days * 86400;
      o.push(
        "<IfModule mod_expires.c>",
        "ExpiresActive On",
        `ExpiresByType image/png "access plus ${p.cache_days} days"`,
        `ExpiresByType image/jpeg "access plus ${p.cache_days} days"`,
        `ExpiresByType image/webp "access plus ${p.cache_days} days"`,
        `ExpiresByType text/css "access plus ${p.cache_days} days"`,
        `ExpiresByType application/javascript "access plus ${p.cache_days} days"`,
        'ExpiresByType text/html "access plus 0 seconds"',
        "</IfModule>",
        "<IfModule mod_headers.c>",
        '<FilesMatch "\\.(css|js|png|jpe?g|gif|svg|webp|woff2?)$">',
        `Header set Cache-Control "public, max-age=${secs}"`,
        "</FilesMatch>",
        "</IfModule>",
        "",
      );
    }
    if (p.security) {
      o.push(
        "<IfModule mod_headers.c>",
        'Header always set X-Content-Type-Options "nosniff"',
        'Header always set X-Frame-Options "SAMEORIGIN"',
        'Header always set Referrer-Policy "strict-origin-when-cross-origin"',
        'Header always set Strict-Transport-Security "max-age=31536000; includeSubDomains"',
        "</IfModule>",
        "Options -Indexes",
        "",
      );
    }
    if (allow.length || deny.length) {
      o.push("<RequireAll>");
      if (allow.length) for (const x of allow) o.push(`    Require ip ${x}`);
      else o.push("    Require all granted");
      for (const x of deny) o.push(`    Require not ip ${x}`);
      o.push("</RequireAll>", "");
    }
    const dirCount = o.filter((x) => x && !x.startsWith("#") && !x.startsWith("<")).length;
    return {
      answer: `${dirCount} directive line(s)`,
      htaccess: `${o.join("\n").replace(/\s+$/, "")}\n`,
      note: "Apache 2.4 syntax. AllowOverride must be enabled for .htaccess to work.",
    };
  },

  "systemd-service-timer-generator": (p) => {
    const name = checkRx(/^[A-Za-z0-9][A-Za-z0-9_.@-]{0,50}$/, p.name, "Service name");
    const user = checkRx(/^[a-z_][a-z0-9_-]{0,31}$/, p.user, "User");
    const ex = String(p.exec_start).trim();
    if (!ex.startsWith("/") || ex.includes("\n") || /[;&|`$]/.test(ex)) {
      throw xErr("INVALID_COMMAND", "The command must start with a full path (like /usr/bin/node) and must not contain ; & | ` or $.");
    }
    if (String(p.workdir).trim()) checkRx(PATHSAFE_RE, p.workdir, "WorkingDirectory");
    if (String(p.env_file).trim()) checkRx(PATHSAFE_RE, p.env_file, "EnvironmentFile");
    const desc = String(p.description).replace(/[\r\n]/g, " ").trim() || name;
    const svc = ["[Unit]", `Description=${desc}`, "After=network.target", "", "[Service]", `Type=${p.type}`, `User=${user}`];
    if (String(p.workdir).trim()) svc.push(`WorkingDirectory=${String(p.workdir).trim()}`);
    if (String(p.env_file).trim()) svc.push(`EnvironmentFile=${String(p.env_file).trim()}`);
    svc.push(`ExecStart=${ex}`);
    if (p.type === "simple" || p.restart !== "always") {
      svc.push(p.type === "simple" ? `Restart=${p.restart}` : "Restart=no");
      if (p.type === "simple" && p.restart !== "no") svc.push("RestartSec=5");
    }
    if (p.harden) {
      svc.push(
        "NoNewPrivileges=true", "PrivateTmp=true", "ProtectSystem=full", "ProtectHome=true",
        "ProtectKernelTunables=true", "ProtectControlGroups=true", "RestrictSUIDSGID=true", "LockPersonality=true",
      );
    }
    const cal = String(p.on_calendar).trim();
    if (!cal) {
      svc.push("", "[Install]", "WantedBy=multi-user.target");
      return {
        answer: "Service unit file",
        serviceFile: `${svc.join("\n")}\n`,
        saveServiceAs: `/etc/systemd/system/${name}.service`,
        next: `sudo systemctl daemon-reload && sudo systemctl enable --now ${name}.service`,
      };
    }
    if (!/^[\w*:,./ -]{1,80}$/.test(cal)) throw xErr("INVALID_SCHEDULE", "The OnCalendar value has characters that are not allowed.");
    const timer = `[Unit]\nDescription=Run ${name} on a schedule\n\n[Timer]\nOnCalendar=${cal}\nPersistent=true\nUnit=${name}.service\n\n[Install]\nWantedBy=timers.target\n`;
    return {
      answer: "Service and timer unit files",
      serviceFile: `${svc.join("\n")}\n`,
      saveServiceAs: `/etc/systemd/system/${name}.service`,
      timerFile: timer,
      saveTimerAs: `/etc/systemd/system/${name}.timer`,
      next: `sudo systemctl daemon-reload && sudo systemctl enable --now ${name}.timer`,
    };
  },

  "cron-next-runs-systemd-converter": (p) => {
    const sm = /^(\d{4}-\d{2}-\d{2})\s+(\d{2}):(\d{2})$/.exec(String(p.start).trim());
    const startDay = sm ? parseIsoDate(sm[1]) : null;
    if (!sm || !startDay || Number(sm[2]) > 23 || Number(sm[3]) > 59) {
      throw xErr("INVALID_DATE", "Use the start time format YYYY-MM-DD HH:MM, for example 2026-01-01 00:00");
    }
    const start: CronDt = { ...startDay, hh: Number(sm[2]), mm: Number(sm[3]), dow: (weekday(startDay) + 1) % 7 };
    const expr = String(p.expr).trim();
    if (!expr) throw xErr("EMPTY_INPUT", "Please enter an expression.");
    let cron: string;
    let cal: string;
    let note = "";
    let parsed: [Set<number>, boolean][];
    if (p.mode === "cron") {
      const [fields, pr] = parseCron(expr);
      parsed = pr;
      cron = fields.join(" ");
      [cal, note] = cronToCal(fields);
    } else {
      cron = calToCron(expr);
      const [, pr] = parseCron(cron);
      parsed = pr;
      cal = expr;
    }
    const runs = cronNext(parsed, start, p.count);
    if (!runs.length) throw xErr("NEVER_RUNS", "This schedule never runs (for example 31 February).");
    const fmtRun = (t: CronDt, twoSpace: boolean) => {
      const ds = `${String(t.y).padStart(4, "0")}-${String(t.m).padStart(2, "0")}-${String(t.d).padStart(2, "0")} ${String(t.hh).padStart(2, "0")}:${String(t.mm).padStart(2, "0")}`;
      const wd = DOWN[t.dow];
      return twoSpace ? `${ds}  ${wd}` : `${ds} (${wd})`;
    };
    const d: Record<string, unknown> = {
      answer: `cron '${cron}' = OnCalendar '${cal}'`,
      cron,
      onCalendar: cal,
      firstRun: fmtRun(runs[0], false),
      nextRuns: runs.map((t) => fmtRun(t, true)).join("\n"),
      times: runs.length,
    };
    if (note) d.note = note;
    d.verify = `systemd-analyze calendar '${cal}'`;
    return d;
  },

  "kubernetes-yaml-manifest-generator": (p) => {
    const dnsRe = /^[a-z0-9]([-a-z0-9]{0,61}[a-z0-9])?$/;
    const name = checkRx(dnsRe, p.name, "App name");
    const ns = checkRx(dnsRe, p.namespace, "Namespace");
    const img = String(p.image).trim();
    if (!/^[\w./:@-]{1,200}$/.test(img)) throw xErr("INVALID_IMAGE", "The image has characters that are not allowed.");
    const qRe = /^\d+(\.\d+)?(m|Ki|Mi|Gi|Ti)?$/;
    for (const k of ["cpu_req", "cpu_lim", "mem_req", "mem_lim"]) checkRx(qRe, p[k], k, "INVALID_QUANTITY");
    const path = String(p.probe_path).trim() || "/";
    if (!/^\/[\w./-]*$/.test(path)) throw xErr("INVALID_PATH", "The health path must start with / and use simple characters.");
    const host = String(p.host).trim();
    if (host && !HOST_RE.test(host)) throw xErr("INVALID_NAME", "The Ingress host must be a host name like app.example.com.");
    const probe = (delay: number) =>
      `            httpGet:\n              path: ${path}\n              port: ${p.port}\n            initialDelaySeconds: ${delay}\n            periodSeconds: 10`;
    const docs = [
      `apiVersion: apps/v1
kind: Deployment
metadata:
  name: ${name}
  namespace: ${ns}
  labels:
    app: ${name}
spec:
  replicas: ${p.replicas}
  selector:
    matchLabels:
      app: ${name}
  template:
    metadata:
      labels:
        app: ${name}
    spec:
      containers:
        - name: ${name}
          image: ${img}
          ports:
            - containerPort: ${p.port}
          resources:
            requests:
              cpu: ${p.cpu_req}
              memory: ${p.mem_req}
            limits:
              cpu: ${p.cpu_lim}
              memory: ${p.mem_lim}
          readinessProbe:
${probe(5)}
          livenessProbe:
${probe(15)}
`,
      `apiVersion: v1
kind: Service
metadata:
  name: ${name}
  namespace: ${ns}
spec:
  selector:
    app: ${name}
  ports:
    - port: 80
      targetPort: ${p.port}
  type: ClusterIP
`,
    ];
    if (host) {
      const tls = p.tls ? `  tls:\n    - hosts:\n        - ${host}\n      secretName: ${name}-tls\n` : "";
      docs.push(`apiVersion: networking.k8s.io/v1
kind: Ingress
metadata:
  name: ${name}
  namespace: ${ns}
spec:
${tls}  rules:
    - host: ${host}
      http:
        paths:
          - path: /
            pathType: Prefix
            backend:
              service:
                name: ${name}
                port:
                  number: 80
`);
    }
    return {
      answer: `${docs.length} manifest(s): Deployment, Service${host ? ", Ingress" : ""}`,
      manifests: docs.length,
      yaml: docs.join("---\n"),
      apply: "kubectl apply -f manifest.yaml",
    };
  },

  "env-diff-example-sanitizer": (p) => {
    const a = parseEnv(p.a);
    const aKeys = Object.keys(a);
    if (!aKeys.length) throw xErr("EMPTY_INPUT", "The first file has no variables.");
    if (p.mode === "sanitize") {
      const o = aKeys.map((k) => `${k}=${SECRET_RE.test(k) || !p.keep_plain ? "" : a[k]}`);
      const sec = aKeys.filter((k) => SECRET_RE.test(k));
      return {
        answer: `${aKeys.length} variable(s), ${sec.length} secret value(s) removed`,
        variables: aKeys.length,
        secretKeys: sec.join(", ") || "(none)",
        envExample: `${o.join("\n")}\n`,
      };
    }
    const b = parseEnv(p.b);
    const bKeys = Object.keys(b);
    const aSet = new Set(aKeys);
    const bSet = new Set(bKeys);
    const onlyA = aKeys.filter((k) => !bSet.has(k)).sort();
    const onlyB = bKeys.filter((k) => !aSet.has(k)).sort();
    const common = aKeys.filter((k) => bSet.has(k)).sort();
    const changed = common.filter((k) => a[k] !== b[k]);
    const same = common.length - changed.length;
    return {
      answer: `${onlyA.length} only in first, ${onlyB.length} only in second, ${changed.length} changed, ${same} same`,
      onlyInFirst: onlyA.join(", ") || "(none)",
      onlyInSecond: onlyB.join(", ") || "(none)",
      changedKeys: changed.join(", ") || "(none)",
      unchanged: same,
      changes: changed.map((k) => ({
        key: k,
        first: SECRET_RE.test(k) ? "(secret hidden)" : `${a[k].length} chars`,
        second: SECRET_RE.test(k) ? "(secret hidden)" : `${b[k].length} chars`,
      })),
      note: "Values are never printed, only key names.",
    };
  },

  "nginx-apache-access-log-analyzer": (p) => {
    const lines = linesOf(p.log, 100000);
    const ips: Record<string, number> = {};
    const paths: Record<string, number> = {};
    const status: Record<string, number> = {};
    const methods: Record<string, number> = {};
    let totalBytes = 0;
    let bad = 0;
    let ok = 0;
    for (const ln of lines) {
      const m = ACCESS_RE.exec(ln);
      if (!m) {
        bad += 1;
        continue;
      }
      ok += 1;
      const [, ip, , meth, pathRaw, st, by] = m;
      ips[ip] = (ips[ip] ?? 0) + 1;
      const path = p.strip_query ? pathRaw.split("?", 1)[0] : pathRaw;
      paths[path] = (paths[path] ?? 0) + 1;
      status[st] = (status[st] ?? 0) + 1;
      methods[meth] = (methods[meth] ?? 0) + 1;
      totalBytes += by === "-" ? 0 : Number(by);
    }
    if (!ok) throw xErr("NO_LOG_LINES", "No lines in common or combined access log format were found.");
    const cls: Record<string, number> = {};
    for (const [st, cnt] of Object.entries(status)) {
      const grp = `${st[0]}xx`;
      cls[grp] = (cls[grp] ?? 0) + cnt;
    }
    const n4 = cls["4xx"] ?? 0;
    const n5 = cls["5xx"] ?? 0;
    const top = p.top;
    const mostCommon = (c: Record<string, number>, limit?: number) =>
      Object.entries(c)
        .sort((a, b) => b[1] - a[1])
        .slice(0, limit);
    return {
      answer: `${ok} request line(s), ${fN(((n4 + n5) / ok) * 100, 1)}% errors, ${hb(totalBytes)} sent`,
      lines: ok,
      skippedLines: bad,
      totalBytes,
      totalHuman: hb(totalBytes),
      errorRatePercent: rPy(((n4 + n5) / ok) * 100, 2),
      serverErrorRatePercent: rPy((n5 / ok) * 100, 2),
      statusGroups: Object.keys(cls).sort().map((group) => ({ group, count: cls[group] })),
      statusCodes: Object.keys(status).sort().map((s) => ({ status: s, count: status[s] })),
      topIps: mostCommon(ips, top).map(([ip, count]) => ({ ip, count })),
      topPaths: mostCommon(paths, top).map(([path, count]) => ({ path: path.slice(0, 120), count })),
      methods: mostCommon(methods).map(([method, count]) => ({ method, count })),
    };
  },

  "linux-cli-command-builder": (p) => {
    const t = p.task;
    const path = String(p.path).trim();
    const dest = String(p.dest).trim();
    for (const [lab, v] of [["Path", path], ["Destination", dest]] as const) {
      if (v && !SAFE_ARG_RE.test(v)) {
        throw xErr("UNSAFE_ARGUMENT", `${lab} may only use letters, numbers and . / _ - ~ @ : , + = %. Spaces and shell symbols are not allowed.`);
      }
    }
    if (!path) throw xErr("EMPTY_INPUT", "Please fill in the path.");
    const warn: string[] = [];
    let cmd: string;
    if (t.startsWith("tar")) {
      if (!dest) throw xErr("EMPTY_INPUT", "Please give an archive name.");
      const flag = dest.endsWith(".gz") || dest.endsWith(".tgz") ? "z" : dest.endsWith(".bz2") ? "j" : dest.endsWith(".xz") || dest.endsWith(".txz") ? "J" : "";
      if (t === "tar-create") cmd = `tar -c${flag}vf ${shellQ(dest)} ${shellQ(path)}`;
      else if (t === "tar-extract") {
        cmd = `tar -x${flag}vf ${shellQ(dest)} -C ${shellQ(path)}`;
        warn.push("Extracts into the folder given as Path. Make sure it exists. Check the file list first with tar -t.");
      } else cmd = `tar -t${flag}vf ${shellQ(path)}`;
    } else if (t === "rsync") {
      if (!dest) throw xErr("EMPTY_INPUT", "Please give a destination.");
      cmd = `rsync -avh --progress${p.dry_run ? " --dry-run" : ""}${p.delete_extra ? " --delete" : ""} ${shellQ(path)} ${shellQ(dest)}`;
      if (p.delete_extra) warn.push("--delete removes files at the destination that are not in the source. Run with --dry-run first.");
      warn.push("A trailing slash on the source copies the contents, no slash copies the folder itself.");
    } else if (t === "find") {
      const pat = String(p.pattern).trim() || "*";
      if (!SAFE_PAT_RE.test(pat)) throw xErr("UNSAFE_ARGUMENT", "The name pattern may only use letters, numbers, * ? [ ] and . _ -");
      cmd = `find ${shellQ(path)} -type f -name ${shellQ(pat)}`;
      if (p.older_days) cmd += ` -mtime +${p.older_days}`;
      if (String(p.size).trim()) {
        if (!/^[+-]?\d+[cwbkMG]?$/.test(String(p.size).trim())) throw xErr("INVALID_SIZE", "Size should look like +100M, -10k or 500c.");
        cmd += ` -size ${String(p.size).trim()}`;
      }
      cmd += " -print";
      warn.push("This only lists files. Add -delete yourself only after you check the list.");
    } else if (t.startsWith("ufw")) {
      let ip = String(p.from_ip).trim();
      if (ip) {
        const res = parseIpNetworkOrAddr(ip);
        if (!res) throw xErr("INVALID_IP", "The From IP is not a valid IP address or range.");
        ip = res;
      }
      const verb = ({ "ufw-allow": "allow", "ufw-deny": "deny", "ufw-limit": "limit" } as Record<string, string>)[t];
      cmd = `sudo ufw ${verb} ${ip ? `from ${ip} to any port ${p.port} proto ${p.proto}` : `${p.port}/${p.proto}`}`;
      warn.push("Allow SSH (port 22) before you enable ufw on a remote server, or you can lock yourself out.");
    } else {
      const unit = path;
      if (!/^[\w@.:-]+$/.test(unit)) throw xErr("UNSAFE_ARGUMENT", "The unit name may only use letters, numbers and . _ - @ :");
      const since = String(p.since).trim();
      if (!/^[\w :+-]{1,40}$/.test(since)) throw xErr("UNSAFE_ARGUMENT", "The 'since' value may only use letters, numbers, spaces and : + -");
      const sq = /^[\w:+-]+$/.test(since) ? shellQ(since) : `"${since}"`;
      cmd =
        t === "journal-unit"
          ? `journalctl -u ${unit} --since ${sq} -n ${p.lines} --no-pager`
          : `journalctl -p err -b --since ${sq} -n ${p.lines} --no-pager`;
    }
    return {
      answer: cmd,
      command: cmd,
      warnings: warn.join("\n") || "(none)",
      note: "Nothing was run. Read the command before you paste it into a terminal.",
    };
  },

  "tls-ssl-cipher-config-generator": (p) => {
    const s = p.server;
    const modern = p.profile === "modern";
    const hs = "max-age=63072000";
    let L: string[];
    if (s === "nginx") {
      L = [modern ? "ssl_protocols TLSv1.3;" : "ssl_protocols TLSv1.2 TLSv1.3;"];
      if (!modern) L.push(`ssl_ciphers ${CIPHERS_INT};`, "ssl_prefer_server_ciphers off;");
      L.push("ssl_session_timeout 1d;", "ssl_session_cache shared:MozSSL:10m;", "ssl_session_tickets off;");
      if (p.ocsp) L.push("ssl_stapling on;", "ssl_stapling_verify on;");
      if (p.hsts) L.push(`add_header Strict-Transport-Security "${hs}" always;`);
    } else if (s === "apache") {
      L = [modern ? "SSLProtocol -all +TLSv1.3" : "SSLProtocol -all +TLSv1.2 +TLSv1.3"];
      if (!modern) L.push(`SSLCipherSuite ${CIPHERS_INT}`, "SSLHonorCipherOrder off");
      L.push("SSLSessionTickets off");
      if (p.ocsp) L.push("SSLUseStapling On", 'SSLStaplingCache "shmcb:/var/run/ocsp(128000)"');
      if (p.hsts) L.push(`Header always set Strict-Transport-Security "${hs}"`);
    } else if (s === "caddy") {
      L = ["tls {", modern ? "    protocols tls1.3 tls1.3" : "    protocols tls1.2 tls1.3", "}"];
      if (p.hsts) L.push(`header Strict-Transport-Security "${hs}"`);
      if (p.ocsp) L.push("# Caddy staples OCSP automatically, nothing to add.");
    } else {
      L = [
        "global",
        modern ? "    ssl-default-bind-options ssl-min-ver TLSv1.3 no-tls-tickets" : "    ssl-default-bind-options ssl-min-ver TLSv1.2 no-tls-tickets",
      ];
      if (!modern) L.push(`    ssl-default-bind-ciphers ${CIPHERS_INT}`);
      L.push(
        `    ssl-default-bind-ciphersuites ${CIPHERS_13}`,
        "",
        "frontend https",
        "    bind :443 ssl crt /etc/haproxy/certs/site.pem alpn h2,http/1.1",
      );
      if (p.hsts) L.push(`    http-response set-header Strict-Transport-Security ${hs}`);
    }
    const label = ({ nginx: "Nginx", apache: "Apache", caddy: "Caddy", haproxy: "HAProxy" } as Record<string, string>)[s];
    return {
      answer: `${label} ${p.profile} TLS config`,
      config: `${L.join("\n")}\n`,
      protocols: modern ? "TLS 1.3" : "TLS 1.2, TLS 1.3",
      note: "Based on the public Mozilla server-side TLS guidelines. Mozilla updates them over time, so compare with ssl-config.mozilla.org and test your site before you go live.",
    };
  },

  "hosts-file-formatter-deduplicator": (p) => {
    const entries: [IpAddr, string[], string][] = [];
    let dup = 0;
    const bad: Record<string, unknown>[] = [];
    const conflicts: Record<string, unknown>[] = [];
    const seenPair = new Set<string>();
    const owner: Record<string, IpAddr> = {};
    const lines = String(p.hosts).replace(/\r/g, "").split("\n");
    lines.forEach((ln, idx) => {
      const no = idx + 1;
      const hIdx = ln.indexOf("#");
      const body = (hIdx === -1 ? ln : ln.slice(0, hIdx)).trim();
      const cm = hIdx === -1 ? "" : ln.slice(hIdx + 1).trim();
      if (!body) return;
      const parts = body.split(/\s+/);
      const ip = parseIpAddress(parts[0]);
      if (!ip) {
        bad.push({ line: no, problem: `'${parts[0].slice(0, 40)}' is not a valid IP address` });
        return;
      }
      const names: string[] = [];
      for (const h of parts.slice(1)) {
        if (!HOST_RE.test(h)) {
          bad.push({ line: no, problem: `'${h.slice(0, 40)}' is not a valid host name` });
          continue;
        }
        const key = `${ip.str}|${h.toLowerCase()}`;
        if (seenPair.has(key)) {
          dup += 1;
          continue;
        }
        seenPair.add(key);
        const lowH = h.toLowerCase();
        if (lowH in owner && owner[lowH].str !== ip.str && owner[lowH].version === ip.version) {
          conflicts.push({ host: h, firstIp: owner[lowH].str, otherIp: ip.str, line: no });
        }
        if (!(lowH in owner)) owner[lowH] = ip;
        names.push(h);
      }
      if (parts.length < 2) bad.push({ line: no, problem: "no host name after the IP" });
      else if (names.length) entries.push([ip, names, cm]);
    });
    if (!entries.length && !bad.length) throw xErr("EMPTY_INPUT", "Please paste your hosts file.");
    const merged: Record<string, [IpAddr, string[], string]> = {};
    for (const [ip, names, cm] of entries) {
      if (!(ip.str in merged)) merged[ip.str] = [ip, [], ""];
      const e = merged[ip.str];
      for (const n of names) if (!e[1].includes(n)) e[1].push(n);
      if (!e[2]) e[2] = cm;
    }
    const rows = Object.values(merged);
    if (p.sort) {
      rows.sort((a, b) => {
        if (a[0].version !== b[0].version) return a[0].version - b[0].version;
        return a[0].num < b[0].num ? -1 : a[0].num > b[0].num ? 1 : 0;
      });
    }
    const w = Math.max(0, ...rows.map((r) => r[0].str.length)) + 2;
    const out =
      rows
        .map((r) => `${r[0].str.padEnd(w)}${r[1].join(" ")}${p.keep_comments && r[2] ? `  # ${r[2]}` : ""}`)
        .join("\n") + "\n";
    return {
      answer: `${rows.length} address(es), ${dup} duplicate(s) removed, ${conflicts.length} conflict(s), ${bad.length} problem(s)`,
      addresses: rows.length,
      duplicatesRemoved: dup,
      conflicts,
      problems: bad,
      hosts: out,
    };
  },

  "ssh-config-file-generator": (p) => {
    const blocks: string[] = [];
    const aliases = new Set<string>();
    const lines = linesOf(p.hosts, 200);
    lines.forEach((ln, idx) => {
      const i = idx + 1;
      const f = [...ln.split("|").map((x) => x.trim()), "", "", "", "", "", "", ""];
      const [alias, host, user, port, ident, jump, fwd] = f.slice(0, 7);
      if (!/^[\w.-]{1,60}$/.test(alias) || aliases.has(alias)) {
        throw xErr("INVALID_LINE", `Line ${i}: the alias must be unique and use letters, numbers, dots, dashes or underscores.`);
      }
      aliases.add(alias);
      if (!HOST_RE.test(host) && !parseIpAddress(host)) {
        throw xErr("INVALID_LINE", `Line ${i}: '${host.slice(0, 40)}' is not a valid host name or IP address.`);
      }
      if (user && !/^[A-Za-z_][\w.-]{0,31}$/.test(user)) {
        throw xErr("INVALID_LINE", `Line ${i}: the user name has characters that are not allowed.`);
      }
      if (port && (!/^\d+$/.test(port) || Number(port) < 1 || Number(port) > 65535)) {
        throw xErr("INVALID_LINE", `Line ${i}: the port must be 1-65535.`);
      }
      if (ident && !SAFE_ARG_RE.test(ident)) throw xErr("INVALID_LINE", `Line ${i}: the identity file path has characters that are not allowed.`);
      if (jump && !/^[\w.@:,-]{1,100}$/.test(jump)) throw xErr("INVALID_LINE", `Line ${i}: the jump host has characters that are not allowed.`);
      if (fwd && !/^\d{1,5}:[\w.-]+:\d{1,5}$/.test(fwd)) throw xErr("INVALID_LINE", `Line ${i}: forward should look like 5433:localhost:5432`);
      const b = [`Host ${alias}`, `    HostName ${host}`];
      if (user) b.push(`    User ${user}`);
      if (port) b.push(`    Port ${port}`);
      if (ident) {
        b.push(`    IdentityFile ${ident}`);
        if (p.identities_only) b.push("    IdentitiesOnly yes");
      }
      if (jump) b.push(`    ProxyJump ${jump}`);
      if (fwd) b.push(`    LocalForward ${fwd}`);
      blocks.push(b.join("\n"));
    });
    if (!blocks.length) throw xErr("EMPTY_INPUT", "Please add at least one host line.");
    if (p.defaults) blocks.push("Host *\n    ServerAliveInterval 60\n    ServerAliveCountMax 3\n    AddKeysToAgent yes");
    return {
      answer: `${aliases.size} host block(s)`,
      hosts: aliases.size,
      config: `${blocks.join("\n\n")}\n`,
      permissions: "chmod 600 ~/.ssh/config",
      test: "ssh -G <alias> shows the final settings without connecting.",
    };
  },

  "gitignore-template-generator": (p) => {
    const alias: Record<string, string> = {
      nodejs: "node", next: "nextjs", maven: "java", gradle: "java", golang: "go",
      mac: "macos", osx: "macos", intellij: "jetbrains", idea: "jetbrains", secrets: "env", dotenv: "env",
    };
    const names = String(p.stacks)
      .split(/[,\s]+/)
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean)
      .map((n) => alias[n] ?? n);
    const bad = names.filter((n) => !(n in GI_STACKS));
    if (bad.length) throw xErr("UNKNOWN_STACK", `'${bad[0].slice(0, 20)}' is not known. Choose from: ${Object.keys(GI_STACKS).join(", ")}.`);
    if (!names.length) throw xErr("EMPTY_INPUT", "Choose at least one stack.");
    const uniqNames = Array.from(new Set(names));
    const seen = new Set<string>();
    const out: string[] = [];
    for (const n of uniqNames) {
      const block: string[] = [];
      for (const r of GI_STACKS[n]) {
        if (r.startsWith("#")) block.push(r);
        else if (!seen.has(r)) {
          seen.add(r);
          block.push(r);
        }
      }
      if (block.length > 1) out.push(...block, "");
    }
    const ex = String(p.extra).split(",").map((x) => x.trim()).filter(Boolean);
    if (ex.length) out.push("# Project", ...ex.filter((x) => !seen.has(x)), "");
    return {
      answer: `${seen.size + ex.length} rule(s) from ${uniqNames.length} stack(s)`,
      stacks: uniqNames.join(", "),
      rules: seen.size + ex.length,
      gitignore: `${out.join("\n").replace(/\s+$/, "")}\n`,
      tip: "Files that are already tracked stay tracked. Use git rm --cached <file> to stop tracking them.",
    };
  },

  "github-actions-ci-workflow-generator": (p) => {
    const br = checkRx(/^[\w./-]{1,60}$/, p.branch, "Branch");
    const vers = String(p.versions).split(",").map((v) => v.trim()).filter(Boolean);
    if (p.kind !== "docker" && (!vers.length || vers.some((v) => !/^[\w.]{1,12}$/.test(v)))) {
      throw xErr("INVALID_VERSION", "Versions should look like 20, 22 or 3.11, 3.12.");
    }
    const cmd = String(p.test_cmd).trim();
    if (cmd && /[`$&|;<>\n]/.test(cmd)) throw xErr("UNSAFE_COMMAND", "The test command must not contain ` $ & | ; < > or a new line.");
    const on = `on:\n  push:\n    branches: [${br}]\n${p.pr ? "  pull_request:\n" : ""}`;
    const k = p.kind;
    const quoted = vers.map((v) => `"${v}"`).join(", ");
    let job: string;
    if (k === "node") {
      job = `jobs:
  build:
    runs-on: ubuntu-latest
    strategy:
      matrix:
        node-version: [${quoted}]
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: \${{ matrix.node-version }}
          cache: npm
      - run: npm ci
      - run: npm run build --if-present
      - run: ${cmd || "npm test --if-present"}
`;
    } else if (k === "python") {
      job = `jobs:
  test:
    runs-on: ubuntu-latest
    strategy:
      matrix:
        python-version: [${quoted}]
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-python@v5
        with:
          python-version: \${{ matrix.python-version }}
          cache: pip
      - run: pip install -r requirements.txt
      - run: ${cmd || "python -m pytest"}
`;
    } else if (k === "maven") {
      job = `jobs:
  build:
    runs-on: ubuntu-latest
    strategy:
      matrix:
        java-version: [${quoted}]
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-java@v4
        with:
          distribution: temurin
          java-version: \${{ matrix.java-version }}
          cache: maven
      - run: ${cmd || "mvn -B verify"}
`;
    } else {
      job = `jobs:
  docker:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: docker/setup-buildx-action@v3
      - uses: docker/build-push-action@v6
        with:
          context: .
          push: false
          tags: app:ci
          cache-from: type=gha
          cache-to: type=gha,mode=max
`;
    }
    return {
      answer: `CI workflow for ${k}`,
      workflow: `name: CI\n\n${on}\n${job}`,
      saveAs: ".github/workflows/ci.yml",
      note: "Pin action versions to a commit SHA if your team requires it.",
    };
  },

  "log-level-stacktrace-filter": (p) => {
    const entries: [string, string[]][] = [];
    const lvlMap: Record<string, string> = { TRACE: "DEBUG", WARNING: "WARN", SEVERE: "ERROR", FATAL: "ERROR", CRITICAL: "ERROR" };
    for (const ln of String(p.log).replace(/\r/g, "").split("\n")) {
      if (!ln.trim()) continue;
      const m = LVL_RE.exec(ln.slice(0, 120));
      const trimmedLeft = ln.replace(/^\s+/, "");
      const cont =
        ln.startsWith(" ") ||
        ln.startsWith("\t") ||
        trimmedLeft.startsWith("at ") ||
        trimmedLeft.startsWith("Caused by") ||
        trimmedLeft.startsWith("...") ||
        (!m && entries.length > 0 && EXC_RE.test(ln.trim()));
      if (cont && entries.length) entries[entries.length - 1][1].push(ln);
      else if (m) entries.push([lvlMap[m[1]] ?? m[1], [ln]]);
      else if (entries.length) entries[entries.length - 1][1].push(ln);
    }
    if (!entries.length) throw xErr("NO_LOG_LINES", "No log levels (ERROR, WARN, INFO, DEBUG) were found.");
    const want = new Set<string>();
    if (p.error) want.add("ERROR");
    if (p.warn) want.add("WARN");
    if (p.info) want.add("INFO");
    if (p.debug) want.add("DEBUG");
    const counts: Record<string, number> = {};
    for (const [lvl] of entries) counts[lvl] = (counts[lvl] ?? 0) + 1;
    const keep = entries.filter(([lvl]) => want.has(lvl));
    const groups: Record<string, { level: string; count: number }> = {};
    for (const [lvl, ls] of keep) {
      const blob = ls.join("\n");
      const m = EXC_RE.exec(blob);
      let key: string;
      if (m) {
        key = `${m[1]}: ${(m[2] ?? "").trim().replace(/\b\d[\d.,]*\b|0x[0-9a-fA-F]+/g, "N").slice(0, 100)}`;
      } else if (lvl === "ERROR" || lvl === "WARN") {
        key = ls[0].replace(/\b\d[\d.,:-]*\b/g, "N").replace(/^\S+\s+\S+\s+/, "").slice(0, 100);
      } else continue;
      if (!(key in groups)) groups[key] = { level: lvl, count: 0 };
      groups[key].count += 1;
    }
    const shown = keep.flatMap(([, ls]) => ls).slice(0, p.max_lines);
    const lvlStr = Object.entries(counts)
      .sort((a, b) => b[1] - a[1])
      .map(([k, v]) => `${k}=${v}`)
      .join(", ");
    const grpRows = Object.entries(groups)
      .sort((a, b) => b[1].count - a[1].count)
      .slice(0, 50)
      .map(([problem, g]) => ({ count: g.count, level: g.level, problem }));
    return {
      answer: `${keep.length} of ${entries.length} entries shown, ${Object.keys(groups).length} distinct problem(s)`,
      entries: entries.length,
      levelCounts: lvlStr,
      shownEntries: keep.length,
      groups: grpRows,
      filtered: shown.join("\n"),
    };
  },

  "raid-disk-capacity-iops-calculator": (p) => {
    const lv = p.level;
    const n = p.disks;
    const sz = Number(p.size_tb);
    const need = ({ "0": 2, "1": 2, "5": 3, "6": 4, "10": 4 } as Record<string, number>)[lv];
    if (n < need) throw xErr("TOO_FEW_DISKS", `RAID ${lv} needs at least ${need} disks.`);
    if (lv === "10" && n % 2) throw xErr("ODD_DISKS", "RAID 10 needs an even number of disks.");
    const usable = ({ "0": n * sz, "1": sz, "5": (n - 1) * sz, "6": (n - 2) * sz, "10": (n / 2) * sz } as Record<string, number>)[lv];
    const tol = ({
      "0": "none (any 1 disk loss destroys the array)",
      "1": `${n - 1} disk(s)`,
      "5": "1 disk",
      "6": "2 disks",
      "10": `1 disk per mirror pair (at least 1, up to ${Math.floor(n / 2)} if each loss is in a different pair)`,
    } as Record<string, string>)[lv];
    const pen = ({ "0": 1, "1": 2, "5": 4, "6": 6, "10": 2 } as Record<string, number>)[lv];
    const rawR = n * p.disk_iops;
    const wr = lv !== "1" ? (n * p.disk_iops) / pen : p.disk_iops;
    const rd = rawR;
    const r = p.read_pct / 100;
    const mixed = 1 / (r / rd + (1 - r) / wr);
    const rawTb = n * sz;
    return {
      answer: `RAID ${lv}: ${fN(usable, 2)} TB usable of ${fN(rawTb, 2)} TB raw (${fN((usable / rawTb) * 100, 0)}%)`,
      usableTB: rPy(usable, 3),
      usableTiB: rPy((usable * 1e12) / 2 ** 40, 3),
      rawTB: rPy(rawTb, 3),
      efficiencyPercent: rPy((usable / rawTb) * 100, 1),
      faultTolerance: tol,
      writePenalty: pen,
      readIops: rPy(rd),
      writeIops: rPy(wr),
      mixedIops: rPy(mixed),
      note: "Estimates from simple formulas. Controller cache, SSD behaviour and rebuild time change real results. RAID is not a backup.",
    };
  },

  "server-bandwidth-transfer-calculator": (p) => {
    const effHits = p.hits * (1 - p.cache_pct / 100);
    const dayBytes = effHits * p.payload_kb * 1000;
    const month = dayBytes * p.days;
    const avgMbps = (dayBytes * 8) / 86400 / 1e6;
    const peak = avgMbps * p.peak_factor;
    const secs = (p.file_gb * 1e9 * 8) / ((p.link_mbps * 1e6 * p.efficiency) / 100);
    const totalSec = rPy(secs);
    const h = Math.floor(totalSec / 3600);
    const rem = totalSec % 3600;
    return {
      answer: `About ${fN(month / 1e12, 2)} TB per month, ${fN(avgMbps, 2)} Mbps average, ${fN(peak, 2)} Mbps at peak`,
      monthlyTB: rPy(month / 1e12, 3),
      monthlyGB: rPy(month / 1e9, 1),
      dailyGB: rPy(dayBytes / 1e9, 2),
      averageMbps: rPy(avgMbps, 3),
      peakMbps: rPy(peak, 3),
      transferTimeSeconds: rPy(secs, 1),
      transferTime: `${h}h ${Math.floor(rem / 60)}m ${rem % 60}s`,
      note: "Decimal units (1 TB = 1,000 GB). Add headers, TLS overhead and retries if you pay per byte.",
    };
  },

  "jvm-heap-memory-swap-calculator": (p) => {
    const host = Number(p.host_gb) * 1024;
    let limit = (host * p.app_share) / 100;
    limit = Math.min(limit, host - p.os_reserve_mb);
    const stacks = p.threads * 1.0;
    const overhead = p.metaspace_mb + stacks + 128 + 0.05 * limit;
    let xmx = limit - overhead;
    if (xmx < 64) {
      throw xErr("TOO_LITTLE_MEMORY", "There is not enough memory left for a heap. Raise the RAM share, lower the OS reserve or reduce threads.");
    }
    xmx = Math.floor(xmx / 64) * 64;
    const gb = host / 1024;
    let swap = gb <= 2 ? 2 * gb : gb <= 8 ? gb : gb <= 64 ? Math.max(4, gb / 2) : 4.0;
    if (p.hibernate === "yes") swap = gb + gb ** 0.5;
    return {
      answer: `-Xms${xmx}m -Xmx${xmx}m inside a ${Math.trunc(limit)} MB limit`,
      xmxMB: xmx,
      xmsMB: xmx,
      containerMemLimitMB: Math.trunc(limit),
      containerMemLimit: `${Math.trunc(limit)}m`,
      overheadMB: Math.trunc(overhead),
      jvmFlags: `-Xms${xmx}m -Xmx${xmx}m -XX:MaxMetaspaceSize=${p.metaspace_mb}m -XX:+UseG1GC -XX:+ExitOnOutOfMemoryError`,
      percentFlagAlternative: `-XX:MaxRAMPercentage=${Math.max(25, Math.min(80, rPy((xmx / limit) * 100)))}.0`,
      swapGB: rPy(swap, 1),
      swappiness: "vm.swappiness=10",
      note: "Starting values. Watch GC logs and real memory use, then adjust. Heap size equal for -Xms and -Xmx avoids resize pauses.",
    };
  },

  "well-known-port-protocol-lookup": (p) => {
    const q = String(p.query).trim().toLowerCase();
    if (!q) throw xErr("EMPTY_INPUT", "Please enter a port number, a range or a service name.");
    const m = /^(\d{1,5})(?:\s*-\s*(\d{1,5}))?$/.exec(q);
    let hit: [number, string, string, string][];
    let note = "";
    if (m) {
      const a = Number(m[1]);
      const b = Number(m[2] ?? m[1]);
      if (a < 1 || a > 65535 || b < 1 || b > 65535 || a > b) {
        throw xErr("INVALID_PORT", "Ports must be between 1 and 65535, and a range goes from small to large.");
      }
      if (b - a > 20000) throw xErr("RANGE_TOO_LARGE", "Use a range of at most 20,000 ports.");
      hit = PORTS.filter((r) => a <= r[0] && r[0] <= b);
      const kind = a < 1024 ? "Registered / well-known" : a < 49152 ? "Registered" : "Dynamic / private (49152-65535)";
      note = a === b ? `Port ${a} is in the ${kind.toLowerCase()} range.` : "";
    } else {
      if (!/^[\w .+/()-]{1,40}$/.test(q)) throw xErr("INVALID_QUERY", "Search with a number, a range like 80-90, or a service name.");
      hit = PORTS.filter((r) => r[2].toLowerCase().includes(q) || r[3].toLowerCase().includes(q));
    }
    if (p.proto !== "any") hit = hit.filter((r) => r[1].includes(p.proto));
    const table = hit.slice(0, 100).map((r) => ({
      port: r[0],
      protocol: r[1].toUpperCase(),
      service: r[2],
      securityNote: r[3],
    }));
    const d: Record<string, unknown> = {
      answer: hit.length ? `${hit.length} match(es) for '${q}'` : `No well-known service is listed for '${q}'`,
      matches: hit.length,
      results: table,
    };
    if (note) d.rangeNote = note;
    if (!hit.length) d.tip = "Not listed does not mean unused. Check with ss -tulpn on the server to see what really listens.";
    return d;
  },
});
