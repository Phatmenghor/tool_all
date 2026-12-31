/* All analyzer, log and diagnostic Nginx tools: importing this file registers them. */
import "./analyze/tools";
import "./diagnose/http-tools";
import "./diagnose/header-tools";
import "./diagnose/net-tools";
import "./diagnose/troubleshooter";
import "./logs/access-tools";
import "./logs/error-tools";
import { scanEngines, SCAN_TOOLS } from "./scan";

export { SCAN_TOOLS };
export type { ScanToolDef } from "./scan";

/** slug (nginx-...) -> engine, for the nginx tool engine table. */
export const SCAN_ENGINES = scanEngines();
