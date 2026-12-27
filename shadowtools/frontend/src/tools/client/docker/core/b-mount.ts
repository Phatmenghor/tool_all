/* Agent B: mount specification model shared by the storage and security tools: parse `-v` / `--mount` strings, render every syntax. */
import { block, dockerName, fail, plain, yq, type Shell } from "./b-kit";

export interface MountSpec {
  type: "volume" | "bind" | "tmpfs";
  source: string;
  target: string;
  readonly: boolean;
  /** tmpfs size in bytes, 0 = unset. */
  size: number;
  mode: string;
  selinux: "" | "z" | "Z";
  propagation: string;
  nocopy: boolean;
  subpath: string;
}

export const emptyMount = (): MountSpec => ({
  type: "volume",
  source: "",
  target: "",
  readonly: false,
  size: 0,
  mode: "",
  selinux: "",
  propagation: "",
  nocopy: false,
  subpath: "",
});
const WIN_ABS = /^[A-Za-z]:[\\/]/;
export const isAbsTarget = (p: string): boolean => p.startsWith("/") || WIN_ABS.test(p);
export const looksLikePath = (s: string): boolean => /^(\/|\.|~|\$|%)/.test(s) || WIN_ABS.test(s) || s.startsWith("\\\\");

/** Throws a translated error when the mount can never work. */
export function checkMount(m: MountSpec): void {
  if (!isAbsTarget(m.target)) fail("bBadValue", { name: "target", detail: "container path must be absolute" });
  if (/[,"\u0000-\u001f]/.test(m.target) || /[,"\u0000-\u001f]/.test(m.source))
    fail("bBadValue", { name: "path", detail: "commas, quotes and control characters are not allowed" });
  if (m.type === "volume" && m.source) dockerName("source", m.source);
  if (m.type === "bind" && !m.source) fail("bBadValue", { name: "source", detail: "bind mounts need a host path" });
  if (m.type === "bind" && !looksLikePath(m.source))
    fail("bBadValue", {
      name: "source",
      detail: "a host path must start with / . ~ or a drive letter (otherwise Docker reads it as a volume name)",
    });
  if (m.mode && !/^[0-7]{3,4}$/.test(m.mode)) fail("bBadValue", { name: "mode", detail: "octal such as 1777" });
  if (m.readonly && m.type === "tmpfs") fail("bBadValue", { name: "readonly", detail: "tmpfs mounts cannot be read-only" });
}

/** `--mount` argument value. */
export function mountArg(m: MountSpec): string {
  const p = [`type=${m.type}`];
  if (m.type !== "tmpfs" && m.source) p.push(`source=${m.source}`);
  p.push(`target=${m.target}`);
  if (m.readonly) p.push("readonly");
  if (m.type === "tmpfs") {
    if (m.size) p.push(`tmpfs-size=${m.size}`);
    if (m.mode) p.push(`tmpfs-mode=${m.mode}`);
  }
  if (m.type === "volume") {
    if (m.nocopy) p.push("volume-nocopy");
    if (m.subpath) p.push(`volume-subpath=${m.subpath}`);
  }
  if (m.type === "bind" && m.propagation) p.push(`bind-propagation=${m.propagation}`);
  return p.join(",");
}

/** `-v` short syntax (or --tmpfs for tmpfs). */
export function shortFlag(m: MountSpec): string[] {
  if (m.type === "tmpfs") {
    const o = ["rw"];
    if (m.size) o.push(`size=${m.size}`);
    if (m.mode) o.push(`mode=${m.mode}`);
    return ["--tmpfs", `${m.target}:${o.join(",")}`];
  }
  const opts: string[] = [];
  if (m.readonly) opts.push("ro");
  if (m.selinux) opts.push(m.selinux);
  if (m.propagation) opts.push(m.propagation);
  if (m.nocopy) opts.push("nocopy");
  return ["-v", [m.source, m.target, ...(opts.length ? [opts.join(",")] : [])].filter((x, i) => i > 0 || x !== "").join(":")];
}

/** Compose long-syntax list item lines (indented for a `volumes:` list under a service). */
export function composeLong(m: MountSpec, pad = "      "): string[] {
  const L = [`${pad}- type: ${m.type}`];
  if (m.type !== "tmpfs" && m.source) L.push(`${pad}  source: ${yq(m.source)}`);
  L.push(`${pad}  target: ${yq(m.target)}`);
  if (m.readonly) L.push(`${pad}  read_only: true`);
  if (m.type === "volume" && (m.nocopy || m.subpath)) {
    L.push(`${pad}  volume:`);
    if (m.nocopy) L.push(`${pad}    nocopy: true`);
    if (m.subpath) L.push(`${pad}    subpath: ${yq(m.subpath)}`);
  }
  if (m.type === "bind" && (m.propagation || m.selinux)) {
    L.push(`${pad}  bind:`);
    if (m.propagation) L.push(`${pad}    propagation: ${m.propagation}`);
    if (m.selinux) L.push(`${pad}    selinux: ${m.selinux}`);
  }
  if (m.type === "tmpfs" && (m.size || m.mode)) {
    L.push(`${pad}  tmpfs:`);
    if (m.size) L.push(`${pad}    size: ${m.size}`);
    if (m.mode) L.push(`${pad}    mode: ${m.mode}`);
  }
  return L;
}

