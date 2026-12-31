/* API Tools: OpenAPI and Swagger tools (34 slugs). Engines live in core/openapi*.ts; definitions are split over openapi-a.ts and openapi-b.ts. */
import type { ApiToolMap } from "../core/spec";
import { OPENAPI_TOOLS_A } from "./openapi-a";
import { OPENAPI_TOOLS_B } from "./openapi-b";

export const OPENAPI_TOOLS: ApiToolMap = { ...OPENAPI_TOOLS_A, ...OPENAPI_TOOLS_B };
