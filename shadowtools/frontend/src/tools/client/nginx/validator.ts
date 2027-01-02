/* Validates nginx configuration: syntax, unknown directive, wrong context, argument count and type, duplicates,
 * missing references, and compatibility with a version / edition / module target. Every issue carries a code,
 * severity, position, an explanation and a recommended fix. */
import { CTX_LABEL, directiveFor, lookupDirective, unavailableReason, type ArgType, type Ctx, type DirectiveDef } from "./directives";
import { parse, type Arg, type DirectiveNode, type Node, type ParseCode } from "./parser";
import { DEFAULT_TARGET, OPTIONAL_MODULES, cmpVersion, type Target } from "./target";

export type Severity = "error" | "warning" | "info";

export interface Issue {
  code: string;
  severity: Severity;
  message: string;
  line: number;
  col: number;
  directive?: string;
  explanation: string;
  fix: string;
}

export interface ValidationResult {
  issues: Issue[];
  errors: number;
  warnings: number;
  infos: number;
  /** The context the top level was checked in (a pasted `server` block is a fragment of `http`). */
  context: Ctx;
  nodes: Node[];
  ok: boolean;
}

/** Issue catalogue: what each code means and the usual fix (reused by the docs). */
export const ISSUE_CATALOG: Record<string, { title: string; explanation: string; fix: string }> = {
  NGX001: {
    title: "Missing semicolon",
    explanation:
      "Every simple directive must end with a semicolon. nginx reads on until it finds one and then fails with a confusing message.",
    fix: "Add ; at the end of the directive.",
  },
  NGX002: {
    title: "Unexpected closing brace",
    explanation: "A } closes a block that was never opened, usually because of an extra brace or a missing {.",
    fix: "Remove the extra } or add the missing opening block.",
  },
  NGX003: {
    title: "Unclosed block",
    explanation: "A block was opened with { but the file ends before its closing }.",
    fix: "Add the missing } at the end of the block.",
  },
  NGX004: {
    title: "Unterminated string",
    explanation: "A quoted value starts with a quote but never ends, so everything after it is swallowed.",
    fix: "Close the string with the same quote character.",
  },
  NGX005: {
    title: "Empty statement",
    explanation: "A stray ; or { has no directive in front of it.",
    fix: "Remove the stray character or add the directive name.",
  },
  NGX101: {
    title: "Unknown directive",
    explanation: "The directive is not in the nginx directive database. It may be a typo or come from a third-party module.",
    fix: "Check the spelling in the nginx documentation, or make sure the module that provides it is installed.",
  },
  NGX102: {
    title: "Directive not allowed here",
    explanation:
      "Each directive is valid only in certain contexts (main, http, server, location...). nginx -t fails with 'directive is not allowed here'.",
    fix: "Move the directive to one of the allowed contexts.",
  },
  NGX103: {
    title: "Wrong number of arguments",
    explanation: "The directive was given fewer or more arguments than it accepts. nginx reports 'invalid number of arguments'.",
    fix: "Use the argument count shown in the directive reference.",
  },
  NGX104: {
    title: "Invalid argument",
    explanation: "An argument does not have the expected form (on/off, number, size such as 10m, time such as 30s, or a fixed keyword).",
    fix: "Use a value of the expected type.",
  },
  NGX105: {
    title: "Duplicate directive",
    explanation: "This directive may appear only once per block; nginx fails with 'is duplicate'.",
    fix: "Keep one copy of the directive, or merge the values.",
  },
  NGX106: {
    title: "Requires a newer nginx",
    explanation: "The directive was added in a later version than the target, so the target nginx reports 'unknown directive'.",
    fix: "Upgrade nginx, pick the older equivalent, or remove the directive.",
  },
  NGX107: {
    title: "Deprecated or removed",
    explanation: "The directive or parameter is deprecated (still works, warns) or removed (nginx refuses to start) in the target version.",
    fix: "Use the recommended replacement.",
  },
  NGX108: {
    title: "Module not available",
    explanation: "The directive comes from a module that is not part of a default nginx build.",
    fix: "Install or compile the module (and load_module if dynamic), or remove the directive.",
  },
  NGX109: {
    title: "NGINX Plus only",
    explanation: "The directive exists only in the commercial NGINX Plus edition.",
    fix: "Use NGINX Plus, or use the Open Source alternative.",
  },
  NGX110: {
    title: "Block mismatch",
    explanation: "A block directive was written like a simple directive (no { }), or a simple directive was given a block.",
    fix: "Add the { } block, or end the directive with a semicolon.",
  },
  NGX111: {
    title: "Invalid if condition",
    explanation: "The condition of if must be wrapped in parentheses, for example if ($host = example.com) { ... }.",
    fix: "Write the condition in ( ).",
  },
  NGX112: {
    title: "Invalid regular expression",
    explanation: "The pattern cannot be compiled. nginx -t fails with 'pcre_compile() failed'.",
    fix: "Fix the pattern; quote it when it contains { } or ;.",
  },
  NGX113: {
    title: "Invalid location modifier",
    explanation: "A location with two arguments needs one of =, ~, ~*, ^~ (or @name for named locations) first.",
    fix: "Use a valid modifier.",
  },
  NGX201: {
    title: "Unknown zone",
    explanation: "A limit or cache zone is used but never defined, so nginx fails with 'zero size shared memory zone' or 'unknown zone'.",
    fix: "Define the zone with limit_req_zone / limit_conn_zone / proxy_cache_path (keys_zone=) in the http block.",
  },
  NGX202: {
    title: "proxy_pass URI not allowed",
    explanation: "proxy_pass cannot contain a URI part inside a regex location, an if block or limit_except.",
    fix: "Remove the URI from proxy_pass, or use a prefix location with rewrite ... break.",
  },
  NGX203: {
    title: "Unknown upstream",
    explanation: "proxy_pass names a host that is not a defined upstream. If it is a DNS name it must resolve when nginx starts.",
    fix: "Define the upstream block, or use a resolvable host name or IP.",
  },
  NGX204: {
    title: "Duplicate default_server",
    explanation: "Two servers claim default_server for the same address and port.",
    fix: "Keep default_server on one server only.",
  },
  NGX205: {
    title: "Missing TLS certificate",
    explanation: "A server listens with ssl but no ssl_certificate / ssl_certificate_key applies to it.",
    fix: "Add ssl_certificate and ssl_certificate_key (or ssl_reject_handshake on).",
  },
  NGX206: {
    title: "Conflicting server name",
    explanation: "The same server_name is used by more than one server on the same listen address, so only the first is used.",
    fix: "Give each server a unique name.",
  },
  NGX207: {
    title: "Missing keys_zone",
    explanation: "proxy_cache_path and similar directives need a keys_zone=name:size parameter.",
    fix: "Add keys_zone=name:10m.",
  },
  NGX208: {
    title: "backup not supported",
    explanation: "ip_hash and hash cannot use backup servers; nginx fails with 'balancing method does not support parameter backup'.",
    fix: "Remove backup, or use round robin / least_conn for failover.",
  },
  NGX209: {
    title: "Unknown variable",
    explanation:
      "The variable is not a built-in nginx variable and is not defined by map, geo, set, split_clients or auth_request_set in this file. nginx -t fails with 'unknown variable' unless a module defines it.",
    fix: "Define it with map or set, or fix the spelling.",
  },
  NGX900: {
    title: "Fragment",
    explanation: "The text is not a full nginx.conf, so it was checked as a part of one.",
    fix: "None needed. Paste the full file for the most complete check.",
  },
};