/** Compose short-syntax item. */
export function composeShort(m: MountSpec): string {
  if (m.type === "tmpfs") return `- ${JSON.stringify(m.target)}  # use the long syntax for tmpfs size and mode`;
  const f = shortFlag(m)[1];
  return `- ${JSON.stringify(f)}`;
}

/** `docker run` fragment for a mount (--mount form), quoted for the shell. */
export function runWithMount(shell: Shell, m: MountSpec, image: string): string {
  return block(shell, ["docker", "run", "--rm", "-it"], [["--mount", mountArg(m)]], [image]);
}

export const PROPAGATION = ["", "shared", "slave", "private", "rshared", "rslave", "rprivate"] as const;

// ------------------------------------------------------------------------------------------------- parsing
export interface ParsedMount {
  kind: "short" | "mount";
  source: string;
  target: string;
  options: string[];
  keys: Record<string, string>;
  problems: string[];
}
const SHORT_OPTS = new Set([
  "ro",
  "rw",
  "z",
  "Z",
  "shared",
  "rshared",
  "slave",
  "rslave",
  "private",
  "rprivate",
  "nocopy",
  "delegated",
  "cached",
  "consistent",
]);
const MOUNT_KEYS = new Set([
  "type",
  "source",
  "src",
  "target",
  "destination",
  "dst",
  "readonly",
  "ro",
  "volume-opt",
  "volume-nocopy",
  "volume-subpath",
  "bind-propagation",
  "bind-nonrecursive",
  "bind-recursive",
  "bind-create-src",
  "tmpfs-size",
  "tmpfs-mode",
  "consistency",
  "volume-driver",
  "image-subpath",
  "image-name",
  "size",
  "mode",
]);

/** Parses one `-v` value, one `--mount` value or one compose short-syntax volume entry. */
export function parseMountString(rawIn: string): ParsedMount {
  let raw = rawIn
    .trim()
    .replace(/^(?:-v|--volume|--mount)(?:\s+|=)/, "")
    .replace(/^["']|["']$/g, "");
  raw = raw.replace(/^-\s+/, "").replace(/^["']|["']$/g, "");
  const problems: string[] = [];
  if (/^type=|(^|,)(target|dst|destination)=/.test(raw)) {
    const keys: Record<string, string> = {};
    for (const part of raw.split(",")) {
      const i = part.indexOf("=");
      const k = (i < 0 ? part : part.slice(0, i)).trim();
      const v = i < 0 ? "true" : part.slice(i + 1);
      if (!MOUNT_KEYS.has(k)) problems.push(`unknownKey: ${k.slice(0, 30)}`);
      keys[k] = v;
    }
    const type = keys.type ?? "volume";
    if (!["volume", "bind", "tmpfs", "image", "npipe", "cluster"].includes(type)) problems.push(`badType: ${type.slice(0, 20)}`);
    const target = keys.target ?? keys.dst ?? keys.destination ?? "";
    if (!target) problems.push("missingTarget");
    else if (!isAbsTarget(target)) problems.push("targetNotAbsolute");
    const source = keys.source ?? keys.src ?? "";
    if (type === "bind" && !source) problems.push("bindNeedsSource");
    if (type === "tmpfs" && source) problems.push("tmpfsTakesNoSource");
    return { kind: "mount", source, target, options: Object.keys(keys), keys, problems };
  }
  const t = raw.split(":");
  const tok: string[] = [];
  for (let i = 0; i < t.length; i += 1) {
    if (t[i].length === 1 && /[A-Za-z]/.test(t[i]) && i + 1 < t.length && /^[\\/]/.test(t[i + 1])) {
      tok.push(`${t[i]}:${t[i + 1]}`);
      i += 1;
    } else tok.push(t[i]);
  }
  let source = "";
  let target = "";
  let options: string[] = [];
  if (tok.length === 1) target = tok[0];
  else {
    source = tok[0];
    target = tok[1];
    if (tok.length === 3) options = tok[2].split(",").filter(Boolean);
    if (tok.length > 3) problems.push("tooManyColons");
  }
  if (!target) problems.push("missingTarget");
  else if (!isAbsTarget(target)) problems.push("targetNotAbsolute");
  for (const o of options) if (!SHORT_OPTS.has(o)) problems.push(`unknownOption: ${o.slice(0, 20)}`);
  if (options.includes("ro") && options.includes("rw")) problems.push("roAndRw");
  if (source && !looksLikePath(source) && !/^[a-zA-Z0-9][a-zA-Z0-9_.-]*$/.test(source)) problems.push(`badSource: ${source.slice(0, 30)}`);
  if (options.some((o) => o === "z" || o === "Z") && source && !looksLikePath(source)) problems.push("selinuxLabelOnNamedVolume");
  return { kind: "short", source, target, options, keys: {}, problems };
}

export const plainPath = (name: string, v: string): string => plain(name, v);
