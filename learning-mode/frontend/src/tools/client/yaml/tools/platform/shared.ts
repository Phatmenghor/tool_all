/* Shared contracts for local configuration generators and validators. */
import { runtimeT } from "@/i18n/runtime";
import type messages from "@/i18n/messages/parts/yaml-platform.en.json";
import { Opts } from "../../../shared/opts";
import { ClientToolError } from "../../../shared/report";
import { stringifyYaml, yamlValues } from "../../core";
import { fromText, yamlText, type YamlOption, type YamlTool } from "../spec";

export type Mapping = Record<string, unknown>;
export type Finding = { severity: "error" | "warning"; path: string; message: string };
export const mapping = (value: unknown): value is Mapping => value !== null && typeof value === "object" && !Array.isArray(value);
export const map = (value: unknown): Mapping => (mapping(value) ? value : {});
export const list = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);
export const field = (name: string, value: string | number | boolean, values?: readonly string[]): YamlOption => ({
  name,
  type: values ? "select" : typeof value === "number" ? "number" : typeof value === "boolean" ? "boolean" : "text",
  default: value,
  ...(values ? { values } : {}),
});
export const numberField = (name: string, value: number, min: number, max: number): YamlOption => ({
  name,
  type: "number",
  default: value,
  min,
  max,
});
export const area = (name: string, value: string): YamlOption => ({ name, type: "textarea", default: value });
export const fail = (message: string): never => {
  throw new ClientToolError("INVALID_YAML_CONFIG", message);
};
export const str = (options: Opts, key: string, fallback: string) => options.str(key, fallback, false, null, 8192) ?? fallback;

export function integer(options: Opts, key: string, fallback: number, min: number, max: number): number {
  const value = options.num(key, fallback, min, max);
  if (value === null || !Number.isInteger(value)) return fail(platformMessage("fieldInteger", { field: key }));
  return value;
}

export function single(source: string): unknown {
  const values = yamlValues(source);
  if (values.length !== 1) return fail(platformMessage("provideExactlyOneYAMLDocument"));
  return values[0];
}

export function object(value: unknown, path: string): Mapping {
  if (!mapping(value)) return fail(platformMessage("fieldMapping", { field: path }));
  return value;
}

export const optionMap = (options: Opts, key: string, value = "{}") => object(single(str(options, key, value)), key);
export const finding = (path: string, message: string, severity: Finding["severity"] = "error"): Finding => ({ severity, path, message });
export const report = (findings: Finding[], summary: Mapping = {}) => ({
  valid: findings.every(({ severity }) => severity !== "error"),
  ...summary,
  findings,
});

export function generator(fields: readonly YamlOption[], build: (options: Opts) => unknown): YamlTool {
  return { options: fields, run: ({ options }) => yamlText(stringifyYaml(build(new Opts(options)))) };
}

export function validation(
  check: (value: unknown, options: Opts) => Finding[] | Promise<Finding[]>,
  options: readonly YamlOption[] = [],
): YamlTool {
  return fromText(async (source, settings) => report(await check(single(source), settings)), options);
}

export function unknownKeys(value: Mapping, allowed: readonly string[], path: string): Finding[] {
  return Object.keys(value)
    .filter((key) => !allowed.includes(key) && !key.startsWith("x-"))
    .map((key) => finding(path + "/" + key, platformMessage("unknownKey")));
}

export function platformMessage(key: keyof typeof messages.yamlTools.platform, vars?: Record<string, string | number>): string {
  return runtimeT(`yamlTools.platform.${key}`, vars);
}
