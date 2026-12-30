/* Developer Tools - group 6: time, networking, numbers and HTTP reference data (8 tools), ported from dev_net.py. */
import { ClientToolError, type TextOut } from "../shared/report";
import { Opts, R, dumpJson } from "../shared/opts";
import { khActive, khPhrase, textIn, tx, WEEKDAYS_KH } from "./kh";
import { WEEKDAYS, dayOfYear, parseIsoDate, toOrdinal, weekday, type Ymd } from "../shared/dates";
import { compressedV6, explodedV6, formatV4, inNet, isGlobal, isMulticast, isPrivate, parseV4, parseV6, type Version } from "../shared/ip";
import { loadJson } from "../shared/pyjson";
import { quote, unquote } from "./encoding";
import { runtimeT } from "@/i18n/runtime";

const E = (code: string, msg: string) => new ClientToolError(code, msg);
const unquotePlus = (s: string) => unquote(s.replace(/\+/g, " "));

// ------------------------------------------------------------------------------------------------- timestamps
const DAYS_SHORT = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const MONTHS_SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const EPOCH_MS = 0;

function parseOffsetMinutes(raw: string): number {
  const s = (raw || "UTC").trim();
  if (["UTC", "Z", "GMT", ""].includes(s.toUpperCase())) return 0;
  const m = /^(?:UTC|GMT)?\s*([+-])(\d{1,2})(?::?(\d{2}))?$/i.exec(s);
  if (!m) throw E("INVALID_OPTION", runtimeT("engineErrors.dev.theTimeZoneMustBeUtc"));
  const h = Number(m[2]),
    mi = Number(m[3] || 0);
  if (h > 14 || mi > 59) throw E("INVALID_OPTION", runtimeT("engineErrors.dev.theUtcOffsetMustBeBetween"));
  return (m[1] === "-" ? -1 : 1) * (h * 60 + mi);
}

function fmtOffset(mins: number): string {
  const sign = mins >= 0 ? "+" : "-";
  const a = Math.abs(mins);
  return `${sign}${String(Math.floor(a / 60)).padStart(2, "0")}:${String(a % 60).padStart(2, "0")}`;
}

function daysSinceCivil(y: number, m: number, d: number): number {
  const yy = y - (m <= 2 ? 1 : 0);
  const era = Math.floor(yy / 400);
  const yoe = yy - era * 400;
  const doy = Math.floor((153 * (m + (m > 2 ? -3 : 9)) + 2) / 5) + d - 1;
  const doe = yoe * 365 + Math.floor(yoe / 4) - Math.floor(yoe / 100) + doy;
  return era * 146097 + doe - 719468;
}

function civilFromDays(z: number): [number, number, number] {
  const zz = z + 719468;
  const era = Math.floor(zz / 146097);
  const doe = zz - era * 146097;
  const yoe = Math.floor((doe - Math.floor(doe / 1460) + Math.floor(doe / 36524) - Math.floor(doe / 146096)) / 365);
  let y = yoe + era * 400;
  const doy = doe - (365 * yoe + Math.floor(yoe / 4) - Math.floor(yoe / 100));
  const mp = Math.floor((5 * doy + 2) / 153);
  const d = doy - Math.floor((153 * mp + 2) / 5) + 1;
  const m = mp + (mp < 10 ? 3 : -9);
  if (m <= 2) y += 1;
  return [y, m, d];
}

function splitMicros(micros: number): { y: number; m: number; d: number; hh: number; mm: number; ss: number; us: number } {
  const sec = Math.floor(micros / 1_000_000);
  const us = micros - sec * 1_000_000;
  const days = Math.floor(sec / 86400);
  const rem = sec - days * 86400;
  const [y, m, d] = civilFromDays(days);
  const hh = Math.floor(rem / 3600);
  const mm = Math.floor((rem % 3600) / 60);
  const ss = rem % 60;
  return { y, m, d, hh, mm, ss, us };
}

function parseIsoDateTime(s: string, defaultOffsetMin: number): { micros: number; assumedTz: boolean } | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2})(?:\.(\d+))?)?)?(Z|[+-]\d{2}:?\d{2})?$/i.exec(s.trim());
  if (!m) return null;
  const y = Number(m[1]),
    mo = Number(m[2]),
    d = Number(m[3]);
  if (!parseIsoDate(`${m[1]}-${m[2]}-${m[3]}`)) return null;
  const hh = Number(m[4] || 0),
    mm = Number(m[5] || 0),
    ss = Number(m[6] || 0);
  if (hh > 23 || mm > 59 || ss > 59) return null;
  const frac = (m[7] || "").slice(0, 6).padEnd(6, "0");
  const us = Number(frac);
  let offsetMin = defaultOffsetMin;
  let assumedTz = true;
  if (m[8]) {
    assumedTz = false;
    if (m[8].toUpperCase() === "Z") offsetMin = 0;
    else {
      const om = /^([+-])(\d{2}):?(\d{2})$/.exec(m[8])!;
      const oh = Number(om[2]),
        omi = Number(om[3]);
      if (oh > 23 || omi > 59) return null;
      offsetMin = (om[1] === "-" ? -1 : 1) * (oh * 60 + omi);
    }
  }
  const days = daysSinceCivil(y, mo, d);
  const utcSec = days * 86400 + hh * 3600 + mm * 60 + ss - offsetMin * 60;
  return { micros: utcSec * 1_000_000 + us, assumedTz };
}

function isoWeekNum(x: Ymd): number {
  const jan4: Ymd = { y: x.y, m: 1, d: 4 };
  const jan4Mon = toOrdinal(jan4) - weekday(jan4);
  const targetMon = toOrdinal(x) - weekday(x);
  if (targetMon < jan4Mon) return isoWeekNum({ y: x.y - 1, m: 12, d: 31 });
  const nextJan4: Ymd = { y: x.y + 1, m: 1, d: 4 };
  const nextJan4Mon = toOrdinal(nextJan4) - weekday(nextJan4);
  if (targetMon >= nextJan4Mon) return 1;
  return Math.floor((targetMon - jan4Mon) / 7) + 1;
}

export interface UnixTimestampResult {
  interpretedAs: string;
  unixSeconds: number;
  unixMilliseconds: number;
  unixMicroseconds: number;
  iso8601Utc: string;
  rfc2822Utc: string;
  dayOfWeek: string;
  dayOfYear: number;
  isoWeek: number;
  timezone?: string;
  iso8601Local?: string;
  localDateTime?: string;
}

