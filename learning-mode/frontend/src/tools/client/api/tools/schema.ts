/* API Tools: schema and data validation group (22 tools). Part 1 JSON Schema + contracts, part 2 payload tools. */
import type { ApiToolMap } from "../core/spec";
import { SCHEMA_CONTRACT_TOOLS, SCHEMA_JSON_TOOLS } from "./schema-json";
import { SCHEMA_PAYLOAD_TOOLS } from "./schema-payload";

export const SCHEMA_TOOLS: ApiToolMap = { ...SCHEMA_JSON_TOOLS, ...SCHEMA_CONTRACT_TOOLS, ...SCHEMA_PAYLOAD_TOOLS };
