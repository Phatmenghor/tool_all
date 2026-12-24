/* API Tools: http. The 27 HTTP tools live in http-headers.ts, http-misc.ts and http-network.ts; the shared engine is core/http.ts. */
import type { ApiToolMap } from "../core/spec";
import { HTTP_HEADER_TOOLS } from "./http-headers";
import { HTTP_MISC_TOOLS } from "./http-misc";
import { HTTP_NETWORK_TOOLS } from "./http-network";

export const HTTP_TOOLS: ApiToolMap = { ...HTTP_HEADER_TOOLS, ...HTTP_MISC_TOOLS, ...HTTP_NETWORK_TOOLS };
