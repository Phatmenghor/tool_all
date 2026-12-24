/* Semantic comparison, merge and document stream tools. */
import { Document, Scalar } from "yaml";
import { Opts } from "../../shared/opts";
import { TextOut } from "../../shared/report";
import { displayValue, duplicateKeys, yamlType } from "../core/ast";
import { documentValue, parseYaml, stringifyDocuments, stringifyYaml, yamlError, yamlValues } from "../core";
import { parsePath, printPath, type Step } from "../core/path";
import { isRecord } from "../core/schema";
import { fromText, versionOf, versionOption, yamlText, type YamlTool } from "./spec";

const other = { name: "other", type: "textarea", required: true } as const;
const strategies = ["deep", "replace", "append", "by-key"] as const;
const strategy = { name: "strategy", type: "select", values: strategies, default: "deep" } as const;
const key = { name: "key", type: "text", default: "id" } as const;
const styles = ["dot", "slash", "bracket"] as const;
const style = { name: "style", type: "select", values: styles, default: "dot" } as const;
const keep = { name: "keep", type: "select", values: ["first", "last"], default: "first" } as const;
const operations = ["join", "validate", "reverse"] as const;
const operation = { name: "operation", type: "select", values: operations, default: "join" } as const;
const second = (options: Opts) => options.str("other", null, true)!;

type Change = { path: string; change: string; before?: string; after?: string };
function changes(left: unknown, right: unknown, path: Step[] = [], out: Change[] = []): Change[] {
  if (out.length >= 200) return out;
  if (Object.is(left, right)) return out;
  if ((Array.isArray(left) && Array.isArray(right)) || (isRecord(left) && isRecord(right))) {
    const a = left as Record<string, unknown>;
    const b = right as Record<string, unknown>;
    for (const key of new Set([...Object.keys(a), ...Object.keys(b)])) {
      const child = [...path, Array.isArray(left) ? Number(key) : key];
      if (!Object.hasOwn(a, key)) out.push({ path: printPath(child), change: "added", after: displayValue(b[key]).slice(0, 200) });
      else if (!Object.hasOwn(b, key)) out.push({ path: printPath(child), change: "removed", before: displayValue(a[key]).slice(0, 200) });
      else changes(a[key], b[key], child, out);
      if (out.length >= 200) break;
    }
  } else if (left instanceof Date && right instanceof Date && left.getTime() === right.getTime()) {
    return out;
  } else if (left instanceof Map && right instanceof Map) {
    // Sort signatures so key order is irrelevant for mappings with explicit non-string keys.
    const a = [...left].map(([key, value]) => [typedSignature(key), value] as const);
    const b = [...right].map(([key, value]) => [typedSignature(key), value] as const);
    changes(Object.fromEntries(a), Object.fromEntries(b), path, out);
  } else if (left instanceof Set && right instanceof Set) {
    changes([...left].map(typedSignature).sort(), [...right].map(typedSignature).sort(), path, out);
  } else if (left instanceof Uint8Array && right instanceof Uint8Array) {
    changes([...left], [...right], path, out);
  } else {
    out.push({
      path: printPath(path),
      change: yamlType(left) === yamlType(right) ? "modified" : "type",
      before: displayValue(left).slice(0, 200),
      after: displayValue(right).slice(0, 200),
    });
  }
  return out;
}

function typedSignature(value: unknown): string {
  if (Array.isArray(value)) return JSON.stringify(["sequence", value.map(typedSignature)]);
  if (isRecord(value))
    return JSON.stringify([
      "mapping",
      Object.keys(value)
        .sort()
        .map((k) => [k, typedSignature(value[k])]),
    ]);
  if (value instanceof Map) return JSON.stringify(["mapping", [...value].map(([k, v]) => [typedSignature(k), typedSignature(v)]).sort()]);
  if (value instanceof Set) return JSON.stringify(["set", [...value].map(typedSignature).sort()]);
  return JSON.stringify([typeof value, yamlType(value), displayValue(value)]);
}

