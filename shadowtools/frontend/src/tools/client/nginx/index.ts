/* Nginx Tools: every tool of the nginx-tools category as a browser engine, plus the option specs for the screens and the seed. */
import type { ReportEngine } from "../shared/report";
import { TOOLS, makeCtx, type ToolDef } from "./tools/common";
import "./tools/configuration";
import "./tools/proxy";
import "./tools/security";
import "./tools/performance";
import "./tools/deployment";
import "./tools/testers";
import "./tools/logging";
import { SCAN_ENGINES } from "./scan-tools";

export { TOOLS } from "./tools/common";
export type { ToolDef } from "./tools/common";

export const NGINX_ENGINES: Record<string, ReportEngine> = {
  ...Object.fromEntries(
    TOOLS.map((def: ToolDef) => [def.slug, (input: { options: Record<string, unknown> }) => def.run(makeCtx(def, input.options))]),
  ),
  ...SCAN_ENGINES,
};

export { SCAN_TOOLS } from "./scan-tools";

export { validate } from "./validator";
export { formatConfig } from "./printer/formatter";
