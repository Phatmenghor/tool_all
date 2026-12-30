/* eslint-disable @typescript-eslint/no-explicit-any */
/* OpenAPI documentation renderers: one documentation model, rendered as Markdown, escaped static HTML and two self-contained previews
 * (Swagger UI style and Redoc style). Previews are generated locally from the spec: no CDN, no script, a CSP that forbids everything but inline CSS. */
import {
  exampleFromSchema,
  isObj,
  mediaEntries,
  mediaExample,
  operations,
  refName,
  resolveLocal,
  resolveObj,
  serversOf,
  ptr,
  type Obj,
  type OasVersion,
} from "./openapi";
import { toOas3 } from "./openapi-convert";

export const esc = (s: unknown): string =>
  String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;")
    .replace(/`/g, "&#96;");

/** Markdown table cell: no pipes, no line breaks. */
export const mdCell = (s: unknown): string =>
  String(s ?? "")
    .replace(/\\/g, "\\\\")
    .replace(/\|/g, "\\|")
    .replace(/\r?\n/g, " ")
    .trim();
const fence = (code: string, lang: string): string => {
  const ticks = code.includes("```") ? "~~~~" : "```";
  return `${ticks}${lang}\n${code}\n${ticks}`;
};

export interface FieldRow {
  name: string;
  type: string;
  required: boolean;
  description: string;
  constraints: string;
}

export function typeLabel(s: unknown, doc: Obj, depth = 0): string {
  if (!isObj(s) || depth > 4) return "any";
  if (typeof s.$ref === "string") return refName(s.$ref);
  if (Array.isArray(s.oneOf)) return "oneOf(" + s.oneOf.map((x: unknown) => typeLabel(x, doc, depth + 1)).join(" | ") + ")";
  if (Array.isArray(s.anyOf)) return "anyOf(" + s.anyOf.map((x: unknown) => typeLabel(x, doc, depth + 1)).join(" | ") + ")";
  if (Array.isArray(s.allOf)) return s.allOf.map((x: unknown) => typeLabel(x, doc, depth + 1)).join(" & ");
  let t = Array.isArray(s.type) ? s.type.join("|") : String(s.type ?? (isObj(s.properties) ? "object" : "any"));
  if (t === "array") t = `array<${typeLabel(s.items, doc, depth + 1)}>`;
  if (s.format) t += `(${String(s.format)})`;
  if (s.nullable === true) t += "?";
  return t;
}

function constraintsOf(s: Obj): string {
  const parts: string[] = [];
  if (Array.isArray(s.enum)) parts.push("enum: " + s.enum.map((v: unknown) => JSON.stringify(v)).join(", "));
  for (const k of [
    "minimum",
    "maximum",
    "exclusiveMinimum",
    "exclusiveMaximum",
    "minLength",
    "maxLength",
    "minItems",
    "maxItems",
    "pattern",
    "default",
    "multipleOf",
  ])
    if (s[k] !== undefined && typeof s[k] !== "boolean") parts.push(`${k}: ${JSON.stringify(s[k])}`);
  if (s.readOnly === true) parts.push("readOnly");
  if (s.writeOnly === true) parts.push("writeOnly");
  return parts.join("; ");
}

/** Flattens an object schema into field rows (dotted names for nested objects, `[]` for arrays; refs resolved, cycles cut). */
export function flattenSchema(schema: unknown, doc: Obj, maxDepth = 3): FieldRow[] {
  const rows: FieldRow[] = [];
  const walk = (s: unknown, prefix: string, seen: string[], depth: number, requiredSet: Set<string>): void => {
    if (!isObj(s) || rows.length > 400) return;
    let cur: Obj = s;
    const seenNext = [...seen];
    if (typeof cur.$ref === "string") {
      if (seen.includes(cur.$ref)) return;
      const t = resolveLocal(doc, cur.$ref);
      if (!isObj(t)) return;
      seenNext.push(cur.$ref);
      cur = t;
    }
    let props: Obj = isObj(cur.properties) ? { ...cur.properties } : {};
    let req = new Set<string>(Array.isArray(cur.required) ? cur.required : []);
    if (Array.isArray(cur.allOf))
      for (const part of cur.allOf) {
        const p = resolveObj(doc, part);
        if (p) {
          if (isObj(p.properties)) props = { ...p.properties, ...props };
          if (Array.isArray(p.required)) req = new Set([...req, ...p.required]);
        }
      }
    if (!Object.keys(props).length && cur.type === "array" && depth < maxDepth)
      return walk(cur.items, prefix + "[]", seenNext, depth + 1, requiredSet);
    for (const [name, ps] of Object.entries<any>(props)) {
      const full = prefix ? `${prefix}.${name}` : name;
      const resolved = resolveObj(doc, ps) ?? {};
      rows.push({
        name: full,
        type: typeLabel(ps, doc),
        required: req.has(name),
        description: String(resolved.description ?? ""),
        constraints: constraintsOf(resolved),
      });
      if (depth < maxDepth) {
        const inner = isObj(ps) && typeof ps.$ref === "string" ? ps : resolved.type === "array" ? resolved.items : resolved;
        if (isObj(inner) && (isObj(inner.properties) || typeof inner.$ref === "string" || Array.isArray(inner.allOf)))
          walk(
            inner,
            resolved.type === "array" ? full + "[]" : full,
            typeof ps?.$ref === "string" ? [...seenNext, ps.$ref] : seenNext,
            depth + 1,
            req,
          );
      }
    }
  };
  walk(schema, "", [], 0, new Set());
  return rows;
}

export interface DocEndpoint {
  id: string;
  method: string;
  path: string;
  operationId: string;
  summary: string;
  description: string;
  deprecated: boolean;
  tags: string[];
  parameters: { name: string; in: string; required: boolean; type: string; description: string; constraints: string }[];
  body?: { mime: string; description: string; required: boolean; fields: FieldRow[]; example: string };
  responses: { code: string; description: string; mime: string; fields: FieldRow[]; example: string }[];
  security: string[];
  curl: string;
}
export interface DocModel {
  title: string;
  version: string;
  description: string;
  servers: string[];
  security: { name: string; type: string; detail: string }[];
  tags: { name: string; description: string; endpoints: DocEndpoint[] }[];
  schemas: { name: string; description: string; fields: FieldRow[] }[];
  counts: { endpoints: number; schemas: number };
}

const slug = (s: string): string =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "") || "x";
const jsonText = (v: unknown): string => JSON.stringify(v, null, 2) ?? "null";

function curlFor(
  method: string,
  base: string,
  path: string,
  params: Obj[],
  body: { mime: string; text: string } | undefined,
  secured: boolean,
): string {
  let url =
    base.replace(/\/$/, "") +
    path.replace(/\{([^}]+)\}/g, (_, n: string) => {
      const p = params.find((x) => x.in === "path" && x.name === n);
      const v = p ? exampleFromSchema(p.schema ?? p, {}, {}) : "1";
      return encodeURIComponent(String(v));
    });
  const q = params
    .filter((p) => p.in === "query" && p.required === true)
    .map((p) => `${encodeURIComponent(String(p.name))}=${encodeURIComponent(String(exampleFromSchema(p.schema ?? p, {}, {})))}`);
  if (q.length) url += "?" + q.join("&");
  const sq = (s: string) => `'${s.replace(/'/g, `'\\''`)}'`;
  const parts = ["curl", "-X", method.toUpperCase(), sq(url)];
  if (secured) parts.push("-H", sq("Authorization: Bearer <TOKEN>"));
  if (body) parts.push("-H", sq("Content-Type: " + body.mime), "-d", sq(body.text));
  return parts.join(" ");
}

