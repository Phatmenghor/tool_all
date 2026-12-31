/* gRPC helpers: status codes, metadata rules, gRPC-Web framing, grpcurl command writer/parser, reflection output parsing and stream-log analysis.
 * A browser cannot speak native gRPC (HTTP/2 trailers and raw frames are not exposed); only gRPC-Web is possible. */
import { shq, shellTokenize } from "./request";
import { fail } from "./spec";
import { toHex } from "./rt-codecs";

/* ------------------------------------------------------------------ status codes */

export interface StatusCode {
  code: number;
  name: string;
  http: number;
  meaning: string;
  use: string;
  retry: string;
}
export const STATUS_CODES: StatusCode[] = [
  { code: 0, name: "OK", http: 200, meaning: "Success.", use: "Return on every successful call.", retry: "n/a" },
  {
    code: 1,
    name: "CANCELLED",
    http: 499,
    meaning: "The operation was cancelled, usually by the caller.",
    use: "The client cancelled or disconnected; servers rarely return it themselves.",
    retry: "no (the caller chose to cancel)",
  },
  {
    code: 2,
    name: "UNKNOWN",
    http: 500,
    meaning: "Unknown error, or an error from another address space that has no mapping.",
    use: "Last resort when no other code fits; an unmapped exception.",
    retry: "maybe (idempotent calls only)",
  },
  {
    code: 3,
    name: "INVALID_ARGUMENT",
    http: 400,
    meaning: "The client specified an invalid argument, regardless of system state.",
    use: "Malformed or out-of-range request fields.",
    retry: "no (fix the request)",
  },
  {
    code: 4,
    name: "DEADLINE_EXCEEDED",
    http: 504,
    meaning: "The deadline expired before the operation completed.",
    use: "grpc-timeout elapsed; the operation may still have happened.",
    retry: "maybe (idempotent calls, with a new deadline)",
  },
  {
    code: 5,
    name: "NOT_FOUND",
    http: 404,
    meaning: "A requested entity was not found.",
    use: "Lookup of a resource that does not exist.",
    retry: "no",
  },
  {
    code: 6,
    name: "ALREADY_EXISTS",
    http: 409,
    meaning: "The entity that a client attempted to create already exists.",
    use: "Create with a duplicate key.",
    retry: "no",
  },
  {
    code: 7,
    name: "PERMISSION_DENIED",
    http: 403,
    meaning: "The caller does not have permission to execute the operation.",
    use: "Authenticated but not authorized.",
    retry: "no",
  },
  {
    code: 8,
    name: "RESOURCE_EXHAUSTED",
    http: 429,
    meaning: "A resource (quota, rate limit, disk, message size) is exhausted.",
    use: "Rate limiting, quota, message larger than the limit.",
    retry: "yes, with backoff (honour retry info)",
  },
  {
    code: 9,
    name: "FAILED_PRECONDITION",
    http: 400,
    meaning: "The system is not in a state required for the operation.",
    use: "Deleting a non-empty directory; version/etag mismatch the client must resolve.",
    retry: "no (until the state is fixed)",
  },
  {
    code: 10,
    name: "ABORTED",
    http: 409,
    meaning: "The operation was aborted, typically due to a concurrency conflict.",
    use: "Transaction conflict, optimistic lock failure.",
    retry: "yes, at a higher level (restart the transaction)",
  },
  {
    code: 11,
    name: "OUT_OF_RANGE",
    http: 400,
    meaning: "The operation was attempted past the valid range.",
    use: "Reading past the end of a file or list; unlike INVALID_ARGUMENT it depends on current state.",
    retry: "no",
  },
  {
    code: 12,
    name: "UNIMPLEMENTED",
    http: 501,
    meaning: "The operation is not implemented or not supported.",
    use: "Unknown service or method (also wrong package or service name).",
    retry: "no",
  },
  {
    code: 13,
    name: "INTERNAL",
    http: 500,
    meaning: "Internal error: an invariant expected by the system was broken.",
    use: "Server bugs; also clients returning it for malformed responses.",
    retry: "no (report a bug)",
  },
  {
    code: 14,
    name: "UNAVAILABLE",
    http: 503,
    meaning: "The service is currently unavailable; likely transient.",
    use: "Server down, connection reset, load shedding.",
    retry: "yes, with exponential backoff",
  },
  { code: 15, name: "DATA_LOSS", http: 500, meaning: "Unrecoverable data loss or corruption.", use: "Corrupted storage.", retry: "no" },
  {
    code: 16,
    name: "UNAUTHENTICATED",
    http: 401,
    meaning: "The request does not have valid authentication credentials.",
    use: "Missing, expired or invalid token.",
    retry: "no (refresh credentials first)",
  },
];
/** HTTP status -> gRPC code for a plain-HTTP failure (grpc/doc/http-grpc-status-mapping.md). */
export function httpToGrpc(status: number): { code: number; name: string } {
  const m: Record<number, number> = { 400: 13, 401: 16, 403: 7, 404: 12, 429: 14, 502: 14, 503: 14, 504: 14 };
  const code = m[status] ?? 2;
  return { code, name: STATUS_CODES[code].name };
}
export const statusByCode = (c: number): StatusCode | undefined => STATUS_CODES.find((s) => s.code === c);
export const statusByName = (n: string): StatusCode | undefined =>
  STATUS_CODES.find((s) => s.name === n.toUpperCase().replace(/[\s-]+/g, "_"));

