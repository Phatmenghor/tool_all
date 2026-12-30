/* Generates JSON values that satisfy a practical subset of JSON Schema (types, enums, formats, bounds, patterns, objects, arrays, oneOf/anyOf/allOf). */
import { regexGenerator } from "./regexgen";
import type { Rng } from "./rng";
import { fail } from "./spec";
import * as B from "./banks";

type Schema = Record<string, unknown>;
const isObj = (v: unknown): v is Schema => typeof v === "object" && v !== null && !Array.isArray(v);

function format(f: string, r: Rng): string {
  const hex = (n: number) => r.chars(n, "0123456789abcdef");
  const d = new Date(Date.UTC(2026, 0, 1) + r.int(-365, 365) * 86400000);
  switch (f) {
    case "email":
      return `${r.pick(B.WORDS)}${r.int(1, 99)}@example.com`;
    case "uuid":
      return `${hex(8)}-${hex(4)}-4${hex(3)}-${r.pick(["8", "9", "a", "b"])}${hex(3)}-${hex(12)}`;
    case "date":
      return d.toISOString().slice(0, 10);
    case "date-time":
      return d.toISOString().replace(".000Z", "Z");
    case "time":
      return d.toISOString().slice(11, 19);
    case "uri":
    case "url":
      return `https://example.com/${r.pick(B.WORDS)}`;
    case "hostname":
      return `${r.pick(B.WORDS)}.example.com`;
    case "ipv4":
      return `192.0.2.${r.int(1, 254)}`;
    case "ipv6":
      return `2001:db8::${r.int(1, 9999).toString(16)}`;
    default:
      return r.pick(B.WORDS);
  }
}

export function fromSchema(schema: unknown, r: Rng, depth = 0): unknown {
  if (schema === true || schema === undefined) return r.pick(B.WORDS);
  if (!isObj(schema)) fail("invalidSchema", { detail: "schema must be an object" });
  if (depth > 12) return null;
  if ("$ref" in schema) fail("invalidSchema", { detail: "$ref is not supported" });
  if ("const" in schema) return schema.const;
  if (Array.isArray(schema.enum) && schema.enum.length) return r.pick(schema.enum);
  for (const key of ["oneOf", "anyOf"] as const) {
    const alts = schema[key];
    if (Array.isArray(alts) && alts.length) return fromSchema(r.pick(alts), r, depth + 1);
  }
  if (Array.isArray(schema.allOf)) {
    const merged: Schema = { ...schema };
    delete merged.allOf;
    for (const part of schema.allOf)
      if (isObj(part)) Object.assign(merged, part, { properties: { ...(merged.properties as Schema), ...(part.properties as Schema) } });
    return fromSchema(merged, r, depth + 1);
  }
  let type = schema.type;
  if (Array.isArray(type)) type = type.find((t) => t !== "null") ?? "null";
  if (!type) type = schema.properties ? "object" : schema.items ? "array" : "string";
  switch (type) {
    case "string": {
      if (typeof schema.pattern === "string") return regexGenerator(schema.pattern)(r);
      if (typeof schema.format === "string") return format(schema.format, r);
      const min = typeof schema.minLength === "number" ? schema.minLength : 3;
      const max = typeof schema.maxLength === "number" ? schema.maxLength : Math.max(min, 12);
      return r.chars(r.int(min, Math.max(min, max)), "abcdefghijklmnopqrstuvwxyz");
    }
    case "integer":
    case "number": {
      const lo =
        typeof schema.minimum === "number" ? schema.minimum : typeof schema.exclusiveMinimum === "number" ? schema.exclusiveMinimum + 1 : 0;
      const hi =
        typeof schema.maximum === "number"
          ? schema.maximum
          : typeof schema.exclusiveMaximum === "number"
            ? schema.exclusiveMaximum - 1
            : lo + 1000;
      if (type === "integer") {
        const v = r.int(Math.ceil(lo), Math.floor(hi));
        return typeof schema.multipleOf === "number" && schema.multipleOf > 0
          ? Math.max(Math.ceil(lo / schema.multipleOf), Math.floor(v / schema.multipleOf)) * schema.multipleOf
          : v;
      }
      return +r.float(lo, hi).toFixed(2);
    }
    case "boolean":
      return r.bool();
    case "null":
      return null;
    case "array": {
      const min = typeof schema.minItems === "number" ? schema.minItems : 1;
      const max = typeof schema.maxItems === "number" ? schema.maxItems : Math.max(min, 3);
      return Array.from({ length: r.int(min, Math.max(min, max)) }, () => fromSchema(schema.items ?? { type: "string" }, r, depth + 1));
    }
    case "object": {
      const props = isObj(schema.properties) ? schema.properties : {};
      const required = new Set(Array.isArray(schema.required) ? (schema.required as string[]) : []);
      const out: Record<string, unknown> = {};
      for (const [k, sub] of Object.entries(props)) if (required.has(k) || r.bool(0.8)) out[k] = fromSchema(sub, r, depth + 1);
      return out;
    }
    default:
      fail("invalidSchema", { detail: `type ${String(type)}` });
  }
}

/** Minimal XSD reader: <xs:element name type> lists (and nested complexType/sequence) to a JSON-schema-like object. */
export function schemaFromXsd(xsd: string): Schema {
  const toType = (t: string | undefined): Schema => {
    const x = (t ?? "string").replace(/^[a-z]+:/i, "").toLowerCase();
    if (["int", "integer", "long", "short", "byte", "positiveinteger", "nonnegativeinteger"].includes(x))
      return { type: "integer", minimum: 0, maximum: 1000 };
    if (["decimal", "float", "double"].includes(x)) return { type: "number", minimum: 0, maximum: 1000 };
    if (x === "boolean") return { type: "boolean" };
    if (x === "date") return { type: "string", format: "date" };
    if (x === "datetime") return { type: "string", format: "date-time" };
    return { type: "string" };
  };
  const re = /<(?:xs|xsd):element\b([^>]*?)(\/?)>/g;
  const props: Record<string, Schema> = {};
  let m: RegExpExecArray | null;
  let root = "root";
  let first = true;
  while ((m = re.exec(xsd))) {
    const name = /name="([^"]+)"/.exec(m[1])?.[1];
    const type = /type="([^"]+)"/.exec(m[1])?.[1];
    if (!name) continue;
    if (first) {
      first = false;
      root = name;
      if (!type) continue;
    }
    props[name] = toType(type);
  }
  if (first) fail("invalidSchema", { detail: "no <xs:element> found" });
  return { type: "object", properties: props, required: Object.keys(props), "x-root": root };
}