const OPTIONAL: readonly string[] = OPTIONAL_MODULES;

const TIME_RE = /^\d+(?:ms|s|m|h|d|w|M|y)?(?:\d+(?:ms|s|m|h|d|w|M|y))*$/;
const SIZE_RE = /^\d+[kKmMgG]?$/;

function argProblem(type: ArgType, a: Arg): string | null {
  const v = a.value;
  if (v.includes("$")) return null;
  if (type === "any") return null;
  if (type === "onoff") return v === "on" || v === "off" ? null : "must be on or off";
  if (type === "num") return /^\d+$/.test(v) ? null : "must be a number";
  if (type === "size") return SIZE_RE.test(v) ? null : "must be a size such as 512, 64k, 10m or 1g";
  if (type === "time") return TIME_RE.test(v) ? null : "must be a time such as 500ms, 30s, 5m or 1h";
  if (type.startsWith("enum:")) {
    const allowed = type.slice(5).split("|");
    return allowed.includes(v) ? null : `must be one of: ${allowed.join(", ")}`;
  }
  return null;
}

/** Contexts whose children are free-form (map entries, geo ranges, types, split_clients). */
const FREE_BLOCKS = new Set(["map", "geo", "split_clients", "types", "charset_map", "match"]);

function childCtx(node: DirectiveNode, ctx: Ctx | "free"): Ctx | "free" {
  switch (node.name) {
    case "http":
      return "h";
    case "events":
      return "ev";
    case "stream":
      return "st";
    case "server":
      return ctx === "st" ? "ss" : "s";
    case "location":
      return "l";
    case "limit_except":
      return "x";
    case "upstream":
      return ctx === "st" ? "su" : "u";
    case "if":
      return ctx === "l" || ctx === "il" ? "il" : "i";
    default:
      return FREE_BLOCKS.has(node.name) ? "free" : "free";
  }
}

