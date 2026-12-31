import { expect, it } from "vitest";
import { CRON_TOOLS } from "..";
import { runText } from "./c-helpers";
import type { Sample } from "../core/spec";

// The first documentation sample supplies inputs. Expected values are independent fixtures.
const cases: [string, RegExp, Sample?][] = [
  ["aws-eventbridge-scheduler-reference", /cron\([^)]*\?[^)]*\)/im],
  ["azure-ncrontab-reference", /second[s]?[\s\S]*minute[s]?/im],
  ["google-cloud-scheduler-reference", /time.zone|--time-zone/im],
  ["postgresql-pg-cron-reference", /cron\.schedule\(/im],
  ["mysql-event-scheduler-reference", /CREATE EVENT/im],
  ["oracle-dbms-scheduler-reference", /DBMS_SCHEDULER/im],
  ["windows-task-scheduler-reference", /schtasks[\s\S]*\/(SC|Create)/im],
  ["cron-job-logging-reference", /2>&1/im],
  ["cron-job-locking-reference", /flock [^\n]*-n|flock -n/im],
  ["cron-job-retry-reference", /exponential|backoff/im],
  ["cron-job-misfire-reference", /missed|misfire/im],
  ["cron-vs-anacron", /missed|once.*day/im],
  ["cron-vs-systemd-timer", /Persistent\s*=\s*(yes|true)/im],
  ["cron-vs-quartz-scheduler", /misfire|JobStore/im],
  ["cron-vs-fixed-rate-scheduler", /start.to.start|previous start|start of/im],
  ["cron-vs-fixed-delay-scheduler", /^\| Start rule \| clock time \| N after previous end \|$/m],
  ["cron-vs-kubernetes-cronjob", /concurrencyPolicy|startingDeadlineSeconds/im],
  ["cron-vs-windows-task-scheduler", /schtasks|Task Scheduler Library/im],
  ["cron-scheduling-best-practices", /absolute paths?|\/usr\/bin\//im],
  ["cron-security-best-practices", /least privilege|unprivileged|dedicated user/im],
  ["cron-production-deployment-best-practices", /monitor|alert/im],
];

it.each(cases)("%s produces the expected output", async (slug, expected, overrides) => {
  const tool = CRON_TOOLS[slug];
  const result = await runText(tool, { ...tool.samples[0], ...overrides });
  expect(result).toMatch(expected);
});