export function buildDocModel(doc: Obj, version: OasVersion, opts: { examples?: boolean } = {}): DocModel {
  const n = toOas3(doc, version).doc;
  const info = isObj(n.info) ? n.info : {};
  const servers = serversOf(n);
  const base = servers[0] ?? "https://api.example.com";
  const schemesDef = isObj(n.components?.securitySchemes) ? n.components.securitySchemes : {};
  const secModel = Object.entries<any>(schemesDef).map(([name, d]) => ({
    name,
    type: String(d?.type ?? ""),
    detail:
      d?.type === "http"
        ? String(d.scheme) + (d.bearerFormat ? ` (${d.bearerFormat})` : "")
        : d?.type === "apiKey"
          ? `${String(d.in)} "${String(d.name)}"`
          : d?.type === "oauth2"
            ? Object.keys(isObj(d.flows) ? d.flows : {}).join(", ")
            : d?.type === "openIdConnect"
              ? String(d.openIdConnectUrl ?? "")
              : "",
  }));
  const globalSec = Array.isArray(n.security) ? n.security : [];
  const byTag = new Map<string, DocEndpoint[]>();
  const tagDesc = new Map<string, string>(
    (Array.isArray(n.tags) ? n.tags : []).filter(isObj).map((t: Obj) => [String(t.name), String(t.description ?? "")]),
  );
  for (const t of tagDesc.keys()) byTag.set(t, []);
  let counter = 0;
  for (const o of operations(n)) {
    const op = o.op;
    const secList = Array.isArray(op.security) ? op.security : globalSec;
    const security = secList.flatMap((r: Obj) => Object.keys(r));
    const rb = resolveObj(n, op.requestBody);
    let body: DocEndpoint["body"];
    let bodyText: { mime: string; text: string } | undefined;
    if (rb) {
      const [mime, media] = mediaEntries(rb.content)[0] ?? ["", {}];
      if (mime) {
        const ex = opts.examples === false ? undefined : mediaExample(n, media, { mode: "request" });
        const text = ex === undefined ? "" : typeof ex === "string" ? ex : jsonText(ex);
        body = {
          mime,
          description: String(rb.description ?? ""),
          required: rb.required === true,
          fields: flattenSchema(media.schema, n),
          example: text,
        };
        if (text) bodyText = { mime, text: /json/.test(mime) ? JSON.stringify(ex) : text };
      }
    }
    const responses: DocEndpoint["responses"] = [];
    for (const [code, r0] of Object.entries<any>(isObj(op.responses) ? op.responses : {})) {
      const r = resolveObj(n, r0) ?? {};
      const [mime, media] = mediaEntries(r.content)[0] ?? ["", {}];
      const ex = mime && opts.examples !== false ? mediaExample(n, media, { mode: "response" }) : undefined;
      responses.push({
        code,
        description: String(r.description ?? ""),
        mime,
        fields: mime ? flattenSchema(media.schema, n) : [],
        example: ex === undefined ? "" : typeof ex === "string" ? ex : jsonText(ex),
      });
    }
    const tags: string[] = Array.isArray(op.tags) && op.tags.length ? op.tags.map(String) : ["default"];
    const ep: DocEndpoint = {
      id: `${slug(o.method)}-${slug(o.path)}-${++counter}`,
      method: o.method,
      path: o.path,
      operationId: o.operationId,
      summary: String(op.summary ?? ""),
      description: String(op.description ?? ""),
      deprecated: op.deprecated === true,
      tags,
      parameters: o.parameters.map((p) => ({
        name: String(p.name),
        in: String(p.in),
        required: p.required === true || p.in === "path",
        type: typeLabel(p.schema, n),
        description: String(p.description ?? ""),
        constraints: isObj(p.schema) ? constraintsOf(resolveObj(n, p.schema) ?? {}) : "",
      })),
      body,
      responses,
      security,
      curl: curlFor(o.method, base, o.path, o.parameters, bodyText, security.length > 0),
    };
    for (const t of tags) {
      if (!byTag.has(t)) byTag.set(t, []);
      byTag.get(t)!.push(ep);
    }
  }
  const tags = [...byTag.entries()]
    .filter(([, e]) => e.length)
    .map(([name, endpoints]) => ({ name, description: tagDesc.get(name) ?? "", endpoints }));
  const schemasRaw = isObj(n.components?.schemas) ? n.components.schemas : {};
  const schemas = Object.entries<any>(schemasRaw).map(([name, s]) => ({
    name,
    description: String(isObj(s) ? (s.description ?? "") : ""),
    fields: flattenSchema({ $ref: "#" + ptr("components", "schemas", name) }, n),
  }));
  return {
    title: String(info.title ?? "API"),
    version: String(info.version ?? ""),
    description: String(info.description ?? ""),
    servers,
    security: secModel,
    tags,
    schemas,
    counts: { endpoints: operations(n).length, schemas: schemas.length },
  };
}

