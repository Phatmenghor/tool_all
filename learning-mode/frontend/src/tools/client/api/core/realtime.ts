/* Shared real-time plumbing: connection plans (what the browser would send), secret redaction, equivalent terminal commands, and bounded
 * WebSocket / EventSource / streaming-fetch sessions with injectable factories (tests never touch the network). */
import { LIMITS, fail, type Pair } from "./spec";
import { classifyHost } from "./send";
import { shq } from "./request";

export const WS_BROWSER_NOTE: Pair = [
  "A browser WebSocket cannot set arbitrary headers: only the URL (path and query string) and the Sec-WebSocket-Protocol subprotocol list are under your control. The browser adds Host, Origin, Cookie (for the target host), Sec-WebSocket-Key and Sec-WebSocket-Version itself. Put tokens in the query string, in a subprotocol or in the first message, or use the terminal commands below for custom headers.",
  "WebSocket របស់កម្មវិធីរុករកមិនអាចកំណត់ header តាមចិត្តបានទេ៖ មានតែ URL (path និង query string) និងបញ្ជី subprotocol Sec-WebSocket-Protocol ប៉ុណ្ណោះដែលអ្នកគ្រប់គ្រងបាន។ កម្មវិធីរុករកបន្ថែម Host, Origin, Cookie (សម្រាប់ម៉ាស៊ីនគោលដៅ), Sec-WebSocket-Key និង Sec-WebSocket-Version ដោយខ្លួនឯង។ ដាក់ token ក្នុង query string, subprotocol ឬសារដំបូង ឬប្រើពាក្យបញ្ជា terminal ខាងក្រោមសម្រាប់ header ផ្ទាល់ខ្លួន។",
];
export const SSE_BROWSER_NOTE: Pair = [
  "EventSource only sends GET requests and cannot set custom headers (no Authorization). Use a query-string token, a cookie (withCredentials), or the streaming fetch tester for custom headers and POST.",
  "EventSource ផ្ញើតែសំណើ GET ហើយមិនអាចកំណត់ header ផ្ទាល់ខ្លួនបានទេ (គ្មាន Authorization)។ ប្រើ token ក្នុង query string, cookie (withCredentials) ឬឧបករណ៍ fetch streaming សម្រាប់ header ផ្ទាល់ខ្លួន និង POST។",
];

export interface RtFactories {
  ws?: (url: string, protocols: string[]) => WsLike;
  es?: (url: string, init: { withCredentials: boolean }) => EsLike;
  fetch?: typeof fetch;
}
export interface WsLike {
  readyState: number;
  protocol: string;
  extensions: string;
  binaryType: string;
  onopen: ((e: unknown) => void) | null;
  onmessage: ((e: { data: unknown }) => void) | null;
  onerror: ((e: unknown) => void) | null;
  onclose: ((e: { code: number; reason: string; wasClean: boolean }) => void) | null;
  send(data: string | Uint8Array): void;
  close(code?: number, reason?: string): void;
}
export interface EsLike {
  readyState: number;
  onopen: ((e: unknown) => void) | null;
  onmessage: ((e: { data: string; lastEventId: string; type: string }) => void) | null;
  onerror: ((e: unknown) => void) | null;
  addEventListener(type: string, fn: (e: { data: string; lastEventId: string; type: string }) => void): void;
  close(): void;
}
let factories: RtFactories = {};
/** Test hook: inject fake WebSocket / EventSource / fetch factories. Pass `{}` to reset. */
export function setRealtimeFactories(f: RtFactories): void {
  factories = f;
}

/* ------------------------------------------------------------------ URL, redaction, plan */

const SECRET_QUERY =
  /^(token|access_token|id_token|refresh_token|auth|authorization|api[_-]?key|apikey|key|secret|password|passwd|pwd|jwt|sig|signature|ticket|bearer|session|sid)$/i;

export function redactUrl(url: string, on = true): string {
  if (!on) return url;
  try {
    const u = new URL(url);
    if (u.username || u.password) {
      u.username = u.username ? "<USER>" : "";
      u.password = u.password ? "<PASSWORD>" : "";
    }
    for (const k of Array.from(u.searchParams.keys()))
      if (SECRET_QUERY.test(k)) u.searchParams.set(k, `<${k.toUpperCase().replace(/[^A-Z0-9]/g, "_")}>`);
    return decodeURIComponent(u.toString()).replace(/ /g, "%20");
  } catch {
    return url;
  }
}
export const redactText = (text: string, secrets: string[], on = true): string => {
  if (!on) return text;
  let t = text;
  for (const s of secrets) if (s && s.length >= 3) t = t.split(s).join("<REDACTED>");
  return t;
};

