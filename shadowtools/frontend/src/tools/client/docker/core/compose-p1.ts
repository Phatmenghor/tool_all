/* Compose Specification model: parse (through the YAML family's bounded parser), merge keys, normalisation of short syntaxes (ports, volumes, depends_on, environment), dependency graph and cycles, interpolation variables, key ordering and stringify. Static only: nothing is started. (part 1 of 2) */
import { documentValue, parseYaml, stringifyYaml } from "../../yaml/core";
import { fail } from "./errors";
import { checkText, isObj, str, type Json } from "./docker-common";

export type { Json };

export const TOP_KEYS = ["name", "version", "include", "services", "networks", "volumes", "configs", "secrets", "models", "x-"] as const;
export const SERVICE_KEYS = new Set(
  "annotations attach blkio_config build cap_add cap_drop cgroup cgroup_parent command configs container_name cpu_count cpu_percent cpu_period cpu_quota cpu_rt_period cpu_rt_runtime cpu_shares cpus cpuset credential_spec depends_on deploy develop device_cgroup_rules devices dns dns_opt dns_search domainname entrypoint env_file environment expose extends external_links extra_hosts gpus group_add healthcheck hostname image init ipc isolation labels label_file links logging mac_address mem_limit mem_reservation mem_swappiness memswap_limit models network_mode networks oom_kill_disable oom_score_adj pid pids_limit platform ports post_start pre_stop privileged profiles provider pull_policy read_only restart runtime scale secrets security_opt shm_size stdin_open stop_grace_period stop_signal storage_opt sysctls tmpfs tty ulimits use_api_socket user userns_mode uts volumes volumes_from working_dir".split(
    " ",
  ),
);
/** Conventional key order inside a service (the order used by the generators and the formatter). */
export const SERVICE_ORDER = [
  "image",
  "build",
  "platform",
  "pull_policy",
  "container_name",
  "hostname",
  "profiles",
  "extends",
  "command",
  "entrypoint",
  "working_dir",
  "user",
  "init",
  "environment",
  "env_file",
  "secrets",
  "configs",
  "ports",
  "expose",
  "volumes",
  "tmpfs",
  "networks",
  "network_mode",
  "extra_hosts",
  "dns",
  "depends_on",
  "links",
  "healthcheck",
  "restart",
  "stop_signal",
  "stop_grace_period",
  "deploy",
  "cpus",
  "mem_limit",
  "mem_reservation",
  "pids_limit",
  "ulimits",
  "read_only",
  "cap_drop",
  "cap_add",
  "security_opt",
  "privileged",
  "labels",
  "logging",
  "develop",
  "tty",
  "stdin_open",
];

export interface ComposeProblem {
  path: string;
  code: string;
  message: string;
}

export const MERGE_DEPTH = 32;
/** Resolves YAML merge keys (<<) the way Compose does: explicit keys win; earlier maps in a list win over later ones. */
export function applyMergeKeys(v: unknown, depth = 0): unknown {
  if (depth > MERGE_DEPTH) fail("composeTooDeep");
  if (Array.isArray(v)) return v.map((x) => applyMergeKeys(x, depth + 1));
  if (!isObj(v)) return v;
  const out: Json = {};
  const m = (v as Json)["<<"];
  if (m !== undefined) {
    const sources = (Array.isArray(m) ? m : [m]).filter(isObj).map((x) => applyMergeKeys(x, depth + 1) as Json);
    for (const s of sources.reverse()) Object.assign(out, s);
  }
  for (const [k, x] of Object.entries(v)) if (k !== "<<") out[k] = applyMergeKeys(x, depth + 1);
  return out;
}

/** Parses compose text to a plain object. Throws a translated error for invalid YAML, an empty file or a non-mapping root. */
export function parseCompose(text: string): Json {
  const src = checkText(text);
  if (src.trim() === "") fail("emptyInput", { name: "Compose file" });
  const docs = parseYaml(src);
  if (docs.length === 0) fail("emptyInput", { name: "Compose file" });
  if (docs.length > 1) fail("composeMultiDoc");
  const v = applyMergeKeys(documentValue(docs[0]));
  if (v === null || v === undefined) fail("emptyInput", { name: "Compose file" });
  if (!isObj(v)) fail("composeNotMapping");
  return v;
}

