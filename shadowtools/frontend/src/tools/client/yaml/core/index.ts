/* Bounded YAML document parsing, serialization and data projection. */
import { Composer, CST, Document, isAlias, isCollection, isNode, isPair, isScalar, LineCounter, Parser, visit } from "yaml";
import type { Node } from "yaml";
import { runtimeT } from "@/i18n/runtime";
import { ClientToolError } from "../../shared/report";
import { nodeFingerprint } from "./keys";

export type YamlVersion = "1.1" | "1.2";
export type ParseYamlOptions = { version?: YamlVersion; uniqueKeys?: boolean };
export const YAML_LIMITS = {
  characters: 200_000,
  nodes: 20_000,
  depth: 64,
  documents: 64,
  collection: 2_000,
  aliases: 100,
  expanded: 50_000,
  expandedCharacters: 1_000_000,
  milliseconds: 750,
};

export function yamlError(key: string, vars?: Record<string, string | number>): never {
  throw new ClientToolError("INVALID_YAML", runtimeT(`yamlTools.core.${key}`, vars));
}

function checkedTokens(source: string, lines: LineCounter, deadline: number): CST.Token[] {
  const tokens: CST.Token[] = [];
  let documents = 0;
  let count = 0;
  for (const token of new Parser(lines.addNewLine).parse(source)) {
    if (performance.now() > deadline) yamlError("time");
    tokens.push(token);
    if (token.type !== "document") continue;
    if (++documents > YAML_LIMITS.documents) yamlError("documents", { limit: YAML_LIMITS.documents });
    const stack: [CST.Token | undefined | null, number][] = [[token.value, 1]];
    while (stack.length) {
      const [item, depth] = stack.pop()!;
      if (!item) continue;
      if (++count > YAML_LIMITS.nodes) yamlError("nodes", { limit: YAML_LIMITS.nodes });
      if (depth > YAML_LIMITS.depth) yamlError("depth", { limit: YAML_LIMITS.depth });
      if (CST.isCollection(item)) {
        if (item.items.length > YAML_LIMITS.collection) yamlError("collection", { limit: YAML_LIMITS.collection });
        for (const child of item.items) stack.push([child.key, depth + 1], [child.value, depth + 1]);
      }
    }
  }
  return tokens;
}

/** Parse without registering custom constructors or resolving aliases. */
export function parseYaml(source: string, options: ParseYamlOptions = {}): Document[] {
  if (source.length > YAML_LIMITS.characters) yamlError("size", { limit: YAML_LIMITS.characters });
  const deadline = performance.now() + YAML_LIMITS.milliseconds;
  const lines = new LineCounter();
  const tokens = checkedTokens(source, lines, deadline);
  const composer = new Composer({
    version: options.version ?? "1.2",
    uniqueKeys: false,
    intAsBigInt: true,
    prettyErrors: false,
    lineCounter: lines,
  });
  const documents = Array.from(composer.compose(tokens, true, source.length));
  if (performance.now() > deadline) yamlError("time");
  for (const doc of documents) {
    const error = doc.errors[0];
    if (error) {
      const { line, col } = lines.linePos(error.pos[0]);
      yamlError("parse", { line, column: col, message: error.message });
    }
  }
  if (options.uniqueKeys !== false) {
    for (const doc of documents)
      visit(doc, {
        Map: (_key, map) => {
          const keys = new Set<string>();
          for (const { key } of map.items) {
            if (isScalar(key) && typeof key.value === "symbol") continue;
            const fingerprint = nodeFingerprint(key);
            if (keys.has(fingerprint)) {
              const { line, col } = lines.linePos(isNode(key) ? (key.range?.[0] ?? 0) : 0);
              yamlError("parse", { line, column: col, message: runtimeT("yamlTools.core.duplicateKey") });
            }
            keys.add(fingerprint);
          }
        },
      });
  }
  if (performance.now() > deadline) yamlError("time");
  return documents;
}

export type AliasIssue = { anchor: string; kind: "unresolved" | "cycle" | "budget"; offset: number };
type Cost = { nodes: number; characters: number; depth: number };
const emptyCost: Cost = { nodes: 0, characters: 0, depth: 0 };