function merge(left: unknown, right: unknown, mode: (typeof strategies)[number], key: string): unknown {
  if (mode === "replace") return right;
  if (isRecord(left) && isRecord(right)) {
    return Object.fromEntries(
      [...new Set([...Object.keys(left), ...Object.keys(right)])].map((k) => [
        k,
        Object.hasOwn(right, k) ? (Object.hasOwn(left, k) ? merge(left[k], right[k], mode, key) : right[k]) : left[k],
      ]),
    );
  }
  if (!Array.isArray(left) || !Array.isArray(right) || mode === "deep") return right;
  if (mode === "append") return [...left, ...right];
  const index = new Map<string, unknown>();
  for (const list of [left, right]) {
    const seen = new Set<string>();
    for (const entry of list) {
      if (!isRecord(entry) || !Object.hasOwn(entry, key) || !["string", "number", "bigint"].includes(typeof entry[key]))
        yamlError("mergeKey", { key });
      const id = typedSignature(entry[key]);
      if (seen.has(id)) yamlError("mergeKey", { key });
      seen.add(id);
      index.set(id, index.has(id) ? merge(index.get(id), entry, mode, key) : entry);
    }
  }
  return [...index.values()];
}

function encodePath(path: Step[], style: (typeof styles)[number]): string {
  if (style === "slash")
    return path
      .map((step) => (typeof step === "number" ? `/#${step}` : `/${step.replaceAll("~", "~0").replaceAll("/", "~1").replace(/^#/, "~2")}`))
      .join("");
  if (style === "dot") return printPath(path);
  return "$" + path.map((step) => `[${JSON.stringify(step)}]`).join("");
}

