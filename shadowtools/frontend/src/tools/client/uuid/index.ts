/* UUID & ID Generators engine registry: every family exports typed IdTool specs; engines derive from them. */
import type { ReportEngine } from "../shared/report";
import { toEngine, type IdTool } from "./core/spec";
import { barcodeTools } from "./tools/barcode";
import { bulkTools } from "./tools/bulk";
import { businessTools } from "./tools/business";
import { codeTools } from "./tools/code";
import { databaseTools } from "./tools/database";
import { distAnalysisTools } from "./tools/dist-analysis";
import { distGenTools } from "./tools/dist-gen";
import { learnTools } from "./tools/learn";
import { randomTools } from "./tools/random";
import { uuidAnalysisTools } from "./tools/uuid-analysis";
import { uuidConvertTools } from "./tools/uuid-convert";
import { uuidGenTools } from "./tools/uuid-gen";

export const UUID_TOOLS: Record<string, IdTool> = {
  ...uuidGenTools,
  ...uuidAnalysisTools,
  ...uuidConvertTools,
  ...distGenTools,
  ...distAnalysisTools,
  ...randomTools,
  ...businessTools,
  ...databaseTools,
  ...barcodeTools,
  ...bulkTools,
  ...codeTools,
  ...learnTools,
};

export const UUID_ENGINES: Record<string, ReportEngine> = Object.fromEntries(
  Object.entries(UUID_TOOLS).map(([slug, t]) => [slug, toEngine(t)]),
);
