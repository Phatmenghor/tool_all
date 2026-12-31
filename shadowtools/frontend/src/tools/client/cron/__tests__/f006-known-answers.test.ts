/* F006 known answers: facts from the vendors' documentation, scripts executed with a stub docker in a throwaway
   container, YAML parsed with the yaml package. */
import { expect } from "vitest";
import { parseAllDocuments, parse } from "yaml";
import { kat } from "../../dev/__tests__/w4-harness";
import { CRON_TOOLS } from "..";
import { T, box, boxed, code, stub } from "./f-box";

const C = "cron-tools" as const;
/** The workspace fills every option with its default before running; so do these tests. */
const D = (slug: string, o: Record<string, unknown> = {}) =>
  T(slug, { ...Object.fromEntries(CRON_TOOLS[slug].options.map((x) => [x.name, x.default])), ...o });
const has = (r: string, ...parts: string[]) => parts.forEach((p) => expect(r).toContain(p));

/* ---- database jobs: stub psql records the SQL it is given ---- */
const PSQL = {
  "/usr/local/bin/psql": stub('for a in "$@"; do echo "$a" >> /tmp/sql; done; [[ "$*" == *--csv* ]] && echo "day,n"; echo 0'),
};
const runSql = (s: string) => box("mkdir -p /var/lock; bash /tmp/s.sh; cat /tmp/sql", { "/tmp/s.sh": s, ...PSQL }).out;

boxed("database-scheduled-partition-maintenance-generator", "run: 4 monthly partitions with computed bounds, no DROP", async () => {
  const out = runSql(await D("database-scheduled-partition-maintenance-generator"));
  const now = new Date();
  for (let i = 0; i < 4; i++) {
    const [a, b] = [0, 1].map((k) => new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + i + k, 1)).toISOString().slice(0, 10));
    has(out, `"events_p${a.slice(0, 4)}${a.slice(5, 7)}" PARTITION OF "public"."events" FOR VALUES FROM ('${a}') TO ('${b}')`);
  }
  expect(out).not.toContain("DROP TABLE");
});

boxed("database-scheduled-report-generator", "run: read-only query written as CSV to the report directory", async () => {
  const s = await D("database-scheduled-report-generator", { dir: "/tmp/r" });
  const r = box("mkdir -p /tmp/r /var/lock; bash /tmp/s.sh; cat /tmp/r/report-*.csv /tmp/sql", { "/tmp/s.sh": s, ...PSQL }).out;
  has(r, "report written: /tmp/r/report-", "day,n", "--csv", "SELECT date_trunc('day', created_at) AS day");
});

boxed("database-scheduled-retention-generator", "run: counts both tables; DELETE only after confirm, in batches", async () => {
  const dry = runSql(await D("database-scheduled-retention-generator"));
  has(dry, `FROM "public"."events" WHERE "created_at" < now() - interval '90 days'`, `FROM "public"."audit_log"`);
  expect(dry).not.toContain("DELETE");
  const real = runSql(await D("database-scheduled-retention-generator", { confirm: true, batch: 500 }));
  has(real, `DELETE FROM "public"."events" WHERE ctid IN`, "LIMIT 500)");
});

/* ---- application schedulers ---- */
kat(C, "django-scheduled-task-generator", "Django custom command layout and flock crontab line", async () => {
  has(
    await D("django-scheduled-task-generator"),
    "management/commands/send_report.py",
    "class Command(BaseCommand):",
    "def handle(self, *args, **options):",
    "0 3 * * * cd /srv/site && /usr/bin/flock -n /tmp/send_report.lock /srv/site/venv/bin/python manage.py send_report",
  );
});

kat(C, "fastapi-scheduled-task-generator", "APScheduler CronTrigger: weekdays given by name (0 would be Monday)", async () => {
  const r = await D("fastapi-scheduled-task-generator", { schedule: "0 9 * * 1-5", timezone: "Asia/Phnom_Penh" });
  has(r, "lifespan=lifespan", 'hour="9"', 'timezone="Asia/Phnom_Penh"');
  expect(r).toMatch(/day_of_week="(mon-fri|mon,tue,wed,thu,fri)"/);
});

