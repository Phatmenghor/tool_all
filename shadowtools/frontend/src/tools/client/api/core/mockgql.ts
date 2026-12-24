/* Minimal GraphQL SDL reader and query selection reader for mock data (types, enums, scalars, lists, non-null; no fragments or directives
 * semantics). It never executes anything: the data comes from the seeded generator. */
import { fail } from "./spec";
import { Faker, kindForName, safeKey, type Obj } from "./mockdata";

export interface GqlTypeRef {
  name: string;
  list: boolean;
  nonNull: boolean;
}
export interface GqlField {
  name: string;
  type: GqlTypeRef;
}
export interface GqlSchema {
  types: Map<string, GqlField[]>;
  enums: Map<string, string[]>;
  queryFields: GqlField[];
}

const stripComments = (s: string): string => s.replace(/"""[\s\S]*?"""/g, "").replace(/#[^\n]*/g, "");

function parseTypeRef(raw: string): GqlTypeRef {
  const t = raw.trim();
  const list = t.startsWith("[");
  const inner = list ? t.slice(1, t.lastIndexOf("]")) : t;
  return { name: inner.replace(/[!\s]/g, ""), list, nonNull: t.endsWith("!") };
}

export function parseSdl(sdl: string): GqlSchema {
  const src = stripComments(sdl);
  const types = new Map<string, GqlField[]>();
  const enums = new Map<string, string[]>();
  const re = /\b(type|interface|enum|input)\s+([A-Za-z_]\w*)[^{]*\{([^{}]*)\}/g;
  let m: RegExpExecArray | null;
  let guard = 0;
  while ((m = re.exec(src)) && guard++ < 500) {
    const [, kind, name, bodyRaw] = m;
    if (!safeKey(name)) continue;
    if (kind === "enum") {
      enums.set(
        name,
        bodyRaw.split(/\s+/).filter((x) => /^[A-Za-z_]\w*$/.test(x)),
      );
      continue;
    }
    if (kind === "input") continue;
    const fields: GqlField[] = [];
    // remove argument lists, then read `name: Type`
    const body = bodyRaw.replace(/\([^)]*\)/g, "");
    for (const fm of body.matchAll(/([A-Za-z_]\w*)\s*:\s*(\[[^\]]+\]!?|[A-Za-z_]\w*!?)/g))
      if (safeKey(fm[1])) fields.push({ name: fm[1], type: parseTypeRef(fm[2]) });
    types.set(name, fields);
  }
  const qm = /\bschema\s*\{[^}]*query\s*:\s*([A-Za-z_]\w*)/.exec(src);
  const qName = qm ? qm[1] : "Query";
  const queryFields = types.get(qName);
  if (!queryFields || !queryFields.length)
    return fail("NO_QUERY", ['The SDL has no "type Query { ... }" with fields.', 'SDL មិនមាន "type Query { ... }" ដែលមានវាលទេ។']);
  return { types, enums, queryFields };
}

export interface Selection {
  name: string;
  alias?: string;
  children?: Selection[];
}

/** Parses `{ users { id name } }` (optionally prefixed by `query Name(...)`). Arguments are skipped; fragments are rejected. */
export function parseSelection(query: string): Selection[] {
  const src = stripComments(query).replace(/^\s*(query|mutation|subscription)\b[^{]*/, "");
  let i = src.indexOf("{");
  if (i < 0)
    return fail("BAD_QUERY", [
      "The query needs a selection set in braces, for example { users { id name } }.",
      "query ត្រូវការ selection set ក្នុងដង្កៀប ឧទាហរណ៍ { users { id name } }។",
    ]);
  if (/\.\.\./.test(src))
    return fail("BAD_QUERY", ["Fragments are not supported by the mock; inline the fields.", "mock មិនគាំទ្រ fragment ទេ សូមសរសេរវាលដោយផ្ទាល់។"]);
  let depth = 0;
  const parse = (): Selection[] => {
    const out: Selection[] = [];
    i++; // skip {
    if (++depth > 12) return fail("BAD_QUERY", ["The query is nested too deeply.", "query ជ្រៅពេក។"]);
    while (i < src.length) {
      const ch = src[i];
      if (/[\s,]/.test(ch)) {
        i++;
        continue;
      }
      if (ch === "}") {
        i++;
        depth--;
        return out;
      }
      const m = /^([A-Za-z_]\w*)(?:\s*:\s*([A-Za-z_]\w*))?/.exec(src.slice(i));
      if (!m) return fail("BAD_QUERY", ['Unexpected character "{c}" in the query.', 'តួអក្សរ "{c}" មិនរំពឹងក្នុង query។'], { c: ch });
      i += m[0].length;
      const sel: Selection = m[2] ? { name: m[2], alias: m[1] } : { name: m[1] };
      while (/\s/.test(src[i] ?? "")) i++;
      if (src[i] === "(") {
        let d = 0;
        do {
          if (src[i] === "(") d++;
          if (src[i] === ")") d--;
          i++;
        } while (i < src.length && d > 0);
        while (/\s/.test(src[i] ?? "")) i++;
      }
      if (src[i] === "{") sel.children = parse();
      out.push(sel);
    }
    return fail("BAD_QUERY", ["The query has an unclosed brace.", "query មានដង្កៀបមិនបានបិទ។"]);
  };
  return parse();
}

const SCALARS = new Set(["String", "Int", "Float", "Boolean", "ID"]);

function scalarValue(name: string, field: string, f: Faker): unknown {
  switch (name) {
    case "Int":
      return f.value("int", 0, 1000);
    case "Float":
      return f.value("float", 0, 1000);
    case "Boolean":
      return f.value("bool");
    case "ID":
      return String(f.value("int", 1, 99999));
    case "String": {
      const k = kindForName(field);
      return k ? f.value(k) : f.value("word");
    }
    default:
      return f.value("word"); // custom scalar
  }
}

export function genGql(
  schema: GqlSchema,
  ref: GqlTypeRef,
  field: string,
  sel: Selection[] | undefined,
  f: Faker,
  listLen: number,
  depth = 0,
): unknown {
  const one = (): unknown => {
    if (SCALARS.has(ref.name) || (!schema.types.has(ref.name) && !schema.enums.has(ref.name))) return scalarValue(ref.name, field, f);
    const en = schema.enums.get(ref.name);
    if (en) return en.length ? f.r.pick(en) : null;
    const fields = schema.types.get(ref.name) ?? [];
    const out: Obj = {};
    const wanted: Selection[] =
      sel ?? fields.filter((x) => SCALARS.has(x.type.name) || schema.enums.has(x.type.name)).map((x) => ({ name: x.name }));
    for (const s of wanted) {
      if (s.name === "__typename") {
        out[s.alias ?? s.name] = ref.name;
        continue;
      }
      const fd = fields.find((x) => x.name === s.name);
      if (!fd) return fail("UNKNOWN_FIELD", ['Type {t} has no field "{f}".', 'ប្រភេទ {t} មិនមានវាល "{f}" ទេ។'], { t: ref.name, f: s.name });
      const nested = !SCALARS.has(fd.type.name) && schema.types.has(fd.type.name);
      out[s.alias ?? s.name] =
        depth > 4
          ? null
          : genGql(
              schema,
              fd.type,
              s.name,
              nested
                ? (s.children ??
                    (fd.type &&
                      schema.types
                        .get(fd.type.name)
                        ?.filter((x) => SCALARS.has(x.type.name))
                        .map((x) => ({ name: x.name }))))
                : undefined,
              f,
              listLen,
              depth + 1,
            );
    }
    return out;
  };
  return ref.list ? Array.from({ length: listLen }, one) : one();
}
