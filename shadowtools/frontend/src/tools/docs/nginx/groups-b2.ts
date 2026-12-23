/* Documentation batch 2: Performance, Logging & Monitoring, Testing & Diagnostics, Deployment & Integration (65 tools). */
import type { ToolDoc } from "../types";
import { PERFORMANCE_DOCS } from "./performance";
import { LOGGING_DOCS } from "./logging";
import { TESTING_DOCS } from "./testing";
import { DEPLOYMENT_DOCS } from "./deployment";

export const NGINX_DOCS_B2: readonly ToolDoc[] = [...PERFORMANCE_DOCS, ...LOGGING_DOCS, ...TESTING_DOCS, ...DEPLOYMENT_DOCS];