export const servicesOf = (c: Json): Record<string, Json> => {
  const s = c.services;
  const out: Record<string, Json> = {};
  if (isObj(s)) for (const [k, v] of Object.entries(s)) out[k] = isObj(v) ? v : {};
  return out;
};
export const section = (c: Json, key: string): Record<string, Json> => {
  const s = c[key];
  const out: Record<string, Json> = {};
  if (isObj(s)) for (const [k, v] of Object.entries(s)) out[k] = isObj(v) ? v : {};
  return out;
};

// ------------------------------------------------------------------------------------------------- ports
export interface PortMap {
  /** Host IP the port is bound to, empty for all interfaces. */
  hostIp: string;
  published: string;
  target: string;
  protocol: string;
  raw: string;
}
/** Short or long syntax of one `ports` entry. Ranges stay as written ("8000-8010"). */
export function parsePort(p: unknown): PortMap | null {
  if (isObj(p))
    return {
      hostIp: str(p.host_ip),
      published: str(p.published),
      target: str(p.target),
      protocol: str(p.protocol, "tcp"),
      raw: JSON.stringify(p),
    };
  if (typeof p === "number") return { hostIp: "", published: "", target: String(p), protocol: "tcp", raw: String(p) };
  if (typeof p !== "string") return null;
  let s = p.trim();
  let protocol = "tcp";
  const sl = s.lastIndexOf("/");
  if (sl >= 0 && /^(?:tcp|udp|sctp)$/i.test(s.slice(sl + 1))) {
    protocol = s.slice(sl + 1).toLowerCase();
    s = s.slice(0, sl);
  }
  let hostIp = "";
  const v6 = /^\[([0-9a-fA-F:.]+)\]:(.*)$/.exec(s);
  if (v6) {
    hostIp = v6[1];
    s = v6[2];
  }
  const parts = s.split(":");
  if (parts.length === 1) return { hostIp, published: "", target: parts[0], protocol, raw: p };
  if (parts.length === 2) return { hostIp, published: parts[0], target: parts[1], protocol, raw: p };
  if (parts.length === 3 && !v6) return { hostIp: parts[0], published: parts[1], target: parts[2], protocol, raw: p };
  return null;
}
/** Expands "8000-8002" into numbers (at most 1000 entries); returns [] for a variable or a bad range. */
export function portRange(s: string): number[] {
  const m = /^(\d+)(?:-(\d+))?$/.exec(s.trim());
  if (!m) return [];
  const a = Number(m[1]);
  const b = m[2] === undefined ? a : Number(m[2]);
  if (b < a || b - a > 1000 || a < 0 || b > 65535) return [];
  return Array.from({ length: b - a + 1 }, (_x, i) => a + i);
}

