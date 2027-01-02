/* JSON Tools: JSON Schema, schema-library generators, SQL / database / request generators (groups D and E, schema part). */
import { createSchemaValidator } from "../shared/schema";
import { Opts } from "../shared/opts";
import { TextOut } from "../shared/report";
import { E, J, JObj, dump, indentOf, isObj, out, parseJson, plain, readJson, readText, typeOf } from "./core";
import { ClassDef, Model, TRef, ident, q } from "./infer";
import { Ctx, Fld, fields, makeCtx } from "./langs";
import { toTable } from "./formats";

type Fn = (o: Opts) => TextOut;

// ------------------------------------------------------------------------------------------ JSON Schema from a sample
const DRAFTS: Record<string, string> = {
  "2020-12": "https://json-schema.org/draft/2020-12/schema",
  "2019-09": "https://json-schema.org/draft/2019-09/schema",
  "draft-07": "http://json-schema.org/draft-07/schema#",
};
function schemaOf(c: Ctx, o: Opts): JObj {
  const classes = new Map(c.m.classes.map((cl) => [cl.name, cl]));
  const strict = o.bool("additionalPropertiesFalse", false),
    allReq = o.bool("requireAll", false),
    formats = o.bool("dates", false);
  const t2s = (t: TRef, nullable: boolean, depth: number): J => {
    let s: JObj;
    if (t.k === "string") s = { type: "string" };
    else if (t.k === "date") s = { type: "string", format: /T/.test("T") ? "date-time" : "date" };
    else if (t.k === "int") s = { type: "integer" };
    else if (t.k === "float") s = { type: "number" };
    else if (t.k === "bool") s = { type: "boolean" };
    else if (t.k === "any") return {};
    else if (t.k === "arr") s = { type: "array", items: t2s(t.of, false, depth + 1) };
    else {
      const cl = classes.get(t.name) as ClassDef;
      const props: JObj = {};
      for (const f of cl.fields)
        Object.defineProperty(props, f.key, {
          value: t2s(f.type, f.nullable, depth + 1),
          enumerable: true,
          writable: true,
          configurable: true,
        });
      const req = cl.fields.filter((f) => allReq || !f.optional).map((f) => f.key);
      s = { type: "object", properties: props };
      if (req.length) s.required = req;
      if (strict) s.additionalProperties = false;
    }
    if (nullable && s.type) s.type = [s.type as string, "null"];
    void formats;
    return s;
  };
  const body = t2s(c.m.root, false, 0) as JObj;
  return { $schema: DRAFTS[o.str("draft", "2020-12") ?? "2020-12"] ?? DRAFTS["2020-12"], title: c.root, ...body };
}
const toSchema: Fn = (o) => {
  const { value } = readJson(o);
  const c = makeCtx(value, o, "Root");
  return out(dump(schemaOf(c, o), indentOf(o)) + "\n", "schema.json", {});
};

