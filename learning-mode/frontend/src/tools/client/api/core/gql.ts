/* Shared GraphQL engine helpers: lazy load of graphql-js (so it only loads for GraphQL tools), hostile-input guards, parsing, schema building,
 * and the analysis algorithms (depth, complexity), mock data, sample variables and operation building. */
import type {
  DocumentNode,
  FieldNode,
  FragmentDefinitionNode,
  GraphQLArgument,
  GraphQLInputType,
  GraphQLNamedType,
  GraphQLObjectType,
  GraphQLOutputType,
  GraphQLSchema,
  OperationDefinitionNode,
  SelectionSetNode,
  TypeNode,
} from "graphql";
import { LIMITS, fail, type Pair } from "./spec";
import { hash32, prng } from "./restdesign";

export type G = typeof import("graphql");
let cached: Promise<G> | null = null;
/** graphql-js is imported on first use only. */
export const loadGql = (): Promise<G> => (cached ??= import("graphql"));

/** graphql-js 17 stores defaults in `default` ({ literal } or { value }); older versions used `defaultValue`. */
export const hasDefault = (x: { default?: unknown; defaultValue?: unknown }): boolean =>
  x.default !== undefined || x.defaultValue !== undefined;
export const defaultText = (
  g: G,
  x: { default?: { literal?: import("graphql").ConstValueNode; value?: unknown }; defaultValue?: unknown },
): string => {
  if (x.default?.literal) return g.print(x.default.literal);
  if (x.default && "value" in x.default) return JSON.stringify(x.default.value);
  return JSON.stringify(x.defaultValue);
};

export const GQL_LIMITS = { maxNest: 100, maxTokens: 100_000, maxNodes: 200_000, maxFragments: 5_000, maxMockNodes: 20_000 } as const;
const E_GQL: Pair = ["GraphQL error: {detail}", "កំហុស GraphQL៖ {detail}"];

/** Rejects input whose bracket nesting is deeper than the cap (before the recursive parser sees it); strings and comments are skipped. */
export function assertNesting(src: string): void {
  let depth = 0;
  let max = 0;
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (c === "#") {
      while (i < src.length && src[i] !== "\n" && src[i] !== "\r") i++;
    } else if (c === '"') {
      if (src.startsWith('"""', i)) {
        const e = src.indexOf('"""', i + 3);
        i = e < 0 ? src.length : e + 2;
      } else {
        i++;
        while (i < src.length && src[i] !== '"' && src[i] !== "\n") i += src[i] === "\\" ? 2 : 1;
      }
    } else if (c === "{" || c === "(" || c === "[") {
      depth++;
      if (depth > max) max = depth;
      if (max > GQL_LIMITS.maxNest)
        fail("TOO_DEEP", ["The document nests deeper than {n} levels; refusing to parse it.", "ឯកសារ nested ជ្រៅជាង {n} កម្រិត មិនព្រមញែក។"], {
          n: GQL_LIMITS.maxNest,
        });
    } else if (c === "}" || c === ")" || c === "]") depth = Math.max(0, depth - 1);
  }
}

export function describeError(e: unknown): string {
  const err = e as { message?: string; locations?: readonly { line: number; column: number }[] };
  const loc = err.locations?.[0];
  return `${err.message ?? String(e)}${loc ? ` (line ${loc.line}, column ${loc.column})` : ""}`;
}
export function gqlFail(e: unknown): never {
  if (e instanceof RangeError) return fail("TOO_DEEP", ["The document is too deeply nested.", "ឯកសារ nested ជ្រៅពេក។"]);
  if (e && typeof e === "object" && "code" in e && "message" in e && !("locations" in e) && !("source" in e)) throw e;
  return fail("GRAPHQL_ERROR", E_GQL, { detail: describeError(e) });
}

export function checkText(src: string, name: Pair = ["The input", "ទិន្នន័យ"]): string {
  if (!src.trim()) fail("MISSING_INPUT", ["{what} is empty.", "{what} ទទេ។"], { what: name[0] });
  if (src.length > LIMITS.inputChars) fail("TOO_LARGE", ["The input is larger than the safe limit.", "ទិន្នន័យធំជាងដែនកំណត់សុវត្ថិភាព។"]);
  if (src.includes("\u0000")) fail("INVALID_INPUT", ["Invalid input: {detail}.", "ទិន្នន័យមិនត្រឹមត្រូវ៖ {detail}។"], { detail: "NUL byte" });
  return src;
}

