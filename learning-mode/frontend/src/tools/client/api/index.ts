/* API Tools client engine registry: every tool of docs/api-tools-manifest.json (one ApiTool per slug). */
import { pickSlugs, type ReportEngine } from "../shared/report";
import { CLIENT_CATEGORY_SLUGS } from "../slugs";
import type { ApiToolMap } from "./core/spec";
import { CURL_TOOLS } from "./tools/curl";
import { CODEGEN_TOOLS } from "./tools/codegen-tools";
import { REQUEST_TOOLS } from "./tools/request-testing";
import { HTTP_TOOLS } from "./tools/http";
import { AUTH_TOOLS } from "./tools/auth";
import { SECURITY_TOOLS } from "./tools/security";
import { OPENAPI_TOOLS } from "./tools/openapi";
import { COLLECTION_TOOLS } from "./tools/collections";
import { DOC_TOOLS } from "./tools/docs-tools";
import { REST_TOOLS } from "./tools/rest-design";
import { GRAPHQL_TOOLS } from "./tools/graphql";
import { SOAP_TOOLS } from "./tools/soap";
import { WEBHOOK_TOOLS } from "./tools/webhook";
import { REALTIME_TOOLS } from "./tools/realtime";
import { GRPC_TOOLS } from "./tools/grpc";
import { MOCK_TOOLS } from "./tools/mock";
import { SCHEMA_TOOLS } from "./tools/schema";
import { PERF_TOOLS } from "./tools/perf";
import { GATEWAY_TOOLS } from "./tools/gateway";
import { TESTGEN_TOOLS } from "./tools/testgen";
import { REFERENCE_TOOLS } from "./reference";
import { localizeApi } from "./core/kh";

const ALL_API_TOOLS: ApiToolMap = {
  ...CURL_TOOLS,
  ...CODEGEN_TOOLS,
  ...REQUEST_TOOLS,
  ...HTTP_TOOLS,
  ...AUTH_TOOLS,
  ...SECURITY_TOOLS,
  ...OPENAPI_TOOLS,
  ...COLLECTION_TOOLS,
  ...DOC_TOOLS,
  ...REST_TOOLS,
  ...GRAPHQL_TOOLS,
  ...SOAP_TOOLS,
  ...WEBHOOK_TOOLS,
  ...REALTIME_TOOLS,
  ...GRPC_TOOLS,
  ...MOCK_TOOLS,
  ...SCHEMA_TOOLS,
  ...PERF_TOOLS,
  ...GATEWAY_TOOLS,
  ...TESTGEN_TOOLS,
  ...REFERENCE_TOOLS,
};

/** Every tool with its report prose localized once (Khmer pages only; English output is unchanged). */
export const API_TOOLS: ApiToolMap = Object.fromEntries(
  Object.entries(ALL_API_TOOLS).map(([slug, tool]) => [
    slug,
    { ...tool, run: async (input) => localizeApi(await tool.run(input), input.options.language !== "en") },
  ]),
);

/** Slugs owned by other families (XML, Crypto, JWT, Encoding) are linked, not re-implemented here. */
export const API_ENGINES: Record<string, ReportEngine> = pickSlugs(
  Object.fromEntries(Object.entries(API_TOOLS).map(([slug, tool]) => [slug, tool.run])),
  CLIENT_CATEGORY_SLUGS["api-tools"],
);
