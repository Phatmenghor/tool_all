/* Color Tools client engine registry: 13 groups, each a table of ColorTool specs (options + engine). */
import type { ReportEngine } from "../shared/report";
import type { ColorTool } from "./core/spec";
import { a11yTools } from "./tools/a11y";
import { analyzeTools } from "./tools/analyze";
import { chartTools } from "./tools/charts";
import { convertTools } from "./tools/convert";
import { cssTools } from "./tools/css";
import { gradientTools } from "./tools/gradient";
import { imageTools } from "./tools/image";
import { ioTools } from "./tools/io";
import { mixTools } from "./tools/mix";
import { paletteTools } from "./tools/palette";
import { pickTools } from "./tools/pick";
import { referenceTools } from "./tools/reference";
import { themeTools } from "./tools/theme";

export const COLOR_TOOLS: Record<string, ColorTool> = {
  ...pickTools,
  ...convertTools,
  ...paletteTools,
  ...gradientTools,
  ...mixTools,
  ...a11yTools,
  ...imageTools,
  ...cssTools,
  ...themeTools,
  ...analyzeTools,
  ...chartTools,
  ...ioTools,
  ...referenceTools,
};

export const COLOR_ENGINES: Record<string, ReportEngine> = Object.fromEntries(
  Object.entries(COLOR_TOOLS).map(([slug, spec]) => [slug, spec.run]),
);