kat(C, "go-cron-scheduler-generator", "robfig/cron v3 takes the 5-field spec and a location", async () => {
  has(
    await D("go-cron-scheduler-generator", { schedule: "7 3 * * 2", timezone: "Europe/London" }),
    "github.com/robfig/cron/v3",
    'time.LoadLocation("Europe/London")',
    'c.AddFunc("7 3 * * 2", work)',
    "<-c.Stop().Done()",
  );
});

kat(C, "hangfire-recurring-job-generator", "Hangfire 1.8 RecurringJob.AddOrUpdate with time zone and misfire mode", async () => {
  has(
    await D("hangfire-recurring-job-generator", { misfire: "strict" }),
    "RecurringJob.AddOrUpdate<ReportService>",
    '"30 2 * * *"',
    'FindSystemTimeZoneById("UTC")',
    "MisfireHandlingMode.Strict",
  );
});

kat(C, "java-scheduledexecutorservice-generator", "fixedRate/fixedDelay map to the two executor methods", async () => {
  has(
    await D("java-scheduledexecutorservice-generator"),
    "package com.example.jobs;",
    "class NightlyJob",
    "scheduleAtFixedRate",
    "0, 60, TimeUnit.SECONDS",
  );
  has(
    await D("java-scheduledexecutorservice-generator", { mode: "fixedDelay", periodSeconds: 90 }),
    "scheduleWithFixedDelay",
    "90, TimeUnit.SECONDS",
  );
});

kat(C, "java-timertask-generator", "Timer.scheduleAtFixedRate vs schedule with period in ms", async () => {
  has(await D("java-timertask-generator"), "class NightlyJob", "timer.scheduleAtFixedRate(new TimerTask()", "0L, 60000L");
  const d = await D("java-timertask-generator", { mode: "fixedDelay", intervalMs: 5000, initialDelayMs: 100 });
  has(d, "timer.schedule(new TimerTask()", "100L, 5000L");
});

kat(C, "kotlin-scheduled-task-generator", "Spring cron has seconds first", async () => {
  has(
    await D("kotlin-scheduled-task-generator"),
    '@Scheduled(cron = "0 0 2 * * *", zone = "UTC")',
    "@EnableScheduling",
    "class NightlyJob",
  );
});

/* ---- docker ---- */
kat(C, "docker-compose-cron-service-generator", "parsed YAML; Ofelia schedules start with a seconds field", async () => {
  const y = parse(await D("docker-compose-cron-service-generator"));
  expect(y.services.worker.labels["ofelia.job-exec.worker-job.schedule"]).toBe("0 0 3 * * *");
  expect(y.services.ofelia.volumes).toContain("/var/run/docker.sock:/var/run/docker.sock:ro");
});

boxed("docker-cron-container-generator", "run the crontab line with a stub docker: exec into the container, no -t", async () => {
  const line = (await D("docker-cron-container-generator", { command: "/app/job.sh" }))
    .split("\n")
    .find((l) => l.startsWith("0 3 * * * "))!;
  const r = box("sh /tmp/line; cat /var/log/web-cron.log", {
    "/tmp/line": line.slice(10),
    "/usr/local/bin/docker": stub('echo "docker $*"'),
  }).out;
  expect(r.trim()).toBe("docker exec web /app/job.sh");
});

kat(C, "docker-cron-dockerfile-generator", "supercronic image: checksum enforced, non-root, crontab line kept", async () => {
  has(
    await D("docker-cron-dockerfile-generator", { schedule: "*/5 * * * *" }),
    "FROM alpine:3.20",
    "sha1sum -c -",
    "USER 1000:1000",
    'CMD ["supercronic", "/etc/crontab"]',
    "# */5 * * * * /app/job.sh",
  );
});

kat(C, "docker-cron-environment-configuration-generator", "crontab environment lines for docker commands", async () => {
  const r = await D("docker-cron-environment-configuration-generator", {
    dockerHost: "unix:///run/user/1000/docker.sock",
    composeProject: "shop",
  });
  has(
    r,
    "SHELL=/bin/bash",
    "PATH=/usr/local/bin:/usr/bin:/bin",
    "HOME=/root",
    "DOCKER_HOST=unix:///run/user/1000/docker.sock",
    "COMPOSE_PROJECT_NAME=shop",
    "TZ=UTC",
  );
});

kat(C, "docker-cron-logging-configuration-generator", "parsed compose logging options of the json-file driver", async () => {
  const y = parse(await D("docker-cron-logging-configuration-generator"));
  expect(y.services.cron.logging).toEqual({ driver: "json-file", options: { "max-size": "10m", "max-file": "3" } });
});