export interface WsTarget {
  url: URL;
  /** The URL the browser would use (ws/wss). */
  wsUrl: string;
  host: string;
  kind: ReturnType<typeof classifyHost>;
  secure: boolean;
}
/** Accepts ws(s):// and http(s):// (mapped), rejects every other scheme and embedded control characters. */
export function wsTarget(raw: string, allow: ("ws" | "http")[] = ["ws", "http"]): WsTarget {
  const s = raw.trim();
  if (!s) fail("MISSING_INPUT", ["Enter a URL first.", "សូមបញ្ចូល URL ជាមុនសិន។"]);
  if (s.length > 4000 || /[\u0000-\u001f\s]/.test(s))
    fail("INVALID_URL", [
      "The URL is invalid: it contains spaces or control characters, or is too long.",
      "URL មិនត្រឹមត្រូវ៖ មានចន្លោះ ឬតួអក្សរបញ្ជា ឬវែងពេក។",
    ]);
  let u: URL;
  try {
    u = new URL(s);
  } catch {
    return fail("INVALID_URL", ["The URL is not valid: {detail}.", "URL មិនត្រឹមត្រូវ៖ {detail}។"], { detail: s.slice(0, 80) });
  }
  const map: Record<string, string> = { "ws:": "ws:", "wss:": "wss:", "http:": "ws:", "https:": "wss:" };
  if (
    !map[u.protocol] ||
    (u.protocol.startsWith("ws") && !allow.includes("ws")) ||
    (u.protocol.startsWith("http") && !allow.includes("http"))
  )
    fail("INVALID_URL", ["Only {allowed} URLs are accepted (got {scheme}).", "ទទួលតែ URL {allowed} ប៉ុណ្ណោះ (បានទទួល {scheme})។"], {
      allowed: allow.includes("ws") ? "ws:// wss:// http:// https://" : "http:// https://",
      scheme: u.protocol,
    });
  const w = new URL(u.toString());
  w.protocol = map[u.protocol];
  const host = u.hostname.replace(/^\[|\]$/g, "").toLowerCase();
  return { url: u, wsUrl: w.toString(), host, kind: classifyHost(host), secure: w.protocol === "wss:" };
}

export function targetNotice(t: WsTarget): string[] {
  const n: string[] = [];
  if (t.kind !== "public")
    n.push(
      `Target ${t.host} is ${t.kind}: the connection leaves YOUR browser and goes straight to it; Learning Mode servers never see it.`,
    );
  if (!t.secure)
    n.push(
      "Plain ws:// is unencrypted: tokens and messages travel in clear text, and an https page cannot open ws:// to a non-loopback host (mixed content).",
    );
  return n;
}

