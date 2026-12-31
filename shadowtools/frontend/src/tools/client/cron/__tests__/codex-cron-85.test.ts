import { expect, it } from "vitest";
import { parseAllDocuments } from "yaml";
import { CRON_TOOLS } from "..";
import { runText } from "./c-helpers";
import type { Sample } from "../core/spec";

// The first documentation sample supplies inputs. Expected values are independent fixtures.
const cases: [string, RegExp, Sample?][] = [
  ["cron-service-log-command-generator", /journalctl -u cron/im],
  ["cron-journalctl-command-generator", /journalctl [^\n]*-u/im],
  ["cron-job-verification-command-generator", /crontab -l[^\n]*grep/im],
  ["cron-installation-command-generator", /apt-get install [^\n]*cron/im],
  ["cron-file-permission-command-generator", /chmod 644 \/etc\/crontab/im],
  ["cron-ownership-command-generator", /chown root:root \/etc\/crontab/im],
  ["cron-job-manual-execution-command-generator", /env -i .*SHELL=\/bin\/sh/im],
  ["cron-job-environment-test-command-generator", /env\b.*>/im],
  ["cron-job-dry-run-script-generator", /env -i .*PATH=/im],
  ["cron-job-debug-script-generator", /^\s*"\$@"\s+RC=\$\?[\s\S]*exit "\$RC"\s+\} >> "\$LOG" 2>&1/m],
  ["systemd-timer-generator", /^\[Timer\][\s\S]*^OnCalendar=/im],
  ["systemd-timer-editor", /^OnCalendar=/im],
  ["systemd-timer-validator", /"valid":\s*true/im],
  ["systemd-timer-analyzer", /2026-01-/im],
  ["systemd-service-generator", /^ExecStart=\//im],
  ["systemd-oncalendar-expression-generator", /Fri.*17:45/im, { frequency: "weekly", weekday: "Fri", time: "17:45" }],
  ["systemd-oncalendar-expression-validator", /"valid":\s*true/im],
  ["systemd-oncalendar-expression-explainer", /09:00/im],
  ["systemd-timer-next-execution-calculator", /2026-01-16/im, { input: "daily", from: "2026-01-15T12:00:00Z" }],
  ["systemd-monotonic-timer-generator", /^On(Boot|UnitActive)Sec=/im],
  ["systemd-realtime-timer-generator", /^OnCalendar=/im],
  ["systemd-persistent-timer-generator", /^Persistent=(true|yes)/im],
  ["systemd-randomized-delay-generator", /^RandomizedDelaySec=\d/im],
  ["systemd-timer-dependency-generator", /^After=network-online\.target\s+Wants=network-online\.target$/m],
  ["systemd-timer-installation-script-generator", /systemctl daemon-reload/im],
  ["systemd-timer-status-command-generator", /systemctl status .*\.timer/im],
  ["systemd-timer-list-command-generator", /systemctl list-timers/im],
  ["systemd-timer-enable-disable-generator", /systemctl (enable|disable) .*\.timer/im],
  ["systemd-timer-troubleshooting-tool", /journalctl|OnCalendar/im],
  ["docker-cron-container-generator", /crond?\b/im],
  ["docker-cron-dockerfile-generator", /^FROM \S+/im],
  ["docker-compose-cron-service-generator", /^services:/im],
  ["docker-scheduled-container-start-generator", /docker (container )?start /im],
  ["docker-scheduled-container-stop-generator", /docker (container )?stop /im],
  ["docker-scheduled-container-restart-generator", /docker (container )?restart /im],
  ["docker-scheduled-container-rebuild-generator", /docker (compose|build) /im],
  ["docker-scheduled-container-health-check-generator", /docker inspect[^\n]*Health/im],
  ["docker-scheduled-image-backup-generator", /docker (image )?save /im],
  ["docker-scheduled-volume-backup-generator", /docker run[^\n]*(-v|--mount)/im],
  ["docker-scheduled-database-backup-generator", /(pg_dump|mysqldump)/im],
  ["docker-scheduled-log-rotation-generator", /(logrotate|truncate)/im],
  ["docker-scheduled-image-prune-generator", /docker image prune/im],
  ["docker-scheduled-container-prune-generator", /docker container prune/im],
  ["docker-scheduled-cache-cleanup-generator", /docker (builder|buildx) prune/im],
  ["docker-scheduled-service-verification-generator", /docker (compose ps|inspect|ps)/im],
  ["docker-cron-environment-configuration-generator", /^(ENV|export|PATH=)|printenv/im],
  ["docker-cron-logging-configuration-generator", /\/dev\/std(out|err)|\/proc\/1\/fd\/[12]/im],
  ["docker-cron-permission-analyzer", /(root|owner|chmod|permission)/im],
  [
    "docker-cron-troubleshooting-tool",
    /"matched":1,[^\n]*"id":"no-daemon"[^\n]*"evidence":"docker: Cannot connect to the Docker daemon[^"]*","line":1/m,
  ],
  ["kubernetes-cronjob-validator", /"valid":\s*true/im],
  ["kubernetes-cronjob-analyzer", /0 2 \* \* \*/im],
  ["kubernetes-cronjob-manual-execution-command-generator", /kubectl create job[^\n]*--from=cronjob\//im],
  ["kubernetes-cronjob-monitoring-configuration-generator", /kube_cronjob_[a-z_]+/im],
  ["kubernetes-cronjob-troubleshooting-tool", /startingDeadlineSeconds/im],
  ["spring-boot-scheduled-task-generator", /@EnableScheduling[\s\S]*@Scheduled|@Scheduled[\s\S]*@EnableScheduling/im],
  ["spring-scheduled-annotation-generator", /@Scheduled\s*\(\s*cron/im],
  ["spring-fixed-rate-scheduler-generator", /@Scheduled\s*\(\s*fixedRate/im],
  ["spring-fixed-delay-scheduler-generator", /@Scheduled\s*\(\s*fixedDelay/im],
  ["spring-cron-scheduler-generator", /@Scheduled\s*\(\s*cron/im],
  ["spring-taskscheduler-configuration-generator", /ThreadPoolTaskScheduler/im],
  [
    "spring-scheduling-thread-pool-generator",
    /^spring\.task\.scheduling\.pool\.size=4\s+spring\.task\.scheduling\.thread-name-prefix=scheduling-$/m,
  ],
  [
    "spring-distributed-scheduler-configuration-generator",
    /ShedLock:[^\n]*first to get the database lock runs the task[\s\S]*lockAtMostFor longer than the task/m,
  ],
  ["spring-shedlock-configuration-generator", /@SchedulerLock/im],
  ["quartz-job-generator", /implements Job\b/im],
  ["quartz-trigger-generator", /TriggerBuilder\.newTrigger\(/im],
  ["quartz-crontrigger-generator", /cronSchedule\(/im],
  ["quartz-simpletrigger-generator", /simpleSchedule\(/im],
  ["quartz-scheduler-configuration-generator", /org\.quartz\./im],
  ["quartz-misfire-policy-generator", /misfireInstruction|withMisfireHandlingInstruction/im],
  ["quartz-jdbc-job-store-configuration-generator", /org\.quartz\.jobStore\.class/im],
  ["quartz-cluster-configuration-generator", /org\.quartz\.jobStore\.isClustered\s*=\s*true/im],
];

it.each(cases)("%s produces the expected output", async (slug, expected, overrides) => {
  const tool = CRON_TOOLS[slug];
  const result = await runText(tool, { ...tool.samples[0], ...overrides });
  expect(result).toMatch(expected);
});

const manifestCases: [string, Sample, string, unknown][] = [
  ["kubernetes-cronjob-editor", { path: "spec.schedule", value: "37 6 * * *" }, "spec.schedule", "37 6 * * *"],
  ["kubernetes-cronjob-yaml-generator", { schedule: "17 4 * * *" }, "spec.schedule", "17 4 * * *"],
  [
    "kubernetes-cronjob-resource-limit-generator",
    { requestsCpu: "250m" },
    "spec.jobTemplate.spec.template.spec.containers.0.resources.requests.cpu",
    "250m",
  ],
  [
    "kubernetes-cronjob-environment-generator",
    { env: "REGION=eu", downward: false },
    "spec.jobTemplate.spec.template.spec.containers.0.env",
    expect.arrayContaining([{ name: "REGION", value: "eu" }]),
  ],
  [
    "kubernetes-cronjob-secret-configuration-generator",
    { consume: "env", secretName: "audit-keys" },
    "spec.jobTemplate.spec.template.spec.containers.0.envFrom.0.secretRef.name",
    "audit-keys",
  ],
  [
    "kubernetes-cronjob-configmap-generator",
    { consume: "volume", configName: "audit-config" },
    "spec.jobTemplate.spec.template.spec.volumes.0.configMap.name",
    "audit-config",
  ],
  [
    "kubernetes-cronjob-volume-configuration-generator",
    { kind: "pvc", source: "reports-pvc" },
    "spec.jobTemplate.spec.template.spec.volumes.0.persistentVolumeClaim.claimName",
    "reports-pvc",
  ],
  ["kubernetes-cronjob-concurrency-policy-generator", { concurrencyPolicy: "Replace" }, "spec.concurrencyPolicy", "Replace"],
  ["kubernetes-cronjob-starting-deadline-generator", { startingDeadlineSeconds: 73 }, "spec.startingDeadlineSeconds", 73],
  ["kubernetes-cronjob-history-limit-generator", { failedJobsHistoryLimit: 5 }, "spec.failedJobsHistoryLimit", 5],
  ["kubernetes-cronjob-restart-policy-generator", { restartPolicy: "Never" }, "spec.jobTemplate.spec.template.spec.restartPolicy", "Never"],
  ["kubernetes-cronjob-suspend-configuration-generator", { suspend: true }, "spec.suspend", true],
  ["kubernetes-cronjob-retry-configuration-generator", { backoffLimit: 4 }, "spec.jobTemplate.spec.backoffLimit", 4],
];

it.each(manifestCases)("%s writes the requested Kubernetes field", async (slug, overrides, path, expected) => {
  const tool = CRON_TOOLS[slug];
  const docs = parseAllDocuments(await runText(tool, { ...tool.samples[0], ...overrides }));
  for (const doc of docs) expect(doc.errors).toEqual([]);
  const manifest = docs.map((doc) => doc.toJS()).find((doc) => doc?.kind === "CronJob");
  expect(manifest?.apiVersion).toBe("batch/v1");
  expect(manifest).toHaveProperty(path, expected);
});