// ------------------------------------------------------------------------------------------------- volumes
export interface VolumeMount {
  type: "bind" | "volume" | "tmpfs" | "other";
  source: string;
  target: string;
  readOnly: boolean;
  raw: string;
}
export const looksLikePath = (s: string): boolean => /^(?:[./~]|[A-Za-z]:[\\/]|\$\{?PWD)/.test(s) || s.includes("/") || s.includes("\\");
/** Short or long syntax of one `volumes` entry (service level). Windows drive letters (C:\\data) are kept in the source. */
export function parseVolume(v: unknown): VolumeMount | null {
  if (isObj(v)) {
    const t = str(v.type, "volume");
    const ro = v.read_only === true;
    return {
      type: t === "bind" || t === "volume" || t === "tmpfs" ? t : "other",
      source: str(v.source),
      target: str(v.target),
      readOnly: ro,
      raw: JSON.stringify(v),
    };
  }
  if (typeof v !== "string") return null;
  const s = v.trim();
  let rest = s;
  let source = "";
  const drive = /^([A-Za-z]:[\\/][^:]*)(?::(.*))?$/.exec(s);
  if (drive) {
    source = drive[1];
    rest = drive[2] ?? "";
  } else {
    const i = s.indexOf(":");
    if (i < 0) return { type: "volume", source: "", target: s, readOnly: false, raw: v };
    source = s.slice(0, i);
    rest = s.slice(i + 1);
  }
  const parts = rest.split(":");
  const target = parts[0];
  const mode = parts.slice(1).join(":");
  return { type: looksLikePath(source) ? "bind" : "volume", source, target, readOnly: /(?:^|,)ro(?:,|$)/.test(mode), raw: v };
}

// ------------------------------------------------------------------------------------------------- environment and dependencies
/** Entries of `environment` (map or list form); a bare KEY has value undefined (taken from the shell). */
export function envEntries(svc: Json): { key: string; value: string | undefined }[] {
  const e = svc.environment;
  if (Array.isArray(e))
    return e
      .filter((x): x is string => typeof x === "string")
      .map((x) => {
        const i = x.indexOf("=");
        return i < 0 ? { key: x, value: undefined } : { key: x.slice(0, i), value: x.slice(i + 1) };
      });
  if (isObj(e)) return Object.entries(e).map(([key, v]) => ({ key, value: v === null || v === undefined ? undefined : str(v) }));
  return [];
}
export const envFiles = (svc: Json): string[] => {
  const f = svc.env_file;
  if (typeof f === "string") return [f];
  return (Array.isArray(f) ? f : []).map((x) => (isObj(x) ? str(x.path) : str(x))).filter(Boolean);
};

export interface Dep {
  name: string;
  condition: string;
  required: boolean;
  kind: "depends_on" | "links" | "volumes_from" | "network_mode";
}
export function dependenciesOf(svc: Json): Dep[] {
  const out: Dep[] = [];
  const d = svc.depends_on;
  if (Array.isArray(d)) for (const n of d) out.push({ name: str(n), condition: "service_started", required: true, kind: "depends_on" });
  else if (isObj(d))
    for (const [name, v] of Object.entries(d))
      out.push({
        name,
        condition: isObj(v) ? str(v.condition, "service_started") : "service_started",
        required: !(isObj(v) && v.required === false),
        kind: "depends_on",
      });
  for (const l of Array.isArray(svc.links) ? svc.links : [])
    out.push({ name: str(l).split(":")[0], condition: "service_started", required: true, kind: "links" });
  for (const v of Array.isArray(svc.volumes_from) ? svc.volumes_from : [])
    out.push({
      name: str(v)
        .replace(/^container:/, "")
        .split(":")[0],
      condition: "service_started",
      required: true,
      kind: "volumes_from",
    });
  const nm = str(svc.network_mode);
  if (nm.startsWith("service:")) out.push({ name: nm.slice(8), condition: "service_started", required: true, kind: "network_mode" });
  return out;
}

/** Edges service -> dependency, for services that exist. */
export function dependencyGraph(c: Json): {
  nodes: string[];
  edges: { from: string; to: string; kind: Dep["kind"]; condition: string }[];
  missing: { from: string; to: string }[];
} {
  const svcs = servicesOf(c);
  const nodes = Object.keys(svcs);
  const edges: { from: string; to: string; kind: Dep["kind"]; condition: string }[] = [];
  const missing: { from: string; to: string }[] = [];
  for (const [from, s] of Object.entries(svcs))
    for (const d of dependenciesOf(s)) {
      if (Object.hasOwn(svcs, d.name)) edges.push({ from, to: d.name, kind: d.kind, condition: d.condition });
      else if (d.required) missing.push({ from, to: d.name });
    }
  return { nodes, edges, missing };
}

/** Finds every elementary cycle reached by DFS (one representative cycle per back edge). */
export function findCycles(nodes: readonly string[], edges: readonly { from: string; to: string }[]): string[][] {
  const adj = new Map<string, string[]>();
  for (const n of nodes) adj.set(n, []);
  for (const e of edges) adj.get(e.from)?.push(e.to);
  const state = new Map<string, number>();
  const stack: string[] = [];
  const cycles: string[][] = [];
  const seen = new Set<string>();
  const visit = (start: string): void => {
    // iterative DFS so a long chain cannot overflow the call stack
    const work: { n: string; i: number }[] = [{ n: start, i: 0 }];
    state.set(start, 1);
    stack.push(start);
    while (work.length > 0) {
      const top = work[work.length - 1];
      const next = adj.get(top.n) ?? [];
      if (top.i >= next.length) {
        state.set(top.n, 2);
        stack.pop();
        work.pop();
        continue;
      }
      const to = next[top.i++];
      const st = state.get(to) ?? 0;
      if (st === 1) {
        const cyc = [...stack.slice(stack.indexOf(to)), to];
        const key = [...cyc.slice(0, -1)].sort().join(">");
        if (!seen.has(key)) {
          seen.add(key);
          cycles.push(cyc);
        }
      } else if (st === 0) {
        state.set(to, 1);
        stack.push(to);
        work.push({ n: to, i: 0 });
      }
    }
  };
  for (const n of nodes) if ((state.get(n) ?? 0) === 0) visit(n);
  return cycles;
}

/** Start order: dependencies first (Kahn); services in a cycle are appended last. */
export function startOrder(
  nodes: readonly string[],
  edges: readonly { from: string; to: string }[],
): { order: string[]; levels: string[][] } {
  const indeg = new Map(nodes.map((n) => [n, 0]));
  const rev = new Map<string, string[]>(nodes.map((n) => [n, []]));
  for (const e of edges) {
    indeg.set(e.from, (indeg.get(e.from) ?? 0) + 1);
    rev.get(e.to)?.push(e.from);
  }
  const levels: string[][] = [];
  let ready = nodes.filter((n) => indeg.get(n) === 0);
  const done = new Set<string>();
  while (ready.length > 0) {
    levels.push([...ready].sort());
    const nxt: string[] = [];
    for (const n of ready) {
      done.add(n);
      for (const f of rev.get(n) ?? []) {
        indeg.set(f, (indeg.get(f) ?? 1) - 1);
        if (indeg.get(f) === 0) nxt.push(f);
      }
    }
    ready = nxt;
  }
  const rest = nodes.filter((n) => !done.has(n));
  if (rest.length > 0) levels.push(rest);
  return { order: levels.flat(), levels };
}

// ------------------------------------------------------------------------------------------------- interpolation
export interface Interpolation {
  name: string;
  /** "" | ":-" | "-" | ":?" | "?" | ":+" | "+" */
  operator: string;
  fallback: string;
  required: boolean;
  where: string[];
}
export const INTERP = /\$\$|\$\{([A-Za-z_][A-Za-z0-9_]*)(?:(:?[-+?])([^}]*))?\}|\$([A-Za-z_][A-Za-z0-9_]*)/g;
/** Every ${VAR} reference with its default and where it is used (a path such as services.web.image). */
export function interpolations(c: unknown): Interpolation[] {
  const map = new Map<string, Interpolation>();
  const walk = (v: unknown, path: string, depth: number): void => {
    if (depth > 64) return;
    if (typeof v === "string") {
      for (const m of v.matchAll(INTERP)) {
        if (m[0] === "$$") continue;
        const name = m[1] ?? m[4];
        const op = m[2] ?? "";
        const cur = map.get(name) ?? { name, operator: op, fallback: m[3] ?? "", required: false, where: [] };
        if (op.endsWith("?")) cur.required = true;
        if (op !== "" && cur.operator === "") {
          cur.operator = op;
          cur.fallback = m[3] ?? "";
        }
        if (cur.where.length < 20) cur.where.push(path);
        map.set(name, cur);
      }
    } else if (Array.isArray(v)) v.forEach((x, i) => walk(x, `${path}[${i}]`, depth + 1));
    else if (isObj(v)) for (const [k, x] of Object.entries(v)) walk(x, path ? `${path}.${k}` : k, depth + 1);
  };
  walk(c, "", 0);
  return [...map.values()].sort((a, b) => a.name.localeCompare(b.name));
}

