import { expect, it } from "vitest";
import { CRON_TOOLS } from "..";
import { runText } from "./c-helpers";
import type { Sample } from "../core/spec";

// The first documentation sample supplies inputs. Expected values are independent fixtures.
const cases: [string, RegExp, Sample?][] = [
  ["java-scheduledexecutorservice-generator", /scheduleAtFixedRate|scheduleWithFixedDelay/im],
  ["java-timertask-generator", /new TimerTask\(/im],
  ["nodejs-node-cron-generator", /cron\.schedule\(/im],
  ["nodejs-node-schedule-generator", /scheduleJob\(/im],
  ["nestjs-schedule-generator", /@Cron\(/im],
  ["python-apscheduler-generator", /add_job\(/im],
  ["python-celery-beat-generator", /beat_schedule/im],
  ["python-schedule-library-generator", /schedule\.every\(/im],
  ["django-scheduled-task-generator", /manage\.py\s+\w+/im],
  ["fastapi-scheduled-task-generator", /AsyncIOScheduler|add_job\(/im],
  ["laravel-task-scheduler-generator", /->cron\(/im],
  ["php-cron-script-generator", /<\?php/im],
  ["asp-net-core-background-service-generator", /ExecuteAsync\(/im],
  ["hangfire-recurring-job-generator", /RecurringJob\.AddOrUpdate/im],
  ["go-cron-scheduler-generator", /\.AddFunc\(/im],
  ["kotlin-scheduled-task-generator", /@Scheduled\(/im],
  ["ruby-whenever-scheduler-generator", /every .+ do/im],
  ["rust-cron-scheduler-generator", /Schedule::from_str\("0 30 2 \* \* MON-FRI \*"\)[\s\S]*schedule\.after\(&now\)\.next\(\)/m],
  ["github-actions-scheduled-workflow-generator", /^\s*- cron:/im],
  ["gitlab-ci-scheduled-pipeline-generator", /CI_PIPELINE_SOURCE.{0,20}schedule/im],
  ["jenkins-scheduled-build-generator", /cron\(/im],
  ["jenkins-poll-scm-schedule-generator", /pollSCM\(/im],
  ["azure-devops-scheduled-pipeline-generator", /^schedules:[\s\S]*cron:/im],
  ["bitbucket-scheduled-pipeline-configuration-generator", /^pipelines:[\s\S]*custom:/im],
  ["aws-eventbridge-rule-generator", /ScheduleExpression|put-rule/im],
  ["aws-eventbridge-scheduler-generator", /create-schedule|AWS::Scheduler::Schedule/im],
  [
    "aws-lambda-scheduled-trigger-generator",
    /Type: AWS::Serverless::Function[\s\S]*Events:\s+Schedule:\s+Type: Schedule\s+Properties:\s+Schedule: cron\(0 \*\/6 \* \* \? \*\)\s+Enabled: true/m,
  ],
  ["aws-rate-expression-generator", /rate\(\d+ (minute|hour|day)s?\)/im],
  ["azure-functions-timer-trigger-generator", /timerTrigger|TimerTrigger|timer_trigger/im],
  ["azure-logic-apps-recurrence-generator", /"frequency":\s*"(Day|Hour|Minute|Week|Month)"/im],
  ["google-cloud-scheduler-job-generator", /gcloud scheduler jobs create/im],
  ["google-cloud-run-scheduled-job-generator", /run\.googleapis\.com|run jobs execute/im],
  ["google-cloud-functions-scheduled-trigger-generator", /gcloud scheduler jobs create|onSchedule\(/im],
  ["vercel-cron-job-generator", /"crons":\s*\[/im],
  ["cloudflare-cron-trigger-generator", /^\s*crons\s*=/im],
  ["scheduled-ci-cd-deployment-generator", /kubectl (apply|set image|rollout)|ssh [^\n]+|deploy\.sh/im],
  ["scheduled-ci-cd-test-generator", /npm (test|run test)|mvn .*test|pytest/im],
  ["scheduled-ci-cd-security-scan-generator", /trivy|npm audit|dependency-check/im],
  ["scheduled-ci-cd-backup-generator", /(tar|pg_dump|backup\.sh)\b/im],
  ["scheduled-ci-cd-cleanup-generator", /find .+(-mtime|-delete)|cleanup\.sh/im],
  ["postgresql-pg-cron-job-generator", /cron\.schedule\(/im],
  ["postgresql-pg-cron-configuration-generator", /shared_preload_libraries.*pg_cron/im],
  ["postgresql-pgagent-job-generator", /pgagent\.pga_job/im],
  ["postgresql-scheduled-backup-generator", /pg_dump\b/im],
  ["postgresql-scheduled-vacuum-generator", /vacuumdb|\bVACUUM\b/im],
  ["postgresql-scheduled-analyze-generator", /\bANALYZE\b|vacuumdb .*--analyze/im],
  ["postgresql-scheduled-maintenance-generator", /(VACUUM|REINDEX|vacuumdb)/im],
  ["postgresql-scheduled-replication-check-generator", /pg_stat_replication/im],
  ["mysql-event-scheduler-generator", /CREATE EVENT[\s\S]*ON SCHEDULE/im],
  ["mariadb-event-scheduler-generator", /CREATE EVENT[\s\S]*ON SCHEDULE/im],
  ["oracle-dbms-scheduler-job-generator", /DBMS_SCHEDULER\.CREATE_JOB/im],
  ["sql-server-agent-job-generator", /sp_add_job[\s\S]*sp_add_jobstep/im],
  ["database-scheduled-cleanup-generator", /DELETE FROM [\s\S]*WHERE/im],
  [
    "database-scheduled-report-generator",
    /psql [^\n]*--csv -c 'SELECT count\(\*\) FROM orders' > "\$OUT\.part"\s+mv "\$OUT\.part" "\$OUT"/m,
    { query: "SELECT count(*) FROM orders" },
  ],
  ["database-scheduled-data-export-generator", /\\copy [^\n]* TO |COPY [^\n]* TO /im],
  ["database-scheduled-data-import-generator", /\\copy [^\n]* FROM |COPY [^\n]* FROM /im],
  ["database-scheduled-archiving-generator", /INSERT INTO[\s\S]*SELECT/im],
  ["database-scheduled-retention-generator", /DELETE FROM[\s\S]*WHERE/im],
  ["database-scheduled-partition-maintenance-generator", /PARTITION OF|PARTITION BY|ATTACH PARTITION/im],
  ["database-scheduled-health-check-generator", /pg_isready|pg_stat_activity/im],
  ["database-scheduled-backup-verification-generator", /pg_restore[\s\S]*SCRATCH/im],
  ["scheduled-shell-script-generator", /#![^\n]*\bsh\b/im],
  ["scheduled-bash-script-generator", /#![^\n]*bash/im],
  ["scheduled-python-script-generator", /(import |from )subprocess/im],
  ["scheduled-powershell-script-generator", /\$LASTEXITCODE|Start-Process/im],
  ["windows-task-scheduler-configuration-generator", /schtasks[^\n]*\/Create|Register-ScheduledTask/im],
  ["scheduled-api-request-generator", /curl[^\n]+https?:\/\/|curl[^\n]*\$/im],
  ["scheduled-http-health-check-generator", /curl[^\n]*(--fail|-f|http_code)/im],
  ["scheduled-website-availability-check-generator", /curl[^\n]*(--fail|-f|http_code)/im],
  ["scheduled-file-download-generator", /curl[^\n]*(--output|-o )/im],
  [
    "scheduled-file-upload-generator",
    /^TARGET='backup@storage\.example\.com:\/srv\/backups\/app\/'[\s\S]*rsync [^\n]*-- "\$SRC" "\$TARGET"$/m,
  ],
  ["scheduled-file-transfer-generator", /\b(scp|rsync|sftp)\b/im],
  ["scheduled-file-synchronization-generator", /rsync [^\n]*-/im],
  ["scheduled-file-backup-generator", /(cp|rsync|tar) [^\n]*\$/im],
  [
    "scheduled-directory-backup-generator",
    /^rsync -a [^\n]*--link-dest="\$previous"[^\n]*"\$SRC" "\$BACKUP_DIR\/snap-\$stamp\.partial\/"\s+mv -- "\$BACKUP_DIR\/snap-\$stamp\.partial" "\$BACKUP_DIR\/snap-\$stamp"/m,
  ],
  ["scheduled-log-rotation-generator", /(logrotate|mv [^\n]*log)/im],
  ["scheduled-log-archiving-generator", /(tar|gzip) [^\n]*-/im],
  [
    "scheduled-report-generator",
    /^REPORT_CMD='df -h --output=source,pcent,target'[\s\S]*bash -c "\$REPORT_CMD" > "\$file"\s+\[ -s "\$file" \] \|\| [^\n]*exit 1; \}\s+mail -s "\$SUBJECT" "\$TO" < "\$file"/m,
  ],
  ["scheduled-email-notification-generator", /(mailx?|sendmail) /im],
  ["scheduled-webhook-generator", /curl[^\n]*(POST|--data|-d )/im],
  ["scheduled-cache-refresh-generator", /curl[^\n]*|redis-cli/im],
  ["scheduled-cache-cleanup-generator", /find [^\n]*-delete/im],
  ["scheduled-temporary-file-cleanup-generator", /find [^\n]*-mtime/im],
];

it.each(cases)("%s produces the expected output", async (slug, expected, overrides) => {
  const tool = CRON_TOOLS[slug];
  const result = await runText(tool, { ...tool.samples[0], ...overrides });
  expect(result).toMatch(expected);
});
it("uses the documented daily event-count query when PostgreSQL report options are omitted", async () => {
  const result = await runText(CRON_TOOLS["database-scheduled-report-generator"], {});
  expect(result).toMatch(
    /psql [^\n]*--csv -c [^\n]*date_trunc\([^\n]*created_at\) AS day, count\(\*\) AS n FROM public\.events GROUP BY 1 ORDER BY 1/,
  );
});
