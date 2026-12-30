import { khActive, khs } from "../kh";
/* Shared plumbing of the Nginx tools: option-spec helpers, the tool registry, config scaffolds and result emitters. */
import { Gen, Block, listenBlock, tlsBlock, type TlsProfile } from "../builders";
import { Opts } from "../../shared/opts";
import { ClientToolError, TextOut, type EngineResult } from "../../shared/report";
import { mkDirective, type Node } from "../parser";
import { printNodesToString } from "../printer/formatter";
import { NGINX_VERSIONS, DEFAULT_VERSION, targetFromOptions, type Target } from "../target";
import { validate, type Issue } from "../validator";
import type { Note } from "../builders";

export interface OptSpec {
  name: string;
  label: string;
  type: "select" | "number" | "text" | "textarea" | "boolean";
  required?: boolean;
  default?: string | number | boolean;
  min?: number;
  max?: number;
  help?: string;
  labelKh?: string;
  helpKh?: string;
  placeholder?: string;
  example?: string;
  rows?: number;
  options?: { value: string; label: string; labelKh?: string }[];
}

export const txt = (name: string, label: string, def: string, o: Partial<OptSpec> = {}): OptSpec => ({
  name,
  label,
  type: "text",
  default: def,
  ...o,
});
export const area = (name: string, label: string, def: string, o: Partial<OptSpec> = {}): OptSpec => ({
  name,
  label,
  type: "textarea",
  default: def,
  example: def,
  rows: 8,
  ...o,
});
export const num = (name: string, label: string, def: number, min: number, max: number, o: Partial<OptSpec> = {}): OptSpec => ({
  name,
  label,
  type: "number",
  default: def,
  min,
  max,
  ...o,
});
export const bool = (name: string, label: string, def: boolean, help?: string): OptSpec => ({
  name,
  label,
  type: "boolean",
  default: def,
  ...(help ? { help } : {}),
});
export const sel = (name: string, label: string, def: string, choices: [string, string][], o: Partial<OptSpec> = {}): OptSpec => ({
  name,
  label,
  type: "select",
  default: def,
  options: choices.map(([value, l]) => ({ value, label: l })),
  ...o,
});

export const MODULE_LABELS: Record<string, string> = {
  brotli: "Module: Brotli (ngx_brotli)",
  headers_more: "Module: headers-more",
  njs: "Module: njs (JavaScript)",
  http_geoip: "Module: GeoIP",
};

/** The version / edition / module options every generator shares. */
export function targetOptions(modules: string[] = []): OptSpec[] {
  return [
    sel(
      "nginxVersion",
      "Nginx version",
      DEFAULT_VERSION,
      NGINX_VERSIONS.map((v) => [v, v === "1.28" ? "1.28 (stable)" : v === "1.29" ? "1.29 (mainline)" : v]) as [string, string][],
      {
        help: "Directives newer than this version are left out and listed in the notes.",
      },
    ),
    sel("edition", "Edition", "oss", [
      ["oss", "Open Source"],
      ["plus", "NGINX Plus"],
    ]),
    ...modules.map((m) => bool(`mod_${m}`, MODULE_LABELS[m] ?? `Module: ${m}`, false, "Tick when the module is compiled into your nginx.")),
  ];
}

export const OUTPUT_OPT = sel("output", "Output", "conf", [
  ["conf", "conf.d file (include inside http)"],
  ["full", "Complete nginx.conf"],
]);

export interface ToolCtx {
  o: Opts;
  t: Target;
  g: Gen;
  def: ToolDef;
}

export interface ToolDef {
  slug: string;
  name: string;
  group: string;
  options: OptSpec[];
  examples?: { label: string; options: Record<string, unknown> }[];
  /** Options shown first in the popover. */
  basic?: string[];
  inputLanguage?: "nginx" | "text";
  outputLanguage?: "nginx" | "text" | "json" | "markdown";
  run: (c: ToolCtx) => EngineResult | Promise<EngineResult>;
}