/* ------------------------------------------------------------------ metadata */

const RESERVED_EXACT = new Set([
  "te",
  "content-type",
  "user-agent",
  "content-length",
  "host",
  "connection",
  "transfer-encoding",
  "keep-alive",
  "upgrade",
]);
export interface MetaIssue {
  level: "error" | "warning" | "info";
  key: string;
  message: string;
}
export interface MetaEntry {
  key: string;
  value: string;
  binary: boolean;
}
export function checkMetadata(key: string, value: string): MetaIssue[] {
  const iss: MetaIssue[] = [];
  const add = (level: MetaIssue["level"], message: string) => iss.push({ level, key, message });
  if (!key) return [{ level: "error", key, message: "empty key" }];
  if (key.startsWith(":")) add("error", "pseudo-headers (:authority, :path ...) are set by the transport and cannot be metadata");
  if (!/^[0-9a-z_.-]+$/.test(key.replace(/^:/, "")))
    add(
      "error",
      `keys may only contain 0-9 a-z _ - . (lowercase): "${key}"${/[A-Z]/.test(key) ? " (HTTP/2 lowercases names, so use lowercase)" : ""}`,
    );
  if (key.startsWith("grpc-"))
    add("error", "the grpc- prefix is reserved for the gRPC implementation (grpc-timeout, grpc-encoding, grpc-status ...)");
  else if (RESERVED_EXACT.has(key)) add("error", `"${key}" is a reserved HTTP/2 or gRPC header and is managed by the library`);
  const bin = key.endsWith("-bin");
  if (bin) {
    if (!/^[A-Za-z0-9+/_-]*={0,2}$/.test(value)) add("error", "values of -bin keys must be base64 (padding optional)");
    else if (value.replace(/=+$/, "").length % 4 === 1) add("error", "invalid base64 length");
  } else {
    if (/[^\x20-\x7e]/.test(value))
      add("error", "ASCII values must be printable ASCII (0x20-0x7E): encode other data with a key ending in -bin");
    if (/^\s|\s$/.test(value)) add("warning", "leading or trailing whitespace is trimmed by HTTP/2 intermediaries");
  }
  if (key.length > 1024) add("warning", "very long key");
  if (value.length > 8192)
    add("warning", "value larger than 8 KiB: many servers limit total header size to 8-16 KiB (RESOURCE_EXHAUSTED / HTTP 431)");
  if (key === "authorization" || key === "cookie") add("info", "sensitive: do not log or share");
  return iss;
}
export function parseMetadataLines(text: string): MetaEntry[] {
  const res: MetaEntry[] = [];
  for (const raw of text.split(/\r?\n/)) {
    const l = raw.trim();
    if (!l || l.startsWith("#")) continue;
    const m = /^([^:=\s][^:=]*?)\s*[:=]\s*(.*)$/.exec(l);
    if (!m)
      fail("INVALID_METADATA", ['Line "{l}" must look like key: value.', 'បន្ទាត់ "{l}" ត្រូវមានទម្រង់ key: value។'], { l: l.slice(0, 40) });
    res.push({
      key: m[1].trim().toLowerCase().length ? m[1].trim() : m[1],
      value: m[2].trim(),
      binary: m[1].trim().toLowerCase().endsWith("-bin"),
    });
    if (res.length > 200) fail("TOO_MANY", ["At most 200 metadata entries.", "metadata អតិបរមា ២០០។"]);
  }
  return res;
}
const UNITS: Record<string, number> = { H: 3_600_000, M: 60_000, S: 1000, m: 1, u: 0.001, n: 0.000001 };
/** grpc-timeout = 1-8 digits + unit (H M S m u n). */
export function parseTimeout(v: string): { ms: number } | { error: string } {
  const m = /^(\d{1,8})([HMSmun])$/.exec(v.trim());
  if (!m)
    return {
      error:
        "grpc-timeout must be 1 to 8 digits followed by one unit: H (hours) M (minutes) S (seconds) m (milliseconds) u (microseconds) n (nanoseconds)",
    };
  return { ms: Number(m[1]) * UNITS[m[2]] };
}
/** Smallest unit encoding for a duration in milliseconds that fits 8 digits. */
export function formatTimeout(ms: number): string {
  if (!(ms > 0)) fail("INVALID_OPTION", ["The timeout must be greater than 0.", "ពេលវេលាកំណត់ត្រូវធំជាង 0។"]);
  const tryU: [string, number][] = [
    ["n", 1e-6],
    ["u", 1e-3],
    ["m", 1],
    ["S", 1000],
    ["M", 60000],
    ["H", 3600000],
  ];
  for (const [u, f] of tryU) {
    const n = Math.round(ms / f);
    if (n >= 1 && n <= 99_999_999 && Math.abs(n * f - ms) < f / 2 + 1e-9) return `${n}${u}`;
  }
  return "99999999H";
}

