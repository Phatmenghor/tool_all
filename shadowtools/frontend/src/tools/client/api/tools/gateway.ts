/* API Tools: API Gateway & Integration (22 tools across Kong, APISIX, Traefik, Envoy, Nginx, Spring Cloud Gateway). */
import type { ApiToolMap } from "../core/spec";
import { GATEWAY_PLATFORM_TOOLS } from "./gateway-platforms";
import { GATEWAY_POLICY_TOOLS } from "./gateway-policies";

export const GATEWAY_TOOLS: ApiToolMap = {
  ...GATEWAY_PLATFORM_TOOLS,
  ...GATEWAY_POLICY_TOOLS,
};
