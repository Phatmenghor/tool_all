/* All 20 API & Integration Tools (100% browser-side, port of api_tools.py). */
import { hmac } from "@noble/hashes/hmac.js";
import { sha256 } from "@noble/hashes/sha2.js";
import { dump as yamlDump, load as yamlLoad } from "js-yaml";
import catalog from "../../../../../shadowtools-backend/src/main/resources/catalog/api-integration-tools.json";
import { b64encode, hexOf } from "../dev/encoding";
import { WEEKDAYS, addDays, daysInMonth, iso, parseIsoDate, toOrdinal, weekday } from "../shared/dates";
import { pyRound } from "../shared/py";
import { PyRandom, Rng } from "../shared/py-random";
import { linesOf, xErr, xkitEngine } from "../shared/xkit";

const utf8 = (s: string) => new TextEncoder().encode(s);
const utf8Len = (s: string) => utf8(s).length;
const rPy = (x: number, nd = 0) => Number(pyRound(x, nd));
const fN = (x: number, nd: number) => rPy(x, nd).toFixed(nd);

function b64UrlNoPad(bytes: Uint8Array): string {
  return b64encode(bytes).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function tokenUrlsafe(nBytes: number): string {
  const buf = new Uint8Array(nBytes);
  crypto.getRandomValues(buf);
  return b64UrlNoPad(buf);
}

function pyQuote(s: string, safe = "/"): string {
  return encodeURIComponent(s).replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`).replace(/%2F/g, safe.includes("/") ? "/" : "%2F");
}

function pyQuotePlus(s: string): string {
  return encodeURIComponent(s)
    .replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`)
    .replace(/%20/g, "+");
}

function parseQsl(raw: string): [string, string][] {
  const s = raw.trim().replace(/^\?/, "");
  if (!s) return [];
  const out: [string, string][] = [];
  for (const part of s.split("&")) {
    if (!part) continue;
    const idx = part.indexOf("=");
    const kRaw = idx === -1 ? part : part.slice(0, idx);
    const vRaw = idx === -1 ? "" : part.slice(idx + 1);
    const dec = (x: string) => {
      try {
        return decodeURIComponent(x.replace(/\+/g, " "));
      } catch {
        return x.replace(/\+/g, " ");
      }
    };
    out.push([dec(kRaw), dec(vRaw)]);
  }
  return out;
}

function shlexQuote(s: string): string {
  if (s === "") return "''";
  if (/^[A-Za-z0-9_@%+=:,./-]+$/.test(s)) return s;
  return `'${s.replace(/'/g, "'\"'\"'")}'`;
}

function shlexSplit(s: string): string[] {
  const out: string[] = [];
  let cur = "";
  let inToken = false;
  let quote: "'" | '"' | null = null;
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (quote === "'") {
      if (ch === "'") quote = null;
      else cur += ch;
      inToken = true;
    } else if (quote === '"') {
      if (ch === '"') quote = null;
      else if (ch === "\\" && i + 1 < s.length && ['"', "\\", "$", "`", "\n"].includes(s[i + 1])) {
        const nxt = s[++i];
        if (nxt !== "\n") cur += nxt;
      } else cur += ch;
      inToken = true;
    } else if (/\s/.test(ch)) {
      if (inToken) {
        out.push(cur);
        cur = "";
        inToken = false;
      }
    } else if (ch === "'" || ch === '"') {
      quote = ch;
      inToken = true;
    } else if (ch === "\\") {
      if (i + 1 < s.length) {
        const nxt = s[++i];
        if (nxt !== "\n") cur += nxt;
      }
      inToken = true;
    } else {
      cur += ch;
      inToken = true;
    }
  }
  if (quote !== null) throw new Error("No closing quotation");
  if (inToken) out.push(cur);
  return out;
}

function loadAny(raw: string, label = "The document"): unknown {
  const s = raw.trim();
  if (!s) throw xErr("EMPTY_INPUT", "Please paste something first.");
  try {
    return s[0] === "{" || s[0] === "[" ? JSON.parse(s) : yamlLoad(s);
  } catch (e: any) {
    const msg = String(e?.message ?? e).split(/\r?\n/)[0].slice(0, 120);
    throw xErr("INVALID_DOCUMENT", `${label} is not valid JSON or YAML: ${msg}`);
  }
}

function jsonIn(raw: string, label = "The JSON"): unknown {
  try {
    return JSON.parse(raw);
  } catch (e: any) {
    throw xErr("INVALID_JSON", `${label} could not be read: ${String(e?.message ?? e).slice(0, 100)}`);
  }
}

function pyRepr(o: unknown, ind = 0): string {
  const pad = "    ".repeat(ind + 1);
  if (o !== null && typeof o === "object" && !Array.isArray(o)) {
    const entries = Object.entries(o);
    if (!entries.length) return "{}";
    return `{\n${entries.map(([k, v]) => `${pad}${JSON.stringify(k)}: ${pyRepr(v, ind + 1)}`).join(",\n")}\n${"    ".repeat(ind)}}`;
  }
  if (Array.isArray(o)) {
    if (!o.length) return "[]";
    return `[\n${o.map((v) => `${pad}${pyRepr(v, ind + 1)}`).join(",\n")}\n${"    ".repeat(ind)}]`;
  }
  if (o === true) return "True";
  if (o === false) return "False";
  if (o === null) return "None";
  return JSON.stringify(o);
}

const METHODS = ["GET", "POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS"] as const;

interface ReqModel {
  method: string;
  url: string;
  headers: [string, string][];
  body: string | null;
  auth: [string, string] | null;
}

