/* XML engines, shared by the client registry and the verification runner. */
import type { ReportEngine } from "../shared/report";
import { analysisTools, editTools } from "./tools/edit";
import { convertTools } from "./tools/convert";
import { codeTools } from "./tools/code";
import { encryptionTools } from "./tools/encryption";
import { feedTools } from "./tools/feeds";
import { rpcTools } from "./tools/rpc";
import { processTools } from "./tools/process";
import { generationTools, integrationTools } from "./tools/protocol";
import { queryTools } from "./tools/query";
import { schemaTools } from "./tools/schema";
import { securityTools } from "./tools/security";
import type { XmlTool } from "./tools/spec";

export const XML_TOOLS: Record<string, XmlTool> = {
  ...analysisTools,
  ...editTools,
  ...convertTools,
  ...codeTools,
  ...encryptionTools,
  ...processTools,
  ...generationTools,
  ...integrationTools,
  ...feedTools,
  ...rpcTools,
  ...queryTools,
  ...securityTools,
  ...schemaTools,
};

export const XML_ENGINES: Record<string, ReportEngine> = Object.fromEntries(
  Object.entries(XML_TOOLS).map(([slug, spec]) => [slug, spec.run]),
);
