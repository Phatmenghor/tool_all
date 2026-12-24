/* Operations on the normalised collection model: edit commands, validation, diff, merge, split, assertions and the (browser-only) runner.
 * Scripts of a collection are shown but NEVER executed; only the simple declarative assertion lines are evaluated. */
import { ERR, fail } from "./spec";
import { emptyRequest, toCurl, type HeaderPair, type RequestSpec } from "./request";
import { classifyTarget, CORS_NOTE, isFailure, sendRequest, assertBudget, type SendResult } from "./send";
import { findVariables, getPath, substitute, substituteSpec, type VarMap } from "./vars";
import {
  cloneCollection,
  ensureIds,
  MAX_DEPTH,
  newCollection,
  requestsOf,
  walk,
  type CAuth,
  type CItem,
  type Collection,
  type CVar,
} from "./postman";
import { isSecretName } from "./vars";

// ------------------------------------------------------------------ edit commands

export const OPS_HELP = [
  'rename "New collection name"',
  "describe Some description",
  "set-variable key=value | remove-variable key",
  "add-header Name: value [@ scope] | set-header Name: value [@ scope] | remove-header Name [@ scope]",
  "replace-url old => new | replace-text old => new",
  "set-auth bearer <token> | set-auth basic <user> <password> | set-auth none",
  "rename-item Old => New | remove-item Name | set-method Name => PATCH",
  "strip-scripts | strip-auth | sort-items",
].join("\n");