function decodePath(path: string, style: (typeof styles)[number]): Step[] {
  if (style === "slash") {
    if (path === "") return [];
    if (!path.startsWith("/")) yamlError("path");
    return path
      .slice(1)
      .split("/")
      .map((p) => {
        if (/^#(0|[1-9]\d{0,4})$/.test(p)) return Number(p.slice(1));
        if (p.startsWith("#") || /~(?![01]|2)/.test(p)) yamlError("path");
        return p.replace(/^~2/, "#").replaceAll("~1", "/").replaceAll("~0", "~");
      });
  }
  const parts = parsePath(path);
  if (parts.some((part) => typeof part === "symbol")) yamlError("path");
  return parts as Step[];
}

function flatten(value: unknown, style: (typeof styles)[number]) {
  const rows: [string, unknown][] = [];
  function add(item: unknown, path: Step[]) {
    if (Array.isArray(item) && item.length) item.forEach((value, index) => add(value, [...path, index]));
    else if (isRecord(item) && Object.keys(item).length) Object.entries(item).forEach(([key, value]) => add(value, [...path, key]));
    else rows.push([encodePath(path, style), item]);
  }
  add(value, []);
  return Object.fromEntries(rows);
}

function unflatten(value: unknown, style: (typeof styles)[number]): unknown {
  if (!isRecord(value)) yamlError("mapping");
  type Branch = { children: Map<Step, Branch>; leaf: boolean; value?: unknown };
  const root: Branch = { children: new Map(), leaf: false };
  for (const [key, valueEntry] of Object.entries(value)) {
    const path = decodePath(key, style);
    if (path.length > 64) yamlError("path");
    let branch = root;
    for (const step of path) {
      if (branch.leaf) yamlError("pathConflict");
      let child = branch.children.get(step);
      if (!child) {
        child = { children: new Map(), leaf: false };
        branch.children.set(step, child);
      }
      branch = child;
    }
    if (branch.leaf || branch.children.size) yamlError("pathConflict");
    branch.leaf = true;
    branch.value = valueEntry;
  }
  function materialize(branch: Branch): unknown {
    if (branch.leaf) return branch.value;
    const keys = [...branch.children.keys()];
    if (keys.every((key) => typeof key === "string"))
      return Object.fromEntries([...branch.children].map(([key, node]) => [key, materialize(node)]));
    if (!keys.every((key) => typeof key === "number" && key >= 0 && key < keys.length)) yamlError("pathConflict");
    return keys.sort((a, b) => Number(a) - Number(b)).map((key) => materialize(branch.children.get(key)!));
  }
  return materialize(root);
}

const parseOptions = (options: Opts) => ({ version: versionOf(options) });
const resolved = (source: string, options: Opts) => yamlValues(source, parseOptions(options));
const compare = (source: string, options: Opts) => changes(resolved(source, options), resolved(second(options), options));

export const processingTools: Record<string, YamlTool> = {
  "yaml-diff-checker": fromText(
    (source, options) => {
      const diff = compare(source, options);
      const text = diff
        .map(
          ({ path, before, after }) =>
            `@@ ${path} @@\n${before === undefined ? "" : `- ${before}\n`}${after === undefined ? "" : `+ ${after}\n`}`,
        )
        .join("");
      return new TextOut(text, "changes.diff", "text/x-diff", { changes: diff.length, truncated: diff.length === 200 });
    },
    [versionOption, other],
  ),
  "yaml-semantic-comparison": fromText(
    (source, options) => {
      const diff = compare(source, options);
      return { equal: diff.length === 0, changes: diff, truncated: diff.length === 200 };
    },
    [versionOption, other],
  ),
  "yaml-merge": fromText(
    (source, options) => {
      const left = resolved(source, options);
      const right = resolved(second(options), options);
      if (left.length !== 1 || right.length !== 1) yamlError("singleDocument");
      return yamlText(stringifyYaml(merge(left[0], right[0], options.choice("strategy", strategies, "deep"), options.str("key", "id")!)));
    },
    [versionOption, other, strategy, key],
  ),
  "yaml-splitter": fromText(
    (source, options) => {
      const docs = parseYaml(source, parseOptions(options));
      return yamlText(stringifyDocuments(docs), { documents: docs.length, split: docs.map((doc) => doc.toString()) });
    },
    [versionOption],
  ),
  "yaml-flattener": fromText(
    (source, options) =>
      yamlText(
        resolved(source, options)
          .map((doc) => stringifyYaml(flatten(doc, options.choice("style", styles, "dot"))))
          .join("---\n"),
      ),
    [versionOption, style],
  ),
  "yaml-unflattener": fromText(
    (source, options) =>
      yamlText(
        resolved(source, options)
          .map((doc) => stringifyYaml(unflatten(doc, options.choice("style", styles, "dot"))))
          .join("---\n"),
      ),
    [versionOption, style],
  ),
  "yaml-duplicate-key-remover": fromText(
    (source, options) => {
      const docs = parseYaml(source, { ...parseOptions(options), uniqueKeys: false });
      const removed = docs.flatMap((doc) => duplicateKeys(doc, options.choice("keep", ["first", "last"] as const, "first")));
      return yamlText(stringifyDocuments(docs), { removed: removed.length });
    },
    [versionOption, keep],
  ),
  "yaml-escape": fromText((source) => {
    const doc = new Document(source);
    if (doc.contents instanceof Scalar) doc.contents.type = "QUOTE_DOUBLE";
    return yamlText(doc.toString({ lineWidth: 0 }));
  }),
  "yaml-unescape": fromText(
    (source, options) => {
      const values = resolved(source, options);
      if (values.length !== 1 || typeof values[0] !== "string") yamlError("stringScalar");
      return new TextOut(values[0], "result.txt");
    },
    [versionOption],
  ),
  "yaml-multi-document-processor": fromText(
    (source, options) => {
      const docs = parseYaml(source, parseOptions(options));
      const mode = options.choice("operation", operations, "join");
      if (mode === "validate")
        return { valid: true, documents: docs.map((doc, i) => ({ document: i + 1, type: yamlType(documentValue(doc)) })) };
      if (mode === "reverse") docs.reverse();
      else {
        const extra = options.str("other");
        if (extra) docs.push(...parseYaml(extra, parseOptions(options)));
      }
      return yamlText(stringifyDocuments(docs), { documents: docs.length });
    },
    [versionOption, operation, { ...other, required: false }],
  ),
};
