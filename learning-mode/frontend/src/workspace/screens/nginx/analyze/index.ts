/* Screens of the analyzer, log and diagnostic Nginx tools: every tool shows its ScanReport; log tools also get a file picker. */
import { registerToolScreen } from "../../../registry";
import type { ToolScreen } from "../../../lib/types";
import { NGINX_LOG_SLUGS } from "@/tools/client/nginx/logs/slugs";
import { SCAN_TOOLS } from "@/tools/client/nginx/scan-tools";
import { LogInput } from "../logs/log-input";
import { ScanOutput } from "./report-view";

for (const t of SCAN_TOOLS) {
  const log = NGINX_LOG_SLUGS.has(t.slug);
  const screen: ToolScreen = {
    ...(log ? { layout: "editor-output", textOnly: true } : {}),
    live: false,
    ...(t.inline?.length ? { inlineOptions: t.inline } : {}),
    ...(t.basic?.length ? { basicOptions: t.basic } : {}),
    inputLanguage: "text",
    outputLanguage: "json",
    panels: { output: (p) => ScanOutput(p), ...(log ? { input: (p) => LogInput(p) } : {}) },
  };
  registerToolScreen(t.slug, screen);
}
