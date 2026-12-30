/* Shared Docker helpers: bounded text checks, image reference grammar (distribution/reference), shell quoting for bash, PowerShell and cmd, a shell-like tokenizer, byte and duration units, secret masking. */
import { LIMITS, fail } from "./errors";

export const TEXT_LIMITS = { maxLines: 100_000, maxLine: 100_000 } as const;

/** Rejects NUL bytes, too many lines and very long lines; returns the text with CRLF normalised and a BOM removed. */
export function checkText(raw: string, o: { maxLine?: number; maxLines?: number } = {}): string {
  if (raw.length > LIMITS.maxChars) fail("inputTooLarge", { limit: LIMITS.maxChars });
  if (raw.includes("\u0000")) fail("nullByte");
  const text = raw.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
  const maxLines = o.maxLines ?? TEXT_LIMITS.maxLines;
  const maxLine = o.maxLine ?? TEXT_LIMITS.maxLine;
  let line = 1;
  let start = 0;
  for (let i = 0; i <= text.length; i += 1) {
    if (i === text.length || text.charCodeAt(i) === 10) {
      if (i - start > maxLine) fail("lineTooLong", { line, max: maxLine });
      line += 1;
      start = i + 1;
      if (line > maxLines + 1) fail("tooManyLines", { max: maxLines });
    }
  }
  return text;
}

/** Non-empty trimmed lines of a text (comments starting with # are dropped when asked). */
export function lines(text: string, dropComments = false): string[] {
  return checkText(text)
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l !== "" && !(dropComments && l.startsWith("#")));
}

export const requireText = (text: string, name: string): string => {
  if (text.trim() === "") fail("emptyInput", { name });
  return checkText(text);
};

/** Replaces lone surrogates so the text can always be encoded and displayed. */
export const wellFormed = (s: string): string =>
  s.replace(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g, "\uFFFD");

// ------------------------------------------------------------------------------------------------- image references
export interface ImageRef {
  /** The text as given. */
  input: string;
  /** Registry host (with port) exactly as written, empty when omitted. */
  registry: string;
  /** Registry after defaulting (docker.io for Docker Hub). */
  domain: string;
  /** Repository path without the registry, with the implicit library/ added for Docker Hub official images. */
  path: string;
  /** Repository path as written (no implicit library/). */
  repository: string;
  tag: string;
  digest: string;
  /** Canonical name: domain/path[:tag][@digest]. */
  canonical: string;
  /** True when the reference has no tag and no digest (Docker uses latest). */
  implicitLatest: boolean;
  isHub: boolean;
  issues: string[];
}

const COMPONENT = /^[a-z0-9]+(?:(?:[._]|__|-+)[a-z0-9]+)*$/;
const TAG = /^[\w][\w.-]{0,127}$/;
const DIGEST = /^[A-Za-z][A-Za-z0-9]*(?:[-_+.][A-Za-z][A-Za-z0-9]*)*:[0-9a-fA-F]{32,}$/;
const DOMAIN =
  /^(?:\[[0-9a-fA-F:.]+\]|(?:[a-zA-Z0-9]|[a-zA-Z0-9][a-zA-Z0-9-]*[a-zA-Z0-9])(?:\.(?:[a-zA-Z0-9]|[a-zA-Z0-9][a-zA-Z0-9-]*[a-zA-Z0-9]))*)(?::[0-9]{1,5})?$/;
const HUB = new Set(["docker.io", "index.docker.io", "registry-1.docker.io", "registry.hub.docker.com"]);

