/* All 18 Email & Communication Tools (100% browser-side, port of email_tools.py). */
import { sha1 } from "@noble/hashes/legacy.js";
import { sha256 } from "@noble/hashes/sha2.js";
import { bytesToHex } from "@noble/hashes/utils.js";
import catalog from "../../../../../shadowtools-backend/src/main/resources/catalog/email-communication-tools.json";
import { addDays, daysInMonth, iso, type Ymd } from "../shared/dates";
import { pyRound, pyTitle, splitLines } from "../shared/py";
import { TextOut } from "../shared/report";
import { linesOf, xErr, xkitEngine } from "../shared/xkit";

const rPy = (x: number, nd = 2) => Number(pyRound(x, nd));
const rInt = (x: number) => Number(pyRound(x, 0));
const pyFloatStr = (x: number) => (Number.isInteger(x) ? `${x}.0` : String(x));

const EMAIL_RX = /^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?)+$/;
const DOMAIN_RX = /^(?=.{1,253}$)(?:[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?\.)+[A-Za-z]{2,63}$/;
const SPFDOM_RX = /^[A-Za-z0-9_](?:[A-Za-z0-9_.-]{0,250})\.[A-Za-z]{2,63}$/;
const HEX_RX = /^#[0-9A-Fa-f]{6}$/;

const htmlEsc = (s: string) =>
  String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#x27;");

function checkEmails(raw: string, label = "addresses", cap = 200): string[] {
  const out: string[] = [];
  for (const part of String(raw).split(/[,;\n]+/)) {
    const x = part.trim();
    if (!x) continue;
    if (!EMAIL_RX.test(x) || x.includes("..")) throw xErr("INVALID_EMAIL", `'${x.slice(0, 40)}' is not a valid email address in ${label}.`);
    out.push(x);
  }
  if (out.length > cap) throw xErr("TOO_MANY_LINES", `Use at most ${cap} addresses in ${label}.`);
  return out;
}

function checkUrl(v: string, label: string, schemes: readonly string[] = ["http", "https"]): string {
  const s = v.trim();
  const m = /^([A-Za-z][A-Za-z0-9+.-]*):(.*)$/.exec(s);
  const scheme = m ? m[1].toLowerCase() : "";
  const rest = m ? m[2] : "";
  const hasNetloc = rest.startsWith("//") && rest.slice(2).split(/[/?#]/)[0].length > 0;
  if (!schemes.includes(scheme) || ((scheme === "http" || scheme === "https") && !hasNetloc) || /[\s<>"']/.test(s)) {
    throw xErr("INVALID_URL", `${label} must be a link starting with ${schemes.map((sc) => `${sc}://`).join(" or ")} and have no spaces.`);
  }
  return s;
}

function checkColor(v: string, label = "The color"): string {
  const s = v.trim();
  if (!HEX_RX.test(s)) throw xErr("INVALID_COLOR", `${label} must look like #1A73E8.`);
  return s;
}

function csvEncode(rows: string[][]): string {
  return (
    rows
      .map((r) =>
        r
          .map((c) => {
            const s = String(c);
            return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
          })
          .join(","),
      )
      .join("\r\n") + "\r\n"
  );
}

/* ------------------------------------------------------------------ raw email header & MIME helpers */
function parseEmailHeaders(raw: string): Map<string, string[]> {
  const headEnd = raw.search(/\r?\n\r?\n/);
  const headText = headEnd >= 0 ? raw.slice(0, headEnd) : raw;
  const unfolded = headText.replace(/\r?\n[ \t]+/g, " ");
  const map = new Map<string, string[]>();
  for (const ln of unfolded.split(/\r?\n/)) {
    const colon = ln.indexOf(":");
    if (colon <= 0) continue;
    const k = ln.slice(0, colon).trim().toLowerCase();
    const v = ln.slice(colon + 1).trim();
    if (!map.has(k)) map.set(k, []);
    map.get(k)!.push(v);
  }
  if (!map.size) {
    throw xErr("INVALID_EML", "No email headers were found. Paste lines like 'From: name@example.com' and 'Subject: ...'.");
  }
  return map;
}

function parseRfcDate(s: string): { formatted: string; epochSec: number } | null {
  const clean = s.replace(/\([^)]*\)/g, "").trim();
  const tzMatch = /([+-])(\d{2}):?(\d{2})\s*$/.exec(clean);
  const utcMatch = /\b(UTC|GMT|UT|Z)\s*$/i.exec(clean);
  const ms = Date.parse(clean);
  if (Number.isNaN(ms)) return null;
  let offMin = 0;
  let tzStr = "+0000";
  if (tzMatch) {
    const sign = tzMatch[1] === "-" ? -1 : 1;
    offMin = sign * (Number(tzMatch[2]) * 60 + Number(tzMatch[3]));
    tzStr = `${tzMatch[1]}${tzMatch[2]}${tzMatch[3]}`;
  } else if (utcMatch) {
    offMin = 0;
    tzStr = "+0000";
  }
  const d = new Date(ms + offMin * 60000);
  const pad = (n: number) => String(n).padStart(2, "0");
  const formatted = `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())} ${tzStr}`;
  return { formatted, epochSec: Math.trunc(ms / 1000) };
}

function isValidIpNet(val: string, v6: boolean): boolean {
  const [ip, prefixStr] = val.split("/");
  if (!ip) return false;
  if (prefixStr !== undefined) {
    if (!/^\d+$/.test(prefixStr)) return false;
    const p = Number(prefixStr);
    if (p < 0 || p > (v6 ? 128 : 32)) return false;
  }
  if (!v6) {
    const parts = ip.split(".");
    return parts.length === 4 && parts.every((x) => /^\d+$/.test(x) && Number(x) >= 0 && Number(x) <= 255);
  }
  if (ip.includes(":::") || (ip.match(/::/g) ?? []).length > 1) return false;
  const halves = ip.split("::");
  const groups = halves.flatMap((h) => (h ? h.split(":") : []));
  if (halves.length === 1 && groups.length !== 8) return false;
  if (halves.length === 2 && groups.length > 7) return false;
  return groups.every((g) => /^[0-9A-Fa-f]{1,4}$/.test(g));
}

function decodeBase64Bytes(b64: string): Uint8Array {
  const clean = b64.replace(/\s+/g, "");
  const bin = atob(clean);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function readTlv(buf: Uint8Array, pos: number): { tag: number; start: number; end: number; next: number } | null {
  if (pos >= buf.length) return null;
  const tag = buf[pos++];
  if (pos >= buf.length) return null;
  let len = buf[pos++];
  if (len & 0x80) {
    const n = len & 0x7f;
    if (n === 0 || pos + n > buf.length) return null;
    len = 0;
    for (let i = 0; i < n; i++) len = (len << 8) | buf[pos++];
  }
  if (pos + len > buf.length) return null;
  return { tag, start: pos, end: pos + len, next: pos + len };
}

function parseSpkiRsaBits(der: Uint8Array): { kind: "rsa"; bits: number } | { kind: "other" } | null {
  const outer = readTlv(der, 0);
  if (!outer || outer.tag !== 0x30 || outer.next !== der.length) return null;
  const alg = readTlv(der, outer.start);
  if (!alg || alg.tag !== 0x30) return null;
  const oid = readTlv(der, alg.start);
  if (!oid || oid.tag !== 0x06) return null;
  const rsaOid = [0x2a, 0x86, 0x48, 0x86, 0xf7, 0x0d, 0x01, 0x01, 0x01];
  const isRsa = oid.end - oid.start === rsaOid.length && rsaOid.every((b, i) => der[oid.start + i] === b);
  if (!isRsa) return { kind: "other" };
  const bs = readTlv(der, alg.next);
  if (!bs || bs.tag !== 0x03 || bs.end - bs.start < 2) return null;
  const keySeq = readTlv(der, bs.start + 1);
  if (!keySeq || keySeq.tag !== 0x30) return null;
  const mod = readTlv(der, keySeq.start);
  if (!mod || mod.tag !== 0x02) return null;
  let i = mod.start;
  while (i < mod.end && der[i] === 0) i++;
  if (i >= mod.end) return null;
  const topByte = der[i];
  const topBits = 32 - Math.clz32(topByte);
  const bits = (mod.end - i - 1) * 8 + topBits;
  return { kind: "rsa", bits };
}

function decodeQuotedPrintable(s: string): Uint8Array {
  const joined = s.replace(/=\r?\n/g, "");
  const bytes: number[] = [];
  for (let i = 0; i < joined.length; i++) {
    if (joined[i] === "=" && i + 2 < joined.length && /^[0-9A-Fa-f]{2}$/.test(joined.slice(i + 1, i + 3))) {
      bytes.push(Number.parseInt(joined.slice(i + 1, i + 3), 16));
      i += 2;
    } else {
      bytes.push(joined.charCodeAt(i) & 0xff);
    }
  }
  return new Uint8Array(bytes);
}

interface MimePart {
  contentType: string;
  disposition: string;
  filename: string;
  data: Uint8Array;
  text: string;
}

function walkMime(raw: string, out: MimePart[]) {
  const sep = /\r?\n\r?\n/.exec(raw);
  const headText = sep ? raw.slice(0, sep.index) : raw;
  const body = sep ? raw.slice(sep.index + sep[0].length) : "";
  const headers = new Map<string, string>();
  for (const ln of headText.replace(/\r?\n[ \t]+/g, " ").split(/\r?\n/)) {
    const idx = ln.indexOf(":");
    if (idx > 0) headers.set(ln.slice(0, idx).trim().toLowerCase(), ln.slice(idx + 1).trim());
  }
  const ctFull = headers.get("content-type") ?? "text/plain";
  const ct = ctFull.split(";")[0].trim().toLowerCase();
  const dispFull = headers.get("content-disposition") ?? "";
  const disp = dispFull.split(";")[0].trim().toLowerCase();
  const cte = (headers.get("content-transfer-encoding") ?? "").trim().toLowerCase();
  const bMatch = /boundary\s*=\s*(?:"([^"]+)"|([^\s;]+))/i.exec(ctFull);
  if (ct.startsWith("multipart/") && bMatch) {
    const boundary = bMatch[1] ?? bMatch[2];
    const chunks = body.split(`--${boundary}`);
    for (const chunk of chunks.slice(1)) {
      if (chunk.startsWith("--")) break;
      walkMime(chunk.replace(/^\r?\n/, "").replace(/\r?\n$/, ""), out);
    }
    return;
  }
  const fnMatch = /filename\s*=\s*(?:"([^"]+)"|([^\s;]+))/i.exec(dispFull) ?? /name\s*=\s*(?:"([^"]+)"|([^\s;]+))/i.exec(ctFull);
  const filename = fnMatch ? (fnMatch[1] ?? fnMatch[2] ?? "") : "";
  let data: Uint8Array;
  if (cte === "base64") {
    try {
      data = decodeBase64Bytes(body);
    } catch {
      data = new TextEncoder().encode(body);
    }
  } else if (cte === "quoted-printable") {
    data = decodeQuotedPrintable(body);
  } else {
    data = new TextEncoder().encode(body);
  }
  const text = new TextDecoder("utf-8", { fatal: false }).decode(data);
  out.push({ contentType: ct, disposition: disp, filename, data, text });
}

/* ------------------------------------------------------------------ ICS / vCard helpers */
function utf8Fold(line: string): string {
  const enc = new TextEncoder();
  const dec = new TextDecoder();
  let b = enc.encode(line);
  const out: string[] = [];
  while (b.length > 75) {
    let cut = out.length === 0 ? 75 : 74;
    while (cut > 0 && (b[cut] & 0xc0) === 0x80) cut--;
    out.push(dec.decode(b.slice(0, cut)));
    b = b.slice(cut);
  }
  out.push(dec.decode(b));
  return out.join("\r\n ");
}

const icsEsc = (s: string) => s.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
const icsUnesc = (s: string) => s.replace(/\\([nN,;\\])/g, (_m, c: string) => (c === "n" || c === "N" ? "\n" : c));
const vcardEsc = (s: string) => s.replace(/\\/g, "\\\\").replace(/,/g, "\\,").replace(/;/g, "\\;").replace(/\n/g, "\\n");

function parseYmdHm(s: string, dateOnly = false): { y: number; m: number; d: number; hh: number; mm: number } {
  const m = dateOnly
    ? /^(\d{4})-(\d{2})-(\d{2})$/.exec(s.trim())
    : /^(\d{4})-(\d{2})-(\d{2})\s+(\d{2}):(\d{2})$/.exec(s.trim());
  if (!m) throw xErr("INVALID_DATE", "Use the format 2026-12-10 09:00 (date only for all-day).");
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  const hh = dateOnly ? 0 : Number(m[4]);
  const mm = dateOnly ? 0 : Number(m[5]);
  if (mo < 1 || mo > 12 || d < 1 || d > daysInMonth(y, mo) || hh < 0 || hh > 23 || mm < 0 || mm > 59) {
    throw xErr("INVALID_DATE", "Use the format 2026-12-10 09:00 (date only for all-day).");
  }
  return { y, m: mo, d, hh, mm };
}

function addMinutesToDt(dt: { y: number; m: number; d: number; hh: number; mm: number }, mins: number) {
  const totalMin = dt.hh * 60 + dt.mm + mins;
  const dayShift = Math.floor(totalMin / 1440);
  const remMin = ((totalMin % 1440) + 1440) % 1440;
  const ymd: Ymd = addDays({ y: dt.y, m: dt.m, d: dt.d }, dayShift);
  return { ...ymd, hh: Math.floor(remMin / 60), mm: remMin % 60 };
}

/* ------------------------------------------------------------------ validation / spam constants */
const SPAMW = [
  "free", "winner", "congratulations", "act now", "limited time", "urgent", "100%", "guarantee", "risk-free",
  "no obligation", "click here", "buy now", "order now", "cash", "earn money", "make money", "credit card",
  "bonus", "prize", "cheap", "discount", "viagra", "lottery", "no cost", "double your", "once in a lifetime",
  "apply now", "dear friend", "this isn't spam", "million dollars",
];

const ROLES = new Set([
  "admin", "administrator", "info", "support", "sales", "contact", "help", "noreply", "no-reply", "postmaster",
  "webmaster", "abuse", "billing", "office", "hello", "team", "mail", "marketing", "hr", "jobs", "careers",
  "root", "hostmaster",
]);

const DISPOSABLE = new Set([
  "mailinator.com", "10minutemail.com", "guerrillamail.com", "tempmail.com", "yopmail.com", "trashmail.com",
  "throwawaymail.com", "getnada.com", "sharklasers.com", "dispostable.com", "maildrop.cc",
]);

const TYPOS: Record<string, string> = {
  "gmial.com": "gmail.com", "gmai.com": "gmail.com", "gmail.co": "gmail.com", "gmil.com": "gmail.com",
  "gnail.com": "gmail.com", "gamil.com": "gmail.com", "gmail.con": "gmail.com",
  "yaho.com": "yahoo.com", "yahooo.com": "yahoo.com", "yahoo.co": "yahoo.com", "yhoo.com": "yahoo.com",
  "hotmial.com": "hotmail.com", "hotmai.com": "hotmail.com", "hotmail.co": "hotmail.com",
  "outlok.com": "outlook.com", "outloo.com": "outlook.com", "outlook.co": "outlook.com",
  "iclod.com": "icloud.com", "icloud.co": "icloud.com",
};

function checkAddr(a: string): [string, string] {
  const s = a.trim();
  const m = /^(.+)@([^@]+)$/.exec(s);
  if (!m || !EMAIL_RX.test(s) || s.includes("..") || s.startsWith(".") || m[1].endsWith(".")) {
    return ["invalid", "Not a valid address format"];
  }
  if (m[1].length > 64 || s.length > 254) return ["invalid", "Too long"];
  const dom = m[2].toLowerCase();
  const loc = m[1].toLowerCase();
  if (dom in TYPOS) return ["suspect", `Possible typo. Did you mean @${TYPOS[dom]}?`];
  if (DISPOSABLE.has(dom)) return ["suspect", "Disposable email domain"];
  if (ROLES.has(loc.split("+")[0])) return ["role", "Role address (shared inbox, not a person)"];
  return ["valid", ""];
}

const TEMPLATES: Record<string, [string, string]> = {
  follow_up: ["Following up: {topic}", "Hi {to},\n\nI wanted to follow up on {topic}. {detail}\n\nCould you let me know by {date}?\n\nThank you,\n{me}"],
  meeting: ["Meeting request: {topic}", "Hi {to},\n\nI would like to schedule a short meeting about {topic}. {detail}\n\nWould {date} work for you? I am happy to adjust to your calendar.\n\nBest regards,\n{me}"],
  apology: ["Apology regarding {topic}", "Dear {to},\n\nI am sorry about {topic}. {detail}\n\nWe are taking steps to make sure it does not happen again, and I will update you by {date}.\n\nSincerely,\n{me}"],
  thanks: ["Thank you for {topic}", "Dear {to},\n\nThank you for {topic}. {detail}\n\nI truly appreciate your time and help.\n\nWarm regards,\n{me}"],
  decline: ["Re: {topic}", "Dear {to},\n\nThank you for thinking of me regarding {topic}. {detail}\n\nUnfortunately I am unable to accept at this time, but I appreciate the offer and hope to work together in the future.\n\nKind regards,\n{me}"],
  invoice: ["Payment reminder: {topic}", "Dear {to},\n\nThis is a friendly reminder about {topic}. {detail}\n\nPlease arrange payment by {date}. If you have already paid, kindly ignore this message.\n\nThank you,\n{me}"],
  intro: ["Introduction: {topic}", "Hello {to},\n\nMy name is {me}. I am reaching out about {topic}. {detail}\n\nWould you be open to a quick conversation on {date}?\n\nBest regards,\n{me}"],
};

export const EMAIL_ENGINES = xkitEngine(catalog, {
  "eml-raw-email-header-inspector": async (p, files) => {
    const raw = files.length ? await files[0].text() : String(p.headers ?? "");
    if (!raw.trim()) throw xErr("EMPTY_INPUT", "Paste the raw headers or upload an .eml file.");
    const hdrs = parseEmailHeaders(raw);
    const g = (h: string) => hdrs.get(h.toLowerCase())?.[0] ?? "";
    const recList = [...(hdrs.get("received") ?? [])].reverse();
    let prev: number | null = null;
    const hops = recList.map((r, idx) => {
      const r1 = r.replace(/\s+/g, " ");
      const fm = /\bfrom\s+(\S+)/.exec(r1);
      const by = /\bby\s+(\S+)/.exec(r1);
      const wi = /\bwith\s+(\S+)/.exec(r1);
      let ts = "";
      let delay: number | string = "";
      const semi = r1.lastIndexOf(";");
      if (semi >= 0) {
        const parsed = parseRfcDate(r1.slice(semi + 1).trim());
        if (parsed) {
          ts = parsed.formatted;
          if (prev !== null) delay = parsed.epochSec - prev;
          prev = parsed.epochSec;
        }
      }
      return {
        hop: idx + 1,
        from: fm ? fm[1] : "-",
        by: by ? by[1] : "-",
        protocol: wi ? wi[1] : "-",
        time: ts || "-",
        delaySeconds: delay !== "" ? delay : "-",
      };
    });
    const res: Record<string, string> = {};
    for (const h of hdrs.get("authentication-results") ?? []) {
      for (const m of h.matchAll(/\b(spf|dkim|dmarc|arc)=(\w+)/gi)) {
        const k = m[1].toLowerCase();
        if (!(k in res)) res[k] = m[2].toLowerCase();
      }
    }
    const rs = g("received-spf");
    if (!("spf" in res) && rs) res.spf = rs.split(/\s+/)[0].toLowerCase();
    const dk = hdrs.get("dkim-signature") ?? [];
    const dkd = dk.map((x) => /\bd=([\w.-]+)/.exec(x)?.[1].toLowerCase()).filter((x): x is string => Boolean(x));
    const dks = dk.map((x) => /\bs=([\w.-]+)/.exec(x)?.[1]).filter((x): x is string => Boolean(x));
    const domOf = (addr: string) => /@([\w.-]+)/.exec(addr)?.[1].toLowerCase() ?? "";
    const fdom = domOf(g("from"));
    const rp = domOf(g("return-path"));
    const rt = domOf(g("reply-to"));
    const notes: string[] = [];
    if (!Object.keys(res).length) notes.push("No Authentication-Results header. The receiving server did not record SPF, DKIM or DMARC.");
    for (const k of ["spf", "dkim", "dmarc"]) {
      if (res[k] && res[k] !== "pass") notes.push(`${k.toUpperCase()} result is '${res[k]}', not pass.`);
    }
    if (dkd.length && fdom && !dkd.some((d) => fdom === d || fdom.endsWith(`.${d}`))) {
      notes.push(`DKIM signing domain (${dkd.join(", ")}) does not align with the From domain (${fdom}).`);
    }
    if (rp && fdom && rp !== fdom && !rp.endsWith(`.${fdom}`) && !fdom.endsWith(`.${rp}`)) {
      notes.push(`Return-Path domain (${rp}) differs from the From domain (${fdom}). That is normal for mailing services but important for SPF alignment.`);
    }
    if (rt && fdom && rt !== fdom) notes.push(`Reply-To domain (${rt}) differs from the From domain (${fdom}).`);
    const slow = hops.filter((h) => typeof h.delaySeconds === "number" && h.delaySeconds > 300);
    if (slow.length) notes.push(`${slow.length} hop(s) took over 5 minutes.`);
    const validTimes = hops.filter((h) => h.time !== "-").map((h) => parseRfcDate(h.time.replace(/(\d{2}:\d{2}:\d{2}) /, "$1 "))?.epochSec);
    let total: number | string = "";
    if (validTimes.length >= 2 && validTimes[0] !== undefined && validTimes[validTimes.length - 1] !== undefined) {
      total = validTimes[validTimes.length - 1]! - validTimes[0]!;
    }
    return {
      answer: `${hops.length} hop(s); SPF ${res.spf ?? "n/a"}, DKIM ${res.dkim ?? "n/a"}, DMARC ${res.dmarc ?? "n/a"}`,
      from: g("from"),
      to: g("to"),
      subject: g("subject"),
      date: g("date"),
      messageId: g("message-id"),
      returnPath: g("return-path") || "-",
      replyTo: g("reply-to") || "-",
      spf: res.spf ?? "not recorded",
      dkim: res.dkim ?? "not recorded",
      dmarc: res.dmarc ?? "not recorded",
      dkimSigningDomain: dkd.join(", ") || "-",
      dkimSelector: dks.join(", ") || "-",
      totalTransitSeconds: total !== "" ? total : "-",
      hops,
      notes: notes.join("\n") || "(no problems found in the headers)",
    };
  },

  "spf-dns-record-builder-checker": (p) => {
    let rec: string;
    if (p.mode === "check") {
      rec = String(p.record).trim().replace(/"\s*"/g, "").replace(/^"+|"+$/g, "").trim();
      if (!rec) throw xErr("EMPTY_INPUT", "Please paste the SPF record.");
      if ((rec.toLowerCase().match(/v=spf1/g) ?? []).length > 1) {
        throw xErr("MULTIPLE_SPF", "More than one v=spf1 was found. A domain may have only one SPF record.");
      }
    } else {
      const t = ["v=spf1"];
      for (const x of linesOf(p.ip4, 200)) t.push(`ip4:${x}`);
      for (const x of linesOf(p.ip6, 200)) t.push(`ip6:${x}`);
      for (const x of linesOf(p.include, 50)) {
        if (!SPFDOM_RX.test(x)) throw xErr("INVALID_DOMAIN", `'${x.slice(0, 40)}' is not a valid domain for include.`);
        t.push(`include:${x}`);
      }
      if (p.use_a) t.push("a");
      if (p.use_mx) t.push("mx");
      const rd = String(p.redirect).trim();
      if (rd) {
        if (!SPFDOM_RX.test(rd)) throw xErr("INVALID_DOMAIN", "The redirect domain is not valid.");
        t.push(`redirect=${rd}`);
      } else {
        t.push(p.all);
      }
      rec = t.join(" ");
    }
    const terms = rec.trim().split(/\s+/);
    if (!terms.length || terms[0].toLowerCase() !== "v=spf1") throw xErr("INVALID_SPF", "An SPF record must start with v=spf1.");
    let look = 0;
    const notes: string[] = [];
    const parts: { term: string; type: string; lookups: number }[] = [];
    let seenAll = false;
    for (const t of terms.slice(1)) {
      const q = "+-~?".includes(t[0]) ? t[0] : "";
      const body = t.slice(q.length);
      const name = body.split(/[:=/]/, 2)[0].toLowerCase();
      if (seenAll) notes.push(`'${t}' comes after 'all' and is ignored.`);
      if (["include", "a", "mx", "ptr", "exists", "redirect"].includes(name)) {
        look++;
        parts.push({ term: t, type: name, lookups: 1 });
        if (name === "ptr") notes.push("ptr is discouraged (RFC 7208) because it is slow and unreliable.");
        if (["include", "redirect", "exists"].includes(name) && !t.includes(":") && !t.includes("=")) {
          notes.push(`'${t}' needs a domain.`);
        }
      } else if (name === "ip4" || name === "ip6") {
        parts.push({ term: t, type: name, lookups: 0 });
        const val = body.includes(":") ? body.slice(body.indexOf(":") + 1) : "";
        if (!isValidIpNet(val, name === "ip6")) notes.push(`'${t}' does not contain a valid ${name.toUpperCase()} address or range.`);
      } else if (name === "all") {
        seenAll = true;
        parts.push({ term: t, type: "all", lookups: 0 });
        if (q === "" || q === "+") notes.push("'+all' (or plain 'all') allows anyone to send as your domain. Use ~all or -all.");
      } else if (name === "exp" || name === "v") {
        parts.push({ term: t, type: name, lookups: 0 });
      } else {
        notes.push(`'${t}' is not a known SPF term.`);
      }
    }
    if (!seenAll && !parts.some((x) => x.type === "redirect")) {
      notes.push("There is no 'all' at the end, so unlisted senders get a neutral result. Add ~all or -all.");
    }
    if (look > 10) notes.push(`${look} DNS lookups are visible, which is over the limit of 10 (RFC 7208). Receivers will return PermError.`);
    else if (look >= 8) notes.push(`${look} of 10 lookups used. The include: targets can add more that cannot be counted here.`);
    if (rec.length > 450) notes.push("The record is longer than 450 characters. Keep it under about 450 so it fits one UDP DNS response.");
    const chunks: string[] = [];
    for (let i = 0; i < rec.length; i += 255) chunks.push(rec.slice(i, i + 255));
    return {
      answer: `${look} of 10 DNS lookups used${look > 10 ? " - OVER THE LIMIT" : ""}`,
      record: rec,
      length: rec.length,
      dnsLookups: look,
      overLimit: look > 10 ? "yes" : "no",
      txtValue: chunks.length > 1 ? chunks.map((c) => `"${c}"`).join(" ") : rec,
      hostName: "@ (your domain)",
      recordType: "TXT",
      terms: parts,
      notes: notes.join("\n") || "(no problems found)",
    };
  },

  "dmarc-dns-record-builder-parser": (p) => {
    const DM_TAGS = new Set(["v", "p", "sp", "pct", "rua", "ruf", "adkim", "aspf", "fo", "ri", "rf", "np"]);
    let tags: Record<string, string> = {};
    if (p.mode === "parse") {
      const rec = String(p.record).trim().replace(/"\s*"/g, "").replace(/^"+|"+$/g, "").trim();
      for (const part of rec.split(";")) {
        if (!part.trim()) continue;
        const eq = part.indexOf("=");
        if (eq < 0) throw xErr("INVALID_DMARC", `'${part.trim().slice(0, 30)}' is not a tag=value pair.`);
        tags[part.slice(0, eq).trim().toLowerCase()] = part.slice(eq + 1).trim();
      }
      if (!Object.keys(tags).length) throw xErr("EMPTY_INPUT", "Please paste the DMARC record.");
    } else {
      const dom = String(p.domain).trim();
      if (!DOMAIN_RX.test(dom)) throw xErr("INVALID_DOMAIN", "Enter your domain like example.com.");
      tags = { v: "DMARC1", p: p.policy };
      if (p.sp) tags.sp = p.sp;
      if (p.pct !== 100) tags.pct = String(p.pct);
      for (const [k, lab] of [
        ["rua", "rua"],
        ["ruf", "ruf"],
      ] as const) {
        const addrs = checkEmails(String(p[k]).replace(/,/g, "\n"), lab, 10);
        if (addrs.length) tags[k] = addrs.map((a) => `mailto:${a}`).join(",");
      }
      if (p.adkim !== "r") tags.adkim = "s";
      if (p.aspf !== "r") tags.aspf = "s";
      if (String(p.fo).trim()) tags.fo = String(p.fo).trim();
    }
    const notes: string[] = [];
    if (tags.v !== "DMARC1") notes.push("The first tag must be v=DMARC1.");
    if (!["none", "quarantine", "reject"].includes(tags.p)) notes.push("p= is required and must be none, quarantine or reject.");
    if (tags.sp && !["none", "quarantine", "reject"].includes(tags.sp)) notes.push("sp= must be none, quarantine or reject.");
    if ("pct" in tags && !(/^\d+$/.test(tags.pct) && Number(tags.pct) >= 0 && Number(tags.pct) <= 100)) {
      notes.push("pct= must be a number from 0 to 100.");
    }
    for (const k of ["adkim", "aspf"]) {
      if (k in tags && !["r", "s"].includes(tags[k])) notes.push(`${k}= must be r (relaxed) or s (strict).`);
    }
    for (const k of ["rua", "ruf"]) {
      for (const u of (tags[k] ?? "").split(",").map((x) => x.trim()).filter(Boolean)) {
        if (!/^mailto:[^\s,;!]+@[^\s,;!]+(![0-9]+[kmgt]?)?$/i.test(u)) {
          notes.push(`${k}= value '${u.slice(0, 40)}' must be a mailto: address.`);
        }
      }
    }
    if ("fo" in tags && !/^[01ds](:[01ds])*$/.test(tags.fo)) notes.push("fo= must be 0, 1, d or s (joined by :).");
    for (const k of Object.keys(tags)) {
      if (!DM_TAGS.has(k)) notes.push(`Unknown tag '${k}'.`);
    }
    if (tags.p === "none") notes.push("p=none only monitors. Move to quarantine and then reject once your reports look clean.");
    if ((tags.pct ?? "100") !== "100" && tags.p !== "none") notes.push(`pct=${tags.pct} applies the policy to only part of your mail.`);
    if (!("rua" in tags)) notes.push("No rua= address, so you will not receive aggregate reports.");
    const recOut = Object.entries(tags).map(([k, v]) => `${k}=${v}`).join("; ");
    const hardErrors = notes.filter((n) => !n.startsWith("p=none") && !n.startsWith("pct=") && !n.startsWith("No rua"));
    return {
      answer: `${p.mode === "build" ? "Record built" : "Record parsed"}: policy ${tags.p ?? "?"}`,
      record: recOut,
      recordType: "TXT",
      hostName: `_dmarc.${p.mode === "build" ? String(p.domain).trim() : "your-domain"}`,
      valid: hardErrors.length === 0 ? "yes" : "no",
      tags: Object.entries(tags).map(([tag, value]) => ({ tag, value })),
      notes: notes.join("\n") || "(no problems found)",
    };
  },

  "dkim-dns-record-formatter": (p) => {
    const raw = String(p.public_key);
    if (/PRIVATE KEY/.test(raw)) {
      throw xErr("PRIVATE_KEY_PASTED", "That is a PRIVATE key. Never paste it anywhere. Use the public key only (BEGIN PUBLIC KEY).");
    }
    const sel_ = String(p.selector).trim();
    const dom = String(p.domain).trim();
    if (!/^[A-Za-z0-9]([A-Za-z0-9._-]{0,61}[A-Za-z0-9])?$/.test(sel_)) {
      throw xErr("INVALID_SELECTOR", "The selector may use letters, numbers, dots and dashes.");
    }
    if (!DOMAIN_RX.test(dom)) throw xErr("INVALID_DOMAIN", "Enter your domain like example.com.");
    const b64 = raw.replace(/-----(BEGIN|END)[ A-Z]*-----|\s/g, "");
    let der: Uint8Array;
    try {
      if (!b64 || b64.length % 4 !== 0 || !/^[A-Za-z0-9+/]+={0,2}$/.test(b64)) throw new Error();
      der = decodeBase64Bytes(b64);
    } catch {
      throw xErr("INVALID_KEY", "The key is not valid base64.");
    }
    const notes: string[] = [];
    let info = "";
    let pval = "";
    if (p.key_type === "rsa") {
      const parsed = parseSpkiRsaBits(der);
      if (!parsed) throw xErr("INVALID_KEY", "This is not a valid RSA public key (expected a SubjectPublicKeyInfo / BEGIN PUBLIC KEY block).");
      if (parsed.kind !== "rsa") throw xErr("INVALID_KEY", "This is not an RSA key. Choose Ed25519 as the key type if it is one.");
      const bits = parsed.bits;
      info = `RSA ${bits} bits`;
      if (bits < 1024) throw xErr("KEY_TOO_SMALL", `A ${bits}-bit RSA key is too weak. Use at least 1024, preferably 2048 bits.`);
      if (bits < 2048) notes.push("1024-bit keys are weak. Use 2048 bits if your DNS host allows long TXT records.");
      pval = b64;
    } else {
      const edPrefix = [0x30, 0x2a, 0x30, 0x05, 0x06, 0x03, 0x2b, 0x65, 0x70, 0x03, 0x21, 0x00];
      let raw32: Uint8Array | null = null;
      if (der.length === 44 && edPrefix.every((b, i) => der[i] === b)) raw32 = der.slice(12);
      else if (der.length === 32) raw32 = der;
      else if (der.length === 44) raw32 = der.slice(-32);
      if (!raw32 || raw32.length !== 32) {
        throw xErr("INVALID_KEY", "An Ed25519 public key is 32 bytes (44 base64 characters, or a PEM block).");
      }
      info = "Ed25519 256 bits";
      pval = btoa(String.fromCharCode(...raw32));
    }
    const flags = [
      ...(p.testing ? ["y"] : []),
      ...(p.strict ? ["s"] : []),
    ];
    const rec = `v=DKIM1; k=${p.key_type}; ${flags.length ? `t=${flags.join(":")}; ` : ""}p=${pval}`;
    const chunks: string[] = [];
    for (let i = 0; i < rec.length; i += 255) chunks.push(rec.slice(i, i + 255));
    if (p.testing) notes.push("t=y tells receivers you are testing. Remove it when DKIM works.");
    const quoted = chunks.map((c) => `"${c}"`).join(" ");
    return {
      answer: `${info}; ${chunks.length} TXT string(s)`,
      hostName: `${sel_}._domainkey.${dom}`,
      recordType: "TXT",
      keyInfo: info,
      recordLength: rec.length,
      txtValue: rec,
      needsChunks: chunks.length > 1 ? "yes" : "no",
      quotedChunks: quoted,
      bindZoneLine: `${sel_}._domainkey IN TXT ( ${quoted} )`,
      notes: notes.join("\n") || "(no problems found)",
    };
  },

  "mailto-link-builder": (p) => {
    const to = checkEmails(p.to, "To");
    const cc = checkEmails(p.cc, "CC");
    const bcc = checkEmails(p.bcc, "BCC");
    if (!to.length && !cc.length && !bcc.length) throw xErr("EMPTY_INPUT", "Enter at least one recipient.");
    if (/[\r\n]/.test(String(p.subject))) throw xErr("HEADER_INJECTION", "The subject must be a single line.");
    const pyQuote = (s: string) =>
      encodeURIComponent(s.replace(/\r\n/g, "\n").replace(/\n/g, "\r\n")).replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
    const qs: string[] = [];
    for (const [k, v] of [
      ["cc", cc.join(",")],
      ["bcc", bcc.join(",")],
      ["subject", String(p.subject)],
      ["body", String(p.body)],
    ]) {
      if (v) qs.push(`${k}=${pyQuote(v)}`);
    }
    const url = `mailto:${to.map((a) => pyQuote(a).replace(/%40/g, "@")).join(",")}${qs.length ? `?${qs.join("&")}` : ""}`;
    const notes: string[] = [];
    if (url.length > 2000) notes.push("The link is longer than 2,000 characters. Some mail apps and browsers cut it off.");
    if (bcc.length) notes.push("BCC in a link is visible to anyone who reads the page source.");
    return {
      answer: `mailto link with ${to.length + cc.length + bcc.length} recipient(s), ${url.length} characters`,
      url,
      html: `<a href="${htmlEsc(url)}">${htmlEsc(p.label || "Email us")}</a>`,
      length: url.length,
      notes: notes.join("\n") || "(none)",
    };
  },

  "html-email-signature-generator": (p) => {
    const col = checkColor(p.color);
    const name = String(p.name).trim();
    if (!name) throw xErr("EMPTY_INPUT", "Please enter a name.");
    const em = String(p.email).trim();
    if (em && !EMAIL_RX.test(em)) throw xErr("INVALID_EMAIL", "The email address is not valid.");
    const web = String(p.website).trim() ? checkUrl(p.website, "The website") : "";
    const logo = String(p.logo).trim() ? checkUrl(p.logo, "The logo URL", ["https"]) : "";
    const socials: [string, string][] = [];
    for (const ln of linesOf(p.links, 10)) {
      const idx = ln.indexOf("|");
      const lab = (idx >= 0 ? ln.slice(0, idx) : ln).trim();
      const u = idx >= 0 ? ln.slice(idx + 1) : "";
      socials.push([lab, checkUrl(u, `The link for ${lab.slice(0, 20)}`)]);
    }
    const st = "font-family:Arial,Helvetica,sans-serif;font-size:13px;line-height:18px;color:#333333;";
    const rows = [`<tr><td style="${st}font-size:16px;font-weight:bold;color:#111111;padding:0 0 2px 0;">${htmlEsc(name)}</td></tr>`];
    const tc = [p.title, p.company].map((x) => String(x).trim()).filter(Boolean).join(" | ");
    if (tc) rows.push(`<tr><td style="${st}color:${col};padding:0 0 6px 0;">${htmlEsc(tc)}</td></tr>`);
    const phone = String(p.phone).trim();
    if (phone) {
      rows.push(`<tr><td style="${st}">T: <a href="tel:${htmlEsc(phone.replace(/[^0-9+]/g, ""))}" style="color:#333333;text-decoration:none;">${htmlEsc(phone)}</a></td></tr>`);
    }
    if (em) rows.push(`<tr><td style="${st}">E: <a href="mailto:${htmlEsc(em)}" style="color:${col};text-decoration:none;">${htmlEsc(em)}</a></td></tr>`);
    if (web) {
      rows.push(`<tr><td style="${st}">W: <a href="${htmlEsc(web)}" style="color:${col};text-decoration:none;">${htmlEsc(web.replace(/^https?:\/\//, ""))}</a></td></tr>`);
    }
    const addr = String(p.address).trim();
    if (addr) rows.push(`<tr><td style="${st}">${htmlEsc(addr)}</td></tr>`);
    if (socials.length) {
      rows.push(
        `<tr><td style="${st}padding-top:6px;">${socials.map(([l, u]) => `<a href="${htmlEsc(u)}" style="color:${col};text-decoration:none;">${htmlEsc(l)}</a>`).join(" &middot; ")}</td></tr>`,
      );
    }
    const inner = `<table cellpadding="0" cellspacing="0" border="0" role="presentation"><tbody>${rows.join("")}</tbody></table>`;
    const logoTd = logo
      ? `<td valign="top" style="padding:0 16px 0 0;"><img src="${htmlEsc(logo)}" alt="${htmlEsc(String(p.company).trim() || name)}" width="90" style="display:block;border:0;max-width:90px;height:auto;"></td>`
      : "";
    const sig = `<table cellpadding="0" cellspacing="0" border="0" role="presentation" style="max-width:600px;"><tbody><tr>${logoTd}<td valign="top" style="border-left:3px solid ${col};padding:0 0 0 14px;">${inner}</td></tr></tbody></table>`;
    const plain = [
      "-- ",
      name,
      tc,
      phone ? `T: ${phone}` : "",
      em ? `E: ${em}` : "",
      web ? `W: ${web}` : "",
      addr,
      ...socials.map(([l, u]) => `${l}: ${u}`),
    ]
      .filter(Boolean)
      .join("\n");
    return {
      answer: "HTML and plain-text signature",
      html: sig,
      plainText: plain,
      htmlLength: sig.length,
      note: "Many clients block images until the reader allows them, so the text must still work without the logo. Host the logo on https.",
    };
  },

  "transactional-email-inline-html-starter": (p) => {
    const col = checkColor(p.color);
    const url = checkUrl(p.button_url, "The button link");
    const paras = String(p.body).split(/\n\s*\n/).map((x) => x.trim()).filter(Boolean);
    if (!paras.length) throw xErr("EMPTY_INPUT", "Please write the message.");
    const st = "font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:24px;color:#333333;";
    const ps = paras.map((x) => `<p style="margin:0 0 16px 0;${st}">${htmlEsc(x).replace(/\n/g, "<br>")}</p>`).join("");
    const pre = `<div style="display:none;max-height:0;overflow:hidden;opacity:0;font-size:1px;line-height:1px;color:#ffffff;">${htmlEsc(p.preheader)}</div>`;
    const btn = `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:8px 0 24px 0;"><tr><td bgcolor="${col}" style="border-radius:6px;"><a href="${htmlEsc(url)}" style="display:inline-block;padding:12px 24px;${st}font-weight:bold;color:#ffffff;text-decoration:none;">${htmlEsc(p.button_text)}</a></td></tr></table>`;
    const doc =
      `<!DOCTYPE html>\n<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="x-apple-disable-message-reformatting"><title>${htmlEsc(p.heading || p.brand)}</title></head>\n` +
      `<body style="margin:0;padding:0;background:#f4f4f5;">${pre}\n<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#f4f4f5"><tr><td align="center" style="padding:24px 12px;">\n` +
      `<table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:600px;background:#ffffff;border-radius:8px;"><tr><td style="padding:32px;">\n` +
      `<p style="margin:0 0 24px 0;${st}font-size:14px;font-weight:bold;color:${col};">${htmlEsc(p.brand)}</p>\n<h1 style="margin:0 0 16px 0;font-family:Arial,Helvetica,sans-serif;font-size:24px;line-height:30px;color:#111111;">${htmlEsc(p.heading)}</h1>\n${ps}\n${btn}\n` +
      `<p style="margin:0;${st}font-size:12px;line-height:18px;color:#888888;">${htmlEsc(p.footer)}</p>\n</td></tr></table>\n</td></tr></table>\n</body></html>`;
    const plain = `${p.brand}\n\n${p.heading}\n\n${paras.join("\n\n")}\n\n${p.button_text}: ${url}\n\n${p.footer}`;
    return {
      answer: `HTML (${doc.length} characters) and plain text`,
      html: doc,
      plainText: plain,
      note: "Always send the plain-text part as well (multipart/alternative). Test in Gmail, Outlook and a phone before sending.",
    };
  },

  "email-subject-preheader-spam-checker": (p) => {
    const s = String(p.subject).trim();
    const ph = String(p.preheader).trim();
    if (!s) throw xErr("EMPTY_INPUT", "Please enter a subject line.");
    let score = 100;
    const issues: string[] = [];
    const low = `${s} ${ph}`.toLowerCase();
    const hits = SPAMW.filter((w) => low.includes(w)).sort();
    if (hits.length) {
      score -= Math.min(40, 8 * hits.length);
      issues.push(`Spammy words: ${hits.join(", ")}.`);
    }
    const letters = Array.from(s).filter((c) => /\p{L}/u.test(c));
    const caps = letters.filter((c) => c !== c.toLowerCase() && c === c.toUpperCase()).length;
    if (letters.length > 4 && caps / letters.length > 0.5) {
      score -= 15;
      issues.push("More than half of the subject is in capital letters.");
    }
    const wordsCaps = s.match(/\b[A-Z]{4,}\b/g) ?? [];
    if (wordsCaps.length && !(letters.length && caps / letters.length > 0.5)) {
      score -= 5;
      issues.push(`All-caps word(s): ${wordsCaps.join(", ")}.`);
    }
    const ex = (s.match(/!/g) ?? []).length + (ph.match(/!/g) ?? []).length;
    if (ex >= 2) {
      score -= 10;
      issues.push(`${ex} exclamation marks. Use at most one.`);
    }
    if (/[$€£]\s?\d|\d\s?%\s?off/i.test(s)) {
      score -= 5;
      issues.push("Money or percent-off figures in the subject can trigger filters.");
    }
    if (s.length > 60) {
      score -= 10;
      issues.push(`The subject is ${s.length} characters. Keep it under about 60.`);
    } else if (s.length < 10) {
      score -= 5;
      issues.push("The subject is very short. Aim for 20 to 50 characters.");
    }
    if (/^(re|fwd?):/i.test(s)) {
      score -= 15;
      issues.push("Starting with Re: or Fwd: on a new message looks deceptive.");
    }
    if (/[^\w\s]{3,}/.test(s)) {
      score -= 5;
      issues.push("A run of symbols looks like spam.");
    }
    if (ph && (ph.length < 40 || ph.length > 130)) {
      score -= 3;
      issues.push(`The preheader is ${ph.length} characters. 40 to 130 usually fills the preview well.`);
    }
    score = Math.max(0, score);
    const grade = score >= 80 ? "Good" : score >= 55 ? "Risky" : "Likely to be flagged";
    return {
      answer: `Score ${score}/100 - ${grade}`,
      score,
      grade,
      subjectLength: s.length,
      preheaderLength: ph.length,
      mobilePreview: s.slice(0, 35) + (s.length > 35 ? "..." : ""),
      desktopPreview: s.slice(0, 60) + (s.length > 60 ? "..." : ""),
      spamWordsFound: hits.join(", ") || "-",
      issues: issues.join("\n") || "(no problems found)",
    };
  },

  "batch-email-syntax-role-validator": (p) => {
    const items = String(p.emails).split(/[,;\n\s]+/).map((x) => x.trim()).filter(Boolean);
    if (!items.length) throw xErr("EMPTY_INPUT", "Paste at least one email address.");
    if (items.length > 5000) throw xErr("TOO_MANY_LINES", "Use at most 5,000 addresses.");
    const seen = new Set<string>();
    const rows: { address: string; status: string; reason: string }[] = [];
    const c: Record<string, number> = { valid: 0, invalid: 0, duplicate: 0, role: 0, suspect: 0 };
    for (const a of items) {
      let [st, why] = checkAddr(a);
      const key = a.toLowerCase();
      if (st !== "invalid" && seen.has(key)) {
        st = "duplicate";
        why = "Appears more than once";
      }
      seen.add(key);
      c[st] = (c[st] ?? 0) + 1;
      rows.push({ address: a, status: st, reason: why || "-" });
    }
    const shown = p.show_all ? rows : rows.filter((r) => r.status !== "valid");
    return {
      answer: `${c.valid} valid of ${items.length}`,
      total: items.length,
      valid: c.valid,
      invalid: c.invalid,
      duplicate: c.duplicate,
      role: c.role,
      suspect: c.suspect,
      results: shown,
    };
  },

  "ics-calendar-invite-generator-parser": (p) => {
    if (p.mode === "parse") {
      const txt = String(p.ics).replace(/\r?\n[ \t]/g, "");
      if (!txt.includes("BEGIN:VCALENDAR")) throw xErr("INVALID_ICS", "This does not look like an .ics file (missing BEGIN:VCALENDAR).");
      const events: Record<string, string>[] = [];
      for (const m of txt.matchAll(/BEGIN:VEVENT([\s\S]*?)END:VEVENT/g)) {
        const ev: Record<string, string> = {};
        for (const ln of splitLines(m[1].trim())) {
          const idx = ln.indexOf(":");
          const k = (idx >= 0 ? ln.slice(0, idx) : ln).split(";")[0].toUpperCase();
          const v = idx >= 0 ? ln.slice(idx + 1).trim() : "";
          if (!(k in ev)) ev[k] = icsUnesc(v);
        }
        events.push({
          summary: ev.SUMMARY ?? "-",
          start: ev.DTSTART ?? "-",
          end: ev.DTEND ?? "-",
          location: ev.LOCATION ?? "-",
          repeat: ev.RRULE ?? "-",
          organizer: ev.ORGANIZER ?? "-",
          uid: ev.UID ?? "-",
        });
      }
      if (!events.length) throw xErr("INVALID_ICS", "No VEVENT blocks were found.");
      return { answer: `${events.length} event(s)`, events };
    }
    const title = String(p.title).trim();
    if (!title) throw xErr("EMPTY_INPUT", "Please enter a title.");
    const st = parseYmdHm(p.start, p.all_day);
    const stamp = parseYmdHm(p.stamp, false);
    const pad2 = (n: number) => String(n).padStart(2, "0");
    const fmtD = (d: { y: number; m: number; d: number }) => `${String(d.y).padStart(4, "0")}${pad2(d.m)}${pad2(d.d)}`;
    const fmtDt = (d: { y: number; m: number; d: number; hh: number; mm: number }) => `${fmtD(d)}T${pad2(d.hh)}${pad2(d.mm)}00`;
    const uid = `${bytesToHex(sha1(new TextEncoder().encode(String(p.uid_seed) + title + String(p.start)))).slice(0, 20)}@shadowtools.local`;
    const L = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//ShadowTools//ICS Builder//EN", "CALSCALE:GREGORIAN", "METHOD:PUBLISH", "BEGIN:VEVENT", `UID:${uid}`, `DTSTAMP:${fmtDt(stamp)}Z`];
    if (p.all_day) {
      const endD = addDays({ y: st.y, m: st.m, d: st.d }, Math.max(1, Math.ceil(p.duration / 1440)));
      L.push(`DTSTART;VALUE=DATE:${fmtD(st)}`, `DTEND;VALUE=DATE:${fmtD(endD)}`);
    } else {
      const endDt = addMinutesToDt(st, p.duration);
      L.push(`DTSTART;TZID=${p.tz}:${fmtDt(st)}`, `DTEND;TZID=${p.tz}:${fmtDt(endDt)}`);
    }
    L.push(`SUMMARY:${icsEsc(title)}`);
    for (const [k, v] of [
      ["LOCATION", String(p.location).trim()],
      ["DESCRIPTION", String(p.description).trim()],
    ]) {
      if (v) L.push(`${k}:${icsEsc(v)}`);
    }
    const org = String(p.organizer).trim();
    if (org) {
      if (!EMAIL_RX.test(org)) throw xErr("INVALID_EMAIL", "The organizer email is not valid.");
      L.push(`ORGANIZER:mailto:${org}`);
    }
    for (const a of checkEmails(p.attendees, "attendees", 100)) {
      L.push(`ATTENDEE;CN=${a};RSVP=TRUE:mailto:${a}`);
    }
    if (p.repeat !== "none") {
      L.push(`RRULE:FREQ=${p.repeat}${p.repeat_count ? `;COUNT=${p.repeat_count}` : ""}`);
    }
    if (p.reminder) {
      L.push("BEGIN:VALARM", "ACTION:DISPLAY", `DESCRIPTION:${icsEsc(title)}`, `TRIGGER:-PT${p.reminder}M`, "END:VALARM");
    }
    L.push("END:VEVENT", "END:VCALENDAR");
    const out = `${L.map(utf8Fold).join("\r\n")}\r\n`;
    return new TextOut(out, "event.ics", "text/calendar", { answer: `Event '${title}' created (${L.length} lines)`, uid, preview: L.join("\n") });
  },

  "vcard-vcf-contact-generator-parser": (p) => {
    if (p.mode === "parse") {
      const txt = String(p.vcf).replace(/\r?\n[ \t]/g, "");
      const cards = Array.from(txt.matchAll(/BEGIN:VCARD([\s\S]*?)END:VCARD/gi), (m) => m[1]);
      if (!cards.length) throw xErr("INVALID_VCARD", "No BEGIN:VCARD ... END:VCARD block was found.");
      const out = cards.map((c) => {
        const d: Record<string, string> = {};
        const tels: string[] = [];
        const emails: string[] = [];
        for (const ln of splitLines(c.trim())) {
          const idx = ln.indexOf(":");
          const k = idx >= 0 ? ln.slice(0, idx) : ln;
          const v = idx >= 0 ? ln.slice(idx + 1).trim() : "";
          const base = k.split(";")[0].toUpperCase();
          if (base === "TEL") tels.push(v);
          else if (base === "EMAIL") emails.push(v);
          else if (!(base in d)) d[base] = v;
        }
        return {
          name: d.FN ?? "-",
          org: (d.ORG ?? "-").replace(/;/g, " "),
          title: d.TITLE ?? "-",
          phones: tels.join(", ") || "-",
          emails: emails.join(", ") || "-",
          version: d.VERSION ?? "-",
        };
      });
      return { answer: `${out.length} contact(s)`, contacts: out };
    }
    const f = String(p.first).trim();
    const l = String(p.last).trim();
    if (!f && !l) throw xErr("EMPTY_INPUT", "Enter a first or last name.");
    const fullName = `${f} ${l}`.trim();
    const L = ["BEGIN:VCARD", `VERSION:${p.version}`, `N:${vcardEsc(l)};${vcardEsc(f)};;;`, `FN:${vcardEsc(fullName)}`];
    if (String(p.org).trim()) L.push(`ORG:${vcardEsc(String(p.org).trim())}`);
    if (String(p.title).trim()) L.push(`TITLE:${vcardEsc(String(p.title).trim())}`);
    for (const ln of linesOf(p.phones, 20)) {
      const idx = ln.indexOf("|");
      let t = idx >= 0 ? ln.slice(0, idx) : "CELL";
      const n = (idx >= 0 ? ln.slice(idx + 1) : ln).trim();
      t = t.replace(/[^A-Za-z]/g, "").toUpperCase() || "CELL";
      if (!/^[+\d\s()\-.]{5,25}$/.test(n)) throw xErr("INVALID_PHONE", `'${n.slice(0, 25)}' is not a valid phone number.`);
      L.push(`TEL;TYPE=${t}:${n}`);
    }
    for (const a of checkEmails(p.emails, "emails", 20)) L.push(`EMAIL;TYPE=INTERNET:${a}`);
    if (String(p.url).trim()) L.push(`URL:${checkUrl(p.url, "The website")}`);
    if ([p.street, p.city, p.country].some((x) => String(x).trim())) {
      L.push(`ADR;TYPE=WORK:;;${vcardEsc(String(p.street).trim())};${vcardEsc(String(p.city).trim())};;;${vcardEsc(String(p.country).trim())}`);
    }
    if (String(p.note).trim()) L.push(`NOTE:${vcardEsc(String(p.note).trim())}`);
    L.push("END:VCARD");
    const out = `${L.map(utf8Fold).join("\r\n")}\r\n`;
    return new TextOut(out, "contact.vcf", "text/vcard", { answer: `Contact '${fullName}' (vCard ${p.version})`, preview: L.join("\n") });
  },

  "slack-discord-embed-block-builder": (p) => {
    const title = String(p.title).trim();
    const msg = String(p.message).trim();
    if (!title && !msg) throw xErr("EMPTY_INPUT", "Enter a title or a message.");
    const col = checkColor(p.color);
    const url = String(p.url).trim() ? checkUrl(p.url, "The link") : "";
    const flds: [string, string][] = [];
    for (const ln of linesOf(p.fields, 60)) {
      const idx = ln.indexOf("|");
      const n = (idx >= 0 ? ln.slice(0, idx) : ln).trim();
      const v = (idx >= 0 ? ln.slice(idx + 1) : "").trim();
      if (!v) throw xErr("INVALID_FIELD", `Field '${ln.slice(0, 30)}' needs 'name | value'.`);
      flds.push([n, v]);
    }
    let issues: string[] = [];
    let payload: Record<string, unknown>;
    if (p.platform === "discord") {
      const lim: [boolean, string][] = [
        [title.length > 256, "Embed title is over 256 characters."],
        [msg.length > 4096, "Description is over 4,096 characters."],
        [flds.length > 25, "More than 25 fields."],
        [flds.some(([n]) => n.length > 256), "A field name is over 256 characters."],
        [flds.some(([, v]) => v.length > 1024), "A field value is over 1,024 characters."],
        [String(p.footer).length > 2048, "Footer is over 2,048 characters."],
      ];
      issues = lim.filter(([bad]) => bad).map(([, m]) => m);
      const emb: Record<string, unknown> = {
        title,
        description: msg,
        color: Number.parseInt(col.slice(1), 16),
        fields: flds.map(([name, value]) => ({ name, value, inline: true })),
      };
      if (url) emb.url = url;
      if (String(p.footer).trim()) emb.footer = { text: String(p.footer).trim() };
      payload = { embeds: [emb] };
    } else {
      const blocks: Record<string, unknown>[] = [];
      if (title) blocks.push({ type: "header", text: { type: "plain_text", text: title.slice(0, 150), emoji: true } });
      if (msg) blocks.push({ type: "section", text: { type: "mrkdwn", text: msg } });
      if (flds.length) blocks.push({ type: "section", fields: flds.slice(0, 10).map(([n, v]) => ({ type: "mrkdwn", text: `*${n}*\n${v}` })) });
      if (String(p.button_text).trim() && url) {
        blocks.push({ type: "actions", elements: [{ type: "button", text: { type: "plain_text", text: String(p.button_text).trim().slice(0, 75) }, url }] });
      }
      if (String(p.footer).trim()) blocks.push({ type: "context", elements: [{ type: "mrkdwn", text: String(p.footer).trim() }] });
      const lim: [boolean, string][] = [
        [title.length > 150, "Header text is over 150 characters and was cut."],
        [msg.length > 3000, "Section text is over 3,000 characters."],
        [flds.length > 10, "Slack sections allow 10 fields. The extra ones were dropped."],
        [flds.some(([n, v]) => `*${n}*\n${v}`.length > 2000), "A field is over 2,000 characters."],
        [blocks.length > 50, "More than 50 blocks."],
      ];
      issues = lim.filter(([bad]) => bad).map(([, m]) => m);
      payload = { attachments: [{ color: col, blocks }] };
    }
    const out = JSON.stringify(payload, null, 2);
    return {
      answer: `${pyTitle(p.platform)} payload, ${out.length} characters${issues.length ? `, ${issues.length} limit problem(s)` : ""}`,
      json: out,
      limitProblems: issues.join("\n") || "(within limits)",
      note: "Send it with a POST from your own code or tool to your webhook URL. This tool never sends anything.",
    };
  },

  "email-campaign-deliverability-calculator": (p) => {
    const sent = p.sent;
    const bnc = p.bounces;
    if (bnc > sent) throw xErr("INVALID_NUMBERS", "Bounces cannot be more than emails sent.");
    const deliv = p.delivered || sent - bnc;
    if (deliv > sent) throw xErr("INVALID_NUMBERS", "Delivered cannot be more than emails sent.");
    if (Math.max(p.opens, p.clicks, p.complaints, p.unsubs) > deliv) {
      throw xErr("INVALID_NUMBERS", "Opens, clicks, complaints and unsubscribes cannot be more than delivered.");
    }
    if (p.clicks > p.opens && p.opens > 0) throw xErr("INVALID_NUMBERS", "Unique clicks cannot be more than unique opens.");
    const pc = (a: number, b: number) => (b ? rPy((100 * a) / b, 3) : 0.0);
    const br = pc(bnc, sent);
    const cr = pc(p.complaints, deliv);
    const notes: string[] = [];
    if (br >= 5) notes.push(`Bounce rate ${pyFloatStr(br)}% is critical. Clean the list now (target under 2%).`);
    else if (br >= 2) notes.push(`Bounce rate ${pyFloatStr(br)}% is high. Remove invalid addresses.`);
    if (cr >= 0.3) notes.push(`Complaint rate ${pyFloatStr(cr)}% is far above the 0.3% limit used by major mailbox providers.`);
    else if (cr >= 0.1) notes.push(`Complaint rate ${pyFloatStr(cr)}% is above the 0.1% target. Review who you are mailing and how easy unsubscribe is.`);
    if (pc(p.unsubs, deliv) > 0.5) notes.push("Unsubscribe rate is above 0.5%. Check frequency and relevance.");
    if (p.opens && pc(p.opens, deliv) > 60) notes.push("Open rates are inflated by privacy features such as Apple Mail Privacy Protection. Trust clicks more than opens.");
    const health = br >= 5 || cr >= 0.3 ? "At risk" : br >= 2 || cr >= 0.1 ? "Watch" : "Healthy";
    return {
      answer: `${health}: delivery ${pyFloatStr(pc(deliv, sent))}%, bounce ${pyFloatStr(br)}%, complaint ${pyFloatStr(cr)}%`,
      health,
      deliveryRatePct: pc(deliv, sent),
      bounceRatePct: br,
      openRatePct: pc(p.opens, deliv),
      clickRatePct: pc(p.clicks, deliv),
      clickToOpenPct: pc(p.clicks, p.opens),
      complaintRatePct: cr,
      unsubscribeRatePct: pc(p.unsubs, deliv),
      notes: notes.join("\n") || "(rates are within common guidelines)",
    };
  },

  "newsletter-reading-time-link-auditor": (p) => {
    const raw = String(p.html ?? "");
    if (!raw.trim()) throw xErr("EMPTY_INPUT", "Paste the newsletter content.");
    const doc = new DOMParser().parseFromString(raw, "text/html");
    doc.querySelectorAll("script, style, head").forEach((el) => el.remove());
    const textChunks: string[] = [];
    const walkText = (node: Node) => {
      if (node.nodeType === 3) {
        if (node.textContent) textChunks.push(node.textContent);
      } else {
        node.childNodes.forEach(walkText);
      }
    };
    if (doc.body) walkText(doc.body);
    const textContent = textChunks.join(" ");
    const words = (textContent.match(/\w+/g) ?? []).length;
    const links: { text: string; url: string; issues: string }[] = [];
    const issues: string[] = [];
    doc.querySelectorAll("a").forEach((a) => {
      const href = (a.getAttribute("href") ?? "").trim();
      const txt = (a.textContent ?? "").replace(/\s+/g, " ").trim();
      const pr: string[] = [];
      if (!href || href === "#") pr.push("empty link");
      else if (href.startsWith("http://")) pr.push("not https");
      if (/^(click here|here|read more|link|this)$/i.test(txt)) pr.push("vague link text");
      if (/^https?:\/\//i.test(txt) && href.startsWith("http")) {
        try {
          if (new URL(txt).host.toLowerCase() !== new URL(href).host.toLowerCase()) {
            pr.push("link text shows a different site than the link goes to");
          }
        } catch {
          /* ignore */
        }
      }
      if (href.toLowerCase().startsWith("javascript:")) pr.push("javascript link");
      links.push({ text: txt.slice(0, 50) || "-", url: href.slice(0, 80) || "-", issues: pr.join("; ") || "ok" });
    });
    const imgs = Array.from(doc.querySelectorAll("img"));
    const noalt = imgs.filter((i) => !(i.getAttribute("alt") ?? "").trim());
    if (noalt.length) issues.push(`${noalt.length} of ${imgs.length} image(s) have no alt text.`);
    if (!links.some((l) => (l.url + l.text).toLowerCase().includes("unsubscribe") || (l.url + l.text).toLowerCase().includes("opt-out"))) {
      issues.push("No unsubscribe link found. Bulk email normally requires one.");
    }
    const sz = new TextEncoder().encode(raw).length;
    if (sz > 102400) issues.push(`HTML is ${Math.floor(sz / 1024)} KB. Gmail clips messages over about 102 KB.`);
    if (words < 50) issues.push("Very little text. A low text-to-image ratio can trigger spam filters.");
    const bad = links.filter((l) => l.issues !== "ok").length;
    return {
      answer: `${words} words, about ${Math.max(1, rInt(words / p.wpm))} min read, ${links.length} link(s), ${bad} with issues`,
      words,
      readingMinutes: rPy(words / p.wpm, 1),
      linkCount: links.length,
      imageCount: imgs.length,
      imagesWithoutAlt: noalt.length,
      htmlKilobytes: rPy(sz / 1024, 1),
      problems: issues.join("\n") || "(no problems found)",
      links,
    };
  },

  "plain-text-to-html-email-converter": (p) => {
    const col = checkColor(p.color);
    const src = String(p.text).replace(/\r\n/g, "\n").trim();
    if (!src) throw xErr("EMPTY_INPUT", "Please enter some text.");
    const st = "font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:22px;color:#333333;";
    const inline = (s: string) =>
      htmlEsc(s)
        .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
        .replace(/(https?:\/\/[^\s<]+?)([.,;:!?)]*)(?=\s|<|$)/g, (_m, u: string, tail: string) => `<a href="${u}" style="color:${col};">${u}</a>${tail}`);
    const out: string[] = [];
    for (const blk of src.split(/\n\s*\n/)) {
      const runs: [boolean, string[]][] = [];
      for (const x of blk.split("\n")) {
        const kind = /^\s*[-*]\s+/.test(x);
        if (runs.length && runs[runs.length - 1][0] === kind) runs[runs.length - 1][1].push(x);
        else runs.push([kind, [x]]);
      }
      for (const [kind, ls] of runs) {
        if (kind) {
          out.push(
            `<ul style="margin:0 0 16px 20px;padding:0;${st}">${ls.map((x) => `<li style="margin:0 0 4px 0;">${inline(x.replace(/^\s*[-*]\s+/, ""))}</li>`).join("")}</ul>`,
          );
        } else {
          out.push(`<p style="margin:0 0 16px 0;${st}">${ls.map(inline).join("<br>")}</p>`);
        }
      }
    }
    let body = out.join("\n");
    if (p.wrap) {
      body = `<!DOCTYPE html>\n<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"></head>\n<body style="margin:0;padding:16px;background:#ffffff;">\n${body}\n</body></html>`;
    }
    return { answer: `${out.length} block(s) converted`, html: body, length: body.length };
  },

  "eml-attachment-text-extractor": async (p, files) => {
    if (!files.length) throw xErr("EMPTY_INPUT", "Please upload an .eml file.");
    const rawBytes = new Uint8Array(await files[0].arrayBuffer());
    const head = new TextDecoder("utf-8", { fatal: false }).decode(rawBytes.slice(0, 4096));
    if (!/^(From|To|Subject|Date|Message-ID|MIME-Version|Received|Content-Type):/im.test(head)) {
      throw xErr("INVALID_EML", "This does not look like an .eml email file (no From, To or Subject header at the top).");
    }
    const rawStr = new TextDecoder("latin1").decode(rawBytes);
    const hdrs = parseEmailHeaders(rawStr);
    const parts: MimePart[] = [];
    walkMime(rawStr, parts);
    const plain = parts.find((pt) => pt.contentType === "text/plain" && pt.disposition !== "attachment");
    const htmlPart = parts.find((pt) => pt.contentType === "text/html" && pt.disposition !== "attachment");
    let txt = plain ? plain.text : "";
    if (!txt && htmlPart) {
      const doc = new DOMParser().parseFromString(htmlPart.text, "text/html");
      txt = (doc.body?.textContent ?? "").replace(/\s+/g, "\n").trim();
    }
    const atts = parts
      .filter((pt) => pt.disposition === "attachment" || Boolean(pt.filename))
      .map((pt) => ({
        name: (pt.filename || "(no name)").replace(/[\x00-\x1f]/g, "").slice(0, 100),
        type: pt.contentType,
        bytes: pt.data.length,
        sha256: bytesToHex(sha256(pt.data)).slice(0, 16),
      }));
    const risky = atts.filter((a) => /\.(exe|scr|bat|cmd|js|vbs|jar|msi|com|ps1|lnk|iso|docm|xlsm)$/i.test(a.name)).map((a) => a.name);
    const d: Record<string, unknown> = {
      answer: `${atts.length} attachment(s), ${txt.length} characters of text`,
      from: hdrs.get("from")?.[0] ?? "",
      to: hdrs.get("to")?.[0] ?? "",
      subject: hdrs.get("subject")?.[0] ?? "",
      date: hdrs.get("date")?.[0] ?? "",
      attachments: atts,
      riskyAttachments: risky.join(", ") || "-",
      text: txt.slice(0, p.max_chars),
    };
    if (txt.length > p.max_chars) d.truncated = `Body cut at ${p.max_chars} of ${txt.length} characters.`;
    if (p.show_html && htmlPart) d.html = htmlPart.text.slice(0, p.max_chars);
    return d;
  },

  "email-list-domain-grouper-cleaner": (p) => {
    const items = String(p.emails).split(/[,;\n]+/).map((x) => x.trim()).filter(Boolean);
    if (!items.length) throw xErr("EMPTY_INPUT", "Paste at least one email address.");
    if (items.length > 20000) throw xErr("TOO_MANY_LINES", "Use at most 20,000 addresses.");
    const kept: string[] = [];
    const seen = new Set<string>();
    const dropped: Record<string, number> = { invalid: 0, disposable: 0, role: 0, duplicate: 0 };
    let fixed = 0;
    for (const rawA of items) {
      let a = rawA.toLowerCase().replace(/^[<>"' ]+|[<>"' ]+$/g, "");
      if (!EMAIL_RX.test(a) || a.includes("..")) {
        dropped.invalid++;
        continue;
      }
      const at = a.lastIndexOf("@");
      const loc = a.slice(0, at);
      let dom = a.slice(at + 1);
      if (p.fix_typos && dom in TYPOS) {
        dom = TYPOS[dom];
        fixed++;
      }
      a = `${loc}@${dom}`;
      if (p.drop_disposable && DISPOSABLE.has(dom)) dropped.disposable++;
      else if (p.drop_role && ROLES.has(loc.split("+")[0])) dropped.role++;
      else if (seen.has(a)) dropped.duplicate++;
      else {
        seen.add(a);
        kept.push(a);
      }
    }
    kept.sort((a, b) => a.slice(a.lastIndexOf("@") + 1).localeCompare(b.slice(b.lastIndexOf("@") + 1)) || a.localeCompare(b));
    const groups: Record<string, number> = {};
    for (const x of kept) {
      const dom = x.slice(x.lastIndexOf("@") + 1);
      groups[dom] = (groups[dom] ?? 0) + 1;
    }
    if (p.output === "csv") {
      return new TextOut(
        csvEncode([["email", "domain"], ...kept.map((a) => [a, a.slice(a.lastIndexOf("@") + 1)])]),
        "clean-emails.csv",
        "text/csv",
        { answer: `${kept.length} clean address(es) from ${items.length}` },
      );
    }
    const removedTotal = Object.values(dropped).reduce((a, b) => a + b, 0);
    const domList = Object.entries(groups)
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .slice(0, 50)
      .map(([domain, count]) => ({ domain, count }));
    return {
      answer: `${kept.length} kept of ${items.length}; ${removedTotal} removed`,
      kept: kept.length,
      typosFixed: fixed,
      removedInvalid: dropped.invalid,
      removedDuplicate: dropped.duplicate,
      removedDisposable: dropped.disposable,
      removedRole: dropped.role,
      domains: domList,
      cleanList: kept.join("\n"),
    };
  },

  "professional-email-template-generator": (p) => {
    let [subj, body] = TEMPLATES[p.template];
    const vals: Record<string, string> = {
      to: String(p.to).trim() || "there",
      me: String(p.me).trim() || "[Your name]",
      topic: String(p.topic).trim() || "[topic]",
      date: String(p.date).trim() || "[date]",
      detail: String(p.detail).trim(),
    };
    const fill = (s: string) => s.replace(/\{(\w+)\}/g, (_m, k: string) => vals[k] ?? "");
    subj = fill(subj);
    body = fill(body).replace(/ \n/g, "\n").replace(/ {2}/g, " ");
    if (p.tone === "formal") body = body.replace(/^(Hi |Hello )/, "Dear ");
    else if (p.tone === "friendly") {
      body = body
        .replace("Dear ", "Hi ")
        .replace("Best regards,", "Cheers,")
        .replace("Kind regards,", "Best,")
        .replace("Sincerely,", "Best,");
    }
    const words = body.trim() ? body.trim().split(/\s+/).length : 0;
    return { answer: `Template ready, ${words} words`, subject: subj, body, words };
  },
});
