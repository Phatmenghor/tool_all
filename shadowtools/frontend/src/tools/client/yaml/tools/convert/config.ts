/* Flat properties, dotenv and sectioned INI adapters. */
import { fromProperties, guess, propEsc } from "../../../json/formats";
import { fromText, type YamlTool } from "../spec";
import { checkSource, converted, invalid, isMapping, single, versionOption, writeYaml } from "./shared";

const autoTypes = { name: "autoTypes", type: "boolean", default: false } as const;
const dotenvName = /^[A-Za-z_][A-Za-z0-9_]*$/;
const iniKey = /^[^\r\n\t=;#[\]\x00]+$/;

/** Records a flat key without letting duplicate mappings replace earlier values. */
function put(record: Map<string, unknown>, key: string, value: unknown) {
  if (record.has(key)) invalid("duplicateKey");
  record.set(key, value);
}

function flatten(value: unknown, separator: string) {
  if (!isMapping(value)) invalid("mapping");
  const entries = new Map<string, unknown>();
  function visit(prefix: string, item: unknown) {
    if (Array.isArray(item) || isMapping(item)) {
      const pairs = Object.entries(item);
      if (!pairs.length) invalid("flatCollection");
      for (const [key, child] of pairs) visit(`${prefix}${separator}${key}`, child);
    } else put(entries, prefix, item);
  }
  for (const [key, item] of Object.entries(value)) visit(key, item);
  return entries;
}

function scalarText(value: unknown): string {
  if (value instanceof Date) return value.toISOString();
  if (isMapping(value) || Array.isArray(value)) invalid("mapping");
  return String(value ?? "");
}

function envEncode(value: string): string {
  return JSON.stringify(value).replace(/[$`]/g, "\\$&");
}

function envDecode(value: string): string {
  if (value.startsWith('"')) {
    const quoted = /^("(?:[^"\\]|\\.)*")(?:[ \t]+#.*)?$/.exec(value);
    if (!quoted) invalid("envSyntax");
    try {
      // Strip a single escape from shell metacharacters without misreading escaped backslashes.
      const literal = quoted[1].replace(/\\./g, (escape) => (escape === "\\$" || escape === "\\`" ? escape[1] : escape));
      const parsed: unknown = JSON.parse(literal);
      if (typeof parsed === "string") return parsed;
    } catch {
      invalid("envSyntax");
    }
    return invalid("envSyntax");
  }
  if (value.startsWith("'")) {
    const quoted = /^'([^']*)'(?:[ \t]+#.*)?$/.exec(value);
    if (!quoted) invalid("envSyntax");
    return quoted[1];
  }
  const comment = value.search(/\s#/);
  return (comment < 0 ? value : value.slice(0, comment)).trimEnd();
}