/* ------------------------------------------------------------------ gRPC-Web framing */

export const MAX_GRPC_MESSAGE = 4 * 1024 * 1024;
export function frameMessage(payload: Uint8Array, o: { compressed?: boolean; trailers?: boolean } = {}): Uint8Array {
  if (payload.length > MAX_GRPC_MESSAGE) fail("TOO_LARGE", ["A gRPC message may be at most 4 MiB here.", "សារ gRPC អតិបរមា ៤ MiB នៅទីនេះ។"]);
  const out = new Uint8Array(5 + payload.length);
  out[0] = (o.trailers ? 0x80 : 0) | (o.compressed ? 1 : 0);
  new DataView(out.buffer).setUint32(1, payload.length, false);
  out.set(payload, 5);
  return out;
}
export interface GrpcFrame {
  flag: number;
  compressed: boolean;
  trailers: boolean;
  length: number;
  payload: Uint8Array;
}
export function parseFrames(b: Uint8Array): { frames: GrpcFrame[]; errors: string[]; leftover: number } {
  const frames: GrpcFrame[] = [];
  const errors: string[] = [];
  let i = 0;
  while (i < b.length && frames.length < 10_000) {
    if (i + 5 > b.length) {
      errors.push(`truncated frame header at byte ${i}: ${b.length - i} of 5 bytes`);
      break;
    }
    const flag = b[i];
    const len = new DataView(b.buffer, b.byteOffset + i + 1, 4).getUint32(0, false);
    if (flag & 0x7e) errors.push(`frame at byte ${i}: reserved flag bits set (0x${flag.toString(16)})`);
    if (len > MAX_GRPC_MESSAGE) {
      errors.push(`frame at byte ${i}: length prefix ${len} exceeds the safe cap of ${MAX_GRPC_MESSAGE} bytes (stopped)`);
      return { frames, errors, leftover: b.length - i };
    }
    if (i + 5 + len > b.length) {
      errors.push(`frame at byte ${i}: length prefix ${len} but only ${b.length - i - 5} bytes follow (truncated)`);
      return { frames, errors, leftover: b.length - i };
    }
    frames.push({ flag, compressed: !!(flag & 1), trailers: !!(flag & 0x80), length: len, payload: b.subarray(i + 5, i + 5 + len) });
    i += 5 + len;
  }
  return { frames, errors, leftover: 0 };
}
/** Trailers frame payload: HTTP/1-style header lines. */
export function parseTrailers(payload: Uint8Array): { name: string; value: string }[] {
  return new TextDecoder()
    .decode(payload)
    .split(/\r?\n/)
    .filter(Boolean)
    .map((l) => {
      const c = l.indexOf(":");
      return { name: (c < 0 ? l : l.slice(0, c)).trim().toLowerCase(), value: c < 0 ? "" : l.slice(c + 1).trim() };
    });
}
export const grpcPercentDecode = (s: string): string => {
  try {
    return decodeURIComponent(s);
  } catch {
    return s;
  }
};
export function describeFrames(b: Uint8Array): string[] {
  const { frames, errors } = parseFrames(b);
  const lines: string[] = [];
  frames.forEach((f, i) => {
    lines.push(
      `frame ${i + 1}: flag 0x${f.flag.toString(16).padStart(2, "0")} (${f.trailers ? "trailers" : "data"}${f.compressed ? ", compressed" : ""}), length ${f.length}, payload ${toHex(f.payload.subarray(0, 48))}${f.length > 48 ? " ..." : ""}`,
    );
    if (f.trailers)
      for (const t of parseTrailers(f.payload))
        lines.push(`    trailer ${t.name}: ${t.name === "grpc-message" ? grpcPercentDecode(t.value) : t.value}`);
  });
  for (const e of errors) lines.push(`! ${e}`);
  return lines;
}

