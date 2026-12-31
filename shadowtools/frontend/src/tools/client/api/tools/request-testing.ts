/* API Tools: group api-request-and-testing (30 tools). Network tools live in request-testing-net.ts, pure tools in -pure.ts, local inspectors in -local.ts. */
import type { ApiToolMap } from "../core/spec";
import { NET_TOOLS } from "./request-testing-net";
import { PURE_TOOLS } from "./request-testing-pure";
import { LOCAL_TOOLS } from "./request-testing-local";

export const REQUEST_TOOLS: ApiToolMap = { ...NET_TOOLS, ...PURE_TOOLS, ...LOCAL_TOOLS };
