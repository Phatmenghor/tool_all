/* Git Tools engine registry: every module exports typed GitTool specs; engines derive from them. */
import type { ReportEngine } from "../shared/report";
import { toEngine, type GitTool } from "./core/spec";
import { authTools } from "./tools/auth";
import { branchTools } from "./tools/branch";
import { cicdTools } from "./tools/cicd";
import { cleanupTools } from "./tools/cleanup";
import { commandTools } from "./tools/commands";
import { commitTools } from "./tools/commit";
import { configTools } from "./tools/config";
import { diffTools } from "./tools/diff";
import { docsTools } from "./tools/docs";
import { githubTools } from "./tools/github";
import { gitignoreTools } from "./tools/gitignore";
import { gitlabTools } from "./tools/gitlab";
import { hookTools } from "./tools/hooks";
import { installTools } from "./tools/install";
import { learnTools } from "./tools/learn";
import { lfsTools } from "./tools/lfs";
import { mergeTools } from "./tools/merge";
import { platformTools } from "./tools/platforms";
import { rebaseTools } from "./tools/rebase";
import { recoveryTools } from "./tools/recovery";
import { remoteTools } from "./tools/remote";
import { repositoryTools } from "./tools/repository";
import { reviewTools } from "./tools/review";
import { securityTools } from "./tools/security";
import { simulationTools } from "./tools/simulation";
import { stashTools } from "./tools/stash";
import { statisticsTools } from "./tools/statistics";
import { submoduleTools } from "./tools/submodules";
import { tagTools } from "./tools/tags";
import { troubleshootingTools } from "./tools/troubleshooting";
import { workflowTools } from "./tools/workflow";

export const GIT_TOOLS: Record<string, GitTool> = {
  ...commandTools,
  ...repositoryTools,
  ...branchTools,
  ...commitTools,
  ...stashTools,
  ...remoteTools,
  ...tagTools,
  ...statisticsTools,
  ...diffTools,
  ...mergeTools,
  ...rebaseTools,
  ...recoveryTools,
  ...gitignoreTools,
  ...configTools,
  ...authTools,
  ...simulationTools,
  ...workflowTools,
  ...reviewTools,
  ...hookTools,
  ...lfsTools,
  ...submoduleTools,
  ...securityTools,
  ...githubTools,
  ...gitlabTools,
  ...platformTools,
  ...cicdTools,
  ...cleanupTools,
  ...installTools,
  ...troubleshootingTools,
  ...docsTools,
  ...learnTools,
};

export const GIT_ENGINES: Record<string, ReportEngine> = Object.fromEntries(
  Object.entries(GIT_TOOLS).map(([slug, t]) => [slug, toEngine(t)]),
);
