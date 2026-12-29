/* Local YAML security review and redaction without running tag constructors. */
import { isAlias, isMap, isNode, isScalar, visit, type Document, type Node } from "yaml";
import { parseYaml, inspectAliases, requireSafeAliases, stringifyDocuments, yamlNodes } from "../core";
import { stripComments } from "../core/ast";
import { withKhmerMessages } from "../core/kh";
import { fromText, versionOf, versionOption, yamlText, type YamlTool } from "./spec";

const recovery = { name: "recoveryCopy", type: "boolean", default: false } as const;
const replacement = { name: "replacement", type: "text", default: "[REDACTED]" } as const;
const coreTags = new Set(
  ["binary", "bool", "float", "int", "map", "null", "omap", "pairs", "seq", "set", "str", "timestamp"].map(
    (tag) => `tag:yaml.org,2002:${tag}`,
  ),
);
const sensitiveKey =
  /(?:password|passwd|secret|api[._-]?key|access[._-]?token|private[._-]?key|credential|connection[._-]?string|client[._-]?secret|authorization)/i;
const secretValue =
  /-----BEGIN (?:[A-Z ]+ )?PRIVATE KEY-----|(?:\b(?:AKIA|ASIA)[A-Z0-9]{16}\b)|\b(?:gh[pousr]_[a-z0-9]{20,}|github_pat_[a-z0-9_]{20,}|xox[baprs]-[a-z0-9-]{12,}|eyJ[a-z0-9_-]{5,}\.[a-z0-9_-]{8,}\.[a-z0-9_-]{8,})\b|\b(?:[a-z][a-z0-9+.-]*):\/\/[^\s/@:]+:[^\s/@]+@/i;

function hasEntropy(value: string) {
  if (!/^[\w+/=-]{24,200}$/.test(value) || !/[A-Z]/.test(value) || !/[a-z]/.test(value) || !/[0-9]/.test(value)) return false;
  const frequencies = new Map<string, number>();
  for (const char of value) frequencies.set(char, (frequencies.get(char) ?? 0) + 1);
  return (
    [...frequencies.values()].reduce((entropy, count) => {
      const p = count / value.length;
      return entropy - p * Math.log2(p);
    }, 0) > 4
  );
}

function tagFindings(doc: Document) {
  return yamlNodes(doc).flatMap((node) => {
    if (!node.tag || coreTags.has(node.tag)) return [];
    const tag = node.tag;
    const ecosystem = /python\//i.test(tag)
      ? "PyYAML"
      : /(?:ruby[/:]|ruby\.yaml)/i.test(tag)
        ? "Ruby"
        : /(?:js\/|javascript)/i.test(tag)
          ? "JavaScript"
          : /(?:java[:./]|javax\.|com\.|org\.|jdk\.)/i.test(tag)
            ? "SnakeYAML"
            : "custom";
    return [{ tag, ecosystem, offset: node.range?.[0] ?? 0 }];
  });
}

type Finding = { rule: string; offset: number };
type Mask = { findings: Finding[]; locations: Set<Node> };

function secrets(doc: Document, entropy: boolean): Mask {
  const findings: Finding[] = [];
  const locations = new Set<Node>();
  const mark = (node: Node, rule: string) => {
    if (locations.has(node)) return;
    locations.add(node);
    findings.push({ rule, offset: node.range?.[0] ?? 0 });
  };
  visit(doc, {
    Pair: (_key, pair) => {
      if (isScalar(pair.key) && typeof pair.key.value === "string" && sensitiveKey.test(pair.key.value) && isNode(pair.value))
        mark(pair.value, "secret-key");
    },
    Scalar: (key, node) => {
      if (typeof node.value !== "string") return;
      if (secretValue.test(node.value)) mark(node, key === "key" ? "secret-in-key" : "secret-pattern");
      else if (key !== "key" && entropy && hasEntropy(node.value)) mark(node, "high-entropy");
    },
  });
  for (const node of yamlNodes(doc)) {
    if ([node.comment, node.commentBefore].some((text) => text && secretValue.test(text))) {
      findings.push({ rule: "secret-in-comment", offset: node.range?.[0] ?? 0 });
    }
  }
  if ([doc.comment, doc.commentBefore].some((s) => s && secretValue.test(s))) findings.push({ rule: "secret-in-comment", offset: 0 });
  return { findings, locations };
}

