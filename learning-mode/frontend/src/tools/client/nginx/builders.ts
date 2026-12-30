/* Composable config builders. A Gen holds the build target (version, edition, modules); every directive goes through it,
 * so a directive the target does not support is dropped (or substituted) and explained in `notes`. */
import { CTX_LABEL, directiveFor, unavailableReason, type Ctx } from "./directives";
import { mkDirective, type DirectiveNode, type Node } from "./parser";
import { printNodesToString, type FormatOptions } from "./printer/formatter";
import { OPTIONAL_MODULES, cmpVersion, versionAtLeast, type Target } from "./target";

export interface Note {
  directive: string;
  reason: "version" | "module" | "plus" | "removed" | "substituted" | "info";
  message: string;
}

export type BArg = string | number | false | null | undefined;

/** A list of nodes being built for one context. */
export class Block {
  nodes: Node[] = [];

  constructor(
    readonly g: Gen,
    readonly ctx: Ctx | "free",
  ) {}

  /** Add a directive when the target supports it; otherwise record why it was left out. */
  d(name: string, ...args: BArg[]): this {
    const clean = args.filter((a): a is string | number => a !== false && a !== null && a !== undefined).map(String);
    if (this.ctx !== "free") {
      const def = directiveFor(name, this.ctx);
      if (!def) throw new Error(`Generator bug: "${name}" is not valid in the ${CTX_LABEL[this.ctx]} context`);
      const why = unavailableReason(def, this.g.t, OPTIONAL_MODULES);
      if (why) {
        this.g.omit(name, why, def, clean);
        return this;
      }
    }
    this.nodes.push(mkDirective(name, clean));
    return this;
  }

  /** Add a directive only when `cond` is truthy. */
  when(cond: unknown, name: string, ...args: BArg[]): this {
    return cond ? this.d(name, ...args) : this;
  }

  comment(text: string): this {
    for (const line of text.split("\n"))
      this.nodes.push({ type: "comment", text: `# ${line}`.trimEnd(), line: 0, col: 0, blankBefore: false });
    return this;
  }

  blank(): this {
    const last = this.nodes[this.nodes.length - 1];
    if (last) last.blankBefore = true;
    else this.pendingBlank = true;
    return this;
  }

  private pendingBlank = false;

  /** Open a child block. The callback fills it; empty blocks are kept (nginx accepts them). */
  sub(name: string, args: BArg[], ctx: Ctx | "free", fn: (b: Block) => void): this {
    const def = this.ctx === "free" ? undefined : directiveFor(name, this.ctx);
    if (this.ctx !== "free" && !def) throw new Error(`Generator bug: block "${name}" is not valid in the ${CTX_LABEL[this.ctx]} context`);
    if (def) {
      const why = unavailableReason(def, this.g.t, OPTIONAL_MODULES);
      if (why) {
        this.g.omit(name, why, def, []);
        return this;
      }
    }
    const childCtx: Ctx | "free" = name === "if" ? (this.ctx === "l" || this.ctx === "il" ? "il" : "i") : ctx;
    const child = new Block(this.g, childCtx);
    fn(child);
    const node = mkDirective(
      name,
      args.filter((a): a is string | number => a !== false && a !== null && a !== undefined).map(String),
      child.nodes,
    );
    if (this.pendingBlank) node.blankBefore = true;
    this.nodes.push(node);
    return this;
  }

  /** Entries of free-form blocks (map, geo, types): `key value;`. */
  entry(key: string, ...args: BArg[]): this {
    this.nodes.push(mkDirective(key, args.filter((a): a is string | number => a !== false && a !== null && a !== undefined).map(String)));
    return this;
  }

  push(nodes: Node[]): this {
    this.nodes.push(...nodes);
    return this;
  }

  /** Append the content of another builder function. */
  use(fn: (b: Block) => void): this {
    fn(this);
    return this;
  }