function convertUnixTimestamp(
  rawInput: string,
  unitOpt: "auto" | "s" | "ms" | "us" | "ns" = "auto",
  timezoneOpt = "UTC",
): UnixTimestampResult {
  const raw = rawInput.trim();
  const tzMin = parseOffsetMinutes(timezoneOpt || "UTC");
  let unit: "auto" | "s" | "ms" | "us" | "ns" = unitOpt;
  let micros = 0;
  let kind = "";
  const badTs = () => E("INVALID_TIMESTAMP", runtimeT("engineErrors.dev.enterAUnixTimestampLike1700000000"));

  if (!raw) throw badTs();
  if (raw.toLowerCase() === "now") {
    micros = (Date.now() - EPOCH_MS) * 1000;
    kind = tx("current time");
  } else if (/^-?\d+(\.\d+)?$/.test(raw)) {
    const num = Number(raw);
    if (!Number.isFinite(num)) throw badTs();
    if (unit === "auto") {
      const a = Math.abs(num);
      unit = a < 1e11 ? "s" : a < 1e14 ? "ms" : a < 1e17 ? "us" : "ns";
    }
    const mult = unit === "s" ? 1_000_000 : unit === "ms" ? 1_000 : unit === "us" ? 1 : 0.001;
    micros = Math.round(num * mult);
    kind = tx(
      `Unix timestamp in ${unit === "s" ? "seconds" : unit === "ms" ? "milliseconds" : unit === "us" ? "microseconds" : "nanoseconds"}`,
    );
  } else {
    const parsed = parseIsoDateTime(raw, tzMin);
    if (!parsed) throw badTs();
    micros = parsed.micros;
    kind = tx("date and time");
    if (parsed.assumedTz) {
      const zone = tzMin === 0 ? "UTC" : "UTC" + fmtOffset(tzMin);
      kind += khActive() ? khPhrase.readAs(zone) : ` (read as ${zone} because no offset was given)`;
    }
  }

  const utc = splitMicros(micros);
  if (utc.y < 1 || utc.y > 9999) throw E("INVALID_TIMESTAMP", runtimeT("engineErrors.dev.thatDateIsOutsideTheSupported"));
  const isoPad = (n: number, w = 2) => String(n).padStart(w, "0");
  const usPart = utc.us ? `.${isoPad(utc.us, 6).replace(/0+$/, "")}` : "";
  const isoUtc = `${isoPad(utc.y, 4)}-${isoPad(utc.m)}-${isoPad(utc.d)}T${isoPad(utc.hh)}:${isoPad(utc.mm)}:${isoPad(utc.ss)}${usPart}Z`;
  const ymd: Ymd = { y: utc.y, m: utc.m, d: utc.d };
  const dowIdx = weekday(ymd);
  const dow = khActive() ? WEEKDAYS_KH[dowIdx] : WEEKDAYS[dowIdx];
  const rfc2822Utc = `${DAYS_SHORT[dowIdx]}, ${isoPad(utc.d)} ${MONTHS_SHORT[utc.m - 1]} ${isoPad(utc.y, 4)} ${isoPad(utc.hh)}:${isoPad(utc.mm)}:${isoPad(utc.ss)} GMT`;
  const unixSeconds = micros >= 0 ? Math.floor(micros / 1_000_000) : -Math.floor(-micros / 1_000_000);
  const out: UnixTimestampResult = {
    interpretedAs: kind,
    unixSeconds,
    unixMilliseconds: Math.trunc(micros / 1000),
    unixMicroseconds: micros,
    iso8601Utc: isoUtc,
    rfc2822Utc,
    dayOfWeek: dow,
    dayOfYear: dayOfYear(ymd),
    isoWeek: isoWeekNum(ymd),
  };
  if (tzMin !== 0) {
    const loc = splitMicros(micros + tzMin * 60 * 1_000_000);
    const localDate = `${isoPad(loc.y, 4)}-${isoPad(loc.m)}-${isoPad(loc.d)} ${isoPad(loc.hh)}:${isoPad(loc.mm)}:${isoPad(loc.ss)}`;
    out.timezone = "UTC" + fmtOffset(tzMin);
    out.iso8601Local = `${isoPad(loc.y, 4)}-${isoPad(loc.m)}-${isoPad(loc.d)}T${isoPad(loc.hh)}:${isoPad(loc.mm)}:${isoPad(loc.ss)}${fmtOffset(tzMin)}`;
    out.localDateTime = localDate;
  }
  return out;
}

function unixTimestampConverter(o: Opts): TextOut {
  const raw = textIn(o, "input", true, 200, "a Unix timestamp or a date").trim();
  const tz = o.str("timezone", "UTC", false, null, 20) || "UTC";
  const unit = o.choice("unit", ["auto", "s", "ms", "us", "ns"] as const, "auto");
  const out = convertUnixTimestamp(raw, unit, tz);
  return R(dumpJson(out as unknown as Record<string, unknown>) + "\n", "timestamp.json", { unixSeconds: out.unixSeconds });
}

// ------------------------------------------------------------------------------------------------- URL parser
const DEFAULT_PORTS: Record<string, number> = {
  http: 80,
  https: 443,
  ftp: 21,
  ssh: 22,
  ws: 80,
  wss: 443,
  smtp: 25,
  imap: 143,
  ldap: 389,
  postgres: 5432,
  postgresql: 5432,
  mysql: 3306,
  redis: 6379,
  mongodb: 27017,
};

function parseQueryPairs(qs: string, maxFields = 1000): [string, string][] {
  if (!qs) return [];
  const rawPairs = qs.split("&").filter((p) => p.length > 0);
  if (rawPairs.length > maxFields) throw E("INPUT_TOO_LARGE", runtimeT("engineErrors.dev.theQueryStringHasMoreThan", { maxFields }));
  return rawPairs.map((part) => {
    const eq = part.indexOf("=");
    const k = eq === -1 ? part : part.slice(0, eq);
    const v = eq === -1 ? "" : part.slice(eq + 1);
    return [unquotePlus(k), unquotePlus(v)];
  });
}

function collectPairs(pairs: [string, string][]): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of pairs) {
    if (k in out) out[k] = Array.isArray(out[k]) ? [...(out[k] as unknown[]), v] : [out[k], v];
    else out[k] = v;
  }
  return out;
}