function configuration(doc: Document): Finding[] {
  return yamlNodes(doc)
    .filter(isMap)
    .flatMap((map) =>
      map.items.flatMap(({ key, value }) => {
        if (!isScalar(key) || typeof key.value !== "string" || !isNode(value)) return [];
        const name = key.value.replace(/[._-]/g, "").toLowerCase();
        const scalar = isScalar(value) ? value.value : undefined;
        const rule =
          (name === "privileged" || name === "hostnetwork" || name === "allowprivilegeescalation" || name === "debug") && scalar === true
            ? "privileged-or-debug"
            : (name === "tls" || name === "verifyssl" || name === "verifytls" || name === "runasnonroot") && scalar === false
              ? "disabled-protection"
              : name === "runasuser" && (scalar === 0 || scalar === 0n)
                ? "root-user"
                : name === "hostpath"
                  ? "host-filesystem"
                  : name === "image" &&
                      typeof scalar === "string" &&
                      !scalar.includes("@") &&
                      (scalar.endsWith(":latest") || !scalar.split("/").pop()?.includes(":"))
                    ? "unpinned-image"
                    : undefined;
        return rule ? [{ rule, offset: key.range?.[0] ?? 0 }] : [];
      }),
    );
}

function masked(doc: Document, text: string, sanitize: boolean) {
  requireSafeAliases(doc);
  const { locations } = secrets(doc, true);
  for (const node of locations) {
    if (isAlias(node)) {
      const target = node.resolve(doc);
      if (target) locations.add(target);
    }
  }
  if (sanitize) stripComments(doc);
  const protectedKeys = new Map<unknown, Set<string>>();
  visit(doc, (key, node, path) => {
    if (!isNode(node)) return;
    if (!sanitize) {
      if (node.comment && secretValue.test(node.comment)) node.comment = null;
      if (node.commentBefore && secretValue.test(node.commentBefore)) node.commentBefore = null;
    }
    if (locations.has(node)) {
      let label = text;
      if (key === "key") {
        const parent = path.findLast(isMap);
        if (parent) {
          const names = protectedKeys.get(parent) ?? new Set(parent.items.flatMap(({ key }) => (isScalar(key) ? [String(key.value)] : [])));
          protectedKeys.set(parent, names);
          for (let i = 2; names.has(label); i++) label = `${text}-${i}`;
          names.add(label);
        }
      }
      const result = doc.createNode(label);
      if ("anchor" in node && node.anchor && isScalar(result)) result.anchor = node.anchor;
      return result;
    }
    if (sanitize && !isAlias(node) && node.tag && !coreTags.has(node.tag)) delete node.tag;
  });
  if (doc.comment && secretValue.test(doc.comment)) doc.comment = null;
  if (doc.commentBefore && secretValue.test(doc.commentBefore)) doc.commentBefore = null;
  if (sanitize && doc.directives) doc.directives.tags = {};
  return locations.size;
}

export const securityTools: Record<string, YamlTool> = {
  "yaml-security-analyzer": fromText(
    (source, options) => {
      const docs = parseYaml(source, { version: versionOf(options) });
      return {
        documents: docs.map((doc, index) => ({
          document: index + 1,
          aliases: inspectAliases(doc),
          tags: tagFindings(doc),
          findings: [...secrets(doc, true).findings, ...configuration(doc)],
        })),
      };
    },
    [versionOption],
  ),
  "yaml-sensitive-data-detector": fromText(
    (source, options) => ({ documents: parseYaml(source, { version: versionOf(options) }).map((doc) => secrets(doc, false).findings) }),
    [versionOption],
  ),
  "yaml-secret-scanner": fromText(
    (source, options) => ({ documents: parseYaml(source, { version: versionOf(options) }).map((doc) => secrets(doc, true).findings) }),
    [versionOption],
  ),
  "yaml-unsafe-tag-detector": fromText(
    (source, options) => ({ documents: parseYaml(source, { version: versionOf(options) }).map(tagFindings) }),
    [versionOption],
  ),
  "yaml-alias-expansion-analyzer": fromText(
    (source, options) => ({ documents: parseYaml(source, { version: versionOf(options) }).map(inspectAliases) }),
    [versionOption],
  ),
  "yaml-sensitive-data-masking": fromText(
    (source, options) => {
      const docs = parseYaml(source, { version: versionOf(options) });
      const replacement = options.str("replacement", "[REDACTED]", false, null, 120)!;
      const maskedNodes = docs.reduce((count, doc) => count + masked(doc, replacement, false), 0);
      return yamlText(stringifyDocuments(docs), { maskedNodes, ...(options.bool("recoveryCopy") ? { recovery: source } : {}) });
    },
    [versionOption, replacement, recovery],
  ),
  "yaml-sanitizer": fromText(
    (source, options) => {
      const docs = parseYaml(source, { version: versionOf(options) });
      const replacement = options.str("replacement", "[REDACTED]", false, null, 120)!;
      const maskedNodes = docs.reduce((count, doc) => count + masked(doc, replacement, true), 0);
      return yamlText(stringifyDocuments(docs), { maskedNodes });
    },
    [versionOption, replacement],
  ),
  "yaml-configuration-security-checker": fromText(
    (source, options) => ({ documents: parseYaml(source, { version: versionOf(options) }).map(configuration) }),
    [versionOption],
  ),
};

for (const tool of Object.values(securityTools)) tool.run = withKhmerMessages(tool.run);