// ---------------------------------------------------------------- Markdown

export function renderMarkdown(m: DocModel, o: { examples?: boolean; curl?: boolean; toc?: boolean } = {}): string {
  const L: string[] = [];
  L.push(`# ${m.title}`, "");
  if (m.version) L.push(`**Version:** ${m.version}`, "");
  if (m.description) L.push(m.description.trim(), "");
  if (m.servers.length) L.push("## Servers", "", ...m.servers.map((s) => `- \`${s.replace(/`/g, "'")}\``), "");
  if (m.security.length) {
    L.push("## Authentication", "", "| Scheme | Type | Details |", "| --- | --- | --- |");
    for (const s of m.security) L.push(`| ${mdCell(s.name)} | ${mdCell(s.type)} | ${mdCell(s.detail)} |`);
    L.push("");
  }
  if (o.toc !== false && m.tags.length) {
    L.push("## Table of contents", "");
    for (const t of m.tags) {
      L.push(`- **${mdCell(t.name)}**`);
      for (const e of t.endpoints)
        L.push(`  - \`${e.method.toUpperCase()} ${e.path.replace(/`/g, "'")}\`${e.summary ? " - " + mdCell(e.summary) : ""}`);
    }
    L.push("");
  }
  for (const t of m.tags) {
    L.push(`## ${t.name}`, "");
    if (t.description) L.push(t.description, "");
    for (const e of t.endpoints) {
      L.push(`### ${e.method.toUpperCase()} \`${e.path.replace(/`/g, "'")}\`${e.deprecated ? " (deprecated)" : ""}`, "");
      if (e.summary) L.push(`**${mdCell(e.summary)}**`, "");
      if (e.description) L.push(e.description.trim(), "");
      L.push(
        `Operation ID: \`${e.operationId.replace(/`/g, "'")}\`${e.security.length ? " | Security: " + e.security.map((s) => `\`${s.replace(/`/g, "'")}\``).join(", ") : ""}`,
        "",
      );
      if (e.parameters.length) {
        L.push("**Parameters**", "", "| Name | In | Type | Required | Description |", "| --- | --- | --- | --- | --- |");
        for (const p of e.parameters)
          L.push(
            `| \`${mdCell(p.name)}\` | ${p.in} | ${mdCell(p.type)} | ${p.required ? "yes" : "no"} | ${mdCell(p.description + (p.constraints ? ` (${p.constraints})` : ""))} |`,
          );
        L.push("");
      }
      if (e.body) {
        L.push(`**Request body** (\`${e.body.mime}\`${e.body.required ? ", required" : ""})`, "");
        if (e.body.description) L.push(e.body.description, "");
        if (e.body.fields.length) {
          L.push("| Field | Type | Required | Description |", "| --- | --- | --- | --- |");
          for (const f of e.body.fields)
            L.push(
              `| \`${mdCell(f.name)}\` | ${mdCell(f.type)} | ${f.required ? "yes" : "no"} | ${mdCell(f.description + (f.constraints ? ` (${f.constraints})` : ""))} |`,
            );
          L.push("");
        }
        if (o.examples !== false && e.body.example) L.push(fence(e.body.example, /json/.test(e.body.mime) ? "json" : ""), "");
      }
      if (e.responses.length) {
        L.push("**Responses**", "", "| Code | Description | Content type |", "| --- | --- | --- |");
        for (const r of e.responses) L.push(`| ${mdCell(r.code)} | ${mdCell(r.description)} | ${mdCell(r.mime || "-")} |`);
        L.push("");
        if (o.examples !== false)
          for (const r of e.responses)
            if (r.example) {
              L.push(`Response ${r.code} example:`, "", fence(r.example, /json/.test(r.mime) ? "json" : ""), "");
              break;
            }
      }
      if (o.curl) L.push("**Example request**", "", fence(e.curl, "bash"), "");
    }
  }
  if (m.schemas.length) {
    L.push("## Schemas", "");
    for (const s of m.schemas) {
      L.push(`### ${s.name}`, "");
      if (s.description) L.push(s.description, "");
      if (s.fields.length) {
        L.push("| Field | Type | Required | Description |", "| --- | --- | --- | --- |");
        for (const f of s.fields)
          L.push(
            `| \`${mdCell(f.name)}\` | ${mdCell(f.type)} | ${f.required ? "yes" : "no"} | ${mdCell(f.description + (f.constraints ? ` (${f.constraints})` : ""))} |`,
          );
        L.push("");
      }
    }
  }
  return (
    L.join("\n")
      .replace(/\n{3,}/g, "\n\n")
      .trimEnd() + "\n"
  );
}