  find(name: string): DirectiveNode | undefined {
    return this.nodes.find((n): n is DirectiveNode => n.type === "directive" && n.name === name);
  }
}

export class Gen {
  notes: Note[] = [];

  constructor(readonly t: Target) {}

  v(min: string): boolean {
    return versionAtLeast(this.t.nginxVersion, min);
  }

  hasModule(m: string): boolean {
    return this.t.modules.includes(m);
  }

  get plus(): boolean {
    return this.t.edition === "plus";
  }

  note(directive: string, reason: Note["reason"], message: string): void {
    if (!this.notes.some((n) => n.directive === directive && n.message === message)) this.notes.push({ directive, reason, message });
  }

  omit(name: string, why: "version" | "removed" | "module" | "plus", def: { since: string; module: string }, args: string[]): void {
    const text = `${name}${args.length ? " " + args.join(" ") : ""}`;
    const msg =
      why === "version"
        ? `Left out "${text}": it needs nginx ${def.since} or newer (target ${this.t.nginxVersion}).`
        : why === "removed"
          ? `Left out "${text}": it was removed from this nginx version.`
          : why === "module"
            ? `Left out "${text}": it needs the ${def.module} module, which is not selected.`
            : `Left out "${text}": it is available only in NGINX Plus.`;
    this.note(name, why, msg);
  }

  root(): Block {
    return new Block(this, "m");
  }

  block(ctx: Ctx): Block {
    return new Block(this, ctx);
  }

  /** Render nodes to text. */
  render(nodes: Node[], fmt: Partial<FormatOptions> = {}): string {
    return printNodesToString(nodes, { separateBlocks: true, ...fmt });
  }
}

// ---------------------------------------------------------------------------------------------------------------- listen / TLS

export interface ListenOpts {
  port?: number;
  ssl?: boolean;
  http2?: boolean;
  http3?: boolean;
  defaultServer?: boolean;
  ipv6?: boolean;
  /** `reuseport` is set once per address:port; the caller says which listen carries it. */
  reuseport?: boolean;
  proxyProtocol?: boolean;
}

/** listen lines for HTTP, HTTP/2 and HTTP/3, choosing the syntax the target version supports (http2 on; since 1.25.1, quic since 1.25.0). */
export function listenBlock(b: Block, o: ListenOpts): void {
  const g = b.g;
  const port = o.port ?? (o.ssl ? 443 : 80);
  const modern = g.v("1.25.1");
  const ssl = o.ssl ? "ssl" : false;
  const h2legacy = o.http2 && !modern ? "http2" : false;
  const def = o.defaultServer ? "default_server" : false;
  const pp = o.proxyProtocol ? "proxy_protocol" : false;
  b.d("listen", port, ssl, h2legacy, def, pp);
  if (o.ipv6) b.d("listen", `[::]:${port}`, ssl, h2legacy, def, pp);
  if (o.http2 && modern) b.d("http2", "on");
  if (o.ssl && o.http3) {
    if (!g.v("1.25.0")) g.note("http3", "version", `Left out HTTP/3: it needs nginx 1.25.0 or newer (target ${g.t.nginxVersion}).`);
    else {
      b.d("listen", port, "quic", o.reuseport ? "reuseport" : false, def);
      if (o.ipv6) b.d("listen", `[::]:${port}`, "quic", def);
      b.d("http3", "on");
      b.d("add_header", "Alt-Svc", `'h3=":${port}"; ma=86400'`, "always");
    }
  }
}

export type TlsProfile = "modern" | "intermediate" | "old";

const CIPHERS_INTERMEDIATE =
  "ECDHE-ECDSA-AES128-GCM-SHA256:ECDHE-RSA-AES128-GCM-SHA256:ECDHE-ECDSA-AES256-GCM-SHA384:ECDHE-RSA-AES256-GCM-SHA384:ECDHE-ECDSA-CHACHA20-POLY1305:ECDHE-RSA-CHACHA20-POLY1305:DHE-RSA-AES128-GCM-SHA256:DHE-RSA-AES256-GCM-SHA384";