/** Parses an image reference following the Docker distribution reference grammar; problems are listed in `issues`, never thrown. */
export function parseImageRef(input: string): ImageRef {
  const issues: string[] = [];
  let rest = input.trim();
  const r: ImageRef = {
    input,
    registry: "",
    domain: "docker.io",
    path: "",
    repository: "",
    tag: "",
    digest: "",
    canonical: "",
    implicitLatest: false,
    isHub: true,
    issues,
  };
  if (rest === "") {
    issues.push("empty reference");
    return r;
  }
  if (/\s/.test(rest)) issues.push("contains whitespace");
  const at = rest.indexOf("@");
  if (at >= 0) {
    r.digest = rest.slice(at + 1);
    rest = rest.slice(0, at);
    if (!DIGEST.test(r.digest)) issues.push("invalid digest (expected algorithm:hex, at least 32 hex digits)");
    else if (r.digest.startsWith("sha256:") && r.digest.length !== 71) issues.push("sha256 digest must have 64 hex digits");
  }
  const slash = rest.indexOf("/");
  const first = slash < 0 ? "" : rest.slice(0, slash);
  if (first !== "" && (first.includes(".") || first.includes(":") || first === "localhost" || first !== first.toLowerCase())) {
    r.registry = first;
    rest = rest.slice(slash + 1);
  }
  const lastSlash = rest.lastIndexOf("/");
  const colon = rest.lastIndexOf(":");
  if (colon > lastSlash) {
    r.tag = rest.slice(colon + 1);
    rest = rest.slice(0, colon);
    if (!TAG.test(r.tag)) issues.push("invalid tag (letters, digits, _ . -, at most 128 characters, no leading . or -)");
  }
  r.repository = rest;
  if (rest === "") issues.push("missing repository name");
  else {
    for (const c of rest.split("/"))
      if (!COMPONENT.test(c)) {
        issues.push(
          `invalid repository component "${c.length > 40 ? `${c.slice(0, 40)}...` : c}" (lowercase letters, digits and separators . _ __ -)`,
        );
        break;
      }
    if (rest.length > 255) issues.push("repository longer than 255 characters");
  }
  if (r.registry !== "") {
    if (!DOMAIN.test(r.registry)) issues.push(`invalid registry host "${r.registry}"`);
    r.domain = HUB.has(r.registry.toLowerCase()) ? "docker.io" : r.registry;
  }
  r.isHub = r.domain === "docker.io";
  r.path = r.isHub && !rest.includes("/") && rest !== "" ? `library/${rest}` : rest;
  r.implicitLatest = r.tag === "" && r.digest === "";
  r.canonical = `${r.domain}/${r.path}${r.tag ? `:${r.tag}` : r.implicitLatest ? ":latest" : ""}${r.digest ? `@${r.digest}` : ""}`;
  return r;
}

// ------------------------------------------------------------------------------------------------- shell quoting
export type Shell = "bash" | "powershell" | "cmd";
export const SHELLS: readonly Shell[] = ["bash", "powershell", "cmd"];

/** Quotes one word for the target shell; plain words stay unquoted. */
export function quote(word: string, shell: Shell = "bash"): string {
  if (shell === "bash") return /^[A-Za-z0-9_@%+=:,./-]+$/.test(word) ? word : `'${word.replace(/'/g, `'\\''`)}'`;
  if (shell === "powershell") return /^[A-Za-z0-9_@%+=:,./\\-]+$/.test(word) ? word : `'${word.replace(/'/g, "''")}'`;
  return /^[A-Za-z0-9_@+=:,./\\-]+$/.test(word) ? word : `"${word.replace(/"/g, '\\"').replace(/%/g, "%%")}"`;
}

export const CONT: Record<Shell, string> = { bash: "\\", powershell: "`", cmd: "^" };

const BOOL_FLAGS = new Set([
  "-d",
  "-i",
  "-t",
  "-it",
  "-dit",
  "-q",
  "-f",
  "-a",
  "--rm",
  "--init",
  "--privileged",
  "--read-only",
  "--detach",
  "--interactive",
  "--tty",
  "--quiet",
  "--force",
  "--all",
  "--no-trunc",
  "--no-cache",
  "--pull",
  "--push",
  "--load",
  "--follow",
  "--volumes",
  "--build",
  "--no-healthcheck",
  "--sig-proxy",
  "--oom-kill-disable",
  "--publish-all",
  "-P",
]);

/** Joins words into one command, optionally one option per line with the shell's continuation character. The words keep their order. */
export function joinCommand(words: readonly string[], shell: Shell = "bash", multiline = false): string {
  const q = words.map((w) => quote(w, shell));
  if (!multiline || q.length < 6) return q.join(" ");
  const rows: string[] = [];
  let i = 0;
  let head = "";
  while (i < words.length && !words[i].startsWith("-")) head += `${head ? " " : ""}${q[i++]}`;
  if (head !== "") rows.push(head);
  while (i < words.length) {
    const w = words[i];
    if (!w.startsWith("-") || w === "-" || w === "--") break;
    const takes = !w.includes("=") && !BOOL_FLAGS.has(w) && i + 1 < words.length && !words[i + 1].startsWith("-");
    rows.push(takes ? `${q[i]} ${q[i + 1]}` : q[i]);
    i += takes ? 2 : 1;
  }
  if (i < words.length) rows.push(q.slice(i).join(" "));
  return rows.join(` ${CONT[shell]}\n  `);
}

