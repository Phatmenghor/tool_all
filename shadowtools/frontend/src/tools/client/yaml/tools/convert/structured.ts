/* JSON, TOML and source-model conversions preserve supported scalar values. */
import { parse as parseToml, stringify as stringifyToml, TomlDate } from "smol-toml";
import { Opts, dumpJson, textIn } from "../../../shared/opts";
import { PyFloat } from "../../../shared/py";
import { isDict, loadJson, PyDict, type PyVal } from "../../../shared/pyjson";
import { TextOut } from "../../../shared/report";
import { YAML_LIMITS } from "../../core";
import { fromText, type YamlTool } from "../spec";
import {
  checkSource,
  converted,
  indentOption,
  invalid,
  isMapping,
  message,
  readYaml,
  single,
  sortKeysOption,
  transform,
  versionOption,
  writeYaml,
} from "./shared";

function plainJson(value: PyVal): unknown {
  if (value instanceof PyFloat) {
    if (!Number.isFinite(value.v)) invalid("numberJson");
    return value.v;
  }
  if (Array.isArray(value)) return value.map(plainJson);
  if (isDict(value)) return Object.fromEntries([...value].map(([key, item]) => [key, plainJson(item)]));
  return value;
}

function jsonValue(value: unknown, changes: Set<string>): PyVal {
  if (Array.isArray(value)) return value.map((item) => jsonValue(item, changes));
  if (isMapping(value)) {
    const object = new PyDict();
    for (const [key, item] of Object.entries(value)) object.set(key, jsonValue(item, changes));
    return object;
  }
  if (value instanceof Map) {
    changes.add("mapEntries");
    return [...value].map(([key, item]) => [jsonValue(key, changes), jsonValue(item, changes)]);
  }
  if (value instanceof Set) {
    changes.add("collectionTypes");
    return [...value].map((item) => jsonValue(item, changes));
  }
  if (value instanceof Uint8Array) {
    changes.add("collectionTypes");
    return [...value];
  }
  if (value instanceof Date) {
    changes.add("date");
    return value.toISOString();
  }
  if (typeof value === "number" && !Number.isFinite(value)) {
    changes.add("nonFinite");
    return String(value);
  }
  if (typeof value === "bigint") {
    changes.add("largeInteger");
    return value;
  }
  if (value == null || typeof value === "number" || typeof value === "string" || typeof value === "boolean") return value ?? null;
  return invalid("mapping");
}

const jsonIndent = { name: "indent", type: "select", values: ["2", "4", "8", "tab"], default: "2" } as const;

function legacyInput(text: string, opts: Opts, format: string): string {
  return checkSource(text || textIn(opts, "input", true, 200_000, format));
}

const jsonOut = fromText(
  (source, opts) => {
    const { values, changes } = readYaml(legacyInput(source, opts, "some YAML"), opts, "1.1");
    if (!values.length) invalid("singleDocument");
    if (values.length > 1) changes.add("documents");
    const value = jsonValue(values.length === 1 ? values[0] : values, changes);
    const indent = opts.choice("indent", jsonIndent.values, "2");
    const output = dumpJson(value, indent === "tab" ? "\t" : Number(indent), opts.bool("sortKeys")) + "\n";
    return converted(output, "converted.json", "application/json", changes, { documents: values.length });
  },
  [versionOption("1.1"), jsonIndent, sortKeysOption],
);

const jsonIn = fromText(
  (source, opts) => {
    const value = plainJson(loadJson(legacyInput(source, opts, "some JSON")));
    return writeYaml(value, [], {
      indent: Number(opts.choice("indent", ["2", "4"] as const, "2")),
      sortKeys: opts.bool("sortKeys"),
      version: opts.choice("version", ["1.1", "1.2"] as const, "1.1"),
    });
  },
  [versionOption("1.1"), indentOption, sortKeysOption],
);

const tomlOut = fromText(
  (source, opts) => {
    const { value, changes } = single(source, opts);
    if (!isMapping(value)) invalid("mapping");
    const toml = transform(value, (part) => {
      if (part === null || part === undefined) invalid("nullToml");
      if (typeof part === "bigint" && (part < -(1n << 63n) || part > (1n << 63n) - 1n)) invalid("numberToml");
      return part;
    }) as Record<string, unknown>;
    let text: string;
    try {
      text = stringifyToml(toml);
    } catch {
      return invalid("invalidToml");
    }
    return converted(text, "data.toml", "application/toml", changes);
  },
  [versionOption()],
);

const tomlIn = fromText((source) => {
  const changes = new Set<string>(["tomlPresentation"]);
  let normalized;
  try {
    const parsed = parseToml(checkSource(source), { integersAsBigInt: "asNeeded", maxDepth: YAML_LIMITS.depth });
    normalized = transform(parsed, (part) => {
      if (part instanceof TomlDate) {
        changes.add("tomlDate");
        return part.toISOString();
      }
      return part;
    });
  } catch {
    return invalid("invalidToml");
  }
  return writeYaml(normalized, changes);
});

const model = (language: string): YamlTool =>
  fromText(
    async (source, opts) => {
      const { value, changes } = single(source, opts);
      const rootName = opts.str("rootName", "YamlModel", false, null, 64)!;
      if (!/^[A-Z][A-Za-z0-9]*$/.test(rootName)) invalid("name");
      const adapted = transform(value, (item) => {
        if (typeof item === "bigint") {
          changes.add("modelInteger");
          return String(item);
        }
        const json = jsonValue(item, changes);
        if (isDict(json)) invalid("mapping");
        return json;
      });
      const { CODE_TOOLS } = await import("../../../json/codegen");
      const result = CODE_TOOLS[`json-to-${language}`](
        new Opts({
          input: JSON.stringify(isMapping(adapted) || Array.isArray(adapted) ? adapted : { value: adapted }),
          rootName,
          ...(language === "java" ? { jackson: false, singleFile: true } : {}),
          ...(language === "kotlin" ? { library: "none" } : {}),
          ...(language === "go" ? { package: "models" } : {}),
        }),
      );
      changes.add("model");
      const name = language === "java" ? `${rootName}.java` : result.filename;
      return new TextOut(result.text, name, result.mime, { ...result.meta, notes: [...changes].map(message) });
    },
    [versionOption(), { name: "rootName", type: "text", default: "YamlModel" }],
  );

export const structuredConversions = {
  "yaml-to-json": jsonOut,
  "json-to-yaml": jsonIn,
  "yaml-to-toml": tomlOut,
  "toml-to-yaml": tomlIn,
  "yaml-to-java": model("java"),
  "yaml-to-typescript": model("typescript"),
  "yaml-to-python": model("python"),
  "yaml-to-c-sharp": model("csharp"),
  "yaml-to-kotlin": model("kotlin"),
  "yaml-to-go": model("go"),
  "yaml-to-php": model("php"),
} satisfies Record<string, YamlTool>;