export async function parseDoc(src: string): Promise<{ g: G; doc: DocumentNode }> {
  checkText(src);
  assertNesting(src);
  const g = await loadGql();
  try {
    return { g, doc: g.parse(src, { maxTokens: GQL_LIMITS.maxTokens }) };
  } catch (e) {
    return gqlFail(e);
  }
}
export async function schemaFrom(sdl: string): Promise<{ g: G; schema: GraphQLSchema }> {
  checkText(sdl, ["The schema", "schema"]);
  assertNesting(sdl);
  const g = await loadGql();
  try {
    return { g, schema: g.buildSchema(sdl, { assumeValidSDL: false }) };
  } catch (e) {
    return gqlFail(e);
  }
}
export function parseVars(raw: string | null | undefined): Record<string, unknown> | undefined {
  const t = (raw ?? "").trim();
  if (!t) return undefined;
  let v: unknown;
  try {
    v = JSON.parse(t);
  } catch (e) {
    return fail("INVALID_JSON", ["The variables are not valid JSON: {detail}.", "variables មិនមែនជា JSON ត្រឹមត្រូវទេ៖ {detail}។"], {
      detail: e instanceof Error ? e.message : String(e),
    });
  }
  if (!v || typeof v !== "object" || Array.isArray(v))
    return fail("INVALID_JSON", ["The variables must be a JSON object.", "variables ត្រូវតែជា object JSON។"]);
  if (Object.prototype.hasOwnProperty.call(v, "__proto__"))
    fail("INVALID_JSON", ['The key "__proto__" is not allowed.', 'key "__proto__" មិនត្រូវបានអនុញ្ញាតទេ។']);
  return v as Record<string, unknown>;
}

export function pickOperation(g: G, doc: DocumentNode, name?: string | null): OperationDefinitionNode {
  const ops = doc.definitions.filter((d): d is OperationDefinitionNode => d.kind === g.Kind.OPERATION_DEFINITION);
  if (!ops.length)
    fail("NO_OPERATION", [
      "The document has no operation (query, mutation or subscription).",
      "ឯកសារមិនមាន operation (query, mutation ឬ subscription) ទេ។",
    ]);
  if (name) {
    const o = ops.find((x) => x.name?.value === name);
    if (!o)
      fail("NO_OPERATION", ['No operation named "{n}" (found: {found}).', 'គ្មាន operation ឈ្មោះ "{n}" ទេ (រកឃើញ៖ {found})។'], {
        n: name.slice(0, 40),
        found: ops.map((x) => x.name?.value ?? "(anonymous)").join(", "),
      });
    return o;
  }
  return ops[0];
}
export const fragmentsOf = (g: G, doc: DocumentNode): Map<string, FragmentDefinitionNode> => {
  const m = new Map<string, FragmentDefinitionNode>();
  for (const d of doc.definitions) if (d.kind === g.Kind.FRAGMENT_DEFINITION) m.set(d.name.value, d);
  if (m.size > GQL_LIMITS.maxFragments)
    fail("TOO_LARGE", ["More than {n} fragments.", "fragment លើស {n}។"], { n: GQL_LIMITS.maxFragments });
  return m;
};

/* ---------------------------------------------------------------- depth */

