/* Cron Tools engine registry: every module exports typed CronTool specs; engines derive from them. */
import type { ReportEngine } from "../shared/report";
import { toEngine, type CronTool } from "./core/spec";
import { appTools } from "./tools/apps";
import { automationTools } from "./tools/automation";
import { calculatorTools } from "./tools/calculators";
import { cloudTools } from "./tools/cloud";
import { conversionTools } from "./tools/conversion";
import { crontabTools } from "./tools/crontab";
import { databaseTools } from "./tools/database";
import { dockerCronTools } from "./tools/docker";
import { generatorTools } from "./tools/generators";
import { kubernetesTools } from "./tools/kubernetes";
import { learnTools } from "./tools/learn";
import { linuxTools } from "./tools/linux";
import { monitoringTools } from "./tools/monitoring";
import { parsingTools } from "./tools/parsing";
import { reliabilityTools } from "./tools/reliability";
import { scheduleTools } from "./tools/schedules";
import { systemdTools } from "./tools/systemd";
import { timezoneTools } from "./tools/timezones";
import { troubleshootingTools } from "./tools/troubleshooting";
import { validationTools } from "./tools/validation";
import { visualizationTools } from "./tools/visualization";

export const CRON_TOOLS: Record<string, CronTool> = {
  ...generatorTools,
  ...scheduleTools,
  ...parsingTools,
  ...validationTools,
  ...calculatorTools,
  ...timezoneTools,
  ...conversionTools,
  ...crontabTools,
  ...linuxTools,
  ...systemdTools,
  ...dockerCronTools,
  ...kubernetesTools,
  ...appTools,
  ...cloudTools,
  ...databaseTools,
  ...automationTools,
  ...monitoringTools,
  ...reliabilityTools,
  ...visualizationTools,
  ...troubleshootingTools,
  ...learnTools,
};

export const CRON_ENGINES: Record<string, ReportEngine> = Object.fromEntries(
  Object.entries(CRON_TOOLS).map(([slug, t]) => [slug, toEngine(t)]),
);