function scoped(c: Collection, scope: string | undefined): CItem[] {
  const out: CItem[] = [];
  const add = (it: CItem) => walk([it], (x) => x.kind === "request" && out.push(x));
  if (!scope) {
    walk(c.items, (x) => x.kind === "request" && out.push(x));
    return out;
  }
  walk(c.items, (x) => {
    if (x.name === scope) add(x);
  });
  return [...new Set(out)];
}
function splitScope(rest: string): { body: string; scope?: string } {
  const i = rest.lastIndexOf(" @ ");
  return i < 0 ? { body: rest.trim() } : { body: rest.slice(0, i).trim(), scope: rest.slice(i + 3).trim() };
}
function removeByName(items: CItem[], name: string): number {
  let n = 0;
  for (let i = items.length - 1; i >= 0; i--) {
    if (items[i].name === name) {
      items.splice(i, 1);
      n++;
    } else if (items[i].kind === "folder") n += removeByName(items[i].children, name);
  }
  return n;
}
function sortRec(items: CItem[]): void {
  items.sort((a, b) => (a.kind === b.kind ? a.name.localeCompare(b.name) : a.kind === "folder" ? -1 : 1));
  for (const i of items) if (i.kind === "folder") sortRec(i.children);
}
const unq = (s: string): string => (/^(["']).*\1$/.test(s.trim()) ? s.trim().slice(1, -1) : s.trim());

/** Applies line commands to a copy of the collection. Unknown commands are errors (never silently ignored). */
export function applyOps(source: Collection, ops: string): { collection: Collection; log: string[] } {
  const c = cloneCollection(source);
  const log: string[] = [];
  const lines = ops
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith("#"));
  if (lines.length > 500) fail("TOO_MANY", ["More than {max} commands.", "ពាក្យបញ្ជាលើស {max}។"], { max: 500 });
  for (const line of lines) {
    const sp = line.indexOf(" ");
    const cmd = (sp < 0 ? line : line.slice(0, sp)).toLowerCase();
    const arg = sp < 0 ? "" : line.slice(sp + 1).trim();
    const bad = (hint: string): never =>
      fail("BAD_COMMAND", ['Cannot apply "{line}": {hint}.', 'មិនអាចអនុវត្ត "{line}" ទេ៖ {hint}។'], { line: line.slice(0, 80), hint });
    switch (cmd) {
      case "rename":
        if (!arg) bad("a name is required");
        c.name = unq(arg);
        log.push(`Collection renamed to "${c.name}".`);
        break;
      case "describe":
        c.description = arg;
        log.push("Description set.");
        break;
      case "set-variable": {
        const i = arg.indexOf("=");
        if (i < 1) bad("use key=value");
        const key = arg.slice(0, i).trim();
        const value = arg.slice(i + 1).trim();
        const ex = c.variables.find((v) => v.key === key);
        if (ex) ex.value = value;
        else c.variables.push({ key, value, secret: isSecretName(key), enabled: true });
        log.push(`Variable ${key} set.`);
        break;
      }
      case "remove-variable":
        c.variables = c.variables.filter((v) => v.key !== arg);
        log.push(`Variable ${arg} removed.`);
        break;
      case "add-header":
      case "set-header": {
        const { body, scope } = splitScope(arg);
        const i = body.indexOf(":");
        if (i < 1) bad("use Name: value");
        const name = body.slice(0, i).trim();
        const value = body.slice(i + 1).trim();
        let n = 0;
        for (const it of scoped(c, scope)) {
          const ex = it.headers.find((h) => h.name.toLowerCase() === name.toLowerCase());
          if (ex) {
            if (cmd === "set-header") {
              ex.value = value;
              n++;
            }
          } else {
            it.headers.push({ name, value, enabled: true });
            n++;
          }
        }
        log.push(`${cmd} ${name}: ${n} request(s) changed.`);
        break;
      }
      case "remove-header": {
        const { body, scope } = splitScope(arg);
        let n = 0;
        for (const it of scoped(c, scope)) {
          const before = it.headers.length;
          it.headers = it.headers.filter((h) => h.name.toLowerCase() !== body.toLowerCase());
          n += before - it.headers.length;
        }
        log.push(`remove-header ${body}: ${n} header(s) removed.`);
        break;
      }
      case "replace-url":
      case "replace-text": {
        const i = arg.indexOf("=>");
        if (i < 1) bad("use old => new");
        const from = arg.slice(0, i).trim();
        const to = arg.slice(i + 2).trim();
        if (!from) bad("the text to replace is empty");
        let n = 0;
        const rep = (s: string): string => {
          if (!s.includes(from)) return s;
          n++;
          return s.split(from).join(to);
        };
        for (const it of scoped(c, undefined)) {
          it.url = rep(it.url);
          if (cmd === "replace-text") {
            for (const h of it.headers) h.value = rep(h.value);
            if (it.body.text !== undefined) it.body.text = rep(it.body.text);
            for (const f of it.body.fields ?? []) f.value = rep(f.value);
          }
        }
        log.push(`${cmd}: ${n} value(s) changed.`);
        break;
      }
      case "set-auth": {
        const [kind, ...rest] = arg.split(/\s+/);
        const k = (kind ?? "").toLowerCase();
        let a: CAuth;
        if (k === "bearer") a = { type: "bearer", token: rest.join(" ") };
        else if (k === "basic") a = { type: "basic", username: rest[0] ?? "", password: rest.slice(1).join(" ") };
        else if (k === "none") a = { type: "none" };
        else return bad("use bearer <token>, basic <user> <password> or none");
        c.auth = a;
        log.push(`Collection auth set to ${k}.`);
        break;
      }
      case "rename-item": {
        const i = arg.indexOf("=>");
        if (i < 1) bad("use Old => New");
        const from = arg.slice(0, i).trim();
        const to = arg.slice(i + 2).trim();
        let n = 0;
        walk(c.items, (it) => {
          if (it.name === from) {
            it.name = to;
            n++;
          }
        });
        log.push(`rename-item: ${n} item(s) renamed.`);
        break;
      }
      case "set-method": {
        const i = arg.indexOf("=>");
        if (i < 1) bad("use Name => METHOD");
        const to = arg
          .slice(i + 2)
          .trim()
          .toUpperCase();
        if (!/^[A-Z]{3,10}$/.test(to)) bad("the method is not valid");
        let n = 0;
        walk(c.items, (it) => {
          if (it.kind === "request" && it.name === arg.slice(0, i).trim()) {
            it.method = to;
            n++;
          }
        });
        log.push(`set-method: ${n} request(s) changed.`);
        break;
      }
      case "remove-item":
        log.push(`remove-item: ${removeByName(c.items, unq(arg))} item(s) removed.`);
        break;
      case "strip-scripts": {
        let n = c.events.length;
        c.events = [];
        walk(c.items, (it) => {
          n += it.events.length;
          it.events = [];
        });
        log.push(`strip-scripts: ${n} script(s) removed.`);
        break;
      }
      case "strip-auth": {
        c.auth = undefined;
        walk(c.items, (it) => {
          it.auth = undefined;
          it.headers = it.headers.filter((h) => !/^(authorization|proxy-authorization)$/i.test(h.name));
        });
        log.push("strip-auth: authentication removed everywhere.");
        break;
      }
      case "sort-items":
        sortRec(c.items);
        log.push("Items sorted (folders first, then A-Z).");
        break;
      default:
        bad(`unknown command "${cmd}"`);
    }
  }
  return { collection: c, log };
}

// ------------------------------------------------------------------ validation

export interface Issue {
  level: "error" | "warning" | "info";
  where: string;
  message: string;
}
const METHOD_OK = /^(GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS|TRACE|CONNECT)$/;
export function validateCollection(c: Collection, raw?: unknown): Issue[] {
  const out: Issue[] = [];
  const add = (level: Issue["level"], where: string, message: string) => out.push({ level, where, message });
  const r = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : undefined;
  const info = r && typeof r.info === "object" && r.info ? (r.info as Record<string, unknown>) : undefined;
  if (info) {
    if (typeof info.name !== "string" || !info.name) add("error", "info.name", "The collection has no name.");
    if (typeof info.schema !== "string") add("error", "info.schema", "Missing info.schema; Postman needs the collection schema URL.");
    else if (!/collection\/v2\.[01]\.0\/collection\.json$/.test(info.schema))
      add("warning", "info.schema", `Unknown schema URL: ${info.schema.slice(0, 80)}`);
    if (!info._postman_id) add("info", "info._postman_id", "No _postman_id; Postman creates one on import.");
  }
  if (!c.items.length) add("error", "item", "The collection has no items.");
  const ids = new Set<string>();
  const siblingNames = (items: CItem[], where: string) => {
    const seen = new Set<string>();
    for (const i of items) {
      const k = i.name.toLowerCase() + "|" + i.kind;
      if (seen.has(k)) add("warning", where, `Two ${i.kind}s are named "${i.name}" in the same folder.`);
      seen.add(k);
    }
  };
  siblingNames(c.items, "(root)");
  const defined = new Set(c.variables.map((v) => v.key));
  const used = new Map<string, string>();
  const note = (text: string, where: string) => {
    for (const v of findVariables(text)) if (!used.has(v)) used.set(v, where);
  };
  let secretsFound = 0;
  try {
    walk(c.items, (it, path) => {
      const where = [...path, it.name].join(" / ");
      if (it.id) {
        if (ids.has(it.id)) add("error", where, `Duplicate id "${it.id}".`);
        ids.add(it.id);
      }
      if (!it.name.trim()) add("warning", where, "Empty name.");
      if (it.kind === "folder") {
        if (!it.children.length) add("warning", where, "Empty folder.");
        siblingNames(it.children, where);
        if (path.length + 1 >= MAX_DEPTH) add("warning", where, "Very deep nesting.");
        for (const e of it.events) add("info", where, `Folder ${e.listen} script is present; it is shown, never executed.`);
        return;
      }
      if (!METHOD_OK.test(it.method)) add("error", where, `Unknown method "${it.method}".`);
      if (!it.url.trim()) add("error", where, "The request has no URL.");
      else if (!/^(https?:\/\/|\{\{)/i.test(it.url)) add("warning", where, "The URL does not start with http(s):// or a {{variable}}.");
      if (/^http:\/\//i.test(it.url) && !/localhost|127\.0\.0\.1|\[::1\]/.test(it.url)) add("warning", where, "Plain http URL (no TLS).");
      if ((it.method === "GET" || it.method === "HEAD") && it.body.mode !== "none")
        add("warning", where, `${it.method} with a body: many servers ignore it.`);
      if (it.body.mode === "json" && it.body.text && !/\{\{/.test(it.body.text)) {
        try {
          JSON.parse(it.body.text);
        } catch (e) {
          add("error", where, `The JSON body is not valid JSON: ${e instanceof Error ? e.message : String(e)}.`);
        }
      }
      const names = new Map<string, number>();
      for (const h of it.headers) {
        const k = h.name.toLowerCase();
        names.set(k, (names.get(k) ?? 0) + 1);
        if (!/^[!#$%&'*+.^_`|~0-9A-Za-z-]+$/.test(h.name) && h.name) add("error", where, `Invalid header name "${h.name.slice(0, 40)}".`);
        if (!h.name) add("warning", where, "A header has an empty name.");
        if (isSecretName(h.name) && h.value && !/^\{\{.*\}\}$/.test(h.value)) {
          secretsFound++;
          add("warning", where, `Header ${h.name} holds a literal secret; use a {{variable}}.`);
        }
        note(h.value, where);
      }
      for (const [k, n] of names) if (n > 1) add("warning", where, `Header ${k} is set ${n} times.`);
      const a = it.auth;
      if (
        a &&
        ((a.type === "bearer" && a.token && !/^\{\{.*\}\}$/.test(a.token)) ||
          (a.type === "basic" && a.password && !/^\{\{.*\}\}$/.test(a.password)) ||
          (a.type === "apikey" && a.value && !/^\{\{.*\}\}$/.test(a.value)))
      ) {
        secretsFound++;
        add("warning", where, "Authentication holds a literal secret; use a {{variable}}.");
      }
      note(it.url, where);
      note(it.body.text ?? "", where);
      for (const f of it.body.fields ?? []) note(f.value, where);
      for (const e of it.events)
        add("info", where, `${e.listen} script is present (${e.script.split("\n").length} lines); it is shown, never executed.`);
    });
  } catch (e) {
    add("error", "(structure)", e instanceof Error ? e.message : String(e));
  }
  for (const [v, where] of used)
    if (!defined.has(v) && !v.startsWith("$") && !/\.response\./.test(v))
      add("info", where, `Variable {{${v}}} is not defined in the collection (it may come from an environment).`);
  const dupVars = new Set<string>();
  for (const v of c.variables) {
    if (dupVars.has(v.key)) add("warning", "variable", `Variable "${v.key}" is defined twice.`);
    dupVars.add(v.key);
    if (!v.key) add("error", "variable", "A variable has an empty key.");
    if (v.secret || isSecretName(v.key))
      if (v.value && !/^\{\{.*\}\}$/.test(v.value)) add("warning", "variable", `Variable "${v.key}" looks secret and has a literal value.`);
  }
  for (const w of c.warnings) add("info", "(reader)", w);
  if (secretsFound > 0) add("info", "(summary)", `${secretsFound} literal secret(s) found: do not share this file as it is.`);
  return out;
}

// ------------------------------------------------------------------ diff

export interface Change {
  kind: "added" | "removed" | "changed";
  key: string;
  detail: string;
}
function flat(c: Collection): Map<string, CItem> {
  const m = new Map<string, CItem>();
  walk(c.items, (it, path) => {
    let key = `${[...path, it.name].join(" / ")}${it.kind === "folder" ? " /" : ""}`;
    let n = 1;
    while (m.has(key)) key = `${[...path, it.name].join(" / ")}${it.kind === "folder" ? " /" : ""} #${++n}`;
    m.set(key, it);
  });
  return m;
}
const bodyKey = (i: CItem): string => `${i.body.mode}:${i.body.text ?? ""}:${JSON.stringify(i.body.fields ?? [])}`;
const hKey = (i: CItem): string[] =>
  i.headers
    .filter((h) => h.enabled)
    .map((h) => `${h.name.toLowerCase()}: ${h.value}`)
    .sort();
export function diffCollections(a: Collection, b: Collection, showSecrets = false): Change[] {
  const out: Change[] = [];
  const A = flat(a);
  const B = flat(b);
  for (const [k, v] of A)
    if (!B.has(k)) out.push({ kind: "removed", key: k, detail: v.kind === "folder" ? "folder" : `${v.method} ${v.url}` });
  for (const [k, v] of B) {
    const o = A.get(k);
    if (!o) {
      out.push({ kind: "added", key: k, detail: v.kind === "folder" ? "folder" : `${v.method} ${v.url}` });
      continue;
    }
    if (v.kind !== o.kind) {
      out.push({ kind: "changed", key: k, detail: `type ${o.kind} -> ${v.kind}` });
      continue;
    }
    if (v.kind === "folder") continue;
    const d: string[] = [];
    if (o.method !== v.method) d.push(`method ${o.method} -> ${v.method}`);
    if (o.url !== v.url) d.push(`url ${o.url} -> ${v.url}`);
    const ha = hKey(o);
    const hb = hKey(v);
    const mask = (s: string): string =>
      showSecrets ? s : s.replace(/^([^:]+):(.*)$/, (m, n: string) => (isSecretName(n) ? `${n}: <redacted>` : m));
    for (const h of hb.filter((x) => !ha.includes(x))) d.push(`header + ${mask(h)}`);
    for (const h of ha.filter((x) => !hb.includes(x))) d.push(`header - ${mask(h)}`);
    if (bodyKey(o) !== bodyKey(v))
      d.push(`body ${o.body.mode} -> ${v.body.mode}${o.body.mode === v.body.mode ? " (content differs)" : ""}`);
    if (JSON.stringify(o.auth ?? null) !== JSON.stringify(v.auth ?? null))
      d.push(
        `auth ${o.auth?.type ?? "none"} -> ${v.auth?.type ?? "none"}${(o.auth?.type ?? "") === (v.auth?.type ?? "") ? " (values differ)" : ""}`,
      );
    if (JSON.stringify(o.events) !== JSON.stringify(v.events)) d.push("scripts differ");
    if (JSON.stringify(o.asserts) !== JSON.stringify(v.asserts)) d.push("assertions differ");
    if (d.length) out.push({ kind: "changed", key: k, detail: d.join("; ") });
  }
  const va = new Map(a.variables.map((v) => [v.key, v]));
  const vb = new Map(b.variables.map((v) => [v.key, v]));
  for (const k of va.keys()) if (!vb.has(k)) out.push({ kind: "removed", key: `variable ${k}`, detail: "" });
  for (const [k, v] of vb) {
    const o = va.get(k);
    if (!o) out.push({ kind: "added", key: `variable ${k}`, detail: "" });
    else if (o.value !== v.value)
      out.push({
        kind: "changed",
        key: `variable ${k}`,
        detail: showSecrets || !(v.secret || isSecretName(k)) ? `${o.value} -> ${v.value}` : "value differs (hidden)",
      });
  }
  if (a.name !== b.name) out.push({ kind: "changed", key: "name", detail: `${a.name} -> ${b.name}` });
  return out;
}

// ------------------------------------------------------------------ merge and split

export type MergeMode = "folders" | "combine" | "append";
export function mergeCollections(
  a: Collection,
  b: Collection,
  o: { mode: MergeMode; name?: string; vars: "first" | "second" },
): { collection: Collection; notes: string[] } {
  const A = cloneCollection(a);
  const B = cloneCollection(b);
  const notes: string[] = [];
  const out = newCollection(o.name || `${A.name} + ${B.name}`);
  out.description = A.description ?? B.description;
  out.auth = A.auth ?? B.auth;
  out.events = [...A.events, ...B.events.filter((e) => !A.events.some((x) => x.script === e.script && x.listen === e.listen))];
  const vars = new Map<string, CVar>();
  for (const v of A.variables) vars.set(v.key, v);
  for (const v of B.variables) {
    const ex = vars.get(v.key);
    if (!ex) vars.set(v.key, v);
    else if (ex.value !== v.value) {
      notes.push(`Variable "${v.key}" differs; the value of the ${o.vars} collection was kept.`);
      if (o.vars === "second") vars.set(v.key, v);
    }
  }
  out.variables = [...vars.values()];
  const envs = new Map(A.environments.map((e) => [e.name, e]));
  for (const e of B.environments) if (!envs.has(e.name)) envs.set(e.name, e);
  out.environments = [...envs.values()];
  if (o.mode === "folders") {
    const wrap = (c: Collection): CItem => ({
      id: "",
      name: c.name,
      kind: "folder",
      children: c.items,
      method: "GET",
      url: "",
      headers: [],
      body: { mode: "none" },
      events: [],
      asserts: [],
      ...(c.description ? { description: c.description } : {}),
    });
    const fa = wrap(A);
    const fb = wrap(B);
    if (fa.name === fb.name) fb.name += " (2)";
    out.items = [fa, fb];
  } else {
    out.items = A.items;
    const mergeInto = (target: CItem[], src: CItem[], path: string[]) => {
      for (const s of src) {
        const t = target.find((x) => x.name === s.name && x.kind === s.kind);
        if (o.mode === "combine" && t && s.kind === "folder" && t.kind === "folder") mergeInto(t.children, s.children, [...path, s.name]);
        else if (o.mode === "combine" && t && s.kind === "request" && t.method === s.method && t.url === s.url)
          notes.push(`Identical request "${[...path, s.name].join(" / ")}" appears in both; kept once.`);
        else {
          if (t && s.kind === "request")
            notes.push(`Request name "${[...path, s.name].join(" / ")}" exists in both with different content; both kept.`);
          target.push(s);
        }
      }
    };
    mergeInto(out.items, B.items, []);
  }
  for (const it of requestsOf(out)) void it;
  const dup = ensureIds(out);
  if (dup.length) notes.push(`${dup.length} duplicate id(s) were regenerated.`);
  return { collection: out, notes };
}
export function splitCollection(c: Collection, by: "folder" | "request"): { name: string; collection: Collection }[] {
  const mk = (name: string, items: CItem[]): Collection => {
    const x = newCollection(name);
    x.variables = c.variables.map((v) => ({ ...v }));
    x.auth = c.auth ? { ...c.auth } : undefined;
    x.events = c.events.map((e) => ({ ...e }));
    x.items = items;
    return x;
  };
  const cl = cloneCollection(c);
  const parts: { name: string; collection: Collection }[] = [];
  if (by === "request") {
    for (const { item, path } of requestsOf(cl))
      parts.push({ name: [...path, item.name].join(" - "), collection: mk([...path, item.name].join(" - "), [item]) });
    return parts;
  }
  const loose = cl.items.filter((i) => i.kind === "request");
  for (const f of cl.items.filter((i) => i.kind === "folder"))
    parts.push({ name: f.name, collection: mk(`${c.name} - ${f.name}`, f.children) });
  if (loose.length) parts.push({ name: "root-requests", collection: mk(`${c.name} - root`, loose) });
  return parts;
}

// ------------------------------------------------------------------ assertions

export interface AssertResponse {
  status: number;
  timeMs: number;
  headers: HeaderPair[];
  bodyText: string;
}
export interface AssertResult {
  line: string;
  pass: boolean;
  detail: string;
}
const num = (s: string): number => Number(s);
const unquote = (s: string): string => {
  const t = s.trim();
  return /^(["']).*\1$/.test(t) && t.length >= 2 ? t.slice(1, -1) : t;
};
function cmp(actual: number, op: string, expected: number): boolean {
  switch (op) {
    case "==":
      return actual === expected;
    case "!=":
      return actual !== expected;
    case "<":
      return actual < expected;
    case "<=":
      return actual <= expected;
    case ">":
      return actual > expected;
    case ">=":
      return actual >= expected;
  }
  return false;
}
const asText = (v: unknown): string => (typeof v === "string" ? v : JSON.stringify(v));
export function evalAssertion(line: string, r: AssertResponse): AssertResult {
  const t = line.trim();
  const mk = (pass: boolean, detail: string): AssertResult => ({ line: t, pass, detail });
  let m = /^(status|time)\s*(==|!=|>=|<=|>|<)\s*(-?\d+(?:\.\d+)?)$/i.exec(t);
  if (m) {
    const actual = m[1].toLowerCase() === "status" ? r.status : r.timeMs;
    return mk(cmp(actual, m[2], num(m[3])), `actual ${actual}`);
  }
  m = /^status\s+in\s+([\d,\s]+)$/i.exec(t);
  if (m) {
    const set = m[1].split(",").map((x) => num(x.trim()));
    return mk(set.includes(r.status), `actual ${r.status}`);
  }
  m = /^body\s+(contains|!contains|equals|starts-with)\s+(.+)$/i.exec(t);
  if (m) {
    const want = unquote(m[2]);
    const op = m[1].toLowerCase();
    const ok =
      op === "contains"
        ? r.bodyText.includes(want)
        : op === "!contains"
          ? !r.bodyText.includes(want)
          : op === "equals"
            ? r.bodyText.trim() === want
            : r.bodyText.startsWith(want);
    return mk(ok, `body is ${r.bodyText.length} chars`);
  }
  m = /^header\s+([\w-]+)\s+(exists|==|contains)\s*(.*)$/i.exec(t);
  if (m) {
    const h = r.headers.find((x) => x.name.toLowerCase() === m![1].toLowerCase());
    const op = m[2].toLowerCase();
    if (op === "exists") return mk(!!h, h ? "present" : "missing");
    if (!h) return mk(false, "header missing");
    const want = unquote(m[3]);
    return mk(op === "==" ? h.value === want : h.value.includes(want), `actual "${h.value.slice(0, 60)}"`);
  }
  m = /^json\s+(\S+)\s+(exists|type|==|!=|>=|<=|>|<|contains)\s*(.*)$/i.exec(t);
  if (m) {
    let doc: unknown;
    try {
      doc = JSON.parse(r.bodyText);
    } catch {
      return mk(false, "the response body is not JSON");
    }
    let got: { found: boolean; value: unknown };
    try {
      got = getPath(doc, m[1]);
    } catch (e) {
      return mk(false, e instanceof Error ? e.message : "bad path");
    }
    const op = m[2].toLowerCase();
    if (op === "exists") return mk(got.found, got.found ? "found" : "not found");
    if (!got.found) return mk(false, "path not found");
    const want = unquote(m[3]);
    if (op === "type") {
      const ty = Array.isArray(got.value) ? "array" : got.value === null ? "null" : typeof got.value;
      return mk(ty === want, `actual ${ty}`);
    }
    if (op === "contains") return mk(asText(got.value).includes(want), `actual ${asText(got.value).slice(0, 60)}`);
    if (op === "==" || op === "!=") {
      const eq = asText(got.value) === want || (typeof got.value !== "string" && JSON.stringify(got.value) === want);
      return mk(op === "==" ? eq : !eq, `actual ${asText(got.value).slice(0, 60)}`);
    }
    const a = Number(got.value);
    return mk(Number.isFinite(a) && cmp(a, op, num(want)), `actual ${asText(got.value).slice(0, 60)}`);
  }
  return mk(false, "unknown assertion syntax");
}
export const ASSERT_HELP = [
  "status == 200 | status in 200,201 | status < 400",
  "time < 500",
  "body contains text | body !contains text | body equals text | body starts-with text",
  "header content-type contains json | header x-id exists",
  "json $.data.id exists | json $.name == Ada | json $.items[0].price >= 10 | json $.ok type boolean",
].join("\n");
export function checkAssertionSyntax(line: string): boolean {
  return evalAssertion(line, { status: 0, timeMs: 0, headers: [], bodyText: "" }).detail !== "unknown assertion syntax";
}

// ------------------------------------------------------------------ item -> request

const enc = (s: string): string => encodeURIComponent(s);
export function itemToSpec(it: CItem, inherited: CAuth | undefined): { spec: RequestSpec; skipped?: string } {
  const spec = emptyRequest();
  spec.method = it.method.toUpperCase();
  spec.url = it.url;
  spec.headers = it.headers.filter((h) => h.enabled && h.name).map((h) => ({ name: h.name, value: h.value }));
  const b = it.body;
  let skipped: string | undefined;
  if (b.mode === "json" || b.mode === "graphql") spec.body = { kind: "json", text: b.text ?? "" };
  else if (b.mode === "raw" || b.mode === "text" || b.mode === "xml") spec.body = { kind: "raw", text: b.text ?? "" };
  else if (b.mode === "urlencoded")
    spec.body = {
      kind: "form",
      text: (b.fields ?? [])
        .filter((f) => f.enabled)
        .map((f) => `${enc(f.name)}=${enc(f.value)}`)
        .join("&"),
    };
  else if (b.mode === "formdata") {
    spec.body = {
      kind: "multipart",
      fields: (b.fields ?? [])
        .filter((f) => f.enabled)
        .map((f) => ({
          name: f.name,
          value: f.value,
          ...(f.kind === "file" ? { file: f.value } : {}),
          ...(f.contentType ? { contentType: f.contentType } : {}),
        })),
    };
    if ((b.fields ?? []).some((f) => f.kind === "file"))
      spec.warnings.push("File parts are sent empty: a browser tab cannot read local files.");
  } else if (b.mode === "file") skipped = `body comes from the file "${b.text ?? ""}", which a browser cannot read`;
  const a = it.auth ?? inherited;
  if (a?.type === "bearer") spec.auth = { type: "bearer", token: a.token ?? "" };
  else if (a?.type === "basic") spec.auth = { type: "basic", user: a.username ?? "", pass: a.password ?? "" };
  else if (a?.type === "apikey" && a.key) {
    if (a.in === "query") spec.url += (spec.url.includes("?") ? "&" : "?") + `${enc(a.key)}=${enc(a.value ?? "")}`;
    else spec.headers.push({ name: a.key, value: a.value ?? "" });
  }
  return { spec, skipped };
}

// ------------------------------------------------------------------ runner

export interface RunOptions {
  vars: VarMap;
  dryRun: boolean;
  maxRequests: number;
  timeoutMs: number;
  followRedirects: boolean;
  redact: boolean;
  stopOnFail: boolean;
  /** Assertions applied to every request in addition to the ones of the request. */
  globalAsserts: string[];
  fetchImpl?: typeof fetch;
}
export interface RunEntry {
  path: string;
  name: string;
  method: string;
  url: string;
  curl: string;
  target: string;
  state: "dry-run" | "sent" | "failed" | "skipped" | "blocked";
  status?: number;
  timeMs?: number;
  bytes?: number;
  asserts: AssertResult[];
  undefinedVars: string[];
  notes: string[];
  scriptsShown: number;
  failMessage?: string;
}
const CHAIN = /\{\{\s*([\w-]+)\.response\.(body|headers)\.([^}\s]+)\s*\}\}/g;

export async function runItems(
  entries: { item: CItem; path: string[] }[],
  inherited: CAuth | undefined,
  o: RunOptions,
): Promise<{ entries: RunEntry[]; corsNote: boolean }> {
  if (entries.length > o.maxRequests) {
    fail(
      "TOO_MANY_REQUESTS",
      [
        "{count} requests selected but this run is limited to {max}. Select fewer requests or raise the limit (hard cap {cap}).",
        "បានជ្រើស {count} សំណើ តែការដំណើរការនេះកំណត់ត្រឹម {max}។ ជ្រើសតិចជាងនេះ ឬបង្កើនដែនកំណត់ (កំណត់ខ្ពស់បំផុត {cap})។",
      ],
      { count: entries.length, max: o.maxRequests, cap: 25 },
    );
  }
  assertBudget(entries.length);
  const results: RunEntry[] = [];
  const chained = new Map<string, { body: unknown; headers: HeaderPair[] }>();
  let cors = false;
  for (const { item, path } of entries) {
    const full = [...path, item.name].join(" / ");
    const entry: RunEntry = {
      path: full,
      name: item.name,
      method: item.method,
      url: item.url,
      curl: "",
      target: "",
      state: "dry-run",
      asserts: [],
      undefinedVars: [],
      notes: [],
      scriptsShown: item.events.length,
    };
    results.push(entry);
    const { spec: raw, skipped } = itemToSpec(item, inherited);
    if (skipped) {
      entry.state = "skipped";
      entry.notes.push(`Skipped: ${skipped}.`);
      continue;
    }
    // request chaining: {{name.response.body.path}} / {{name.response.headers.X}}
    const chain = (s: string): string =>
      s.replace(CHAIN, (whole, nm: string, kind: string, p: string) => {
        const prev = chained.get(nm);
        if (!prev) return whole;
        if (kind === "headers") return prev.headers.find((h) => h.name.toLowerCase() === p.toLowerCase())?.value ?? whole;
        try {
          const g = getPath(prev.body, p.startsWith("$") ? p : `$.${p}`);
          return g.found ? (typeof g.value === "string" ? g.value : JSON.stringify(g.value)) : whole;
        } catch {
          return whole;
        }
      });
    raw.url = chain(raw.url);
    raw.headers = raw.headers.map((h) => ({ name: h.name, value: chain(h.value) }));
    if (raw.body.text !== undefined) raw.body = { ...raw.body, text: chain(raw.body.text) };
    const sub = substituteSpec(raw, o.vars);
    const spec = sub.spec;
    entry.undefinedVars = sub.undefinedNames;
    entry.url = spec.url;
    spec.warnings.forEach((w) => entry.notes.push(w));
    let target;
    try {
      target = classifyTarget(spec.url);
    } catch (e) {
      entry.state = "blocked";
      entry.failMessage = e instanceof Error ? e.message : String(e);
      continue;
    }
    entry.target = `${target.host} (${target.kind})`;
    if (target.kind !== "public")
      entry.notes.push(`Target ${target.host} is ${target.kind}: the request leaves YOUR browser and goes straight to it.`);
    entry.curl = toCurl(spec, { multiline: true, redact: o.redact });
    if (sub.undefinedNames.length)
      entry.notes.push(`Undefined variables left as written: ${sub.undefinedNames.map((n) => `{{${n}}}`).join(", ")}.`);
    if (o.dryRun) continue;
    if (sub.undefinedNames.length && /^\{\{/.test(spec.url)) {
      entry.state = "blocked";
      entry.failMessage = "The URL still contains an undefined variable; nothing was sent.";
      continue;
    }
    const res = await sendRequest(spec, {
      timeoutMs: o.timeoutMs,
      followRedirects: o.followRedirects,
      ...(o.fetchImpl ? { fetchImpl: o.fetchImpl } : {}),
    });
    entry.timeMs = res.timeMs;
    entry.notes.push(...res.notes);
    if (isFailure(res)) {
      entry.state = "failed";
      entry.failMessage = `${res.kind}: ${res.message}`;
      cors = cors || res.kind === "network-or-cors" || res.kind === "mixed-content";
      if (o.stopOnFail) break;
      continue;
    }
    const ok: SendResult = res;
    entry.state = "sent";
    entry.status = ok.status;
    entry.bytes = ok.bodyBytes;
    let json: unknown = undefined;
    try {
      json = JSON.parse(ok.bodyText);
    } catch {
      /* not JSON */
    }
    chained.set(item.name, { body: json, headers: ok.headers });
    const resp: AssertResponse = { status: ok.status, timeMs: ok.timeMs, headers: ok.headers, bodyText: ok.bodyText };
    const lines = [...item.asserts, ...o.globalAsserts];
    entry.asserts = lines.map((l) => evalAssertion(substitute(l, o.vars).text, resp));
    if (o.stopOnFail && entry.asserts.some((a) => !a.pass)) break;
  }
  return { entries: results, corsNote: cors };
}

export const CORS_TEXT = CORS_NOTE;

export function requireText(v: string): string {
  if (!v.trim()) fail("MISSING_INPUT", ERR.empty);
  return v;
}
