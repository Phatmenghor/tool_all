/* Presentation editors, structural views and YAML diagnostics. */
import { isCollection, isMap, isScalar, visit } from "yaml";
import { ClientToolError } from "../../shared/report";
import { displayValue, describeTree, duplicateKeys, renameAnchor, sortMappings, stripComments, yamlType } from "../core/ast";
import { documentValue, inspectAliases, parseYaml, requireSafeAliases, stringifyDocuments, yamlError, yamlNodes } from "../core";
import { fromText, indentOption, versionOf, versionOption, yamlText, type YamlTool } from "./spec";

const sortKeys = { name: "sortKeys", type: "boolean", default: false } as const;
const anchor = { name: "anchor", type: "text", default: "base" } as const;
const replacement = { name: "replacement", type: "text", default: "renamed" } as const;

const format = fromText(
  (source, options) => {
    const docs = parseYaml(source, { version: versionOf(options) });
    if (options.bool("sortKeys")) docs.forEach(sortMappings);
    return yamlText(stringifyDocuments(docs, { indent: options.int("indent", 2, 1, 8) ?? 2 }));
  },
  [versionOption, indentOption, sortKeys],
);

export const editTools: Record<string, YamlTool> = {
  "yaml-formatter": format,
  "yaml-editor": format,
  "yaml-minifier": fromText(
    (source, options) => {
      const docs = parseYaml(source, { version: versionOf(options) });
      for (const doc of docs) {
        stripComments(doc);
        visit(doc, {
          Collection: (_key, node) => {
            node.flow = true;
          },
          Scalar: (_key, node) => {
            if (node.type === "BLOCK_FOLDED" || node.type === "BLOCK_LITERAL") node.type = "QUOTE_DOUBLE";
          },
        });
      }
      return yamlText(stringifyDocuments(docs, { lineWidth: 0 }));
    },
    [versionOption],
  ),
  "yaml-viewer": fromText(
    (source, options) => {
      parseYaml(source, { version: versionOf(options) }).forEach(requireSafeAliases);
      return yamlText(source);
    },
    [versionOption],
  ),
  "yaml-tree-viewer": fromText(
    (source, options) => {
      const docs = parseYaml(source, { version: versionOf(options) });
      return { documents: docs.length, tree: docs.map((doc, index) => describeTree(doc.contents, `$[${index}]`)) };
    },
    [versionOption],
  ),
  "yaml-syntax-highlighter": fromText(
    (source, options) => {
      const docs = parseYaml(source, { version: versionOf(options) });
      return yamlText(source, { documents: docs.length });
    },
    [versionOption],
  ),
  "yaml-comment-remover": fromText(
    (source, options) => {
      const docs = parseYaml(source, { version: versionOf(options) });
      docs.forEach(stripComments);
      return yamlText(stringifyDocuments(docs));
    },
    [versionOption],
  ),
  "yaml-indentation-fixer": fromText(
    (source, options) => {
      const indent = options.int("indent", 2, 1, 8) ?? 2;
      const version = versionOf(options);
      let docs;
      try {
        docs = parseYaml(source, { version });
      } catch (error) {
        // Restrict repair to invalid tab indentation. Preserve content of valid block scalars.
        if (!(error instanceof ClientToolError) || !/^[ \t]*\t/m.test(source) || /[|>][+-]?[1-9]?(?:\s+#.*)?\s*$/m.test(source))
          throw error;
        docs = parseYaml(
          source.replace(/^[ \t]+/gm, (prefix) => prefix.replaceAll("\t", " ".repeat(indent))),
          { version },
        );
      }
      return yamlText(stringifyDocuments(docs, { indent }));
    },
    [versionOption, indentOption],
  ),
  "yaml-key-sorter": fromText(
    (source, options) => {
      const docs = parseYaml(source, { version: versionOf(options) });
      docs.forEach(sortMappings);
      return yamlText(stringifyDocuments(docs));
    },
    [versionOption],
  ),
  "yaml-anchor-and-alias-editor": fromText(
    (source, options) => {
      const docs = parseYaml(source, { version: versionOf(options) });
      const name = options.str("anchor", "base")!;
      const next = options.str("replacement", "renamed")!;
      const renamed = docs.reduce((n, doc) => n + renameAnchor(doc, name, next), 0);
      if (!renamed) yamlError("anchorMissing", { anchor: name });
      return yamlText(stringifyDocuments(docs), { renamed });
    },
    [versionOption, anchor, replacement],
  ),
};

const validate = (source: string, version: ReturnType<typeof versionOf>, aliases: boolean) => {
  try {
    const docs = parseYaml(source, { version, uniqueKeys: aliases });
    if (aliases) {
      for (const doc of docs) {
        requireSafeAliases(doc);
        const duplicates = duplicateKeys(doc);
        if (duplicates.length) yamlError("duplicate", { key: duplicates[0].key });
      }
    } else {
      // An alias to an anchor that was never defined is a syntax error in the YAML specification.
      for (const doc of docs) {
        const missing = inspectAliases(doc).issues.find((issue) => issue.kind === "unresolved");
        if (missing) yamlError("unresolved", { anchor: missing.anchor });
      }
    }
    return { valid: true, documents: docs.length };
  } catch (error) {
    if (!(error instanceof ClientToolError)) throw error;
    return { valid: false, error: error.message };
  }
};

export const analysisTools: Record<string, YamlTool> = {
  "yaml-validator": fromText((source, options) => validate(source, versionOf(options), true), [versionOption]),
  "yaml-syntax-checker": fromText((source, options) => validate(source, versionOf(options), false), [versionOption]),
  "yaml-linter": fromText(
    (source, options) => {
      const diagnostics = source
        .split(/\r?\n/)
        .flatMap((line, i) => [
          ...(/[ \t]$/.test(line) ? [{ line: i + 1, rule: "trailing-whitespace" }] : []),
          ...(/^[ \t]*\t/.test(line) ? [{ line: i + 1, rule: "tab-indentation" }] : []),
          ...(line.length > 120 ? [{ line: i + 1, rule: "line-length" }] : []),
        ]);
      const checked = validate(source, versionOf(options), true);
      return { ...checked, valid: checked.valid && !diagnostics.length, diagnostics };
    },
    [versionOption],
  ),
  "yaml-structure-analyzer": fromText(
    (source, options) => {
      const docs = parseYaml(source, { version: versionOf(options) });
      return {
        documents: docs.map((doc) => {
          const nodes = yamlNodes(doc);
          const { expandedDepth, aliases, anchors } = inspectAliases(doc);
          return {
            collections: nodes.filter(isCollection).length,
            mappings: nodes.filter(isMap).length,
            depth: expandedDepth,
            aliases,
            anchors,
          };
        }),
      };
    },
    [versionOption],
  ),
  "yaml-statistics-analyzer": fromText(
    (source, options) => {
      const docs = parseYaml(source, { version: versionOf(options) });
      return {
        documents: docs.length,
        lines: source ? source.split(/\r?\n/).length : 0,
        characters: source.length,
        bytes: new TextEncoder().encode(source).length,
        nodes: docs.flatMap(yamlNodes).length,
      };
    },
    [versionOption],
  ),
  "yaml-duplicate-key-finder": fromText(
    (source, options) => {
      const docs = parseYaml(source, { version: versionOf(options), uniqueKeys: false });
      const duplicates = docs.flatMap((doc, i) => duplicateKeys(doc).map((item) => ({ document: i + 1, ...item })));
      return { count: duplicates.length, duplicates };
    },
    [versionOption],
  ),
  "yaml-data-type-analyzer": fromText(
    (source, options) => {
      const docs = parseYaml(source, { version: versionOf(options) });
      const counts = new Map<string, number>();
      const types = (value: unknown) => {
        const type = yamlType(value);
        counts.set(type, (counts.get(type) ?? 0) + 1);
        if (Array.isArray(value) || value instanceof Set || value instanceof Map) value.forEach(types);
        else if (value && type === "mapping") Object.values(value).forEach(types);
      };
      docs.map(documentValue).forEach(types);
      const tags = docs
        .flatMap(yamlNodes)
        .filter(isScalar)
        .flatMap((node) => (node.tag ? [node.tag] : []));
      return {
        types: Object.fromEntries(counts),
        tags: [...new Set(tags)],
        rootValues: docs.map((doc) => displayValue(documentValue(doc)).slice(0, 120)),
      };
    },
    [versionOption],
  ),
  "yaml-indentation-checker": fromText(
    (source, options) => {
      const syntax = validate(source, versionOf(options), false);
      const tabLines = source.split(/\r?\n/).flatMap((line, i) => (/^[ \t]*\t/.test(line) ? [i + 1] : []));
      return { ...syntax, valid: syntax.valid && !tabLines.length, tabLines };
    },
    [versionOption],
  ),
  "yaml-anchor-and-alias-validator": fromText(
    (source, options) => {
      const documents = parseYaml(source, { version: versionOf(options) }).map(inspectAliases);
      return { valid: documents.every((doc) => !doc.issues.length), documents };
    },
    [versionOption],
  ),
};