const LISTEN_PARAMS = new Set([
  "ssl",
  "http2",
  "quic",
  "default_server",
  "reuseport",
  "proxy_protocol",
  "so_keepalive",
  "deferred",
  "bind",
  "ipv6only",
  "udp",
  "fastopen",
  "backlog",
  "rcvbuf",
  "sndbuf",
  "setfib",
  "accept_filter",
]);

interface State {
  issues: Issue[];
  target: Target;
  limitReqZones: Set<string>;
  limitConnZones: Set<string>;
  cacheZones: Set<string>;
  upstreams: Set<string>;
  zoneUses: { kind: "req" | "conn" | "cache"; name: string; node: DirectiveNode; arg: Arg }[];
  proxyUses: { host: string; node: DirectiveNode }[];
  defaultServers: Map<string, DirectiveNode>;
  serverNames: Map<string, DirectiveNode>;
  declaredVars: Set<string>;
  varUses: { name: string; at: { line: number; col: number }; directive: string }[];
}

function add(
  st: State,
  code: string,
  severity: Severity,
  message: string,
  at: { line: number; col: number },
  directive?: string,
  fix?: string,
): void {
  const cat = ISSUE_CATALOG[code];
  st.issues.push({
    code,
    severity,
    message,
    line: at.line,
    col: at.col,
    ...(directive ? { directive } : {}),
    explanation: cat?.explanation ?? "",
    fix: fix ?? cat?.fix ?? "",
  });
}

function checkArgs(st: State, n: DirectiveNode, d: DirectiveDef): void {
  const count = n.args.length;
  if (count < d.args.min || count > d.args.max) {
    const exp =
      d.args.max === Infinity ? `at least ${d.args.min}` : d.args.min === d.args.max ? `${d.args.min}` : `${d.args.min} to ${d.args.max}`;
    add(st, "NGX103", "error", `"${n.name}" takes ${exp} argument(s) but got ${count}.`, n, n.name);
    return;
  }
  d.args.types.forEach((t, i) => {
    const a = n.args[i];
    if (!a || t === "any") return;
    const problem = argProblem(t, a);
    if (problem) add(st, "NGX104", "error", `Argument "${a.value}" of "${n.name}" ${problem}.`, a, n.name);
  });
  // Open-ended directives repeat their last declared type.
  if (d.args.max === Infinity && d.args.types.length) {
    const t = d.args.types[d.args.types.length - 1];
    for (let i = d.args.types.length; i < n.args.length; i++) {
      const problem = argProblem(t, n.args[i]);
      if (problem) add(st, "NGX104", "error", `Argument "${n.args[i].value}" of "${n.name}" ${problem}.`, n.args[i], n.name);
    }
  }
}