export interface DepthResult {
  depth: number;
  path: string[];
  cycles: string[];
  fields: number;
}
/** Depth of an operation: a leaf field at the top is depth 1; inline fragments and fragment spreads add no depth; fragments are expanded (memoised) with a cycle guard. */
export function operationDepth(g: G, doc: DocumentNode, op: OperationDefinitionNode, countTypename = true): DepthResult {
  const frags = fragmentsOf(g, doc);
  const memo = new Map<string, { depth: number; path: string[] }>();
  const visiting = new Set<string>();
  const cycles: string[] = [];
  let fields = 0;
  const walk = (set: SelectionSetNode | undefined): { depth: number; path: string[] } => {
    let best = { depth: 0, path: [] as string[] };
    if (!set) return best;
    for (const s of set.selections) {
      let r: { depth: number; path: string[] };
      if (s.kind === g.Kind.FIELD) {
        fields++;
        if (fields > GQL_LIMITS.maxNodes)
          fail("TOO_LARGE", ["The operation has more than {n} fields.", "operation មានវាលលើស {n}។"], { n: GQL_LIMITS.maxNodes });
        if (!countTypename && s.name.value === "__typename") continue;
        const inner = walk(s.selectionSet);
        r = { depth: 1 + inner.depth, path: [s.alias ? `${s.alias.value}:${s.name.value}` : s.name.value, ...inner.path] };
      } else if (s.kind === g.Kind.INLINE_FRAGMENT) r = walk(s.selectionSet);
      else {
        const n = s.name.value;
        const hit = memo.get(n);
        if (hit) r = hit;
        else if (visiting.has(n)) {
          if (!cycles.includes(n)) cycles.push(n);
          continue;
        } else {
          const def = frags.get(n);
          if (!def) continue;
          visiting.add(n);
          r = walk(def.selectionSet);
          visiting.delete(n);
          memo.set(n, r);
        }
      }
      if (r.depth > best.depth) best = r;
    }
    return best;
  };
  try {
    const r = walk(op.selectionSet);
    return { ...r, cycles, fields };
  } catch (e) {
    if (e instanceof RangeError)
      return fail("TOO_DEEP", [
        "The operation (with its fragments) is too deeply nested to analyse.",
        "operation (ជាមួយ fragment) nested ជ្រៅពេកមិនអាចវិភាគបាន។",
      ]);
    throw e;
  }
}

/* ---------------------------------------------------------------- complexity */

export interface CostConfig {
  scalarCost: number;
  objectCost: number;
  defaultListSize: number;
  maxListSize: number;
  overrides: Record<string, number>;
  variables?: Record<string, unknown>;
}
export interface CostResult {
  cost: number;
  fields: number;
  aliases: number;
  top: { path: string; cost: number }[];
  cycles: string[];
  overflow: boolean;
}
const LIMIT_ARGS = ["first", "last", "limit", "pageSize", "take", "count", "perPage", "per_page", "size"];

const unwrapNamed = (g: G, t: GraphQLOutputType | undefined): GraphQLNamedType | undefined => (t ? g.getNamedType(t) : undefined);
const isListOutput = (g: G, t: GraphQLOutputType | undefined): boolean => {
  let cur: unknown = t;
  while (cur && (g.isNonNullType(cur as never) || g.isListType(cur as never))) {
    if (g.isListType(cur as never)) return true;
    cur = (cur as { ofType: unknown }).ofType;
  }
  return false;
};

/** Cost model: cost(field) = (leaf ? scalarCost : objectCost) + multiplier(field) * cost(children). The multiplier is the integer first/last/limit argument
 *  (literal or variable), else defaultListSize for list-returning fields (schema known) or 1. Fragment cost is memoised (it does not depend on the parent multiplier). */