export const TOOLS: ToolDef[] = [];

/** Register a tool (target options are added to the end of its spec). */
export function defineTool(def: ToolDef): ToolDef {
  TOOLS.push(def);
  return def;
}

/** A tool with the standard target options appended and a conf/full switch. */
export function genTool(
  def: Omit<ToolDef, "run"> & { modules?: string[]; noOutput?: boolean; run: (c: ToolCtx) => EngineResult | Promise<EngineResult> },
): ToolDef {
  const options = [...def.options, ...(def.noOutput ? [] : [OUTPUT_OPT]), ...targetOptions(def.modules)];
  return defineTool({ ...def, options, outputLanguage: def.outputLanguage ?? "nginx" });
}

export function makeCtx(def: ToolDef, options: Record<string, unknown>): ToolCtx {
  const t = targetFromOptions(options);
  return { o: new Opts(options), t, g: new Gen(t), def };
}

// ---------------------------------------------------------------------------------------------------------------- list parsing

/** Non-empty trimmed lines, comments (# ...) removed. */
export function lines(text: string | null): string[] {
  return (text ?? "")
    .split(/\r?\n/)
    .map((l) => l.replace(/\s+#.*$/, "").trim())
    .filter((l) => l && !l.startsWith("#"));
}

export const words = (text: string | null): string[] => (text ?? "").split(/[\s,]+/).filter(Boolean);

export const fail = (message: string, code = "INVALID_OPTION"): never => {
  throw new ClientToolError(code, message);
};

/** Domain or host name check used by generators. */
export function hostOk(h: string): boolean {
  return /^(\*\.)?[A-Za-z0-9_]([A-Za-z0-9_.-]*[A-Za-z0-9])?$/.test(h) || /^_$/.test(h);
}

export function domainOpt(c: ToolCtx, name = "domain", def = "example.com"): string {
  const d = (c.o.str(name, def) ?? def).trim();
  if (!d.split(/\s+/).every(hostOk)) fail(`"${d}" is not a valid server name.`);
  return d;
}

/** Characters that would break out of a directive argument (injection into the generated config). */
export function safeArg(v: string, label: string): string {
  if (/[;{}\n\r]/.test(v)) fail(`${label} must not contain ; { } or line breaks.`);
  return v;
}

/** A value that will be written inside double quotes (header values): `;` is fine, quotes, backslashes and line breaks are not. */
export function headerValue(v: string, label: string): string {
  if (/["\\\n\r]/.test(v)) fail(`${label} must not contain double quotes, backslashes or line breaks.`);
  return v.trim();
}

export function pathOpt(c: ToolCtx, name: string, def: string): string {
  const v = safeArg((c.o.str(name, def) ?? def).trim(), name);
  if (/\s/.test(v)) fail(`${name} must not contain spaces.`);
  return v;
}

// ---------------------------------------------------------------------------------------------------------------- scaffolds

export interface ScaffoldParts {
  /** http-level directives (zones, maps, upstreams). */
  http?: (b: Block) => void;
  /** Server body (after listen/server_name). */
  server?: (b: Block) => void;
  /** Extra servers emitted after the main one (e.g. a redirect server). */
  servers?: ((b: Block) => void)[];
  domain?: string;
  tls?: {
    cert: string;
    key: string;
    profile?: TlsProfile;
    http2?: boolean;
    http3?: boolean;
    hsts?: boolean;
    ocsp?: boolean;
    redirectHttp?: boolean;
  };
  port?: number;
  defaultServer?: boolean;
  /** Skip the generic server wrapper completely. */
  noServer?: boolean;
  /** Extra top-level (main context) lines for "full" output. */
  main?: (b: Block) => void;
  logDir?: string;
}

/** Complete nginx.conf main + events sections. */
export function mainSection(g: Gen, workers = "auto", connections = 1024, extra?: (b: Block) => void): Block {
  const m = g.root();
  m.d("user", "nginx");
  m.d("worker_processes", workers);
  m.d("error_log", "/var/log/nginx/error.log", "warn");
  m.d("pid", "/var/run/nginx.pid");
  extra?.(m);
  m.sub("events", [], "ev", (e) => {
    e.d("worker_connections", connections);
  });
  return m;
}

/** Build the http part (and a server) for a generator, either as a conf.d file or as a full nginx.conf. */
export function scaffold(c: ToolCtx, p: ScaffoldParts): Node[] {
  const full = c.o.str("output", "conf") === "full";
  const h = c.g.block("h");
  p.http?.(h);
  if (!p.noServer) {
    const domain = p.domain ?? "example.com";
    const tls = p.tls;
    h.blank();
    if (tls?.redirectHttp) {
      h.sub("server", [], "s", (s) => {
        listenBlock(s, { port: 80, ipv6: true });
        s.d("server_name", ...domain.split(/\s+/));
        s.sub("location", ["/.well-known/acme-challenge/"], "l", (l) => {
          l.d("root", "/var/www/certbot");
        });
        s.sub("location", ["/"], "l", (l) => {
          l.d("return", 301, "https://$host$request_uri");
        });
      });
    }
    h.sub("server", [], "s", (s) => {
      listenBlock(s, {
        port: p.port ?? (tls ? 443 : 80),
        ssl: Boolean(tls),
        http2: tls?.http2,
        http3: tls?.http3,
        ipv6: true,
        reuseport: tls?.http3,
        defaultServer: p.defaultServer,
      });
      s.d("server_name", ...domain.split(/\s+/));
      if (tls) {
        tlsBlock(s, {
          cert: tls.cert,
          key: tls.key,
          profile: tls.profile,
          ocsp: tls.ocsp,
          trustedCert: tls.cert.replace(/[^/]*$/, "chain.pem"),
          resolver: "1.1.1.1 8.8.8.8",
        });
        if (tls.hsts) s.d("add_header", "Strict-Transport-Security", '"max-age=63072000; includeSubDomains"', "always");
      }
      p.server?.(s);
    });
    for (const extra of p.servers ?? []) extra(h);
  }
  if (!full) return h.nodes;
  const m = mainSection(c.g, "auto", 1024, p.main);
  m.sub("http", [], "h", (http) => {
    http.d("include", "/etc/nginx/mime.types");
    http.d("default_type", "application/octet-stream");
    if (!h.find("sendfile")) http.d("sendfile", "on");
    if (!h.find("keepalive_timeout")) http.d("keepalive_timeout", 65);
    http.push(h.nodes);
  });
  return m.nodes;
}

/** Read the shared TLS options (domain, cert paths, profile) used by tools that offer HTTPS. */
export const TLS_OPTIONS: OptSpec[] = [
  bool("tls", "Enable HTTPS", false),
  txt("certPath", "Certificate path", "/etc/letsencrypt/live/example.com/fullchain.pem"),
  txt("keyPath", "Private key path", "/etc/letsencrypt/live/example.com/privkey.pem"),
  sel("tlsProfile", "TLS profile", "intermediate", [
    ["modern", "Modern (TLS 1.3 only)"],
    ["intermediate", "Intermediate (TLS 1.2 + 1.3)"],
    ["old", "Old (TLS 1.0 and up, legacy clients)"],
  ]),
  bool("http2", "HTTP/2", true),
  bool("http3", "HTTP/3 (QUIC)", false),
  bool("hsts", "HSTS header", true),
  bool("redirectHttp", "Redirect HTTP to HTTPS", true),
];

export function tlsFromOptions(c: ToolCtx): ScaffoldParts["tls"] | undefined {
  if (!c.o.bool("tls")) return undefined;
  return {
    cert: pathOpt(c, "certPath", "/etc/letsencrypt/live/example.com/fullchain.pem"),
    key: pathOpt(c, "keyPath", "/etc/letsencrypt/live/example.com/privkey.pem"),
    profile: c.o.choice("tlsProfile", ["modern", "intermediate", "old"] as const, "intermediate"),
    http2: c.o.bool("http2", true),
    http3: c.o.bool("http3", false),
    hsts: c.o.bool("hsts", true),
    redirectHttp: c.o.bool("redirectHttp", true),
  };
}

// ---------------------------------------------------------------------------------------------------------------- emitters

export interface BundleFile {
  path: string;
  content: string;
  lang: "nginx" | "yaml" | "dockerfile" | "shell" | "text" | "json" | "markdown";
}

export interface EmitMeta {
  valid: boolean;
  errors: number;
  warnings: number;
  omitted: number;
  nginxVersion: string;
  edition: string;
  lines: number;
}

function header(c: ToolCtx, extra: string[] = []): string {
  const ed = c.t.edition === "plus" ? "NGINX Plus" : khActive() ? "ប្រភពបើកចំហ" : "Open Source";
  const lines = [
    `# ${c.def.name} - nginx ${c.t.nginxVersion} (${ed})`,
    khActive() ? "# បង្កើតដោយ Learning Mode។ ត្រូវសាកល្បងជានិច្ចដោយប្រើ nginx -t" : "# Generated by Learning Mode. Always test with: nginx -t",
    ...extra,
  ];
  for (const n of c.g.notes) lines.push(khActive() ? `# ចំណាំ: ${khs(n.message)}` : `# NOTE: ${n.message}`);
  return lines.join("\n") + "\n\n";
}

/** Render nodes to a config file, validate it with our own validator and return the text plus a report in `meta`. */
export function emitConfig(c: ToolCtx, nodes: Node[], filename = "nginx.conf", extraHeader: string[] = []): TextOut {
  const body = printNodesToString(nodes, { separateBlocks: true, indent: 4 });
  const text = header(c, extraHeader) + body;
  return withReport(c, text, filename, [{ path: filename, content: text, lang: "nginx" }]);
}

function withReport(c: ToolCtx, text: string, filename: string, files: BundleFile[]): TextOut {
  let errors = 0;
  let warnings = 0;
  const issues: Issue[] = [];
  for (const f of files) {
    if (f.lang !== "nginx") continue;
    const r = validate(f.content, { target: c.t });
    errors += r.errors;
    warnings += r.warnings;
    issues.push(
      ...r.issues
        .filter((i) => i.severity !== "info")
        .map((i) => ({ ...i, message: files.length > 1 ? `${f.path}: ${i.message}` : i.message })),
    );
  }
  const notes: Note[] = c.g.notes;
  const meta: Record<string, unknown> = {
    valid: errors === 0,
    errors,
    warnings,
    omitted: notes.filter((n) => n.reason !== "info").length,
    nginxVersion: c.t.nginxVersion,
    edition: c.t.edition === "plus" ? "Plus" : khActive() ? "ប្រភពបើកចំហ" : "Open Source",
    lines: text.split("\n").length - 1,
    notes,
    issues,
    files,
  };
  return new TextOut(text, filename, "text/plain", meta);
}

/** Several files (config, Dockerfile, compose, shell) in one result; nginx files are validated. */
export function emitBundle(c: ToolCtx, files: BundleFile[], filename = "bundle.txt"): TextOut {
  const withHeader = files.map((f) => (f.lang === "nginx" && !f.content.startsWith("# ") ? { ...f, content: header(c) + f.content } : f));
  const sep = (f: BundleFile) => `# ===== ${f.path} =====\n`;
  const text = withHeader.map((f) => sep(f) + f.content.replace(/\n*$/, "\n")).join("\n");
  return withReport(c, text, filename, withHeader);
}

export const nodesToText = (nodes: Node[]) => printNodesToString(nodes, { separateBlocks: true });

/** Make a Block's nodes into a standalone directive. */
export const dir = mkDirective;

/** Number option that tolerates empty input. */
export function intOpt(c: ToolCtx, name: string, def: number, lo: number, hi: number): number {
  return c.o.int(name, def, lo, hi) ?? def;
}