function checkAvailability(st: State, n: DirectiveNode, d: DirectiveDef): void {
  const why = unavailableReason(d, st.target, OPTIONAL);
  const v = st.target.nginxVersion;
  if (why === "version") add(st, "NGX106", "error", `"${n.name}" needs nginx ${d.since} or newer (target ${v}).`, n, n.name);
  else if (why === "removed") add(st, "NGX107", "error", `"${n.name}" was removed in nginx ${d.removed} (target ${v}).`, n, n.name);
  else if (why === "module")
    add(st, "NGX108", "error", `"${n.name}" needs the ${d.module} module, which is not selected for this target.`, n, n.name);
  else if (why === "plus") add(st, "NGX109", "error", `"${n.name}" is available only in NGINX Plus.`, n, n.name);
  else if (d.deprecated && cmpVersion(v, d.deprecated) >= 0)
    add(st, "NGX107", "warning", `"${n.name}" is deprecated since nginx ${d.deprecated}: ${d.description}.`, n, n.name);
}

function specialChecks(st: State, n: DirectiveNode, ctx: Ctx | "free", parents: DirectiveNode[]): void {
  const v = st.target.nginxVersion;
  const a = n.args;
  switch (n.name) {
    case "if": {
      const first = a[0]?.raw ?? "";
      const last = a[a.length - 1]?.raw ?? "";
      if (!first.startsWith("(") || !last.endsWith(")"))
        add(st, "NGX111", "error", "The condition of if must be wrapped in parentheses.", n, "if");
      break;
    }
    case "location": {
      if (a.length === 2 && !["=", "~", "~*", "^~"].includes(a[0].value))
        add(st, "NGX113", "error", `"${a[0].value}" is not a location modifier (use =, ~, ~* or ^~).`, a[0], "location");
      const regex = a.length === 2 && (a[0].value === "~" || a[0].value === "~*");
      const pattern = a[a.length - 1]?.value;
      if (regex && pattern) checkRegex(st, pattern, a[a.length - 1], "location");
      break;
    }
    case "rewrite":
      if (a[0]) checkRegex(st, a[0].value, a[0], "rewrite");
      break;
    case "listen": {
      const params = a.slice(1).map((x) => x.value.split("=")[0]);
      for (const p of params) {
        if (!LISTEN_PARAMS.has(p)) add(st, "NGX104", "warning", `Unknown listen parameter "${p}".`, a[0] ?? n, "listen");
      }
      if (ctx === "s" && params.includes("http2") && cmpVersion(v, "1.25.1") >= 0)
        add(
          st,
          "NGX107",
          "warning",
          'The "http2" parameter of listen is deprecated since nginx 1.25.1; use the "http2 on;" directive.',
          n,
          "listen",
          "Remove http2 from listen and add http2 on; to the server.",
        );
      if (params.includes("quic")) {
        if (cmpVersion(v, "1.25.0") < 0) add(st, "NGX106", "error", "listen ... quic needs nginx 1.25.0 or newer.", n, "listen");
        if (!params.includes("reuseport") && ctx === "s")
          add(st, "NGX104", "info", 'Add "reuseport" to the first quic listen so QUIC packets reach the right worker.', n, "listen");
      }
      if (params.includes("default_server") && ctx === "s") {
        const key = (a[0]?.value ?? "80")
          .replace(/^\*:/, "")
          .replace(/^0\.0\.0\.0:/, "")
          .replace(/^\[::\]:/, "");
        const keyed = `${params.includes("quic") ? "udp" : "tcp"}:${/^\d+$/.test(key) ? key : key}`;
        const prev = st.defaultServers.get(keyed);
        if (prev && prev !== parents[parents.length - 1])
          add(st, "NGX204", "error", `Another server is already default_server for ${key}.`, n, "listen");
        else st.defaultServers.set(keyed, parents[parents.length - 1]);
      }
      break;
    }
    case "proxy_pass": {
      const target = a[0]?.value ?? "";
      if (ctx === "ss" || ctx === "su") break;
      const m = /^(https?):\/\/([^/\s]+)(\/.*)?$/.exec(target);
      if (m) {
        const parent = parents[parents.length - 1];
        const inRegex =
          parent?.name === "location" && parent.args.length === 2 && (parent.args[0].value === "~" || parent.args[0].value === "~*");
        const hasUri = m[3] !== undefined || /^https?:\/\/[^/]+$/.test(target) === false;
        if ((inRegex || ctx === "i" || ctx === "x") && hasUri && !m[2].includes("$") && m[3] !== undefined)
          add(st, "NGX202", "error", `proxy_pass "${target}" must not contain a URI here.`, a[0], "proxy_pass");
        if (!m[2].includes("$") && !/[.:[]/.test(m[2])) st.proxyUses.push({ host: m[2], node: n });
      } else if (target && !target.startsWith("$") && !target.startsWith("unix:") && !/^https?:/.test(target)) {
        add(st, "NGX104", "error", `proxy_pass must start with http:// or https:// (got "${target}").`, a[0], "proxy_pass");
      }
      break;
    }
    case "limit_req":
    case "limit_conn": {
      const kind = n.name === "limit_req" ? "req" : "conn";
      const za = kind === "req" ? a.find((x) => x.value.startsWith("zone=")) : a[0];
      if (za) st.zoneUses.push({ kind, name: za.value.replace(/^zone=/, "").split(":")[0], node: n, arg: za });
      break;
    }
    case "limit_req_zone":
    case "limit_conn_zone": {
      const za = a.find((x) => x.value.startsWith("zone="));
      if (za) (n.name === "limit_req_zone" ? st.limitReqZones : st.limitConnZones).add(za.value.slice(5).split(":")[0]);
      else add(st, "NGX207", "error", `${n.name} needs a zone=name:size parameter.`, n, n.name, "Add zone=name:10m.");
      break;
    }
    case "proxy_cache_path":
    case "fastcgi_cache_path":
    case "uwsgi_cache_path":
    case "scgi_cache_path": {
      const kz = a.find((x) => x.value.startsWith("keys_zone="));
      if (kz) st.cacheZones.add(kz.value.slice(10).split(":")[0]);
      else add(st, "NGX207", "error", `${n.name} needs keys_zone=name:size.`, n, n.name);
      break;
    }
    case "proxy_cache":
    case "fastcgi_cache":
      if (a[0] && a[0].value !== "off" && !a[0].value.includes("$"))
        st.zoneUses.push({ kind: "cache", name: a[0].value, node: n, arg: a[0] });
      break;
    case "upstream": {
      if (a[0]) st.upstreams.add(a[0].value);
      const sticky = n.block?.find((c) => c.type === "directive" && (c.name === "ip_hash" || c.name === "hash"));
      if (sticky && sticky.type === "directive") {
        for (const sv of n.block ?? []) {
          if (sv.type !== "directive" || sv.name !== "server") continue;
          const bk = sv.args.find((x) => x.value === "backup");
          if (bk) add(st, "NGX208", "error", `"backup" cannot be combined with ${sticky.name}.`, bk, "server");
        }
      }
      break;
    }
    case "server_name": {
      if (ctx === "s") {
        const listen = parents[parents.length - 1]?.block?.find((x): x is DirectiveNode => x.type === "directive" && x.name === "listen");
        const lk = (listen?.args[0]?.value ?? "80").replace(/^\*:/, "");
        for (const nm of a) {
          if (nm.value === "_" || nm.value === '""') continue;
          const key = `${lk}|${nm.value}`;
          const prev = st.serverNames.get(key);
          if (prev && prev !== n)
            add(st, "NGX206", "warning", `server_name "${nm.value}" is already used by another server on ${lk}.`, nm, "server_name");
          else st.serverNames.set(key, n);
        }
      }
      break;
    }
    case "return": {
      const first = a[0]?.value ?? "";
      if (/^\d+$/.test(first) && (Number(first) < 100 || Number(first) > 999))
        add(st, "NGX104", "error", `"${first}" is not a valid HTTP status code.`, a[0], "return");
      break;
    }
    case "add_header":
    case "add_trailer":
      if (a[2] && a[2].value !== "always") add(st, "NGX104", "error", `The third argument of ${n.name} must be "always".`, a[2], n.name);
      break;
    case "ssl_protocols": {
      const known = new Set(["SSLv2", "SSLv3", "TLSv1", "TLSv1.1", "TLSv1.2", "TLSv1.3"]);
      for (const p of a)
        if (!known.has(p.value)) add(st, "NGX104", "error", `"${p.value}" is not a TLS protocol name.`, p, "ssl_protocols");
      break;
    }
    case "server": {
      if (ctx === "u" || ctx === "su") {
        const params = a.slice(1);
        for (const p of params) {
          const key = p.value.split("=")[0];
          if (
            ![
              "weight",
              "max_fails",
              "fail_timeout",
              "backup",
              "down",
              "max_conns",
              "resolve",
              "route",
              "service",
              "slow_start",
              "drain",
            ].includes(key)
          )
            add(st, "NGX104", "warning", `Unknown server parameter "${key}".`, p, "server");
        }
      }
      break;
    }
    default:
  }
}

function checkRegex(st: State, pattern: string, at: { line: number; col: number }, dir: string): void {
  // PCRE-only syntax cannot be judged with the JavaScript engine, so only plain patterns are compiled.
  if (/\(\?[imsx]*[-:)>]|\(\?[|>]|\\[AZzGK]|\*\+|\+\+|\?\+|\\p\{|\[\[:/.test(pattern)) return;
  try {
    new RegExp(pattern.replace(/\(\?P?<([A-Za-z_]\w*)>/g, "(?<$1>"));
  } catch (e) {
    add(st, "NGX112", "warning", `The pattern "${pattern}" in ${dir} may not compile: ${(e as Error).message}.`, at, dir);
  }
}

function inheritedHas(chain: DirectiveNode[], name: string): boolean {
  return chain.some((p) => p.block?.some((c) => c.type === "directive" && c.name === name));
}

function walkNodes(st: State, nodes: Node[], ctx: Ctx | "free", parents: DirectiveNode[]): void {
  const seen = new Map<string, DirectiveNode>();
  for (const n of nodes) {
    if (n.type !== "directive") continue;
    const defs = lookupDirective(n.name);
    if (ctx === "free") {
      // Free-form contexts (map, geo, types, ...): entries are `key value;`; only nested blocks and include are analysed.
      if (n.block) walkNodes(st, n.block, "free", [...parents, n]);
      continue;
    }
    // Without its ";" a directive takes the next line's directive as more arguments, which nginx -t refuses.
    const swallowed = n.args.findIndex(
      (x, i) => !x.quote && x.line > (i ? n.args[i - 1].line : n.line) && directiveFor(x.value, ctx) !== undefined,
    );
    if (swallowed >= 0) {
      const before = n.args.slice(0, swallowed);
      const text = [n.name, ...before.map((x) => x.raw)].join(" ");
      add(st, "NGX001", "error", `Missing ";" after "${text}".`, before[before.length - 1] ?? n, n.name);
      if (n.block) walkNodes(st, n.block, "free", [...parents, n]);
      continue;
    }
    if (defs.length === 0) {
      add(st, "NGX101", "warning", `Unknown directive "${n.name}".`, n, n.name);
      if (n.block) walkNodes(st, n.block, "free", [...parents, n]);
      continue;
    }
    const d = directiveFor(n.name, ctx);
    if (!d) {
      const allowed = defs.flatMap((x) => x.contexts.filter((c) => c !== "i" && c !== "il").map((c) => CTX_LABEL[c]));
      add(
        st,
        "NGX102",
        "error",
        `"${n.name}" is not allowed in the ${CTX_LABEL[ctx]} context (allowed in: ${[...new Set(allowed)].join(", ")}).`,
        n,
        n.name,
      );
      if (n.block) walkNodes(st, n.block, childCtx(n, ctx), [...parents, n]);
      continue;
    }
    if (d.block !== Boolean(n.block)) {
      add(
        st,
        "NGX110",
        "error",
        d.block ? `"${n.name}" must be followed by a { } block.` : `"${n.name}" is a simple directive and cannot have a { } block.`,
        n,
        n.name,
      );
    }
    checkArgs(st, n, d);
    checkAvailability(st, n, d);
    if (!d.repeatable && (!d.block || ["http", "events", "stream"].includes(n.name))) {
      const key = n.name;
      if (seen.has(key))
        add(st, "NGX105", "error", `"${n.name}" is duplicate in this block (first at line ${seen.get(key)!.line}).`, n, n.name);
      else seen.set(key, n);
    }
    specialChecks(st, n, ctx, parents);
    collectVariables(st, n);
    if (n.block) {
      const child = childCtx(n, ctx);
      walkNodes(st, n.block, child, [...parents, n]);
      if (n.name === "server" && child === "s") checkServerTls(st, n, parents);
    }
  }
}

const BUILTIN_VAR =
  /^(?:\d+|args|arg_.+|binary_remote_addr|body_bytes_sent|bytes_received|bytes_sent|connection|connection_requests|connection_time|content_length|content_type|cookie_.+|document_root|document_uri|fastcgi_path_info|fastcgi_script_name|geoip2?_.+|gzip_ratio|host|hostname|http_.+|https|invalid_referer|is_args|limit_rate|limit_req_status|limit_conn_status|msec|msie|modern_browser|ancient_browser|nginx_version|pid|pipe|protocol|proxy_add_x_forwarded_for|proxy_host|proxy_port|proxy_protocol_.+|query_string|realip_remote_addr|realip_remote_port|realpath_root|remote_addr|remote_port|remote_user|request|request_body|request_body_file|request_completion|request_filename|request_id|request_length|request_method|request_time|request_uri|scheme|secure_link.*|sent_http_.+|sent_trailer_.+|server_addr|server_name|server_port|server_protocol|session_time|slice_range|ssl_.+|status|tcpinfo_.+|time_iso8601|time_local|upstream_.+|uri|uid_.+|variable_.+|js_.+|http2|http3|quic)$/;

/** Record variables declared (map, geo, set, ...) and variables used in arguments. */
function collectVariables(st: State, n: DirectiveNode): void {
  const declare = (a?: { value: string }) => {
    if (a?.value.startsWith("$")) st.declaredVars.add(a.value.slice(1));
  };
  const declares = ["map", "geo", "split_clients", "set", "auth_request_set", "js_set"].includes(n.name);
  if (n.name === "map" || n.name === "geo") {
    declare(n.args[n.args.length - 1]);
    if (n.name === "geo" && n.args.length === 1) declare(n.args[0]);
  } else if (n.name === "split_clients") declare(n.args[1]);
  else if (n.name === "set" || n.name === "auth_request_set" || n.name === "js_set") declare(n.args[0]);
  for (const [i, a] of n.args.entries()) {
    if (a.quote === "'" && !["log_format", "return", "add_header"].includes(n.name)) continue;
    if (declares && ((n.name === "map" && i === n.args.length - 1) || (n.name !== "map" && i === (n.name === "split_clients" ? 1 : 0))))
      continue;
    for (const m of a.value.matchAll(/\$(?:\{([A-Za-z_]\w*)\}|([A-Za-z_]\w*))/g)) {
      st.varUses.push({ name: m[1] ?? m[2], at: a, directive: n.name });
    }
    for (const m of a.value.matchAll(/\(\?P?<([A-Za-z_]\w*)>/g)) st.declaredVars.add(m[1]);
  }
}

function checkServerTls(st: State, server: DirectiveNode, parents: DirectiveNode[]): void {
  const hasSsl = server.block?.some((c) => c.type === "directive" && c.name === "listen" && c.args.some((a) => a.value === "ssl"));
  if (!hasSsl) return;
  const chain = [...parents, server];
  const reject = (server.block ?? []).some((c) => c.type === "directive" && c.name === "ssl_reject_handshake" && c.args[0]?.value === "on");
  if (reject) return;
  if (!inheritedHas(chain, "ssl_certificate") || !inheritedHas(chain, "ssl_certificate_key"))
    add(st, "NGX205", "error", 'The server listens with "ssl" but has no ssl_certificate and ssl_certificate_key.', server, "listen");
}

const ORDER: Ctx[] = ["m", "h", "s", "l", "st", "ss", "u", "ev", "x"];

/** Pick the context a pasted fragment belongs to (a lone server or location block is valid inside http). */
function detectContext(nodes: Node[]): Ctx {
  const top = nodes.filter((n): n is DirectiveNode => n.type === "directive" && n.name !== "include");
  if (top.length === 0) return "m";
  for (const c of ORDER) if (top.every((n) => directiveFor(n.name, c) || lookupDirective(n.name).length === 0)) return c;
  return "m";
}

export interface ValidateOptions {
  target?: Target;
  /** Force the top-level context instead of detecting it. */
  context?: Ctx;
}

/** Validate configuration text for a target. */
export function validate(src: string, options: ValidateOptions = {}): ValidationResult {
  const target = options.target ?? DEFAULT_TARGET;
  const { nodes, issues: parseIssues } = parse(src);
  const st: State = {
    issues: [],
    target,
    limitReqZones: new Set(),
    limitConnZones: new Set(),
    cacheZones: new Set(),
    upstreams: new Set(),
    zoneUses: [],
    proxyUses: [],
    defaultServers: new Map(),
    serverNames: new Map(),
    declaredVars: new Set(),
    varUses: [],
  };
  for (const p of parseIssues) add(st, p.code as ParseCode, "error", p.message, p);
  const ctx = options.context ?? detectContext(nodes);
  if (ctx !== "m" && !options.context)
    add(st, "NGX900", "info", `Checked as a fragment inside the ${CTX_LABEL[ctx]} context.`, { line: 1, col: 1 });
  walkNodes(st, nodes, ctx, []);
  for (const u of st.zoneUses) {
    const pool = u.kind === "req" ? st.limitReqZones : u.kind === "conn" ? st.limitConnZones : st.cacheZones;
    if (pool.size > 0 || ctx === "m" || ctx === "h") {
      if (!pool.has(u.name))
        add(
          st,
          "NGX201",
          ctx === "m" || ctx === "h" ? "error" : "warning",
          `Zone "${u.name}" is used by ${u.node.name} but never defined.`,
          u.arg,
          u.node.name,
        );
    }
  }
  for (const u of st.varUses) {
    if (!BUILTIN_VAR.test(u.name) && !st.declaredVars.has(u.name))
      add(st, "NGX209", "warning", `Variable $${u.name} is not built in and is not defined in this config.`, u.at, u.directive);
  }
  for (const u of st.proxyUses) {
    if (!st.upstreams.has(u.host) && (ctx === "m" || ctx === "h"))
      add(st, "NGX203", "warning", `"${u.host}" is not a defined upstream; it must be a resolvable host name.`, u.node, "proxy_pass");
  }
  st.issues.sort((a, b) => a.line - b.line || a.col - b.col);
  const errors = st.issues.filter((i) => i.severity === "error").length;
  const warnings = st.issues.filter((i) => i.severity === "warning").length;
  return { issues: st.issues, errors, warnings, infos: st.issues.length - errors - warnings, context: ctx, nodes, ok: errors === 0 };
}