export function operationCost(
  g: G,
  doc: DocumentNode,
  op: OperationDefinitionNode,
  schema: GraphQLSchema | undefined,
  cfg: CostConfig,
): CostResult {
  const frags = fragmentsOf(g, doc);
  const memo = new Map<string, number>();
  const visiting = new Set<string>();
  const cycles: string[] = [];
  const contributors: { path: string; cost: number }[] = [];
  let fields = 0;
  let aliases = 0;
  const rootType = schema
    ? op.operation === "mutation"
      ? schema.getMutationType()
      : op.operation === "subscription"
        ? schema.getSubscriptionType()
        : schema.getQueryType()
    : undefined;
  const varDefaults = new Map<string, unknown>();
  for (const v of op.variableDefinitions ?? [])
    if (v.defaultValue) varDefaults.set(v.variable.name.value, g.valueFromASTUntyped(v.defaultValue));
  const intArg = (f: FieldNode): number | undefined => {
    for (const a of f.arguments ?? []) {
      if (!LIMIT_ARGS.includes(a.name.value)) continue;
      let v: unknown;
      if (a.value.kind === g.Kind.VARIABLE) v = cfg.variables?.[a.value.name.value] ?? varDefaults.get(a.value.name.value);
      else v = g.valueFromASTUntyped(a.value);
      if (typeof v === "number" && Number.isFinite(v) && v >= 0) return Math.min(Math.floor(v), cfg.maxListSize);
    }
    return undefined;
  };
  const walk = (set: SelectionSetNode | undefined, parent: GraphQLNamedType | undefined, path: string): number => {
    if (!set) return 0;
    let total = 0;
    for (const s of set.selections) {
      if (s.kind === g.Kind.FIELD) {
        fields++;
        if (s.alias) aliases++;
        if (fields > GQL_LIMITS.maxNodes)
          fail(
            "TOO_LARGE",
            ["The operation has more than {n} fields (alias or fragment bomb?).", "operation មានវាលលើស {n} (alias ឬ fragment bomb?)។"],
            { n: GQL_LIMITS.maxNodes },
          );
        const name = s.name.value;
        const fdef = parent && (g.isObjectType(parent) || g.isInterfaceType(parent)) ? parent.getFields()[name] : undefined;
        const outType = fdef?.type;
        const named = unwrapNamed(g, outType);
        const hasSel = !!s.selectionSet;
        const key = parent ? `${parent.name}.${name}` : name;
        const base = cfg.overrides[key] ?? (hasSel ? cfg.objectCost : cfg.scalarCost);
        const explicit = intArg(s);
        const listy = outType ? isListOutput(g, outType) : false;
        const mult = hasSel ? (explicit ?? (listy ? cfg.defaultListSize : 1)) : 1;
        const here = `${path}/${s.alias ? s.alias.value : name}`;
        const inner = hasSel ? walk(s.selectionSet, named, here) : 0;
        const c = base + mult * inner;
        total += c;
        if (path.split("/").length <= 2) contributors.push({ path: here, cost: c });
      } else if (s.kind === g.Kind.INLINE_FRAGMENT) {
        const tc = s.typeCondition ? schema?.getType(s.typeCondition.name.value) : parent;
        total += walk(s.selectionSet, tc ?? parent, path);
      } else {
        const n = s.name.value;
        const hit = memo.get(n);
        if (hit !== undefined) total += hit;
        else if (visiting.has(n)) {
          if (!cycles.includes(n)) cycles.push(n);
        } else {
          const def = frags.get(n);
          if (!def) continue;
          visiting.add(n);
          const c = walk(def.selectionSet, schema?.getType(def.typeCondition.name.value) ?? parent, path);
          visiting.delete(n);
          memo.set(n, c);
          total += c;
        }
      }
    }
    return total;
  };
  let cost: number;
  try {
    cost = walk(op.selectionSet, rootType ?? undefined, "");
  } catch (e) {
    if (e instanceof RangeError)
      return fail("TOO_DEEP", [
        "The operation (with its fragments) is too deeply nested to analyse.",
        "operation (ជាមួយ fragment) nested ជ្រៅពេកមិនអាចវិភាគបាន។",
      ]);
    throw e;
  }
  const overflow = !Number.isFinite(cost);
  contributors.sort((a, b) => b.cost - a.cost);
  return { cost, fields, aliases, top: contributors.slice(0, 5), cycles, overflow };
}

/* ---------------------------------------------------------------- sample values */

const WORDS = ["alpha", "bravo", "charlie", "delta", "echo", "foxtrot"];
export function sampleScalar(name: string, fieldName: string, rnd: () => number, index: number): unknown {
  const n = fieldName.toLowerCase();
  switch (name) {
    case "Int":
      return /(age)/.test(n) ? 20 + index : /(count|total|qty|quantity)/.test(n) ? index + 1 : Math.floor(rnd() * 100) + 1;
    case "Float":
      return Math.round(rnd() * 10000) / 100;
    case "Boolean":
      return index % 2 === 0;
    case "ID":
      return `id_${index + 1}`;
    case "String":
      if (/email/.test(n)) return `user${index + 1}@example.com`;
      if (/url|uri|link|website/.test(n)) return `https://example.com/${n || "item"}/${index + 1}`;
      if (/name/.test(n)) return ["Sokha", "Dara", "Vanna", "Sophea"][index % 4];
      if (/title/.test(n)) return `Title ${index + 1}`;
      return `${WORDS[Math.floor(rnd() * WORDS.length)]}_${index + 1}`;
    default:
      if (/date|time|at$/i.test(name) || /date|time|at$/i.test(n)) return `2026-01-${String((index % 27) + 1).padStart(2, "0")}T09:30:00Z`;
      if (/json|object|map/i.test(name)) return {};
      if (/url|uri/i.test(name)) return `https://example.com/${index + 1}`;
      if (/decimal|bigint|long/i.test(name)) return String(index + 1);
      return `${name.toLowerCase()}_${index + 1}`;
  }
}