function parseCurl(cmd: string): ReqModel {
  const normalized = cmd.trim().replace(/\\\r?\n/g, " ");
  let toks: string[];
  try {
    toks = shlexSplit(normalized);
  } catch {
    throw xErr("INVALID_CURL", "A quote in the curl command is not closed.");
  }
  if (!toks.length || toks[0] !== "curl") {
    throw xErr("INVALID_CURL", "The command must start with the word curl.");
  }
  let method: string | null = null;
  let url: string | null = null;
  const headers: [string, string][] = [];
  let auth: [string, string] | null = null;
  const data: string[] = [];
  const takes: Record<string, string> = {
    "-X": "m", "--request": "m", "-H": "h", "--header": "h",
    "-d": "d", "--data": "d", "--data-raw": "d", "--data-binary": "d", "--data-ascii": "d", "--data-urlencode": "d",
    "--json": "j", "-u": "u", "--user": "u", "-A": "a", "--user-agent": "a",
    "-b": "c", "--cookie": "c", "-e": "r", "--referer": "r", "--url": "url",
    "-o": "skip", "--output": "skip", "-m": "skip", "--max-time": "skip", "--connect-timeout": "skip", "-x": "skip", "--proxy": "skip",
  };
  let i = 1;
  while (i < toks.length) {
    const t = toks[i];
    if (t === "-F" || t === "--form" || t === "--form-string") {
      throw xErr("MULTIPART_NOT_SUPPORTED", "Multipart forms (-F) are not converted. Use the form builder tool or write the multipart part by hand.");
    }
    if (t.includes("=") && t.startsWith("--") && t.split("=", 1)[0] in takes) {
      const idx = t.indexOf("=");
      toks.splice(i, 1, t.slice(0, idx), t.slice(idx + 1));
      continue;
    }
    if (t in takes) {
      if (i + 1 >= toks.length) throw xErr("INVALID_CURL", `The option ${t} needs a value.`);
      const v = toks[i + 1];
      const k = takes[t];
      i += 2;
      if (k === "m") method = v.toUpperCase();
      else if (k === "h") {
        const idx = v.indexOf(":");
        if (idx === -1) throw xErr("INVALID_CURL", `The header '${v.slice(0, 30)}' needs a colon, like Name: value.`);
        headers.push([v.slice(0, idx).trim(), v.slice(idx + 1).trim()]);
      } else if (k === "d") data.push(v);
      else if (k === "j") {
        data.push(v);
        headers.push(["Content-Type", "application/json"], ["Accept", "application/json"]);
      } else if (k === "u") {
        const idx = v.indexOf(":");
        auth = idx !== -1 ? [v.slice(0, idx), v.slice(idx + 1)] : [v, ""];
      } else if (k === "a") headers.push(["User-Agent", v]);
      else if (k === "c") headers.push(["Cookie", v]);
      else if (k === "r") headers.push(["Referer", v]);
      else if (k === "url") url = v;
      continue;
    }
    if (t === "-I" || t === "--head") method = "HEAD";
    else if (t.startsWith("-") && t.length > 1) {
      // ignore flag
    } else if (url === null) {
      url = t;
    }
    i += 1;
  }
  if (!url) throw xErr("INVALID_CURL", "No URL was found in the curl command.");
  if (!/^https?:\/\//i.test(url) && !url.includes("{{")) url = `http://${url}`;
  const body = data.length ? data.join("&") : null;
  const finalMethod = method ?? (body !== null ? "POST" : "GET");
  if (!METHODS.includes(finalMethod as any)) {
    throw xErr("INVALID_CURL", `The method '${finalMethod.slice(0, 12)}' is not supported.`);
  }
  return { method: finalMethod, url, headers, body, auth };
}

function hdrVal(req: ReqModel, name: string): string | null {
  const low = name.toLowerCase();
  for (const [k, v] of req.headers) {
    if (k.toLowerCase() === low) return v;
  }
  return null;
}

function allHeaders(req: ReqModel): [string, string][] {
  const h = [...req.headers];
  if (req.auth && hdrVal(req, "Authorization") === null) {
    h.push(["Authorization", `Basic ${b64encode(utf8(req.auth.join(":")))}`]);
  }
  return h;
}

function snippet(req: ReqModel, lang: string): string {
  const { method: m, url, body } = req;
  const hs = allHeaders(req);
  const isJson = body !== null && (hdrVal(req, "Content-Type") ?? "").includes("json");
  let parsed: unknown = null;
  if (isJson && body !== null) {
    try {
      parsed = JSON.parse(body);
    } catch {
      parsed = null;
    }
  }
  const q = (s: unknown) => JSON.stringify(s);
  if (lang === "curl") {
    const parts = [
      `curl${m !== "GET" ? ` -X ${m}` : ""} ${shlexQuote(url)}`,
      ...req.headers.map(([k, v]) => `  -H ${shlexQuote(`${k}: ${v}`)}`),
    ];
    if (req.auth) parts.push(`  -u ${shlexQuote(req.auth.join(":"))}`);
    if (body !== null) parts.push(`  -d ${shlexQuote(body)}`);
    return parts.join(" \\\n");
  }
  if (lang === "python") {
    const a = [`    ${q(url)},`];
    if (req.headers.length) a.push(`    headers=${pyRepr(Object.fromEntries(req.headers), 1)},`);
    if (parsed !== null && typeof parsed === "object") a.push(`    json=${pyRepr(parsed, 1)},`);
    else if (body !== null) a.push(`    data=${q(body)},`);
    if (req.auth) a.push(`    auth=(${q(req.auth[0])}, ${q(req.auth[1])}),`);
    return `import requests\n\nresponse = requests.${m.toLowerCase()}(\n${a.join("\n")}\n)\nprint(response.status_code)\nprint(response.text)\n`;
  }
  if (lang === "fetch") {
    const o = [`  method: ${q(m)},`];
    if (hs.length) o.push(`  headers: ${JSON.stringify(Object.fromEntries(hs), null, 2).replace(/\n/g, "\n  ")},`);
    if (body !== null) o.push(`  body: ${q(body)},`);
    return `const response = await fetch(${q(url)}, {\n${o.join("\n")}\n});\nconsole.log(response.status);\nconsole.log(await response.text());\n`;
  }
  if (lang === "axios") {
    const o = [`  method: ${q(m.toLowerCase())},`, `  url: ${q(url)},`];
    if (hs.length) o.push(`  headers: ${JSON.stringify(Object.fromEntries(hs), null, 2).replace(/\n/g, "\n  ")},`);
    if (parsed !== null) o.push(`  data: ${JSON.stringify(parsed, null, 2).replace(/\n/g, "\n  ")},`);
    else if (body !== null) o.push(`  data: ${q(body)},`);
    return `import axios from "axios";\n\nconst response = await axios({\n${o.join("\n")}\n});\nconsole.log(response.data);\n`;
  }
  if (lang === "go") {
    const br = body !== null ? `strings.NewReader(${q(body)})` : "nil";
    const imp = ['"fmt"', '"io"', '"net/http"', ...(body !== null ? ['"strings"'] : [])];
    let s = `package main\n\nimport (\n${imp.map((x) => `\t${x}\n`).join("")})\n\nfunc main() {\n`;
    s += `\treq, err := http.NewRequest(${q(m)}, ${q(url)}, ${br})\n\tif err != nil {\n\t\tpanic(err)\n\t}\n`;
    s += hs.map(([k, v]) => `\treq.Header.Set(${q(k)}, ${q(v)})\n`).join("");
    s += `\tresp, err := http.DefaultClient.Do(req)\n\tif err != nil {\n\t\tpanic(err)\n\t}\n\tdefer resp.Body.Close()\n\tout, _ := io.ReadAll(resp.Body)\n\tfmt.Println(resp.Status)\n\tfmt.Println(string(out))\n}\n`;
    return s;
  }
  if (lang === "php") {
    const esc = (s: string) => `'${s.replace(/\\/g, "\\\\").replace(/'/g, "\\'")}'`;
    const o = [`    CURLOPT_CUSTOMREQUEST => ${esc(m)},`, "    CURLOPT_RETURNTRANSFER => true,"];
    if (hs.length) o.push(`    CURLOPT_HTTPHEADER => [${hs.map(([k, v]) => esc(`${k}: ${v}`)).join(", ")}],`);
    if (body !== null) o.push(`    CURLOPT_POSTFIELDS => ${esc(body)},`);
    return `<?php\n$ch = curl_init(${esc(url)});\ncurl_setopt_array($ch, [\n${o.join("\n")}\n]);\n$response = curl_exec($ch);\n$status = curl_getinfo($ch, CURLINFO_HTTP_CODE);\ncurl_close($ch);\necho $status . "\\n" . $response;\n`;
  }
  if (lang === "java") {
    const pub = body !== null ? `HttpRequest.BodyPublishers.ofString(${q(body)})` : "HttpRequest.BodyPublishers.noBody()";
    let s = "import java.net.URI;\nimport java.net.http.HttpClient;\nimport java.net.http.HttpRequest;\nimport java.net.http.HttpResponse;\n\npublic class Main {\n    public static void main(String[] args) throws Exception {\n        HttpClient client = HttpClient.newHttpClient();\n        HttpRequest request = HttpRequest.newBuilder()\n";
    s += `            .uri(URI.create(${q(url)}))\n${hs.map(([k, v]) => `            .header(${q(k)}, ${q(v)})\n`).join("")}`;
    s += `            .method(${q(m)}, ${pub})\n            .build();\n        HttpResponse<String> response = client.send(request, HttpResponse.BodyHandlers.ofString());\n        System.out.println(response.statusCode());\n        System.out.println(response.body());\n    }\n}\n`;
    return s;
  }
  throw xErr("UNKNOWN_LANGUAGE", "Unknown output language.");
}

const OA_METHODS = new Set(["get", "put", "post", "delete", "options", "head", "patch", "trace"]);

function* postmanItems(items: unknown[], folder = ""): Generator<[string, string, Record<string, any>]> {
  for (const it of items ?? []) {
    if (!it || typeof it !== "object" || Array.isArray(it)) continue;
    const obj = it as Record<string, any>;
    if ("item" in obj) {
      yield* postmanItems(obj.item, (folder ? `${folder}/` : "") + String(obj.name ?? ""));
    } else if (obj.request && typeof obj.request === "object" && !Array.isArray(obj.request)) {
      yield [folder, String(obj.name ?? "request"), obj.request];
    }
  }
}

function postmanReq(r: Record<string, any>): [ReqModel, string] {
  const url = r.url;
  let raw = typeof url === "string" ? url : url?.raw ?? "";
  if (!raw && url && typeof url === "object") {
    const host = Array.isArray(url.host) ? url.host.join(".") : String(url.host ?? "");
    raw = (host ? `${url.protocol ?? "https"}://` : "") + host + "/" + (url.path ?? []).join("/");
  }
  const heads: [string, string][] = (r.header ?? [])
    .filter((h: any) => h && typeof h === "object" && !h.disabled)
    .map((h: any) => [String(h.key ?? ""), String(h.value ?? "")]);
  let body: string | null = null;
  let note = "";
  const b = r.body ?? {};
  if (b.mode === "raw") {
    body = b.raw ?? null;
    if (b.options?.raw?.language === "json" && !heads.some(([k]) => k.toLowerCase() === "content-type")) {
      heads.push(["Content-Type", "application/json"]);
    }
  } else if (b.mode === "urlencoded") {
    body = (b.urlencoded ?? [])
      .filter((x: any) => !x.disabled)
      .map((x: any) => `${pyQuotePlus(String(x.key ?? ""))}=${pyQuotePlus(String(x.value ?? ""))}`)
      .join("&");
    heads.push(["Content-Type", "application/x-www-form-urlencoded"]);
  } else if (b.mode === "formdata") {
    note = "multipart form-data body skipped";
  }
  let auth: [string, string] | null = null;
  const a = r.auth ?? {};
  if (a.type === "basic") {
    const kv = Object.fromEntries((a.basic ?? []).map((x: any) => [x.key, x.value]));
    auth = [String(kv.username ?? ""), String(kv.password ?? "")];
  } else if (a.type === "bearer") {
    const kv = Object.fromEntries((a.bearer ?? []).map((x: any) => [x.key, x.value]));
    heads.push(["Authorization", `Bearer ${kv.token ?? ""}`]);
  }
  return [{ method: String(r.method ?? "GET").toUpperCase(), url: raw, headers: heads, body, auth }, note];
}

function timingSafeEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}

const GQL_TOK = /\s+|,|#[^\n]*|"""(?:[^"\\]|\\.|"(?!""))*"""|"(?:[^"\\\n]|\\.)*"|\.\.\.|[!$&():=@[\]{|}]|-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?|[_A-Za-z][_0-9A-Za-z]*/y;
const VALUE_END = /^([_A-Za-z]\w*|"[\s\S]*"|-?\d.*|\]|\}|\)|!)$/;
const ITEM_START = /^([_A-Za-z]\w*|\$|"[\s\S]*"|-?\d.*|\[|\{)$/;

function gqlTokens(src: string): string[] {
  let pos = 0;
  const out: string[] = [];
  while (pos < src.length) {
    GQL_TOK.lastIndex = pos;
    const m = GQL_TOK.exec(src);
    if (!m) throw xErr("INVALID_GRAPHQL", `Unexpected character '${src[pos]}' at position ${pos}.`);
    const t = m[0];
    pos = GQL_TOK.lastIndex;
    if (/^\s+$/.test(t) || t === "," || t.startsWith("#")) continue;
    out.push(t);
  }
  let depth = 0;
  for (const t of out) {
    if (t.length === 1 && "{([})]" .includes(t)) {
      depth += "{([".includes(t) ? 1 : -1;
    }
    if (depth < 0) throw xErr("INVALID_GRAPHQL", "A closing bracket has no matching opening bracket.");
  }
  if (depth) throw xErr("INVALID_GRAPHQL", "A bracket is not closed.");
  if (!out.length) throw xErr("EMPTY_INPUT", "Please paste a GraphQL document.");
  return out;
}

function gqlMinify(toks: string[]): string {
  const out: string[] = [];
  for (const t of toks) {
    if (out.length && /\w/.test(out[out.length - 1].slice(-1)) && /\w/.test(t[0])) out.push(" ");
    out.push(t);
  }
  return out.join("");
}

function gqlFormat(toks: string[], width = 2): string {
  const out: string[] = [];
  let line = "";
  let depth = 0;
  const stack: [string, boolean][] = [];
  const pad = () => " ".repeat(width * depth);
  const flush = () => {
    if (line.trim()) out.push(line.replace(/\s+$/, ""));
    line = "";
  };
  for (let i = 0; i < toks.length; i++) {
    const t = toks[i];
    const prev = i > 0 ? toks[i - 1] : null;
    const pp = i > 1 ? toks[i - 2] : null;
    const nxt = i + 1 < toks.length ? toks[i + 1] : null;
    const inline = stack.some((s) => s[0] === "(" || s[0] === "[" || s[1]);
    if (t === "(" || t === "[") {
      line += (line ? "" : pad()) + t;
      stack.push([t, true]);
      continue;
    }
    if (t === ")" || t === "]") {
      stack.pop();
      line += t;
      continue;
    }
    if (t === "{") {
      if (inline) {
        line += "{";
        stack.push(["{", true]);
      } else {
        line = line ? `${line} {` : `${pad()}{`;
        flush();
        depth += 1;
        stack.push(["{", false]);
      }
      continue;
    }
    if (t === "}") {
      const s = stack.pop()!;
      if (s[1]) {
        line += "}";
      } else {
        flush();
        depth -= 1;
        line = `${pad()}}`;
        flush();
        if (depth === 0 && nxt) out.push("");
      }
      continue;
    }
    if (inline) {
      if (t === ":") line += ": ";
      else if (t === "=") line += " = ";
      else {
        if (prev !== null && !["(", "[", "{", ":", "$", "="].includes(prev) && VALUE_END.test(prev) && ITEM_START.test(t)) {
          line += ", ";
        } else if (prev === "!" && t === "$") {
          line += ", ";
        }
        line += t;
      }
      continue;
    }
    if (!line) {
      line = pad() + t;
      continue;
    }
    const newline =
      depth > 0 &&
      prev !== null &&
      ![":", "@", "...", "$"].includes(prev) &&
      !(prev === "on" && pp === "...") &&
      ![":", "@", "!", "="].includes(t) &&
      VALUE_END.test(prev);
    if (newline) {
      flush();
      line = pad() + t;
    } else if (t === ":") {
      line += ":";
    } else if (t === "@" || t === "...") {
      line += (prev !== "(" ? " " : "") + t;
    } else if (prev === "...") {
      line += t === "on" ? ` ${t}` : t;
    } else if (prev === ":") {
      line += ` ${t}`;
    } else if (prev === "@" || prev === "$" || t === "!") {
      line += t;
    } else {
      line += ` ${t}`;
    }
  }
  flush();
  return out.join("\n");
}

function gqlOps(toks: string[]): [string, string][] {
  const ops: [string, string][] = [];
  let depth = 0;
  for (let i = 0; i < toks.length; i++) {
    const t = toks[i];
    if ("{([".includes(t)) depth += 1;
    else if ("})]".includes(t)) depth -= 1;
    else if (depth === 0 && ["query", "mutation", "subscription", "fragment"].includes(t) && i + 1 < toks.length) {
      const n = toks[i + 1];
      ops.push([t, /^[_A-Za-z]\w*$/.test(n) ? n : "(anonymous)"]);
    } else if (depth === 0 && t === "{" && (i === 0 || toks[i - 1] === "}")) {
      ops.push(["query", "(anonymous)"]);
    }
  }
  return ops;
}

const TS_SCALAR: Record<string, string> = { String: "string", ID: "string", Int: "number", Float: "number", Boolean: "boolean" };

function tsType(tRaw: string, nullableStyle: string, scalars: Record<string, string>): string {
  let t = tRaw.trim();
  const nonnull = t.endsWith("!");
  if (nonnull) t = t.slice(0, -1);
  let base: string;
  if (t.startsWith("[")) {
    const inner = tsType(t.slice(1, t.lastIndexOf("]")), nullableStyle, scalars);
    base = inner.includes("|") ? `Array<${inner}>` : `${inner}[]`;
  } else {
    base = TS_SCALAR[t] ?? scalars[t] ?? t;
  }
  return nonnull ? base : nullableStyle === "null" ? `${base} | null` : base;
}

const FMT: [string, RegExp][] = [
  ["date-time", /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})?$/],
  ["date", /^\d{4}-\d{2}-\d{2}$/],
  ["uuid", /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/],
  ["email", /^[^@\s]+@[^@\s]+\.[^@\s]+$/],
  ["uri", /^https?:\/\/\S+$/],
];

