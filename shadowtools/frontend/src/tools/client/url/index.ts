/* URL Tools engine registry: every module exports typed UrlTool specs; engines derive from them. */
import type { ReportEngine } from "../shared/report";
import { toEngine, type UrlTool } from "./core/spec";
import { builderTools } from "./tools/builders";
import { codeTools } from "./tools/code";
import { domainTools } from "./tools/domain";
import { encodingTools } from "./tools/encoding";
import { extractTools } from "./tools/extract";
import { formatTools } from "./tools/format";
import { learnTools } from "./tools/learn";
import { networkTools } from "./tools/network";
import { parsingTools } from "./tools/parsing";
import { protocolTools } from "./tools/protocols";
import { queryTools } from "./tools/query";
import { routingTools } from "./tools/routing";
import { securityTools } from "./tools/security";
import { seoTools } from "./tools/seo";
import { gapTools } from "./tools/gap-tools";
import { shortlinkTools } from "./tools/shortlink";
import { utmTools } from "./tools/utm";
import { validateTools } from "./tools/validate";

export const URL_TOOLS: Record<string, UrlTool> = {
  ...encodingTools,
  ...parsingTools,
  ...builderTools,
  ...queryTools,
  ...formatTools,
  ...validateTools,
  ...securityTools,
  ...seoTools,
  ...utmTools,
  ...extractTools,
  ...domainTools,
  ...routingTools,
  ...protocolTools,
  ...codeTools,
  ...learnTools,
  ...networkTools,
  ...shortlinkTools,
  ...gapTools,
};

export const URL_ENGINES: Record<string, ReportEngine> = Object.fromEntries(
  Object.entries(URL_TOOLS).map(([slug, t]) => [slug, toEngine(t)]),
);
