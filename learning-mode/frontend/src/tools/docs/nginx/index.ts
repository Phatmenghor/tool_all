/* Nginx Tools documentation: one array per group, spread into NGINX_DOCS. The second docs batch only adds its groups here. */
import type { ToolDoc } from "../types";
import { CONFIGURATION_DOCS } from "./configuration";
import { REVERSE_PROXY_DOCS } from "./reverse-proxy";
import { SECURITY_DOCS } from "./security";
import { PERFORMANCE_DOCS } from "./performance";
import { LOGGING_DOCS } from "./logging";
import { TESTING_DOCS } from "./testing";
import { DEPLOYMENT_DOCS } from "./deployment";

export const NGINX_DOCS: readonly ToolDoc[] = [
  ...CONFIGURATION_DOCS,
  ...REVERSE_PROXY_DOCS,
  ...SECURITY_DOCS,
  ...PERFORMANCE_DOCS,
  ...LOGGING_DOCS,
  ...TESTING_DOCS,
  ...DEPLOYMENT_DOCS,
];