const pascal = (s: string) =>
  s
    .split(/[^A-Za-z0-9]+/)
    .filter(Boolean)
    .map((w) => w[0].toUpperCase() + w.slice(1))
    .join("") || "Item";

function mergeSchema(a: Record<string, any>, b: Record<string, any>): Record<string, any> {
  if (JSON.stringify(a) === JSON.stringify(b)) return a;
  if ("properties" in a && "properties" in b) {
    const props: Record<string, any> = {};
    for (const k of [...Object.keys(a.properties), ...Object.keys(b.properties).filter((k2) => !(k2 in a.properties))]) {
      if (k in a.properties && k in b.properties) props[k] = mergeSchema(a.properties[k], b.properties[k]);
      else props[k] = a.properties[k] ?? b.properties[k];
    }
    const out: Record<string, any> = { type: "object", properties: props };
    const req = (a.required ?? []).filter((k: string) => (b.required ?? []).includes(k));
    if (req.length) out.required = req;
    return out;
  }
  if (a.nullable && Object.keys(a).length === 1) return { ...b, nullable: true };
  if (b.nullable && Object.keys(b).length === 1) return { ...a, nullable: true };
  if ((a.type === "integer" && b.type === "number") || (a.type === "number" && b.type === "integer")) return { type: "number" };
  if (a.type === b.type && ["string", "integer", "number", "boolean"].includes(a.type)) {
    return a.format && a.format === b.format ? { type: a.type, format: a.format } : { type: a.type };
  }
  return { oneOf: [a, b] };
}

function inferSchema(v: unknown, name: string, comps: Record<string, any>, hoist: boolean, example: boolean, depth = 0): Record<string, any> {
  if (depth > 12) throw xErr("TOO_DEEP", "The JSON is nested more than 12 levels deep.");
  if (v === null) return { nullable: true };
  let s: Record<string, any>;
  if (typeof v === "boolean") s = { type: "boolean" };
  else if (typeof v === "number") {
    if (Number.isInteger(v)) s = Math.abs(v) > 2 ** 31 - 1 ? { type: "integer", format: "int64" } : { type: "integer" };
    else s = { type: "number" };
  } else if (typeof v === "string") {
    s = { type: "string" };
    for (const [f, rx] of FMT) {
      if (rx.test(v)) {
        s.format = f;
        break;
      }
    }
  } else if (Array.isArray(v)) {
    const items = v.slice(0, 50).map((x) => inferSchema(x, name, comps, false, false, depth + 1));
    let it = items[0] ?? {};
    for (const x of items.slice(1)) it = mergeSchema(it, x);
    if (hoist && it.type === "object") {
      const nm = `${pascal(name)}Item`;
      comps[nm] = it;
      it = { $ref: `#/components/schemas/${nm}` };
    }
    return { type: "array", items: it };
  } else if (typeof v === "object") {
    const obj = v as Record<string, unknown>;
    const props: Record<string, any> = {};
    for (const [k, x] of Object.entries(obj)) props[k] = inferSchema(x, k, comps, hoist, example, depth + 1);
    s = { type: "object", properties: props };
    const req = Object.entries(obj).filter(([, x]) => x !== null).map(([k]) => k);
    if (req.length) s.required = req;
    if (hoist && depth > 0) {
      const nm = pascal(name);
      comps[nm] = s;
      return { $ref: `#/components/schemas/${nm}` };
    }
    return s;
  } else {
    s = { type: "string" };
  }
  if (example && (typeof v === "string" || typeof v === "number" || typeof v === "boolean")) s.example = v;
  return s;
}

const CC_PRESETS: Record<string, Record<string, any>> = {
  immutable: { vis: "public", max_age: 31536000, s_maxage: 0, swr: 0, sie: 0, no_cache: false, no_store: false, must: false, immutable: true },
  revalidate: { vis: "public", max_age: 0, s_maxage: 0, swr: 0, sie: 0, no_cache: false, no_store: false, must: true, immutable: false },
  "api-private": { vis: "private", max_age: 0, s_maxage: 0, swr: 0, sie: 0, no_cache: true, no_store: false, must: false, immutable: false },
  "no-store": { vis: "none", max_age: 0, s_maxage: 0, swr: 0, sie: 0, no_cache: false, no_store: true, must: false, immutable: false },
  "cdn-swr": { vis: "public", max_age: 60, s_maxage: 600, swr: 86400, sie: 86400, no_cache: false, no_store: false, must: false, immutable: false },
};

