/* Color Tools client engine registry: 13 groups, each a table of ColorTool specs (options + engine). */
import type { ReportEngine } from "../shared/report";
import type { ColorTool } from "./core/spec";
import { convertTools } from "./tools/convert";
import { gradientTools } from "./tools/gradient";
import { mixTools } from "./tools/mix";
import { paletteTools } from "./tools/palette";
import { pickTools } from "./tools/pick";

export const COLOR_TOOLS: Record<string, ColorTool> = {
  ...pickTools,
  ...convertTools,
  ...paletteTools,
  ...mixTools,
  ...gradientTools,
};

export const COLOR_ENGINES: Record<string, ReportEngine> = Object.fromEntries(Object.entries(COLOR_TOOLS).map(([slug, spec]) => [slug, spec.run]));
