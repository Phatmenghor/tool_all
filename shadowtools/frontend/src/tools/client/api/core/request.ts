/* The one request model of the API Tools: RequestSpec, the cURL parser and writer, raw HTTP message parser and writer.
 * Every cURL-to-X, X-to-cURL, tester, builder and generator tool goes through this file; nothing here executes or sends anything. */
import { ERR, fail } from "./spec";

export interface HeaderPair {
  name: string;
  value: string;
}

export interface FormField {
  name: string;
  value: string;
  /** Set for a file part: the local file name (the content is never read by the parser). */
  file?: string;
  contentType?: string;
}

export interface RequestBody {
  kind: "none" | "raw" | "json" | "form" | "multipart" | "binary";
  /** raw / json / binary(file reference like `@data.bin`) text. */
  text?: string;
  /** urlencoded: already `a=b&c=d` text in `text`; multipart: parts in `fields`. */
  fields?: FormField[];
}

export interface RequestSpec {
  method: string;
  url: string;
  headers: HeaderPair[];
  body: RequestBody;
  auth?: { type: "basic"; user: string; pass: string } | { type: "bearer"; token: string };
  /** Transport options carried over from the cURL flags. */
  opts: {
    followRedirects?: boolean;
    insecure?: boolean;
    compressed?: boolean;
    timeoutSec?: number;
    connectTimeoutSec?: number;
    http?: "1.0" | "1.1" | "2" | "3";
    proxy?: string;
    cookie?: string;
    head?: boolean;
    outputFile?: string;
    silent?: boolean;
    verbose?: boolean;
    includeHeaders?: boolean;
  };
  /** Things the parser could not represent; shown to the user, never silently dropped. */
  warnings: string[];
}

export const emptyRequest = (): RequestSpec => ({ method: "GET", url: "", headers: [], body: { kind: "none" }, opts: {}, warnings: [] });

export const METHODS = ["GET", "POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS", "TRACE", "CONNECT"] as const;

export function getHeader(spec: Pick<RequestSpec, "headers">, name: string): string | undefined {
  const n = name.toLowerCase();
  return spec.headers.find((h) => h.name.toLowerCase() === n)?.value;
}
export function setHeader(spec: Pick<RequestSpec, "headers">, name: string, value: string): void {
  const n = name.toLowerCase();
  const i = spec.headers.findIndex((h) => h.name.toLowerCase() === n);
  if (i >= 0) spec.headers[i] = { name: spec.headers[i].name, value };
  else spec.headers.push({ name, value });
}

/** Effective Content-Type of a request (explicit header first, then the body kind). */
export function contentTypeOf(spec: RequestSpec): string | undefined {
  const explicit = getHeader(spec, "content-type");
  if (explicit) return explicit;
  switch (spec.body.kind) {
    case "json":
      return "application/json";
    case "form":
      return "application/x-www-form-urlencoded";
    case "multipart":
      return "multipart/form-data";
    default:
      return undefined;
  }
}

/** Headers including the ones implied by auth (never mutates the spec). */
export function effectiveHeaders(spec: RequestSpec): HeaderPair[] {
  const out = [...spec.headers];
  const has = (n: string) => out.some((h) => h.name.toLowerCase() === n);
  if (spec.auth?.type === "bearer" && !has("authorization")) out.push({ name: "Authorization", value: `Bearer ${spec.auth.token}` });
  if (spec.auth?.type === "basic" && !has("authorization"))
    out.push({ name: "Authorization", value: `Basic ${btoa(unescape(encodeURIComponent(`${spec.auth.user}:${spec.auth.pass}`)))}` });
  if (spec.body.kind === "json" && !has("content-type")) out.push({ name: "Content-Type", value: "application/json" });
  if (spec.body.kind === "form" && !has("content-type")) out.push({ name: "Content-Type", value: "application/x-www-form-urlencoded" });
  return out;
}

// ------------------------------------------------------------------ shell tokenizer

export interface ShellToken {
  value: string;
  /** True when the token is an unquoted shell operator (`|`, `;`, `&&`, `>` ...). */
  op?: boolean;
}