/* ------------------------------------------------------------------ grpcurl */

export interface GrpcurlSpec {
  address: string;
  action: "call" | "list" | "describe";
  symbol?: string;
  plaintext: boolean;
  insecure: boolean;
  cacert?: string;
  cert?: string;
  key?: string;
  authority?: string;
  servername?: string;
  headers: string[];
  rpcHeaders: string[];
  reflectHeaders: string[];
  data?: string;
  protos: string[];
  importPaths: string[];
  protosets: string[];
  maxTime?: string;
  connectTimeout?: string;
  format?: string;
  emitDefaults: boolean;
  allowUnknownFields: boolean;
  verbose: 0 | 1 | 2;
  expandHeaders: boolean;
  maxMsgSz?: string;
  unix: boolean;
  userAgent?: string;
  noReflect: boolean;
}
export const emptyGrpcurl = (): GrpcurlSpec => ({
  address: "",
  action: "call",
  plaintext: false,
  insecure: false,
  headers: [],
  rpcHeaders: [],
  reflectHeaders: [],
  protos: [],
  importPaths: [],
  protosets: [],
  emitDefaults: false,
  allowUnknownFields: false,
  verbose: 0,
  expandHeaders: false,
  unix: false,
  noReflect: true,
});

const SECRET_H = /^(authorization|proxy-authorization|cookie|x-api-key|api-key|x-auth-token)\s*:/i;
export function writeGrpcurl(s: GrpcurlSpec, o: { redact: boolean; multiline?: boolean }): string {
  const p: string[] = ["grpcurl"];
  if (s.plaintext) p.push("-plaintext");
  if (s.insecure) p.push("-insecure");
  if (s.cacert) p.push("-cacert", shq(s.cacert));
  if (s.cert) p.push("-cert", shq(s.cert));
  if (s.key) p.push("-key", shq(s.key));
  if (s.authority) p.push("-authority", shq(s.authority));
  if (s.servername) p.push("-servername", shq(s.servername));
  for (const h of s.headers) p.push("-H", shq(o.redact && SECRET_H.test(h) ? h.replace(/:.*$/, ": <REDACTED>") : h));
  for (const h of s.rpcHeaders) p.push("-rpc-header", shq(o.redact && SECRET_H.test(h) ? h.replace(/:.*$/, ": <REDACTED>") : h));
  for (const h of s.reflectHeaders) p.push("-reflect-header", shq(o.redact && SECRET_H.test(h) ? h.replace(/:.*$/, ": <REDACTED>") : h));
  if (s.expandHeaders) p.push("-expand-headers");
  for (const x of s.importPaths) p.push("-import-path", shq(x));
  for (const x of s.protos) p.push("-proto", shq(x));
  for (const x of s.protosets) p.push("-protoset", shq(x));
  if (s.maxTime) p.push("-max-time", shq(s.maxTime));
  if (s.connectTimeout) p.push("-connect-timeout", shq(s.connectTimeout));
  if (s.maxMsgSz) p.push("-max-msg-sz", shq(s.maxMsgSz));
  if (s.format) p.push("-format", shq(s.format));
  if (s.emitDefaults) p.push("-emit-defaults");
  if (s.allowUnknownFields) p.push("-allow-unknown-fields");
  if (s.userAgent) p.push("-user-agent", shq(s.userAgent));
  if (s.unix) p.push("-unix");
  if (s.verbose) p.push(s.verbose === 2 ? "-vv" : "-v");
  if (s.data !== undefined) p.push("-d", s.data === "@" ? "@" : shq(s.data));
  p.push(shq(s.address));
  if (s.action === "list") p.push("list", ...(s.symbol ? [shq(s.symbol)] : []));
  else if (s.action === "describe") p.push("describe", ...(s.symbol ? [shq(s.symbol)] : []));
  else if (s.symbol) p.push(shq(s.symbol));
  if (o.multiline && p.length > 6) {
    const lines: string[] = [];
    let cur = "";
    for (const tok of p) {
      const flagLike = tok.startsWith("-") && !/^-\d/.test(tok);
      if (flagLike && cur) {
        lines.push(cur);
        cur = tok;
      } else cur += (cur ? " " : "") + tok;
    }
    if (cur) lines.push(cur);
    return lines.join(" \\\n  ");
  }
  return p.join(" ");
}