export function sampleInput(
  g: G,
  t: GraphQLInputType,
  name: string,
  rnd: () => number,
  index: number,
  depth = 0,
  includeOptional = false,
): unknown {
  if (g.isNonNullType(t)) return sampleInput(g, t.ofType as GraphQLInputType, name, rnd, index, depth, includeOptional);
  if (g.isListType(t)) return [sampleInput(g, t.ofType as GraphQLInputType, name, rnd, index, depth, includeOptional)];
  if (g.isEnumType(t)) return t.getValues()[index % Math.max(1, t.getValues().length)]?.name ?? null;
  if (g.isScalarType(t)) return sampleScalar(t.name, name, rnd, index);
  if (g.isInputObjectType(t)) {
    const o: Record<string, unknown> = {};
    if (depth > 4) return o;
    for (const f of Object.values(t.getFields())) {
      const required = g.isNonNullType(f.type) && !hasDefault(f);
      if (required || includeOptional) o[f.name] = sampleInput(g, f.type, f.name, rnd, index, depth + 1, includeOptional);
    }
    return o;
  }
  return null;
}

/** Variable values for a document's variable definitions (schema resolves input types and enums; without it only built-in scalars are known). */
export function sampleVariables(
  g: G,
  op: OperationDefinitionNode,
  schema: GraphQLSchema | undefined,
  seed: number,
  includeOptional: boolean,
  useDefaults: boolean,
): { vars: Record<string, unknown>; warnings: string[] } {
  const rnd = prng(seed);
  const vars: Record<string, unknown> = {};
  const warnings: string[] = [];
  const base = schema ?? g.buildSchema("type Query { _: Int }");
  (op.variableDefinitions ?? []).forEach((v, i) => {
    const name = v.variable.name.value;
    if (name === "__proto__") return;
    const isReq = v.type.kind === g.Kind.NON_NULL_TYPE && !v.defaultValue;
    if (!isReq && !includeOptional && v.defaultValue && useDefaults) return;
    if (!isReq && !includeOptional && !v.defaultValue) {
      /* optional variables are still useful in a sample */
    }
    const t = g.typeFromAST(base, v.type as TypeNode) as GraphQLInputType | undefined;
    if (!t) {
      warnings.push(`Variable $${name}: type "${namedOf(g, v.type)}" is not known (provide the schema); set to null.`);
      vars[name] = null;
      return;
    }
    vars[name] =
      v.defaultValue && useDefaults ? g.valueFromASTUntyped(v.defaultValue) : sampleInput(g, t, name, rnd, i, 0, includeOptional);
  });
  return { vars, warnings };
}
export const namedOf = (g: G, t: TypeNode): string => (t.kind === g.Kind.NAMED_TYPE ? t.name.value : namedOf(g, t.type));
export const typeToString = (g: G, t: TypeNode): string =>
  t.kind === g.Kind.NAMED_TYPE
    ? t.name.value
    : t.kind === g.Kind.LIST_TYPE
      ? `[${typeToString(g, t.type)}]`
      : `${typeToString(g, t.type)}!`;

/* ---------------------------------------------------------------- operation building */

export interface BuildOptions {
  field: string;
  select: string[];
  autoDepth: number;
  allArgs: boolean;
  opName: string;
  typename: boolean;
}
const hasRequiredArg = (g: G, args: readonly GraphQLArgument[]): boolean => args.some((a) => g.isNonNullType(a.type) && !hasDefault(a));

function autoSelect(g: G, t: GraphQLNamedType, depth: number, typename: boolean, seen: Set<string>): string {
  if (g.isScalarType(t) || g.isEnumType(t)) return "";
  if (g.isUnionType(t)) {
    const inner = t
      .getTypes()
      .map((m) => `... on ${m.name} ${autoSelect(g, m, depth, false, seen)}`)
      .join(" ");
    return `{ __typename ${inner} }`;
  }
  if (!g.isObjectType(t) && !g.isInterfaceType(t)) return "";
  const parts: string[] = [];
  if (typename) parts.push("__typename");
  for (const f of Object.values(t.getFields())) {
    if (hasRequiredArg(g, f.args)) continue;
    const named = g.getNamedType(f.type);
    if (g.isScalarType(named) || g.isEnumType(named)) parts.push(f.name);
    else if (depth > 1 && !seen.has(named.name)) {
      const s = autoSelect(g, named, depth - 1, false, new Set([...seen, t.name]));
      if (s) parts.push(`${f.name} ${s}`);
    }
  }
  if (!parts.length) parts.push("__typename");
  return `{ ${parts.join(" ")} }`;
}

