/* Detection, validation and analysis tools (30 slugs of the "detection-validation-and-analysis" group). */
import type { EncTool } from "../core/spec";
import { checkTools } from "./analysis-checks";
import { detectTools } from "./analysis-detect";
import { sizeTools } from "./analysis-size";
import { textTools } from "./analysis-text";
import { validateTools } from "./analysis-validate";

export const ANALYSIS_TOOLS: Record<string, EncTool> = { ...detectTools, ...validateTools, ...sizeTools, ...textTools, ...checkTools };