/** POSIX-ish tokenizer: single quotes, double quotes with escapes, $'ANSI-C', backslash continuation. Never evaluates `$()`, backticks or variables. */
export function shellTokenize(src: string): { tokens: ShellToken[]; warnings: string[] } {
  const tokens: ShellToken[] = [];
  const warnings: string[] = [];
  let cur = "";
  let started = false;
  let i = 0;
  const push = () => {
    if (started) tokens.push({ value: cur });
    cur = "";
    started = false;
  };
  const text = src.replace(/\r\n?/g, "\n");
  while (i < text.length) {
    const c = text[i];
    if (c === "\\" && text[i + 1] === "\n") {
      i += 2;
      continue;
    }
    if (c === "\\") {
      cur += text[i + 1] ?? "";
      started = true;
      i += 2;
      continue;
    }
    if (c === "'") {
      const end = text.indexOf("'", i + 1);
      if (end < 0) return fail("SHELL_QUOTE", ["Unterminated single quote in the command.", "មានសញ្ញាកូដ ' មិនបានបិទក្នុងពាក្យបញ្ជា។"]);
      cur += text.slice(i + 1, end);
      started = true;
      i = end + 1;
      continue;
    }
    if (c === "$" && text[i + 1] === "'") {
      i += 2;
      started = true;
      while (i < text.length && text[i] !== "'") {
        if (text[i] === "\\") {
          const n = text[i + 1];
          const map: Record<string, string> = {
            n: "\n",
            t: "\t",
            r: "\r",
            "\\": "\\",
            "'": "'",
            '"': '"',
            a: "\x07",
            b: "\b",
            e: "\x1b",
            f: "\f",
            v: "\v",
          };
          if (n in map) {
            cur += map[n];
            i += 2;
          } else if (n === "x") {
            const h = /^[0-9a-fA-F]{1,2}/.exec(text.slice(i + 2, i + 4))?.[0] ?? "";
            cur += String.fromCharCode(parseInt(h || "0", 16));
            i += 2 + h.length;
          } else if (n === "u") {
            const h = /^[0-9a-fA-F]{1,4}/.exec(text.slice(i + 2, i + 6))?.[0] ?? "";
            cur += String.fromCharCode(parseInt(h || "0", 16));
            i += 2 + h.length;
          } else {
            cur += n ?? "";
            i += 2;
          }
        } else cur += text[i++];
      }
      if (i >= text.length)
        return fail("SHELL_QUOTE", ["Unterminated $'...' string in the command.", "មានអត្ថបទ $'...' មិនបានបិទក្នុងពាក្យបញ្ជា។"]);
      i++;
      continue;
    }
    if (c === '"') {
      i++;
      started = true;
      let closed = false;
      while (i < text.length) {
        const d = text[i];
        if (d === "\\" && /["\\$`\n]/.test(text[i + 1] ?? "")) {
          if (text[i + 1] !== "\n") cur += text[i + 1];
          i += 2;
        } else if (d === '"') {
          closed = true;
          i++;
          break;
        } else {
          if ((d === "$" && text[i + 1] === "(") || d === "`")
            warnings.push("A command substitution inside double quotes was kept as literal text and NOT executed.");
          cur += d;
          i++;
        }
      }
      if (!closed) return fail("SHELL_QUOTE", ["Unterminated double quote in the command.", 'មានសញ្ញាកូដ " មិនបានបិទក្នុងពាក្យបញ្ជា។']);
      continue;
    }
    if (/\s/.test(c)) {
      push();
      i++;
      continue;
    }
    if (c === "|" || c === ";" || c === "&" || c === ">" || c === "<") {
      push();
      let op = c;
      while (text[i + 1] === c || (c === ">" && text[i + 1] === "&")) {
        op += text[++i];
        if (op.length >= 2) break;
      }
      tokens.push({ value: op, op: true });
      i++;
      continue;
    }
    if (c === "#" && !started) {
      while (i < text.length && text[i] !== "\n") i++;
      continue;
    }
    cur += c;
    started = true;
    i++;
  }
  push();
  return { tokens, warnings: [...new Set(warnings)] };
}

// ------------------------------------------------------------------ cURL parser

const SHORT_WITH_ARG = new Set([
  "X",
  "H",
  "d",
  "F",
  "u",
  "A",
  "e",
  "b",
  "x",
  "m",
  "o",
  "T",
  "w",
  "c",
  "K",
  "E",
  "D",
  "Q",
  "r",
  "y",
  "Y",
  "z",
  "t",
  "C",
  "P",
  "U",
]);
const LONG_WITH_ARG = new Set([
  "request",
  "header",
  "data",
  "data-raw",
  "data-binary",
  "data-ascii",
  "data-urlencode",
  "form",
  "form-string",
  "user",
  "user-agent",
  "referer",
  "cookie",
  "proxy",
  "max-time",
  "connect-timeout",
  "output",
  "upload-file",
  "write-out",
  "cookie-jar",
  "config",
  "url",
  "json",
  "cert",
  "key",
  "cacert",
  "resolve",
  "retry",
  "retry-delay",
  "limit-rate",
  "oauth2-bearer",
  "range",
  "proxy-user",
  "dump-header",
  "aws-sigv4",
  "unix-socket",
  "interface",
  "max-redirs",
  "connect-to",
  "expect100-timeout",
  "keepalive-time",
  "etag-save",
  "etag-compare",
  "variable",
  "url-query",
  "time-cond",
  "trace",
  "trace-ascii",
  "ciphers",
  "tls-max",
  "tlsv1.2",
  "proto",
]);

function dataUrlencode(v: string): string {
  const eq = v.indexOf("=");
  if (v.startsWith("=")) return encodeURIComponent(v.slice(1));
  if (eq > 0) return `${v.slice(0, eq)}=${encodeURIComponent(v.slice(eq + 1))}`;
  if (v.startsWith("@")) return v;
  return encodeURIComponent(v);
}

/** Parses a cURL command line into a RequestSpec. Never executes anything; shell operators end the command with a warning. */
export function parseCurl(command: string): RequestSpec {
  const raw = command.trim().replace(/^\$\s+/, "");
  if (!raw) return fail("MISSING_INPUT", ERR.empty);
  if (raw.length > 500_000) return fail("TOO_LARGE", ERR.tooLarge, { limit: "500000" });
  const { tokens, warnings } = shellTokenize(raw.replace(/\^\r?\n/g, " "));
  const spec = emptyRequest();
  spec.warnings.push(...warnings);
  let i = 0;
  while (i < tokens.length && (tokens[i].value === "sudo" || /^\w+=/.test(tokens[i].value))) i++;
  if (!tokens[i] || !/^(?:.*\/)?curl(?:\.exe)?$/i.test(tokens[i].value))
    return fail("NOT_CURL", ["The command must start with curl.", "ពាក្យបញ្ជាត្រូវចាប់ផ្ដើមដោយ curl។"]);
  i++;
  const data: string[] = [];
  const queryParts: string[] = [];
  let useGet = false;
  let explicitMethod: string | undefined;
  let jsonBody = false;
  let urlSet = false;
  const args: ShellToken[] = [];
  for (; i < tokens.length; i++) {
    if (tokens[i].op) {
      spec.warnings.push(`Shell operator "${tokens[i].value}" and everything after it were ignored (only the curl command is parsed).`);
      break;
    }
    args.push(tokens[i]);
  }
  const setUrl = (u: string) => {
    if (urlSet) spec.warnings.push(`Only the first URL is used; extra URL "${u}" was ignored.`);
    else {
      spec.url = u;
      urlSet = true;
    }
  };
  for (let a = 0; a < args.length; a++) {
    const t = args[a].value;
    const need = (flag: string): string => {
      if (a + 1 >= args.length) return fail("CURL_ARG", ["Option {flag} needs a value.", "ជម្រើស {flag} ត្រូវការតម្លៃ។"], { flag });
      return args[++a].value;
    };
    let name = "";
    let inline: string | undefined;
    if (t.startsWith("--") && t.length > 2) {
      const eq = t.indexOf("=");
      name = eq > 0 ? t.slice(2, eq) : t.slice(2);
      if (eq > 0) inline = t.slice(eq + 1);
    } else if (t.startsWith("-") && t.length > 1 && !/^-\d/.test(t)) {
      // short cluster: -sSL, -XPOST, -d@file
      for (let k = 1; k < t.length; k++) {
        const ch = t[k];
        if (SHORT_WITH_ARG.has(ch)) {
          const rest = t.slice(k + 1);
          const val = rest || need(`-${ch}`);
          applyShort(ch, val);
          break;
        }
        applyShort(ch, "");
      }
      continue;
    } else {
      setUrl(t);
      continue;
    }
    const val = (): string => inline ?? need(`--${name}`);
    const known = applyLong(name, val);
    if (!known) {
      // unknown long flag: skip its value when it is known to take one
      if (LONG_WITH_ARG.has(name) && inline === undefined && a + 1 < args.length && !args[a + 1].value.startsWith("-")) a++;
      spec.warnings.push(`Option --${name} is not represented in this model and was ignored.`);
    }
  }

  function applyShort(ch: string, v: string): void {
    switch (ch) {
      case "X":
        explicitMethod = v.toUpperCase();
        break;
      case "H":
        addHeader(v);
        break;
      case "d":
        data.push(v);
        break;
      case "F":
        addForm(v, false);
        break;
      case "u":
        setBasic(v);
        break;
      case "A":
        spec.headers.push({ name: "User-Agent", value: v });
        break;
      case "e":
        spec.headers.push({ name: "Referer", value: v });
        break;
      case "b":
        spec.opts.cookie = v;
        break;
      case "x":
        spec.opts.proxy = v;
        break;
      case "m":
        spec.opts.timeoutSec = Number(v) || undefined;
        break;
      case "o":
        spec.opts.outputFile = v;
        break;
      case "T":
        spec.body = { kind: "binary", text: `@${v}` };
        if (!explicitMethod) explicitMethod = "PUT";
        break;
      case "I":
        spec.opts.head = true;
        break;
      case "G":
        useGet = true;
        break;
      case "L":
        spec.opts.followRedirects = true;
        break;
      case "k":
        spec.opts.insecure = true;
        break;
      case "s":
        spec.opts.silent = true;
        break;
      case "v":
        spec.opts.verbose = true;
        break;
      case "i":
        spec.opts.includeHeaders = true;
        break;
      case "S":
      case "O":
      case "f":
      case "g":
      case "4":
      case "6":
      case "N":
      case "#":
      case "0":
      case "j":
      case "R":
      case "J":
      case "B":
        break;
      default:
        spec.warnings.push(`Option -${ch} is not represented in this model and was ignored.`);
    }
  }
  function applyLong(name: string, val: () => string): boolean {
    switch (name) {
      case "request":
        explicitMethod = val().toUpperCase();
        return true;
      case "header":
        addHeader(val());
        return true;
      case "data":
      case "data-raw":
      case "data-ascii":
        data.push(val());
        return true;
      case "data-binary":
        data.push(val());
        return true;
      case "data-urlencode":
        data.push(dataUrlencode(val()));
        return true;
      case "json":
        data.push(val());
        jsonBody = true;
        return true;
      case "form":
        addForm(val(), false);
        return true;
      case "form-string":
        addForm(val(), true);
        return true;
      case "user":
        setBasic(val());
        return true;
      case "oauth2-bearer":
        spec.auth = { type: "bearer", token: val() };
        return true;
      case "user-agent":
        spec.headers.push({ name: "User-Agent", value: val() });
        return true;
      case "referer":
        spec.headers.push({ name: "Referer", value: val() });
        return true;
      case "cookie":
        spec.opts.cookie = val();
        return true;
      case "proxy":
        spec.opts.proxy = val();
        return true;
      case "max-time":
        spec.opts.timeoutSec = Number(val()) || undefined;
        return true;
      case "connect-timeout":
        spec.opts.connectTimeoutSec = Number(val()) || undefined;
        return true;
      case "output":
        spec.opts.outputFile = val();
        return true;
      case "upload-file":
        spec.body = { kind: "binary", text: `@${val()}` };
        if (!explicitMethod) explicitMethod = "PUT";
        return true;
      case "url":
        setUrl(val());
        return true;
      case "url-query":
        queryParts.push(val());
        return true;
      case "head":
        spec.opts.head = true;
        return true;
      case "get":
        useGet = true;
        return true;
      case "location":
      case "location-trusted":
        spec.opts.followRedirects = true;
        return true;
      case "insecure":
        spec.opts.insecure = true;
        return true;
      case "compressed":
        spec.opts.compressed = true;
        return true;
      case "silent":
        spec.opts.silent = true;
        return true;
      case "verbose":
        spec.opts.verbose = true;
        return true;
      case "include":
        spec.opts.includeHeaders = true;
        return true;
      case "http1.0":
        spec.opts.http = "1.0";
        return true;
      case "http1.1":
        spec.opts.http = "1.1";
        return true;
      case "http2":
      case "http2-prior-knowledge":
        spec.opts.http = "2";
        return true;
      case "http3":
      case "http3-only":
        spec.opts.http = "3";
        return true;
      case "show-error":
      case "fail":
      case "globoff":
      case "remote-name":
      case "no-progress-meter":
      case "progress-bar":
      case "ipv4":
      case "ipv6":
      case "no-buffer":
      case "tcp-nodelay":
      case "tr-encoding":
      case "fail-with-body":
      case "remote-header-name":
      case "path-as-is":
        return true;
      default:
        return false;
    }
  }
  function addHeader(h: string): void {
    const m = /^([^:;]+)\s*([:;])\s*(.*)$/s.exec(h);
    if (!m) return void spec.warnings.push(`Header "${h}" has no colon and was ignored.`);
    if (m[2] === ";" && m[3] === "") return void spec.headers.push({ name: m[1].trim(), value: "" });
    if (m[2] === ":" && m[3] === "")
      return void spec.warnings.push(`Header "${m[1].trim()}:" with an empty value removes that header in cURL; it was ignored.`);
    spec.headers.push({ name: m[1].trim(), value: m[3] });
  }
  function setBasic(v: string): void {
    const c = v.indexOf(":");
    spec.auth = { type: "basic", user: c < 0 ? v : v.slice(0, c), pass: c < 0 ? "" : v.slice(c + 1) };
  }
  function addForm(v: string, literal: boolean): void {
    const eq = v.indexOf("=");
    if (eq < 1) return void spec.warnings.push(`Form field "${v}" has no name=value form and was ignored.`);
    const name = v.slice(0, eq);
    let value = v.slice(eq + 1);
    const field: FormField = { name, value };
    if (!literal && value.startsWith("@")) {
      const m = /^@([^;]*)(?:;type=([^;]+))?/.exec(value);
      field.file = m?.[1] ?? value.slice(1);
      field.value = "";
      if (m?.[2]) field.contentType = m[2];
    } else if (!literal && value.startsWith("<")) {
      field.value = value.slice(1);
    } else {
      const m = /^(.*?);type=([^;]+)$/s.exec(value);
      if (m) {
        value = m[1];
        field.value = value;
        field.contentType = m[2];
      }
    }
    spec.body = { kind: "multipart", fields: [...(spec.body.fields ?? []), field] };
  }

  if (!spec.url) return fail("NO_URL", ["No URL found in the cURL command.", "រកមិនឃើញ URL ក្នុងពាក្យបញ្ជា cURL ទេ។"]);
  if (queryParts.length) spec.url += (spec.url.includes("?") ? "&" : "?") + queryParts.join("&");
  if (data.length) {
    const joined = data.join(jsonBody ? "" : "&");
    if (useGet) spec.url += (spec.url.includes("?") ? "&" : "?") + joined;
    else if (spec.body.kind === "multipart") spec.warnings.push("Both -F and -d were given; the -F form parts win.");
    else {
      const ct = getHeader(spec, "content-type")?.toLowerCase() ?? "";
      const looksJson = jsonBody || ct.includes("json") || (!ct && /^\s*[[{]/.test(joined));
      spec.body =
        ct.includes("x-www-form-urlencoded") || (!ct && !looksJson)
          ? { kind: ct ? "form" : "form", text: joined }
          : { kind: looksJson ? "json" : "raw", text: joined };
      if (!ct && jsonBody) {
        spec.headers.push({ name: "Content-Type", value: "application/json" }, { name: "Accept", value: "application/json" });
      }
      if (!ct && !jsonBody && spec.body.kind === "form") spec.body.kind = "form";
    }
  }
  spec.method = explicitMethod ?? (spec.opts.head ? "HEAD" : spec.body.kind !== "none" && !useGet ? "POST" : "GET");
  return spec;
}

// ------------------------------------------------------------------ cURL writer

/** POSIX single-quote escaping; always safe against injection into a shell line. */
export function shq(s: string): string {
  if (s === "") return "''";
  if (/^[A-Za-z0-9_@%+=:,./-]+$/.test(s)) return s;
  return `'${s.replace(/'/g, `'\\''`)}'`;
}

export interface CurlWriteOptions {
  /** `long` flags (`--request`) or `short` (`-X`). */
  flags?: "long" | "short";
  multiline?: boolean;
  /** Replace secret values (Authorization, API keys, passwords) with placeholders. */
  redact?: boolean;
}

const SECRET_HEADER =
  /^(authorization|proxy-authorization|x-api-key|api-key|x-auth-token|x-access-token|cookie|set-cookie|x-gitlab-token|x-csrf-token|x-amz-security-token)$/i;
export const isSecretHeader = (name: string): boolean => SECRET_HEADER.test(name);

/** Writes a RequestSpec as a copyable cURL command (every argument shell-quoted). */
export function toCurl(spec: RequestSpec, o: CurlWriteOptions = {}): string {
  const long = o.flags === "long";
  const parts: string[] = ["curl"];
  const f = (s: string, l: string) => (long ? l : s);
  if (spec.opts.silent) parts.push(f("-s", "--silent"));
  if (spec.opts.verbose) parts.push(f("-v", "--verbose"));
  if (spec.opts.includeHeaders) parts.push(f("-i", "--include"));
  if (spec.opts.followRedirects) parts.push(f("-L", "--location"));
  if (spec.opts.insecure) parts.push(f("-k", "--insecure"));
  if (spec.opts.compressed) parts.push("--compressed");
  if (spec.opts.http) parts.push(spec.opts.http === "2" ? "--http2" : spec.opts.http === "3" ? "--http3" : `--http${spec.opts.http}`);
  if (spec.opts.timeoutSec) parts.push(f("-m", "--max-time"), String(spec.opts.timeoutSec));
  if (spec.opts.connectTimeoutSec) parts.push("--connect-timeout", String(spec.opts.connectTimeoutSec));
  if (spec.opts.proxy) parts.push(f("-x", "--proxy"), shq(spec.opts.proxy));
  const implicitPost = spec.body.kind !== "none" && spec.method === "POST";
  if (spec.method === "HEAD") parts.push(f("-I", "--head"));
  else if (spec.method !== "GET" && !implicitPost) parts.push(f("-X", "--request"), spec.method);
  else if (spec.method === "GET" && spec.body.kind !== "none") parts.push(f("-X", "--request"), "GET");
  const red = (v: string) => (o.redact ? "<redacted>" : v);
  for (const h of spec.headers)
    parts.push(f("-H", "--header"), shq(`${h.name}: ${o.redact && isSecretHeader(h.name) ? "<redacted>" : h.value}`));
  if (spec.auth?.type === "basic") parts.push(f("-u", "--user"), shq(`${spec.auth.user}:${red(spec.auth.pass)}`));
  if (spec.auth?.type === "bearer") parts.push(f("-H", "--header"), shq(`Authorization: Bearer ${red(spec.auth.token)}`));
  if (spec.opts.cookie) parts.push(f("-b", "--cookie"), shq(red(spec.opts.cookie)));
  if (spec.body.kind === "multipart") {
    for (const p of spec.body.fields ?? []) {
      const v = p.file
        ? `${p.name}=@${p.file}${p.contentType ? `;type=${p.contentType}` : ""}`
        : `${p.name}=${p.value}${p.contentType ? `;type=${p.contentType}` : ""}`;
      parts.push(p.file || !/[;<@]/.test(p.value) ? f("-F", "--form") : "--form-string", shq(v));
    }
  } else if (spec.body.kind === "binary") parts.push("--data-binary", shq(spec.body.text ?? ""));
  else if (spec.body.kind !== "none")
    parts.push(spec.body.kind === "json" || spec.body.kind === "raw" ? "--data-raw" : f("-d", "--data"), shq(spec.body.text ?? ""));
  if (spec.opts.outputFile) parts.push(f("-o", "--output"), shq(spec.opts.outputFile));
  parts.push(shq(spec.url));
  if (!o.multiline) return parts.join(" ");
  // one option (plus its value) per line
  const lines: string[] = [];
  let line = "curl";
  for (let i = 1; i < parts.length; i++) {
    const p = parts[i];
    const isFlag = p.startsWith("-");
    const next = parts[i + 1];
    if (isFlag && next !== undefined && !next.startsWith("-")) {
      lines.push(`${line} ${p} ${next}`);
      line = "";
      i++;
    } else if (isFlag) {
      lines.push(`${line} ${p}`);
      line = "";
    } else {
      lines.push(`${line} ${p}`);
      line = "";
    }
    line = "";
  }
  const cleaned = lines.map((l) => l.trim());
  return cleaned.map((l, idx) => (idx === 0 ? l : "  " + l)).join(" \\\n");
}

// ------------------------------------------------------------------ raw HTTP messages

export interface HttpMessage {
  kind: "request" | "response";
  startLine: string;
  method?: string;
  target?: string;
  version: string;
  status?: number;
  reason?: string;
  headers: HeaderPair[];
  body: string;
  warnings: string[];
}

/** Parses a raw HTTP/1.x request or response (CRLF or LF). Headers are kept in order and with duplicates. */
export function parseHttpMessage(text: string): HttpMessage {
  const norm = text.replace(/\r\n/g, "\n").replace(/^\s*\n/, "");
  if (!norm.trim()) return fail("MISSING_INPUT", ERR.empty);
  const split = norm.indexOf("\n\n");
  const head = split < 0 ? norm : norm.slice(0, split);
  const body = split < 0 ? "" : norm.slice(split + 2);
  const lines = head.split("\n");
  const startLine = lines[0].trim();
  const warnings: string[] = [];
  const headers: HeaderPair[] = [];
  for (const l of lines.slice(1)) {
    if (/^[ \t]/.test(l) && headers.length) {
      headers[headers.length - 1].value += " " + l.trim();
      warnings.push("An obsolete folded header line (obs-fold) was joined to the previous header.");
      continue;
    }
    const c = l.indexOf(":");
    if (c < 1) {
      if (l.trim()) warnings.push(`Header line "${l}" has no colon and was ignored.`);
      continue;
    }
    const name = l.slice(0, c);
    if (/\s/.test(name)) warnings.push(`Header name "${name}" contains whitespace (invalid per RFC 9110).`);
    headers.push({ name: name.trim(), value: l.slice(c + 1).trim() });
  }
  const resp = /^HTTP\/(\d(?:\.\d)?)\s+(\d{3})\s*(.*)$/i.exec(startLine);
  if (resp)
    return {
      kind: "response",
      startLine,
      version: resp[1],
      status: Number(resp[2]),
      reason: resp[3],
      headers,
      body,
      warnings: [...new Set(warnings)],
    };
  const req = /^([A-Za-z]+)\s+(\S+)\s+HTTP\/(\d(?:\.\d)?)$/i.exec(startLine);
  if (req)
    return {
      kind: "request",
      startLine,
      method: req[1].toUpperCase(),
      target: req[2],
      version: req[3],
      headers,
      body,
      warnings: [...new Set(warnings)],
    };
  const loose = /^([A-Za-z]+)\s+(\S+)$/.exec(startLine);
  if (loose) {
    warnings.push("The request line has no HTTP version; HTTP/1.1 was assumed.");
    return { kind: "request", startLine, method: loose[1].toUpperCase(), target: loose[2], version: "1.1", headers, body, warnings };
  }
  return fail("BAD_HTTP", [
    "The first line is neither a request line (METHOD /path HTTP/1.1) nor a status line (HTTP/1.1 200 OK).",
    "បន្ទាត់ដំបូងមិនមែនជាបន្ទាត់សំណើ ឬបន្ទាត់ស្ថានភាព HTTP ទេ។",
  ]);
}

/** Converts a raw HTTP request message into a RequestSpec (the Host header and target make the URL). */
export function httpMessageToSpec(msg: HttpMessage, defaultScheme = "https"): RequestSpec {
  if (msg.kind !== "request") return fail("BAD_HTTP", ["This is an HTTP response, not a request.", "នេះជាការឆ្លើយតប HTTP មិនមែនសំណើទេ។"]);
  const spec = emptyRequest();
  spec.method = msg.method ?? "GET";
  const host = msg.headers.find((h) => h.name.toLowerCase() === "host")?.value;
  const target = msg.target ?? "/";
  if (/^https?:\/\//i.test(target)) spec.url = target;
  else if (host) spec.url = `${defaultScheme}://${host}${target.startsWith("/") ? "" : "/"}${target}`;
  else {
    spec.url = target;
    spec.warnings.push("No Host header: the URL is only the request target.");
  }
  spec.headers = msg.headers.filter((h) => !["host", "content-length", "connection", "transfer-encoding"].includes(h.name.toLowerCase()));
  spec.warnings.push(...msg.warnings);
  if (msg.body) {
    const ct = (msg.headers.find((h) => h.name.toLowerCase() === "content-type")?.value ?? "").toLowerCase();
    spec.body = {
      kind: ct.includes("json") ? "json" : ct.includes("x-www-form-urlencoded") ? "form" : "raw",
      text: msg.body.replace(/\n$/, ""),
    };
  }
  return spec;
}

/** Writes a RequestSpec as a raw HTTP/1.1 request message. */
export function toRawHttp(spec: RequestSpec, version = "1.1"): string {
  let u: URL | null = null;
  try {
    u = new URL(spec.url);
  } catch {
    /* relative target */
  }
  const target = u ? `${u.pathname}${u.search}` || "/" : spec.url;
  const headers = effectiveHeaders(spec);
  const lines = [`${spec.method} ${target} HTTP/${version}`];
  if (u && !headers.some((h) => h.name.toLowerCase() === "host")) lines.push(`Host: ${u.host}`);
  for (const h of headers) lines.push(`${h.name}: ${h.value}`);
  const body = spec.body.kind === "multipart" ? "" : (spec.body.text ?? "");
  if (body && !headers.some((h) => h.name.toLowerCase() === "content-length"))
    lines.push(`Content-Length: ${new TextEncoder().encode(body).length}`);
  return lines.join("\r\n") + "\r\n\r\n" + body;
}

/** Normalises any supported request text (cURL, raw HTTP, JSON request spec) into a RequestSpec. */
export function parseAnyRequest(text: string): RequestSpec {
  const t = text.trim();
  if (!t) return fail("MISSING_INPUT", ERR.empty);
  if (/^(\$\s*)?(sudo\s+)?(\S*\/)?curl(\.exe)?\s/i.test(t)) return parseCurl(t);
  if (t.startsWith("{")) return specFromJson(t);
  return httpMessageToSpec(parseHttpMessage(t));
}

/** `{ "method": "POST", "url": "...", "headers": {..} | [{name,value}], "body": <string|object>, "auth": {...} }`. */
export function specFromJson(text: string): RequestSpec {
  let j: Record<string, unknown>;
  try {
    j = JSON.parse(text) as Record<string, unknown>;
  } catch (e) {
    return fail("INVALID_JSON", ERR.badJson, { detail: e instanceof Error ? e.message : String(e) });
  }
  const spec = emptyRequest();
  spec.method = String(j.method ?? "GET").toUpperCase();
  spec.url = String(j.url ?? "");
  const h = j.headers;
  if (Array.isArray(h))
    for (const x of h as { name?: string; key?: string; value?: unknown }[])
      spec.headers.push({ name: String(x.name ?? x.key ?? ""), value: String(x.value ?? "") });
  else if (h && typeof h === "object")
    for (const [k, v] of Object.entries(h as Record<string, unknown>)) spec.headers.push({ name: k, value: String(v) });
  const b = j.body;
  if (typeof b === "string") spec.body = { kind: /^\s*[[{]/.test(b) ? "json" : "raw", text: b };
  else if (b !== undefined && b !== null) spec.body = { kind: "json", text: JSON.stringify(b) };
  const a = j.auth as { type?: string; user?: string; username?: string; pass?: string; password?: string; token?: string } | undefined;
  if (a?.type === "basic")
    spec.auth = { type: "basic", user: String(a.user ?? a.username ?? ""), pass: String(a.pass ?? a.password ?? "") };
  if (a?.type === "bearer") spec.auth = { type: "bearer", token: String(a.token ?? "") };
  if (!spec.url) return fail("NO_URL", ["The request has no url.", "សំណើមិនមាន url ទេ។"]);
  return spec;
}

/** The addresses the request forms are prefilled with: nothing real answers there, so Run only previews the request, with no network. */
const PLACEHOLDER_TARGETS = new Set([
  "https://api.example.com/graphql",
  "wss://api.example.com/graphql",
  "https://api.example.com/v1/payments",
  "https://api.example.com/v1/orders",
]);
export const isPlaceholderTarget = (url: string): boolean => PLACEHOLDER_TARGETS.has(url);
export const PLACEHOLDER_NOTE = "This is the example address: enter your own endpoint to send the request.";

/** Validates and returns a URL; only http(s) are accepted for sending. */
export function parseHttpUrl(url: string): URL {
  let u: URL;
  try {
    u = new URL(url);
  } catch (e) {
    return fail("BAD_URL", ERR.badUrl, { detail: e instanceof Error ? e.message : String(e) });
  }
  if (u.protocol !== "http:" && u.protocol !== "https:") return fail("BAD_URL", ERR.badUrl, { detail: `scheme ${u.protocol}` });
  return u;
}