const CIPHERS_OLD =
  "ECDHE-ECDSA-AES128-GCM-SHA256:ECDHE-RSA-AES128-GCM-SHA256:ECDHE-ECDSA-AES256-GCM-SHA384:ECDHE-RSA-AES256-GCM-SHA384:ECDHE-ECDSA-CHACHA20-POLY1305:ECDHE-RSA-CHACHA20-POLY1305:DHE-RSA-AES128-GCM-SHA256:DHE-RSA-AES256-GCM-SHA384:ECDHE-ECDSA-AES128-SHA256:ECDHE-RSA-AES128-SHA256:ECDHE-ECDSA-AES256-SHA384:ECDHE-RSA-AES256-SHA384:AES128-GCM-SHA256:AES256-GCM-SHA384:AES128-SHA256:AES256-SHA256:AES128-SHA:AES256-SHA";

export interface TlsOpts {
  cert: string;
  key: string;
  profile?: TlsProfile;
  ocsp?: boolean;
  trustedCert?: string;
  resolver?: string;
  dhparam?: string;
  sessionTickets?: boolean;
  sessionCache?: string;
  earlyData?: boolean;
}

export function tlsBlock(b: Block, o: TlsOpts): void {
  const p = o.profile ?? "intermediate";
  b.d("ssl_certificate", o.cert);
  b.d("ssl_certificate_key", o.key);
  b.d(
    "ssl_protocols",
    ...(p === "modern" ? ["TLSv1.3"] : p === "intermediate" ? ["TLSv1.2", "TLSv1.3"] : ["TLSv1", "TLSv1.1", "TLSv1.2", "TLSv1.3"]),
  );
  if (p !== "modern") {
    b.d("ssl_ciphers", p === "intermediate" ? CIPHERS_INTERMEDIATE : CIPHERS_OLD);
    b.d("ssl_prefer_server_ciphers", "off");
  }
  if (o.dhparam && p !== "modern") b.d("ssl_dhparam", o.dhparam);
  b.d("ssl_session_cache", o.sessionCache ?? "shared:SSL:10m");
  b.d("ssl_session_timeout", "1d");
  b.d("ssl_session_tickets", o.sessionTickets ? "on" : "off");
  if (o.earlyData) {
    if (b.g.v("1.15.3")) {
      b.d("ssl_early_data", "on");
      b.g.note(
        "ssl_early_data",
        "info",
        "ssl_early_data (0-RTT) allows replayed requests: pass $ssl_early_data to the backend and only use it for idempotent routes.",
      );
    }
  }
  if (o.ocsp) {
    b.d("ssl_stapling", "on");
    b.d("ssl_stapling_verify", "on");
    if (o.trustedCert) b.d("ssl_trusted_certificate", o.trustedCert);
    if (o.resolver) b.d("resolver", ...o.resolver.split(/\s+/), "valid=300s");
  }
}

export function hstsHeader(b: Block, o: { maxAge?: number; subdomains?: boolean; preload?: boolean } = {}): void {
  const parts = [`max-age=${o.maxAge ?? 63072000}`];
  if (o.subdomains) parts.push("includeSubDomains");
  if (o.preload) parts.push("preload");
  b.d("add_header", "Strict-Transport-Security", `"${parts.join("; ")}"`, "always");
}

// ---------------------------------------------------------------------------------------------------------------- headers

export interface SecurityHeaderOpts {
  xFrame?: "DENY" | "SAMEORIGIN" | "";
  xContentType?: boolean;
  referrer?: string;
  permissions?: string;
  csp?: string;
  cspReportOnly?: boolean;
  coop?: string;
  coep?: string;
  corp?: string;
  xssProtection?: boolean;
  hide?: boolean;
  hsts?: { maxAge?: number; subdomains?: boolean; preload?: boolean } | false;
}