// ---------------------------------------------------------------- HTML

const BASE_CSS = `*{box-sizing:border-box}body{margin:0;font:15px/1.55 system-ui,-apple-system,Segoe UI,sans-serif;color:#1f2937;background:#fff}code,pre{font-family:ui-monospace,Menlo,Consolas,monospace}pre{background:#0f172a;color:#e2e8f0;padding:12px 14px;border-radius:6px;overflow:auto;font-size:13px;white-space:pre-wrap;word-break:break-word}table{border-collapse:collapse;width:100%;margin:8px 0;font-size:14px}th,td{border:1px solid #e5e7eb;padding:6px 9px;text-align:left;vertical-align:top}th{background:#f3f4f6}h1,h2,h3{line-height:1.25}.m{display:inline-block;min-width:64px;text-align:center;padding:2px 8px;border-radius:4px;color:#fff;font-weight:700;font-size:12px;text-transform:uppercase}.get{background:#2563eb}.post{background:#16a34a}.put{background:#d97706}.patch{background:#0d9488}.delete{background:#dc2626}.head,.options,.trace{background:#7c3aed}.dep{text-decoration:line-through;opacity:.7}.note{background:#fef9c3;border:1px solid #fde68a;padding:8px 12px;border-radius:6px;font-size:13px;margin:12px 0}.tag{color:#6b7280;font-size:12px}`;
const CSP = `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src data:; base-uri 'none'; form-action 'none'">`;

