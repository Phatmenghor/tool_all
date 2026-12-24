/* Typed XML option specs and result helpers. */
import { Opts } from "../../shared/opts";
import { TextOut, type EngineResult, type ReportEngine } from "../../shared/report";

export type XmlOption = {
  name: string;
  type: "textarea" | "text" | "number" | "boolean" | "password";
  default?: string | number | boolean;
  required?: boolean;
  min?: number;
  max?: number;
};

export interface XmlTool {
  files?: { label: string; accept: string[]; min: number; max: number };
  options: readonly XmlOption[];
  run: ReportEngine;
}

export const input: XmlOption = { name: "source", type: "textarea", required: true };
export const second: XmlOption = { name: "other", type: "textarea", required: true };
export const indent: XmlOption = { name: "indent", type: "number", default: 2, min: 0, max: 8 };
export const stripLayout: XmlOption = { name: "stripLayout", type: "boolean", default: false };
export const sortAttributes: XmlOption = { name: "sortAttributes", type: "boolean", default: false };
export const preserveCdata: XmlOption = { name: "preserveCdata", type: "boolean", default: true };

export function xmlText(text: string): TextOut {
  return new TextOut(text, "result.xml", "application/xml");
}

export function fromText(
  run: (source: string, options: Opts) => EngineResult | Promise<EngineResult>,
  options: readonly XmlOption[] = [],
): XmlTool {
  return {
    options: [input, ...options],
    run: ({ options, text }) => {
      const opts = new Opts(options);
      return run((text || opts.str("source", "")) ?? "", opts);
    },
  };
}
