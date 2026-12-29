/* JWT Tools client engine registry: 251 tools in 13 groups, all processed locally in the browser. */
import type { ReportEngine } from "../shared/report";
import type { JwtTool } from "./core/spec";
import { algorithmTools } from "./tools/algorithms";
import { claimsTools } from "./tools/claims";
import { decodeTools } from "./tools/decode";
import { extraTools } from "./tools/extra";
import { integrationTools } from "./tools/integration";
import { jweTools } from "./tools/jwe";
import { jwkTools } from "./tools/jwk";
import { jwsTools } from "./tools/jws";
import { keyTools } from "./tools/keys";
import { oauthTools } from "./tools/oauth";
import { securityTools } from "./tools/security";
import { testingTools } from "./tools/testing";
import { validateTools } from "./tools/validate";
import { khReport } from "./core/kh-report";
import { referenceTools } from "./reference";

const RAW_TOOLS: Record<string, JwtTool> = {
  ...decodeTools,
  ...validateTools,
  ...algorithmTools,
  ...claimsTools,
  ...jwsTools,
  ...jweTools,
  ...jwkTools,
  ...keyTools,
  ...oauthTools,
  ...securityTools,
  ...integrationTools,
  ...testingTools,
  ...referenceTools,
  ...extraTools,
};

/** Every engine is wrapped once: in Khmer mode the fixed sentences of its JSON report are translated (core/kh-report.ts). */
export const JWT_TOOLS: Record<string, JwtTool> = Object.fromEntries(
  Object.entries(RAW_TOOLS).map(([slug, spec]) => [slug, { ...spec, run: async (ctx) => khReport(await spec.run(ctx)) } as JwtTool]),
);

export const JWT_ENGINES: Record<string, ReportEngine> = Object.fromEntries(
  Object.entries(JWT_TOOLS).map(([slug, spec]) => [slug, spec.run]),
);
