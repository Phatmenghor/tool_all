/* GraphQL generators and reports built on graphql-js types: TypeScript types, Markdown documentation, type explorer, schema diff, SDL generation, lint, response summary. */
import type { GraphQLArgument, GraphQLEnumType, GraphQLInputType, GraphQLNamedType, GraphQLOutputType, GraphQLSchema } from "graphql";
import { fail } from "./spec";
import { defaultText, hasDefault, type G } from "./gql";

export const userTypes = (g: G, schema: GraphQLSchema): GraphQLNamedType[] =>
  Object.values(schema.getTypeMap())
    .filter((t) => !t.name.startsWith("__") && !["String", "Int", "Float", "Boolean", "ID"].includes(t.name))
    .sort((a, b) => (a.name < b.name ? -1 : 1));
const kindOf = (g: G, t: GraphQLNamedType): string =>
  g.isObjectType(t)
    ? "type"
    : g.isInterfaceType(t)
      ? "interface"
      : g.isUnionType(t)
        ? "union"
        : g.isEnumType(t)
          ? "enum"
          : g.isInputObjectType(t)
            ? "input"
            : "scalar";
const safeComment = (s: string): string => s.replace(/\*\//g, "*\\/").replace(/\r?\n/g, " ").trim();

/* ---------------------------------------------------------------- TypeScript */

export interface TsOptions {
  enums: "union" | "enum";
  optionalNullable: boolean;
  includeArgs: boolean;
  scalarDefault: string;
  scalars: Record<string, string>;
  comments: boolean;
}
const BUILTIN_TS: Record<string, string> = { ID: "string", String: "string", Int: "number", Float: "number", Boolean: "boolean" };
const SAFE_TS_TYPE =
  /^[A-Za-z_$][\w$]*(\s*\|\s*[A-Za-z_$][\w$]*)*(\[\])?$|^(Record<string,\s*unknown>)$|^(unknown|string|number|boolean|object)$/;

export function toTypeScript(g: G, schema: GraphQLSchema, o: TsOptions): string {
  const scalarTs = (name: string): string => BUILTIN_TS[name] ?? o.scalars[name] ?? o.scalarDefault;
  const tsType = (t: GraphQLOutputType | GraphQLInputType, nullable = true): string => {
    if (g.isNonNullType(t)) return tsType(t.ofType as GraphQLOutputType, false);
    let s: string;
    if (g.isListType(t)) s = `Array<${tsType(t.ofType as GraphQLOutputType)}>`;
    else if (g.isScalarType(t)) s = scalarTs(t.name);
    else s = t.name;
    return nullable ? `${s} | null` : s;
  };
  const doc = (d: string | undefined | null, indent: string, dep?: string | null): string => {
    if (!o.comments) return "";
    const parts = [d ? safeComment(d) : "", dep ? `@deprecated ${safeComment(dep)}` : ""].filter(Boolean);
    return parts.length ? `${indent}/** ${parts.join(" ")} */\n` : "";
  };
  const out: string[] = ["/* Generated from a GraphQL schema. Do not edit by hand. */", ""];
  const prop = (name: string, type: string, nullable: boolean, optionalInput: boolean) =>
    `${name}${o.optionalNullable && (nullable || optionalInput) ? "?" : ""}: ${type}`;
  for (const t of userTypes(g, schema)) {
    if (g.isScalarType(t)) {
      out.push(`${doc(t.description, "")}export type ${t.name} = ${scalarTs(t.name)};`, "");
    } else if (g.isEnumType(t)) {
      const vals = (t as GraphQLEnumType).getValues();
      out.push(doc(t.description, ""));
      if (o.enums === "enum")
        out.push(
          `export enum ${t.name} {`,
          ...vals.map((v) => `${doc(v.description, "  ", v.deprecationReason)}  ${v.name} = ${JSON.stringify(v.name)},`),
          "}",
          "",
        );
      else out.push(`export type ${t.name} = ${vals.length ? vals.map((v) => JSON.stringify(v.name)).join(" | ") : "never"};`, "");
    } else if (g.isUnionType(t)) {
      out.push(
        `${doc(t.description, "")}export type ${t.name} = ${
          t
            .getTypes()
            .map((m) => m.name)
            .join(" | ") || "never"
        };`,
        "",
      );
    } else if (g.isInputObjectType(t)) {
      out.push(`${doc(t.description, "")}export interface ${t.name} {`);
      for (const f of Object.values(t.getFields()))
        out.push(
          `${doc(f.description, "  ", f.deprecationReason)}  ${prop(f.name, tsType(f.type), !g.isNonNullType(f.type), hasDefault(f))};`,
        );
      out.push("}", "");
    } else if (g.isObjectType(t) || g.isInterfaceType(t)) {
      const ifaces = t.getInterfaces().map((i) => i.name);
      out.push(`${doc(t.description, "")}export interface ${t.name}${ifaces.length ? ` extends ${ifaces.join(", ")}` : ""} {`);
      if (g.isObjectType(t)) out.push(`  __typename?: ${JSON.stringify(t.name)};`);
      for (const f of Object.values(t.getFields())) {
        const own = !ifaces.length || !t.getInterfaces().some((i) => i.getFields()[f.name]);
        if (!own) continue;
        out.push(`${doc(f.description, "  ", f.deprecationReason)}  ${prop(f.name, tsType(f.type), !g.isNonNullType(f.type), false)};`);
      }
      out.push("}", "");
      if (o.includeArgs) {
        for (const f of Object.values(t.getFields())) {
          if (!f.args.length) continue;
          out.push(
            `export interface ${t.name}${f.name[0].toUpperCase()}${f.name.slice(1)}Args {`,
            ...f.args.map((a: GraphQLArgument) => `  ${prop(a.name, tsType(a.type), !g.isNonNullType(a.type), hasDefault(a))};`),
            "}",
            "",
          );
        }
      }
    }
  }
  return (
    out
      .join("\n")
      .replace(/\n{3,}/g, "\n\n")
      .trimEnd() + "\n"
  );
}
export const validScalarTs = (s: string): boolean => SAFE_TS_TYPE.test(s.trim());

/* ---------------------------------------------------------------- Markdown docs */

const esc = (s: string): string =>
  s
    .replace(/\\/g, "\\\\")
    .replace(/\|/g, "\\|")
    .replace(/[<>]/g, (c) => (c === "<" ? "&lt;" : "&gt;"))
    .replace(/\r?\n/g, " ")
    .trim();
const code = (s: string): string => "`" + s.replace(/`/g, "'") + "`";

export function toMarkdown(g: G, schema: GraphQLSchema, title: string): string {
  const L: string[] = [`# ${esc(title)}`, ""];
  if (schema.description) L.push(esc(schema.description), "");
  const roots = [
    ["Query", schema.getQueryType()],
    ["Mutation", schema.getMutationType()],
    ["Subscription", schema.getSubscriptionType()],
  ] as const;
  L.push("## Operations", "", "| Operation | Type |", "| --- | --- |");
  for (const [k, t] of roots) if (t) L.push(`| ${k} | [${t.name}](#${t.name.toLowerCase()}) |`);
  L.push("");
  const types = userTypes(g, schema);
  L.push("## Contents", "", ...types.map((t) => `- [${t.name}](#${t.name.toLowerCase()}) (${kindOf(g, t)})`), "");
  for (const t of types) {
    L.push(
      `## ${t.name}`,
      "",
      `*${kindOf(g, t)}*${
        g.isObjectType(t) && t.getInterfaces().length
          ? ` implements ${t
              .getInterfaces()
              .map((i) => code(i.name))
              .join(", ")}`
          : ""
      }`,
      "",
    );
    if (t.description) L.push(esc(t.description), "");
    if (g.isObjectType(t) || g.isInterfaceType(t)) {
      L.push("| Field | Arguments | Type | Description |", "| --- | --- | --- | --- |");
      for (const f of Object.values(t.getFields())) {
        const args = f.args.map((a) => `${a.name}: ${String(a.type)}${hasDefault(a) ? ` = ${defaultText(g, a)}` : ""}`).join(", ");
        L.push(
          `| ${code(f.name)} | ${args ? code(args) : ""} | ${code(String(f.type))} | ${esc(f.description ?? "")}${f.deprecationReason ? ` **Deprecated:** ${esc(f.deprecationReason)}` : ""} |`,
        );
      }
    } else if (g.isInputObjectType(t)) {
      L.push("| Field | Type | Description |", "| --- | --- | --- |");
      for (const f of Object.values(t.getFields()))
        L.push(
          `| ${code(f.name)} | ${code(String(f.type))}${hasDefault(f) ? ` = ${code(defaultText(g, f))}` : ""} | ${esc(f.description ?? "")} |`,
        );
    } else if (g.isEnumType(t)) {
      L.push("| Value | Description |", "| --- | --- |");
      for (const v of t.getValues())
        L.push(
          `| ${code(v.name)} | ${esc(v.description ?? "")}${v.deprecationReason ? ` **Deprecated:** ${esc(v.deprecationReason)}` : ""} |`,
        );
    } else if (g.isUnionType(t))
      L.push(
        "Possible types: " +
          t
            .getTypes()
            .map((m) => `[${m.name}](#${m.name.toLowerCase()})`)
            .join(", "),
      );
    else if (g.isScalarType(t) && t.specifiedByURL) L.push(`Specified by: ${t.specifiedByURL}`);
    if (g.isInterfaceType(t))
      L.push(
        "",
        "Implemented by: " +
          (schema
            .getPossibleTypes(t)
            .map((m) => `[${m.name}](#${m.name.toLowerCase()})`)
            .join(", ") || "none"),
      );
    L.push("");
  }
  const dirs = schema.getDirectives().filter((d) => !g.isSpecifiedDirective(d));
  if (dirs.length) {
    L.push("## Directives", "");
    for (const d of dirs)
      L.push(
        `- ${code("@" + d.name + (d.args.length ? `(${d.args.map((a) => `${a.name}: ${String(a.type)}`).join(", ")})` : ""))} on ${d.locations.join(", ")}${d.isRepeatable ? " (repeatable)" : ""}${d.description ? ` - ${esc(d.description)}` : ""}`,
      );
    L.push("");
  }
  return L.join("\n");
}

/* ---------------------------------------------------------------- viewer */

export function typeExplorer(g: G, schema: GraphQLSchema): string {
  const types = userTypes(g, schema);
  const count = (k: string) => types.filter((t) => kindOf(g, t) === k).length;
  const roots = new Set(
    [schema.getQueryType(), schema.getMutationType(), schema.getSubscriptionType()].filter(Boolean).map((t) => t!.name),
  );
  const reach = new Set<string>();
  const visit = (t: GraphQLNamedType) => {
    if (reach.has(t.name) || t.name.startsWith("__")) return;
    reach.add(t.name);
    if (g.isObjectType(t) || g.isInterfaceType(t)) {
      for (const f of Object.values(t.getFields())) {
        visit(g.getNamedType(f.type));
        for (const a of f.args) visit(g.getNamedType(a.type));
      }
      t.getInterfaces().forEach(visit);
      if (g.isInterfaceType(t)) schema.getPossibleTypes(t).forEach(visit);
    } else if (g.isUnionType(t)) t.getTypes().forEach(visit);
    else if (g.isInputObjectType(t)) for (const f of Object.values(t.getFields())) visit(g.getNamedType(f.type));
  };
  for (const r of [schema.getQueryType(), schema.getMutationType(), schema.getSubscriptionType()]) if (r) visit(r);
  const L = [
    `Schema summary: ${count("type")} object types, ${count("interface")} interfaces, ${count("union")} unions, ${count("enum")} enums, ${count("input")} input types, ${count("scalar")} scalars, ${schema.getDirectives().length} directives`,
    `Root types: ${["query", "mutation", "subscription"]
      .map((k, i) => {
        const t = [schema.getQueryType(), schema.getMutationType(), schema.getSubscriptionType()][i];
        return `${k}=${t?.name ?? "-"}`;
      })
      .join(", ")}`,
    "",
  ];
  for (const t of types) {
    const head = `${kindOf(g, t)} ${t.name}${
      g.isObjectType(t) && t.getInterfaces().length
        ? ` implements ${t
            .getInterfaces()
            .map((i) => i.name)
            .join(" & ")}`
        : ""
    }${roots.has(t.name) ? "   [root]" : ""}${!reach.has(t.name) && !roots.has(t.name) ? "   [unreachable from roots]" : ""}`;
    L.push(head);
    if (g.isObjectType(t) || g.isInterfaceType(t))
      for (const f of Object.values(t.getFields()))
        L.push(
          `  ${f.name}${f.args.length ? `(${f.args.map((a) => `${a.name}: ${String(a.type)}`).join(", ")})` : ""}: ${String(f.type)}${f.deprecationReason ? "   [deprecated]" : ""}`,
        );
    else if (g.isInputObjectType(t)) for (const f of Object.values(t.getFields())) L.push(`  ${f.name}: ${String(f.type)}`);
    else if (g.isEnumType(t))
      L.push(
        `  ${t
          .getValues()
          .map((v) => v.name)
          .join(" | ")}`,
      );
    else if (g.isUnionType(t))
      L.push(
        `  = ${t
          .getTypes()
          .map((m) => m.name)
          .join(" | ")}`,
      );
    if (g.isInterfaceType(t))
      L.push(
        `  implemented by: ${
          schema
            .getPossibleTypes(t)
            .map((m) => m.name)
            .join(", ") || "none"
        }`,
      );
    L.push("");
  }
  return L.join("\n");
}

/* ---------------------------------------------------------------- diff */

export function diffSchemas(g: G, a: GraphQLSchema, b: GraphQLSchema): string[] {
  const out: string[] = [];
  const ta = new Map(userTypes(g, a).map((t) => [t.name, t]));
  const tb = new Map(userTypes(g, b).map((t) => [t.name, t]));
  for (const n of tb.keys()) if (!ta.has(n)) out.push(`+ type ${n} added (${kindOf(g, tb.get(n)!)})`);
  for (const n of ta.keys()) if (!tb.has(n)) out.push(`- type ${n} removed (${kindOf(g, ta.get(n)!)})`);
  for (const [n, x] of ta) {
    const y = tb.get(n);
    if (!y) continue;
    if (kindOf(g, x) !== kindOf(g, y)) {
      out.push(`~ ${n}: kind changed ${kindOf(g, x)} -> ${kindOf(g, y)}`);
      continue;
    }
    if ((x.description ?? "") !== (y.description ?? "")) out.push(`~ ${n}: description changed`);
    if ((g.isObjectType(x) || g.isInterfaceType(x)) && (g.isObjectType(y) || g.isInterfaceType(y))) {
      const fx = x.getFields();
      const fy = y.getFields();
      for (const f of Object.keys(fy)) if (!fx[f]) out.push(`+ ${n}.${f}: ${String(fy[f].type)}`);
      for (const f of Object.keys(fx)) if (!fy[f]) out.push(`- ${n}.${f}`);
      for (const f of Object.keys(fx)) {
        if (!fy[f]) continue;
        if (String(fx[f].type) !== String(fy[f].type)) out.push(`~ ${n}.${f}: type ${String(fx[f].type)} -> ${String(fy[f].type)}`);
        const ax = new Map(fx[f].args.map((q) => [q.name, q]));
        const ay = new Map(fy[f].args.map((q) => [q.name, q]));
        for (const [k, q] of ay) if (!ax.has(k)) out.push(`+ ${n}.${f}(${k}: ${String(q.type)})`);
        for (const k of ax.keys()) if (!ay.has(k)) out.push(`- ${n}.${f}(${k})`);
        for (const [k, q] of ax)
          if (ay.has(k) && String(q.type) !== String(ay.get(k)!.type))
            out.push(`~ ${n}.${f}(${k}): ${String(q.type)} -> ${String(ay.get(k)!.type)}`);
        if (!fx[f].deprecationReason && fy[f].deprecationReason) out.push(`~ ${n}.${f}: deprecated (${fy[f].deprecationReason})`);
      }
      const ix = new Set(x.getInterfaces().map((i) => i.name));
      const iy = new Set(y.getInterfaces().map((i) => i.name));
      for (const i of iy) if (!ix.has(i)) out.push(`+ ${n} implements ${i}`);
      for (const i of ix) if (!iy.has(i)) out.push(`- ${n} implements ${i}`);
    } else if (g.isInputObjectType(x) && g.isInputObjectType(y)) {
      const fx = x.getFields();
      const fy = y.getFields();
      for (const f of Object.keys(fy)) if (!fx[f]) out.push(`+ ${n}.${f}: ${String(fy[f].type)}`);
      for (const f of Object.keys(fx)) if (!fy[f]) out.push(`- ${n}.${f}`);
      for (const f of Object.keys(fx))
        if (fy[f] && String(fx[f].type) !== String(fy[f].type))
          out.push(`~ ${n}.${f}: type ${String(fx[f].type)} -> ${String(fy[f].type)}`);
    } else if (g.isEnumType(x) && g.isEnumType(y)) {
      const vx = new Set(x.getValues().map((v) => v.name));
      const vy = new Set(y.getValues().map((v) => v.name));
      for (const v of vy) if (!vx.has(v)) out.push(`+ ${n}.${v}`);
      for (const v of vx) if (!vy.has(v)) out.push(`- ${n}.${v}`);
    } else if (g.isUnionType(x) && g.isUnionType(y)) {
      const mx = new Set(x.getTypes().map((m) => m.name));
      const my = new Set(y.getTypes().map((m) => m.name));
      for (const m of my) if (!mx.has(m)) out.push(`+ ${n} includes ${m}`);
      for (const m of mx) if (!my.has(m)) out.push(`- ${n} includes ${m}`);
    }
  }
  const da = new Set(a.getDirectives().map((d) => d.name));
  const db = new Set(b.getDirectives().map((d) => d.name));
  for (const d of db) if (!da.has(d)) out.push(`+ directive @${d} added`);
  for (const d of da) if (!db.has(d)) out.push(`- directive @${d} removed`);
  return out;
}

/* ---------------------------------------------------------------- SDL generation */

const NAME_RE = /^[_A-Za-z][_0-9A-Za-z]*$/;
const cap = (s: string): string => s[0].toUpperCase() + s.slice(1);
const lowFirst = (s: string): string => s[0].toLowerCase() + s.slice(1);
const plural = (s: string): string => (/[^aeiou]y$/i.test(s) ? s.slice(0, -1) + "ies" : /(s|x|z|ch|sh)$/i.test(s) ? s + "es" : s + "s");

export interface SdlGenOptions {
  operations: boolean;
  connections: boolean;
  inputs: boolean;
}
/** Lines like `User: id:ID!, name:String!, posts:[Post!]!` and `enum Role: ADMIN|USER` become SDL (optionally with Query/Mutation and Relay connections). */
export function generateSdl(text: string, o: SdlGenOptions): string {
  const objs: { name: string; fields: { name: string; type: string }[] }[] = [];
  const enums: { name: string; values: string[] }[] = [];
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    const em = /^enum\s+([A-Za-z_]\w*)\s*:\s*(.+)$/.exec(line);
    if (em) {
      const values = em[2].split(/[|,\s]+/).filter(Boolean);
      for (const v of values)
        if (!NAME_RE.test(v))
          fail("INVALID_INPUT", ['"{v}" is not a valid enum value name.', '"{v}" មិនមែនជាឈ្មោះតម្លៃ enum ត្រឹមត្រូវទេ។'], { v: v.slice(0, 40) });
      enums.push({ name: em[1], values });
      continue;
    }
    const m = /^([A-Za-z_]\w*)\s*:\s*(.+)$/.exec(line);
    if (!m)
      fail(
        "INVALID_INPUT",
        [
          'Cannot read "{l}". Use `Type: field:Type!, other:[Item!]` or `enum Name: A|B`.',
          'មិនអាចអាន "{l}" ទេ។ ប្រើ `Type: field:Type!, other:[Item!]` ឬ `enum Name: A|B`។',
        ],
        { l: line.slice(0, 60) },
      );
    const fields = m[2]
      .split(",")
      .map((p) => p.trim())
      .filter(Boolean)
      .map((p) => {
        const fm = /^([A-Za-z_]\w*)\s*:\s*(\[?\s*[A-Za-z_]\w*!?\s*\]?!?)$/.exec(p);
        if (!fm)
          fail(
            "INVALID_INPUT",
            [
              'Cannot read the field "{f}". Use name:Type, name:Type!, name:[Type!]!.',
              'មិនអាចអានវាល "{f}" ទេ។ ប្រើ name:Type, name:Type!, name:[Type!]!។',
            ],
            { f: p.slice(0, 60) },
          );
        return { name: fm[1], type: fm[2].replace(/\s+/g, "") };
      });
    if (!fields.length) fail("INVALID_INPUT", ['Type "{t}" has no fields.', 'ប្រភេទ "{t}" គ្មានវាលទេ។'], { t: m[1] });
    objs.push({ name: m[1], fields });
  }
  if (!objs.length && !enums.length) fail("MISSING_INPUT", ["Describe at least one type.", "សូមពិពណ៌នាប្រភេទយ៉ាងហោចណាស់មួយ។"]);
  if (objs.length + enums.length > 200) fail("TOO_LARGE", ["At most 200 types.", "ប្រភេទអតិបរមា 200។"]);
  const out: string[] = [];
  for (const e of enums) out.push(`enum ${e.name} {\n${e.values.map((v) => `  ${v}`).join("\n")}\n}`);
  for (const t of objs) out.push(`type ${t.name} {\n${t.fields.map((f) => `  ${f.name}: ${f.type}`).join("\n")}\n}`);
  const entities = objs.filter((t) => t.fields.some((f) => f.name === "id"));
  if (o.connections) {
    out.push("type PageInfo {\n  hasNextPage: Boolean!\n  hasPreviousPage: Boolean!\n  startCursor: String\n  endCursor: String\n}");
    for (const t of entities)
      out.push(
        `type ${t.name}Edge {\n  cursor: String!\n  node: ${t.name}!\n}`,
        `type ${t.name}Connection {\n  edges: [${t.name}Edge!]!\n  pageInfo: PageInfo!\n  totalCount: Int!\n}`,
      );
  }
  if (o.inputs) {
    for (const t of entities) {
      const body = t.fields.filter((f) => f.name !== "id" && !/^(createdAt|updatedAt)$/.test(f.name));
      const objectTypes = new Set(objs.map((x) => x.name));
      const scalarish = body.filter(
        (f) => !objectTypes.has(f.type.replace(/[[\]!]/g, "")) || enums.some((e) => e.name === f.type.replace(/[[\]!]/g, "")),
      );
      if (!scalarish.length) continue;
      out.push(
        `input Create${t.name}Input {\n${scalarish.map((f) => `  ${f.name}: ${f.type}`).join("\n")}\n}`,
        `input Update${t.name}Input {\n${scalarish.map((f) => `  ${f.name}: ${f.type.replace(/!$/, "")}`).join("\n")}\n}`,
      );
    }
  }
  if (o.operations && entities.length) {
    const q = entities.map(
      (t) =>
        `  ${lowFirst(t.name)}(id: ID!): ${t.name}\n  ${lowFirst(plural(t.name))}${o.connections ? `(first: Int = 20, after: String): ${t.name}Connection!` : `: [${t.name}!]!`}`,
    );
    out.push(`type Query {\n${q.join("\n")}\n}`);
    if (o.inputs) {
      const m = entities
        .filter((t) => out.some((s) => s.startsWith(`input Create${t.name}Input`)))
        .map(
          (t) =>
            `  create${t.name}(input: Create${t.name}Input!): ${t.name}!\n  update${t.name}(id: ID!, input: Update${t.name}Input!): ${t.name}!\n  delete${t.name}(id: ID!): Boolean!`,
        );
      if (m.length) out.push(`type Mutation {\n${m.join("\n")}\n}`);
    }
  }
  return out.join("\n\n") + "\n";
}
void cap;

/* ---------------------------------------------------------------- lint */

export interface LintFinding {
  rule: string;
  severity: "error" | "warning" | "info";
  where: string;
  message: string;
  fix: string;
}
export function lintSchema(g: G, schema: GraphQLSchema): LintFinding[] {
  const f: LintFinding[] = [];
  const add = (rule: string, severity: LintFinding["severity"], where: string, message: string, fix: string) =>
    f.push({ rule, severity, where, message, fix });
  if (!schema.getQueryType()) add("query-root", "error", "schema", "The schema has no Query root type.", "Add `type Query { ... }`.");
  const types = userTypes(g, schema);
  const roots = new Set(
    [schema.getQueryType(), schema.getMutationType(), schema.getSubscriptionType()].filter(Boolean).map((t) => t!.name),
  );
  const reach = new Set<string>();
  const visit = (t: GraphQLNamedType) => {
    if (reach.has(t.name)) return;
    reach.add(t.name);
    if (g.isObjectType(t) || g.isInterfaceType(t)) {
      for (const x of Object.values(t.getFields())) {
        visit(g.getNamedType(x.type));
        x.args.forEach((a) => visit(g.getNamedType(a.type)));
      }
      t.getInterfaces().forEach(visit);
      if (g.isInterfaceType(t)) schema.getPossibleTypes(t).forEach(visit);
    } else if (g.isUnionType(t)) t.getTypes().forEach(visit);
    else if (g.isInputObjectType(t)) Object.values(t.getFields()).forEach((x) => visit(g.getNamedType(x.type)));
  };
  roots.forEach((r) => visit(schema.getType(r)!));
  let undocumented = 0;
  for (const t of types) {
    if (!/^[A-Z][A-Za-z0-9]*$/.test(t.name))
      add(
        "type-name",
        "warning",
        t.name,
        "Type names should be PascalCase.",
        `Rename to ${t.name.replace(/(^|_)([a-z])/g, (_, __, c: string) => c.toUpperCase()).replace(/_/g, "")}.`,
      );
    if (!reach.has(t.name) && !roots.has(t.name))
      add("unused-type", "warning", t.name, "The type is not reachable from any root type.", "Remove it or reference it from a field.");
    if (!t.description && !g.isScalarType(t)) undocumented++;
    if (g.isObjectType(t) || g.isInterfaceType(t)) {
      for (const x of Object.values(t.getFields())) {
        if (!/^[a-z][A-Za-z0-9]*$/.test(x.name))
          add(
            "field-name",
            "warning",
            `${t.name}.${x.name}`,
            "Field names should be camelCase.",
            `Rename to ${x.name.replace(/_([a-z])/g, (_, c: string) => c.toUpperCase()).replace(/^./, (c) => c.toLowerCase())}.`,
          );
        if (x.deprecationReason === "No longer supported")
          add(
            "deprecation-reason",
            "info",
            `${t.name}.${x.name}`,
            "The deprecation has only the default reason.",
            "Explain what to use instead in @deprecated(reason:).",
          );
        if (
          g.isListType(g.getNullableType(x.type)) &&
          !g.isNonNullType((g.getNullableType(x.type) as { ofType: GraphQLOutputType }).ofType) &&
          roots.has(t.name)
        )
          add(
            "nullable-list-items",
            "info",
            `${t.name}.${x.name}`,
            "A list with nullable items makes clients check every entry.",
            `Use ${String(x.type).replace(/\[(\w+)\]/, "[$1!]")}.`,
          );
        for (const a of x.args)
          if (g.isNonNullType(a.type) && hasDefault(a))
            add(
              "required-with-default",
              "info",
              `${t.name}.${x.name}(${a.name})`,
              "A non-null argument with a default value.",
              "Make it nullable or drop the default.",
            );
      }
    } else if (g.isEnumType(t)) {
      for (const v of t.getValues())
        if (!/^[A-Z][A-Z0-9_]*$/.test(v.name))
          add(
            "enum-value",
            "warning",
            `${t.name}.${v.name}`,
            "Enum values should be SCREAMING_SNAKE_CASE.",
            `Rename to ${v.name.replace(/([a-z0-9])([A-Z])/g, "$1_$2").toUpperCase()}.`,
          );
    }
  }
  if (undocumented)
    add(
      "descriptions",
      "info",
      "schema",
      `${undocumented} of ${types.length} types have no description.`,
      'Add """description""" strings; they show up in tooling and docs.',
    );
  const m = schema.getMutationType();
  if (m)
    for (const x of Object.values(m.getFields()))
      if (
        !/^(create|update|delete|add|remove|set|login|logout|register|send|publish|archive|restore|cancel|approve|reject|upload|import|reset|verify|change|toggle|mark|assign|invite|revoke|submit)/i.test(
          x.name,
        )
      )
        add(
          "mutation-verb",
          "info",
          `Mutation.${x.name}`,
          "Mutation names conventionally start with a verb.",
          "Name it verbNoun (createUser).",
        );
  return f;
}

export type { GraphQLEnumType };

/* ---------------------------------------------------------------- response summary */

export interface ResponseSummary {
  lines: string[];
  hasData: boolean;
  errors: number;
}
export function summarizeResponse(raw: unknown): ResponseSummary {
  const lines: string[] = [];
  if (!raw || typeof raw !== "object" || Array.isArray(raw))
    return { lines: ["Not a GraphQL response: the top level must be a JSON object."], hasData: false, errors: 0 };
  const r = raw as Record<string, unknown>;
  const known = new Set([
    "data",
    "errors",
    "extensions",
    "hasNext",
    "incremental",
    "label",
    "path",
    "pending",
    "completed",
    "items",
    "id",
    "subPath",
  ]);
  const hasData = "data" in r && r.data !== null && r.data !== undefined;
  const errs = Array.isArray(r.errors) ? r.errors : [];
  lines.push(
    `data: ${"data" in r ? (r.data === null ? "null" : typeof r.data) : "absent"}`,
    `errors: ${errs.length}${"errors" in r && !Array.isArray(r.errors) ? " (INVALID: errors must be a list)" : ""}`,
  );
  if (!("data" in r) && !("errors" in r)) lines.push('Problem: a response needs "data" or "errors" (GraphQL spec section Response).');
  if ("errors" in r && errs.length === 0 && Array.isArray(r.errors))
    lines.push('Problem: "errors" must not be an empty list; omit it instead.');
  if (!hasData && errs.length && "data" in r)
    lines.push("The operation failed before or while executing: data is null (a non-null field failed or the request was invalid).");
  if (hasData && errs.length)
    lines.push("Partial success: data and errors are both present; the failing fields are null where the path says.");
  errs.slice(0, 20).forEach((e, i) => {
    const x = (e && typeof e === "object" ? e : {}) as Record<string, unknown>;
    const loc =
      Array.isArray(x.locations) && x.locations[0] && typeof x.locations[0] === "object"
        ? ` @${(x.locations[0] as Record<string, unknown>).line}:${(x.locations[0] as Record<string, unknown>).column}`
        : "";
    const ext = x.extensions && typeof x.extensions === "object" ? (x.extensions as Record<string, unknown>).code : undefined;
    lines.push(
      `  #${i + 1} ${typeof x.message === "string" ? x.message : "(no message: invalid error object)"}${Array.isArray(x.path) ? `  path: ${x.path.join(".")}` : ""}${loc}${ext ? `  code: ${String(ext)}` : ""}`,
    );
  });
  const extra = Object.keys(r).filter((k) => !known.has(k));
  if (extra.length) lines.push(`Unknown top-level keys: ${extra.join(", ")}`);
  return { lines, hasData, errors: errs.length };
}
export function outline(v: unknown, path: string, acc: string[], depth = 0): void {
  if (acc.length > 400 || depth > 40) return;
  if (Array.isArray(v)) {
    acc.push(`${path || "(root)"}: list[${v.length}]`);
    if (v.length) outline(v[0], `${path}[0]`, acc, depth + 1);
  } else if (v && typeof v === "object") {
    acc.push(`${path || "(root)"}: object{${Object.keys(v).slice(0, 8).join(", ")}${Object.keys(v).length > 8 ? ", ..." : ""}}`);
    for (const [k, x] of Object.entries(v as Record<string, unknown>).slice(0, 50)) outline(x, path ? `${path}.${k}` : k, acc, depth + 1);
  } else acc.push(`${path}: ${v === null ? "null" : typeof v}`);
}
