/* A local XQuery profile for path expressions and single-variable FLWOR queries. */
import { runtimeT } from "@/i18n/runtime";
import { ClientToolError } from "../../shared/report";
import { parseXml } from "../core/parse";
import { unsupportedXml } from "../core/profile";
import { selectPath } from "../core/paths";
import { fromText, type XmlTool } from "./spec";

function invalid(): never {
  throw new ClientToolError("INVALID_XQUERY", runtimeT("xmlTools.errors.xqueryProfile"));
}

function evaluate(source: string, query: string) {
  if (source.length > 40_000 || query.length > 320) invalid();
  const doc = parseXml(source);
  query = query.trim();
  const count = /^count\((.*)\)$/.exec(query);
  if (count) return { count: selectPath(doc, doc, query, XPathResult.NUMBER_TYPE).numberValue };
  const expression =
    /^for\s+\$([A-Za-z_][\w.-]*)\s+in\s+(\S+)(?:\s+where\s+\$\1\/(@[A-Za-z_][\w.-]*)\s*=\s*(?:"([^"]*)"|'([^']*)'))?(?:\s+order\s+by\s+\$\1\/(@[A-Za-z_][\w.-]*))?\s+return\s+\$\1(?:\/(\S+))?$/.exec(
      query,
    );
  if (!expression) {
    const clause = /^(?:xquery version|import module|import schema|declare|let|for|some|every|if|map|array)(?=\s|\(|\{|\[|$)/.exec(
      query,
    )?.[0];
    if (clause) unsupportedXml(clause === "for" ? `FLWOR query ${query}` : clause);
  }
  const input = selectPath(doc, doc, expression?.[2] ?? query, XPathResult.ORDERED_NODE_SNAPSHOT_TYPE);
  if (input.snapshotLength > 1_000) invalid();
  const nodes = Array.from({ length: input.snapshotLength }, (_, i) => input.snapshotItem(i)!);
  const serializer = new XMLSerializer();
  const results: string[] = [];
  const value = (node: Node, name?: string) => (name && node.nodeType === 1 ? (node as Element).getAttribute(name.slice(1)) : null);
  const filter = expression?.[3];
  const order = expression?.[6];
  let chars = 0;
  const selected = filter ? nodes.filter((node) => value(node, filter) === (expression?.[4] ?? expression?.[5])) : nodes;
  if (order)
    selected.sort((left, right) => {
      const a = value(left, order) ?? "";
      const b = value(right, order) ?? "";
      return a < b ? -1 : Number(a > b);
    });
  function copy(node: Node): void {
    const text = node.nodeType === 2 ? (node.nodeValue ?? "") : serializer.serializeToString(node);
    chars += text.length;
    if (chars > 200_000 || results.length >= 2_000) invalid();
    results.push(text);
  }
  for (const node of selected) {
    const path = expression?.[7];
    if (path) {
      if (path.startsWith("/")) unsupportedXml("absolute return path");
      const result = selectPath(doc, node, path, XPathResult.ORDERED_NODE_SNAPSHOT_TYPE);
      for (let i = 0; i < result.snapshotLength; i++) copy(result.snapshotItem(i)!);
    } else {
      copy(node);
    }
  }
  return { results, count: results.length };
}

export const xqueryTools = {
  "xquery-tester": fromText(
    (source, opts) => evaluate(source, opts.str("query", null, true, null, 320)!),
    [{ name: "query", type: "textarea", required: true }],
  ),
} satisfies Record<string, XmlTool>;
