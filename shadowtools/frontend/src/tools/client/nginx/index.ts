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
import { SCAN_ENGINES, SCAN_TOOLS } from "./scan-tools";
import { khEngine } from "./kh";
import { CHOICE_KH, HELP_KH, LABEL_KH } from "./tools/fields-kh";

export { TOOLS } from "./tools/common";
export type { ToolDef } from "./tools/common";

// Attach the Khmer field text; a missing entry falls back to English in the form.
for (const option of [...TOOLS, ...SCAN_TOOLS].flatMap((def) => def.options)) {
  if (LABEL_KH[option.label]) option.labelKh = LABEL_KH[option.label];
  if (option.help && HELP_KH[option.help]) option.helpKh = HELP_KH[option.help];
  // New objects: choice lists are shared between tools.
  if (option.options) option.options = option.options.map((c) => (CHOICE_KH[c.label] ? { ...c, labelKh: CHOICE_KH[c.label] } : c));
}

export const NGINX_ENGINES: Record<string, ReportEngine> = {
  ...Object.fromEntries(
    TOOLS.map((def: ToolDef) => [
      def.slug,
      khEngine((input: { options: Record<string, unknown> }) => def.run(makeCtx(def, input.options))),
    ]),
  ),
  ...SCAN_ENGINES,
};

export { SCAN_TOOLS } from "./scan-tools";

export { validate } from "./validator";
export { formatConfig } from "./printer/formatter";