/** Calculate expansion costs without allocating expanded values. */
export function inspectAliases(doc: Document) {
  const anchors = new Map<string, Cost | undefined>();
  const issues: AliasIssue[] = [];
  let aliases = 0;
  function count(item: unknown): Cost {
    if (isAlias(item)) {
      aliases++;
      const prior = anchors.get(item.source);
      const offset = item.range?.[0] ?? 0;
      if (!prior) issues.push({ anchor: item.source, kind: anchors.has(item.source) ? "cycle" : "unresolved", offset });
      return prior ?? emptyCost;
    }
    if (isPair(item)) return combine(count(item.key), count(item.value));
    if (!isNode(item)) return emptyCost;
    const anchor = "anchor" in item ? item.anchor : undefined;
    if (anchor) anchors.set(anchor, undefined);
    const children = isCollection(item) ? item.items.reduce<Cost>((total, child) => combine(total, count(child)), emptyCost) : emptyCost;
    const cost = {
      nodes: children.nodes + 1,
      characters: children.characters + ("value" in item && typeof item.value === "string" ? item.value.length : 0),
      depth: children.depth + 1,
    };
    if (anchor) anchors.set(anchor, cost);
    return cost;
  }
  function combine(left: Cost, right: Cost): Cost {
    return {
      nodes: Math.min(YAML_LIMITS.expanded + 1, left.nodes + right.nodes),
      characters: Math.min(YAML_LIMITS.expandedCharacters + 1, left.characters + right.characters),
      depth: Math.max(left.depth, right.depth),
    };
  }
  const { nodes, characters, depth } = count(doc.contents);
  if (
    aliases > YAML_LIMITS.aliases ||
    nodes > YAML_LIMITS.expanded ||
    characters > YAML_LIMITS.expandedCharacters ||
    depth > YAML_LIMITS.depth
  ) {
    issues.push({ anchor: "", kind: "budget", offset: 0 });
  }
  return { aliases, anchors: anchors.size, expandedNodes: nodes, expandedCharacters: characters, expandedDepth: depth, issues };
}

/** Reject cyclic, unresolved or disproportionately expanded documents before materializing data. */
export function requireSafeAliases(doc: Document) {
  const { issues } = inspectAliases(doc);
  if (issues[0]) yamlError(issues[0].kind, { anchor: issues[0].anchor });
}

function normalize(value: unknown): unknown {
  if (typeof value === "bigint" && value >= Number.MIN_SAFE_INTEGER && value <= Number.MAX_SAFE_INTEGER) return Number(value);
  if (ArrayBuffer.isView(value)) return Uint8Array.from(new Uint8Array(value.buffer, value.byteOffset, value.byteLength));
  if (Array.isArray(value)) return value.map(normalize);
  if (value instanceof Set) return new Set([...value].map(normalize));
  if (!(value instanceof Map)) return value;
  const entries = [...value].map(([key, child]) => [normalize(key), normalize(child)] as const);
  if (entries.every(([key]) => typeof key === "string")) return Object.fromEntries(entries);
  return new Map(entries);
}

/** Project a document to data, keeping non-string maps, dates and unsafe-size integers. */
export function documentValue(doc: Document): unknown {
  requireSafeAliases(doc);
  try {
    return normalize(doc.toJS({ mapAsMap: true, maxAliasCount: YAML_LIMITS.expanded }));
  } catch (error) {
    yamlError("projection", { message: error instanceof Error ? error.message : String(error) });
  }
}

export function yamlValues(source: string, options?: ParseYamlOptions): unknown[] {
  return parseYaml(source, options).map(documentValue);
}

export function stringifyYaml(
  value: unknown,
  { indent = 2, sortKeys = false, version = "1.2" }: { indent?: number; sortKeys?: boolean; version?: YamlVersion } = {},
): string {
  const doc = new Document(value, { version, aliasDuplicateObjects: false, sortMapEntries: sortKeys });
  const output = doc.toString({ indent, lineWidth: 100, directives: version === "1.1" });
  if (output.length > YAML_LIMITS.characters) yamlError("size", { limit: YAML_LIMITS.characters });
  return output;
}

/** Serialize ASTs with explicit document boundaries for streams. */
export function stringifyDocuments(docs: readonly Document[], options: Parameters<Document["toString"]>[0] = {}): string {
  let output = "";
  for (const doc of docs) {
    requireSafeAliases(doc);
    const text = doc.toString(options);
    if (docs.length > 1 && !/^(?:---(?:\s|$)|%)/m.test(text)) output += "---\n";
    // Document directives are only legal after an explicit end marker when a previous document precedes them.
    if (/^%/m.test(text) && output && !/^(?:\.\.\.)(?:\s+#[^\n]*)?\s*$/m.test(output.split("\n").filter(Boolean).at(-1) ?? ""))
      output += "...\n";
    output += text;
    if (output.length > YAML_LIMITS.characters) yamlError("size", { limit: YAML_LIMITS.characters });
  }
  return output;
}

export function stringifyYamlStream(values: readonly unknown[], version: YamlVersion = "1.2") {
  return stringifyDocuments(
    values.map((value) => {
      const doc = new Document(value, { version, aliasDuplicateObjects: false });
      if (version === "1.1" && doc.directives) doc.directives.yaml.explicit = true;
      return doc;
    }),
  );
}

/** Read nodes without interpreting or expanding aliases. */
export function yamlNodes(doc: Document): Node[] {
  const nodes: Node[] = [];
  visit(doc, {
    Node: (_key, node) => {
      nodes.push(node);
    },
  });
  return nodes;
}
