/* Registry of the analyzer, log and diagnostic Nginx tools: option specs (for the screens and the seed) and browser engines that also receive files and progress. */
import type { ClientToolInput } from "@/tools/types";
import type { EngineResult, ReportEngine } from "../shared/report";
import { khEngine } from "./kh";
import type { OptSpec } from "./tools/common";

export interface ScanToolDef {
  slug: string;
  name: string;
  group: "Security" | "Performance" | "Logging & Monitoring" | "Testing & Diagnostics";
  /** What kind of tool it is (filters on the category page). */
  kind: "analyzer" | "checker";
  options: OptSpec[];
  /** Options shown first in the popover. */
  basic?: string[];
  /** Options that stay visible above the editor (mode switch, target). */
  inline?: string[];
  inputLanguage?: "nginx" | "text";
  /** Sample for the main text box (also the first example of the tool). */
  sample?: { label: string; options: Record<string, unknown> };
  run: (input: ClientToolInput) => Promise<EngineResult> | EngineResult;
}

export const SCAN_TOOLS: ScanToolDef[] = [];

/** Register one tool (called by the family files). */
export function defineScanTool(def: ScanToolDef): ScanToolDef {
  SCAN_TOOLS.push(def);
  return def;
}

/** slug -> engine, built lazily so the family files can register first. */
export function scanEngines(): Record<string, ReportEngine> {
  return Object.fromEntries(SCAN_TOOLS.map((d) => [d.slug, khEngine((input: ClientToolInput) => d.run(input))]));
}
