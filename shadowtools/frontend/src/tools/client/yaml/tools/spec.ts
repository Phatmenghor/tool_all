/* Option metadata and adapter for the YAML workspace engines. */
import { Opts } from "../../shared/opts";
import { TextOut, type EngineResult, type ReportData, type ReportEngine } from "../../shared/report";
import type { YamlVersion } from "../core";

export interface YamlOption {
  name: string;
  type: "textarea" | "text" | "number" | "boolean" | "password" | "select";
  default?: string | number | boolean;
  required?: boolean;
  min?: number;
  max?: number;
  values?: readonly string[];
}

export interface YamlTool {
  files?: { label: string; accept: string[]; min: number; max: number };
  options: readonly YamlOption[];
  run: ReportEngine;
}

export const sourceOption: YamlOption = { name: "source", type: "textarea", required: true };
export const versionOption: YamlOption = { name: "version", type: "select", default: "1.2", values: ["1.2", "1.1"] };
export const indentOption: YamlOption = { name: "indent", type: "number", default: 2, min: 1, max: 8 };

export function versionOf(options: Opts): YamlVersion {
  return options.choice("version", ["1.1", "1.2"], "1.2");
}

export function yamlText(text: string, meta?: ReportData): TextOut {
  return new TextOut(text, "result.yaml", "application/yaml", meta);
}

export function fromText(
  run: (source: string, options: Opts) => EngineResult | Promise<EngineResult>,
  options: readonly YamlOption[] = [],
): YamlTool {
  return {
    options: [sourceOption, ...options],
    run: ({ options, text }) => {
      const opts = new Opts(options);
      return run(text || opts.str("source", "") || "", opts);
    },
  };
}