// ------------------------------------------------------------------------------------------------- ordering and output
export const orderKeys = (o: Json, order: readonly string[]): Json => {
  const out: Json = {};
  for (const k of order) if (Object.hasOwn(o, k)) out[k] = o[k];
  for (const k of Object.keys(o)) if (!Object.hasOwn(out, k)) out[k] = o[k];
  return out;
};
/** Puts the top-level sections and the keys of every service into the conventional order; values are untouched. */
export function orderCompose(c: Json): Json {
  const out = orderKeys(c, ["name", "version", "include", "services", "networks", "volumes", "configs", "secrets", "models"]);
  const sv = servicesOf(c);
  if (isObj(c.services)) {
    const o: Json = {};
    for (const [k, v] of Object.entries(c.services)) o[k] = isObj(v) ? orderKeys(sv[k], SERVICE_ORDER) : v;
    out.services = o;
  }
  return out;
}
/** Block-style YAML with 2-space indent; round-trips through parseCompose. */
export const stringifyCompose = (c: Json, o: { order?: boolean; sortKeys?: boolean } = {}): string =>
  stringifyYaml(o.order === false ? c : orderCompose(c), { indent: 2, sortKeys: o.sortKeys === true });

// ------------------------------------------------------------------------------------------------- merge
export const KEYED: Record<string, (x: unknown) => string> = {
  volumes: (x) => parseVolume(x)?.target ?? JSON.stringify(x),
  ports: (x) => {
    const p = parsePort(x);
    return p ? `${p.target}/${p.protocol}/${p.published}/${p.hostIp}` : JSON.stringify(x);
  },
  secrets: (x) => (isObj(x) ? str(x.source) : str(x)),
  configs: (x) => (isObj(x) ? str(x.source) : str(x)),
  environment: (x) => str(x).split("=")[0],
};
export const REPLACE = new Set(["command", "entrypoint", "healthcheck_test", "test", "dns", "cap_add_replace"]);