const VALUE_FLAGS = new Set([
  "cacert",
  "cert",
  "key",
  "authority",
  "servername",
  "H",
  "rpc-header",
  "reflect-header",
  "import-path",
  "proto",
  "protoset",
  "max-time",
  "connect-timeout",
  "format",
  "d",
  "max-msg-sz",
  "user-agent",
  "keepalive-time",
  "protoset-out",
  "proto-out-dir",
  "format-error",
  "msg-template",
  "use-reflection",
]);
const BOOL_FLAGS = new Set([
  "plaintext",
  "insecure",
  "emit-defaults",
  "allow-unknown-fields",
  "v",
  "vv",
  "expand-headers",
  "unix",
  "version",
  "help",
  "h",
  "list-out",
  "no-reflect",
]);

export function parseGrpcurl(command: string): { spec: GrpcurlSpec; warnings: string[]; unknown: string[] } {
  const { tokens, warnings } = shellTokenize(command);
  const t = tokens.map((x) => x.value);
  if (tokens.some((x) => x.op)) warnings.push("shell operators (| ; && >) were found: only the first command is analysed");
  if (!t.length) fail("MISSING_INPUT", ["Paste a grpcurl command.", "សូមបិទភ្ជាប់ពាក្យបញ្ជា grpcurl។"]);
  let i = 0;
  while (i < t.length && /^[A-Za-z_]\w*=/.test(t[i])) i++;
  if (t[i] === "$") i++;
  if (!/(^|\/)grpcurl$/.test(t[i] ?? ""))
    fail("NOT_GRPCURL", ['The command must start with grpcurl (found "{w}").', 'ពាក្យបញ្ជាត្រូវចាប់ផ្តើមដោយ grpcurl (រកឃើញ "{w}")។'], {
      w: (t[i] ?? "").slice(0, 30),
    });
  i++;
  const s = emptyGrpcurl();
  const unknown: string[] = [];
  const positional: string[] = [];
  for (; i < t.length; i++) {
    const a = t[i];
    if (tokens[i]?.op) break;
    if (a === "--") {
      positional.push(...t.slice(i + 1));
      break;
    }
    const m = /^--?([A-Za-z][\w-]*)(?:=(.*))?$/.exec(a);
    if (!m || /^-\d/.test(a)) {
      positional.push(a);
      continue;
    }
    const name = m[1];
    let val = m[2];
    if (VALUE_FLAGS.has(name) && val === undefined) {
      val = t[++i];
      if (val === undefined) {
        warnings.push(`flag -${name} has no value`);
        continue;
      }
    }
    switch (name) {
      case "plaintext":
        s.plaintext = true;
        break;
      case "insecure":
        s.insecure = true;
        break;
      case "cacert":
        s.cacert = val;
        break;
      case "cert":
        s.cert = val;
        break;
      case "key":
        s.key = val;
        break;
      case "authority":
        s.authority = val;
        break;
      case "servername":
        s.servername = val;
        break;
      case "H":
        s.headers.push(val!);
        break;
      case "rpc-header":
        s.rpcHeaders.push(val!);
        break;
      case "reflect-header":
        s.reflectHeaders.push(val!);
        break;
      case "expand-headers":
        s.expandHeaders = true;
        break;
      case "import-path":
        s.importPaths.push(val!);
        break;
      case "proto":
        s.protos.push(val!);
        break;
      case "protoset":
        s.protosets.push(val!);
        break;
      case "max-time":
        s.maxTime = val;
        break;
      case "connect-timeout":
        s.connectTimeout = val;
        break;
      case "format":
        s.format = val;
        break;
      case "d":
        s.data = val;
        break;
      case "max-msg-sz":
        s.maxMsgSz = val;
        break;
      case "user-agent":
        s.userAgent = val;
        break;
      case "emit-defaults":
        s.emitDefaults = true;
        break;
      case "allow-unknown-fields":
        s.allowUnknownFields = true;
        break;
      case "v":
        s.verbose = Math.max(s.verbose, 1) as 1;
        break;
      case "vv":
        s.verbose = 2;
        break;
      case "unix":
        s.unix = true;
        break;
      default:
        if (BOOL_FLAGS.has(name) || VALUE_FLAGS.has(name)) break;
        unknown.push(a);
    }
  }
  if (positional.length) {
    s.address = positional[0];
    const second = positional[1];
    if (second === "list" || second === "describe") {
      s.action = second;
      s.symbol = positional[2];
    } else if (second) {
      s.symbol = second;
    }
    if (positional.length > 3) warnings.push(`extra arguments ignored: ${positional.slice(3).join(" ").slice(0, 80)}`);
  }
  if (!s.address) warnings.push("no server address found (host:port)");
  if (s.action === "call" && !s.symbol) warnings.push("no method given: use package.Service/Method (or Service.Method)");
  if (s.action === "call" && s.symbol && !/^[\w.]+[/.][\w]+$/.test(s.symbol))
    warnings.push(`method "${s.symbol}" does not look like package.Service/Method`);
  if (s.plaintext && s.insecure)
    warnings.push("-plaintext and -insecure together: -insecure only matters for TLS, -plaintext disables TLS");
  if (s.plaintext && /:443$/.test(s.address))
    warnings.push("-plaintext on port 443: that port normally serves TLS, expect a handshake failure");
  if (!s.plaintext && /^(localhost|127\.|\[::1\])/.test(s.address) && !s.cacert && !s.insecure)
    warnings.push(
      "TLS to localhost without -cacert or -insecure usually fails certificate verification; local dev servers often need -plaintext",
    );
  if (s.insecure) warnings.push("-insecure skips certificate verification: never use it against production");
  if (s.data === "@") warnings.push("-d @ reads request messages from stdin until EOF (needed for client and bidirectional streaming)");
  else if (s.data !== undefined) {
    try {
      JSON.parse(s.data);
    } catch {
      if (!/^\s*[{[]/.test(s.data) || !/\}\s*$/.test(s.data))
        warnings.push("-d is not a single JSON value (several concatenated JSON objects are allowed for streaming)");
    }
  }
  if (!s.protos.length && !s.protosets.length && s.action === "call") s.noReflect = false;
  return { spec: s, warnings, unknown };
}

/* ------------------------------------------------------------------ reflection output */

export interface ReflSummary {
  services: string[];
  methods: { service: string; method: string }[];
  protoText: string;
}
/** Parses `grpcurl list` / `list Service` outputs, `describe` output, or a FileDescriptorSet / FileDescriptorProto JSON. */
export function parseReflection(text: string): {
  kind: "list" | "describe" | "descriptor-json";
  list?: string[];
  proto?: string;
  files?: number;
} {
  const t = text.trim();
  if (/^[{[]/.test(t)) {
    let j: unknown;
    try {
      j = JSON.parse(t);
    } catch {
      return fail("INVALID_JSON", ["The descriptor JSON is not valid.", "JSON descriptor មិនត្រឹមត្រូវ។"]);
    }
    const o = j as { file?: unknown[]; name?: string };
    const files = Array.isArray(o.file) ? (o.file as FileDesc[]) : Array.isArray(j) ? (j as FileDesc[]) : [o as unknown as FileDesc];
    if (files.length > 500) fail("TOO_LARGE", ["At most 500 descriptor files.", "ឯកសារ descriptor អតិបរមា ៥០០។"]);
    return { kind: "descriptor-json", proto: files.map(descriptorToProto).join("\n"), files: files.length };
  }
  if (/\bis a (service|message|enum)\b/.test(t) || /^(service|message|enum)\s+\w+\s*\{/m.test(t)) {
    const body = t
      .split(/\r?\n/)
      .filter((l) => !/^\S.* is an? (service|message|enum|field|method|extension)\s*:?\s*$/.test(l.trim()) || false)
      .join("\n");
    return { kind: "describe", proto: body };
  }
  const list = t
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith("#") && !/^(Failed|Error|ERROR)/.test(l));
  for (const l of list)
    if (!/^[A-Za-z_][\w.]*$/.test(l))
      fail("INVALID_REFLECTION", ['"{l}" is not a service or method name.', '"{l}" មិនមែនជាឈ្មោះ service ឬ method ទេ។'], {
        l: l.slice(0, 40),
      });
  return { kind: "list", list };
}
interface FieldDesc {
  name?: string;
  number?: number;
  label?: string | number;
  type?: string | number;
  typeName?: string;
  oneofIndex?: number;
  proto3Optional?: boolean;
}
interface MsgDesc {
  name?: string;
  field?: FieldDesc[];
  nestedType?: MsgDesc[];
  enumType?: EnumDesc[];
  oneofDecl?: { name?: string }[];
  options?: { mapEntry?: boolean };
}
interface EnumDesc {
  name?: string;
  value?: { name?: string; number?: number }[];
}
interface FileDesc {
  name?: string;
  package?: string;
  syntax?: string;
  dependency?: string[];
  messageType?: MsgDesc[];
  enumType?: EnumDesc[];
  service?: {
    name?: string;
    method?: { name?: string; inputType?: string; outputType?: string; clientStreaming?: boolean; serverStreaming?: boolean }[];
  }[];
}
const TYPE_NAMES: Record<string, string> = {
  TYPE_DOUBLE: "double",
  TYPE_FLOAT: "float",
  TYPE_INT64: "int64",
  TYPE_UINT64: "uint64",
  TYPE_INT32: "int32",
  TYPE_FIXED64: "fixed64",
  TYPE_FIXED32: "fixed32",
  TYPE_BOOL: "bool",
  TYPE_STRING: "string",
  TYPE_BYTES: "bytes",
  TYPE_UINT32: "uint32",
  TYPE_SFIXED32: "sfixed32",
  TYPE_SFIXED64: "sfixed64",
  TYPE_SINT32: "sint32",
  TYPE_SINT64: "sint64",
};
const TYPE_BY_NUM = [
  "",
  "double",
  "float",
  "int64",
  "uint64",
  "int32",
  "fixed64",
  "fixed32",
  "bool",
  "string",
  "group",
  "message",
  "bytes",
  "uint32",
  "enum",
  "sfixed32",
  "sfixed64",
  "sint32",
  "sint64",
];
function descriptorToProto(f: FileDesc): string {
  const out: string[] = [];
  const pkg = f.package ?? "";
  if (f.name) out.push(`// ${f.name}`);
  out.push(`syntax = "${f.syntax || "proto3"}";`, "");
  if (pkg) out.push(`package ${pkg};`, "");
  for (const d of f.dependency ?? []) out.push(`import "${d}";`);
  if (f.dependency?.length) out.push("");
  const tn = (x: FieldDesc): string => {
    if (x.typeName) return x.typeName.startsWith("." + pkg + ".") && pkg ? x.typeName.slice(pkg.length + 2) : x.typeName.replace(/^\./, "");
    return typeof x.type === "number"
      ? (TYPE_BY_NUM[x.type] ?? "bytes")
      : (TYPE_NAMES[String(x.type)] ??
          String(x.type ?? "bytes")
            .toLowerCase()
            .replace(/^type_/, ""));
  };
  const enumOut = (e: EnumDesc, ind: string) => {
    out.push(`${ind}enum ${e.name} {`);
    for (const v of e.value ?? []) out.push(`${ind}  ${v.name} = ${v.number ?? 0};`);
    out.push(`${ind}}`);
  };
  const msgOut = (m: MsgDesc, ind: string, depth: number) => {
    if (depth > 20) return;
    out.push(`${ind}message ${m.name} {`);
    const maps = new Map((m.nestedType ?? []).filter((n) => n.options?.mapEntry).map((n) => [n.name, n]));
    const oneofs = m.oneofDecl ?? [];
    const written = new Set<number>();
    for (const x of m.field ?? []) {
      if (x.oneofIndex !== undefined && !x.proto3Optional) continue;
      const mapEntry = x.typeName ? maps.get(x.typeName.split(".").pop()) : undefined;
      const rep = x.label === "LABEL_REPEATED" || x.label === 3;
      if (mapEntry) {
        const k = (mapEntry.field ?? []).find((q) => q.number === 1);
        const v = (mapEntry.field ?? []).find((q) => q.number === 2);
        out.push(`${ind}  map<${k ? tn(k) : "string"}, ${v ? tn(v) : "string"}> ${x.name} = ${x.number};`);
      } else out.push(`${ind}  ${rep ? "repeated " : x.proto3Optional ? "optional " : ""}${tn(x)} ${x.name} = ${x.number};`);
    }
    oneofs.forEach((od, idx) => {
      const members = (m.field ?? []).filter((x) => x.oneofIndex === idx && !x.proto3Optional);
      if (!members.length) return;
      out.push(`${ind}  oneof ${od.name} {`);
      for (const x of members) {
        out.push(`${ind}    ${tn(x)} ${x.name} = ${x.number};`);
        written.add(x.number ?? 0);
      }
      out.push(`${ind}  }`);
    });
    for (const n of m.nestedType ?? []) if (!n.options?.mapEntry) msgOut(n, ind + "  ", depth + 1);
    for (const e of m.enumType ?? []) enumOut(e, ind + "  ");
    out.push(`${ind}}`);
  };
  for (const e of f.enumType ?? []) enumOut(e, "");
  for (const m of f.messageType ?? []) msgOut(m, "", 0);
  for (const s of f.service ?? []) {
    out.push(`service ${s.name} {`);
    for (const m of s.method ?? []) {
      const t = (n?: string) => (n ? (n.startsWith("." + pkg + ".") && pkg ? n.slice(pkg.length + 2) : n.replace(/^\./, "")) : "");
      out.push(
        `  rpc ${m.name}(${m.clientStreaming ? "stream " : ""}${t(m.inputType)}) returns (${m.serverStreaming ? "stream " : ""}${t(m.outputType)});`,
      );
    }
    out.push("}");
  }
  return out.join("\n") + "\n";
}

/* ------------------------------------------------------------------ pasted grpcurl -v logs */

export interface LogAnalysis {
  sentCount?: number;
  responses: number;
  headers: boolean;
  trailers: boolean;
  statusCode?: string;
  statusMessage?: string;
  summary?: string;
  timings: string[];
}
export function analyzeGrpcurlLog(log: string): LogAnalysis {
  const a: LogAnalysis = { responses: 0, headers: false, trailers: false, timings: [] };
  a.responses = (log.match(/^Response contents:/gm) ?? []).length;
  a.headers = /^Response headers received:/m.test(log);
  a.trailers = /^Response trailers received:/m.test(log);
  const sent = /^Sent (\d+) requests?/m.exec(log);
  if (sent) a.sentCount = Number(sent[1]);
  const sum = /Sent (\d+) requests? and received (\d+) responses?/.exec(log);
  if (sum) {
    a.sentCount = Number(sum[1]);
    a.responses = Math.max(a.responses, Number(sum[2]));
    a.summary = sum[0];
  }
  const code = /^\s*Code:\s*(\w+)/m.exec(log);
  if (code) a.statusCode = code[1];
  const msg = /^\s*Message:\s*(.*)$/m.exec(log);
  if (msg) a.statusMessage = msg[1];
  const g = /grpc-status:\s*(\d+)/i.exec(log);
  if (g && !a.statusCode) a.statusCode = statusByCode(Number(g[1]))?.name ?? g[1];
  const gm = /grpc-message:\s*(.*)$/im.exec(log);
  if (gm && !a.statusMessage) a.statusMessage = grpcPercentDecode(gm[1].trim());
  if (!a.statusCode && /^ERROR:/m.test(log)) a.statusCode = "UNKNOWN";
  if (!a.statusCode && (a.responses || a.trailers)) a.statusCode = "OK";
  for (const m of log.matchAll(/(?:^|\s)(\d+(?:\.\d+)?)\s*(ms|s)\b/gm)) if (a.timings.length < 10) a.timings.push(`${m[1]}${m[2]}`);
  return a;
}