function urlParser(o: Opts): TextOut {
  const raw = textIn(o, "input", true, 8000, "a URL").trim();
  if (/[\x00-\x1f\x7f]/.test(raw)) throw E("INVALID_URL", runtimeT("engineErrors.dev.theUrlContainsControlCharacters"));
  const notes: string[] = [];
  let urlStr = raw;
  if (!/^[A-Za-z][A-Za-z0-9+.-]*:/.test(raw) || /^[A-Za-z0-9.-]+:\d+(\/|$)/.test(raw)) {
    urlStr = raw.startsWith("//") ? `https:${raw}` : `https://${raw}`;
    notes.push("No scheme was found, so https:// was assumed.");
  }
  const m = /^([A-Za-z][A-Za-z0-9+.-]*):(?:\/\/([^/?#]*))?([^?#]*)(?:\?([^#]*))?(?:#(.*))?$/.exec(urlStr);
  if (!m) throw E("INVALID_URL", runtimeT("engineErrors.dev.thisIsNotAValidUrl"));
  const scheme = m[1].toLowerCase();
  const authority = m[2] ?? "";
  const path = m[3] ?? "";
  const query = m[4] ?? "";
  const fragment = m[5] ?? "";

  let username: string | null = null;
  let password: string | null = null;
  let hostPart = authority;
  const at = authority.lastIndexOf("@");
  if (at !== -1) {
    const userInfo = authority.slice(0, at);
    hostPart = authority.slice(at + 1);
    const colon = userInfo.indexOf(":");
    if (colon !== -1) {
      username = unquote(userInfo.slice(0, colon));
      password = "***";
      notes.push("This URL contains a password. Never share links that include credentials.");
    } else {
      username = unquote(userInfo);
    }
  }

  let hostname: string | null = null;
  let port: number | null = null;
  if (hostPart) {
    if (hostPart.startsWith("[")) {
      const end = hostPart.indexOf("]");
      if (end === -1) throw E("INVALID_URL", runtimeT("engineErrors.dev.invalidIpv6HostInUrl"));
      hostname = hostPart.slice(1, end).toLowerCase();
      const rest = hostPart.slice(end + 1);
      if (rest.startsWith(":")) {
        const ps = rest.slice(1);
        if (ps) {
          if (!/^\d+$/.test(ps) || Number(ps) > 65535) throw E("INVALID_URL", runtimeT("engineErrors.dev.portOutOfRange065535"));
          port = Number(ps);
        }
      }
    } else {
      const colon = hostPart.lastIndexOf(":");
      if (colon !== -1) {
        hostname = hostPart.slice(0, colon).toLowerCase();
        const ps = hostPart.slice(colon + 1);
        if (ps) {
          if (!/^\d+$/.test(ps) || Number(ps) > 65535) throw E("INVALID_URL", runtimeT("engineErrors.dev.portOutOfRange065535"));
          port = Number(ps);
        }
      } else {
        hostname = hostPart.toLowerCase();
      }
    }
  }
  if (!hostname && !["mailto", "tel", "data", "file", "javascript", "urn"].includes(scheme)) {
    throw E("INVALID_URL", runtimeT("engineErrors.dev.noHostNameWasFoundIn"));
  }
  if (["javascript", "data", "vbscript"].includes(scheme)) {
    notes.push(`The '${scheme}:' scheme can run or embed code - treat this link as untrusted.`);
  }
  const pairs = parseQueryPairs(query, 1000);
  const outRaw: Record<string, unknown> = {
    href: urlStr,
    scheme,
    username,
    password,
    host: hostPart || null,
    hostname,
    port,
    effectivePort: port ?? DEFAULT_PORTS[scheme] ?? null,
    origin: hostname ? `${scheme}://${hostPart}` : null,
    path,
    pathSegments: path.split("/").filter(Boolean).map(unquotePlus),
    query,
    queryParams: pairs.map(([key, value]) => ({ key, value })),
    queryObject: collectPairs(pairs),
    fragment,
    notes: notes.length ? notes : null,
  };
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(outRaw)) {
    if (v === null || v === "" || (Array.isArray(v) && !v.length) || (typeof v === "object" && !Array.isArray(v) && !Object.keys(v).length))
      continue;
    out[k] = v;
  }
  out.scheme = scheme;
  out.path = path;
  return R(dumpJson(out) + "\n", "url.json", { host: hostname || "" });
}

// ------------------------------------------------------------------------------------------------- query string <-> JSON
function typedVal(v: string): unknown {
  if (v === "true" || v === "false") return v === "true";
  if (v === "null") return null;
  if (/^-?(0|[1-9]\d{0,14})$/.test(v)) return Number(v);
  if (/^-?(0|[1-9]\d{0,14})\.\d{1,14}$/.test(v)) return Number(v);
  return v;
}

function putKey(d: Record<string, unknown>, k: string, v: unknown, dup: string): void {
  if (!(k in d)) d[k] = v;
  else if (dup === "array") d[k] = Array.isArray(d[k]) ? [...(d[k] as unknown[]), v] : [d[k], v];
  else if (dup === "last") d[k] = v;
}

function setNested(root: Record<string, unknown>, key: string, value: unknown, dup: string): void {
  const m = /^([^[\]]+)((?:\[[^[\]]*\])*)$/.exec(key);
  if (!m || !m[2]) {
    putKey(root, key, value, dup);
    return;
  }
  const path = [m[1], ...Array.from(m[2].matchAll(/\[([^[\]]*)\]/g), (x) => x[1])];
  if (path.length > 10) throw E("INPUT_TOO_LARGE", runtimeT("engineErrors.dev.aKeyIsNestedMoreThan"));
  let cur: unknown = root;
  for (let i = 0; i < path.length; i++) {
    const p = path[i];
    const last = i === path.length - 1;
    const nxt = last ? null : path[i + 1];
    if (Array.isArray(cur)) {
      if (p === "") {
        if (last) cur.push(value);
        else {
          const node: unknown = nxt === "" ? [] : {};
          cur.push(node);
          cur = node;
        }
        continue;
      }
      throw E("INVALID_QUERY", runtimeT("engineErrors.dev.mixedArrayAndObjectKeysCannot"));
    }
    const obj = cur as Record<string, unknown>;
    if (last) {
      if (p === "") throw E("INVALID_QUERY", runtimeT("engineErrors.dev.aKeyCannotEndWithAn"));
      putKey(obj, p, value, dup);
    } else {
      if (!(p in obj) || typeof obj[p] !== "object" || obj[p] === null) obj[p] = nxt === "" ? [] : {};
      cur = obj[p];
      if (Array.isArray(cur) && nxt !== "") throw E("INVALID_QUERY", runtimeT("engineErrors.dev.mixedArrayAndObjectKeysCannot"));
    }
  }
}

function toQs(obj: unknown, prefix: string, out: string[], style: string, depth = 0): void {
  if (depth > 10) throw E("INPUT_TOO_LARGE", runtimeT("engineErrors.dev.theJsonIsNestedTooDeeply"));
  const enc = (s: string) => quote(s, "");
  if (obj && typeof obj === "object" && !Array.isArray(obj)) {
    for (const [k, v] of Object.entries(obj as Record<string, unknown>)) {
      const next = prefix ? (style === "brackets" ? `${prefix}[${k}]` : `${prefix}.${k}`) : k;
      toQs(v, next, out, style, depth + 1);
    }
  } else if (Array.isArray(obj)) {
    for (const v of obj) toQs(v, style === "brackets" ? `${prefix}[]` : prefix, out, style, depth + 1);
  } else {
    const val = obj === null || obj === undefined ? "" : obj === true ? "true" : obj === false ? "false" : String(obj);
    const keyEnc = prefix.includes("[") ? quote(prefix, "[]") : enc(prefix);
    out.push(`${keyEnc}=${enc(val)}`);
  }
}

function queryStringToJson(o: Opts): TextOut {
  let text = textIn(o, "input", true, 200_000, "a query string or URL").trim();
  if (o.choice("direction", ["qs-to-json", "json-to-qs"] as const, "qs-to-json") === "json-to-qs") {
    const obj = loadJson(text);
    if (!obj || typeof obj !== "object" || Array.isArray(obj)) throw E("INVALID_JSON", 'A query string needs a JSON object ({ "a": 1 }).');
    const out: string[] = [];
    toQs(obj, "", out, o.choice("arrayStyle", ["repeat", "brackets"] as const, "repeat"));
    return R(`?${out.join("&")}\n`, "query.txt", { parameters: out.length });
  }
  if (text.includes("?")) text = text.split("?").slice(1).join("?");
  text = text.split("#")[0].replace(/^[?&]+/, "");
  const pairs = parseQueryPairs(text, 1000);
  if (!pairs.length) throw E("INVALID_QUERY", runtimeT("engineErrors.dev.noKeyValuePairsWereFound"));
  const dup = o.choice("duplicates", ["array", "last", "first"] as const, "array");
  const typed = o.bool("parseValues", false);
  const nested = o.bool("nested", false);
  const result: Record<string, unknown> = {};
  for (const [k, v] of pairs) {
    const val = typed ? typedVal(v) : v;
    if (nested) setNested(result, k, val, dup);
    else putKey(result, k, val, dup);
  }
  const ind = o.choice("indent", ["2", "4", "tab", "0"] as const, "2");
  return R(dumpJson(result, ind === "tab" ? "\t" : ind === "0" ? null : Number(ind)) + "\n", "query.json", { parameters: pairs.length });
}

// ------------------------------------------------------------------------------------------------- subnet / CIDR
function formatIp(v: Version, n: bigint): string {
  return v === 4 ? formatV4(n) : compressedV6(n);
}

function parseInterface(raw: string): {
  version: Version;
  ip: bigint;
  network: bigint;
  prefix: number;
  mask: bigint;
  hostMask: bigint;
  broadcast: bigint;
  total: bigint;
} {
  let s = raw.trim().replace(/\s*\/\s*/g, "/");
  const maskMatch = /^(\S+)\s+(\d{1,3}(?:\.\d{1,3}){3})$/.exec(s);
  if (maskMatch) {
    const host = parseV4(maskMatch[1]);
    const mask = parseV4(maskMatch[2]);
    if (host === null || mask === null) throw E("INVALID_CIDR", runtimeT("engineErrors.dev.theSubnetMaskIsNotValid"));
    const bits = mask.toString(2).padStart(32, "0");
    if (bits.includes("01")) throw E("INVALID_CIDR", runtimeT("engineErrors.dev.theSubnetMaskIsNotValid"));
    s = `${formatV4(host)}/${bits.split("1").length - 1}`;
  }
  const slash = s.indexOf("/");
  const addrPart = slash === -1 ? s : s.slice(0, slash);
  const v4 = parseV4(addrPart);
  const v6 = v4 === null ? parseV6(addrPart) : null;
  if (v4 === null && v6 === null) {
    throw E("INVALID_CIDR", runtimeT("engineErrors.dev.isNotAValidIpAddress", { raw: raw.slice(0, 60) }));
  }
  const version: Version = v4 !== null ? 4 : 6;
  const maxBits = version === 4 ? 32 : 128;
  const ip = (v4 ?? v6)!;
  let prefix = maxBits;
  if (slash !== -1) {
    const pStr = s.slice(slash + 1);
    if (!/^\d+$/.test(pStr)) throw E("INVALID_CIDR", runtimeT("engineErrors.dev.isNotAValidIpAddress2", { raw: raw.slice(0, 60) }));
    prefix = Number(pStr);
    if (prefix < 0 || prefix > maxBits)
      throw E("INVALID_CIDR", runtimeT("engineErrors.dev.hasAPrefixOutside0", { raw: raw.slice(0, 60), maxBits }));
  }
  const allOnes = (1n << BigInt(maxBits)) - 1n;
  const hostMask = prefix === maxBits ? 0n : (1n << BigInt(maxBits - prefix)) - 1n;
  const mask = allOnes ^ hostMask;
  const network = ip & mask;
  const broadcast = network | hostMask;
  const total = 1n << BigInt(maxBits - prefix);
  return { version, ip, network, prefix, mask, hostMask, broadcast, total };
}

function subnetCidrCalculator(o: Opts): TextOut {
  const raw = textIn(o, "input", true, 200, "a CIDR block such as 192.168.1.0/24").trim();
  const iface = parseInterface(raw);
  const v4 = iface.version === 4;
  const cidr = `${formatIp(iface.version, iface.network)}/${iface.prefix}`;
  const out: Record<string, unknown> = {
    version: iface.version,
    inputAddress: formatIp(iface.version, iface.ip),
    network: formatIp(iface.version, iface.network),
    cidr,
    prefixLength: iface.prefix,
    netmask: formatIp(iface.version, iface.mask),
  };
  if (v4) {
    out.wildcardMask = formatV4(iface.hostMask);
    out.binaryNetmask = formatV4(iface.mask)
      .split(".")
      .map((x) => Number(x).toString(2).padStart(8, "0"))
      .join(".");
    out.broadcast = iface.prefix < 31 ? formatV4(iface.broadcast) : null;
    if (iface.prefix <= 30) {
      out.firstHost = formatV4(iface.network + 1n);
      out.lastHost = formatV4(iface.broadcast - 1n);
      out.usableHosts = Number(iface.total - 2n);
    } else if (iface.prefix === 31) {
      out.firstHost = formatV4(iface.network);
      out.lastHost = formatV4(iface.broadcast);
      out.usableHosts = 2;
      out.note = "A /31 is a point-to-point link (RFC 3021): both addresses are usable.";
    } else {
      out.firstHost = formatV4(iface.network);
      out.lastHost = formatV4(iface.network);
      out.usableHosts = 1;
      out.note = "A /32 is a single host.";
    }
    const firstOctet = Number(formatV4(iface.ip).split(".")[0]);
    out.ipClass =
      firstOctet < 128 ? "A" : firstOctet < 192 ? "B" : firstOctet < 224 ? "C" : firstOctet < 240 ? "D (multicast)" : "E (reserved)";
  } else {
    out.compressed = cidr;
    out.exploded = `${explodedV6(iface.network)}/${iface.prefix}`;
    out.firstAddress = compressedV6(iface.network);
    out.lastAddress = compressedV6(iface.broadcast);
    out.usableHosts = iface.total.toString();
  }
  out.totalAddresses = iface.total > 2n ** 53n ? iface.total.toString() : Number(iface.total);
  const linkLocal = v4 ? inNet(4, iface.ip, [4, parseV4("169.254.0.0")!, 16]) : inNet(6, iface.ip, [6, parseV6("fe80::")!, 10]);
  const loopback = v4 ? inNet(4, iface.ip, [4, parseV4("127.0.0.0")!, 8]) : iface.ip === 1n;
  out.flags = {
    private: isPrivate(iface.version, iface.ip),
    loopback,
    linkLocal,
    multicast: isMulticast(iface.version, iface.ip),
    global: isGlobal(iface.version, iface.ip),
  };
  const split = o.int("splitPrefix", null, 0, 128);
  if (split) {
    const maxBits = v4 ? 32 : 128;
    if (split <= iface.prefix || split > maxBits) {
      throw E("INVALID_OPTION", runtimeT("engineErrors.dev.theSplitPrefixMustBeLarger", { iface: iface.prefix, maxBits }));
    }
    if (split - iface.prefix > 10) {
      throw E("INVALID_OPTION", runtimeT("engineErrors.dev.thatWouldCreateMoreThan1"));
    }
    const count = 1 << (split - iface.prefix);
    const step = 1n << BigInt(maxBits - split);
    const list: Record<string, unknown>[] = [];
    for (let i = 0; i < count; i++) {
      const subNet = iface.network + BigInt(i) * step;
      const subBc = subNet + step - 1n;
      const entry: Record<string, unknown> = {
        network: `${formatIp(iface.version, subNet)}/${split}`,
        first: formatIp(iface.version, subNet + (v4 && split <= 30 ? 1n : 0n)),
        last: formatIp(iface.version, subBc - (v4 && split <= 30 ? 1n : 0n)),
      };
      if (v4 && split <= 30) entry.broadcast = formatV4(subBc);
      list.push(entry);
    }
    out.subnets = { count: list.length, list };
  }
  return R(dumpJson(out) + "\n", "subnet.json", { cidr });
}

// ------------------------------------------------------------------------------------------------- number base
const DIGITS = "0123456789abcdefghijklmnopqrstuvwxyz";

function toBase(n: bigint, base: number): string {
  if (n === 0n) return "0";
  const sign = n < 0n ? "-" : "";
  let v = n < 0n ? -n : n;
  const b = BigInt(base);
  const out: string[] = [];
  while (v > 0n) {
    out.push(DIGITS[Number(v % b)]);
    v /= b;
  }
  return sign + out.reverse().join("");
}

function parseBigIntBase(body: string, base: number): bigint {
  const b = BigInt(base);
  let n = 0n;
  for (const ch of body.toLowerCase()) n = n * b + BigInt(DIGITS.indexOf(ch));
  return n;
}

function numberBaseConverter(o: Opts): TextOut {
  const raw = textIn(o, "input", true, 4000, "a number").trim().replace(/[_ ]/g, "");
  const baseS = o.choice("fromBase", ["auto", "2", "8", "10", "16", "32", "36"] as const, "auto");
  const neg = raw.startsWith("-");
  let body = raw.replace(/^[+-]+/, "");
  let base = 10;
  if (baseS === "auto") {
    const pm: Record<string, number> = { "0x": 16, "0b": 2, "0o": 8 };
    const pref = body.slice(0, 2).toLowerCase();
    if (pref in pm) {
      base = pm[pref];
      body = body.slice(2);
    } else if (/^[0-9]+$/.test(body)) {
      base = 10;
    } else if (/^[0-9a-fA-F]+$/.test(body)) {
      throw E("INVALID_NUMBER", runtimeT("engineErrors.dev.lettersWereFoundAddA0x"));
    }
  } else {
    base = Number(baseS);
    const pm: Record<number, string> = { 16: "0x", 2: "0b", 8: "0o" };
    if (base in pm && body.slice(0, 2).toLowerCase() === pm[base]) body = body.slice(2);
  }
  if (!body) throw E("INVALID_NUMBER", runtimeT("engineErrors.dev.enterAWholeNumber"));
  if (body.includes(".")) throw E("INVALID_NUMBER", runtimeT("engineErrors.dev.onlyWholeNumbersIntegersAreSupported"));
  if (body.length > 2000) throw E("INPUT_TOO_LARGE", runtimeT("engineErrors.dev.theNumberHasMoreThan2"));
  const allowed = DIGITS.slice(0, base);
  for (const c of body) {
    if (!allowed.includes(c.toLowerCase())) throw E("INVALID_NUMBER", runtimeT("engineErrors.dev.isNotAValidDigitIn", { c, base }));
  }
  let n = parseBigIntBase(body, base);
  if (neg) n = -n;
  const absN = n < 0n ? -n : n;
  const bitLen = absN === 0n ? 0 : absN.toString(2).length;
  if (bitLen > 6000) throw E("INPUT_TOO_LARGE", runtimeT("engineErrors.dev.theNumberIsTooLargeMore"));
  const b = toBase(absN, 2);
  const padded = b.padStart(Math.ceil(b.length / 4) * 4, "0");
  const groups = padded.match(/.{4}/g) ?? [padded];
  const out: Record<string, unknown> = {
    inputBase: base,
    decimal: n.toString(),
    binary: toBase(n, 2),
    octal: toBase(n, 8),
    hexadecimal: toBase(n, 16).toUpperCase(),
    base32: toBase(n, 32),
    base36: toBase(n, 36),
    binaryGrouped: (n < 0n ? "-" : "") + groups.join(" "),
    bitLength: bitLen,
  };
  const custom = o.int("customBase", null, 2, 36);
  if (custom) out[`base${custom}`] = toBase(n, custom);
  const twos: Record<string, string> = {};
  for (const width of [8, 16, 32, 64]) {
    const min = -(1n << BigInt(width - 1));
    const max = 1n << BigInt(width);
    if (n < 0n && n >= min && n < max) {
      twos[`${width}-bit`] = (n & ((1n << BigInt(width)) - 1n)).toString(2).padStart(width, "0");
    }
  }
  if (Object.keys(twos).length) out.twosComplement = twos;
  return R(dumpJson(out) + "\n", "number-bases.json", { decimal: n.toString().slice(0, 60) });
}

// ------------------------------------------------------------------------------------------------- HTTP status codes
const STATUS_TABLE = `100|Continue|The server received the request headers; the client should send the body.|RFC 9110
101|Switching Protocols|The server is switching to the protocol the client asked for (for example WebSocket).|RFC 9110
102|Processing|The server is still working on the request (WebDAV).|RFC 2518
103|Early Hints|Lets the browser start preloading resources while the final response is prepared.|RFC 8297
200|OK|The request succeeded.|RFC 9110
201|Created|The request succeeded and a new resource was created.|RFC 9110
202|Accepted|The request was accepted but is not finished yet.|RFC 9110
203|Non-Authoritative Information|The response was modified by a proxy.|RFC 9110
204|No Content|The request succeeded and there is nothing to send back.|RFC 9110
205|Reset Content|The client should reset the document view (for example clear a form).|RFC 9110
206|Partial Content|Only part of the resource is returned, as asked by a Range header.|RFC 9110
207|Multi-Status|Several separate results are reported in one response (WebDAV).|RFC 4918
208|Already Reported|Members were already listed in an earlier part of the response (WebDAV).|RFC 5842
226|IM Used|The server applied one or more instance manipulations to the resource.|RFC 3229
300|Multiple Choices|There are several possible responses for this request.|RFC 9110
301|Moved Permanently|The resource has a new permanent URL; update your links.|RFC 9110
302|Found|The resource is temporarily at another URL.|RFC 9110
303|See Other|Fetch the result from another URL using GET.|RFC 9110
304|Not Modified|The cached copy is still valid; no body is sent.|RFC 9110
305|Use Proxy|The resource must be accessed through a proxy (deprecated).|RFC 9110
307|Temporary Redirect|Repeat the same request, same method, at another URL.|RFC 9110
308|Permanent Redirect|The resource moved permanently; keep using the same method.|RFC 9110
400|Bad Request|The server could not understand the request because of malformed syntax or invalid data.|RFC 9110
401|Unauthorized|Authentication is required or has failed (really 'unauthenticated').|RFC 9110
402|Payment Required|Reserved for future use; some APIs use it for billing limits.|RFC 9110
403|Forbidden|You are known, but you are not allowed to do this.|RFC 9110
404|Not Found|The server can not find the requested resource.|RFC 9110
405|Method Not Allowed|The HTTP method is not supported for this URL.|RFC 9110
406|Not Acceptable|The server can not produce a response matching the Accept headers.|RFC 9110
407|Proxy Authentication Required|You must authenticate with the proxy first.|RFC 9110
408|Request Timeout|The server gave up waiting for the request.|RFC 9110
409|Conflict|The request conflicts with the current state of the resource (for example an edit conflict).|RFC 9110
410|Gone|The resource used to exist and was removed on purpose.|RFC 9110
411|Length Required|The request needs a Content-Length header.|RFC 9110
412|Precondition Failed|A condition in the request headers (such as If-Match) was not met.|RFC 9110
413|Content Too Large|The request body is larger than the server accepts.|RFC 9110
414|URI Too Long|The URL is longer than the server accepts.|RFC 9110
415|Unsupported Media Type|The request body format is not supported.|RFC 9110
416|Range Not Satisfiable|The requested byte range can not be served.|RFC 9110
417|Expectation Failed|The Expect request header could not be met.|RFC 9110
418|I'm a teapot|An April Fools' joke code: the server refuses to brew coffee because it is a teapot.|RFC 2324
421|Misdirected Request|The request was sent to a server that can not answer it.|RFC 9110
422|Unprocessable Content|The request is well-formed but its content is semantically invalid (common for validation errors).|RFC 9110
423|Locked|The resource is locked (WebDAV).|RFC 4918
424|Failed Dependency|The request failed because an earlier request failed (WebDAV).|RFC 4918
425|Too Early|The server is unwilling to risk processing a request that might be replayed.|RFC 8470
426|Upgrade Required|The client must switch to another protocol.|RFC 9110
428|Precondition Required|The server requires the request to be conditional.|RFC 6585
429|Too Many Requests|Rate limit exceeded; slow down and retry later (see Retry-After).|RFC 6585
431|Request Header Fields Too Large|The headers are too large.|RFC 6585
451|Unavailable For Legal Reasons|The resource is blocked for legal reasons.|RFC 7725
500|Internal Server Error|The server hit an unexpected problem.|RFC 9110
501|Not Implemented|The server does not support the requested functionality.|RFC 9110
502|Bad Gateway|A gateway or proxy got an invalid response from the upstream server.|RFC 9110
503|Service Unavailable|The server is overloaded or down for maintenance; try again later.|RFC 9110
504|Gateway Timeout|A gateway or proxy did not get a response from the upstream server in time.|RFC 9110
505|HTTP Version Not Supported|The HTTP version used in the request is not supported.|RFC 9110
506|Variant Also Negotiates|Content negotiation resulted in a circular reference.|RFC 2295
507|Insufficient Storage|The server can not store what is needed to finish the request (WebDAV).|RFC 4918
508|Loop Detected|The server found an infinite loop while processing (WebDAV).|RFC 5842
510|Not Extended|Further extensions to the request are required.|RFC 2774
511|Network Authentication Required|The client must authenticate to gain network access (captive portals).|RFC 6585`;

const STATUS_CLASSES: Record<string, string> = {
  "1": "Informational",
  "2": "Success",
  "3": "Redirection",
  "4": "Client error",
  "5": "Server error",
};

function httpStatusCodeLookup(o: Opts): TextOut {
  const q = (o.str("input", "", false, null, 200) || "").trim().toLowerCase();
  let rows = STATUS_TABLE.split("\n").map((line) => {
    const [codeStr, name, description, spec] = line.split("|");
    return { code: Number(codeStr), name, description, spec, class: STATUS_CLASSES[codeStr[0]] };
  });
  if (q) {
    const m = /^([1-5])xx$/.exec(q);
    if (/^\d{3}$/.test(q)) rows = rows.filter((r) => r.code === Number(q));
    else if (m) rows = rows.filter((r) => String(r.code).startsWith(m[1]));
    else
      rows = rows.filter(
        (r) => r.name.toLowerCase().includes(q) || r.description.toLowerCase().includes(q) || r.class.toLowerCase().includes(q),
      );
    if (!rows.length) throw E("NOT_FOUND", runtimeT("engineErrors.dev.noHttpStatusCodeMatchesTry", { q: q.slice(0, 40) }));
  }
  if (o.choice("format", ["json", "table"] as const, "json") === "table") {
    const text =
      "| Code | Name | Class | Description |\n|---|---|---|---|\n" +
      rows.map((r) => `| ${r.code} | ${r.name} | ${r.class} | ${r.description} |`).join("\n") +
      "\n";
    return R(text, "http-status-codes.md", { matches: rows.length });
  }
  return R(dumpJson(rows) + "\n", "http-status-codes.json", { matches: rows.length });
}

// ------------------------------------------------------------------------------------------------- MIME types
const MIME_TABLE = `text/plain|txt,text,log,conf|Plain text
text/html|html,htm|HTML document
text/css|css|Cascading Style Sheet
text/csv|csv|Comma-separated values
text/markdown|md,markdown|Markdown document
text/javascript|js,mjs|JavaScript source
text/calendar|ics|iCalendar event
text/xml|xml|XML (text)
text/yaml|yaml,yml|YAML document
application/json|json|JSON data
application/ld+json|jsonld|JSON-LD data
application/xml|xml|XML data
application/pdf|pdf|Portable Document Format
application/zip|zip|ZIP archive
application/gzip|gz|GZip archive
application/x-tar|tar|Tar archive
application/x-7z-compressed|7z|7-Zip archive
application/vnd.rar|rar|RAR archive
application/x-bzip2|bz2|BZip2 archive
application/octet-stream|bin,exe,dll|Arbitrary binary data
application/javascript|js|JavaScript (legacy type)
application/wasm|wasm|WebAssembly module
application/rtf|rtf|Rich Text Format
application/sql|sql|SQL script
application/graphql|graphql|GraphQL query
application/toml|toml|TOML configuration
application/x-sh|sh|Shell script
application/x-www-form-urlencoded||HTML form data (not a file type)
application/msword|doc|Microsoft Word (old)
application/vnd.openxmlformats-officedocument.wordprocessingml.document|docx|Microsoft Word
application/vnd.ms-excel|xls|Microsoft Excel (old)
application/vnd.openxmlformats-officedocument.spreadsheetml.sheet|xlsx|Microsoft Excel
application/vnd.ms-powerpoint|ppt|Microsoft PowerPoint (old)
application/vnd.openxmlformats-officedocument.presentationml.presentation|pptx|Microsoft PowerPoint
application/vnd.oasis.opendocument.text|odt|OpenDocument text
application/vnd.oasis.opendocument.spreadsheet|ods|OpenDocument spreadsheet
application/vnd.oasis.opendocument.presentation|odp|OpenDocument presentation
application/epub+zip|epub|EPUB e-book
application/vnd.android.package-archive|apk|Android package
application/java-archive|jar|Java archive
application/x-pem-file|pem|PEM certificate or key
application/pkcs12|p12,pfx|PKCS#12 bundle
application/x-x509-ca-cert|crt,cer|X.509 certificate
application/manifest+json|webmanifest|Web app manifest
application/x-ndjson|ndjson|Newline-delimited JSON
application/vnd.api+json||JSON:API document
application/problem+json||HTTP problem details (RFC 9457)
image/png|png|PNG image
image/jpeg|jpg,jpeg,jpe|JPEG image
image/gif|gif|GIF image
image/webp|webp|WebP image
image/avif|avif|AVIF image
image/heic|heic|HEIC image
image/svg+xml|svg|SVG vector image
image/bmp|bmp|Bitmap image
image/tiff|tif,tiff|TIFF image
image/x-icon|ico|Icon
image/vnd.microsoft.icon|ico|Icon (IANA)
audio/mpeg|mp3|MP3 audio
audio/wav|wav|WAV audio
audio/ogg|ogg,oga|Ogg audio
audio/flac|flac|FLAC audio
audio/aac|aac|AAC audio
audio/mp4|m4a|MPEG-4 audio
audio/webm|weba|WebM audio
video/mp4|mp4,m4v|MP4 video
video/webm|webm|WebM video
video/ogg|ogv|Ogg video
video/quicktime|mov|QuickTime video
video/x-msvideo|avi|AVI video
video/x-matroska|mkv|Matroska video
video/mpeg|mpeg,mpg|MPEG video
font/woff|woff|Web Open Font Format
font/woff2|woff2|Web Open Font Format 2
font/ttf|ttf|TrueType font
font/otf|otf|OpenType font
multipart/form-data||Multipart form upload (not a file type)
multipart/byteranges||Multiple byte ranges (not a file type)
message/rfc822|eml|E-mail message`;

function mimeTypeLookup(o: Opts): TextOut {
  const q = (o.str("input", "", false, null, 200) || "").trim().toLowerCase();
  let rows = MIME_TABLE.split("\n").map((line) => {
    const [mimeType, exts, description] = line.split("|");
    return { mimeType, extensions: exts ? exts.split(",").map((e) => `.${e}`) : [], catalog: mimeType.split("/")[0], description };
  });
  if (q) {
    const qe = q.replace(/^\.+/, "");
    let hit = rows.filter((r) => r.mimeType === q || r.extensions.some((e) => e.slice(1) === qe));
    if (!hit.length)
      hit = rows.filter(
        (r) => r.mimeType.includes(q) || r.description.toLowerCase().includes(q) || r.extensions.some((e) => e.slice(1) === qe),
      );
    if (!hit.length) throw E("NOT_FOUND", runtimeT("engineErrors.dev.nothingMatchesTryAnExtensionLike", { q: q.slice(0, 40) }));
    rows = hit;
  }
  if (o.choice("format", ["json", "table"] as const, "json") === "table") {
    const text =
      "| MIME type | Extensions | Description |\n|---|---|---|\n" +
      rows.map((r) => `| ${r.mimeType} | ${r.extensions.join(", ")} | ${r.description} |`).join("\n") +
      "\n";
    return R(text, "mime-types.md", { matches: rows.length });
  }
  return R(dumpJson(rows) + "\n", "mime-types.json", { matches: rows.length });
}

// ------------------------------------------------------------------------------------------------- user agent
const BOTS: [string, RegExp][] = [
  ["Googlebot", /Googlebot(?:-[A-Za-z]+)?\/([\d.]+)/],
  ["Bingbot", /bingbot\/([\d.]+)/],
  ["DuckDuckBot", /DuckDuckBot\/([\d.]+)/],
  ["Baiduspider", /Baiduspider\/([\d.]+)/],
  ["YandexBot", /YandexBot\/([\d.]+)/],
  ["Applebot", /Applebot\/([\d.]+)/],
  ["Slurp", /Slurp/],
  ["FacebookBot", /facebookexternalhit\/([\d.]+)/],
  ["Twitterbot", /Twitterbot\/([\d.]+)/],
  ["LinkedInBot", /LinkedInBot\/([\d.]+)/],
  ["AhrefsBot", /AhrefsBot\/([\d.]+)/],
  ["SemrushBot", /SemrushBot\/([\d.]+)/],
  ["GPTBot", /GPTBot\/([\d.]+)/],
  ["ClaudeBot", /ClaudeBot\/([\d.]+)/],
  ["curl", /^curl\/([\d.]+)/],
  ["Wget", /^Wget\/([\d.]+)/],
  ["python-requests", /python-requests\/([\d.]+)/],
  ["Go-http-client", /Go-http-client\/([\d.]+)/],
  ["PostmanRuntime", /PostmanRuntime\/([\d.]+)/],
  ["HTTPie", /HTTPie\/([\d.]+)/],
  ["Java", /^Java\/([\d._]+)/],
  ["axios", /^axios\/([\d.]+)/],
  ["node-fetch", /^node-fetch\/([\d.]+)/],
  ["okhttp", /^okhttp\/([\d.]+)/],
];
const BROWSERS: [string, RegExp][] = [
  ["Edge", /(?:Edg|EdgA|EdgiOS)\/([\d.]+)/],
  ["Edge (legacy)", /Edge\/([\d.]+)/],
  ["Opera", /(?:OPR|OPiOS)\/([\d.]+)/],
  ["Opera", /Opera\/([\d.]+)/],
  ["Samsung Internet", /SamsungBrowser\/([\d.]+)/],
  ["UC Browser", /UCBrowser\/([\d.]+)/],
  ["Vivaldi", /Vivaldi\/([\d.]+)/],
  ["Firefox", /(?:Firefox|FxiOS)\/([\d.]+)/],
  ["Chrome", /(?:Chrome|CriOS)\/([\d.]+)/],
  ["Internet Explorer", /MSIE ([\d.]+)/],
  ["Internet Explorer", /Trident\/.*?rv:([\d.]+)/],
  ["Safari", /Version\/([\d.]+).*Safari\//],
];
const WIN_MAP: Record<string, string> = {
  "10.0": "Windows 10 / 11",
  "6.3": "Windows 8.1",
  "6.2": "Windows 8",
  "6.1": "Windows 7",
  "6.0": "Windows Vista",
  "5.1": "Windows XP",
  "5.2": "Windows XP x64",
};

function userAgentParser(o: Opts): TextOut {
  const ua = textIn(o, "input", true, 2000, "a User-Agent string")
    .trim()
    .replace(/^"+|"+$/g, "");
  let bot: { name: string; version: string | null } | null = null;
  for (const [n, p] of BOTS) {
    const m = p.exec(ua);
    if (m) {
      bot = { name: n, version: m[1] ?? null };
      break;
    }
  }
  let browser: { name: string; version: string | null; major: string | null } | null = null;
  for (const [n, p] of BROWSERS) {
    const m = p.exec(ua);
    if (m) {
      browser = { name: n, version: m[1], major: m[1].split(".")[0] };
      break;
    }
  }
  if (bot && !browser) {
    browser = { name: bot.name, version: bot.version, major: (bot.version || "").split(".")[0] || null };
  }
  let engine: { name: string; version?: string | null } | null = null;
  if (/Edge\//.test(ua)) engine = { name: "EdgeHTML" };
  else if (ua.includes("Trident/") || ua.includes("MSIE")) engine = { name: "Trident" };
  else if (/Gecko\/\d/.test(ua) && !ua.split("Gecko/")[0].slice(-6).includes("like Gecko")) engine = { name: "Gecko" };
  else if (/Chrome\/|CriOS\/|EdgA?\/|OPR\/|SamsungBrowser\//.test(ua))
    engine = { name: /CriOS|FxiOS|EdgiOS/.test(ua) ? "WebKit" : "Blink" };
  else if (ua.includes("AppleWebKit/")) engine = { name: "WebKit" };
  if (engine) {
    const re =
      engine.name === "Gecko"
        ? /rv:([\d.]+)/
        : engine.name === "Trident"
          ? /Trident\/([\d.]+)/
          : engine.name === "EdgeHTML"
            ? /Edge\/([\d.]+)/
            : /(?:Chrome|AppleWebKit)\/([\d.]+)/;
    const m = re.exec(ua);
    engine.version = m ? m[1] : null;
  }

  let osn: string | null = null;
  let osv: string | null = null;
  let om: RegExpExecArray | null;
  if ((om = /Windows NT ([\d.]+)/.exec(ua))) {
    osn = "Windows";
    osv = WIN_MAP[om[1]] ?? om[1];
  } else if ((om = /Windows Phone (?:OS )?([\d.]+)/.exec(ua))) {
    osn = "Windows Phone";
    osv = om[1];
  } else if ((om = /(?:iPhone|CPU) OS ([\d_]+)/.exec(ua))) {
    osn = "iOS";
    osv = om[1].replace(/_/g, ".");
  } else if (ua.includes("iPad")) {
    osn = "iPadOS";
  } else if ((om = /Android ([\d.]+)/.exec(ua))) {
    osn = "Android";
    osv = om[1];
  } else if (ua.includes("Android")) {
    osn = "Android";
  } else if ((om = /Mac OS X ([\d_.]+)/.exec(ua))) {
    osn = "macOS";
    osv = om[1].replace(/_/g, ".");
  } else if (ua.includes("CrOS")) {
    osn = "Chrome OS";
  } else if ((om = /Ubuntu|Fedora|Debian|SUSE|Arch/.exec(ua))) {
    osn = `Linux (${om[0]})`;
  } else if (ua.includes("Linux") || ua.includes("X11")) {
    osn = "Linux";
  }

  let model: string | null = null;
  if ((om = /Android [\d.]+; ([^;)]+?)(?: Build\/[^;)]*)?[;)]/.exec(ua))) {
    const cand = om[1].trim();
    if (!["mobile", "k", "linux", "u"].includes(cand.toLowerCase())) model = cand;
  } else if (ua.includes("iPhone")) model = "iPhone";
  else if (ua.includes("iPad")) model = "iPad";

  const dtype = bot
    ? "bot"
    : ua.includes("iPad") || ua.includes("Tablet") || (ua.includes("Android") && !ua.includes("Mobile"))
      ? "tablet"
      : /Mobile|iPhone|iPod|Windows Phone|Opera Mini/.test(ua)
        ? "mobile"
        : /SmartTV|Smart-TV|Tizen|HbbTV|AppleTV|Roku|BRAVIA/.test(ua)
          ? "tv"
          : osn || browser
            ? "desktop"
            : "unknown";
  const arch = /arm64|aarch64|ARM64/.test(ua)
    ? "arm64"
    : /x86_64|x64|Win64|WOW64|amd64|AMD64/.test(ua)
      ? "x64"
      : /i[3-6]86|x86/.test(ua)
        ? "x86"
        : null;
  const notes: string[] = [];
  if (osn === "macOS" && osv && osv.startsWith("10.15"))
    notes.push("Browsers freeze the macOS version at 10.15.7 in the User-Agent, so newer macOS versions look like 10.15.");
  if (browser && browser.name === "Chrome" && /Chrome\/\d+\.0\.0\.0/.test(ua))
    notes.push("Chrome reduces its version to MAJOR.0.0.0 in the User-Agent (UA reduction).");

  const out: Record<string, unknown> = {
    userAgent: ua,
    isBot: Boolean(bot),
    browser,
    engine,
    os: osn ? { name: osn, version: osv } : null,
    device: { type: dtype, model },
    architecture: arch,
    notes: notes.length ? notes : null,
  };
  if (!browser && !osn && !bot) out.warning = "This User-Agent was not recognised.";
  const cleaned: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(out)) if (v !== null) cleaned[k] = v;
  return R(dumpJson(cleaned) + "\n", "user-agent.json", { browser: browser?.name ?? null, device: dtype });
}

export const NET_TOOLS: Record<string, (o: Opts) => TextOut> = {
  "unix-timestamp-converter": unixTimestampConverter,
  "url-parser": urlParser,
  "query-string-to-json": queryStringToJson,
  "subnet-cidr-calculator": subnetCidrCalculator,
  "number-base-converter": numberBaseConverter,
  "http-status-code-lookup": httpStatusCodeLookup,
  "mime-type-lookup": mimeTypeLookup,
  "user-agent-parser": userAgentParser,
};
