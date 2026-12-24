/* YAML engines loaded by the client registry and verification runner. */
import type { ReportEngine } from "../shared/report";
import { convertTools as xmlConversions } from "../xml/tools/convert";
import { referenceTools } from "./reference";
import { conversionTools } from "./tools/convert";
import { analysisTools, editTools } from "./tools/edit";
import { generationTools } from "./tools/generate";
import { platformTools } from "./tools/platform";
import { processingTools } from "./tools/process";
import { queryTools } from "./tools/query";
import { securityTools } from "./tools/security";
import type { YamlTool } from "./tools/spec";

export const YAML_TOOLS: Record<string, YamlTool> = {
  ...editTools,
  ...analysisTools,
  ...conversionTools,
  "yaml-to-xml": xmlConversions["yaml-to-xml"],
  "xml-to-yaml": xmlConversions["xml-to-yaml"],
  ...queryTools,
  ...generationTools,
  ...processingTools,
  ...securityTools,
  ...platformTools,
  ...referenceTools,
};

const SHARED_WITH_OTHER_BUNDLES = new Set(["yaml-to-json", "json-to-yaml", "yaml-to-xml", "xml-to-yaml"]);

export const YAML_ENGINES: Record<string, ReportEngine> = Object.fromEntries(
  Object.entries(YAML_TOOLS)
    .filter(([slug]) => !SHARED_WITH_OTHER_BUNDLES.has(slug))
    .map(([slug, spec]) => [slug, spec.run]),
);
