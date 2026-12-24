/* Select and edit YAML AST nodes using the shared path subset. */
import { isMap, isScalar, isSeq, visit, type Document } from "yaml";
import { Opts } from "../../shared/opts";
import { displayValue, sortKey } from "../core/ast";
import { documentValue, parseYaml, stringifyDocuments, stringifyYamlStream, yamlError } from "../core";
import { nodeFingerprint } from "../core/keys";
import { findNodes, parsePath, printPath, type Match } from "../core/path";
import { jsonInput } from "../core/schema";
import { fromText, versionOf, versionOption, yamlText, type YamlTool } from "./spec";

const path = { name: "path", type: "text", default: "$" } as const;
const equals = { name: "equals", type: "text", default: "true" } as const;
const descending = { name: "descending", type: "boolean", default: false } as const;
const search = { name: "search", type: "text", required: true } as const;
const replacement = { name: "replacement", type: "text", default: "" } as const;
const jsonReplacement = { ...replacement, default: "null" };

const parse = (source: string, options: Opts) => parseYaml(source, { version: versionOf(options) });
const select = (document: Document, options: Opts) => findNodes(document, parsePath(options.str("path", "$", false, null, 2_000)!));
const output = (docs: Document[]) => yamlText(stringifyDocuments(docs));

function report(source: string, options: Opts, format: (matches: Match[]) => unknown[]) {
  const result = parse(source, options).map((doc, i) => ({ document: i + 1, matches: format(select(doc, options)) }));
  return { count: result.reduce((n, item) => n + item.matches.length, 0), documents: result };
}

export const queryTools: Record<string, YamlTool> = {
  "yaml-path-tester": fromText(
    (source, options) =>
      report(source, options, (matches) =>
        matches.map(({ path, node }) => ({ path: printPath(path), value: displayValue(isScalar(node) ? node.value : node?.toString()) })),
      ),
    [versionOption, path],
  ),
  "yaml-path-generator": fromText(
    (source, options) =>
      report(source, options, (matches) => {
        const rows: string[] = [];
        for (const { path, node } of matches) {
          const stack = [{ path, node }];
          while (stack.length) {
            const item = stack.pop()!;
            rows.push(printPath(item.path));
            if (isMap(item.node))
              for (const pair of [...item.node.items].reverse()) {
                if (isScalar(pair.key) && typeof pair.key.value === "string")
                  stack.push({ path: [...item.path, pair.key.value], node: pair.value as Match["node"] });
              }
            if (isSeq(item.node))
              for (let i = item.node.items.length - 1; i >= 0; i--)
                stack.push({ path: [...item.path, i], node: item.node.items[i] as Match["node"] });
          }
        }
        return rows;
      }),
    [versionOption, path],
  ),
  "yaml-value-extractor": fromText(
    (source, options) =>
      report(source, options, (matches) => matches.map(({ node }) => (isScalar(node) ? displayValue(node.value) : String(node ?? "null")))),
    [versionOption, path],
  ),
  "yaml-key-extractor": fromText(
    (source, options) =>
      report(source, options, (matches) => matches.flatMap(({ node }) => (isMap(node) ? node.items.map(({ key }) => sortKey(key)) : []))),
    [versionOption, path],
  ),
  "yaml-node-filter": fromText(
    (source, options) => {
      const docs = parse(source, options);
      const value = jsonInput(options.str("equals", "true")!, 10_000);
      const same = (doc: Document, node: unknown) => nodeFingerprint(node) === nodeFingerprint(doc.createNode(value));
      for (const doc of docs)
        for (const { node } of select(doc, options)) {
          if (isSeq(node)) node.items = node.items.filter((item) => same(doc, item));
          else if (isMap(node)) node.items = node.items.filter((pair) => same(doc, pair.value));
          else yamlError("collectionRequired");
        }
      return output(docs);
    },
    [versionOption, path, equals],
  ),
  "yaml-node-sorter": fromText(
    (source, options) => {
      const docs = parse(source, options);
      const direction = options.bool("descending") ? -1 : 1;
      const compare = (a: unknown, b: unknown) => direction * sortKey(a).localeCompare(sortKey(b), "en", { numeric: true });
      for (const doc of docs)
        for (const { node } of select(doc, options)) {
          if (isSeq(node)) node.items.sort(compare);
          else if (isMap(node)) node.items.sort((a, b) => compare(a.key, b.key));
          else yamlError("collectionRequired");
        }
      return output(docs);
    },
    [versionOption, path, descending],
  ),
  "yaml-node-remover": fromText(
    (source, options) => {
      const docs = parse(source, options);
      for (const doc of docs)
        select(doc, options)
          .reverse()
          .forEach(({ remove }) => remove());
      return output(docs);
    },
    [versionOption, path],
  ),
  "yaml-search-and-replace": fromText(
    (source, options) => {
      const docs = parse(source, options);
      const needle = options.str("search", null, true, null, 2_000)!;
      const next = options.str("replacement", "", false, null, 2_000)!;
      let size = 0;
      for (const doc of docs)
        visit(doc, {
          Scalar: (key, node) => {
            if (key === "key" || typeof node.value !== "string") return;
            const parts = node.value.split(needle);
            size += node.value.length + (parts.length - 1) * Math.max(0, next.length - needle.length);
            if (size > 200_000) yamlError("size", { limit: 200_000 });
            node.value = parts.join(next);
          },
        });
      return output(docs);
    },
    [versionOption, search, replacement],
  ),
  "yaml-data-transformer": fromText(
    (source, options) => {
      const docs = parse(source, options);
      const value = jsonInput(options.str("replacement", "null")!, 10_000);
      for (const doc of docs)
        for (const match of select(doc, options)) {
          const next = doc.createNode(value);
          if (next && match.node) {
            next.comment = match.node.comment;
            next.commentBefore = match.node.commentBefore;
          }
          match.replace(next);
        }
      return output(docs);
    },
    [versionOption, path, jsonReplacement],
  ),
  "yaml-anchor-resolver": fromText(
    (source, options) => {
      const docs = parse(source, options);
      return yamlText(stringifyYamlStream(docs.map(documentValue), versionOf(options)));
    },
    [versionOption],
  ),
};
