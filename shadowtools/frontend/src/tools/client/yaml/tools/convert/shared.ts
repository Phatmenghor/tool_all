/* Bounds conversion input and reports representation changes. */
import { runtimeT } from "@/i18n/runtime";
import { isAlias, isCollection, isMap, isNode, isScalar, visit } from "yaml";
import type { Opts } from "../../../shared/opts";
import { ClientToolError, TextOut } from "../../../shared/report";
import { documentValue, parseYaml, stringifyYaml, YAML_LIMITS } from "../../core";
import type { YamlOption } from "../spec";

export const versionOption = (fallback: "1.1" | "1.2" = "1.2"): YamlOption => ({
  name: "version",
  type: "select",
  values: ["1.2", "1.1"],
  default: fallback,
});

export const indentOption = { name: "indent", type: "select", values: ["2", "4"], default: "2" } satisfies YamlOption;
export const sortKeysOption = { name: "sortKeys", type: "boolean", default: false } satisfies YamlOption;
export const message = (key: string) => runtimeT(`yamlTools.conversion.${key}`);

export function invalid(key: string): never {
  throw new ClientToolError("INVALID_CONVERSION", message(key));
}

export function checkSource(source: string): string {
  if (source.length > YAML_LIMITS.characters) invalid("limit");
  return source;
}

type Mapping = Record<string, unknown>;
export const isMapping = (value: unknown): value is Mapping =>
  typeof value === "object" && value !== null && [null, Object.prototype].includes(Object.getPrototypeOf(value));

export function readYaml(source: string, opts: Opts, version: "1.1" | "1.2" = "1.2") {
  const documents = parseYaml(source, { version: opts.choice("version", ["1.1", "1.2"] as const, version) });
  const changes = new Set<string>();
  for (const doc of documents) {
    if (doc.comment || doc.commentBefore) changes.add("comments");
    visit(doc, (_key, node) => {
      if (isNode(node) && (node.comment || node.commentBefore)) changes.add("comments");
      if ((isScalar(node) || isCollection(node)) && node.anchor) changes.add("anchors");
      if (isAlias(node)) changes.add("anchors");
      if ((isScalar(node) || isCollection(node)) && node.tag) changes.add("tags");
      if (isMap(node) && node.items.some(({ key }) => !isScalar(key) || typeof key.value !== "string")) changes.add("keys");
    });
  }
  return { values: documents.map(documentValue), changes };
}

export function single(source: string, opts: Opts) {
  const { values, changes } = readYaml(source, opts);
  if (values.length !== 1) invalid("singleDocument");
  return { value: values[0], changes };
}

export function writeYaml(value: unknown, changes: Iterable<string> = [], options?: Parameters<typeof stringifyYaml>[1]): TextOut {
  const notes = [...changes].map(message);
  const output = stringifyYaml(value, options);
  parseYaml(output, { version: options?.version });
  return new TextOut(output, "converted.yaml", "application/yaml", notes.length ? { notes } : {});
}

export function converted(text: string, filename: string, mime: string, changes: Iterable<string>, metadata = {}) {
  const notes = [...changes].map(message);
  return new TextOut(text, filename, mime, { ...metadata, ...(notes.length ? { notes } : {}) });
}

export function transform(value: unknown, leaf: (value: unknown) => unknown): unknown {
  if (Array.isArray(value)) return value.map((item) => transform(item, leaf));
  if (isMapping(value)) return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, transform(item, leaf)]));
  return leaf(value);
}
