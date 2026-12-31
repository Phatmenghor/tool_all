/* Shared engines for the YAML conversion group. */
import type { YamlTool } from "../spec";
import { configConversions } from "./config";
import { structuredConversions } from "./structured";
import { tabularConversions } from "./tabular";

export const conversionTools: Record<string, YamlTool> = {
  ...configConversions,
  ...structuredConversions,
  ...tabularConversions,
};