export interface HeaderLine {
  name: string;
  value: string;
}
export function parseHeaderLines(text: string): HeaderLine[] {
  const out: HeaderLine[] = [];
  for (const line of text.split(/\r?\n/)) {
    const t = line.trim();
    if (!t) continue;
    const c = t.indexOf(":");
    if (c <= 0)
      fail("INVALID_HEADER", ['Header line "{line}" must look like Name: value.', 'បន្ទាត់ header "{line}" ត្រូវមានទម្រង់ ឈ្មោះ: តម្លៃ។'], {
        line: t.slice(0, 40),
      });
    const name = t.slice(0, c).trim();
    if (!/^[!#$%&'*+.^_`|~0-9A-Za-z-]+$/.test(name))
      fail("INVALID_HEADER", ['"{name}" is not a valid header name.', '"{name}" មិនមែនជាឈ្មោះ header ត្រឹមត្រូវទេ។'], {
        name: name.slice(0, 40),
      });
    out.push({ name, value: t.slice(c + 1).trim() });
    if (out.length > 50) fail("TOO_MANY", ["At most 50 header lines.", "header អតិបរមា ៥០ បន្ទាត់។"]);
  }
  return out;
}
const SECRET_HEADER = /^(authorization|proxy-authorization|cookie|x-api-key|api-key|x-auth-token|x-access-token|x-gitlab-token)$/i;
export const maskHeader = (h: HeaderLine, redact: boolean): string =>
  `${h.name}: ${redact && SECRET_HEADER.test(h.name) ? "<REDACTED>" : h.value}`;

export function splitProtocols(raw: string): string[] {
  const list = raw.split(/[,\s]+/).filter(Boolean);
  for (const p of list)
    if (!/^[!#$%&'*+.^_`|~0-9A-Za-z-]+$/.test(p))
      fail("INVALID_PROTOCOL", ['"{p}" is not a valid subprotocol token.', '"{p}" មិនមែនជា subprotocol token ត្រឹមត្រូវទេ។'], {
        p: p.slice(0, 40),
      });
  return list.slice(0, 10);
}

/** The text the "plan" section of every WebSocket tool shows. */
export function wsPlan(t: WsTarget, o: { protocols: string[]; headers: HeaderLine[]; redact: boolean; extra?: string[] }): string {
  const u = new URL(t.wsUrl);
  const shown = redactUrl(t.wsUrl, o.redact);
  const lines: string[] = [];
  lines.push("== Connection plan ==");
  lines.push(`URL: ${shown}`);
  lines.push(`Target: ${t.host} (${t.kind}), ${t.secure ? "TLS (wss)" : "no TLS (ws)"}`);
  lines.push(`Subprotocols offered: ${o.protocols.length ? o.protocols.join(", ") : "(none)"}`);
  lines.push("");
  lines.push("== Handshake sent by the browser ==");
  const path =
    redactUrl(`${u.protocol === "wss:" ? "https" : "http"}://${u.host}${u.pathname}${u.search}`, o.redact).replace(
      /^https?:\/\/[^/]+/,
      "",
    ) || "/";
  lines.push(`GET ${path} HTTP/1.1`);
  lines.push(`Host: ${u.host}`);
  lines.push("Upgrade: websocket");
  lines.push("Connection: Upgrade");
  lines.push("Sec-WebSocket-Key: <random 16 bytes, base64, chosen by the browser>");
  lines.push("Sec-WebSocket-Version: 13");
  if (o.protocols.length)
    lines.push(
      `Sec-WebSocket-Protocol: ${o.protocols.map((p) => (o.redact && p.length > 24 ? p.slice(0, 6) + "<REDACTED>" : p)).join(", ")}`,
    );
  lines.push("Origin: <origin of the page that opens the socket, set by the browser>");
  lines.push("Cookie: <cookies of the target host, only if the browser's cookie policy allows>");
  lines.push("Sec-WebSocket-Extensions: <set by the browser, e.g. permessage-deflate>");
  const ignored = o.headers.filter((h) => !/^sec-websocket-protocol$/i.test(h.name));
  if (ignored.length) {
    lines.push("");
    lines.push("Custom headers requested but NOT sendable from a browser WebSocket (kept only in the terminal commands):");
    for (const h of ignored) lines.push(`  ${maskHeader(h, o.redact)}`);
  }
  lines.push("");
  lines.push("Note: " + WS_BROWSER_NOTE[0]);
  for (const n of [...targetNotice(t), ...(o.extra ?? [])]) lines.push("Note: " + n);
  lines.push("");
  lines.push("== Equivalent commands (run in a terminal; these CAN send custom headers) ==");
  lines.push(...wsCommands(t, o));
  return lines.join("\n");
}

export function wsCommands(t: WsTarget, o: { protocols: string[]; headers: HeaderLine[]; redact: boolean }): string[] {
  const url = redactUrl(t.wsUrl, o.redact);
  const hs = o.headers.filter((h) => !/^sec-websocket-protocol$/i.test(h.name));
  const websocat = [
    "websocat",
    ...(o.protocols.length ? [`--protocol ${shq(o.protocols.join(","))}`] : []),
    ...hs.map((h) => `-H=${shq(maskHeader(h, o.redact))}`),
    shq(url),
  ];
  const wscat = [
    "wscat",
    "-c",
    shq(url),
    ...(o.protocols.length ? ["-s", shq(o.protocols.join(","))] : []),
    ...hs.map((h) => `-H ${shq(maskHeader(h, o.redact))}`),
  ];
  const httpUrl = url.replace(/^ws/, "http");
  const curl = [
    "curl --http1.1 -i -N",
    '-H "Connection: Upgrade" -H "Upgrade: websocket" -H "Sec-WebSocket-Version: 13"',
    '-H "Sec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ=="',
    ...(o.protocols.length ? [`-H ${shq("Sec-WebSocket-Protocol: " + o.protocols.join(", "))}`] : []),
    ...hs.map((h) => `-H ${shq(maskHeader(h, o.redact))}`),
    shq(httpUrl),
  ];
  return [
    `websocat: ${websocat.join(" ")}`,
    `wscat:    ${wscat.join(" ")}`,
    `curl (handshake probe only, answers 101 then waits): ${curl.join(" ")}`,
  ];
}

/* ------------------------------------------------------------------ bounded WebSocket session */

export interface SessionEvent {
  t: number;
  dir: "open" | "send" | "recv" | "close" | "error" | "info";
  data: string;
  bytes?: number;
}
export interface SessionLog {
  events: SessionEvent[];
  opened: boolean;
  openMs?: number;
  protocol?: string;
  extensions?: string;
  closeCode?: number;
  closeReason?: string;
  clean?: boolean;
  errored: boolean;
  timedOut: boolean;
  totalMs: number;
}
export interface Ctx {
  send(data: string | Uint8Array, label?: string): void;
  log(dir: SessionEvent["dir"], data: string): void;
  close(code?: number): void;
  now(): number;
}
export interface SessionSpec {
  url: string;
  protocols: string[];
  /** Called once when the socket opens. */
  onOpen?: (c: Ctx) => void;
  /** Called for every incoming message (string for text, Uint8Array for binary). Return true to finish early. */
  onMessage?: (data: string | Uint8Array, c: Ctx) => boolean | void;
  /** Messages sent at `delayMs` after open. */
  steps?: { delayMs: number; data: string | Uint8Array; label?: string }[];
  /** How long to stay connected after open. */
  listenMs: number;
  connectTimeoutMs: number;
  maxEvents?: number;
  binary?: boolean;
}
const preview = (d: string | Uint8Array, max = 2000): string => {
  if (typeof d === "string") return d.length > max ? d.slice(0, max) + `... (${d.length} chars)` : d;
  const hex = Array.from(d.subarray(0, 64), (x) => x.toString(16).padStart(2, "0")).join(" ");
  return `[binary ${d.length} bytes] ${hex}${d.length > 64 ? " ..." : ""}`;
};
export const sizeOf = (d: string | Uint8Array): number => (typeof d === "string" ? new TextEncoder().encode(d).length : d.length);

export function runWsSession(spec: SessionSpec): Promise<SessionLog> {
  const make = factories.ws ?? ((url: string, protocols: string[]) => new WebSocket(url, protocols) as unknown as WsLike);
  const t0 = Date.now();
  const maxEvents = Math.min(spec.maxEvents ?? 200, 1000);
  const log: SessionLog = { events: [], opened: false, errored: false, timedOut: false, totalMs: 0 };
  return new Promise<SessionLog>((resolve) => {
    let ws: WsLike;
    const timers: ReturnType<typeof setTimeout>[] = [];
    let done = false;
    const now = () => Date.now() - t0;
    const add = (dir: SessionEvent["dir"], data: string, bytes?: number) => {
      if (log.events.length < maxEvents) log.events.push({ t: now(), dir, data, ...(bytes !== undefined ? { bytes } : {}) });
      else if (log.events.length === maxEvents)
        log.events.push({ t: now(), dir: "info", data: `event cap of ${maxEvents} reached; further events are dropped` });
    };
    const finish = () => {
      if (done) return;
      done = true;
      timers.forEach(clearTimeout);
      log.totalMs = now();
      try {
        if (ws && ws.readyState <= 1) ws.close(1000, "done");
      } catch {
        /* already closed */
      }
      resolve(log);
    };
    const ctx: Ctx = {
      send(data, label) {
        try {
          ws.send(data);
          add("send", (label ? `(${label}) ` : "") + preview(data), sizeOf(data));
        } catch (e) {
          add("error", `send failed: ${(e as Error).message}`);
        }
      },
      log: (dir, data) => add(dir, data),
      close: () => finish(),
      now,
    };
    try {
      ws = make(spec.url, spec.protocols);
    } catch (e) {
      log.errored = true;
      add("error", `could not create the WebSocket: ${(e as Error).message}`);
      finish();
      return;
    }
    if (spec.binary) ws.binaryType = "arraybuffer";
    timers.push(
      setTimeout(() => {
        if (!log.opened) {
          log.timedOut = true;
          add("error", `no connection within ${spec.connectTimeoutMs} ms`);
          finish();
        }
      }, spec.connectTimeoutMs),
    );
    ws.onopen = () => {
      log.opened = true;
      log.openMs = now();
      log.protocol = ws.protocol;
      log.extensions = ws.extensions;
      add("open", `connected${ws.protocol ? ` (subprotocol ${ws.protocol})` : ""}`);
      spec.onOpen?.(ctx);
      for (const s of (spec.steps ?? []).slice(0, LIMITS.maxRequestsPerRun))
        timers.push(
          setTimeout(
            () => {
              if (!done) ctx.send(s.data, s.label);
            },
            Math.min(s.delayMs, spec.listenMs),
          ),
        );
      timers.push(setTimeout(finish, spec.listenMs));
    };
    ws.onmessage = (e) => {
      const d = e.data;
      const v: string | Uint8Array =
        typeof d === "string"
          ? d
          : d instanceof ArrayBuffer
            ? new Uint8Array(d)
            : ArrayBuffer.isView(d)
              ? new Uint8Array((d as ArrayBufferView).buffer)
              : String(d);
      add("recv", preview(v), sizeOf(v));
      if (spec.onMessage?.(v, ctx) === true) finish();
    };
    ws.onerror = () => {
      log.errored = true;
      add("error", "the browser reported a WebSocket error (it does not say why: see the checklist below)");
    };
    ws.onclose = (e) => {
      log.closeCode = e.code;
      log.closeReason = e.reason;
      log.clean = e.wasClean;
      add("close", `closed code=${e.code}${e.reason ? ` reason="${e.reason}"` : ""} clean=${e.wasClean}`);
      finish();
    };
  });
}

export const CLOSE_CODES: Record<number, string> = {
  1000: "Normal closure",
  1001: "Going away (server shutdown or page navigation)",
  1002: "Protocol error",
  1003: "Unsupported data type",
  1005: "No status code present (reserved, never sent)",
  1006: "Abnormal closure: connection lost, refused or handshake failed (reserved, never sent on the wire)",
  1007: "Invalid frame payload data (for example non-UTF-8 text)",
  1008: "Policy violation (often authentication or origin rejected)",
  1009: "Message too big",
  1010: "Missing mandatory extension",
  1011: "Internal server error",
  1012: "Service restart",
  1013: "Try again later",
  1014: "Bad gateway",
  1015: "TLS handshake failure (reserved)",
};
export const describeClose = (code: number | undefined): string =>
  code === undefined
    ? "n/a"
    : (CLOSE_CODES[code] ??
      (code >= 4000 && code <= 4999
        ? "Application-defined code (4000-4999): see the server's documentation"
        : code >= 3000 && code <= 3999
          ? "Registered with IANA for libraries and frameworks"
          : "Unassigned code"));

export const FAILURE_CHECKLIST = [
  "The server is not running or the host/port is wrong (connection refused).",
  "The page is https but the URL is ws:// (mixed content is blocked).",
  "The server rejected the Origin of this page (check its allowed origins).",
  "The server requires an Authorization header or cookie that a browser WebSocket cannot send: use a query token, a subprotocol or the first message.",
  "A proxy or load balancer does not forward the Upgrade header (check Connection/Upgrade and proxy_read_timeout).",
  "The server did not echo any of the offered subprotocols (the browser then fails the handshake).",
  "TLS certificate not trusted (wss to a self-signed certificate).",
];

export function formatEvents(events: SessionEvent[]): string {
  if (!events.length) return "(no events)";
  return events
    .map(
      (e) => `[${String(e.t).padStart(5)} ms] ${e.dir.toUpperCase().padEnd(5)} ${e.bytes !== undefined ? `(${e.bytes} B) ` : ""}${e.data}`,
    )
    .join("\n");
}

export function sessionSummary(l: SessionLog): string {
  const recv = l.events.filter((e) => e.dir === "recv");
  const sent = l.events.filter((e) => e.dir === "send");
  const lines = [
    "== Result ==",
    `Connected: ${l.opened ? `yes, after ${l.openMs} ms` : "no"}`,
    ...(l.opened ? [`Negotiated subprotocol: ${l.protocol || "(none)"}`, `Extensions: ${l.extensions || "(none)"}`] : []),
    `Messages sent: ${sent.length}, received: ${recv.length} (${recv.reduce((a, e) => a + (e.bytes ?? 0), 0)} bytes in)`,
    ...(l.closeCode !== undefined ? [`Close: ${l.closeCode} ${describeClose(l.closeCode)}`] : []),
    `Total time: ${l.totalMs} ms`,
  ];
  if (!l.opened)
    lines.push(
      "",
      "The connection never opened. The browser hides the real reason; usual causes:",
      ...FAILURE_CHECKLIST.map((c) => `  - ${c}`),
    );
  return lines.join("\n");
}

/* ------------------------------------------------------------------ EventSource and streaming fetch */

export interface SseSessionSpec {
  url: string;
  eventNames: string[];
  withCredentials: boolean;
  listenMs: number;
  maxEvents: number;
}
export interface SseSessionLog {
  events: { t: number; type: string; data: string; id: string }[];
  opened: boolean;
  errored: boolean;
  closedBy: "timer" | "cap" | "error";
  openMs?: number;
}
export function runEventSource(spec: SseSessionSpec): Promise<SseSessionLog> {
  const make = factories.es ?? ((url: string, init: { withCredentials: boolean }) => new EventSource(url, init) as unknown as EsLike);
  const t0 = Date.now();
  const log: SseSessionLog = { events: [], opened: false, errored: false, closedBy: "timer" };
  return new Promise((resolve) => {
    let es: EsLike;
    const timers: ReturnType<typeof setTimeout>[] = [];
    let done = false;
    const finish = (by: SseSessionLog["closedBy"]) => {
      if (done) return;
      done = true;
      timers.forEach(clearTimeout);
      log.closedBy = by;
      try {
        es?.close();
      } catch {
        /* closed */
      }
      resolve(log);
    };
    try {
      es = make(spec.url, { withCredentials: spec.withCredentials });
    } catch (e) {
      log.errored = true;
      log.events.push({ t: 0, type: "error", data: `could not create the EventSource: ${(e as Error).message}`, id: "" });
      finish("error");
      return;
    }
    const push = (type: string) => (e: { data: string; lastEventId: string }) => {
      if (log.events.length < spec.maxEvents)
        log.events.push({ t: Date.now() - t0, type, data: String(e.data).slice(0, 4000), id: e.lastEventId });
      if (log.events.length >= spec.maxEvents) finish("cap");
    };
    es.onopen = () => {
      log.opened = true;
      log.openMs = Date.now() - t0;
    };
    es.onmessage = push("message");
    for (const n of spec.eventNames.slice(0, 20)) es.addEventListener(n, push(n));
    // EventSource would reconnect forever; one error ends the run so a failing target is not hammered.
    es.onerror = () => {
      log.errored = true;
      finish("error");
    };
    timers.push(setTimeout(() => finish("timer"), spec.listenMs));
  });
}

/** Streams a fetch response for `listenMs`, keeping at most `maxBytes`. Used by the SSE tester (custom headers and POST are allowed with fetch). */
export async function fetchStreamText(
  url: string,
  init: { method: string; headers: HeaderLine[]; body?: string },
  o: { listenMs: number; maxBytes: number },
): Promise<
  | { status: number; statusText: string; headers: HeaderLine[]; text: string; truncated: boolean; timeMs: number }
  | { failed: true; message: string; timeMs: number }
> {
  const f = factories.fetch ?? globalThis.fetch;
  const ctl = new AbortController();
  const t0 = Date.now();
  const timer = setTimeout(() => ctl.abort(), o.listenMs);
  try {
    const h = new Headers();
    for (const x of init.headers) {
      try {
        h.append(x.name, x.value);
      } catch {
        /* forbidden or invalid header: the browser drops it */
      }
    }
    const res = await f(url, {
      method: init.method,
      headers: h,
      ...(init.body !== undefined && init.method !== "GET" ? { body: init.body } : {}),
      credentials: "omit",
      referrerPolicy: "no-referrer",
      cache: "no-store",
      signal: ctl.signal,
    });
    const headers: HeaderLine[] = [];
    res.headers.forEach((value, name) => headers.push({ name, value }));
    const reader = res.body?.getReader();
    const dec = new TextDecoder();
    let text = "";
    let bytes = 0;
    let truncated = false;
    if (reader) {
      try {
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          bytes += value.length;
          text += dec.decode(value, { stream: true });
          if (bytes >= o.maxBytes) {
            truncated = true;
            await reader.cancel();
            break;
          }
        }
      } catch {
        /* aborted by the listen timer: keep what arrived */
      }
    }
    return { status: res.status, statusText: res.statusText, headers, text, truncated, timeMs: Date.now() - t0 };
  } catch (e) {
    if (ctl.signal.aborted) return { status: 0, statusText: "", headers: [], text: "", truncated: false, timeMs: Date.now() - t0 };
    return { failed: true, message: e instanceof Error ? e.message : String(e), timeMs: Date.now() - t0 };
  } finally {
    clearTimeout(timer);
  }
}