export function securityHeaders(b: Block, o: SecurityHeaderOpts): void {
  const q = (s: string) => `"${s.replace(/"/g, '\\"')}"`;
  if (o.hsts) hstsHeader(b, o.hsts);
  if (o.xFrame) b.d("add_header", "X-Frame-Options", o.xFrame, "always");
  if (o.xContentType) b.d("add_header", "X-Content-Type-Options", "nosniff", "always");
  if (o.referrer) b.d("add_header", "Referrer-Policy", o.referrer, "always");
  if (o.permissions) b.d("add_header", "Permissions-Policy", q(o.permissions), "always");
  if (o.csp) b.d("add_header", o.cspReportOnly ? "Content-Security-Policy-Report-Only" : "Content-Security-Policy", q(o.csp), "always");
  if (o.coop) b.d("add_header", "Cross-Origin-Opener-Policy", o.coop, "always");
  if (o.coep) b.d("add_header", "Cross-Origin-Embedder-Policy", o.coep, "always");
  if (o.corp) b.d("add_header", "Cross-Origin-Resource-Policy", o.corp, "always");
  if (o.xssProtection) b.d("add_header", "X-XSS-Protection", q("0"), "always");
  if (o.hide) hideServerVersion(b);
}

/** Hide the nginx version; also removes the Server header when headers-more is available. */
export function hideServerVersion(b: Block): void {
  b.d("server_tokens", "off");
}

export function hideServerHeader(b: Block): void {
  if (b.g.hasModule("headers_more")) b.d("more_clear_headers", "Server");
  else
    b.g.note(
      "more_clear_headers",
      "module",
      "The Server header itself can only be removed with the headers-more module; server_tokens off hides the version number but keeps the word nginx.",
    );
}

// ---------------------------------------------------------------------------------------------------------------- proxy

export interface ProxyOpts {
  pass: string;
  host?: "host" | "proxy_host" | string;
  websocket?: boolean;
  /** Use $connection_upgrade (needs websocketMap in http). When false the Connection header is always `upgrade`. */
  wsMap?: boolean;
  forwarded?: boolean;
  httpVersion?: "1.0" | "1.1";
  connectTimeout?: string;
  readTimeout?: string;
  sendTimeout?: string;
  buffering?: boolean;
  bufferSize?: string;
  buffers?: string;
  busyBuffers?: string;
  requestBuffering?: boolean;
  nextUpstream?: string;
  nextTries?: number;
  sslServerName?: boolean;
  sslVerify?: boolean;
  caCert?: string;
  redirectOff?: boolean;
  keepalive?: boolean;
  extraHeaders?: [string, string][];
}