function readEnv(source: string, auto: boolean): unknown {
  const entries = new Map<string, unknown>();
  for (const line of checkSource(source)
    .replace(/^\uFEFF/, "")
    .split(/\r?\n/)) {
    const assignment = line.trim();
    if (!assignment || assignment.startsWith("#")) continue;
    const equal = assignment.indexOf("=");
    if (equal === -1) invalid("envSyntax");
    const key = assignment
      .slice(0, equal)
      .trim()
      .replace(/^export[ \t]+/, "");
    if (!dotenvName.test(key)) invalid("envSyntax");
    const value = assignment.slice(equal + 1).trim();
    put(entries, key, guess(envDecode(value), auto && !/^['"]/.test(value)));
  }
  return Object.fromEntries(entries);
}

function iniDocument(source: string, auto: boolean) {
  const root = new Map<string, unknown>();
  let current = root;
  for (const line of checkSource(source)
    .replace(/^\uFEFF/, "")
    .split(/\r?\n/)) {
    const clean = line.trim();
    if (!clean || /^[;#]/.test(clean)) continue;
    const section = /^\[([^\]]+)\]$/.exec(clean);
    if (section) {
      if (!iniKey.test(section[1])) invalid("iniSyntax");
      current = new Map();
      put(root, section[1], current);
      continue;
    }
    const pair = /^([^=]+)=(.*)$/.exec(clean);
    if (!pair || !iniKey.test(pair[1].trim())) invalid("iniSyntax");
    const value = pair[2].trim();
    let cell: unknown;
    if (value.startsWith('"')) {
      try {
        cell = JSON.parse(value);
      } catch {
        invalid("iniSyntax");
      }
      if (typeof cell !== "string") invalid("iniSyntax");
    } else cell = guess(value, auto);
    put(current, pair[1].trim(), cell);
  }
  return Object.fromEntries([...root].map(([key, value]) => [key, value instanceof Map ? Object.fromEntries(value) : value]));
}

function iniOutput(input: unknown): string {
  if (!isMapping(input)) invalid("mapping");
  const direct: string[] = [];
  const sections: string[][] = [];
  const token = (key: string): string => {
    if (!iniKey.test(key) || key.trim() !== key) invalid("iniSyntax");
    return key;
  };
  for (const [key, value] of Object.entries(input)) {
    if (isMapping(value)) {
      sections.push([
        `[${token(key)}]`,
        ...Object.entries(value).map(([name, item]) => `${token(name)}=${JSON.stringify(scalarText(item))}`),
      ]);
    } else direct.push(`${token(key)}=${JSON.stringify(scalarText(value))}`);
  }
  return (
    [direct, ...sections]
      .filter((lines) => lines.length)
      .map((lines) => lines.join("\n"))
      .join("\n\n") + "\n"
  );
}

const propertiesOut = fromText(
  (source, opts) => {
    const { value, changes } = single(source, opts);
    const lines = [...flatten(value, ".")].map(([key, item]) => `${propEsc(key, true)}=${propEsc(scalarText(item), false)}`);
    changes.add("flatText");
    return converted(lines.join("\n") + "\n", "app.properties", "text/plain", changes);
  },
  [versionOption()],
);

const propertiesIn = fromText(
  (source, opts) => {
    const entries = new Map<string, unknown>();
    const input = checkSource(source);
    let pairs: [string, string][];
    try {
      pairs = fromProperties(input);
    } catch {
      invalid("propertiesSyntax");
    }
    for (const [key, item] of pairs) put(entries, key, guess(item, opts.bool("autoTypes")));
    return writeYaml(Object.fromEntries(entries), [opts.bool("autoTypes") ? "inferredTypes" : "flatText"]);
  },
  [autoTypes],
);

const envOut = fromText(
  (source, opts) => {
    const { value, changes } = single(source, opts);
    const lines = [...flatten(value, "_")].map(([key, item]) => {
      if (!dotenvName.test(key)) invalid("envKey");
      return `${key}=${envEncode(scalarText(item))}`;
    });
    changes.add("flatText");
    changes.add("envProfile");
    return converted(lines.join("\n") + "\n", "settings.env", "text/plain", changes);
  },
  [versionOption()],
);

const envIn = fromText((source, opts) => writeYaml(readEnv(source, opts.bool("autoTypes")), ["envProfile"]), [autoTypes]);

const iniOut = fromText(
  (source, opts) => {
    const { value, changes } = single(source, opts);
    changes.add("iniText");
    return converted(iniOutput(value), "settings.ini", "text/plain", changes);
  },
  [versionOption()],
);

const iniIn = fromText(
  (source, opts) => writeYaml(iniDocument(source, opts.bool("autoTypes")), [opts.bool("autoTypes") ? "inferredTypes" : "iniText"]),
  [autoTypes],
);

export const configConversions = {
  "yaml-to-properties": propertiesOut,
  "properties-to-yaml": propertiesIn,
  "yaml-to-env": envOut,
  "env-to-yaml": envIn,
  "yaml-to-ini": iniOut,
  "ini-to-yaml": iniIn,
} satisfies Record<string, YamlTool>;