/** Splits a command line into words like a POSIX shell (quotes, backslash escapes, continuation lines); no expansion is performed. */
export function tokenize(text: string, shell: Shell = "bash"): string[] {
  const src = checkText(text);
  const words: string[] = [];
  let cur = "";
  let has = false;
  let i = 0;
  const esc = CONT[shell];
  while (i < src.length) {
    const c = src[i];
    if (c === "\n") {
      if (has) words.push(cur);
      cur = "";
      has = false;
      words.push("\n");
      i += 1;
      continue;
    }
    if (c === " " || c === "\t") {
      if (has) words.push(cur);
      cur = "";
      has = false;
      i += 1;
      continue;
    }
    if (c === "#" && !has && shell !== "cmd") {
      while (i < src.length && src[i] !== "\n") i += 1;
      continue;
    }
    if (c === esc) {
      if (src[i + 1] === "\n") {
        i += 2;
        continue;
      }
      cur += src[i + 1] ?? "";
      has = true;
      i += 2;
      continue;
    }
    if (c === "'" && shell !== "cmd") {
      const end = findQuoteEnd(src, i + 1, "'", shell === "powershell");
      if (end < 0) fail("unterminatedQuote");
      cur += src.slice(i + 1, end).replace(shell === "powershell" ? /''/g : /$^/, "'");
      has = true;
      i = end + 1;
      continue;
    }
    if (c === '"') {
      let j = i + 1;
      let buf = "";
      let closed = false;
      while (j < src.length) {
        const d = src[j];
        if (d === '"') {
          if (shell === "powershell" && src[j + 1] === '"') {
            buf += '"';
            j += 2;
            continue;
          }
          closed = true;
          break;
        }
        if ((d === "\\" && shell !== "powershell") || (d === "`" && shell === "powershell")) {
          const n = src[j + 1];
          if (n === '"' || n === "\\" || n === "$" || n === "`") {
            buf += n;
            j += 2;
            continue;
          }
          if (n === "\n") {
            j += 2;
            continue;
          }
        }
        buf += d;
        j += 1;
      }
      if (!closed) fail("unterminatedQuote");
      cur += buf;
      has = true;
      i = j + 1;
      continue;
    }
    cur += c;
    has = true;
    i += 1;
  }
  if (has) words.push(cur);
  return words;
}

function findQuoteEnd(src: string, from: number, q: string, doubled: boolean): number {
  let j = from;
  while (j < src.length) {
    if (src[j] === q) {
      if (doubled && src[j + 1] === q) {
        j += 2;
        continue;
      }
      return j;
    }
    j += 1;
  }
  return -1;
}

/** Words of the first command only: stops at an unquoted newline that is not a continuation. */
export function commandWords(text: string, shell: Shell = "bash"): string[] {
  const all = tokenize(text, shell);
  const k = all.indexOf("\n");
  return (k < 0 ? all : all.slice(0, k)).filter((w) => w !== "\n");
}

// ------------------------------------------------------------------------------------------------- units
const UNITS: Record<string, number> = {
  b: 1,
  k: 1024,
  kb: 1000,
  kib: 1024,
  m: 1024 ** 2,
  mb: 1000 ** 2,
  mib: 1024 ** 2,
  g: 1024 ** 3,
  gb: 1000 ** 3,
  gib: 1024 ** 3,
  t: 1024 ** 4,
  tb: 1000 ** 4,
  tib: 1024 ** 4,
};