/** The usual body of a proxy location. */
export function proxyBody(b: Block, o: ProxyOpts): void {
  const keep = o.keepalive || o.websocket;
  b.d("proxy_pass", o.pass);
  b.d("proxy_http_version", o.websocket || keep ? "1.1" : (o.httpVersion ?? "1.1"));
  b.d("proxy_set_header", "Host", o.host === "proxy_host" ? "$proxy_host" : o.host && o.host !== "host" ? o.host : "$host");
  if (o.forwarded !== false) {
    b.d("proxy_set_header", "X-Real-IP", "$remote_addr");
    b.d("proxy_set_header", "X-Forwarded-For", "$proxy_add_x_forwarded_for");
    b.d("proxy_set_header", "X-Forwarded-Proto", "$scheme");
    b.d("proxy_set_header", "X-Forwarded-Host", "$host");
  }
  if (o.websocket) {
    b.d("proxy_set_header", "Upgrade", "$http_upgrade");
    b.d("proxy_set_header", "Connection", o.wsMap === false ? "upgrade" : "$connection_upgrade");
  } else if (keep) {
    b.d("proxy_set_header", "Connection", '""');
  }
  for (const [k, v] of o.extraHeaders ?? []) b.d("proxy_set_header", k, v);
  if (o.connectTimeout) b.d("proxy_connect_timeout", o.connectTimeout);
  if (o.readTimeout) b.d("proxy_read_timeout", o.readTimeout);
  if (o.sendTimeout) b.d("proxy_send_timeout", o.sendTimeout);
  if (o.buffering === false) b.d("proxy_buffering", "off");
  else if (o.buffering) b.d("proxy_buffering", "on");
  if (o.bufferSize) b.d("proxy_buffer_size", o.bufferSize);
  if (o.buffers) b.d("proxy_buffers", ...o.buffers.split(/\s+/));
  if (o.busyBuffers) b.d("proxy_busy_buffers_size", o.busyBuffers);
  if (o.requestBuffering === false) b.d("proxy_request_buffering", "off");
  if (o.nextUpstream) b.d("proxy_next_upstream", ...o.nextUpstream.split(/\s+/));
  if (o.nextTries) b.d("proxy_next_upstream_tries", o.nextTries);
  if (o.pass.startsWith("https://")) {
    if (o.sslServerName !== false) b.d("proxy_ssl_server_name", "on");
    if (o.sslVerify) {
      b.d("proxy_ssl_verify", "on");
      if (o.caCert) b.d("proxy_ssl_trusted_certificate", o.caCert);
    }
  }
  if (o.redirectOff) b.d("proxy_redirect", "off");
}

/** The map block that makes the Connection header correct for WebSocket and plain requests (goes in http). */
export function websocketMap(b: Block): void {
  b.sub("map", ["$http_upgrade", "$connection_upgrade"], "free", (m) => {
    m.entry("default", "upgrade");
    m.entry("''", "close");
  });
}

// ---------------------------------------------------------------------------------------------------------------- upstream

export interface UpstreamServer {
  address: string;
  weight?: number;
  maxFails?: number;
  failTimeout?: string;
  maxConns?: number;
  backup?: boolean;
  down?: boolean;
  slowStart?: string;
}

export interface UpstreamOpts {
  name: string;
  method?: "round_robin" | "least_conn" | "ip_hash" | "hash" | "random" | "least_time";
  hashKey?: string;
  consistent?: boolean;
  servers: UpstreamServer[];
  keepalive?: number;
  keepaliveTimeout?: string;
  keepaliveRequests?: number;
  zone?: string;
  zoneSize?: string;
  queue?: number;
}

export function upstreamBlock(b: Block, o: UpstreamOpts): void {
  b.sub("upstream", [o.name], "u", (u) => {
    if (o.zone) u.d("zone", o.zone, o.zoneSize ?? "64k");
    switch (o.method) {
      case "least_conn":
        u.d("least_conn");
        break;
      case "ip_hash":
        u.d("ip_hash");
        break;
      case "hash":
        u.d("hash", o.hashKey ?? "$request_uri", o.consistent ? "consistent" : false);
        break;
      case "random":
        u.d("random", "two", "least_conn");
        break;
      case "least_time":
        if (u.g.plus) u.d("least_time", "header");
        else {
          u.g.note("least_time", "plus", "least_time is NGINX Plus only; least_conn was used instead.");
          u.d("least_conn");
        }
        break;
      default:
    }
    const noBackup = o.method === "ip_hash" || o.method === "hash";
    if (noBackup && o.servers.some((s) => s.backup))
      u.g.note(
        "backup",
        "info",
        `The backup parameter is not supported with ${o.method}, so backup servers were turned into normal servers.`,
      );
    for (const s0 of o.servers) {
      const s = noBackup && s0.backup ? { ...s0, backup: false } : s0;
      u.d(
        "server",
        s.address,
        s.weight && s.weight !== 1 ? `weight=${s.weight}` : false,
        s.maxFails !== undefined ? `max_fails=${s.maxFails}` : false,
        s.failTimeout ? `fail_timeout=${s.failTimeout}` : false,
        s.maxConns ? `max_conns=${s.maxConns}` : false,
        s.slowStart ? (u.g.plus ? `slow_start=${s.slowStart}` : false) : false,
        s.backup ? "backup" : false,
        s.down ? "down" : false,
      );
      if (s.slowStart && !u.g.plus) u.g.note("slow_start", "plus", "slow_start is NGINX Plus only and was left out.");
    }
    if (o.queue) {
      if (u.g.plus) u.d("queue", o.queue);
      else u.g.note("queue", "plus", "queue is NGINX Plus only and was left out.");
    }
    if (o.keepalive) {
      u.d("keepalive", o.keepalive);
      if (o.keepaliveTimeout) u.d("keepalive_timeout", o.keepaliveTimeout);
      if (o.keepaliveRequests) u.d("keepalive_requests", o.keepaliveRequests);
    }
  });
}

