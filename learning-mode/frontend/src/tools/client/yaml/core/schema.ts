/* Offline JSON Schema validation with bounded user-supplied schemas. */
import type { AnySchema } from "ajv";
import { createSchemaValidator } from "../../shared/schema";
import { yamlError } from "./index";

export function jsonInput(text: string, limit = 200_000): unknown {
  if (text.length > limit) yamlError("size", { limit });
  try {
    return JSON.parse(text);
  } catch {
    yamlError("json");
  }
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return (
    value !== null &&
    typeof value === "object" &&
    (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null)
  );
}

export function compileLocalYamlSchema(source: string) {
  const schema = jsonInput(source, 25_000);
  if (typeof schema !== "boolean" && !isRecord(schema)) yamlError("schema");
  const pending: [unknown, number][] = [[schema, 0]];
  let count = 0;
  while (pending.length) {
    const [node, depth] = pending.pop()!;
    if (++count > 2_000 || depth > 24) yamlError("schema");
    if (Array.isArray(node)) {
      for (const child of node) pending.push([child, depth + 1]);
    } else if (isRecord(node)) {
      for (const [key, value] of Object.entries(node)) {
        if ((key === "$ref" || key === "$dynamicRef") && (typeof value !== "string" || !value.startsWith("#")))
          yamlError("schemaReference");
        // Hostile regular expressions can block the browser's main thread. Only bounded literal patterns are evaluated.
        if (key === "pattern" && (typeof value !== "string" || !/^\^?[\p{L}\p{N} _-]{1,80}\$?$/u.test(value))) yamlError("schemaPattern");
        if (key === "patternProperties") yamlError("schemaPattern");
        pending.push([value, depth + 1]);
      }
    }
  }
  const declared = isRecord(schema) ? schema.$schema : undefined;
  const draft =
    typeof declared === "string" && /draft-07\/schema#?$/.test(declared)
      ? "draft-07"
      : typeof declared === "string" && /draft\/2019-09\/schema#?$/.test(declared)
        ? "2019-09"
        : "2020-12";
  try {
    return createSchemaValidator(draft, false).compile(schema as AnySchema);
  } catch (error) {
    yamlError("schemaCompile", { message: error instanceof Error ? error.message.slice(0, 240) : String(error) });
  }
}