/** Parses "512m", "1.5GB", "100MiB" (Docker --memory style: k, m, g are binary; kB, MB, GB as printed by docker are decimal). Returns null when not a size. */
export function parseSize(text: string): number | null {
  const m = /^\s*([0-9]+(?:\.[0-9]+)?)\s*([A-Za-z]*)\s*$/.exec(text);
  if (!m) return null;
  const unit = m[2] === "" ? "b" : m[2];
  const key = unit === "B" ? "b" : unit.toLowerCase() === unit && unit.length > 0 ? unit : unit === "kB" ? "kb" : unit.toLowerCase();
  const f = UNITS[key];
  if (f === undefined) return null;
  const n = Number(m[1]) * f;
  return Number.isFinite(n) ? Math.round(n) : null;
}

/** Formats bytes with binary units. */
export function formatBytes(n: number): string {
  if (!Number.isFinite(n)) return "n/a";
  const u = ["B", "KiB", "MiB", "GiB", "TiB"];
  let v = Math.abs(n);
  let i = 0;
  while (v >= 1024 && i < u.length - 1) {
    v /= 1024;
    i += 1;
  }
  return `${n < 0 ? "-" : ""}${i === 0 ? v : v.toFixed(2).replace(/\.?0+$/, "")} ${u[i]}`;
}

/** Docker memory flag text for a byte count (largest exact unit among k, m, g). */
export function memoryFlag(bytes: number): string {
  for (const [u, f] of [
    ["g", 1024 ** 3],
    ["m", 1024 ** 2],
    ["k", 1024],
  ] as const)
    if (bytes % f === 0 && bytes >= f) return `${bytes / f}${u}`;
  return String(bytes);
}

/** Parses 30s, 1m30s, 500ms, 2h into milliseconds (Go duration subset). */
export function parseDuration(text: string): number | null {
  const t = text.trim();
  if (t === "") return null;
  let total = 0;
  let rest = t;
  while (rest !== "") {
    const m = /^([0-9]+(?:\.[0-9]+)?)(ns|us|µs|ms|s|m|h)/.exec(rest);
    if (!m) return null;
    total += Number(m[1]) * ({ ns: 1e-6, us: 1e-3, µs: 1e-3, ms: 1, s: 1000, m: 60_000, h: 3_600_000 } as Record<string, number>)[m[2]];
    rest = rest.slice(m[0].length);
  }
  return total;
}

// ------------------------------------------------------------------------------------------------- secrets
const SECRET_NAME = /(?:pass(?:word|wd)?|secret|token|api[_-]?key|private[_-]?key|credential|auth|access[_-]?key|signing)/i;
export const isSecretName = (name: string): boolean =>
  SECRET_NAME.test(name) && !/(?:_TYPE|_METHOD|_MODE|_ENABLED|_PATH|_URL_?FILE|_FILE|_ENDPOINT)$/i.test(name);
/** Masks a value: "***" plus its length class, never the value. */
export const mask = (_value: string): string => "***";
/** Masks credentials in a user:password@host URL. */
export const maskUrlCredentials = (s: string): string => s.replace(/(\b[a-z][a-z0-9+.-]*:\/\/)([^\s/@:]+):([^\s/@]+)@/gi, "$1$2:***@");

/** Key=value pair split on the first =. */
export function splitKv(s: string): [string, string | undefined] {
  const i = s.indexOf("=");
  return i < 0 ? [s, undefined] : [s.slice(0, i), s.slice(i + 1)];
}

export const unique = <T>(a: readonly T[]): T[] => [...new Set(a)];
export const clip = (s: string, n = 120): string => (s.length > n ? `${s.slice(0, n)}...` : s);
export const indentText = (s: string, n: number): string =>
  s
    .split("\n")
    .map((l) => (l === "" ? l : " ".repeat(n) + l))
    .join("\n");
export const slugify = (s: string): string =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

/** Parses JSON with a clear error; objects with a __proto__ key are fine because the result is only read. */
export function parseJson(text: string, name: string): unknown {
  const t = requireText(text, name).trim();
  try {
    return JSON.parse(t);
  } catch (e) {
    fail("invalidJson", { message: (e as Error).message.slice(0, 160) });
  }
}

export type Json = Record<string, unknown>;
export const isObj = (v: unknown): v is Json => typeof v === "object" && v !== null && !Array.isArray(v);
export const asArr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
export const str = (v: unknown, d = ""): string =>
  typeof v === "string" ? v : typeof v === "number" || typeof v === "boolean" ? String(v) : d;