// ------------------------------------------------------------------------------------------ JSON from a schema
export function sampleFromJsonSchema(schema: J, root: J, depth = 0): J {
  if (depth > 12 || !isObj(schema)) return null;
  if ("$ref" in schema && typeof schema.$ref === "string") {
    const steps = schema.$ref
      .replace(/^#\/?/, "")
      .split("/")
      .filter(Boolean)
      .map((s) => s.replace(/~1/g, "/").replace(/~0/g, "~"));
    if (!schema.$ref.startsWith("#"))
      throw E(
        "REMOTE_REF",
        "This schema points to another file or address. Remote references are not loaded for your safety; copy the referenced schema into this one.",
      );
    let cur: J = root;
    for (const s of steps) cur = isObj(cur) ? (cur[s] ?? null) : null;
    return sampleFromJsonSchema(cur, root, depth + 1);
  }
  if ("const" in schema) return schema.const;
  if (Array.isArray(schema.enum) && schema.enum.length) return schema.enum[0];
  if ("default" in schema) return schema.default;
  if (Array.isArray(schema.examples) && schema.examples.length) return schema.examples[0];
  if (Array.isArray(schema.allOf))
    return schema.allOf.reduce<J>((a, s) => {
      const v = sampleFromJsonSchema(s, root, depth + 1);
      return isObj(a) && isObj(v) ? { ...a, ...v } : v;
    }, {});
  for (const k of ["oneOf", "anyOf"] as const) {
    const l = schema[k];
    if (Array.isArray(l) && l.length) return sampleFromJsonSchema(l[0], root, depth + 1);
  }
  let type = schema.type;
  if (Array.isArray(type)) type = type.find((x) => x !== "null") ?? "null";
  if (!type) type = schema.properties ? "object" : schema.items ? "array" : "string";
  switch (type) {
    case "object": {
      const r: JObj = {};
      const props = isObj(schema.properties) ? schema.properties : {};
      for (const k of Object.keys(props))
        Object.defineProperty(r, k, {
          value: sampleFromJsonSchema(props[k], root, depth + 1),
          enumerable: true,
          writable: true,
          configurable: true,
        });
      return r;
    }
    case "array": {
      const n = Math.max(typeof schema.minItems === "number" ? schema.minItems : 1, 1);
      return Array.from({ length: Math.min(n, 3) }, () => sampleFromJsonSchema(schema.items ?? {}, root, depth + 1));
    }
    case "integer":
    case "number": {
      const int = type === "integer";
      const step = int ? 1 : 0.5;
      const lo =
        typeof schema.exclusiveMinimum === "number"
          ? schema.exclusiveMinimum + step
          : typeof schema.minimum === "number"
            ? schema.minimum
            : null;
      const hi =
        typeof schema.exclusiveMaximum === "number"
          ? schema.exclusiveMaximum - step
          : typeof schema.maximum === "number"
            ? schema.maximum
            : null;
      let n = lo ?? (int ? 1 : 1.5);
      if (hi !== null && n > hi) n = hi;
      return int ? (lo !== null ? Math.ceil(n) : Math.floor(n)) : n;
    }
    case "boolean":
      return true;
    case "null":
      return null;
    default: {
      const f = schema.format;
      if (f === "date-time") return "2024-01-15T10:30:00Z";
      if (f === "date") return "2024-01-15";
      if (f === "email") return "user@example.com";
      if (f === "uri" || f === "url") return "https://example.com";
      if (f === "uuid") return "123e4567-e89b-42d3-a456-426614174000";
      const s = "string";
      const long = typeof schema.minLength === "number" && schema.minLength > s.length ? s.padEnd(schema.minLength, "x") : s;
      return typeof schema.maxLength === "number" ? long.slice(0, Math.max(schema.maxLength, 0)) : long;
    }
  }
}
const fromSchema: Fn = (o) => {
  const { value } = readJson(o, "input", "a JSON Schema");
  return out(dump(sampleFromJsonSchema(value, value), indentOf(o)) + "\n", "sample.json", {}, undefined, [
    "The sample uses defaults, examples and the first allowed value where the schema gives them; other values are simple placeholders.",
  ]);
};

// ------------------------------------------------------------------------------------------ validator
const validateSchema: Fn = (o) => {
  const schema = readJson(o, "schema", "a JSON Schema").value;
  const data = readJson(o, "input", "the JSON to check").value;
  const draft = o.str("draft", "2020-12") ?? "2020-12";
  const ajv = createSchemaValidator(draft);
  let fn;
  try {
    fn = ajv.compile(schema as object);
  } catch (e) {
    throw E(
      "INVALID_SCHEMA",
      `The schema itself is not valid: ${e instanceof Error ? e.message.replace(/^schema is invalid: /, "").slice(0, 300) : "unknown problem"}`,
    );
  }
  const ok = fn(data);
  if (ok) return out("Valid: the JSON matches the schema.\n", "validation.txt", { valid: true });
  const errs = (fn.errors ?? []).slice(0, 100);
  const lines = [`Invalid: ${errs.length} problem${errs.length > 1 ? "s" : ""} found`, ""];
  for (const er of errs) {
    const p = er.instancePath ? "$" + er.instancePath.replace(/\/(\d+)/g, "[$1]").replace(/\//g, ".") : "$";
    const exp =
      er.params && "type" in er.params ? ` (expected ${String(er.params.type)}, found ${typeOf(valueAt(data, er.instancePath))})` : "";
    lines.push(
      `${p}  ${er.message ?? "is not valid"}${exp}${er.params && "missingProperty" in er.params ? `: ${String(er.params.missingProperty)}` : ""}${er.params && "additionalProperty" in er.params ? `: ${String(er.params.additionalProperty)}` : ""}`,
    );
  }
  return out(lines.join("\n") + "\n", "validation.txt", { valid: false, problems: errs.length });
};
function valueAt(v: J, pointer: string): J {
  let cur: J = v;
  for (const s of pointer
    .split("/")
    .filter(Boolean)
    .map((x) => x.replace(/~1/g, "/").replace(/~0/g, "~")))
    cur = Array.isArray(cur) ? (cur[Number(s)] ?? null) : isObj(cur) ? (cur[s] ?? null) : null;
  return cur;
}
const schemaEditor: Fn = (o) => {
  const schema = readJson(o, "input", "a JSON Schema").value;
  const ajv = createSchemaValidator(o.str("draft", "2020-12") ?? "2020-12");
  let note = "The schema is valid.";
  try {
    ajv.compile(schema as object);
  } catch (e) {
    note = `Problem: ${e instanceof Error ? e.message.slice(0, 300) : "invalid schema"}`;
  }
  const order = ["$schema", "$id", "title", "description", "type", "properties", "required", "items", "additionalProperties"];
  const tidy = (s: J): J =>
    Array.isArray(s)
      ? s.map(tidy)
      : isObj(s)
        ? Object.fromEntries(
            [...Object.keys(s)]
              .sort((a, b) => {
                const ia = order.indexOf(a),
                  ib = order.indexOf(b);
                return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib) || (ia < 0 && ib < 0 ? a.localeCompare(b) : 0);
              })
              .map((k) => [k, k === "properties" || k === "$defs" ? tidyProps(s[k]) : tidy(s[k])]),
          )
        : s;
  const tidyProps = (p: J): J => (isObj(p) ? Object.fromEntries(Object.keys(p).map((k) => [k, tidy(p[k])])) : p);
  return out(
    dump(o.bool("tidy", true) ? tidy(schema) : schema, indentOf(o)) + "\n",
    "schema.json",
    { valid: note === "The schema is valid." },
    undefined,
    [note],
  );
};
const schemaViewer: Fn = (o) => {
  const schema = readJson(o, "input", "a JSON Schema").value;
  const lines: string[] = [];
  const go = (s: J, name: string, req: boolean, pad: string) => {
    if (!isObj(s)) return;
    const t = Array.isArray(s.type)
      ? s.type.join(" | ")
      : ((s.type as string) ?? (s.properties ? "object" : s.$ref ? `ref ${String(s.$ref)}` : "any"));
    const extra = ["format", "enum", "minimum", "maximum", "minLength", "maxLength", "pattern", "const", "default"]
      .filter((k) => k in s)
      .map((k) => `${k}=${dump(s[k] as J, 0)}`);
    lines.push(
      `${pad}${name}${req ? " *" : ""}: ${t}${extra.length ? `  (${extra.join(", ")})` : ""}${typeof s.description === "string" ? `  - ${s.description}` : ""}`,
    );
    if (isObj(s.properties)) {
      const rq = new Set(Array.isArray(s.required) ? (s.required as string[]) : []);
      for (const k of Object.keys(s.properties)) go(s.properties[k], k, rq.has(k), pad + "  ");
    }
    if (s.items) go(s.items as J, "[items]", false, pad + "  ");
    for (const k of ["oneOf", "anyOf", "allOf"] as const)
      if (Array.isArray(s[k])) (s[k] as J[]).forEach((x, i) => go(x, `${k}[${i}]`, false, pad + "  "));
    if (isObj(s.$defs)) for (const k of Object.keys(s.$defs)) go(s.$defs[k], `$defs.${k}`, false, pad + "  ");
  };
  go(schema, typeof (schema as JObj).title === "string" ? ((schema as JObj).title as string) : "root", false, "");
  return out(lines.join("\n") + "\n\n* = required\n", "schema-outline.txt", { lines: lines.length });
};
const schemaCompare: Fn = (o) => {
  const a = readJson(o, "input", "the first schema").value,
    b = readJson(o, "input2", "the second schema").value;
  const res: string[] = [];
  const go = (x: J, y: J, p: string) => {
    if (!isObj(x) || !isObj(y)) {
      if (dump(x, 0) !== dump(y, 0)) res.push(`~ ${p}: changed`);
      return;
    }
    const tx = dump(x.type ?? null, 0),
      ty = dump(y.type ?? null, 0);
    if (tx !== ty) res.push(`~ ${p}: type ${tx} -> ${ty}`);
    const px = isObj(x.properties) ? x.properties : {},
      py = isObj(y.properties) ? y.properties : {};
    for (const k of Object.keys(px)) {
      if (!(k in py)) res.push(`- ${p}.${k}: removed`);
      else go(px[k], py[k], `${p}.${k}`);
    }
    for (const k of Object.keys(py))
      if (!(k in px)) res.push(`+ ${p}.${k}: added (${dump(isObj(py[k]) ? ((py[k] as JObj).type ?? null) : null, 0)})`);
    const rx = new Set(Array.isArray(x.required) ? (x.required as string[]) : []),
      ry = new Set(Array.isArray(y.required) ? (y.required as string[]) : []);
    for (const k of ry) if (!rx.has(k)) res.push(`! ${p}.${k}: now required`);
    for (const k of rx) if (!ry.has(k)) res.push(`! ${p}.${k}: no longer required`);
    if (isObj(x.items) && isObj(y.items)) go(x.items, y.items, `${p}[]`);
    for (const k of ["enum", "format", "minimum", "maximum", "minLength", "maxLength", "pattern", "additionalProperties"])
      if (dump((x[k] ?? null) as J, 0) !== dump((y[k] ?? null) as J, 0))
        res.push(`~ ${p}: ${k} ${dump((x[k] ?? null) as J, 0)} -> ${dump((y[k] ?? null) as J, 0)}`);
  };
  go(a, b, "$");
  return out(
    (res.length
      ? [`${res.length} difference${res.length > 1 ? "s" : ""}:`, "", ...res].join("\n")
      : "The two schemas describe the same fields and rules.") + "\n",
    "schema-diff.txt",
    { differences: res.length },
  );
};

// ------------------------------------------------------------------------------------------ library schemas (Zod, Yup, Joi ...)
type Prim = { string: string; int: string; float: string; bool: string; date: string; any: string };
function libSchema(
  c: Ctx,
  p: Prim,
  arr: (x: string) => string,
  obj: (name: string, fs: { key: string; code: string; optional: boolean; nullable: boolean }[], pad: string) => string,
  nul: (x: string) => string,
  opt: (x: string) => string,
  pre: string,
  post: string,
): string {
  const classes = new Map(c.m.classes.map((cl) => [cl.name, cl]));
  const t2 = (t: TRef, pad: string): string =>
    t.k === "arr"
      ? arr(t2(t.of, pad))
      : t.k === "obj"
        ? obj(
            t.name,
            classes.get(t.name)!.fields.map((f) => ({
              key: f.key,
              code: nul(t2(f.type, pad + c.ind)) && (f.nullable ? nul(t2(f.type, pad + c.ind)) : t2(f.type, pad + c.ind)),
              optional: f.optional,
              nullable: f.nullable,
            })),
            pad,
          )
        : p[t.k];
  void opt;
  return (
    pre + `const ${(c.o.str("constName", "") ?? "").trim() || ident(c.root, "camel", "ts", true) + "Schema"} = ${t2(c.m.root, "")};` + post
  );
}
const keyCode = (k: string) => (/^[A-Za-z_$][\w$]*$/.test(k) ? k : q(k));
const zod: Fn = (o) => {
  const { value } = readJson(o);
  const c = makeCtx(value, o, "Root");
  if (!c.m.classes.length) throw E("NEED_OBJECT", "This generator needs an object or a list of objects.");
  const code = libSchema(
    c,
    {
      string: "z.string()",
      int: "z.number().int()",
      float: "z.number()",
      bool: "z.boolean()",
      date: c.o.bool("dates", false) ? "z.string().datetime()" : "z.string()",
      any: "z.any()",
    },
    (x) => `z.array(${x})`,
    (_n, fs, pad) =>
      `z.object({\n${fs.map((f) => `${pad}${c.ind}${keyCode(f.key)}: ${f.code}${f.optional ? ".optional()" : ""}${f.nullable ? ".nullable()" : ""},`).join("\n")}\n${pad}})`,
    (x) => x,
    (x) => x,
    'import { z } from "zod";\n\n',
    "\n\nexport type " +
      c.root +
      " = z.infer<typeof " +
      ((c.o.str("constName", "") ?? "").trim() || ident(c.root, "camel", "ts", true) + "Schema") +
      ">;",
  );
  return out(code + "\n", "schema.ts", {});
};
const yup: Fn = (o) => {
  const { value } = readJson(o);
  const c = makeCtx(value, o, "Root");
  if (!c.m.classes.length) throw E("NEED_OBJECT", "This generator needs an object or a list of objects.");
  const code = libSchema(
    c,
    {
      string: "yup.string()",
      int: "yup.number().integer()",
      float: "yup.number()",
      bool: "yup.boolean()",
      date: "yup.date()",
      any: "yup.mixed()",
    },
    (x) => `yup.array().of(${x})`,
    (_n, fs, pad) =>
      `yup.object({\n${fs.map((f) => `${pad}${c.ind}${keyCode(f.key)}: ${f.code}${f.nullable ? ".nullable()" : ""}${f.optional ? ".notRequired()" : ".required()"},`).join("\n")}\n${pad}})`,
    (x) => x,
    (x) => x,
    'import * as yup from "yup";\n\n',
    "",
  );
  return out(code + "\n", "schema.ts", {});
};
const joi: Fn = (o) => {
  const { value } = readJson(o);
  const c = makeCtx(value, o, "Root");
  if (!c.m.classes.length) throw E("NEED_OBJECT", "This generator needs an object or a list of objects.");
  const code = libSchema(
    c,
    {
      string: "Joi.string()",
      int: "Joi.number().integer()",
      float: "Joi.number()",
      bool: "Joi.boolean()",
      date: "Joi.date().iso()",
      any: "Joi.any()",
    },
    (x) => `Joi.array().items(${x})`,
    (_n, fs, pad) =>
      `Joi.object({\n${fs.map((f) => `${pad}${c.ind}${keyCode(f.key)}: ${f.code}${f.nullable ? ".allow(null)" : ""}${f.optional ? ".optional()" : ".required()"},`).join("\n")}\n${pad}})`,
    (x) => x,
    (x) => x,
    'const Joi = require("joi");\n\n',
    "\n\nmodule.exports = { " + ((c.o.str("constName", "") ?? "").trim() || ident(c.root, "camel", "ts", true) + "Schema") + " };",
  );
  return out(code + "\n", "schema.js", {});
};

// ------------------------------------------------------------------------------------------ other schema languages
const gqlType = (t: TRef, nullable: boolean, input: boolean): string => {
  const b =
    t.k === "string" || t.k === "date"
      ? "String"
      : t.k === "int"
        ? "Int"
        : t.k === "float"
          ? "Float"
          : t.k === "bool"
            ? "Boolean"
            : t.k === "any"
              ? "JSON"
              : t.k === "arr"
                ? `[${gqlType(t.of, false, input)}]`
                : input
                  ? t.name + "Input"
                  : t.name;
  return nullable ? b : b + "!";
};
const graphql: Fn = (o) => {
  const { value } = readJson(o);
  const c = makeCtx(value, o, "Root");
  if (!c.m.classes.length) throw E("NEED_OBJECT", "This generator needs an object or a list of objects.");
  const inputs = o.bool("inputs", false);
  const blocks = c.m.classes.map(
    (cl) =>
      `type ${cl.name} {\n${fields(cl, "camel", "ts", true)
        .map((f) => `${c.ind}${f.id}: ${gqlType(f.type, f.nullable || f.optional, false)}`)
        .join("\n")}\n}`,
  );
  if (inputs)
    c.m.classes.forEach((cl) =>
      blocks.push(
        `input ${cl.name}Input {\n${fields(cl, "camel", "ts", true)
          .map((f) => `${c.ind}${f.id}: ${gqlType(f.type, f.nullable || f.optional, true)}`)
          .join("\n")}\n}`,
      ),
    );
  const scalar = c.m.classes.some((cl) => cl.fields.some((f) => JSON.stringify(f.type).includes('"any"'))) ? "scalar JSON\n\n" : "";
  return out(scalar + blocks.join("\n\n") + "\n", "schema.graphql", {});
};
const protobuf: Fn = (o) => {
  const { value } = readJson(o);
  const c = makeCtx(value, o, "Root");
  if (!c.m.classes.length) throw E("NEED_OBJECT", "This generator needs an object or a list of objects.");
  const pt = (t: TRef): string =>
    t.k === "string" || t.k === "date"
      ? "string"
      : t.k === "int"
        ? "int64"
        : t.k === "float"
          ? "double"
          : t.k === "bool"
            ? "bool"
            : t.k === "any"
              ? "google.protobuf.Value"
              : t.k === "arr"
                ? pt(t.of)
                : t.name;
  const pkg = (o.str("package", "") ?? "").trim();
  const anyUsed = c.m.classes.some((cl) => cl.fields.some((f) => JSON.stringify(f.type).includes('"any"')));
  const msgs = c.m.classes.map(
    (cl) =>
      `message ${cl.name} {\n${fields(cl, "snake", "ts", true)
        .map(
          (f, i) =>
            `${c.ind}${f.type.k === "arr" ? "repeated " : f.optional || f.nullable ? "optional " : ""}${pt(f.type)} ${f.id} = ${i + 1};`,
        )
        .join("\n")}\n}`,
  );
  return out(
    `syntax = "proto3";\n\n${pkg ? `package ${pkg};\n\n` : ""}${anyUsed ? 'import "google/protobuf/struct.proto";\n\n' : ""}${msgs.join("\n\n")}\n`,
    "schema.proto",
    {},
    undefined,
    ["Field numbers follow the order of the keys. Keep them fixed once data has been written with them."],
  );
};
const avro: Fn = (o) => {
  const { value } = readJson(o);
  const c = makeCtx(value, o, "Root");
  if (!c.m.classes.length) throw E("NEED_OBJECT", "This generator needs an object or a list of objects.");
  const done = new Set<string>();
  const ns = (o.str("namespace", "example.avro") ?? "example.avro").trim();
  const classes = new Map(c.m.classes.map((cl) => [cl.name, cl]));
  const ty = (t: TRef): J => {
    if (t.k === "string") return "string";
    if (t.k === "date") return { type: "string", logicalType: "iso-date" } as JObj;
    if (t.k === "int") return "long";
    if (t.k === "float") return "double";
    if (t.k === "bool") return "boolean";
    if (t.k === "any") return ["null", "string"];
    if (t.k === "arr") return { type: "array", items: ty(t.of) };
    if (done.has(t.name)) return t.name;
    done.add(t.name);
    const cl = classes.get(t.name)!;
    return {
      type: "record",
      name: t.name,
      fields: cl.fields.map((f) => ({
        name: ident(f.key, "keep", "ts", true),
        type: f.nullable || f.optional ? ["null", ty(f.type)] : ty(f.type),
        ...(f.nullable || f.optional ? { default: null } : {}),
      })),
    };
  };
  const s = ty(c.m.root) as JObj;
  if (isObj(s)) s.namespace = ns;
  return out(dump(s, indentOf(o)) + "\n", "schema.avsc", {}, undefined, [
    'Avro has no "any" type: mixed or unknown values are written as optional strings. Check them.',
  ]);
};
const mongoose: Fn = (o) => {
  const { value } = readJson(o);
  const c = makeCtx(value, o, "Root");
  if (!c.m.classes.length) throw E("NEED_OBJECT", "This generator needs an object or a list of objects.");
  const classes = new Map(c.m.classes.map((cl) => [cl.name, cl]));
  const t2 = (t: TRef, pad: string): string =>
    t.k === "string"
      ? "String"
      : t.k === "date"
        ? "Date"
        : t.k === "int" || t.k === "float"
          ? "Number"
          : t.k === "bool"
            ? "Boolean"
            : t.k === "any"
              ? "Schema.Types.Mixed"
              : t.k === "arr"
                ? `[${t2(t.of, pad)}]`
                : `{\n${classes
                    .get(t.name)!
                    .fields.map(
                      (f) =>
                        `${pad}${c.ind}${keyCode(f.key)}: ${f.type.k === "obj" ? t2(f.type, pad + c.ind) : `{ type: ${t2(f.type, pad + c.ind)}${f.optional || f.nullable ? "" : ", required: true"} }`},`,
                    )
                    .join("\n")}\n${pad}}`;
  const name = ident(c.root, "pascal", "ts", true);
  return out(
    `const mongoose = require("mongoose");\nconst { Schema } = mongoose;\n\nconst ${name}Schema = new Schema(${t2(c.m.root, "")}${o.bool("timestamps", true) ? ", { timestamps: true }" : ""});\n\nmodule.exports = mongoose.model(${q(name)}, ${name}Schema);\n`,
    "model.js",
    {},
  );
};
const prisma: Fn = (o) => {
  const { value } = readJson(o);
  const c = makeCtx(value, o, "Root");
  if (!c.m.classes.length) throw E("NEED_OBJECT", "This generator needs an object or a list of objects.");
  const root = c.m.classes[0];
  const fs = fields(root, "camel", "ts", true);
  // No key chosen: a field that is already called id is the key (adding a second id column would not compile).
  const pk = (o.str("primaryKey", "") ?? "").trim() || (fs.some((f) => f.id === "id") ? "id" : "");
  if (pk && !fs.some((f) => f.key === pk || f.id === pk)) throw E("PRIMARY_KEY", `The primary key "${pk}" is not a field of this JSON.`);
  const pt = (t: TRef): string =>
    t.k === "string"
      ? "String"
      : t.k === "int"
        ? "Int"
        : t.k === "float"
          ? "Float"
          : t.k === "bool"
            ? "Boolean"
            : t.k === "date"
              ? "DateTime"
              : "Json";
  const lines = fs.map(
    (f) =>
      `  ${f.id} ${pt(f.type)}${f.nullable || f.optional ? "?" : ""}${pk && (f.key === pk || f.id === pk) ? " @id" : ""}${f.id !== f.key ? ` @map(${q(f.key)})` : ""}`,
  );
  if (!pk) lines.unshift("  id Int @id @default(autoincrement())");
  const nested = fs.filter((f) => f.type.k === "obj" || f.type.k === "arr").length;
  return out(
    `model ${ident(c.root, "pascal", "ts", true)} {\n${lines.join("\n")}\n}\n${nested ? "\n// Nested objects and lists are stored as Json. Make them separate models yourself if you need relations.\n" : ""}`,
    "schema.prisma",
    {},
    undefined,
    pk ? [] : ["No primary key was chosen, so a new id column was added. Choose one in the options if the data already has one."],
  );
};
const openapi: Fn = (o) => {
  const { value } = readJson(o);
  const c = makeCtx(value, o, "Root");
  if (!c.m.classes.length) throw E("NEED_OBJECT", "This generator needs an object or a list of objects.");
  const t2 = (t: TRef, nullable: boolean): J => {
    let s: JObj;
    if (t.k === "string") s = { type: "string" };
    else if (t.k === "date") s = { type: "string", format: "date-time" };
    else if (t.k === "int") s = { type: "integer", format: "int64" };
    else if (t.k === "float") s = { type: "number" };
    else if (t.k === "bool") s = { type: "boolean" };
    else if (t.k === "any") return {};
    else if (t.k === "arr") s = { type: "array", items: t2(t.of, false) };
    else
      return nullable
        ? { allOf: [{ $ref: `#/components/schemas/${t.name}` }], nullable: true }
        : { $ref: `#/components/schemas/${t.name}` };
    if (nullable) s.nullable = true;
    return s;
  };
  const schemas: JObj = {};
  for (const cl of c.m.classes) {
    const props: JObj = {};
    for (const f of cl.fields)
      Object.defineProperty(props, f.key, { value: t2(f.type, f.nullable), enumerable: true, writable: true, configurable: true });
    const req = cl.fields.filter((f) => !f.optional).map((f) => f.key);
    schemas[cl.name] = { type: "object", properties: props, ...(req.length ? { required: req } : {}) };
  }
  const rootRef: JObj =
    c.m.root.k === "arr" ? { type: "array", items: t2(c.m.root.of, false) } : { $ref: `#/components/schemas/${c.root}` };
  const path = (o.str("path", "/items") ?? "/items").trim() || "/items";
  const doc: JObj = {
    openapi: "3.0.3",
    info: { title: `${c.root} API`, version: "1.0.0" },
    paths: {
      [path.startsWith("/") ? path : "/" + path]: {
        get: {
          summary: `Get ${c.root}`,
          responses: { "200": { description: "OK", content: { "application/json": { schema: rootRef } } } },
        },
      },
    },
    components: { schemas },
  };
  return out(dump(doc, indentOf(o)) + "\n", "openapi.json", {}, undefined, [
    "Only a read example is created. Add the other operations and error responses yourself.",
  ]);
};

// ------------------------------------------------------------------------------------------ SQL
type Dialect = "postgresql" | "mysql" | "sqlserver" | "sqlite";
const qid = (n: string, d: Dialect) =>
  d === "mysql"
    ? "`" + n.replace(/`/g, "``") + "`"
    : d === "sqlserver"
      ? "[" + n.replace(/]/g, "]]") + "]"
      : '"' + n.replace(/"/g, '""') + '"';
const sqlType = (t: TRef, d: Dialect, varchar: number) => {
  const m: Record<Dialect, Record<string, string>> = {
    postgresql: { string: "TEXT", int: "BIGINT", float: "DOUBLE PRECISION", bool: "BOOLEAN", date: "TIMESTAMP", json: "JSONB" },
    mysql: { string: `VARCHAR(${varchar})`, int: "BIGINT", float: "DOUBLE", bool: "TINYINT(1)", date: "DATETIME", json: "JSON" },
    sqlserver: { string: `NVARCHAR(${varchar})`, int: "BIGINT", float: "FLOAT", bool: "BIT", date: "DATETIME2", json: "NVARCHAR(MAX)" },
    sqlite: { string: "TEXT", int: "INTEGER", float: "REAL", bool: "INTEGER", date: "TEXT", json: "TEXT" },
  };
  return m[d][t.k === "string" || t.k === "int" || t.k === "float" || t.k === "bool" || t.k === "date" ? t.k : "json"];
};
function sqlLit(v: J | undefined, d: Dialect): string {
  if (v === undefined || v === null) return "NULL";
  if (typeof v === "boolean") return d === "postgresql" ? (v ? "TRUE" : "FALSE") : v ? "1" : "0";
  if (typeof v === "number") return String(v);
  const s = typeof v === "string" ? v : JSON.stringify(v);
  const esc = s
    .replace(/'/g, "''")
    .replace(d === "mysql" ? /\\/g : /(?!)/g, "\\\\")
    .replace(/\0/g, "");
  return (d === "sqlserver" ? "N" : "") + `'${esc}'`;
}
const dialectOf = (o: Opts): Dialect => {
  const d = o.str("dialect", "postgresql");
  return d === "mysql" || d === "sqlserver" || d === "sqlite" ? d : "postgresql";
};
const tableName = (o: Opts) => {
  const t = (o.str("table", "my_table") ?? "my_table").trim();
  if (!/^[A-Za-z_][\w.]*$/.test(t)) throw E("INVALID_TABLE", "The table name may only have letters, numbers, underscores and dots.");
  return t;
};
const sqlRows = (o: Opts) => {
  const { value } = readJson(o);
  const items = Array.isArray(value) ? value : [value];
  if (!items.length) throw E("EMPTY_ARRAY", "The array is empty.");
  if (!items.every(isObj)) throw E("NEED_OBJECT", "Every item must be an object, because each item becomes a row.");
  const t = toTable(items.map((x) => plain(x)));
  return { ...t, flatRows: t.rows };
};
const sqlCreate: Fn = (o) => {
  const { value } = readJson(o);
  const items = Array.isArray(value) ? value : [value];
  if (!items.length || !items.every(isObj))
    throw E("NEED_OBJECT", "This tool needs an object or a list of objects, because each key becomes a column.");
  const c = makeCtx(items as J, o, "Row");
  const d = dialectOf(o);
  const cl = c.m.classes[0];
  const pk = (o.str("primaryKey", "") ?? "").trim();
  if (pk && !cl.fields.some((f) => f.key === pk)) throw E("PRIMARY_KEY", `The primary key "${pk}" is not a key of this JSON.`);
  const cols = cl.fields.map(
    (f) =>
      `${c.ind}${qid(ident(f.key, "snake", "sql", true), d)} ${sqlType(f.type, d, o.int("varchar", 255, 1, 4000) ?? 255)}${f.key === pk ? " PRIMARY KEY" : f.nullable || f.optional ? "" : " NOT NULL"}`,
  );
  const notes = cl.fields.some((f) => f.type.k === "obj" || f.type.k === "arr")
    ? ["Nested objects and lists were stored in one JSON/text column each."]
    : [];
  return out(`CREATE TABLE ${qid(tableName(o), d)} (\n${cols.join(",\n")}\n);\n`, "create-table.sql", { columns: cols.length }, undefined, [
    ...notes,
    "The SQL is only text. It is never run.",
  ]);
};
const sqlInsert: Fn = (o) => {
  const d = dialectOf(o);
  const t = sqlRows(o);
  const cols = t.columns.map((cn) => qid(ident(cn, "snake", "sql", true), d)).join(", ");
  const rows = t.rows.map((r) => `(${t.columns.map((cn) => sqlLit(r[cn], d)).join(", ")})`);
  const per = o.bool("multiRow", true);
  const text = per
    ? `INSERT INTO ${qid(tableName(o), d)} (${cols})\nVALUES\n${rows.map((r) => "  " + r).join(",\n")};\n`
    : rows.map((r) => `INSERT INTO ${qid(tableName(o), d)} (${cols}) VALUES ${r};`).join("\n") + "\n";
  return out(text, "insert.sql", { rows: rows.length }, undefined, ["The SQL is only text. It is never run."]);
};
const sqlUpdate: Fn = (o) => {
  const d = dialectOf(o);
  const t = sqlRows(o);
  const keys = (o.str("keys", "", true) ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  if (!keys.length)
    throw E(
      "KEYS_REQUIRED",
      "Select the key column(s) for the WHERE part. An UPDATE without a condition would change every row, so it is not generated.",
    );
  for (const k of keys) if (!t.columns.includes(k)) throw E("KEYS_REQUIRED", `The key "${k}" is not a column in this JSON.`);
  const setCols = t.columns.filter((cn) => !keys.includes(cn));
  if (!setCols.length) throw E("NOTHING_TO_SET", "There is nothing to update besides the key columns.");
  const stmts = t.rows.map((r) => {
    for (const k of keys)
      if (r[k] === undefined || r[k] === null)
        throw E("KEY_MISSING", `A row has no value for the key "${k}", so its UPDATE would match nothing useful.`);
    return `UPDATE ${qid(tableName(o), d)}\nSET ${setCols.map((cn) => `${qid(ident(cn, "snake", "sql", true), d)} = ${sqlLit(r[cn], d)}`).join(", ")}\nWHERE ${keys.map((k) => `${qid(ident(k, "snake", "sql", true), d)} = ${sqlLit(r[k], d)}`).join(" AND ")};`;
  });
  return out(stmts.join("\n\n") + "\n", "update.sql", { statements: stmts.length }, undefined, ["The SQL is only text. It is never run."]);
};

// ------------------------------------------------------------------------------------------ requests, forms, documents
const mongoDoc: Fn = (o) => {
  const { value } = readJson(o);
  const items = Array.isArray(value) ? value : [value];
  const coll = (o.str("collection", "items") ?? "items").replace(/[^\w.-]/g, "");
  const iso = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:?\d{2})$/;
  const conv = (v: J, d: number): string => {
    const ind = "  ".repeat(d + 1),
      end = "  ".repeat(d);
    if (typeof v === "string" && o.bool("dates", true) && iso.test(v)) return `ISODate(${q(v)})`;
    if (Array.isArray(v)) return v.length ? `[\n${v.map((x) => ind + conv(x, d + 1)).join(",\n")}\n${end}]` : "[]";
    if (isObj(v)) {
      const ks = Object.keys(v);
      return ks.length
        ? `{\n${ks.map((k) => `${ind}${/^[A-Za-z_]\w*$/.test(k) ? k : q(k)}: ${conv(v[k], d + 1)}`).join(",\n")}\n${end}}`
        : "{}";
    }
    return JSON.stringify(v);
  };
  const text =
    items.length === 1 && !Array.isArray(value)
      ? `db.${coll}.insertOne(${conv(items[0], 0)});\n`
      : `db.${coll}.insertMany(${conv(items, 0)});\n`;
  return out(text, "insert.js", { documents: items.length }, undefined, ["This is a mongosh command written as text. It is never run."]);
};
const mockApi: Fn = (o) => {
  const { value } = readJson(o);
  const status = o.int("status", 200, 100, 599) ?? 200;
  const wrap = o.str("envelope", "data") ?? "data";
  const body: J =
    wrap === "none"
      ? value
      : wrap === "paged"
        ? { data: value, page: 1, pageSize: Array.isArray(value) ? value.length : 1, total: Array.isArray(value) ? value.length : 1 }
        : { status: status < 400 ? "success" : "error", data: value };
  const resp = { status, headers: { "Content-Type": "application/json" }, delayMs: o.int("delay", 0, 0, 60000) ?? 0, body };
  return out(dump(resp, indentOf(o)) + "\n", "mock-response.json", { status }, undefined, [
    "This is a description of a response, not a running server. Paste it into the mock tool you use.",
  ]);
};
const curl: Fn = (o) => {
  const { value } = readJson(o);
  const url = (o.str("url", "https://api.example.com/items") ?? "").trim();
  if (!/^https?:\/\/\S+$/i.test(url)) throw E("INVALID_URL", "Enter a web address that starts with http:// or https://.");
  const method = o.str("method", "POST") ?? "POST";
  const hdrs = (o.str("headers", "") ?? "")
    .split("\n")
    .map((s) => s.trim())
    .filter(Boolean);
  for (const h of hdrs) if (!/^[A-Za-z0-9-]+:\s*\S/.test(h)) throw E("INVALID_HEADER", `The header "${h}" should look like Name: value.`);
  const sq = (s: string) => `'${s.replace(/'/g, "'\\''")}'`;
  const parts = [`curl -X ${method} ${sq(url)}`];
  if (!hdrs.some((h) => /^content-type:/i.test(h))) parts.push(`-H ${sq("Content-Type: application/json")}`);
  for (const h of hdrs) parts.push(`-H ${sq(h)}`);
  if (method !== "GET") parts.push(`-d ${sq(dump(value, 2))}`);
  return out(parts.join(" \\\n  ") + "\n", "request.sh", {}, undefined, [
    "The command is only text. It is never run, and secrets in it stay in your browser.",
  ]);
};
const formData: Fn = (o) => {
  const { value } = readJson(o);
  if (!isObj(value)) throw E("NEED_OBJECT", 'This tool requires an object, such as {"name": "Sok"}.');
  const style = o.str("style", "urlencoded") ?? "urlencoded";
  const pairs: [string, string][] = [];
  const go = (v: J, k: string) => {
    if (Array.isArray(v)) v.forEach((x, i) => go(x, `${k}[${typeof x === "object" && x !== null ? i : ""}]`));
    else if (isObj(v)) for (const kk of Object.keys(v)) go(v[kk], k ? `${k}[${kk}]` : kk);
    else pairs.push([k, v === null ? "" : String(v)]);
  };
  go(value, "");
  if (style === "js")
    return out(`const form = new FormData();\n${pairs.map(([k, v]) => `form.append(${q(k)}, ${q(v)});`).join("\n")}\n`, "form-data.js", {
      fields: pairs.length,
    });
  if (style === "multipart") {
    const b = "----ShadowToolsBoundary";
    return out(
      pairs.map(([k, v]) => `--${b}\nContent-Disposition: form-data; name="${k.replace(/"/g, "%22")}"\n\n${v}`).join("\n") + `\n--${b}--\n`,
      "form-data.txt",
      { fields: pairs.length },
    );
  }
  return out(pairs.map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`).join("&") + "\n", "form.txt", {
    fields: pairs.length,
  });
};
const htmlForm: Fn = (o) => {
  const { value } = readJson(o);
  if (!isObj(value)) throw E("NEED_OBJECT", 'This tool requires an object, such as {"name": "Sok"}.');
  const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  const rows = Object.keys(value).map((k) => {
    const v = value[k];
    const id = "f_" + k.replace(/[^\w-]/g, "_");
    const label = `<label for="${id}">${esc(k)}</label>`;
    if (typeof v === "boolean") return `  <div>${label}<input type="checkbox" id="${id}" name="${esc(k)}"${v ? " checked" : ""}></div>`;
    if (typeof v === "number") return `  <div>${label}<input type="number" id="${id}" name="${esc(k)}" value="${v}"></div>`;
    if (typeof v === "string") {
      const type = /^[^@\s]+@[^@\s]+$/.test(v)
        ? "email"
        : /^\d{4}-\d{2}-\d{2}$/.test(v)
          ? "date"
          : /^https?:\/\//.test(v)
            ? "url"
            : /pass/i.test(k)
              ? "password"
              : "text";
      return v.length > 80
        ? `  <div>${label}<textarea id="${id}" name="${esc(k)}">${esc(v)}</textarea></div>`
        : `  <div>${label}<input type="${type}" id="${id}" name="${esc(k)}"${type === "password" ? "" : ` value="${esc(v)}"`}></div>`;
    }
    return `  <div>${label}<textarea id="${id}" name="${esc(k)}">${esc(dump(v, 2))}</textarea></div>`;
  });
  return out(
    `<form method="post" action="${esc((o.str("action", "/submit") ?? "/submit").trim())}">\n${rows.join("\n")}\n  <button type="submit">Submit</button>\n</form>\n`,
    "form.html",
    { fields: rows.length },
  );
};
const schemaToTs: Fn = (o) => {
  const schema = readJson(o, "input", "a JSON Schema").value;
  const decl: string[] = [];
  const names = new Set<string>();
  const un = (base: string) => {
    let n = base.replace(/[^\p{L}\p{N}]+(.)?/gu, (_m, ch: string | undefined) => (ch ? ch.toUpperCase() : ""));
    n = n ? n[0].toUpperCase() + n.slice(1) : "Item";
    let k = n,
      i = 2;
    while (names.has(k)) k = n + i++;
    names.add(k);
    return k;
  };
  const ty = (s: J, hint: string, pad: string): string => {
    if (!isObj(s)) return "any";
    if (typeof s.$ref === "string") return un0(s.$ref);
    if ("const" in s) return JSON.stringify(s.const);
    if (Array.isArray(s.enum)) return (s.enum as J[]).map((x) => JSON.stringify(x)).join(" | ");
    for (const k of ["oneOf", "anyOf"] as const) if (Array.isArray(s[k])) return (s[k] as J[]).map((x) => ty(x, hint, pad)).join(" | ");
    if (Array.isArray(s.allOf)) return (s.allOf as J[]).map((x) => ty(x, hint, pad)).join(" & ");
    const types = Array.isArray(s.type) ? (s.type as string[]) : s.type ? [s.type as string] : s.properties ? ["object"] : ["any"];
    return types
      .map((t) => {
        if (t === "string") return "string";
        if (t === "integer" || t === "number") return "number";
        if (t === "boolean") return "boolean";
        if (t === "null") return "null";
        if (t === "array") return `${wrapU(ty(s.items as J, hint, pad))}[]`;
        if (t === "object") {
          const props = isObj(s.properties) ? s.properties : {};
          const req = new Set(Array.isArray(s.required) ? (s.required as string[]) : []);
          if (!Object.keys(props).length) return "Record<string, any>";
          return `{\n${Object.keys(props)
            .map((k) => `${pad}  ${/^[A-Za-z_$][\w$]*$/.test(k) ? k : q(k)}${req.has(k) ? "" : "?"}: ${ty(props[k], k, pad + "  ")};`)
            .join("\n")}\n${pad}}`;
        }
        return "any";
      })
      .join(" | ");
  };
  const wrapU = (x: string) => (/[|&]/.test(x) ? `(${x})` : x);
  const un0 = (ref: string) => {
    if (!ref.startsWith("#/"))
      throw E("REMOTE_REF", "This schema points to another file or address. Remote references are not loaded for your safety.");
    return un(ref.split("/").pop() ?? "Ref");
  };
  const typed = (o.str("rootName", "") ?? "").trim();
  // "Root" is the box's default, so a schema that names itself wins over it.
  const title =
    isObj(schema) && typeof schema.title === "string"
      ? schema.title.replace(/(?:^|[^\p{L}\p{N}_]+)(\p{L})/gu, (_m, c: string) => c.toUpperCase())
      : "";
  const wanted = typed && typed !== "Root" ? typed : title || "Root";
  const rootName = wanted.replace(/[^\p{L}\p{N}_]/gu, "").replace(/^\p{N}+/u, "") || "Root";
  decl.push(
    `export interface ${rootName} ${ty(schema, rootName, "").replace(/^(?!\{)/, "= ")}`.replace(
      /^export interface (\w+) = /,
      "export type $1 = ",
    ),
  );
  if (isObj(schema) && isObj(schema.$defs))
    for (const k of Object.keys(schema.$defs)) decl.push(`export type ${un(k)} = ${ty(schema.$defs[k], k, "")};`);
  return out(decl.join("\n\n") + "\n", "types.ts", {});
};

// quiet unused
void parseJson;
void readText;
void ({} as Model);
void ({} as Fld);

const jsonToSql: Fn = (o) => {
  const st = o.str("statement", "insert") ?? "insert";
  return st === "create" ? sqlCreate(o) : st === "update" ? sqlUpdate(o) : sqlInsert(o);
};

export const SCHEMA_TOOLS: Record<string, Fn> = {
  "json-to-sql": jsonToSql,
  "json-to-json-schema": toSchema,
  "json-schema-generator": toSchema,
  "json-schema-to-json": fromSchema,
  "json-schema-faker": fromSchema,
  "json-schema-validator": validateSchema,
  "json-schema-editor": schemaEditor,
  "json-schema-viewer": schemaViewer,
  "json-schema-compare": schemaCompare,
  "json-to-zod": zod,
  "json-to-yup": yup,
  "json-to-joi": joi,
  "json-to-graphql": graphql,
  "json-to-protobuf": protobuf,
  "json-to-avro-schema": avro,
  "json-to-mongoose-schema": mongoose,
  "json-to-prisma-schema": prisma,
  "json-to-openapi": openapi,
  "json-to-sql-create-table": sqlCreate,
  "json-to-sql-insert": sqlInsert,
  "json-to-sql-update": sqlUpdate,
  "json-to-mongodb-document": mongoDoc,
  "json-to-mock-api-response": mockApi,
  "json-to-curl": curl,
  "json-to-form-data": formData,
  "json-to-html-form": htmlForm,
  "json-schema-to-typescript": schemaToTs,
};
