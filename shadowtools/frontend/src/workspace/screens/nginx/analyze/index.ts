/* Screens of the analyzer, log and diagnostic Nginx tools: every tool shows its ScanReport; log tools also get a file picker. */
import { registerToolScreen } from "../../../registry";
import type { ToolScreen } from "../../../lib/types";
import { SCAN_TOOLS } from "@/tools/client/nginx/scan-tools";
import { LogInput } from "../logs/log-input";
import { ScanOutput } from "./report-view";

const LOG_SLUGS = new Set([
  "nginx-access-log-analyzer",
  "nginx-error-log-analyzer",
  "nginx-http-status-code-analyzer",
  "nginx-request-traffic-analyzer",
  "nginx-response-time-analyzer",
  "nginx-ip-traffic-analyzer",
  "nginx-upstream-response-analyzer",
  "nginx-suspicious-request-analyzer",
]);

for (const t of SCAN_TOOLS) {
  const log = LOG_SLUGS.has(t.slug);
  const screen: ToolScreen = {
    ...(t.inline?.length ? { inlineOptions: t.inline } : {}),
    ...(t.basic?.length ? { basicOptions: t.basic } : {}),
    inputLanguage: "text",
    outputLanguage: "json",
    panels: { output: (p) => ScanOutput(p), ...(log ? { input: (p) => LogInput(p) } : {}) },
  };
  registerToolScreen(t.slug, screen);
}