// ---------------------------------------------------------------------------------------------------------------- limits / cache / gzip

export function limitReqZone(b: Block, o: { name: string; key?: string; size?: string; rate: string }): void {
  b.d("limit_req_zone", o.key ?? "$binary_remote_addr", `zone=${o.name}:${o.size ?? "10m"}`, `rate=${o.rate}`);
}

export function limitConnZone(b: Block, o: { name: string; key?: string; size?: string }): void {
  b.d("limit_conn_zone", o.key ?? "$binary_remote_addr", `zone=${o.name}:${o.size ?? "10m"}`);
}

export interface CacheZoneOpts {
  path: string;
  name: string;
  size?: string;
  maxSize?: string;
  inactive?: string;
  levels?: string;
  useTempPath?: boolean;
  /** "proxy" (default) or "fastcgi". */
  kind?: "proxy" | "fastcgi";
}

export function cacheZone(b: Block, o: CacheZoneOpts): void {
  const dir = o.kind === "fastcgi" ? "fastcgi_cache_path" : "proxy_cache_path";
  b.d(
    dir,
    o.path,
    `levels=${o.levels ?? "1:2"}`,
    `keys_zone=${o.name}:${o.size ?? "10m"}`,
    o.maxSize ? `max_size=${o.maxSize}` : false,
    `inactive=${o.inactive ?? "60m"}`,
    o.useTempPath === false ? "use_temp_path=off" : false,
  );
}

export const COMPRESSIBLE_TYPES = [
  "text/plain",
  "text/css",
  "text/xml",
  "text/javascript",
  "application/javascript",
  "application/json",
  "application/xml",
  "application/rss+xml",
  "application/atom+xml",
  "image/svg+xml",
  "font/ttf",
  "font/otf",
  "application/wasm",
];

export function gzipBlock(
  b: Block,
  o: { level?: number; minLength?: number; types?: string[]; proxied?: boolean; vary?: boolean; static?: boolean } = {},
): void {
  b.d("gzip", "on");
  b.d("gzip_comp_level", o.level ?? 5);
  b.d("gzip_min_length", o.minLength ?? 256);
  if (o.vary !== false) b.d("gzip_vary", "on");
  if (o.proxied !== false) b.d("gzip_proxied", "any");
  b.d("gzip_types", ...(o.types ?? COMPRESSIBLE_TYPES));
  if (o.static) b.d("gzip_static", "on");
}

export function brotliBlock(b: Block, o: { level?: number; minLength?: number; types?: string[]; static?: boolean } = {}): void {
  b.d("brotli", "on");
  b.d("brotli_comp_level", o.level ?? 5);
  b.d("brotli_min_length", o.minLength ?? 256);
  b.d("brotli_types", ...(o.types ?? COMPRESSIBLE_TYPES));
  if (o.static) b.d("brotli_static", "on");
}

/** Everything a server needs to explain what was left out, rendered as a trailing comment block. */
export function notesComment(notes: Note[]): string {
  if (notes.length === 0) return "";
  return notes.map((n) => `# NOTE: ${n.message}`).join("\n") + "\n";
}

export { cmpVersion };