interface Trie {
  [k: string]: Trie;
}
const addPath = (root: Trie, p: string[]) => {
  let cur = root;
  for (const seg of p) cur = cur[seg] ??= Object.create(null) as Trie;
};
function selFromTrie(g: G, t: GraphQLNamedType, trie: Trie, typename: boolean, issues: string[], path: string): string {
  const keys = Object.keys(trie);
  if (!keys.length) return autoSelect(g, t, 1, typename, new Set());
  if (!g.isObjectType(t) && !g.isInterfaceType(t)) return "";
  const parts: string[] = typename ? ["__typename"] : [];
  for (const k of keys) {
    const f = t.getFields()[k];
    if (!f) {
      issues.push(`${path}${k}: no such field on ${t.name} (fields: ${Object.keys(t.getFields()).slice(0, 12).join(", ")})`);
      continue;
    }
    const named = g.getNamedType(f.type);
    if (hasRequiredArg(g, f.args)) issues.push(`${path}${k} has required arguments; they are not supplied in nested selections.`);
    if (g.isScalarType(named) || g.isEnumType(named)) parts.push(k);
    else parts.push(`${k} ${selFromTrie(g, named, trie[k], false, issues, `${path}${k}.`)}`);
  }
  return `{ ${parts.join(" ")} }`;
}

/** Builds `query Name($a: T!) { field(a: $a) { ...selection } }` for a root field plus sample variables. */
export function buildOperation(
  g: G,
  schema: GraphQLSchema,
  kind: "query" | "mutation" | "subscription",
  o: BuildOptions,
  seed: number,
): { text: string; vars: Record<string, unknown>; issues: string[] } {
  const root =
    kind === "mutation" ? schema.getMutationType() : kind === "subscription" ? schema.getSubscriptionType() : schema.getQueryType();
  if (!root) fail("NO_ROOT", ["The schema has no {k} root type.", "schema មិនមានប្រភេទ root {k} ទេ។"], { k: kind });
  const fields = (root as GraphQLObjectType).getFields();
  const name = o.field || Object.keys(fields)[0];
  const f = fields[name];
  if (!f)
    fail("NO_FIELD", ['The {k} type has no field "{f}". Available: {list}.', 'ប្រភេទ {k} មិនមានវាល "{f}" ទេ។ មាន៖ {list}។'], {
      k: kind,
      f: name.slice(0, 40),
      list: Object.keys(fields).slice(0, 20).join(", "),
    });
  const issues: string[] = [];
  const args = f.args.filter((a) => o.allArgs || (g.isNonNullType(a.type) && !hasDefault(a)));
  const trie: Trie = Object.create(null) as Trie;
  for (const p of o.select) addPath(trie, p.split(".").filter(Boolean));
  const named = g.getNamedType(f.type);
  let sel = "";
  if (!g.isScalarType(named) && !g.isEnumType(named)) {
    sel = Object.keys(trie).length
      ? selFromTrie(g, named, trie, o.typename, issues, "")
      : autoSelect(g, named, o.autoDepth, o.typename, new Set());
  }
  const varDefs = args.map((a) => `$${a.name}: ${String(a.type)}`).join(", ");
  const callArgs = args.map((a) => `${a.name}: $${a.name}`).join(", ");
  const opName =
    o.opName ||
    `${name[0].toUpperCase()}${name.slice(1)}${kind === "mutation" ? "Mutation" : kind === "subscription" ? "Subscription" : "Query"}`;
  const text = `${kind} ${opName}${varDefs ? `(${varDefs})` : ""} {\n  ${name}${callArgs ? `(${callArgs})` : ""}${sel ? " " + sel : ""}\n}`;
  const rnd = prng(seed);
  const vars: Record<string, unknown> = {};
  args.forEach((a, i) => (vars[a.name] = sampleInput(g, a.type, a.name, rnd, i, 0, false)));
  return { text, vars, issues };
}

/* ---------------------------------------------------------------- mock data */

