/* Docker Tools engine registry: every module exports typed DockerTool specs; engines derive from them. */
import type { ReportEngine } from "../shared/report";
import { toEngine, type DockerTool } from "./core/spec";
import { appDockerfileTools } from "./tools/appdockerfiles";
import { cicdTools } from "./tools/cicd";
import { cleanupTools } from "./tools/cleanup";
import { commandTools } from "./tools/commands";
import { composeTools } from "./tools/compose";
import { containerTools } from "./tools/container";
import { conversionTools } from "./tools/conversion";
import { deploymentTools } from "./tools/deployment";
import { dockerfileTools } from "./tools/dockerfile";
import { envTools } from "./tools/env";
import { imageTools } from "./tools/image";
import { installTools } from "./tools/install";
import { learnTools } from "./tools/learn";
import { monitoringTools } from "./tools/monitoring";
import { networkTools } from "./tools/network";
import { performanceTools } from "./tools/performance";
import { registryTools } from "./tools/registry";
import { securityTools } from "./tools/security";
import { stackTools } from "./tools/stacks";
import { storageTools } from "./tools/storage";
import { swarmTools } from "./tools/swarm";
import { troubleshootingTools } from "./tools/troubleshooting";

export const DOCKER_TOOLS: Record<string, DockerTool> = {
  ...dockerfileTools,
  ...composeTools,
  ...commandTools,
  ...conversionTools,
  ...imageTools,
  ...containerTools,
  ...registryTools,
  ...stackTools,
  ...networkTools,
  ...storageTools,
  ...envTools,
  ...securityTools,
  ...monitoringTools,
  ...performanceTools,
  ...cleanupTools,
  ...deploymentTools,
  ...cicdTools,
  ...swarmTools,
  ...appDockerfileTools,
  ...installTools,
  ...troubleshootingTools,
  ...learnTools,
};

export const DOCKER_ENGINES: Record<string, ReportEngine> = Object.fromEntries(
  Object.entries(DOCKER_TOOLS).map(([slug, t]) => [slug, toEngine(t)]),
);