/** Merges `over` onto `base` with the Compose merge rules: mappings merge recursively, scalars and command/entrypoint are replaced, keyed lists (ports, volumes, secrets, configs, environment) are merged by key and other lists are appended. */
export function mergeCompose(base: unknown, over: unknown, key = "", depth = 0): unknown {
  if (depth > MERGE_DEPTH) fail("composeTooDeep");
  if (over === undefined) return base;
  if (isObj(base) && isObj(over)) {
    const out: Json = { ...base };
    for (const [k, v] of Object.entries(over)) out[k] = Object.hasOwn(base, k) ? mergeCompose(base[k], v, k, depth + 1) : v;
    return out;
  }
  if (Array.isArray(base) && Array.isArray(over)) {
    if (REPLACE.has(key)) return over;
    const keyOf = KEYED[key];
    if (key === "environment") {
      const m = new Map<string, unknown>();
      for (const x of [...base, ...over]) m.set(str(x).split("=")[0], x);
      return [...m.values()];
    }
    if (keyOf) {
      const m = new Map<string, unknown>();
      for (const x of [...base, ...over]) m.set(keyOf(x), x);
      return [...m.values()];
    }
    return [...base, ...over.filter((x) => !base.some((b) => JSON.stringify(b) === JSON.stringify(x)))];
  }
  // list vs map (environment, labels, depends_on): convert the list to a map so both forms merge
  if (key === "environment" || key === "labels") {
    const toMap = (v: unknown): Json =>
      Array.isArray(v)
        ? Object.fromEntries(
            v.map((x) => {
              const s = str(x);
              const i = s.indexOf("=");
              return i < 0 ? [s, null] : [s.slice(0, i), s.slice(i + 1)];
            }),
          )
        : isObj(v)
          ? v
          : {};
    return { ...toMap(base), ...toMap(over) };
  }
  if (key === "depends_on" && (Array.isArray(base) || Array.isArray(over))) {
    const toMap = (v: unknown): Json =>
      Array.isArray(v) ? Object.fromEntries(v.map((x) => [str(x), { condition: "service_started" }])) : isObj(v) ? v : {};
    return mergeCompose(toMap(base), toMap(over), "depends_on_map", depth + 1);
  }
  return over;
}

// ------------------------------------------------------------------------------------------------- lint
export type Sev = "error" | "warning" | "info";
export interface ComposeIssue {
  rule: string;
  severity: Sev;
  category: "correctness" | "best-practice" | "security" | "performance";
  path: string;
  message: string;
  fix?: string;
}
export const DB_IMAGE =
  /(?:^|\/)(?:postgres|mysql|mariadb|mongo|redis|valkey|memcached|elasticsearch|opensearch|cassandra|couchdb|influxdb|rabbitmq|kafka|zookeeper|etcd|clickhouse)(?::|@|$|-)/i;