export interface MockOptions {
  seed: number;
  listSize: number;
  operationName?: string | null;
}
/** Deterministic response data for an operation against a schema (no resolvers, no randomness beyond the seed). */
export function mockOperation(g: G, schema: GraphQLSchema, doc: DocumentNode, o: MockOptions): { data: unknown; nodes: number } {
  const op = pickOperation(g, doc, o.operationName);
  const frags = fragmentsOf(g, doc);
  const root =
    op.operation === "mutation"
      ? schema.getMutationType()
      : op.operation === "subscription"
        ? schema.getSubscriptionType()
        : schema.getQueryType();
  if (!root) fail("NO_ROOT", ["The schema has no {k} root type.", "schema មិនមានប្រភេទ root {k} ទេ។"], { k: op.operation });
  let nodes = 0;
  const bump = () => {
    if (++nodes > GQL_LIMITS.maxMockNodes)
      fail(
        "TOO_LARGE",
        ["The mock response would exceed {n} values; lower the list size or the query.", "ចម្លើយ mock នឹងលើស {n} តម្លៃ សូមបន្ថយទំហំបញ្ជី ឬ query។"],
        { n: GQL_LIMITS.maxMockNodes },
      );
  };
  const concrete = (t: GraphQLNamedType, idx: number): GraphQLObjectType | undefined => {
    if (g.isObjectType(t)) return t;
    if (g.isAbstractType(t)) {
      const ps = schema.getPossibleTypes(t);
      return ps[idx % Math.max(1, ps.length)];
    }
    return undefined;
  };
  const collect = (set: SelectionSetNode, type: GraphQLObjectType, into: FieldNode[], visiting: Set<string>) => {
    for (const s of set.selections) {
      if (s.kind === g.Kind.FIELD) into.push(s);
      else if (s.kind === g.Kind.INLINE_FRAGMENT) {
        const tc = s.typeCondition ? schema.getType(s.typeCondition.name.value) : type;
        if (!tc || tc === type || (g.isAbstractType(tc) && schema.isSubType(tc, type))) collect(s.selectionSet, type, into, visiting);
      } else if (!visiting.has(s.name.value)) {
        const def = frags.get(s.name.value);
        if (!def) continue;
        const tc = schema.getType(def.typeCondition.name.value);
        if (!tc || tc === type || (g.isAbstractType(tc) && schema.isSubType(tc, type)))
          collect(def.selectionSet, type, into, new Set([...visiting, s.name.value]));
      }
    }
  };
  const valueOf = (t: GraphQLOutputType, f: FieldNode, idx: number, rnd: () => number, depth: number): unknown => {
    bump();
    if (depth > GQL_LIMITS.maxNest) fail("TOO_DEEP", ["The operation is too deeply nested.", "operation nested ជ្រៅពេក។"]);
    if (g.isNonNullType(t)) return valueOf(t.ofType, f, idx, rnd, depth);
    if (g.isListType(t)) {
      let n = o.listSize;
      for (const a of f.arguments ?? [])
        if (LIMIT_ARGS.includes(a.name.value) && a.value.kind === g.Kind.INT) n = Math.min(n, Math.max(0, Number(a.value.value)));
      return Array.from({ length: n }, (_, i) => valueOf(t.ofType, f, i, rnd, depth));
    }
    if (g.isScalarType(t)) return sampleScalar(t.name, f.name.value, rnd, idx);
    if (g.isEnumType(t)) return t.getValues()[idx % Math.max(1, t.getValues().length)]?.name ?? null;
    const c = concrete(t, idx);
    if (!c || !f.selectionSet) return null;
    return objectOf(c, f.selectionSet, idx, rnd, depth + 1);
  };
  const objectOf = (
    type: GraphQLObjectType,
    set: SelectionSetNode,
    idx: number,
    rnd: () => number,
    depth: number,
  ): Record<string, unknown> => {
    const fields: FieldNode[] = [];
    collect(set, type, fields, new Set());
    const res: Record<string, unknown> = {};
    for (const f of fields) {
      const key = f.alias?.value ?? f.name.value;
      if (key === "__proto__") continue;
      if (f.name.value === "__typename") {
        res[key] = type.name;
        continue;
      }
      const def = type.getFields()[f.name.value];
      if (!def) continue;
      res[key] = valueOf(def.type, f, idx, rnd, depth);
    }
    return res;
  };
  const rnd = prng(o.seed ^ hash32(op.name?.value ?? ""));
  return { data: objectOf(root, op.selectionSet, 0, rnd, 1), nodes };
}
