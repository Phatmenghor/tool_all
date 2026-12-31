/* SQL Tools client engine registry: combines all 13 groups (248 new engines; 5 reused via existing/XML/YAML). */
import type { ReportEngine } from "../shared/report";
import type { SqlTool } from "./core/spec";
import { localizeSql } from "./core/kh";
import { formatTools } from "./tools/format";
import { analysisTools } from "./tools/analyze";
import { queryGenTools } from "./tools/query-gen";
import { ddlGenTools } from "./tools/ddl-gen";
import { convertTools } from "./tools/convert";
import { modelGenTools } from "./tools/models";
import { dialectTools } from "./tools/dialect";
import { dataGenTools } from "./tools/data-gen";
import { designTools } from "./tools/design";
import { perfTools } from "./tools/perf";
import { securityTools } from "./tools/security";
import { adminTools } from "./tools/admin";
import { playgroundTools } from "./tools/playground";
import { referenceTools } from "./reference";

const ALL_TOOLS: Record<string, SqlTool> = {
  ...formatTools,
  ...analysisTools,
  ...queryGenTools,
  ...ddlGenTools,
  ...convertTools,
  ...modelGenTools,
  ...dialectTools,
  ...dataGenTools,
  ...designTools,
  ...perfTools,
  ...securityTools,
  ...adminTools,
  ...playgroundTools,
  ...referenceTools,
};

/** Every tool with its report prose localized (Khmer pages only; English is unchanged). */
export const SQL_TOOLS: Record<string, SqlTool> = Object.fromEntries(
  Object.entries(ALL_TOOLS).map(([slug, spec]) => [
    slug,
    { ...spec, run: async (input) => localizeSql(await spec.run(input)) } satisfies SqlTool,
  ]),
);

export const SQL_ENGINES: Record<string, ReportEngine> = Object.fromEntries(
  Object.entries(SQL_TOOLS).map(([slug, spec]) => [slug, spec.run]),
);