function htmlTable(head: string[], rows: string[][]): string {
  return `<table><thead><tr>${head.map((h) => `<th>${esc(h)}</th>`).join("")}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join("")}</tr>`).join("")}</tbody></table>`;
}
const fieldRows = (f: FieldRow[]): string[][] =>
  f.map((x) => [
    `<code>${esc(x.name)}</code>`,
    esc(x.type),
    x.required ? "yes" : "no",
    esc(x.description + (x.constraints ? ` (${x.constraints})` : "")),
  ]);
const para = (s: string): string => (s.trim() ? `<p>${esc(s.trim()).replace(/\n/g, "<br>")}</p>` : "");

function endpointHtml(e: DocEndpoint, o: { examples: boolean; curl: boolean }): string {
  const parts: string[] = [];
  if (e.description) parts.push(para(e.description));
  parts.push(
    `<p class="tag">operationId: <code>${esc(e.operationId)}</code>${e.security.length ? " | security: " + e.security.map((s) => `<code>${esc(s)}</code>`).join(", ") : ""}</p>`,
  );
  if (e.parameters.length)
    parts.push(
      "<h4>Parameters</h4>" +
        htmlTable(
          ["Name", "In", "Type", "Required", "Description"],
          e.parameters.map((p) => [
            `<code>${esc(p.name)}</code>`,
            esc(p.in),
            esc(p.type),
            p.required ? "yes" : "no",
            esc(p.description + (p.constraints ? ` (${p.constraints})` : "")),
          ]),
        ),
    );
  if (e.body) {
    parts.push(`<h4>Request body <code>${esc(e.body.mime)}</code>${e.body.required ? " (required)" : ""}</h4>`);
    if (e.body.fields.length) parts.push(htmlTable(["Field", "Type", "Required", "Description"], fieldRows(e.body.fields)));
    if (o.examples && e.body.example) parts.push(`<pre>${esc(e.body.example)}</pre>`);
  }
  if (e.responses.length) {
    parts.push(
      "<h4>Responses</h4>" +
        htmlTable(
          ["Code", "Description", "Content type"],
          e.responses.map((r) => [`<code>${esc(r.code)}</code>`, esc(r.description), esc(r.mime || "-")]),
        ),
    );
    if (o.examples)
      for (const r of e.responses)
        if (r.example) parts.push(`<p class="tag">Example ${esc(r.code)} response</p><pre>${esc(r.example)}</pre>`);
  }
  if (o.curl) parts.push(`<h4>Example request</h4><pre>${esc(e.curl)}</pre>`);
  return parts.join("");
}

export type HtmlStyle = "docs" | "swagger" | "redoc";
export const PREVIEW_NOTE =
  "Static local preview generated from your spec: the real Swagger UI / Redoc bundles are not loaded, no scripts run and no network request is made. Try-it-out is not available.";

export function renderHtml(m: DocModel, o: { style?: HtmlStyle; examples?: boolean; curl?: boolean; note?: string } = {}): string {
  const style = o.style ?? "docs";
  const opt = { examples: o.examples !== false, curl: o.curl === true };
  const head = `<!DOCTYPE html>\n<html lang="en"><head><meta charset="utf-8">${CSP}<meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(m.title)} ${esc(m.version)}</title><style>${BASE_CSS}`;
  const info = `<h1>${esc(m.title)} ${m.version ? `<small class="tag">v${esc(m.version)}</small>` : ""}</h1>${para(m.description)}${m.servers.length ? `<p>Servers: ${m.servers.map((s) => `<code>${esc(s)}</code>`).join(", ")}</p>` : ""}${
    m.security.length
      ? "<h2>Authentication</h2>" +
        htmlTable(
          ["Scheme", "Type", "Details"],
          m.security.map((s) => [esc(s.name), esc(s.type), esc(s.detail)]),
        )
      : ""
  }`;
  const note = o.note ? `<div class="note">${esc(o.note)}</div>` : "";
  const schemasHtml = m.schemas.length
    ? "<h2>Schemas</h2>" +
      m.schemas
        .map(
          (s) =>
            `<h3 id="schema-${esc(slug(s.name))}">${esc(s.name)}</h3>${para(s.description)}${s.fields.length ? htmlTable(["Field", "Type", "Required", "Description"], fieldRows(s.fields)) : ""}`,
        )
        .join("")
    : "";

  if (style === "swagger") {
    const css = `body{background:#fafafa}.wrap{max-width:1000px;margin:0 auto;padding:16px}.top{background:#1b1b1b;color:#85ea2d;padding:10px 16px;font-weight:700}details{border:1px solid;border-radius:4px;margin:8px 0;background:#fff}details.get{border-color:#2563eb;background:#eff6ff}details.post{border-color:#16a34a;background:#f0fdf4}details.put{border-color:#d97706;background:#fffbeb}details.patch{border-color:#0d9488;background:#f0fdfa}details.delete{border-color:#dc2626;background:#fef2f2}details.head,details.options,details.trace{border-color:#7c3aed;background:#f5f3ff}summary{cursor:pointer;padding:8px 10px;display:flex;gap:10px;align-items:center}details>div{padding:4px 14px 12px;background:#fff}h2.t{border-bottom:1px solid #d1d5db;padding-bottom:4px}`;
    const body = m.tags
      .map(
        (t) =>
          `<h2 class="t">${esc(t.name)}</h2>${para(t.description)}${t.endpoints.map((e) => `<details class="${esc(e.method)}" id="${esc(e.id)}"><summary><span class="m ${esc(e.method)}">${esc(e.method)}</span><code class="${e.deprecated ? "dep" : ""}">${esc(e.path)}</code><span>${esc(e.summary)}</span></summary><div>${endpointHtml(e, opt)}</div></details>`).join("")}`,
      )
      .join("");
    return `${head}${css}</style></head><body><div class="top">Swagger UI (static preview)</div><div class="wrap">${note}${info}${body}${schemasHtml}</div></body></html>\n`;
  }
  if (style === "redoc") {
    const css = `body{display:flex;min-height:100vh}nav{width:270px;flex:none;background:#fafafa;border-right:1px solid #e5e7eb;padding:14px;position:sticky;top:0;height:100vh;overflow:auto;font-size:13px}nav a{display:block;color:#1f2937;text-decoration:none;padding:2px 0}nav b{display:block;margin-top:10px;text-transform:uppercase;font-size:11px;color:#6b7280}main{flex:1;min-width:0;padding:0 28px}section.ep{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,.8fr);gap:24px;border-top:1px solid #e5e7eb;padding:18px 0}section.ep .r{background:#0f172a;border-radius:6px;padding:10px 14px;color:#e2e8f0}section.ep .r pre{background:transparent;padding:0}@media(max-width:900px){body{display:block}nav{position:static;width:auto;height:auto}section.ep{display:block}}`;
    const nav = m.tags
      .map(
        (t) =>
          `<b>${esc(t.name)}</b>${t.endpoints.map((e) => `<a href="#${esc(e.id)}"><span class="m ${esc(e.method)}">${esc(e.method)}</span> ${esc(e.path)}</a>`).join("")}`,
      )
      .join("");
    const mainBody = m.tags
      .map(
        (t) =>
          `<h2>${esc(t.name)}</h2>${para(t.description)}${t.endpoints
            .map(
              (e) =>
                `<section class="ep" id="${esc(e.id)}"><div><h3><span class="m ${esc(e.method)}">${esc(e.method)}</span> <code class="${e.deprecated ? "dep" : ""}">${esc(e.path)}</code></h3>${e.summary ? `<p><b>${esc(e.summary)}</b></p>` : ""}${endpointHtml(e, { examples: false, curl: false })}</div><div class="r"><p class="tag">Request sample</p><pre>${esc(e.curl)}</pre>${e.responses
                  .filter((r) => r.example)
                  .slice(0, 2)
                  .map((r) => `<p class="tag">Response ${esc(r.code)}</p><pre>${esc(r.example)}</pre>`)
                  .join("")}</div></section>`,
            )
            .join("")}`,
      )
      .join("");
    return `${head}${css}</style></head><body><nav><b>${esc(m.title)}</b>${nav}</nav><main>${note}${info}${mainBody}${schemasHtml}</main></body></html>\n`;
  }
  const toc = m.tags
    .map(
      (t) =>
        `<li><b>${esc(t.name)}</b><ul>${t.endpoints.map((e) => `<li><a href="#${esc(e.id)}">${esc(e.method.toUpperCase())} ${esc(e.path)}</a></li>`).join("")}</ul></li>`,
    )
    .join("");
  const body = m.tags
    .map(
      (t) =>
        `<h2>${esc(t.name)}</h2>${para(t.description)}${t.endpoints.map((e) => `<h3 id="${esc(e.id)}"><span class="m ${esc(e.method)}">${esc(e.method)}</span> <code class="${e.deprecated ? "dep" : ""}">${esc(e.path)}</code></h3>${e.summary ? `<p><b>${esc(e.summary)}</b></p>` : ""}${endpointHtml(e, opt)}`).join("")}`,
    )
    .join("");
  return `${head}.w{max-width:960px;margin:0 auto;padding:20px}</style></head><body><div class="w">${info}<h2>Contents</h2><ul>${toc}</ul>${body}${schemasHtml}</div></body></html>\n`;
}
