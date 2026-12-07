/* All 16 AI & Prompt Engineering Tools (100% browser-side, port of prompt_tools.py). */
import catalog from "../../../../../shadowtools-backend/src/main/resources/catalog/ai-prompt-utilities.json";
import { SequenceMatcher } from "../shared/difflib";
import { commaNum, pyFixed, pyRound, pyTitle, splitLines } from "../shared/py";
import { csvRead } from "../shared/pytext";
import { FileOut } from "../shared/report";
import { linesOf, xErr, xkitEngine } from "../shared/xkit";

const rPy = (x: number, nd = 2) => Number(pyRound(x, nd));
const rInt = (x: number) => Number(pyRound(x, 0));
const fN = (x: number, nd: number) => pyFixed(x, nd);

const WINDOWS: [string, number][] = [
  ["8k", 8192],
  ["32k", 32768],
  ["128k", 128000],
  ["200k", 200000],
  ["1M", 1000000],
];

function estimateTokens(s: string, kind = "auto"): number {
  if (!s) return 0;
  let non = 0;
  for (const ch of s) {
    if (ch.codePointAt(0)! > 0x2ff && !/\s/.test(ch)) non++;
  }
  const asc = s.length - non;
  const words = (s.match(/[A-Za-z0-9']+/g) ?? []).length;
  let k = kind;
  if (k === "auto") {
    const codeCh = (s.match(/[{}[\]();=<>/\\|&*_#$]/g) ?? []).length;
    k = asc && codeCh / Math.max(1, asc) > 0.06 ? "code" : "prose";
  }
  let t: number;
  if (k === "code") {
    t = asc / 3.0;
  } else {
    const punct = (s.match(/[^\w\s]/g) ?? []).length;
    t = Math.max(asc / 4.0, words * 1.3 + punct * 0.5);
  }
  return t + non ? Math.trunc(Math.ceil(t + non)) : 0;
}

function needText(s: unknown, label = "The text"): string {
  const str = String(s ?? "");
  if (!str.trim()) throw xErr("EMPTY_INPUT", `${label} is empty. Paste some text.`);
  return str;
}

function parseJson(s: string, label = "The JSON"): any {
  try {
    return JSON.parse(s);
  } catch (e) {
    throw xErr("INVALID_JSON", `${label} is not valid JSON: ${String((e as Error)?.message ?? e).slice(0, 80)}`);
  }
}

const pct = (a: number, b: number) => (b ? rPy((100 * a) / b, 2) : 0.0);

function csvToDicts(raw: string): Record<string, string>[] {
  const rows = csvRead(raw.trim());
  if (!rows.length) return [];
  const head = rows[0];
  return rows.slice(1).map((r) => {
    const o: Record<string, string> = {};
    head.forEach((h, i) => {
      o[h] = r[i] ?? "";
    });
    return o;
  });
}

function unifiedDiff(a: string[], b: string[], fromfile: string, tofile: string, n = 1): string[] {
  const sm = new SequenceMatcher(a, b, false);
  const groups = sm.getGroupedOpcodes(n);
  if (!groups.length) return [];
  const out = [`--- ${fromfile}`, `+++ ${tofile}`];
  const fmtRange = (start: number, stop: number) => {
    let beginning = start + 1;
    const len = stop - start;
    if (len === 1) return `${beginning}`;
    if (!len) beginning--;
    return `${beginning},${len}`;
  };
  for (const group of groups) {
    const first = group[0];
    const last = group[group.length - 1];
    out.push(`@@ -${fmtRange(first[1], last[2])} +${fmtRange(first[3], last[4])} @@`);
    for (const [tag, i1, i2, j1, j2] of group) {
      if (tag === "equal") {
        for (let i = i1; i < i2; i++) out.push(` ${a[i]}`);
        continue;
      }
      if (tag === "replace" || tag === "delete") {
        for (let i = i1; i < i2; i++) out.push(`-${a[i]}`);
      }
      if (tag === "replace" || tag === "insert") {
        for (let j = j1; j < j2; j++) out.push(`+${b[j]}`);
      }
    }
  }
  return out;
}

const FMT_PATTERNS: [string, RegExp][] = [
  ["date-time", /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?(\.\d+)?(Z|[+-]\d{2}:?\d{2})?$/],
  ["date", /^\d{4}-\d{2}-\d{2}$/],
  ["email", /^[^@\s]+@[^@\s]+\.[^@\s]+$/],
  ["uri", /^https?:\/\/\S+$/],
  ["uuid", /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/],
];

function inferSchema(v: unknown, o: { strict: boolean; formats: boolean }): Record<string, any> {
  if (v === null) return { type: "null" };
  if (typeof v === "boolean") return { type: "boolean" };
  if (typeof v === "number") return { type: Number.isInteger(v) ? "integer" : "number" };
  if (typeof v === "string") {
    const d: Record<string, any> = { type: "string" };
    if (o.formats) {
      for (const [n, rx] of FMT_PATTERNS) {
        if (rx.test(v)) {
          d.format = n;
          break;
        }
      }
    }
    return d;
  }
  if (Array.isArray(v)) {
    const items = v.map((x) => inferSchema(x, o));
    return { type: "array", items: items.length ? mergeSchemas(items, o) : {} };
  }
  const obj = v as Record<string, unknown>;
  const props: Record<string, any> = {};
  for (const [k, x] of Object.entries(obj)) props[k] = inferSchema(x, o);
  const d: Record<string, any> = {
    type: "object",
    properties: props,
    required: o.strict ? Object.keys(obj) : Object.entries(obj).filter(([, x]) => x !== null).map(([k]) => k),
  };
  if (o.strict) d.additionalProperties = false;
  return d;
}

function mergeSchemas(items: Record<string, any>[], o: { strict: boolean; formats: boolean }): Record<string, any> {
  const first = items[0];
  const types = new Set(items.map((i) => i.type));
  if (Array.from(types).every((t) => t === "integer" || t === "number")) {
    return types.has("number") ? { type: "number" } : first;
  }
  if (types.size === 1 && first.type === "object") {
    const props: Record<string, any> = {};
    const count: Record<string, number> = {};
    for (const it of items) {
      for (const [k, s] of Object.entries<any>(it.properties)) {
        props[k] = !(k in props) ? s : mergeSchemas([props[k], s], o);
        count[k] = (count[k] ?? 0) + 1;
      }
    }
    if (o.strict) {
      for (const k of Object.keys(props)) {
        if (count[k] !== items.length) props[k] = { anyOf: [props[k], { type: "null" }] };
      }
    }
    const d: Record<string, any> = {
      type: "object",
      properties: props,
      required: o.strict ? Object.keys(props) : Object.keys(props).filter((k) => count[k] === items.length),
    };
    if (o.strict) d.additionalProperties = false;
    return d;
  }
  if (types.size === 1) return first;
  const seen = new Map<string, Record<string, any>>();
  for (const it of items) {
    const key = JSON.stringify(it, Object.keys(it).sort());
    if (!seen.has(key)) seen.set(key, it);
  }
  return { anyOf: Array.from(seen.values()) };
}

function luhnOk(d: string): boolean {
  let s = 0;
  for (let i = 0; i < d.length; i++) {
    let n = Number(d[d.length - 1 - i]);
    if (i % 2 === 1) n = n > 4 ? n * 2 - 9 : n * 2;
    s += n;
  }
  return s % 10 === 0;
}

const SCRUB_RULES: [string, string, RegExp][] = [
  ["private_key", "PRIVATE_KEY", /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z ]*PRIVATE KEY-----/g],
  ["jwt", "JWT", /\beyJ[A-Za-z0-9_-]{8,}\.eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\b/g],
  ["api_key", "API_KEY", /\b(?:sk-[A-Za-z0-9_-]{16,}|sk_(?:live|test)_[A-Za-z0-9]{16,}|AKIA[0-9A-Z]{16}|ghp_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{30,}|xox[baprs]-[A-Za-z0-9-]{10,}|AIza[0-9A-Za-z_-]{30,}|glpat-[A-Za-z0-9_-]{16,})\b/g],
  ["bearer", "TOKEN", /\b(bearer|token|api[_-]?key|secret|password|passwd)\b(\s*[:=]\s*|\s+)(['"]?)([A-Za-z0-9._~+/=-]{8,})\3/gi],
  ["url_cred", "URL_CREDENTIALS", /\b([a-z][a-z0-9+.-]*:\/\/)([^/\s:@]+):([^/\s@]+)@/gi],
  ["email", "EMAIL", /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g],
  ["card", "CARD", /\b(?:\d[ -]?){13,19}\b/g],
  ["ipv4", "IP", /\b(?:(?:25[0-5]|2[0-4]\d|1?\d?\d)\.){3}(?:25[0-5]|2[0-4]\d|1?\d?\d)\b/g],
  ["ipv6", "IP", /\b(?:[0-9A-Fa-f]{1,4}:){7}[0-9A-Fa-f]{1,4}\b/g],
  ["phone", "PHONE", /(?<![\w.])\+?\d{1,3}[\s.-]?\(?\d{2,4}\)?[\s.-]?\d{3,4}[\s.-]?\d{3,4}(?!\w)/g],
];

const JT = new Set(["string", "number", "integer", "boolean", "array", "object", "null"]);
const GT = new Set(["STRING", "NUMBER", "INTEGER", "BOOLEAN", "ARRAY", "OBJECT"]);

function walkToolSchema(sch: unknown, path: string, prov: string, issues: [string, string, string][], strict: boolean, top = false) {
  if (!sch || typeof sch !== "object" || Array.isArray(sch)) {
    issues.push(["error", path, "Schema must be an object"]);
    return;
  }
  const s = sch as Record<string, any>;
  const t = s.type;
  if (t === undefined && !["anyOf", "oneOf", "allOf", "$ref", "enum"].some((k) => k in s)) {
    issues.push(["error", path, "Missing 'type'"]);
  }
  const tList = Array.isArray(t) ? t : t ? [t] : [];
  for (const tt of tList) {
    if (prov === "gemini" && GT.has(String(tt).toUpperCase())) continue;
    if (!JT.has(tt)) issues.push(["error", path, `Unknown type '${tt}'`]);
  }
  if ("enum" in s && (!Array.isArray(s.enum) || !s.enum.length)) {
    issues.push(["error", path, "'enum' must be a non-empty list"]);
  }
  if (prov === "gemini") {
    for (const k of ["additionalProperties", "$ref", "$schema", "oneOf", "allOf", "patternProperties", "const"]) {
      if (k in s) issues.push(["warning", path, `Gemini function schemas may not support '${k}'`]);
    }
  }
  if (t === "object" || "properties" in s) {
    let props = s.properties ?? {};
    if (!props || typeof props !== "object" || Array.isArray(props)) {
      issues.push(["error", path, "'properties' must be an object"]);
      props = {};
    }
    const req = s.required ?? [];
    if (!Array.isArray(req) || req.some((r: unknown) => typeof r === "string" && !(r in props))) {
      const missing = Array.isArray(req) ? req.filter((r: unknown) => !(String(r) in props)) : [];
      issues.push(["error", path, missing.length ? `'required' names unknown properties: ${missing.map(String).join(", ")}` : "'required' must be a list"]);
    }
    if (strict && prov === "gpt") {
      if (s.additionalProperties !== false) issues.push(["error", path, "Strict mode needs 'additionalProperties': false"]);
      const reqSet = new Set(Array.isArray(req) ? req : []);
      if (Object.keys(props).some((k) => !reqSet.has(k))) issues.push(["error", path, "Strict mode needs every property in 'required'"]);
    }
    for (const [k, v] of Object.entries<any>(props)) {
      if (v && typeof v === "object" && !v.description && top) {
        issues.push(["info", `${path}.${k}`, "Add a description so the model knows how to fill this in"]);
      }
      walkToolSchema(v, `${path}.${k}`, prov, issues, strict);
    }
  }
  if (t === "array") {
    if (!("items" in s)) issues.push([prov !== "gemini" ? "warning" : "error", path, "Array has no 'items' schema"]);
    else walkToolSchema(s.items, `${path}[]`, prov, issues, strict);
  }
  for (const k of ["anyOf", "oneOf", "allOf"]) {
    const arr = Array.isArray(s[k]) ? s[k] : [];
    arr.forEach((v: unknown, i: number) => walkToolSchema(v, `${path}.${k}[${i}]`, prov, issues, strict));
  }
}

function contentText(c: unknown): string {
  if (Array.isArray(c)) {
    return c
      .filter((b): b is Record<string, any> => Boolean(b && typeof b === "object" && (b.type ?? "text") === "text"))
      .map((b) => String(b.text ?? ""))
      .join("\n");
  }
  return c !== null && c !== undefined ? String(c) : "";
}

function pyJsonDumps(v: unknown): string {
  if (v === null) return "null";
  if (typeof v === "boolean" || typeof v === "number") return String(v);
  if (typeof v === "string") return JSON.stringify(v);
  if (Array.isArray(v)) return `[${v.map(pyJsonDumps).join(", ")}]`;
  return `{${Object.entries(v as Record<string, unknown>)
    .map(([k, val]) => `${JSON.stringify(k)}: ${pyJsonDumps(val)}`)
    .join(", ")}}`;
}

export const PROMPT_ENGINES = xkitEngine(catalog, {
  "llm-token-context-window-estimator": (p) => {
    const s = needText(p.text);
    const t = estimateTokens(s, p.kind);
    const rows = WINDOWS.map(([n, c]) => ({
      window: n,
      size: c,
      usedPct: pct(t, c),
      withReplyPct: pct(t + p.reserve, c),
      fits: t + p.reserve <= c ? "yes" : "no",
    }));
    const fit = rows.find((r) => r.fits === "yes")?.window ?? "none";
    return {
      answer: `About ${commaNum(t)} tokens; smallest window that fits: ${fit}`,
      estimatedTokens: t,
      lowEstimate: Math.trunc(t * 0.85),
      highEstimate: Math.trunc(Math.ceil(t * 1.25)),
      characters: s.length,
      words: s.trim() ? s.trim().split(/\s+/).length : 0,
      lines: (s.match(/\n/g) ?? []).length + 1,
      smallestFittingWindow: fit,
      windows: rows,
      note: "This is a statistical estimate. For exact counts use the model's own tokenizer.",
    };
  },

  "prompt-template-variable-expander": (p) => {
    const tpl = needText(p.template, "The template");
    const names: string[] = [];
    const seen = new Set<string>();
    for (const m of tpl.matchAll(/\{\{\s*([\w.-]+)\s*\}\}/g)) {
      if (!seen.has(m[1])) {
        seen.add(m[1]);
        names.push(m[1]);
      }
    }
    if (!names.length) throw xErr("NO_VARIABLES", "The template has no {{variable}} placeholders.");
    let rows: Record<string, unknown>[];
    if (p.format === "json") {
      const parsed = parseJson(p.data, "The data");
      if (!Array.isArray(parsed) || !parsed.every((r) => r && typeof r === "object" && !Array.isArray(r))) {
        throw xErr("INVALID_JSON", "The data must be a JSON list of objects.");
      }
      rows = parsed;
    } else {
      rows = csvToDicts(p.data);
    }
    if (!rows.length) throw xErr("EMPTY_INPUT", "There are no data rows.");
    if (rows.length > 1000) throw xErr("TOO_MANY_LINES", "Use at most 1,000 rows.");
    const out = rows.map((r, idx) =>
      tpl.replace(/\{\{\s*([\w.-]+)\s*\}\}/g, (full, k: string) => {
        const v = r[k];
        if (v === undefined || v === null || v === "") {
          if (p.missing === "error") throw xErr("MISSING_VARIABLE", `Row ${idx + 1} has no value for '${k}'.`);
          return p.missing === "blank" ? "" : full;
        }
        return String(v);
      }),
    );
    if (p.output === "jsonl") {
      const body = `${out.map((x) => JSON.stringify({ prompt: x })).join("\n")}\n`;
      return new FileOut(new Blob([body], { type: "application/x-ndjson" }), "prompts.jsonl", { answer: `${out.length} prompts` });
    }
    return {
      answer: `${out.length} prompt(s) from ${names.length} variable(s)`,
      variables: names.join(", "),
      count: out.length,
      totalEstimatedTokens: out.reduce((a, x) => a + estimateTokens(x), 0),
      prompts: out.map((x, i) => ({ row: i + 1, prompt: x })),
    };
  },

  "finetuning-jsonl-validator-counter": async (p, files) => {
    const raw = files.length ? await files[0].text() : String(p.jsonl ?? "");
    needText(raw, "The JSONL");
    const lines: [number, string][] = [];
    splitLines(raw).forEach((ln: string, idx: number) => {
      if (ln.trim()) lines.push([idx + 1, ln]);
    });
    if (lines.length > 20000) throw xErr("TOO_MANY_LINES", "Use at most 20,000 lines.");
    const issues: { line: number; problem: string }[] = [];
    let ok = 0;
    let tot = 0;
    const roles: Record<string, number> = {};
    for (const [i, ln] of lines) {
      let o: any;
      try {
        o = JSON.parse(ln);
      } catch {
        issues.push({ line: i, problem: "Not valid JSON" });
        continue;
      }
      const msgs = o && typeof o === "object" && !Array.isArray(o) ? o.messages : null;
      if (!Array.isArray(msgs) || !msgs.length) {
        issues.push({ line: i, problem: "Needs a non-empty 'messages' list" });
        continue;
      }
      let bad = false;
      let t = 0;
      if (typeof o.system === "string") t += estimateTokens(o.system);
      msgs.forEach((m: any, idx: number) => {
        const j = idx + 1;
        const r = m && typeof m === "object" ? m.role : undefined;
        let c = m && typeof m === "object" ? m.content : undefined;
        if (!["system", "user", "assistant", "tool", "developer"].includes(r)) {
          issues.push({ line: i, problem: `Message ${j} has role '${String(r ?? "None").slice(0, 15)}' (use system, user, assistant, tool)` });
          bad = true;
          return;
        }
        roles[r] = (roles[r] ?? 0) + 1;
        if (Array.isArray(c)) c = c.filter((b: any) => b && typeof b === "object").map((b: any) => String(b.text ?? "")).join(" ");
        if (typeof c !== "string" && !(r === "assistant" && Array.isArray(m.tool_calls))) {
          issues.push({ line: i, problem: `Message ${j} content must be text` });
          bad = true;
        } else if (typeof c === "string") {
          if (!c.trim() && !m.tool_calls) {
            issues.push({ line: i, problem: `Message ${j} (${r}) is empty` });
            bad = true;
          }
          t += estimateTokens(c) + 4;
        }
      });
      if (msgs.length && msgs[msgs.length - 1] && typeof msgs[msgs.length - 1] === "object" && msgs[msgs.length - 1].role !== "assistant") {
        issues.push({ line: i, problem: "The last message should be from the assistant" });
        bad = true;
      }
      if (!msgs.some((m: any) => m && typeof m === "object" && m.role === "user")) {
        issues.push({ line: i, problem: "No user message" });
        bad = true;
      }
      if (!bad) ok++;
      tot += t;
    }
    if (lines.length < p.min_examples) {
      issues.push({ line: 0, problem: `Only ${lines.length} examples; you expected at least ${p.min_examples}` });
    }
    return {
      answer: `${ok} of ${lines.length} examples are valid; about ${commaNum(tot)} tokens`,
      examples: lines.length,
      valid: ok,
      invalid: lines.length - ok,
      estimatedTotalTokens: tot,
      avgTokensPerExample: lines.length ? rInt(tot / lines.length) : 0,
      roleCounts: Object.entries(roles).map(([k, v]) => `${k}=${v}`).join(", "),
      issueCount: issues.length,
      issues: issues.slice(0, 200),
    };
  },

  "chat-transcript-json-markdown-converter": (p) => {
    const d = needText(p.data);
    const names: Record<string, string> = { system: "System", user: "User", assistant: "Assistant", tool: "Tool", developer: "Developer" };
    if (p.direction === "json_to_md") {
      const o = parseJson(d);
      const msgs = o && typeof o === "object" && !Array.isArray(o) ? o.messages : o;
      if (!Array.isArray(msgs) || !msgs.length) throw xErr("INVALID_JSON", "Expected a list of messages or an object with a 'messages' list.");
      const parts: string[] = [];
      if (o && typeof o === "object" && !Array.isArray(o) && o.system) {
        parts.push(`### System\n\n${contentText(o.system).trim()}`);
      }
      for (const m of msgs) {
        if (!m || typeof m !== "object" || !("role" in m)) throw xErr("INVALID_JSON", "Each message needs a 'role' and 'content'.");
        parts.push(`### ${names[m.role] ?? pyTitle(String(m.role))}\n\n${contentText(m.content).trim()}`);
      }
      const md = `${parts.join("\n\n")}\n`;
      return { answer: `${parts.length} message(s) converted to Markdown`, markdown: md, estimatedTokens: estimateTokens(md) };
    }
    const pieces = d.split(/^#{1,4}\s*(System|User|Assistant|Tool|Developer|Human|AI)\s*:?\s*$/m);
    if (pieces.length < 3) throw xErr("INVALID_MARKDOWN", "No '### User' or '### Assistant' headings were found.");
    const alias: Record<string, string> = { human: "user", ai: "assistant" };
    const msgs: { role: string; content: string }[] = [];
    for (let k = 1; k < pieces.length - 1; k += 2) {
      const r = pieces[k].toLowerCase();
      msgs.push({ role: alias[r] ?? r, content: pieces[k + 1].trim() });
    }
    let body: Record<string, unknown>;
    if (p.style === "claude") {
      const sysm = msgs.filter((m) => m.role === "system").map((m) => m.content).join("\n\n");
      body = sysm ? { system: sysm, messages: msgs.filter((m) => m.role !== "system") } : { messages: msgs };
    } else {
      body = { messages: msgs };
    }
    return { answer: `${msgs.length} message(s) converted to JSON`, json: JSON.stringify(body, null, 2), messageCount: msgs.length };
  },

  "llm-api-cost-throughput-calculator": (p) => {
    const ci = (p.in_tokens * (1 - p.cached_pct / 100) * p.in_price) / 1e6 + (p.in_tokens * (p.cached_pct / 100) * p.cache_price) / 1e6;
    const co = (p.out_tokens * p.out_price) / 1e6;
    const one = (ci + co) * (1 - p.batch_disc / 100);
    const day = one * p.calls;
    const nocache = ((p.in_tokens * p.in_price) / 1e6 + co) * (1 - p.batch_disc / 100) * p.calls;
    const c = p.currency;
    return {
      answer: `${c}${commaNum(day, 2)} per day, ${c}${commaNum(day * 30, 2)} per month`,
      costPerCall: rPy(one, 6),
      costPerDay: rPy(day, 2),
      costPerMonth30: rPy(day * 30, 2),
      costPerYear: rPy(day * 365, 2),
      cacheSavingPerMonth: rPy((nocache - day) * 30, 2),
      inputTokensPerDay: Math.trunc(p.in_tokens * p.calls),
      outputTokensPerDay: Math.trunc(p.out_tokens * p.calls),
      secondsPerCall: rPy(p.out_tokens / p.speed, 1),
      callsPerSecondAverage: rPy(p.calls / 86400, 3),
      parallelCallsNeededAtAverage: Math.ceil(((p.calls / 86400) * p.out_tokens) / p.speed),
      outputShareOfCostPct: ci + co ? rPy((100 * co) / (ci + co), 1) : 0,
      note: "Prices change often. Enter the current price from your provider's pricing page.",
    };
  },

  "structured-output-json-schema-builder": (p) => {
    const s = parseJson(p.sample, "The sample");
    if (!s || typeof s !== "object") throw xErr("INVALID_JSON", "The sample must be a JSON object or list.");
    let sch = inferSchema(s, { strict: p.strict, formats: p.formats });
    if (sch.type === "array") {
      sch = { type: "object", properties: { items: sch }, required: ["items"], ...(p.strict ? { additionalProperties: false } : {}) };
    }
    const name = (String(p.title).trim() || "schema").replace(/[^A-Za-z0-9_-]/g, "_").slice(0, 64);
    let out: Record<string, unknown>;
    if (p.wrap === "response_format") out = { type: "json_schema", json_schema: { name, strict: p.strict, schema: sch } };
    else if (p.wrap === "tool") out = { name, description: `Return a ${name} object.`, input_schema: sch };
    else out = { $schema: "https://json-schema.org/draft/2020-12/schema", title: name, ...sch };
    const txt = JSON.stringify(out, null, 2);
    const topFields = Object.keys(sch.properties ?? {}).length;
    return {
      answer: `Schema with ${topFields} top-level field(s)`,
      schema: txt,
      topLevelFields: topFields,
      note: "A sample cannot show optional fields or all values. Add enums and descriptions by hand. Null values become nullable only in strict mode.",
    };
  },

  "xml-tag-prompt-wrapper": (p) => {
    const tg = String(p.tags).split(",").map((x) => x.trim());
    if (tg.length !== 4 || !tg.every((x) => /^[A-Za-z_][\w.-]*$/.test(x))) {
      throw xErr("INVALID_TAGS", "Give four tag names separated by commas. Use letters, numbers, - or _.");
    }
    const [ti, tc, te, tq] = tg;
    if (!["instructions", "context", "examples", "query"].some((k) => String(p[k]).trim())) {
      throw xErr("EMPTY_INPUT", "Fill in at least one part.");
    }
    const blocks: Record<string, string> = {};
    if (String(p.instructions).trim()) blocks.i = `<${ti}>\n${String(p.instructions).trim()}\n</${ti}>`;
    if (String(p.context).trim()) blocks.c = `<${tc}>\n${String(p.context).trim()}\n</${tc}>`;
    const ex = String(p.examples).split(/^\s*---\s*$/m).map((x) => x.trim()).filter(Boolean);
    if (ex.length) {
      blocks.e = `<${te}>\n${ex.map((x, i) => `<example${p.numbered ? ` index="${i + 1}"` : ""}>\n${x}\n</example>`).join("\n")}\n</${te}>`;
    }
    if (String(p.query).trim()) blocks.q = `<${tq}>\n${String(p.query).trim()}\n</${tq}>`;
    const order = p.order === "ctx_first" ? ["c", "i", "e", "q"] : ["i", "c", "e", "q"];
    const out = order.filter((k) => k in blocks).map((k) => blocks[k]).join("\n\n");
    const warn = tg
      .filter((t) => ["instructions", "context", "examples", "query"].some((k) => String(p[k]).includes(`</${t}>`)))
      .map((t) => `Your text contains </${t}>, which would end the tag early.`);
    return {
      answer: `${Object.keys(blocks).length} tagged block(s), about ${estimateTokens(out)} tokens`,
      prompt: out,
      estimatedTokens: estimateTokens(out),
      exampleCount: ex.length,
      warnings: warn.join("\n") || "(none)",
    };
  },

  "rag-text-chunker-preview": (p) => {
    const s = needText(p.text).replace(/\r\n/g, "\n");
    const size = p.size;
    const ov = p.overlap;
    if (ov >= size) throw xErr("INVALID_OVERLAP", "Overlap must be smaller than the chunk size.");
    const cost = p.unit === "tokens" ? (x: string) => estimateTokens(x) : (x: string) => x.length;
    const chunks: string[] = [];
    if (p.strategy === "fixed") {
      const cs = p.unit === "tokens" ? size * 4 : size;
      const co = p.unit === "tokens" ? ov * 4 : ov;
      let i = 0;
      while (i < s.length) {
        chunks.push(s.slice(i, i + cs));
        if (i + cs >= s.length) break;
        i += cs - co;
      }
    } else {
      const segs =
        p.strategy === "paragraph"
          ? s.split(/\n\s*\n/).map((x) => x.trim()).filter(Boolean)
          : s.split(/(?<=[.!?។])\s+|\n+/).map((x) => x.trim()).filter(Boolean);
      let cur: string[] = [];
      let curc = 0;
      for (const sg of segs) {
        const c = cost(sg);
        if (cur.length && curc + c > size) {
          chunks.push(cur.join(" "));
          const keep: string[] = [];
          let kc = 0;
          for (let k = cur.length - 1; k >= 0; k--) {
            const x = cur[k];
            if (kc + cost(x) > ov) break;
            keep.unshift(x);
            kc += cost(x);
          }
          cur = keep;
          curc = kc;
        }
        cur.push(sg);
        curc += c;
      }
      if (cur.length) chunks.push(cur.join(" "));
    }
    if (chunks.length > 5000) throw xErr("TOO_MANY_LINES", "That makes more than 5,000 chunks. Use a larger size.");
    const rows = chunks.map((c, i) => ({
      chunk: i + 1,
      tokens: estimateTokens(c),
      chars: c.length,
      preview: (c.slice(0, p.preview) + (c.length > p.preview ? "..." : "")).replace(/\n/g, " "),
    }));
    return {
      answer: `${chunks.length} chunk(s), average ${rInt(rows.reduce((a, r) => a + r.tokens, 0) / rows.length)} tokens`,
      chunkCount: chunks.length,
      largestChunkTokens: Math.max(...rows.map((r) => r.tokens)),
      smallestChunkTokens: Math.min(...rows.map((r) => r.tokens)),
      totalTokensWithOverlap: rows.reduce((a, r) => a + r.tokens, 0),
      originalTokens: estimateTokens(s),
      chunks: rows,
      fullText: chunks.join("\n\n=====\n\n"),
    };
  },

  "prompt-ab-diff-comparator": (p) => {
    const a = String(p.a ?? "");
    const b = String(p.b ?? "");
    if (!a.trim() && !b.trim()) throw xErr("EMPTY_INPUT", "Paste at least one version.");
    const norm = p.ignore_ws ? (x: string) => x.replace(/[ \t]+/g, " ").trim() : (x: string) => x;
    const A = p.mode === "line" ? splitLines(a).map(norm) : norm(a).trim().split(/\s+/).filter(Boolean);
    const B = p.mode === "line" ? splitLines(b).map(norm) : norm(b).trim().split(/\s+/).filter(Boolean);
    const sm = new SequenceMatcher(A, B, false);
    const ops: { change: string; positionA?: number; positionB?: number; text: string }[] = [];
    let add = 0;
    let rem = 0;
    let matches = 0;
    const sep = p.mode === "line" ? "\n" : " ";
    for (const [tag, i1, i2, j1, j2] of sm.getOpcodes()) {
      if (tag === "equal") {
        matches += i2 - i1;
        continue;
      }
      if (i2 > i1) {
        rem += i2 - i1;
        ops.push({ change: "removed", positionA: i1 + 1, text: A.slice(i1, i2).join(sep).slice(0, 300) });
      }
      if (j2 > j1) {
        add += j2 - j1;
        ops.push({ change: "added", positionB: j1 + 1, text: B.slice(j1, j2).join(sep).slice(0, 300) });
      }
    }
    const ta = estimateTokens(a);
    const tb = estimateTokens(b);
    const delta = tb - ta;
    const ratio = A.length + B.length ? (2 * matches) / (A.length + B.length) : 1.0;
    return {
      answer: `${add} added, ${rem} removed, ${rPy(100 * (1 - ratio), 1)}% different, ${delta >= 0 ? "+" : ""}${delta} tokens`,
      unit: `${p.mode}s`,
      added: add,
      removed: rem,
      similarityPct: rPy(100 * ratio, 1),
      tokensA: ta,
      tokensB: tb,
      tokenDelta: delta,
      tokenDeltaPct: ta ? rPy((100 * delta) / ta, 1) : 0,
      changes: ops.slice(0, 300),
      unifiedDiff: p.mode === "line" ? unifiedDiff(A, B, "A", "B", 1).join("\n") : "",
    };
  },

  "prompt-pii-secret-scrubber": (p) => {
    let s = needText(p.text);
    const on: Record<string, boolean> = {
      private_key: p.api_key,
      jwt: p.api_key,
      api_key: p.api_key,
      bearer: p.api_key,
      url_cred: p.url_cred,
      email: p.email,
      card: p.card,
      ipv4: p.ip,
      ipv6: p.ip,
      phone: p.phone,
    };
    const counts: Record<string, number> = {};
    const seen = new Map<string, number>();
    const repFor = (label: string, val: string) => {
      counts[label] = (counts[label] ?? 0) + 1;
      if (p.style === "mask") return "***";
      if (p.style === "plain") return `[${label}]`;
      const k = `${label}\0${val}`;
      if (!seen.has(k)) {
        const n = Array.from(seen.keys()).filter((x) => x.startsWith(`${label}\0`)).length + 1;
        seen.set(k, n);
      }
      return `[${label}_${seen.get(k)}]`;
    };
    for (const [key, label, rx] of SCRUB_RULES) {
      if (!on[key]) continue;
      if (key === "card") {
        s = s.replace(rx, (m) => {
          const digits = m.replace(/\D/g, "");
          return digits.length >= 13 && digits.length <= 19 && luhnOk(digits) ? repFor(label, m) : m;
        });
      } else if (key === "bearer") {
        s = s.replace(rx, (_m, g1: string, g2: string, _g3: string, g4: string) => `${g1}${g2}${repFor(label, g4)}`);
      } else if (key === "url_cred") {
        s = s.replace(rx, (_m, g1: string, g2: string, g3: string) => `${g1}${g2}:${repFor(label, g3)}@`);
      } else {
        s = s.replace(rx, (m) => repFor(label, m));
      }
    }
    const total = Object.values(counts).reduce((a, b) => a + b, 0);
    return {
      answer: `${total} item(s) redacted`,
      redactedCount: total,
      byType: Object.entries(counts).map(([k, v]) => `${k}=${v}`).join(", ") || "none",
      cleanText: s,
      note: "Pattern-based. Names, addresses and unusual secrets are NOT detected, so read the result before you paste it anywhere.",
    };
  },

  "tool-function-calling-schema-validator": (p) => {
    let data = parseJson(needText(p.tools, "The tool definition"));
    if (data && typeof data === "object" && !Array.isArray(data) && "tools" in data) data = data.tools;
    if (data && typeof data === "object" && !Array.isArray(data) && "functionDeclarations" in data) data = data.functionDeclarations;
    if (data && typeof data === "object" && !Array.isArray(data)) data = [data];
    if (!Array.isArray(data) || !data.length) throw xErr("INVALID_JSON", "Expected a tool object or a list of tools.");
    if (data.length > 128) throw xErr("TOO_MANY_LINES", "Use at most 128 tools.");
    const names: Record<string, number> = {};
    const issues: [string, string, string][] = [];
    const res: { tool: string; style: string }[] = [];
    const styleNames: Record<string, string> = { gpt: "OpenAI", claude: "Anthropic", gemini: "Gemini" };
    data.forEach((t: any, i: number) => {
      if (!t || typeof t !== "object" || Array.isArray(t)) {
        issues.push(["error", `tools[${i}]`, "Each tool must be an object"]);
        return;
      }
      let prov = p.provider;
      if (prov === "auto") {
        prov = t.type === "function" || "function" in t ? "gpt" : "input_schema" in t ? "claude" : "parameters" in t && "name" in t ? "gemini" : "gpt";
      }
      const fn = prov === "gpt" ? (t.function ?? t) : t;
      const name = fn.name;
      const path = `tools[${i}]${typeof name === "string" ? `.${name}` : ""}`;
      if (typeof name !== "string" || !/^[A-Za-z0-9_-]{1,64}$/.test(name)) {
        issues.push(["error", path, "Name must be 1-64 letters, numbers, _ or -"]);
      } else {
        names[name] = (names[name] ?? 0) + 1;
      }
      if (!String(fn.description ?? "").trim()) issues.push(["warning", path, "Add a clear description. Models pick tools from it"]);
      else if (String(fn.description).length < 15) issues.push(["info", path, "Description is very short"]);
      const key = prov === "claude" ? "input_schema" : "parameters";
      const sch = fn[key];
      if (sch === undefined || sch === null) {
        if (prov === "claude") issues.push(["error", path, "Anthropic tools need 'input_schema'"]);
        else issues.push(["info", path, "No parameters: the tool takes no arguments"]);
      } else {
        if (sch && typeof sch === "object" && !Array.isArray(sch) && String(sch.type ?? "").toLowerCase() !== "object") {
          issues.push(["error", path, "Top-level parameters must have type 'object'"]);
        }
        walkToolSchema(sch, path, prov, issues, Boolean(fn.strict || t.strict), true);
      }
      res.push({ tool: name || `#${i}`, style: styleNames[prov] });
    });
    for (const [n, c] of Object.entries(names)) {
      if (c > 1) issues.push(["error", n, `Name used ${c} times`]);
    }
    const errs = issues.filter((x) => x[0] === "error").length;
    const warns = issues.filter((x) => x[0] === "warning").length;
    return {
      answer: `${!errs ? "Valid" : `${errs} error(s)`} - ${data.length} tool(s), ${warns} warning(s)`,
      valid: !errs ? "yes" : "no",
      toolCount: data.length,
      errors: errs,
      tools: res,
      issues: issues.map(([level, where, message]) => ({ level, where, message })),
    };
  },

  "few-shot-example-formatter": (p) => {
    const raw = needText(p.pairs, "The pairs");
    const pairs: [string, string][] = [];
    if (/^\s*input\s*:/im.test(raw)) {
      for (const blk of raw.split(/^\s*---\s*$/m)) {
        if (!blk.trim()) continue;
        const m = /input\s*:\s*([\s\S]*?)\s*output\s*:\s*([\s\S]*)/i.exec(blk);
        if (!m) throw xErr("INVALID_PAIR", "Each block needs both 'Input:' and 'Output:'.");
        pairs.push([m[1].trim(), m[2].trim()]);
      }
    } else {
      for (const ln of linesOf(raw, 1000)) {
        const idx = ln.indexOf("=>");
        if (idx < 0) throw xErr("INVALID_PAIR", `Line '${ln.slice(0, 40)}' needs ' => ' between input and output.`);
        pairs.push([ln.slice(0, idx).trim(), ln.slice(idx + 2).trim()]);
      }
    }
    if (!pairs.length || pairs.some(([a, b]) => !a || !b)) throw xErr("INVALID_PAIR", "Every pair needs a non-empty input and output.");
    const L1 = String(p.in_label).trim() || "Input";
    const L2 = String(p.out_label).trim() || "Output";
    let out: string;
    if (p.format === "jsonl") {
      const sys = String(p.system).trim() ? [{ role: "system", content: p.system }] : [];
      out = pairs.map(([a, b]) => JSON.stringify({ messages: [...sys, { role: "user", content: a }, { role: "assistant", content: b }] })).join("\n");
    } else if (p.format === "xml") {
      out = `<examples>\n${pairs.map(([a, b], i) => `<example${p.number ? ` index="${i + 1}"` : ""}>\n<${L1.toLowerCase()}>${a}</${L1.toLowerCase()}>\n<${L2.toLowerCase()}>${b}</${L2.toLowerCase()}>\n</example>`).join("\n")}\n</examples>`;
    } else if (p.format === "markdown") {
      out = pairs.map(([a, b], i) => `${p.number ? `### Example ${i + 1}\n` : ""}**${L1}:** ${a}\n**${L2}:** ${b}`).join("\n\n");
    } else {
      out = pairs.map(([a, b], i) => `${p.number ? `Example ${i + 1}:\n` : ""}${L1}: ${a}\n${L2}: ${b}`).join("\n\n");
    }
    return {
      answer: `${pairs.length} example(s), about ${estimateTokens(out)} tokens`,
      exampleCount: pairs.length,
      estimatedTokens: estimateTokens(out),
      formatted: out,
    };
  },

  "embedding-vector-storage-calculator": (p) => {
    const bpv = ({ float32: 4, float16: 2, int8: 1, binary: 0.125 } as Record<string, number>)[p.dtype];
    const vec = p.count * p.dims * bpv;
    const graph = p.count * (p.m * 2 * 4 * 1.1 + 8);
    const meta = p.count * p.meta_bytes;
    const orig = p.keep_original && p.dtype !== "float32" ? p.count * p.dims * 4 : 0;
    const ram = (vec + graph) * p.replicas;
    const disk = (vec + graph + meta + orig) * p.replicas;
    const g = (b: number) => rPy(b / 1e9, 3);
    const gi = (b: number) => rPy(b / 2 ** 30, 3);
    return {
      answer: `RAM about ${g(ram)} GB, disk about ${g(disk)} GB`,
      vectorsGB: g(vec),
      hnswGraphGB: g(graph),
      metadataGB: g(meta),
      originalVectorsGB: g(orig),
      ramGB: g(ram),
      ramGiB: gi(ram),
      diskGB: g(disk),
      diskGiB: gi(disk),
      bytesPerVector: rPy(vec / p.count, 2),
      compressionVsFloat32: `${fN(4 / bpv, 1)}x`,
      note: "HNSW graph size is an estimate (about 2 x M links of 4 bytes each, plus 10% overhead). Real engines add their own overhead, so keep 20 to 30 percent spare.",
    };
  },

  "csv-to-prompt-jsonl-builder": (p) => {
    const raw = needText(p.csv, "The CSV").trim();
    const rawRows = csvRead(raw);
    const cols = rawRows[0] ?? [];
    for (const [k, lab] of [
      ["user_col", "user"],
      ["assistant_col", "assistant"],
    ] as const) {
      if (!cols.includes(String(p[k]).trim())) {
        throw xErr("COLUMN_NOT_FOUND", `The ${lab} column '${String(p[k]).trim().slice(0, 25)}' is not in the CSV. Columns: ${cols.join(", ").slice(0, 100)}.`);
      }
    }
    const sysCol = String(p.system_col).trim();
    if (sysCol && !cols.includes(sysCol)) {
      throw xErr("COLUMN_NOT_FOUND", `The system column '${sysCol.slice(0, 25)}' is not in the CSV.`);
    }
    const dicts = csvToDicts(raw);
    const rows: Record<string, unknown>[] = [];
    let skipped = 0;
    for (let i = 0; i < dicts.length; i++) {
      const r = dicts[i];
      const u = (r[String(p.user_col).trim()] ?? "").trim();
      const a = (r[String(p.assistant_col).trim()] ?? "").trim();
      if (!u || !a) {
        if (p.skip === "error") throw xErr("EMPTY_VALUE", `CSV row ${i + 2} has an empty user or assistant value.`);
        skipped++;
        continue;
      }
      const sysm = sysCol ? (r[sysCol] ?? "").trim() : String(p.system_text).trim();
      rows.push({
        messages: [...(sysm ? [{ role: "system", content: sysm }] : []), { role: "user", content: u }, { role: "assistant", content: a }],
      });
      if (rows.length > 20000) throw xErr("TOO_MANY_LINES", "Use at most 20,000 rows.");
    }
    if (!rows.length) throw xErr("EMPTY_INPUT", "No usable rows were found.");
    const lines = rows.map((r) => pyJsonDumps(r));
    if (p.output === "jsonl") {
      return new FileOut(new Blob([`${lines.join("\n")}\n`], { type: "application/x-ndjson" }), "training.jsonl", { answer: `${rows.length} rows` });
    }
    return {
      answer: `${rows.length} example(s) built, ${skipped} skipped`,
      examples: rows.length,
      skipped,
      estimatedTokens: lines.reduce((a, x) => a + estimateTokens(x), 0),
      firstLines: lines.slice(0, 3).join("\n"),
    };
  },

  "prompt-whitespace-token-compressor": (p) => {
    const s = needText(p.text).replace(/\r\n/g, "\n");
    const parts = s.split(/(```[\s\S]*?```)/);
    const out = parts.map((seg, i) => {
      if (i % 2 === 1) return seg;
      let t = seg;
      if (p.comments) t = t.replace(/<!--[\s\S]*?-->[ \t]*\n?/g, "");
      if (p.tabs) t = t.replace(/\t/g, "  ");
      if (p.spaces) t = t.replace(/(?<=\S) {2,}(?=\S)/g, " ");
      if (p.trailing) t = t.replace(/[ \t]+$/gm, "");
      if (p.dups) {
        const res: string[] = [];
        for (const ln of t.split("\n")) {
          if (res.length && ln.trim() && ln.trim() === res[res.length - 1].trim()) continue;
          res.push(ln);
        }
        t = res.join("\n");
      }
      if (p.blank) t = t.replace(/\n{3,}/g, "\n\n");
      return t;
    });
    const r = `${out.join("").replace(/^\n+|\n+$/g, "")}\n`;
    const a = estimateTokens(s);
    const b = estimateTokens(r);
    return {
      answer: `${a} to ${b} tokens (${a ? rPy((100 * (a - b)) / a, 1) : 0}% saved)`,
      tokensBefore: a,
      tokensAfter: b,
      tokensSaved: a - b,
      charsBefore: s.length,
      charsAfter: r.length,
      compressed: r,
      note: "Code blocks inside ``` fences are left exactly as they were. Indentation inside lists is kept.",
    };
  },

  "llm-context-price-comparison-matrix": (p) => {
    const parsed: string[][] = [];
    for (const ln of linesOf(p.models, 100)) {
      const parts = ln.split("|").map((x) => x.trim());
      if (parts.length < 4) throw xErr("INVALID_LINE", `Line '${ln.slice(0, 40)}' needs name | context | input price | output price.`);
      const ctxV = Number(parts[1].replace(/,/g, ""));
      const piV = Number(parts[2]);
      const poV = Number(parts[3]);
      if ([ctxV, piV, poV].some((v) => Number.isNaN(v))) {
        throw xErr("INVALID_NUMBER", `Line '${ln.slice(0, 40)}' has a number that cannot be read.`);
      }
      parsed.push(parts);
    }
    if (!parsed.length) throw xErr("EMPTY_INPUT", "Add at least one model line.");
    const rows = parsed.map(([n, c, pi, po]) => {
      const ctx = Math.trunc(Number(c.replace(/,/g, "")));
      const pi_ = Number(pi);
      const po_ = Number(po);
      if (Math.min(ctx, pi_, po_) < 0) throw xErr("INVALID_NUMBER", `Numbers for ${n.slice(0, 20)} must be zero or more.`);
      const per = (p.in_tokens * pi_ + p.out_tokens * po_) / 1e6;
      const fits = p.in_tokens + p.out_tokens <= ctx;
      return {
        model: n,
        context: ctx,
        inputPer1M: pi_,
        outputPer1M: po_,
        costPerCall: rPy(per, 6),
        costPerMonth: rPy(per * p.calls, 2),
        fits: fits ? "yes" : "no",
        maxInputWithReply: Math.max(0, ctx - p.out_tokens),
      };
    });
    const ok = rows.filter((r) => r.fits === "yes");
    const cheap = ok.length ? ok.reduce((a, b) => (b.costPerMonth < a.costPerMonth ? b : a)) : null;
    rows.sort((a, b) => Number(a.fits === "no") - Number(b.fits === "no") || a.costPerMonth - b.costPerMonth);
    const mostExpensive = rows.reduce((a, b) => (b.costPerMonth > a.costPerMonth ? b : a)).model;
    return {
      answer: cheap ? `Cheapest that fits: ${cheap.model} at ${p.currency}${commaNum(cheap.costPerMonth, 2)} per month` : "No model fits this prompt size",
      cheapest: cheap ? cheap.model : "none",
      mostExpensive,
      matrix: rows,
      note: "Prices are what you typed in. Check each provider's current price list before you decide.",
    };
  },
});
