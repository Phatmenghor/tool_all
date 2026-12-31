/* YAML configuration, template and JSON Schema generation. */
import { isScalar, visit } from "yaml";
import { Opts } from "../../shared/opts";
import { parseJson } from "../../json/core";
import { sampleFromJsonSchema } from "../../json/schema";
import { TextOut } from "../../shared/report";
import { documentValue, parseYaml, stringifyDocuments, stringifyYaml, stringifyYamlStream, yamlError } from "../core";
import { schemaMessage } from "../core/kh";
import { compileLocalYamlSchema, isRecord } from "../core/schema";
import { fromText, versionOf, versionOption, yamlText, type YamlTool } from "./spec";

const schemaField = { name: "schema", type: "textarea", required: true } as const;
const variables = { name: "other", type: "textarea", required: true } as const;
const environments = ["dev", "stage", "prod"] as const;
const environment = { name: "environment", type: "select", values: environments, default: "dev" } as const;
const draft = "https://json-schema.org/draft/2020-12/schema";

function infer(value: unknown): Record<string, unknown> {
  if (value === null) return { type: "null" };
  if (typeof value === "number" && Number.isFinite(value)) return { type: Number.isInteger(value) ? "integer" : "number" };
  if (typeof value === "string" || typeof value === "boolean") return { type: typeof value };
  if (Array.isArray(value)) {
    const alternatives = [
      ...new Map(
        value.map((item) => {
          const schema = infer(item);
          return [JSON.stringify(schema), schema] as const;
        }),
      ).values(),
    ];
    return {
      type: "array",
      ...(alternatives.length ? { items: alternatives.length === 1 ? alternatives[0] : { anyOf: alternatives } } : {}),
    };
  }
  if (!isRecord(value)) yamlError("schemaData");
  const keys = Object.keys(value).sort();
  return {
    type: "object",
    properties: Object.fromEntries(keys.map((key) => [key, infer(value[key])])),
    ...(keys.length ? { required: keys } : {}),
  };
}

function overlay(base: Record<string, unknown>, override: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(
    [...new Set([...Object.keys(base), ...Object.keys(override)])].map((key) => {
      const left = Object.hasOwn(base, key) ? base[key] : undefined;
      const right = Object.hasOwn(override, key) ? override[key] : undefined;
      return [key, isRecord(left) && isRecord(right) ? overlay(left, right) : Object.hasOwn(override, key) ? right : left];
    }),
  );
}

const read = (source: string, options: Opts) => parseYaml(source, { version: versionOf(options) });
function one(source: string, options: Opts): unknown {
  const docs = read(source, options);
  if (docs.length !== 1) yamlError("singleDocument");
  return documentValue(docs[0]);
}

export const generationTools: Record<string, YamlTool> = {
  "yaml-schema-validator": fromText(
    (source, options) => {
      const validate = compileLocalYamlSchema(options.str("schema", null, true)!);
      const documents = read(source, options).map((doc, index) => {
        const data = documentValue(doc);
        infer(data); // Reject values outside the JSON data model.
        let valid: boolean;
        try {
          valid = validate(data) === true;
        } catch (error) {
          yamlError("schemaCompile", { message: error instanceof Error ? error.message.slice(0, 240) : String(error) });
        }
        return {
          document: index + 1,
          valid,
          errors: (validate.errors ?? []).map((item) => ({
            path: item.instancePath || "/",
            keyword: item.keyword,
            message: schemaMessage(item),
          })),
        };
      });
      return { valid: documents.every((doc) => doc.valid), documents };
    },
    [versionOption, schemaField],
  ),
  "yaml-generator": fromText(
    (source, options) => {
      const docs = read(source, options);
      return yamlText(stringifyYamlStream(docs.map(documentValue), versionOf(options)));
    },
    [versionOption],
  ),
  "yaml-sample-data-generator": fromText((source) => {
    const validator = compileLocalYamlSchema(source);
    const root = parseJson(source).value;
    const data = sampleFromJsonSchema(root, root);
    if (validator(data) !== true) yamlError("schemaSample");
    return yamlText(stringifyYaml(data));
  }),
  "yaml-schema-generator": fromText(
    (source, options) => {
      const schema = { $schema: draft, ...infer(one(source, options)) };
      return new TextOut(JSON.stringify(schema, null, 2) + "\n", "schema.json", "application/schema+json");
    },
    [versionOption],
  ),
  "yaml-template-generator": fromText(
    (source, options) => {
      const docs = read(source, options);
      const values = one(options.str("other", null, true)!, options);
      if (!isRecord(values)) yamlError("mapping");
      let size = 0;
      for (const doc of docs)
        visit(doc, {
          Scalar: (key, node) => {
            if (key === "key" || typeof node.value !== "string") return;
            const placeholder = /\{\{\s*([\w.-]+)\s*\}\}/g;
            const literal = /^\{\{\s*([\w.-]+)\s*\}\}$/.exec(node.value);
            const get = (name: string) => {
              if (!Object.hasOwn(values, name)) yamlError("variable", { name });
              return values[name];
            };
            if (literal && !isScalar(doc.createNode(get(literal[1])))) {
              return doc.createNode(get(literal[1]));
            }
            const updated = literal
              ? get(literal[1])
              : node.value.replace(placeholder, (_match, name: string) => {
                  const next = get(name);
                  if (next === null || typeof next === "object") yamlError("variableScalar", { name });
                  size += String(next).length;
                  if (size > 200_000) yamlError("size", { limit: 200_000 });
                  return String(next);
                });
            if (typeof updated === "string") size += updated.length;
            if (size > 200_000) yamlError("size", { limit: 200_000 });
            node.value = updated;
          },
        });
      return yamlText(stringifyDocuments(docs));
    },
    [versionOption, variables],
  ),
  "yaml-configuration-generator": fromText(
    (source, options) => {
      const value = one(source, options);
      if (!isRecord(value)) yamlError("mapping");
      return yamlText(stringifyYaml(value, { sortKeys: true }));
    },
    [versionOption],
  ),
  "yaml-environment-config-generator": fromText(
    (source, options) => {
      const value = one(source, options);
      if (!isRecord(value) || !isRecord(value.base)) yamlError("environment");
      const selected = options.choice("environment", environments, "dev");
      const extra = Object.hasOwn(value, selected) ? value[selected] : {};
      if (!isRecord(extra)) yamlError("environment");
      return yamlText(stringifyYaml(overlay(value.base, extra)));
    },
    [versionOption, environment],
  ),
  "yaml-application-config-generator": fromText(
    (source, options) => {
      const value = one(source, options);
      if (!isRecord(value) || typeof value.name !== "string" || !value.name.trim()) yamlError("appConfig");
      const port = value.port ?? 8080;
      if (typeof port !== "number" || !Number.isInteger(port) || port < 1 || port > 65535) yamlError("appConfig");
      const settings = value.settings ?? {};
      if (!isRecord(settings)) yamlError("appConfig");
      return yamlText(stringifyYaml({ application: { name: value.name, settings }, server: { port } }));
    },
    [versionOption],
  ),
  "yaml-multi-document-generator": fromText(
    (source, options) => {
      const value = one(source, options);
      if (!Array.isArray(value) || !value.length || value.length > 64) yamlError("documentList");
      return yamlText(value.map((item) => stringifyYaml(item)).join("---\n"), { documents: value.length });
    },
    [versionOption],
  ),
};