kat(C, "docker-cron-permission-analyzer", "non-root USER and /etc/cron.d mode are the two known problems", async () => {
  const j = JSON.parse(await D("docker-cron-permission-analyzer", { input: "FROM debian\nCOPY c /etc/cron.d/app\nUSER app" }));
  expect(j.findings.map((f: { id: string; line: number }) => [f.id, f.line]).sort()).toEqual([
    ["crond-perm", 2],
    ["user-nonroot-cron", 3],
  ]);
});

kat(C, "docker-cron-reference", "Docker facts: no built-in scheduler, /proc/1/fd/1, newline and LF", async () => {
  has(
    await D("docker-cron-reference"),
    "Docker has no built-in scheduler",
    "/proc/1/fd/1",
    "LF line endings",
    "30 1 * * * flock -n /run/lock/backup.lock docker run --rm -v app-data:/data:ro",
  );
});

kat(C, "docker-cron-troubleshooting-tool", "daemon error on line 2 identified", async () => {
  const j = JSON.parse(
    await D("docker-cron-troubleshooting-tool", { input: "ok\nCannot connect to the Docker daemon at unix:///var/run/docker.sock." }),
  );
  expect(j.possibleCauses.map((c: { id: string; line: number }) => [c.id, c.line])).toEqual([["no-daemon", 2]]);
});