function stripProto(src: string): string {
  return src.replace(/\/\/[^\n]*|\/\*[\s\S]*?\*\//g, "");
}

function protoItems(body: string): [string, string, string | null][] {
  const out: [string, string, string | null][] = [];
  let buf = "";
  let i = 0;
  const n = body.length;
  while (i < n) {
    const c = body[i];
    if (c === "{") {
      let depth = 1;
      let j = i + 1;
      while (j < n && depth) {
        if (body[j] === "{") depth += 1;
        else if (body[j] === "}") depth -= 1;
        j += 1;
      }
      if (depth) throw xErr("INVALID_PROTO", "A { is not closed.");
      out.push(["block", buf.trim(), body.slice(i + 1, j - 1)]);
      buf = "";
      i = j;
      if (i < n && body[i] === ";") i += 1;
    } else if (c === ";") {
      out.push(["stmt", buf.trim(), null]);
      buf = "";
      i += 1;
    } else {
      buf += c;
      i += 1;
    }
  }
  if (buf.trim()) out.push(["stmt", buf.trim(), null]);
  return out;
}

interface ProtoMsg {
  name: string;
  fields: [string, string, string, number][];
  nested: Record<string, ProtoMsg>;
  enums: Record<string, string[]>;
}

function protoMsg(body: string, name: string): ProtoMsg {
  const m: ProtoMsg = { name, fields: [], nested: {}, enums: {} };
  for (const [kind, head, inner] of protoItems(body)) {
    if (kind === "block") {
      const hm = /^(message|enum|oneof)\s+(\w+)/.exec(head);
      if (!hm) continue;
      if (hm[1] === "message") m.nested[hm[2]] = protoMsg(inner!, hm[2]);
      else if (hm[1] === "enum") {
        const vals: string[] = [];
        for (const [k2, h2] of protoItems(inner!)) {
          const em = /^(\w+)\s*=\s*(-?\d+)/.exec(h2);
          if (k2 === "stmt" && em && !h2.startsWith("option")) vals.push(em[1]);
        }
        m.enums[hm[2]] = vals;
      } else {
        for (const [, h2] of protoItems(inner!)) {
          const fm = /^([\w.]+)\s+(\w+)\s*=\s*(\d+)/.exec(h2);
          if (fm) m.fields.push(["oneof", fm[1], fm[2], Number(fm[3])]);
        }
      }
    } else {
      const fm = /^(?:(repeated|optional|required)\s+)?(map\s*<\s*[\w.]+\s*,\s*[\w.]+\s*>|[\w.]+)\s+(\w+)\s*=\s*(\d+)/.exec(head);
      if (fm && !["option", "reserved", "extensions", "syntax", "import", "package"].some((kw) => head.startsWith(kw))) {
        m.fields.push([fm[1] || "", fm[2].replace(/\s+/g, ""), fm[3], Number(fm[4])]);
      }
    }
  }
  return m;
}

const PB_SCALAR: Record<string, unknown> = {
  double: 0.0, float: 0.0, int32: 0, int64: 0, uint32: 0, uint64: 0, sint32: 0, sint64: 0,
  fixed32: 0, fixed64: 0, sfixed32: 0, sfixed64: 0, bool: false, string: "", bytes: "",
};
const PB_WKT: Record<string, unknown> = {
  "google.protobuf.Timestamp": "2026-01-01T00:00:00Z",
  "google.protobuf.Duration": "0s",
  "google.protobuf.Any": {},
  "google.protobuf.Struct": {},
  "google.protobuf.Empty": {},
};

const camel = (s: string) => {
  const parts = s.split("_");
  return parts[0] + parts.slice(1).map((x) => (x ? x[0].toUpperCase() + x.slice(1) : "")).join("");
};

function pctVal(sortedV: number[], pc: number, method: string): number {
  const n = sortedV.length;
  if (method === "linear") {
    const k = ((n - 1) * pc) / 100;
    const f = Math.floor(k);
    const c = Math.min(f + 1, n - 1);
    return sortedV[f] + (sortedV[c] - sortedV[f]) * (k - f);
  }
  return sortedV[Math.max(0, Math.ceil((pc / 100) * n) - 1)];
}

const WD_SHORT = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const MN_SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const GQL_DEFAULT: Record<string, unknown> = { String: "", ID: "", Int: 0, Float: 0.0, Boolean: false };

function gqlType(toks: string[], i: number): [string, number] {
  if (i >= toks.length) return ["", i];
  let s: string;
  if (toks[i] === "[") {
    const [inner, ni] = gqlType(toks, i + 1);
    if (!inner || ni >= toks.length || toks[ni] !== "]") throw xErr("INVALID_GRAPHQL", "A list type is not closed with ].");
    s = `[${inner}]`;
    i = ni + 1;
  } else if (/^[_A-Za-z]\w*$/.test(toks[i])) {
    s = toks[i];
    i += 1;
  } else {
    return ["", i];
  }
  if (i < toks.length && toks[i] === "!") {
    s += "!";
    i += 1;
  }
  return [s, i];
}

function gqlLiteral(toks: string[], i: number): [unknown, number] {
  const t = toks[i];
  if (t === "[" || t === "{") {
    let depth = 1;
    let j = i + 1;
    while (j < toks.length && depth) {
      if (toks[j] === "[" || toks[j] === "{") depth += 1;
      else if (toks[j] === "]" || toks[j] === "}") depth -= 1;
      j += 1;
    }
    return [t === "[" ? [] : {}, j];
  }
  if (t.startsWith('"')) return [t.startsWith('"""') ? t.slice(3, -3) : JSON.parse(t), i + 1];
  if (t === "true" || t === "false") return [t === "true", i + 1];
  if (t === "null") return [null, i + 1];
  if (/^-?\d+$/.test(t)) return [Number(t), i + 1];
  if (/^-?\d/.test(t)) return [Number(t), i + 1];
  return [t, i + 1];
}

function gqlTemplateValue(tRaw: string): unknown {
  const t = tRaw.replace(/!+$/, "");
  if (t.startsWith("[")) return [];
  if (t in GQL_DEFAULT) return GQL_DEFAULT[t];
  return t.endsWith("Input") ? {} : null;
}

export const API_ENGINES = xkitEngine(catalog, {
  "openapi-swagger-validator-lister": (p) => {
    const d = loadAny(p.spec, "The API document");
    if (!d || typeof d !== "object" || Array.isArray(d)) {
      throw xErr("INVALID_DOCUMENT", "The document must be an object with 'openapi' or 'swagger' at the top.");
    }
    const obj = d as Record<string, any>;
    const ver = String(obj.openapi || obj.swagger || "");
    const issues: Record<string, string>[] = [];
    const bad = (severity: string, where: string, message: string) => issues.push({ severity, where, message });
    if (obj.openapi && !/^3\.\d+\.\d+/.test(ver)) bad("high", "openapi", `Version '${ver}' is not 3.x.y.`);
    else if (obj.swagger && ver !== "2.0") bad("high", "swagger", "Swagger version must be 2.0.");
    else if (!ver) bad("high", "root", "Missing 'openapi' (3.x) or 'swagger' (2.0) version field.");
    const info = obj.info && typeof obj.info === "object" && !Array.isArray(obj.info) ? obj.info : {};
    for (const k of ["title", "version"]) {
      if (!info[k]) bad("high", `info.${k}`, `Required field info.${k} is missing.`);
    }
    let paths = obj.paths;
    if (!paths || typeof paths !== "object" || Array.isArray(paths)) {
      bad("high", "paths", "Required field 'paths' is missing or not an object.");
      paths = {};
    }
    const rows: Record<string, string>[] = [];
    const opids: Record<string, number> = {};
    for (const [path, item] of Object.entries(paths as Record<string, any>)) {
      if (!String(path).startsWith("/")) bad("high", path, "A path must start with /.");
      if (!item || typeof item !== "object" || Array.isArray(item)) continue;
      const templ = new Set(Array.from(String(path).matchAll(/\{([^}]+)\}/g)).map((m) => m[1]));
      for (const [meth, opRaw] of Object.entries(item)) {
        if (!OA_METHODS.has(meth.toLowerCase()) || !opRaw || typeof opRaw !== "object" || Array.isArray(opRaw)) continue;
        const op = opRaw as Record<string, any>;
        const where = `${meth.toUpperCase()} ${path}`;
        if (!("responses" in op)) bad("high", where, "Missing required 'responses'.");
        const oid = op.operationId;
        if (oid) opids[oid] = (opids[oid] ?? 0) + 1;
        const params = [...(item.parameters ?? []), ...(op.parameters ?? [])].filter((x: any) => x && typeof x === "object" && !Array.isArray(x));
        const declared = new Set(params.filter((x: any) => x.in === "path").map((x: any) => x.name));
        for (const missing of Array.from(templ).filter((x) => !declared.has(x)).sort()) {
          bad("medium", where, `Path parameter '{${missing}}' is not declared in parameters.`);
        }
        for (const x of params) {
          if (x.in === "path" && !x.required) bad("medium", where, `Path parameter '${x.name}' must have required: true.`);
        }
        if (!op.summary && !op.description) bad("low", where, "No summary or description.");
        rows.push({
          method: meth.toUpperCase(),
          path,
          operationId: oid || "-",
          tags: (op.tags ?? []).map(String).join(", ") || "-",
          deprecated: op.deprecated ? "yes" : "no",
        });
      }
    }
    for (const [oid, n] of Object.entries(opids)) {
      if (n > 1) bad("high", oid, `operationId '${oid}' is used ${n} times. It must be unique.`);
    }
    const hi = issues.filter((i) => i.severity === "high").length;
    const pathCount = Object.keys(paths).length;
    return {
      answer: `${rows.length} operation(s) on ${pathCount} path(s), ${hi} error(s), ${issues.length - hi} warning(s)`,
      specVersion: ver || "unknown",
      title: info.title ?? "",
      paths: pathCount,
      operations: rows.length,
      errors: hi,
      issues,
      endpoints: rows,
    };
  },

  "postman-collection-converter": (p) => {
    const d = jsonIn(p.collection, "The collection");
    if (!d || typeof d !== "object" || Array.isArray(d) || !("item" in d)) {
      throw xErr("NOT_POSTMAN", "This does not look like a Postman collection (no 'item' list).");
    }
    const obj = d as Record<string, any>;
    const schema = String(obj.info?.schema ?? "");
    if (schema && !schema.includes("collection/v2")) {
      throw xErr("UNSUPPORTED_VERSION", "Only Postman Collection v2.0 and v2.1 are supported.");
    }
    const cm = p.lang === "curl" || p.lang === "python" ? "#" : "//";
    const out: string[] = [];
    const table: Record<string, string>[] = [];
    const warn: string[] = [];
    for (const [folder, name, r] of postmanItems(obj.item)) {
      const [req, note] = postmanReq(r);
      if (!req.url) {
        warn.push(`${name}: no URL`);
        continue;
      }
      if (note) warn.push(`${name}: ${note}`);
      out.push(`${cm} ${folder ? `${folder} / ` : ""}${name}\n${snippet(req, p.lang)}`);
      table.push({ folder: folder || "-", name, method: req.method, url: req.url.slice(0, 120) });
    }
    if (!table.length) throw xErr("NO_REQUESTS_FOUND", "The collection has no usable items.");
    return {
      answer: `${table.length} item(s) converted to ${p.lang}`,
      collection: obj.info?.name ?? "",
      converted: table.length,
      warnings: warn.join("\n") || "(none)",
      items: table,
      code: out.join("\n\n"),
    };
  },

  "curl-to-multi-language-converter": (p) => {
    const req = parseCurl(p.curl);
    return {
      answer: `${req.method} ${req.url} as ${p.lang}`,
      method: req.method,
      url: req.url,
      headers: req.headers.length,
      code: snippet(req, p.lang),
    };
  },

  "webhook-hmac-signature-verifier": (p) => {
    const key = utf8(p.secret);
    const body = utf8(p.payload);
    const sig = String(p.signature).trim();
    const prov = p.provider;
    let ts = String(p.timestamp).trim();
    let computed: string;
    let candidates: string[] = [];
    let shown: string;
    if (prov === "stripe") {
      const parts: Record<string, string> = {};
      if (sig) {
        for (const x of sig.split(",")) {
          const idx = x.indexOf("=");
          if (idx !== -1) parts[x.slice(0, idx)] = x.slice(idx + 1);
        }
      }
      ts = ts || parts.t || "";
      if (!/^\d+$/.test(ts)) {
        throw xErr("MISSING_TIMESTAMP", "Stripe signatures need a timestamp. Paste the full header (t=...,v1=...) or fill the Timestamp field.");
      }
      const msg = new Uint8Array(utf8(ts).length + 1 + body.length);
      msg.set(utf8(ts), 0);
      msg[utf8(ts).length] = 46; // '.'
      msg.set(body, utf8(ts).length + 1);
      computed = hexOf(hmac(sha256, key, msg));
      candidates = sig.split(",").filter((x) => x.startsWith("v1=")).map((x) => x.slice(3));
      shown = `t=${ts},v1=${computed}`;
    } else if (prov === "shopify") {
      computed = b64encode(hmac(sha256, key, body));
      candidates = sig ? [sig] : [];
      shown = computed;
    } else {
      computed = hexOf(hmac(sha256, key, body));
      candidates = sig ? [sig.toLowerCase().startsWith("sha256=") ? sig.slice(7) : sig] : [];
      shown = (prov === "github" ? "sha256=" : "") + computed;
    }
    const headerName = ({
      github: "X-Hub-Signature-256",
      stripe: "Stripe-Signature",
      shopify: "X-Shopify-Hmac-Sha256",
      generic: "(your own header)",
    } as Record<string, string>)[prov];
    const d: Record<string, unknown> = { answer: "", provider: prov, computedSignature: shown, headerName };
    if (!sig) {
      d.answer = "Signature computed (nothing to compare)";
      return d;
    }
    const compBytes = utf8(computed);
    const ok = candidates.some((c) => timingSafeEqual(utf8(c), compBytes));
    if (ok && prov === "stripe" && p.tolerance) {
      const age = Math.abs(Math.trunc(Date.now() / 1000) - Number(ts));
      if (age > p.tolerance) {
        d.answer = `Signature is correct but the timestamp is ${age} s old (allowed ${p.tolerance} s)`;
        d.match = "yes";
        d.tooOld = "yes";
        return d;
      }
    }
    d.answer = ok ? "Signature MATCHES" : "Signature does NOT match";
    d.match = ok ? "yes" : "no";
    if (!ok) {
      d.hint = "Use the raw body bytes exactly as received (no re-formatting), the right secret, and for GitHub the header that starts with sha256=.";
    }
    return d;
  },

  "graphql-query-formatter-minifier": (p) => {
    const toks = gqlTokens(p.query);
    const ops = gqlOps(toks);
    const out = p.mode === "format" ? gqlFormat(toks, p.indent) : gqlMinify(toks);
    return {
      answer: `${ops.length} definition(s): ${ops.map(([, n]) => n).join(", ") || "none"}`,
      operations: ops.map(([type, name]) => ({ type, name })),
      inputChars: p.query.length,
      outputChars: out.length,
      graphql: out,
    };
  },

  "graphql-sdl-to-typescript-converter": (p) => {
    const src = String(p.sdl).replace(/"""[\s\S]*?"""|"(?:[^"\\\n]|\\.)*"(?=\s*\n)|#[^\n]*/g, "");
    const out: string[] = [];
    const counts: Record<string, number> = {};
    const scalars: Record<string, string> = {};
    for (const m of src.matchAll(/\bscalar\s+(\w+)/g)) {
      scalars[m[1]] = m[1];
      out.push(`export type ${m[1]} = ${p.scalar_type};`);
      counts.scalar = (counts.scalar ?? 0) + 1;
    }
    for (const m of src.matchAll(/\bunion\s+(\w+)\s*=\s*\|?\s*(\w+(?:\s*\|\s*\w+)*)/g)) {
      out.push(`export type ${m[1]} = ${m[2].split("|").map((x) => x.trim()).filter(Boolean).join(" | ")};`);
      counts.union = (counts.union ?? 0) + 1;
    }
    for (const m of src.matchAll(/\b(type|input|interface|enum|extend\s+type)\s+(\w+)(?:\s+implements\s+([\w\s&,]+?))?\s*(?:@\w+(?:\([^)]*\))?\s*)*\{([^}]*)\}/g)) {
      const [, kind, name, impl, body] = m;
      if (kind === "enum") {
        const cleaned = body.replace(/@\w+(\([^)]*\))?/g, "");
        const vals = Array.from(cleaned.matchAll(/[_A-Za-z]\w*/g)).map((x) => x[0]);
        out.push(`export enum ${name} {\n${vals.map((v) => `  ${v} = "${v}",\n`).join("")}}`);
        counts.enum = (counts.enum ?? 0) + 1;
        continue;
      }
      const fields: string[] = [];
      for (const f of body.matchAll(/(\w+)\s*(?:\([^)]*\))?\s*:\s*(\[[\[\]\w!\s]*\][!]?|\w+!?)/g)) {
        const fname = f[1];
        const ftype = f[2].replace(/ /g, "");
        const opt = !ftype.endsWith("!");
        const ts = tsType(ftype, p.nullable, scalars);
        fields.push(`  ${fname}${opt && p.nullable === "optional" ? "?" : ""}: ${ts};`);
      }
      const ext = impl ? ` extends ${impl.split(/[&,]/).map((x) => x.trim()).filter(Boolean).join(", ")}` : "";
      out.push(`export interface ${name}${ext} {\n${fields.join("\n")}\n}`);
      const kName = kind.split(/\s+/).pop()!;
      counts[kName] = (counts[kName] ?? 0) + 1;
    }
    if (!out.length) throw xErr("NO_DEFINITIONS", "No type, input, enum, interface, union or scalar definitions were found.");
    const total = Object.values(counts).reduce((a, b) => a + b, 0);
    return {
      answer: Object.entries(counts).map(([k, v]) => `${v} ${k}`).join(", "),
      definitions: total,
      typescript: `${out.join("\n\n")}\n`,
    };
  },

  "json-to-openapi-schema-generator": (p) => {
    const data = jsonIn(p.json, "The sample");
    const name = pascal(p.name);
    let comps: Record<string, any> = {};
    if (Array.isArray(data) && data.length && data[0] && typeof data[0] === "object" && !Array.isArray(data[0])) {
      comps[name] = inferSchema(data[0], name, comps, p.hoist, p.example);
      for (const x of data.slice(1, 50)) {
        comps[name] = mergeSchema(comps[name], inferSchema(x, name, {}, p.hoist, p.example));
      }
    } else if (data && typeof data === "object" && !Array.isArray(data)) {
      const top = inferSchema(data, name, comps, p.hoist, p.example, 0);
      comps[name] = top;
      if (p.hoist) {
        const rest = { ...comps };
        delete rest[name];
        comps = { [name]: top, ...rest };
      }
    } else {
      throw xErr("INVALID_JSON", "Use a JSON object (or a list of objects) as the sample.");
    }
    const doc = { components: { schemas: comps } };
    const out = p.format === "yaml" ? yamlDump(doc, { sortKeys: false, flowLevel: -1, lineWidth: -1 }) : JSON.stringify(doc, null, 2);
    return {
      answer: `${Object.keys(comps).length} schema(s): ${Object.keys(comps).join(", ")}`,
      schemas: Object.keys(comps).length,
      properties: Object.keys(comps[name]?.properties ?? {}).length,
      schema: out,
    };
  },

  "rest-api-pagination-envelope-builder": (p) => {
    const base = String(p.base_url).trim();
    if (!/^https?:\/\/[\w.\-:/%]+$/.test(base) && p.mode !== "problem") {
      throw xErr("INVALID_URL", "The resource URL should look like https://api.example.com/v1/users");
    }
    const size = p.size;
    if (p.mode === "offset") {
      const pages = Math.max(1, Math.ceil(p.total / size));
      if (p.page > pages) {
        throw xErr("PAGE_OUT_OF_RANGE", `Page ${p.page} is past the last page (${pages}) for ${p.total} items and size ${size}.`);
      }
      const u = (n: number) => `${base}?page=${n}&pageSize=${size}`;
      const links: Record<string, string> = { self: u(p.page), first: u(1), last: u(pages) };
      if (p.page > 1) links.prev = u(p.page - 1);
      if (p.page < pages) links.next = u(p.page + 1);
      const start = (p.page - 1) * size;
      const nHere = Math.max(0, Math.min(size, p.total - start));
      const dataArr: unknown[] = Array.from({ length: Math.min(nHere, 2) }, (_, i) => ({ id: start + i + 1 }));
      if (nHere > 2) dataArr.push("...");
      const body = {
        data: dataArr,
        meta: { page: p.page, pageSize: size, total: p.total, totalPages: pages, count: nHere },
        links,
      };
      const hdr = Object.entries(links).filter(([k]) => k !== "self").map(([k, v]) => `<${v}>; rel="${k}"`).join(", ");
      return {
        answer: `Page ${p.page} of ${pages}`,
        contentType: "application/json",
        headers: `Link: ${hdr}\nX-Total-Count: ${p.total}`,
        body: JSON.stringify(body, null, 2),
        sqlHint: `LIMIT ${size} OFFSET ${start}`,
      };
    }
    if (p.mode === "cursor") {
      const enc = (i: number) => b64UrlNoPad(utf8(JSON.stringify({ id: i })));
      const cur = enc(p.after_id);
      const nxt = enc(p.after_id + size);
      const body = {
        data: [{ id: p.after_id + 1 }, { id: p.after_id + 2 }, "..."],
        page: { limit: size, cursor: cur, nextCursor: nxt, hasMore: true },
        links: { self: `${base}?limit=${size}&cursor=${cur}`, next: `${base}?limit=${size}&cursor=${nxt}` },
      };
      return {
        answer: `Cursor page after id ${p.after_id}`,
        contentType: "application/json",
        headers: `Link: <${body.links.next}>; rel="next"`,
        body: JSON.stringify(body, null, 2),
        sqlHint: `WHERE id > ${p.after_id} ORDER BY id LIMIT ${size + 1}`,
        note: "Fetch limit + 1 rows to know if more exist. Treat the cursor as opaque and sign it if clients must not edit it.",
      };
    }
    const typ = String(p.type_uri).trim() || "about:blank";
    if (typ !== "about:blank" && !/^[A-Za-z][A-Za-z0-9+.-]*:[^\s]+$/.test(typ)) {
      throw xErr("INVALID_URL", "The type must be a URI like https://api.example.com/problems/validation, or empty for about:blank.");
    }
    const body: Record<string, unknown> = {
      type: typ,
      title: String(p.title).trim() || "Error",
      status: p.status,
      detail: String(p.detail).trim(),
    };
    const errs: Record<string, string>[] = [];
    for (const ln of linesOf(p.field_errors, 100)) {
      const idx = ln.indexOf(":");
      const f = idx === -1 ? ln : ln.slice(0, idx);
      const m = idx === -1 ? "" : ln.slice(idx + 1);
      errs.push({ field: f.trim(), message: m.trim() });
    }
    if (errs.length) body.errors = errs;
    body.instance = "/v1/example/123";
    return {
      answer: `Problem Details ${p.status}`,
      contentType: "application/problem+json",
      headers: "Content-Type: application/problem+json\nContent-Language: en",
      body: JSON.stringify(body, null, 2),
      note: "RFC 9457 replaces RFC 7807 with the same format. 'errors' is an extension member.",
    };
  },

  "oauth2-pkce-auth-url-builder": (p) => {
    const au = String(p.authorize_url).trim();
    let sp: URL;
    try {
      sp = new URL(au);
    } catch {
      throw xErr("INVALID_URL", "The authorization endpoint must be an https:// URL (http only for localhost).");
    }
    if (!["https:", "http:"].includes(sp.protocol) || !sp.host || (sp.protocol === "http:" && !["localhost", "127.0.0.1"].includes(sp.hostname))) {
      throw xErr("INVALID_URL", "The authorization endpoint must be an https:// URL (http only for localhost).");
    }
    if (!String(p.client_id).trim()) throw xErr("EMPTY_INPUT", "Please enter the client ID.");
    const ruStr = String(p.redirect_uri).trim();
    let ru: URL;
    try {
      ru = new URL(ruStr);
    } catch {
      throw xErr("INVALID_URL", "The redirect URI is not a valid URI.");
    }
    if (!ru.protocol || (!ru.host && ["http:", "https:"].includes(ru.protocol))) {
      throw xErr("INVALID_URL", "The redirect URI is not a valid URI.");
    }
    const v = p.generate || !String(p.verifier).trim() ? tokenUrlsafe(48).slice(0, 64) : String(p.verifier).trim();
    if (!/^[A-Za-z0-9\-._~]{43,128}$/.test(v)) {
      throw xErr("INVALID_VERIFIER", "A code_verifier must be 43 to 128 characters using only A-Z a-z 0-9 - . _ ~");
    }
    const ch = b64UrlNoPad(sha256(utf8(v)));
    const state = String(p.state).trim() || tokenUrlsafe(16);
    const q: [string, string][] = [
      ["response_type", "code"],
      ["client_id", String(p.client_id).trim()],
      ["redirect_uri", ruStr],
      ["scope", String(p.scope).trim()],
      ["state", state],
      ["code_challenge", ch],
      ["code_challenge_method", "S256"],
    ];
    let nonce: string | null = null;
    if (p.nonce) {
      nonce = tokenUrlsafe(16);
      q.push(["nonce", nonce]);
    }
    const qFiltered = q.filter(([, x]) => Boolean(x));
    const url = au + (sp.search ? "&" : "?") + qFiltered.map(([k, x]) => `${pyQuote(k, "")}=${pyQuote(x, "")}`).join("&");
    return {
      answer: "PKCE pair and authorize URL ready",
      codeVerifier: v,
      codeChallenge: ch,
      codeChallengeMethod: "S256",
      state,
      nonce: nonce || "(not used)",
      authorizeUrl: url,
      tokenStep: "POST the code, redirect_uri, client_id and this code_verifier to the token endpoint (application/x-www-form-urlencoded).",
      note: "Keep the verifier and state in the user's session. Check that the returned state matches before you exchange the code.",
    };
  },

  "curl-command-builder": (p) => {
    const url = String(p.url).trim();
    if (!/^https?:\/\/[^\s]+$/.test(url)) throw xErr("INVALID_URL", "The URL must start with http:// or https:// and have no spaces.");
    const parts = [
      `curl${p.silent ? " -sS" : ""}${p.follow ? " -L" : ""}${p.compressed ? " --compressed" : ""}${p.method !== "GET" ? ` -X ${p.method}` : ""}`,
    ];
    const heads: string[] = [];
    for (const ln of linesOf(p.headers, 100)) {
      if (!ln.includes(":")) throw xErr("INVALID_HEADER", `The header '${ln.slice(0, 30)}' needs a colon, like Name: value.`);
      heads.push(ln);
    }
    if (p.auth === "bearer") {
      if (!String(p.credential).trim()) throw xErr("EMPTY_INPUT", "Please enter the token.");
      heads.push(`Authorization: Bearer ${String(p.credential).trim()}`);
    }
    const bt = p.body_type;
    const body = String(p.body).trim();
    if (bt === "json") {
      if (body) jsonIn(body, "The body");
      if (!heads.some((h) => h.toLowerCase().startsWith("content-type"))) heads.push("Content-Type: application/json");
    }
    for (const h of heads) parts.push(`  -H ${shlexQuote(h)}`);
    if (p.auth === "basic") {
      if (!String(p.credential).includes(":")) throw xErr("INVALID_CREDENTIAL", "Basic authentication needs user:password.");
      parts.push(`  -u ${shlexQuote(String(p.credential).trim())}`);
    }
    if (bt === "form") {
      for (const ln of linesOf(p.body, 200)) {
        if (!ln.includes("=")) throw xErr("INVALID_LINE", `The form line '${ln.slice(0, 30)}' should look like key=value.`);
        parts.push(`  --data-urlencode ${shlexQuote(ln)}`);
      }
    } else if ((bt === "json" || bt === "raw") && body) {
      parts.push(`  -d ${shlexQuote(body)}`);
    }
    parts.push(`  ${shlexQuote(url)}`);
    const cmd = parts.join(" \\\n");
    return {
      answer: `${p.method} ${url}`,
      command: cmd,
      oneLine: parts.map((x) => x.trim()).join(" "),
      note: "Avoid pasting real secrets into shared logs or chat.",
    };
  },

  "api-rate-limit-backoff-calculator": (p) => {
    const rnd = new Rng(new PyRandom(p.seed), false);
    const uniform = (a: number, b: number) => a + (b - a) * rnd.random();
    const rows: Record<string, number>[] = [];
    let worst = 0.0;
    let best = 0.0;
    let prev = p.base_ms;
    for (let i = 1; i <= p.retries; i++) {
      const d = Math.min(p.cap_ms, p.base_ms * p.factor ** (i - 1));
      let lo: number;
      let hi: number;
      let samp: number;
      if (p.jitter === "none") {
        lo = hi = samp = d;
      } else if (p.jitter === "full") {
        lo = 0.0;
        hi = d;
        samp = uniform(lo, hi);
      } else if (p.jitter === "equal") {
        lo = d / 2;
        hi = d;
        samp = uniform(lo, hi);
      } else {
        lo = p.base_ms;
        hi = Math.min(p.cap_ms, Math.max(p.base_ms, prev * 3));
        samp = uniform(lo, hi);
        prev = samp;
      }
      worst += hi;
      best += lo;
      rows.push({
        retry: i,
        minMs: rPy(lo),
        maxMs: rPy(hi),
        sampleMs: rPy(samp),
        cumulativeWorstSec: rPy(worst / 1000, 2),
      });
    }
    const full = p.capacity / p.refill;
    return {
      answer: `${p.retries} retries take up to ${fN(worst / 1000, 1)} s; bucket allows ${fN(p.capacity + p.refill * p.window, 0)} calls in ${p.window} s`,
      totalWorstSeconds: rPy(worst / 1000, 2),
      totalBestSeconds: rPy(best / 1000, 2),
      schedule: rows,
      burstCapacity: p.capacity,
      sustainedPerSecond: p.refill,
      sustainedPerMinute: rPy(p.refill * 60, 2),
      secondsToRefillFull: rPy(full, 2),
      callsInWindow: rPy(p.capacity + p.refill * p.window, 1),
      tip: "Honour a Retry-After header when the server sends one, and only retry calls that are safe to repeat.",
    };
  },

  "http-cache-control-header-builder": (p) => {
    const c =
      p.preset !== "custom"
        ? { ...CC_PRESETS[p.preset] }
        : {
            vis: p.vis,
            max_age: p.max_age,
            s_maxage: p.s_maxage,
            swr: p.swr,
            sie: p.sie,
            no_cache: p.no_cache,
            no_store: p.no_store,
            must: p.must,
            immutable: p.immutable,
          };
    const d: string[] = [];
    if (c.vis !== "none") d.push(c.vis);
    if (c.no_store) {
      d.push("no-store");
    } else {
      if (c.no_cache) d.push("no-cache");
      d.push(`max-age=${c.max_age}`);
      if (c.s_maxage) d.push(`s-maxage=${c.s_maxage}`);
      if (c.swr) d.push(`stale-while-revalidate=${c.swr}`);
      if (c.sie) d.push(`stale-if-error=${c.sie}`);
      if (c.must) d.push("must-revalidate");
      if (c.immutable) d.push("immutable");
    }
    const warn: string[] = [];
    if (c.no_store && (c.max_age || c.s_maxage || c.swr || c.immutable)) warn.push("no-store makes the other freshness settings pointless.");
    if (c.vis === "private" && c.s_maxage) warn.push("private responses are never stored by shared caches, so s-maxage has no effect.");
    if (c.immutable && c.max_age < 86400) warn.push("immutable only helps with a long max-age.");
    if (c.must && c.swr) warn.push("must-revalidate forbids serving stale responses, which conflicts with stale-while-revalidate.");
    if (c.no_cache && c.max_age) warn.push("no-cache means the cache must revalidate every time, so max-age is ignored.");
    const vary = String(p.vary).split(",").map((v) => v.trim()).filter(Boolean);
    if (vary.some((v) => !/^(?:[A-Za-z0-9-]+|\*)$/.test(v))) {
      throw xErr("INVALID_HEADER", "Vary names may only use letters, numbers and dashes.");
    }
    const h = [`Cache-Control: ${d.join(", ")}`];
    if (String(p.body).trim() && p.etag !== "none") {
      const tag = hexOf(sha256(utf8(p.body))).slice(0, 16);
      h.push(`ETag: ${p.etag === "weak" ? "W/" : ""}"${tag}"`);
      h.push("# Client sends If-None-Match: <etag>; reply 304 Not Modified when it matches.");
    }
    if (vary.length) h.push(`Vary: ${vary.join(", ")}`);
    if (c.s_maxage && !c.no_store) {
      h.push(`Surrogate-Control: max-age=${c.s_maxage}${c.swr ? `, stale-while-revalidate=${c.swr}` : ""}`);
      h.push(`CDN-Cache-Control: max-age=${c.s_maxage}`);
    }
    return {
      answer: h[0],
      headers: h.join("\n"),
      warnings: warn.join("\n") || "(none)",
      note: "Surrogate-Control and CDN-Cache-Control are understood by some CDNs only. Check your CDN's documentation.",
    };
  },

  "json-rpc-request-response-validator": (p) => {
    const d = jsonIn(p.payload, "The message");
    const batch = Array.isArray(d);
    if (batch && !d.length) {
      throw xErr("EMPTY_BATCH", "A batch must contain at least one message (an empty array is an Invalid Request).");
    }
    const msgs = batch ? d : [d];
    const rows: Record<string, unknown>[] = [];
    const issues: Record<string, unknown>[] = [];
    const bad = (item: number, problem: string) => issues.push({ item, problem });
    for (let i = 0; i < msgs.length; i++) {
      const m = msgs[i];
      if (!m || typeof m !== "object" || Array.isArray(m)) {
        bad(i, "Each message must be an object.");
        rows.push({ item: i, kind: "invalid", id: "-", method: "-" });
        continue;
      }
      if (m.jsonrpc !== "2.0") bad(i, 'The member "jsonrpc" must be exactly the string "2.0".');
      const hasM = "method" in m;
      const hasR = "result" in m;
      const hasE = "error" in m;
      let kind: string;
      if (hasM) {
        kind = "id" in m ? "request" : "notification";
        if (typeof m.method !== "string") bad(i, '"method" must be a string.');
        else if (m.method.startsWith("rpc.")) bad(i, 'Method names starting with "rpc." are reserved.');
        if ("params" in m && (!m.params || typeof m.params !== "object")) bad(i, '"params" must be an array or an object.');
        if (hasR || hasE) bad(i, "A request must not contain result or error.");
      } else if (hasR || hasE) {
        kind = "response";
        if (hasR && hasE) bad(i, 'A response must contain either "result" or "error", not both.');
        if (!("id" in m)) bad(i, 'A response must contain "id" (use null if it could not be read).');
        if (hasE) {
          const e = m.error;
          if (!e || typeof e !== "object" || Array.isArray(e)) bad(i, '"error" must be an object.');
          else {
            if (typeof e.code !== "number" || !Number.isInteger(e.code)) bad(i, "error.code must be an integer.");
            if (typeof e.message !== "string") bad(i, "error.message must be a string.");
          }
        }
      } else {
        kind = "invalid";
        bad(i, 'Not a request (no "method") and not a response (no "result" or "error").');
      }
      const mid = m.id ?? null;
      if ("id" in m && !(mid === null || typeof mid === "string" || typeof mid === "number")) {
        bad(i, '"id" must be a string, a number or null.');
      }
      if (kind === "request" && mid === null) bad(i, 'A request "id" of null is discouraged by the specification.');
      rows.push({
        item: i,
        kind,
        id: !("id" in m) ? "-" : JSON.stringify(mid),
        method: !("method" in m) ? "-" : typeof m.method === "string" ? m.method : "(not a string)",
      });
    }
    const ok = issues.length === 0;
    return {
      answer: ok ? "Valid JSON-RPC 2.0" : `${issues.length} problem(s) in ${msgs.length} message(s)`,
      valid: ok ? "yes" : "no",
      batch: batch ? "yes" : "no",
      messages: msgs.length,
      summary: rows,
      problems: issues,
    };
  },

  "grpc-proto-to-json-template": (p) => {
    const src = stripProto(p.proto);
    const top: Record<string, ProtoMsg> = {};
    const topEnums: Record<string, string[]> = {};
    for (const [kind, head, inner] of protoItems(src)) {
      const hm = kind === "block" ? /^(message|enum)\s+(\w+)/.exec(head) : null;
      if (hm && hm[1] === "message") top[hm[2]] = protoMsg(inner!, hm[2]);
      else if (hm) {
        topEnums[hm[2]] = protoItems(inner!)
          .filter(([k2, h2]) => k2 === "stmt" && /^(\w+)\s*=/.test(h2))
          .map(([, h2]) => /^(\w+)\s*=/.exec(h2)![1]);
      }
    }
    if (!Object.keys(top).length) throw xErr("NO_MESSAGES", "No message definitions were found.");
    const name = String(p.message).trim() || Object.keys(top)[0];
    if (!(name in top)) {
      throw xErr("MESSAGE_NOT_FOUND", `There is no message called '${name.slice(0, 30)}'. Found: ${Object.keys(top).slice(0, 10).join(", ")}.`);
    }
    const flat: Record<string, ProtoMsg> = { ...top };
    const enums: Record<string, string[]> = { ...topEnums };
    const collect = (m: ProtoMsg) => {
      for (const [k, n] of Object.entries(m.nested)) {
        if (!(k in flat)) flat[k] = n;
        collect(n);
      }
      for (const [k, v] of Object.entries(m.enums)) {
        if (!(k in enums)) enums[k] = v;
      }
    };
    for (const m of Object.values(top)) collect(m);
    const jn = p.camel ? camel : (s: string) => s;
    const val = (t: string, depth: number): unknown => {
      if (t in PB_SCALAR) return PB_SCALAR[t];
      if (t in PB_WKT) return PB_WKT[t];
      const short = t.split(".").pop()!;
      if (short in enums) return enums[short].length ? enums[short][0] : "";
      if (short in flat) return objFn(flat[short], depth + 1);
      return null;
    };
    const objFn = (m: ProtoMsg, depth = 0): Record<string, unknown> => {
      if (depth > 5) return {};
      const o: Record<string, unknown> = {};
      for (const [label, t, fname] of m.fields) {
        const mm = /^map<([\w.]+),([\w.]+)>$/.exec(t);
        if (mm) o[jn(fname)] = { key: val(mm[2], depth) };
        else if (label === "repeated") o[jn(fname)] = [val(t, depth)];
        else o[jn(fname)] = val(t, depth);
      }
      return o;
    };
    const rows = flat[name].fields.map(([lb, t, f, n]) => ({
      message: name,
      field: f,
      number: n,
      type: t,
      label: lb || "singular",
    }));
    return {
      answer: `Message ${name}: ${rows.length} field(s)`,
      messages: Object.keys(flat).length,
      enums: Object.keys(enums).length,
      fields: rows,
      jsonTemplate: JSON.stringify(objFn(flat[name]), null, 2),
      note: "int64 and uint64 are strings in canonical protobuf JSON. bytes are base64.",
    };
  },

  "api-latency-percentile-sla-calculator": (p) => {
    const vals = Array.from(String(p.samples).matchAll(/-?\d+(?:\.\d+)?/g)).map((m) => Number(m[0]));
    if (!vals.length) throw xErr("EMPTY_INPUT", "Please paste at least one latency number.");
    if (vals.length > 200000) throw xErr("TOO_MANY_VALUES", "Use at most 200,000 samples.");
    if (vals.some((v) => v < 0)) throw xErr("INVALID_VALUE", "Latency cannot be negative.");
    const s = [...vals].sort((a, b) => a - b);
    const n = s.length;
    const mean = s.reduce((a, b) => a + b, 0) / n;
    const sd = Math.sqrt(s.reduce((a, x) => a + (x - mean) ** 2, 0) / n);
    const pc: Record<string, number> = {};
    for (const [k, v] of [["p50", 50], ["p75", 75], ["p90", 90], ["p95", 95], ["p99", 99], ["p99.9", 99.9]] as const) {
      pc[k] = rPy(pctVal(s, v, p.method), 3);
    }
    const slow = s.filter((x) => x > p.target_ms).length;
    const total = n + p.failed;
    const bad = slow + p.failed;
    const okPct = ((total - bad) / total) * 100;
    const allowed = (1 - p.slo / 100) * total;
    const burn = allowed ? bad / allowed : Infinity;
    const pyFStr = (x: number) => (Number.isInteger(x) ? `${x}.0` : String(x));
    return {
      answer: `p50 ${pyFStr(pc.p50)} ms, p95 ${pyFStr(pc.p95)} ms, p99 ${pyFStr(pc.p99)} ms; ${fN(okPct, 2)}% within target (${okPct >= p.slo ? "SLO met" : "SLO missed"})`,
      samples: n,
      percentiles: Object.entries(pc).map(([percentile, ms]) => ({ percentile, ms })),
      meanMs: rPy(mean, 3),
      minMs: s[0],
      maxMs: s[s.length - 1],
      stdDevMs: rPy(sd, 3),
      slowerThanTarget: slow,
      withinTargetPercent: rPy(okPct, 3),
      sloPercent: p.slo,
      sloMet: okPct >= p.slo ? "yes" : "no",
      allowedBadCalls: rPy(allowed, 2),
      badCalls: bad,
      errorBudgetBurnPercent: Number.isFinite(burn) ? rPy(burn * 100, 1) : "infinite",
      budgetRemainingPercent: Number.isFinite(burn) ? rPy(Math.max(0.0, (1 - burn) * 100), 1) : 0.0,
      note: "Burn over 100% means the error budget for this sample is used up. Few samples give unreliable high percentiles.",
    };
  },

  "multipart-form-urlencoded-builder": (p) => {
    const mode = p.mode;
    const raw = p.data;
    if (mode === "decode") {
      const pairs = parseQsl(raw);
      if (!pairs.length) throw xErr("EMPTY_INPUT", "Please paste an urlencoded string like a=1&b=hello%20world.");
      const keys: Record<string, number> = {};
      for (const [k] of pairs) keys[k] = (keys[k] ?? 0) + 1;
      const obj: Record<string, unknown> = {};
      for (const [k, v] of pairs) {
        obj[k] = keys[k] === 1 ? v : pairs.filter(([kk]) => kk === k).map(([, vv]) => vv);
      }
      return {
        answer: `${pairs.length} field(s)`,
        fields: pairs.map(([key, value]) => ({ key, value, repeated: keys[key] > 1 ? "yes" : "no" })),
        json: JSON.stringify(obj, null, 2),
      };
    }
    const fields: [string, string][] = [];
    const parts: string[][] = [];
    let skipped = 0;
    for (const ln of linesOf(raw, 500)) {
      if (mode === "encode" && ln.startsWith("file:")) {
        skipped += 1;
        continue;
      }
      if (mode === "multipart" && ln.startsWith("file:")) {
        const seg = ln.slice(5).split("|");
        if (seg.length < 4) throw xErr("INVALID_LINE", "A file line should look like file:name|filename|content-type|content");
        const content = seg.slice(3).join("|");
        parts.push(["file", seg[0].trim(), seg[1].trim(), seg[2].trim(), content]);
      } else {
        if (!ln.includes("=")) throw xErr("INVALID_LINE", `The line '${ln.slice(0, 30)}' should look like key=value.`);
        const idx = ln.indexOf("=");
        const k = ln.slice(0, idx).trim();
        const v = ln.slice(idx + 1);
        fields.push([k, v]);
        parts.push(["text", k, v]);
      }
    }
    if (mode === "encode") {
      const q = p.plus ? pyQuotePlus : (s: string) => pyQuote(s, "");
      const enc = fields.map(([k, v]) => `${q(k)}=${q(v)}`).join("&");
      return {
        answer: `${fields.length} field(s) encoded`,
        contentType: "application/x-www-form-urlencoded",
        body: enc,
        bytes: utf8Len(enc),
        skippedFileLines: skipped,
      };
    }
    const b = String(p.boundary).trim();
    if (!/^[\w'()+_,./:=?-]{1,70}$/.test(b)) {
      throw xErr("INVALID_BOUNDARY", "A boundary is 1-70 characters: letters, numbers and '()+_,-./:=?");
    }
    const out: string[] = [];
    for (const x of parts) {
      if (x[0] === "text") {
        out.push(`--${b}\r\nContent-Disposition: form-data; name="${x[1]}"\r\n\r\n${x[2]}\r\n`);
      } else {
        out.push(`--${b}\r\nContent-Disposition: form-data; name="${x[1]}"; filename="${x[2]}"\r\nContent-Type: ${x[3] || "application/octet-stream"}\r\n\r\n${x[4]}\r\n`);
      }
    }
    const body = `${out.join("")}--${b}--\r\n`;
    return {
      answer: `${parts.length} part(s), ${utf8Len(body)} bytes`,
      contentType: `multipart/form-data; boundary=${b}`,
      contentLength: utf8Len(body),
      parts: parts.length,
      preview: body.replace(/\r\n/g, "\n"),
      note: "Real bodies use CRLF line endings. The preview shows plain line breaks. The boundary must not appear inside the data.",
    };
  },

  "sse-event-stream-parser": (p) => {
    const raw = String(p.stream).replace(/\r\n/g, "\n").replace(/\r/g, "\n");
    const events: { data: string[]; event?: string; id?: string; retry?: number }[] = [];
    let cur: { data: string[]; event?: string; id?: string; retry?: number } = { data: [] };
    let comments = 0;
    let lastId: string | null = null;
    let retry: number | null = null;
    const push = () => {
      if (cur.data.length || cur.event !== undefined || cur.id !== undefined || cur.retry !== undefined) {
        events.push(cur);
      }
      cur = { data: [] };
    };
    for (const ln of raw.split("\n")) {
      if (ln === "") {
        push();
        continue;
      }
      if (ln.startsWith(":")) {
        comments += 1;
        continue;
      }
      const idx = ln.indexOf(":");
      const f = idx === -1 ? ln : ln.slice(0, idx);
      let v = idx === -1 ? "" : ln.slice(idx + 1);
      if (v.startsWith(" ")) v = v.slice(1);
      if (f === "data") cur.data.push(v);
      else if (f === "event") cur.event = v;
      else if (f === "id") {
        if (!v.includes("\0")) {
          cur.id = v;
          lastId = v;
        }
      } else if (f === "retry") {
        if (/^\d+$/.test(v)) {
          cur.retry = Number(v);
          retry = Number(v);
        }
      }
    }
    push();
    if (!events.length) throw xErr("NO_EVENTS", "No events were found. An event ends with a blank line.");
    const rows: Record<string, unknown>[] = [];
    const js: Record<string, unknown>[] = [];
    events.forEach((e, idx) => {
      const data = e.data.join("\n");
      let parsed: unknown = null;
      let isj = false;
      try {
        if ((data && '{["'.includes(data[0])) || /^-?\d+(?:\.\d+)?$|^(?:true|false|null)$/.test(data || "x")) {
          parsed = JSON.parse(data);
          isj = parsed !== null || data === "null";
        }
      } catch {
        parsed = null;
        isj = false;
      }
      rows.push({
        n: idx + 1,
        event: e.event ?? "message",
        id: e.id ?? "-",
        retry: e.retry ?? "-",
        dataLines: e.data.length,
        isJson: isj ? "yes" : "no",
        data: data.slice(0, 200),
      });
      js.push({
        event: e.event ?? "message",
        id: e.id ?? null,
        retry: e.retry ?? null,
        data: isj ? parsed : data,
      });
    });
    return {
      answer: `${events.length} event(s), ${comments} comment line(s)`,
      events: events.length,
      comments,
      lastEventId: lastId || "-",
      retryMs: retry !== null ? retry : "-",
      eventTable: rows,
      json: JSON.stringify(js, null, 2),
    };
  },

  "http-raw-request-response-parser": (p) => {
    const raw = String(p.raw).replace(/\r\n/g, "\n");
    const sepIdx = raw.indexOf("\n\n");
    const head = sepIdx === -1 ? raw : raw.slice(0, sepIdx);
    const body = sepIdx === -1 ? "" : raw.slice(sepIdx + 2);
    const lines = head.split("\n");
    const first = lines[0].trim();
    if (!first) throw xErr("EMPTY_INPUT", "Please paste an HTTP message.");
    const d: Record<string, unknown> = {};
    const rm = /^([A-Z]+)\s+(\S+)\s+(HTTP\/\d(?:\.\d)?)$/.exec(first);
    const sm = /^(HTTP\/\d(?:\.\d)?)\s+(\d{3})(?:\s+(.*))?$/.exec(first);
    let qs: [string, string][] = [];
    if (rm) {
      const [, meth, target, ver] = rm;
      if (![...METHODS, "TRACE", "CONNECT"].includes(meth)) {
        throw xErr("INVALID_START_LINE", `The method '${meth.slice(0, 12)}' is not a known HTTP method.`);
      }
      const qIdx = target.indexOf("?");
      const pathPart = qIdx === -1 ? target : target.slice(0, qIdx);
      const queryPart = qIdx === -1 ? "" : target.slice(qIdx + 1);
      d.kind = "request";
      d.method = meth;
      d.target = target;
      d.path = pathPart || "/";
      d.query = queryPart;
      d.httpVersion = ver;
      qs = parseQsl(queryPart);
    } else if (sm) {
      d.kind = "response";
      d.httpVersion = sm[1];
      d.status = Number(sm[2]);
      d.reason = (sm[3] || "").trim();
    } else {
      throw xErr("INVALID_START_LINE", "The first line should be like 'GET /path HTTP/1.1' or 'HTTP/1.1 200 OK'.");
    }
    const heads: [string, string][] = [];
    for (const ln of lines.slice(1)) {
      if ((ln.startsWith(" ") || ln.startsWith("\t")) && heads.length) {
        heads[heads.length - 1] = [heads[heads.length - 1][0], `${heads[heads.length - 1][1]} ${ln.trim()}`];
        continue;
      }
      const idx = ln.indexOf(":");
      if (idx === -1) throw xErr("INVALID_HEADER", `The header line '${ln.slice(0, 40)}' has no colon.`);
      const n = ln.slice(0, idx);
      const v = ln.slice(idx + 1);
      if (!/^[!#$%&'*+.^_`|~0-9A-Za-z-]+$/.test(n)) {
        throw xErr("INVALID_HEADER", `'${n.slice(0, 30)}' is not a valid header name.`);
      }
      heads.push([n, v.trim()]);
    }
    const hd: Record<string, string[]> = {};
    for (const [n, v] of heads) {
      const k = n.toLowerCase();
      (hd[k] ??= []).push(v);
    }
    let bodyText = sepIdx !== -1 ? body : "";
    if ((hd["transfer-encoding"] ?? []).join(" ").toLowerCase().includes("chunked")) {
      let out = "";
      let rest = bodyText;
      while (rest) {
        const nl = rest.indexOf("\n");
        const sizeLine = nl === -1 ? rest : rest.slice(0, nl);
        rest = nl === -1 ? "" : rest.slice(nl + 1);
        const hexPart = sizeLine.split(";")[0].trim() || "0";
        if (!/^[0-9a-fA-F]+$/.test(hexPart)) throw xErr("INVALID_CHUNK", "A chunk size is not valid hexadecimal.");
        const size = Number.parseInt(hexPart, 16);
        if (size === 0) break;
        out += rest.slice(0, size);
        rest = rest.slice(size).replace(/^\n+/, "");
      }
      bodyText = out;
      d.chunkedDecoded = "yes";
    } else if (bodyText.endsWith("\n") && "content-length" in hd) {
      const cl = hd["content-length"][0];
      if (/^\d+$/.test(cl) && utf8Len(bodyText) === Number(cl) + 1) {
        bodyText = bodyText.slice(0, -1);
      }
    }
    d.headerCount = heads.length;
    const cl = hd["content-length"]?.[0] ?? null;
    if (cl !== null) {
      d.contentLength = cl;
      d.bodyBytes = utf8Len(bodyText);
      d.contentLengthMatches = /^\d+$/.test(cl) && Number(cl) === utf8Len(bodyText) ? "yes" : "no";
    } else {
      d.bodyBytes = utf8Len(bodyText);
    }
    const kindStr = String(d.kind);
    d.answer = `${kindStr[0].toUpperCase()}${kindStr.slice(1)}: ${first}`;
    d.headers = heads.map(([name, value]) => ({ name, value: value.slice(0, 200) }));
    if (qs.length) d.queryParams = qs.map(([name, value]) => ({ name, value }));
    if ("cookie" in hd) {
      d.cookies = hd.cookie[0]
        .split(";")
        .filter((c) => c.includes("="))
        .map((c) => ({ name: c.split("=", 1)[0].trim(), value: "(hidden)" }));
    }
    d.body = bodyText;
    return d;
  },

  "api-versioning-deprecation-header-builder": (p) => {
    const parseDay = (s: string, label: string) => {
      const dt = parseIsoDate(s.trim());
      if (!dt) throw xErr("INVALID_DATE", `${label} must look like 2027-01-01.`);
      return dt;
    };
    const sd = String(p.sunset).trim() ? parseDay(p.sunset, "The sunset date") : null;
    const dd = String(p.deprecation).trim() ? parseDay(p.deprecation, "The deprecation date") : null;
    if (!sd && !dd) throw xErr("EMPTY_INPUT", "Enter a deprecation date, a sunset date, or both.");
    if (sd && dd && toOrdinal(sd) < toOrdinal(dd)) {
      throw xErr("DATE_ORDER", "The sunset date must be on or after the deprecation date.");
    }
    for (const [lab, key] of [["Successor", "successor"], ["Notice", "docs"], ["Policy", "policy"]] as const) {
      const v = String(p[key]).trim();
      if (v && !/^https?:\/\/[^\s<>"]+$/.test(v)) {
        throw xErr("INVALID_URL", `${lab} URL must start with http:// or https:// and have no spaces.`);
      }
    }
    const h: string[] = [];
    if (dd) {
      const unix = Math.floor(Date.UTC(dd.y, dd.m - 1, dd.d) / 1000);
      h.push(`Deprecation: ${p.dep_format === "date" ? `@${unix}` : "true"}`);
    } else if (p.dep_format === "true") {
      h.push("Deprecation: true");
    }
    if (sd) {
      const wd = WD_SHORT[weekday(sd)];
      const mn = MN_SHORT[sd.m - 1];
      h.push(`Sunset: ${wd}, ${String(sd.d).padStart(2, "0")} ${mn} ${sd.y} 00:00:00 GMT`);
    }
    const links: string[] = [];
    if (String(p.successor).trim()) links.push(`<${String(p.successor).trim()}>; rel="successor-version"`);
    if (String(p.docs).trim()) links.push(`<${String(p.docs).trim()}>; rel="deprecation"; type="text/html"`);
    if (String(p.policy).trim()) links.push(`<${String(p.policy).trim()}>; rel="sunset"; type="text/html"`);
    if (links.length) h.push(`Link: ${links.join(", ")}`);
    const d: Record<string, unknown> = { answer: `${h.length} header(s)`, headers: h.join("\n") };
    if (sd && dd) {
      const days = toOrdinal(sd) - toOrdinal(dd);
      d.noticeDays = days;
      if (days < 90) d.advice = "Less than 90 days between deprecation and sunset is short for most API clients.";
    }
    d.note = "Send these on every response of the old version. Sunset uses an HTTP date (GMT). Deprecation as @timestamp follows RFC 9745.";
    return d;
  },

  "graphql-variables-extractor": (p) => {
    const toks = gqlTokens(p.query);
    const rows: Record<string, unknown>[] = [];
    const templates: Record<string, Record<string, unknown>> = {};
    let depth = 0;
    let i = 0;
    while (i < toks.length) {
      const t = toks[i];
      if (t === "{" || t === "[") depth += 1;
      else if (t === "}" || t === "]") depth -= 1;
      else if (depth === 0 && ["query", "mutation", "subscription"].includes(t) && i + 1 < toks.length) {
        let j = i + 1;
        let name = "(anonymous)";
        if (/^[_A-Za-z]\w*$/.test(toks[j])) {
          name = toks[j];
          j += 1;
        }
        if (j < toks.length && toks[j] === "(") {
          j += 1;
          const tpl: Record<string, unknown> = {};
          while (j < toks.length && toks[j] !== ")") {
            if (toks[j] !== "$") throw xErr("INVALID_GRAPHQL", `Expected a $variable in the definition of ${name}.`);
            const vname = toks[j + 1];
            if (toks[j + 2] !== ":") throw xErr("INVALID_GRAPHQL", `Variable $${vname} needs a type, like $id: ID!`);
            const [ty, nj] = gqlType(toks, j + 3);
            j = nj;
            if (!ty) throw xErr("INVALID_GRAPHQL", `Variable $${vname} has no type.`);
            let defVal: unknown = null;
            let hasDef = false;
            if (j < toks.length && toks[j] === "=") {
              const [dv, nj2] = gqlLiteral(toks, j + 1);
              defVal = dv;
              j = nj2;
              hasDef = true;
            }
            while (j < toks.length && toks[j] === "@") {
              j += 2;
              if (j < toks.length && toks[j] === "(") {
                while (toks[j] !== ")") j += 1;
                j += 1;
              }
            }
            tpl[vname] = hasDef ? defVal : gqlTemplateValue(ty);
            rows.push({
              operation: name,
              variable: vname,
              type: ty,
              required: ty.endsWith("!") && !hasDef ? "yes" : "no",
              default: hasDef ? JSON.stringify(defVal) : "-",
            });
          }
          templates[name] = tpl;
        }
      }
      i += 1;
    }
    if (!rows.length) throw xErr("NO_VARIABLES", "No $variable declarations were found in the operation headers.");
    const tplKeys = Object.keys(templates);
    const tj = JSON.stringify(tplKeys.length === 1 ? templates[tplKeys[0]] : templates, null, 2);
    return {
      answer: `${rows.length} variable(s) in ${tplKeys.length} operation(s)`,
      operations: tplKeys.length,
      variables: rows,
      variablesJson: tj,
      note: "Custom types other than inputs become null. Fill them with real values before you send the operation.",
    };
  },
});