const DOCKER = {
  "/usr/local/bin/docker": stub(
    'echo "$*" >> /tmp/docker; case "$*" in *".State.Status"*) echo "${STATE:-running}";; *".State.Health"*) echo "${HEALTH:-none}";; save*) echo img;; esac',
  ),
};
const runDocker = async (slug: string, o: Record<string, unknown> = {}, pre = "") => {
  const s = (await D(slug, o)).split(/\n# crontab of /)[0].replace(/^[\s\S]*?(?=#!\/usr\/bin\/env bash)/, "");
  return box(`mkdir -p /var/lock /opt/app; ${pre} bash /tmp/s.sh; echo "rc=$?"; echo ---; cat /tmp/docker`, { "/tmp/s.sh": s, ...DOCKER })
    .out;
};
const calls = (out: string) => out.split("---\n")[1].trim().split("\n");

const prunes: [string, string, string][] = [
  ["docker-scheduled-cache-cleanup-generator", "builder prune -f --filter until=72h", "docker-builder-prune"],
  ["docker-scheduled-container-prune-generator", "container prune -f --filter until=72h", "docker-container-prune"],
  ["docker-scheduled-image-prune-generator", "image prune -f --filter until=72h", "docker-image-prune"],
];
for (const [slug, cmd] of prunes)
  boxed(slug, "run with stub docker: nothing removed until confirm", async () => {
    expect(calls(await runDocker(slug, { until: "72h" })).join()).not.toContain("prune");
    expect(calls(await runDocker(slug, { until: "72h", confirm: true }))).toContain(cmd);
  });

boxed(
  "docker-scheduled-container-health-check-generator",
  "run: exit 0 healthy, 1 unhealthy or stopped; restart only if asked",
  async () => {
    const slug = "docker-scheduled-container-health-check-generator";
    expect(await runDocker(slug)).toContain("rc=0");
    expect(await runDocker(slug, {}, "HEALTH=unhealthy")).toContain("rc=1");
    expect(await runDocker(slug, {}, "export HEALTH=unhealthy;")).not.toContain("restart");
    expect(calls(await runDocker(slug, { restart: true }, "export HEALTH=unhealthy;")).join("\n")).toMatch(/^restart .*web$/m);
  },
);

boxed("docker-scheduled-container-rebuild-generator", "run: compose pull then up -d; build variant builds", async () => {
  expect(calls(await runDocker("docker-scheduled-container-rebuild-generator"))).toEqual([
    "compose pull",
    "compose up -d --remove-orphans",
    "compose ps",
  ]);
  expect(calls(await runDocker("docker-scheduled-container-rebuild-generator", { method: "build" })).join("\n")).toMatch(/compose build/);
});

for (const [slug, last] of [
  ["docker-scheduled-container-restart-generator", "restart -t 30 -- web"],
  ["docker-scheduled-container-start-generator", "start -- web"],
  ["docker-scheduled-container-stop-generator", "stop -t 30 -- web"],
])
  boxed(slug, "run with stub docker: exact docker command", async () => {
    const r = await runDocker(slug);
    expect(r).toContain("rc=0");
    expect(calls(r)).toContain(last);
  });

boxed("docker-scheduled-database-backup-generator", "run: refuses a 644 env file; with 600 writes a valid gzip dump", async () => {
  const slug = "docker-scheduled-database-backup-generator";
  const o = { container: "db", envFile: "/tmp/env", dest: "/tmp/b" };
  expect(await runDocker(slug, o, "echo PGPASSWORD=x > /tmp/env; chmod 644 /tmp/env;")).toContain("must have mode 600");
  const r = await runDocker(slug, o, "echo PGPASSWORD=x > /tmp/env; chmod 600 /tmp/env;");
  has(r, "rc=0", "dump written: /tmp/b/postgres-app-", "exec -e PGPASSWORD db pg_dump -U app --no-owner app");
});

boxed("docker-scheduled-image-backup-generator", "run: docker save of every listed image", async () => {
  const r = await runDocker("docker-scheduled-image-backup-generator", { dest: "/tmp/b" });
  has(r, "rc=0", "saved nginx:1.27-alpine -> /tmp/b/image-nginx_1.27-alpine-", "saved redis:7 -> /tmp/b/image-redis_7-");
});

boxed("docker-scheduled-volume-backup-generator", "run: each volume inspected and archived read-only", async () => {
  const s = (await D("docker-scheduled-volume-backup-generator", { dest: "/tmp/b" }))
    .split(/\n# crontab of /)[0]
    .replace(/^[\s\S]*?(?=#!\/usr\/bin\/env bash)/, "");
  const docker = stub(
    'echo "$*" >> /tmp/docker; if [ "$1" = run ]; then for a in "$@"; do case "$a" in /backup/*) touch "/tmp/b/${a#/backup/}";; esac; done; fi',
  );
  const r = box("mkdir -p /var/lock; bash /tmp/s.sh; ls /tmp/b; cat /tmp/docker", { "/tmp/s.sh": s, "/usr/local/bin/docker": docker }).out;
  has(r, "archived app_data", "archived uploads", "-v app_data:/data:ro", "-v uploads:/data:ro");
  expect(r).toMatch(/^volume-uploads-\d{8}-\d{6}\.tar\.gz$/m);
});

kat(C, "docker-scheduled-log-rotation-generator", "daemon.json parses; logrotate directives", async () => {
  const r = await D("docker-scheduled-log-rotation-generator");
  const json = JSON.parse(/\n(\{\n[\s\S]*?\n\})\n/.exec(r)![1]);
  expect(json).toEqual({ "log-driver": "json-file", "log-opts": { "max-size": "10m", "max-file": "5", compress: "true" } });
  has(r, "rotate 7", "copytruncate", "logrotate -d");
});

boxed("docker-scheduled-service-verification-generator", "run: exit 0 only when every container runs and the URL answers", async () => {
  const s = (await D("docker-scheduled-service-verification-generator"))
    .split(/\n# crontab of /)[0]
    .replace(/^[\s\S]*?(?=#!\/usr\/bin\/env bash)/, "");
  const go = (state: string, rc: number) =>
    box('mkdir -p /var/lock; bash /tmp/s.sh; echo "rc=$?"', {
      "/tmp/s.sh": s,
      "/usr/local/bin/docker": stub(`echo ${state}`),
      "/usr/local/bin/curl": stub(`echo "curl $*" >&2; exit ${rc}`),
    }).out;
  has(go("running", 0), "ok   container web", "ok   container db", "http://localhost:8080/health", "rc=0");
  has(go("exited", 0), "FAIL container db is exited", "rc=1");
  has(go("running", 22), "rc=1");
});

/* ---- CI ---- */
kat(C, "github-actions-schedule-reference", "GitHub docs: UTC by default, timezone key, 5 min, 60 days", async () => {
  has(
    await D("github-actions-schedule-reference"),
    "evaluated in UTC by default",
    "sets timezone: with an IANA name",
    "every 5 minutes",
    "60 days",
    "17 1 * * *",
  );
});

kat(C, "github-actions-scheduled-workflow-generator", "parsed workflow YAML", async () => {
  const y = parse(await D("github-actions-scheduled-workflow-generator"));
  expect(y.on.schedule).toEqual([{ cron: "30 2 * * *" }]);
  expect(y.jobs.run["timeout-minutes"]).toBe(15);
  expect(y.permissions).toEqual({ contents: "read" });
});

kat(C, "gitlab-ci-schedule-reference", "gitlab config/schedule.yml: pipeline_schedule_worker 3-59/10", async () => {
  const r = await D("gitlab-ci-schedule-reference");
  has(r, "every 10 minutes, at minute 3, 13, 23", 'if: $CI_PIPELINE_SOURCE == "schedule"', "Build > Pipeline schedules");
  expect(r).not.toContain("minute 19");
});

kat(C, "gitlab-ci-scheduled-pipeline-generator", "parsed job YAML and pipeline_schedules API fields", async () => {
  const r = await D("gitlab-ci-scheduled-pipeline-generator", { command: "make sync" });
  const y = parse(r.split("\n# Create the schedule")[0]);
  expect(y.nightly.script).toEqual(["make sync"]);
  has(
    r,
    "/api/v4/projects/$PROJECT_ID/pipeline_schedules",
    "cron=0 1 * * *",
    "cron_timezone=UTC",
    "ref=main",
    "PRIVATE-TOKEN: $GITLAB_TOKEN",
  );
});

kat(C, "jenkins-cron-reference", "Jenkins trigger help: H hash, TZ line, pollSCM", async () => {
  has(await D("jenkins-cron-reference"), "H(0-29)/10", "TZ=Asia/Phnom_Penh", "pollSCM('H/5 * * * *')", "@midnight");
});

kat(C, "jenkins-poll-scm-schedule-generator", "declarative pollSCM trigger", async () => {
  has(await D("jenkins-poll-scm-schedule-generator", { schedule: "H/15 * * * *" }), "triggers {\n  pollSCM('H/15 * * * *')\n}");
});

kat(C, "jenkins-scheduled-build-generator", "declarative pipeline triggers and options", async () => {
  has(
    await D("jenkins-scheduled-build-generator"),
    "cron('H 2 * * *')",
    "timeout(time: 30, unit: 'MINUTES')",
    "disableConcurrentBuilds()",
    "sh './scripts/job.sh'",
  );
});

/* ---- Google Cloud ---- */
kat(C, "google-cloud-functions-scheduled-trigger-generator", "scheduler -> Pub/Sub -> gen2 function commands", async () => {
  has(
    await D("google-cloud-functions-scheduled-trigger-generator"),
    "gcloud pubsub topics create 'tick-topic'",
    "gcloud scheduler jobs create pubsub 'tick-job'",
    "--schedule='*/5 * * * *'",
    "--gen2",
    "--trigger-topic='tick-topic'",
  );
});

kat(C, "google-cloud-run-scheduled-job-generator", "googleapis.com target needs an OAuth (not OIDC) token", async () => {
  const r = await D("google-cloud-run-scheduled-job-generator");
  has(
    r,
    "gcloud run jobs create 'report-job'",
    "--task-timeout=600s",
    "run.googleapis.com/apis/run.googleapis.com/v1/namespaces/my-project/jobs/report-job:run".replace(
      "run.googleapis.com/apis",
      "europe-west1-run.googleapis.com/apis",
    ),
    "--oauth-service-account-email=",
  );
  expect(r).not.toContain("--oidc");
});

kat(C, "google-cloud-scheduler-job-generator", "own HTTPS endpoint uses an OIDC token", async () => {
  has(
    await D("google-cloud-scheduler-job-generator"),
    "--schedule='0 */6 * * *'",
    "--oidc-service-account-email=",
    "--max-retry-attempts=3",
    "--attempt-deadline=180s",
  );
});

kat(C, "google-cloud-scheduler-reference", "Google docs: OAuth only for *.googleapis.com; retryConfig field names", async () => {
  has(
    await D("google-cloud-scheduler-reference"),
    "For Google APIs (*.googleapis.com) use an OAuth token",
    "use an OIDC token",
    "retryCount, maxRetryDuration, minBackoffDuration, maxBackoffDuration and maxDoublings",
    "at least once",
  );
});

/* ---- Kubernetes ---- */
const cronJob = async (slug: string, o: Record<string, unknown> = {}) => {
  const docs = parseAllDocuments(await D(slug, o)).map((d) => {
    expect(d.errors).toEqual([]);
    return d.toJS();
  });
  const job = docs.find((d) => d.kind === "CronJob");
  expect(job.apiVersion).toBe("batch/v1");
  return { docs, job, pod: job.spec.jobTemplate.spec.template.spec };
};

const MANIFEST =
  'apiVersion: batch/v1\nkind: CronJob\nmetadata:\n  name: n\nspec:\n  schedule: "0 */4 * * *"\n  jobTemplate:\n    spec:\n      template:\n        spec:\n          restartPolicy: OnFailure\n          containers:\n            - name: c\n              image: i:1\n';

kat(C, "kubernetes-cronjob-analyzer", "every 4 h = 6 runs a day, 240 min apart; batch/v1 defaults", async () => {
  const j = JSON.parse(await D("kubernetes-cronjob-analyzer", { input: MANIFEST }));
  expect(j).toMatchObject({ runsPerMatchingDay: 6, shortestGapMinutes: 240, concurrencyPolicy: "Allow", suspended: false });
});

kat(C, "kubernetes-cronjob-editor", "only the named path changes in the parsed manifest", async () => {
  const out = parse(await D("kubernetes-cronjob-editor", { input: MANIFEST, path: "spec.schedule", value: "30 4 * * *" }));
  const want = parse(MANIFEST);
  want.spec.schedule = "30 4 * * *";
  expect(out).toEqual(want);
});

kat(C, "kubernetes-cronjob-concurrency-policy-generator", "parsed manifest carries the policy", async () => {
  for (const p of ["Allow", "Forbid", "Replace"])
    expect((await cronJob("kubernetes-cronjob-concurrency-policy-generator", { concurrencyPolicy: p })).job.spec.concurrencyPolicy).toBe(p);
});

kat(C, "kubernetes-cronjob-configmap-generator", "parsed ConfigMap holds both keys and the pod refers to it", async () => {
  const { docs, pod } = await cronJob("kubernetes-cronjob-configmap-generator");
  expect(docs[0]).toMatchObject({ kind: "ConfigMap", data: { LOG_LEVEL: "info", REGION: "eu" } });
  expect(pod.containers[0].envFrom).toEqual([{ configMapRef: { name: "report-config" } }]);
});

kat(C, "kubernetes-cronjob-environment-generator", "secret-looking value replaced by secretKeyRef", async () => {
  const { pod } = await cronJob("kubernetes-cronjob-environment-generator");
  const env = Object.fromEntries(pod.containers[0].env.map((e: { name: string }) => [e.name, e]));
  expect(env.TZ.value).toBe("UTC");
  expect(env.DB_PASSWORD.value).toBeUndefined();
  expect(env.DB_PASSWORD.valueFrom.secretKeyRef.name).toBe("report-secrets");
  expect(env.NODE_NAME.valueFrom.fieldRef.fieldPath).toBe("spec.nodeName");
});

kat(C, "kubernetes-cronjob-history-limit-generator", "parsed limits and ttl equal the options", async () => {
  const { job } = await cronJob("kubernetes-cronjob-history-limit-generator", {
    successfulJobsHistoryLimit: 5,
    failedJobsHistoryLimit: 2,
    ttlSecondsAfterFinished: 600,
  });
  expect(job.spec).toMatchObject({ successfulJobsHistoryLimit: 5, failedJobsHistoryLimit: 2 });
  expect(job.spec.jobTemplate.spec.ttlSecondsAfterFinished).toBe(600);
});

kat(C, "kubernetes-cronjob-manual-execution-command-generator", "kubectl create job --from=cronjob/NAME", async () => {
  has(
    await D("kubernetes-cronjob-manual-execution-command-generator", { name: "nightly", namespace: "ops", jobName: "once" }),
    "once",
    "--from=cronjob/'nightly'",
    "-n 'ops'",
  );
});

kat(
  C,
  "kubernetes-cronjob-monitoring-configuration-generator",
  "parsed PrometheusRule; 26 h = 93600 s; kube-state-metrics names",
  async () => {
    const y = parse(await D("kubernetes-cronjob-monitoring-configuration-generator"));
    const exprs = y.spec.groups[0].rules.map((r: { expr: string }) => r.expr).join("\n");
    has(exprs, "kube_job_status_failed{", "kube_cronjob_status_last_successful_time{", `> ${26 * 3600}`, "kube_cronjob_spec_suspend{");
  },
);
