/* F008 known answers: generated scripts are executed with stub commands (container, or host python3) and the effect
   is compared with what was planted; YAML and properties are parsed; SQL Agent numbers follow sp_add_schedule. */
import { spawnSync } from "node:child_process";
import { expect } from "vitest";
import { parse } from "yaml";
import { kat } from "../../dev/__tests__/w4-harness";
import { CRON_TOOLS } from "..";
import { T, box, boxed, code, stub } from "./f-box";

const C = "cron-tools" as const;
const D = (slug: string, o: Record<string, unknown> = {}) =>
  T(slug, { ...Object.fromEntries(CRON_TOOLS[slug].options.map((x) => [x.name, x.default])), ...o });
const has = (r: string, ...parts: string[]) => parts.forEach((p) => expect(r).toContain(p));
const sh = async (slug: string, o: Record<string, unknown> = {}, lang = "bash") => code(await D(slug, o), lang);
/** Runs the script of a tool; stubs named by command go to the front of the PATH and record their arguments. */
const exec = (s: string, pre = "", stubs: Record<string, string> = {}, post = "cat /tmp/calls 2>/dev/null") =>
  box(`mkdir -p /var/lock /var/run; ${pre}\nbash /tmp/s.sh; echo "rc=$?"; ${post}`, {
    "/tmp/s.sh": s,
    ...Object.fromEntries(Object.entries(stubs).map(([n, body]) => [`/usr/local/sbin/${n}`, stub(body)])),
  }).out;
const record = (name: string, extra = "") => `echo "${name} $*" >> /tmp/calls; ${extra}`;
const OLD = 'touch -d "40 days ago"';

for (const [slug, key, dir] of [
  ["scheduled-cache-cleanup-generator", "cacheDir", "/tmp/c"],
  ["scheduled-temporary-file-cleanup-generator", "tempDir", "/tmp/t"],
])
  boxed(slug, "run: only the old file is listed, deleted only after confirm, system directory refused", async () => {
    const pre = `mkdir -p ${dir}; ${OLD} ${dir}/old; touch ${dir}/new;`;
    const dry = exec(await sh(slug, { [key]: dir }), pre, {}, `ls ${dir}`);
    has(dry, `${dir}/old\n`, "rc=0\nnew\nold");
    expect(dry).not.toContain(`${dir}/new`);
    expect(exec(await sh(slug, { [key]: dir, confirm: true }), pre, {}, `ls ${dir}`)).toMatch(/rc=0\nnew\n$/);
    await expect(sh(slug, { [key]: "/etc" })).rejects.toThrow("too broad");
  });

boxed("scheduled-cache-refresh-generator", "run: curl requests each listed URL once", async () => {
  const r = exec(await sh("scheduled-cache-refresh-generator", { urls: "https://a.test/\nhttps://a.test/b" }), "", {
    curl: record("curl"),
  });
  has(r, "rc=0", "warm-up finished (2 URLs)");
  expect(r.match(/^curl .*https:\/\/a\.test\/$/gm)).toHaveLength(1);
  expect(r.match(/^curl .*https:\/\/a\.test\/b$/gm)).toHaveLength(1);
});

const ci: [string, string, string][] = [
  ["scheduled-ci-cd-backup-generator", "30 2 * * *", "./scripts/backup.sh"],
  ["scheduled-ci-cd-cleanup-generator", "0 4 * * 0", "./scripts/cleanup.sh --dry-run"],
  ["scheduled-ci-cd-deployment-generator", "0 6 * * 1-5", "./scripts/deploy.sh"],
  ["scheduled-ci-cd-security-scan-generator", "0 3 * * 1", "npm audit --audit-level=high"],
  ["scheduled-ci-cd-test-generator", "0 1 * * *", "npm ci && npm test"],
];
for (const [slug, cron, run] of ci)
  kat(C, slug, "parsed GitHub and GitLab YAML: schedule trigger and command", async () => {
    const gh = parse(await D(slug));
    expect(gh.on.schedule).toEqual([{ cron }]);
    expect(Object.values<{ steps: { run?: string }[] }>(gh.jobs)[0].steps[1].run).toBe(run);
    const gl = await D(slug, { platform: "gitlab" });
    const job = Object.values<{ script: string[]; rules: { if: string }[] }>(parse(gl))[0];
    expect(job.script).toEqual([run]);
    expect(job.rules).toEqual([{ if: '$CI_PIPELINE_SOURCE == "schedule"' }]);
    expect(gl).toContain(`cron: ${cron}`);
  });

boxed("scheduled-cpu-usage-check-generator", "planted /proc/stat: 400 busy of 800 ticks = 50%", async () => {
  const run = async (thresholdPercent: number) =>
    exec(
      (await sh("scheduled-cpu-usage-check-generator", { thresholdPercent })).replaceAll("/proc/stat", "/tmp/stat"),
      'echo "cpu 100 0 100 800 0 0 0 0" > /tmp/stat;',
      {
        sleep: 'echo "cpu 400 0 200 1200 0 0 0 0" > /tmp/stat',
      },
    );
  has(await run(60), "cpu 50% over", "rc=0");
  has(await run(50), "ALERT: cpu above 50%", "rc=1");
});

boxed("scheduled-memory-usage-check-generator", "planted /proc/meminfo: 250 of 1000 MB available = 25%", async () => {
  const run = async (minAvailablePercent: number) =>
    exec(
      (await sh("scheduled-memory-usage-check-generator", { minAvailablePercent })).replaceAll("/proc/meminfo", "/tmp/mem"),
      "printf 'MemTotal: 1024000 kB\\nMemAvailable: 256000 kB\\nSwapTotal: 0 kB\\nSwapFree: 0 kB\\n' > /tmp/mem;",
    );
  has(await run(10), "available 25% (250 MB of 1000 MB)", "rc=0");
  has(await run(30), "ALERT", "rc=1");
});

boxed("scheduled-disk-usage-check-generator", "stub df: 90% is above 85, 40% is not", async () => {
  const s = await sh("scheduled-disk-usage-check-generator", { mounts: "/a, /b" });
  const df = (b: number) => `for m in "$@"; do :; done; p=40; [ "$m" = /b ] && p=${b}; printf 'h\\nfs 100 1 1 %s%% %s\\n' "$p" "$m"`;
  has(exec(s, "", { df: df(40) }), "rc=0", "/a: 40% space");
  has(exec(s, "", { df: df(90) }), "ALERT: /b is above 85%", "rc=1");
});

boxed("scheduled-data-retention-generator", "run: of 3 old files the newest minKeep survives; deletes only after confirm", async () => {
  const pre = 'mkdir -p /tmp/d; for i in 1 2 3; do touch -d "$((40+i)) days ago" /tmp/d/$i.sql.gz; done; touch /tmp/d/new.sql.gz;';
  const o = { dir: "/tmp/d", minKeep: 2, retainDays: 30 };
  has(
    exec(await sh("scheduled-data-retention-generator", o), pre, {}, "ls /tmp/d"),
    "retention rule: 2\n",
    "1.sql.gz\n2.sql.gz\n3.sql.gz\nnew.sql.gz",
  );
  expect(exec(await sh("scheduled-data-retention-generator", { ...o, confirm: true }), pre, {}, "ls /tmp/d")).toMatch(
    /rc=0\n1\.sql\.gz\nnew\.sql\.gz\n$/,
  );
});

boxed(
  "scheduled-directory-backup-generator",
  "run with stub rsync: snapshot renamed when complete, 3rd oldest listed/removed",
  async () => {
    const pre = "mkdir -p /tmp/src /tmp/b/snap-20200101T000000Z /tmp/b/snap-20210101T000000Z;";
    const rsync = record("rsync", 'for last in "$@"; do :; done; mkdir -p "$last"');
    const o = { source: "/tmp/src/", backupDir: "/tmp/b", keep: 2 };
    const dry = exec(await sh("scheduled-directory-backup-generator", o), pre, { rsync }, "ls /tmp/b; cat /tmp/calls");
    has(
      dry,
      "older snapshots:\n/tmp/b/snap-20200101T000000Z\n",
      "--exclude=*.log",
      "--exclude=tmp/",
      "--link-dest=/tmp/b/snap-20210101T000000Z",
    );
    expect(dry).not.toMatch(/^snap-.*partial$/m);
    const real = exec(await sh("scheduled-directory-backup-generator", { ...o, confirm: true }), pre, { rsync }, "ls /tmp/b");
    expect(real.split("rc=0\n")[1]).not.toContain("2020");
  },
);

boxed("scheduled-file-backup-generator", "run real tar: archive holds the files, checksum verifies, old listed", async () => {
  const s = await sh("scheduled-file-backup-generator", { files: "/tmp/a.conf", backupDir: "/tmp/b", keep: 1 });
  const r = exec(
    s,
    "echo hi > /tmp/a.conf; mkdir -p /tmp/b; touch -d '2 days ago' /tmp/b/scheduled-file-backup-old.tar.gz;",
    {},
    "cd /tmp/b; sha256sum -c *.sha256; tar -tzf scheduled-file-backup-2*.tar.gz",
  );
  has(r, "rc=0", "older backups:\n/tmp/b/scheduled-file-backup-old.tar.gz", ": OK", "/tmp/a.conf");
});

boxed("scheduled-file-download-generator", "run with stub curl: file replaced only by a non-empty download", async () => {
  const s = await sh("scheduled-file-download-generator", { destination: "/tmp/dl.csv" });
  const curl = (body: string) => `while [ "$1" != --output ]; do shift; done; printf '${body}' > "$2"`;
  has(exec(s, "echo old > /tmp/dl.csv;", { curl: curl("new") }, "cat /tmp/dl.csv"), "rc=0\nnew");
  has(exec(s, "echo old > /tmp/dl.csv;", { curl: curl("") }, "cat /tmp/dl.csv; ls /tmp"), "downloaded file is empty", "rc=1\nold");
});

boxed("scheduled-file-synchronization-generator", "run with stub rsync: empty source refused, no --delete by default", async () => {
  const s = await sh("scheduled-file-synchronization-generator", { source: "/tmp/src/", destination: "/tmp/dst/" });
  has(exec(s, "mkdir -p /tmp/src;", { rsync: record("rsync") }), "source is empty: refusing to sync", "rc=1");
  const r = exec(s, "mkdir -p /tmp/src; touch /tmp/src/f;", { rsync: record("rsync") });
  has(r, "rc=0", "--exclude=*.tmp --exclude=cache/ -- /tmp/src/ /tmp/dst/");
  expect(r).not.toContain("--delete");
});

boxed("scheduled-file-transfer-generator", "run with stub rsync: pull copies remote to local, push the reverse, dry run", async () => {
  const run = async (direction: string, pre = "") =>
    exec(await sh("scheduled-file-transfer-generator", { direction }), `mkdir -p /srv/incoming; ${pre}`, { rsync: record("rsync") });
  has(await run("pull"), "-- svc@app01.example.com:/srv/export/ /srv/incoming", "StrictHostKeyChecking=yes");
  expect(await run("push")).toMatch(/-- \/srv\/incoming\S* svc@app01\.example\.com:\/srv\/export\//);
  has(await run("pull", "export DRY_RUN=1;"), "--dry-run");
});

boxed("scheduled-file-upload-generator", "run with stub rsync: source to target over ssh; missing source fails", async () => {
  const s = await sh("scheduled-file-upload-generator", { source: "/tmp/up/" });
  has(exec(s, "mkdir -p /tmp/up;", { rsync: record("rsync") }), "rc=0", "-- /tmp/up backup@storage.example.com:/srv/backups/app/");
  has(exec(s, "", { rsync: record("rsync") }), "does not exist", "rc=1");
});

boxed("scheduled-http-health-check-generator", "stub curl: 200 fast passes, 500 or 9 s fails", async () => {
  const s = await sh("scheduled-http-health-check-generator");
  has(exec(s, "", { curl: 'printf "200 0.2"' }), "healthy: status 200", "rc=0");
  has(exec(s, "", { curl: 'printf "500 0.2"' }), "status 500, expected 200", "rc=1");
  has(exec(s, "", { curl: 'printf "200 9.0"' }), "too slow", "rc=1");
});

boxed("scheduled-website-availability-check-generator", "stub curl: one of two sites answers 503", async () => {
  const s = await sh("scheduled-website-availability-check-generator", { sites: "https://ok.test/\nhttps://bad.test/" });
  const r = exec(s, "", { curl: 'case "$*" in *bad*) printf "503 0.1";; *) printf "200 0.1";; esac' });
  has(r, "ok: https://ok.test/ (200", "DOWN or slow: https://bad.test/ (status 503", "1 of 2 sites failed", "rc=1");
});

boxed("scheduled-log-archiving-generator", "run real tar: old log archived and verified; original removed only after confirm", async () => {
  const pre = `mkdir -p /tmp/l; echo a > /tmp/l/a.log.1; ${OLD} /tmp/l/a.log.1; echo b > /tmp/l/b.log.1;`;
  const o = { logDir: "/tmp/l", archiveDir: "/tmp/ar" };
  const post = "ls /tmp/l; tar -tzf /tmp/ar/*.tar.gz; cd /tmp/ar; sha256sum -c *.sha256";
  has(exec(await sh("scheduled-log-archiving-generator", o), pre, {}, post), "rc=0\na.log.1\nb.log.1\n", "\n/tmp/l/a.log.1\n", ": OK");
  has(
    exec(await sh("scheduled-log-archiving-generator", { ...o, confirm: true }), pre, {}, post),
    "rc=0\nb.log.1\n",
    "\n/tmp/l/a.log.1\n",
    ": OK",
  );
});

kat(C, "scheduled-log-rotation-generator", "logrotate(8) directives; --debug until confirmed; no script to save", async () => {
  const r = await D("scheduled-log-rotation-generator");
  has(
    r,
    "/var/log/app/*.log {",
    "rotate 14",
    "delaycompress",
    "app-logs --debug >>",
    "Save the configuration as /etc/logrotate.d/app-logs",
  );
  expect(r).not.toContain("Save the script as");
  expect(await D("scheduled-log-rotation-generator", { confirm: true })).not.toContain("--debug >>");
});

const NGINX = (test = 0) => ({
  nginx: record("nginx", `exit ${test}`),
  systemctl: record("systemctl", 'case "$1 $3" in "is-active "*) [ -z "$DOWN" ];; esac'),
  sleep: ":",
});
boxed("scheduled-nginx-reload-generator", "stubs: config test first, broken config never reloads", async () => {
  const s = await sh("scheduled-nginx-reload-generator");
  has(exec(s, "", NGINX()), "nginx -t\nsystemctl reload nginx.service", "rc=0");
  const bad = exec(s, "", NGINX(1));
  has(bad, "not touching Nginx", "rc=1");
  expect(bad).not.toContain("systemctl reload");
});
for (const action of ["start", "stop", "restart"])
  boxed(`scheduled-nginx-${action}-generator`, "stubs: systemctl action only after confirm", async () => {
    const slug = `scheduled-nginx-${action}-generator`;
    const pre = action === "start" ? "export DOWN=1;" : "";
    expect(exec(await sh(slug), pre, NGINX())).not.toContain(`systemctl ${action}`);
    has(exec(await sh(slug, { confirm: true }), pre, NGINX()), `systemctl ${action} nginx.service`);
  });

boxed("scheduled-service-health-check-generator", "stub systemctl: one failed unit gives exit 1", async () => {
  const s = await sh("scheduled-service-health-check-generator", { units: "a.service, b.service" });
  has(
    exec(s, "", { systemctl: 'case "$*" in *a.service*) exit 0;; *--quiet*) exit 3;; *) echo failed; exit 3;; esac' }),
    "active: a.service",
    "NOT ACTIVE: b.service (failed)",
    "rc=1",
  );
});

boxed("scheduled-network-connectivity-check-generator", "stub timeout: port 443 open, 5432 closed", async () => {
  const r = exec(await sh("scheduled-network-connectivity-check-generator"), "", { timeout: '[ "${@: -1}" = 443 ]' });
  has(r, "UNREACHABLE: db.internal.example.com:5432", "open: 1.1.1.1:443", "rc=1");
});

boxed("scheduled-email-notification-generator", "stub mail receives subject, sender, recipient and body", async () => {
  const r = exec(await sh("scheduled-email-notification-generator", { message: "it's $HOME" }), "", {
    mail: record("mail", "cat >> /tmp/calls"),
  });
  has(r, "mail -s Scheduled reminder -r cron@example.com team@example.com\nit's $HOME\n");
});

boxed("scheduled-report-generator", "run: command output saved and mailed", async () => {
  const s = await sh("scheduled-report-generator", { reportCommand: "echo total 42", reportDir: "/tmp/rep" });
  const r = exec(s, "", { mail: record("mail", "cat >> /tmp/calls") }, "cat /tmp/rep/*.txt /tmp/calls");
  has(r, "rc=0\ntotal 42\nmail -s Daily report ops@example.com\ntotal 42");
});

boxed("scheduled-security-scan-configuration-generator", "stub clamscan: infection (exit 1) makes the job fail, report kept", async () => {
  const s = await sh("scheduled-security-scan-configuration-generator", { reportDir: "/tmp/sr" });
  const stubs = (rc: number) => ({ clamscan: `echo found; exit ${rc}`, ionice: 'shift; exec "$@"' });
  has(exec(s, "", stubs(0), "cat /tmp/sr/*"), "rc=0\nfound");
  has(exec(s, "", stubs(1), "cat /tmp/sr/*"), "rc=1\nfound");
});

boxed("scheduled-shell-script-generator", "run: exit code of the command kept, timeout gives 124", async () => {
  const run = async (command: string, timeoutSec = 300) =>
    exec(await sh("scheduled-shell-script-generator", { command, timeoutSec }, "sh"));
  has(await run("echo ran; exit 4"), "ran", "rc=4");
  has(await run("sleep 5", 1), "rc=124");
});

kat(C, "scheduled-python-script-generator", "run with host python3: exit code kept, timeout 124, missing program 127", async () => {
  const go = async (command: string, timeoutSec = 600) => {
    const s = (await sh("scheduled-python-script-generator", { command, timeoutSec }, "python")).replace(
      "/var/lock/scheduled-python.lock",
      `/tmp/f008-${process.pid}.lock`,
    );
    return spawnSync("python3", ["-I", "-c", s], { encoding: "utf8" });
  };
  expect((await go("sh -c 'exit 7'")).status).toBe(7);
  expect((await go("sleep 5", 1)).status).toBe(124);
  expect((await go("/nope/x")).status).toBe(127);
});

kat(
  C,
  "scheduled-powershell-script-generator",
  "*/15 = schtasks /SC MINUTE /MO 15; timeout in ms; named mutex (pwsh not installed: not executed)",
  async () => {
    has(
      await D("scheduled-powershell-script-generator"),
      "/SC MINUTE /MO 15",
      "$TimeoutSec = 600",
      "WaitForExit($TimeoutSec * 1000)",
      'System.Threading.Mutex($true, "Global\\$Job"',
      "exit 124",
    );
  },
);

boxed("scheduled-ssl-certificate-expiry-check-generator", "stub openssl: 60 days left passes, 10 days alerts", async () => {
  const s = await sh("scheduled-ssl-certificate-expiry-check-generator", { hosts: "a.test" });
  const openssl = (days: number) =>
    `case "$1" in x509) cat > /dev/null; echo "notAfter=$(date -u -d '+${days} days +1 hour' '+%b %e %H:%M:%S %Y GMT')";; esac`;
  has(exec(s, "", { openssl: openssl(60) }), "(60 days)", "rc=0");
  has(exec(s, "", { openssl: openssl(10) }), "ALERT: a.test expires in 10 days", "rc=1");
});

boxed("scheduled-system-maintenance-generator", "stubs: updates only simulated, journal vacuum only after confirm", async () => {
  const stubs = { "apt-get": record("apt-get", "echo 'Inst pkg'"), journalctl: record("journalctl"), fstrim: record("fstrim") };
  const dry = exec(await sh("scheduled-system-maintenance-generator"), "", stubs);
  has(dry, "apt-get -s upgrade", "fstrim -av", "rc=0");
  expect(dry).not.toContain("--vacuum-time");
  has(exec(await sh("scheduled-system-maintenance-generator", { confirm: true }), "", stubs), "journalctl --vacuum-time=14d");
});

boxed("scheduled-webhook-generator", "stub curl: payload is valid JSON with the message, URL only on stdin", async () => {
  const s = await sh("scheduled-webhook-generator", { message: 'say "hi" \\ bye' });
  const curl = 'cat > /tmp/cfg; while [ "$1" != --data-binary ]; do echo "arg $1" >> /tmp/args; shift; done; echo "$2" > /tmp/body';
  const r = exec(s, "export WEBHOOK_URL=https://hook.test/x;", { curl }, "cat /tmp/body; cat /tmp/cfg; cat /tmp/args");
  expect(JSON.parse(r.split("rc=0\n")[1].split("\n")[0])).toEqual({ message: 'say "hi" \\ bye' });
  has(r, 'url = "https://hook.test/x"');
  expect(r).not.toContain("arg https://hook.test");
});

/* ---- Spring, SQL Server, systemd ---- */
kat(C, "spring-boot-scheduled-task-generator", "@Scheduled six-field cron and @EnableScheduling", async () => {
  has(
    await D("spring-boot-scheduled-task-generator"),
    "@SpringBootApplication",
    "@EnableScheduling",
    '@Scheduled(cron = "0 0 2 * * *", zone = "UTC")',
    "class NightlyJob",
  );
});
kat(C, "spring-cron-scheduler-generator", "CronExpression ANDs day fields", async () => {
  has(await D("spring-cron-scheduler-generator"), '@Scheduled(cron = "0 30 2 * * MON-FRI", zone = "UTC")', "BOTH must match");
});
kat(C, "spring-distributed-scheduler-configuration-generator", "each strategy names its mechanism", async () => {
  has(await D("spring-distributed-scheduler-configuration-generator"), "ShedLock", "lockAtMostFor");
  has(
    await D("spring-distributed-scheduler-configuration-generator", { strategy: "quartz-cluster" }),
    "JDBC job store",
    "Quartz Cluster Configuration Generator",
  );
  has(await D("spring-distributed-scheduler-configuration-generator", { strategy: "kubernetes-cronjob" }), "Kubernetes CronJob");
});
kat(C, "spring-fixed-delay-scheduler-generator", "fixedDelay counts from the end of the run", async () => {
  has(await D("spring-fixed-delay-scheduler-generator", { intervalMs: 5000 }), "@Scheduled(fixedDelay = 5000)", "FINISHED");
});
kat(C, "spring-fixed-rate-scheduler-generator", "fixedRate counts from the start of the run", async () => {
  has(await D("spring-fixed-rate-scheduler-generator", { intervalMs: 5000 }), "@Scheduled(fixedRate = 5000)", "from the START");
});
kat(C, "spring-scheduled-annotation-generator", "@Scheduled attributes per trigger kind", async () => {
  has(
    await D("spring-scheduled-annotation-generator"),
    '@Scheduled(cron = "0 */5 * * * *", zone = "UTC")',
    "return void and take no arguments",
  );
  has(await D("spring-scheduled-annotation-generator", { kind: "fixedDelay", intervalMs: 700 }), "fixedDelay = 700");
});
kat(C, "spring-scheduler-reference", "Spring Javadoc: field order, - disables, one default thread", async () => {
  has(
    await D("spring-scheduler-reference"),
    "second minute hour day-of-month month day-of-week",
    "the value - disables",
    "one scheduler thread",
    "spring.task.scheduling.pool.size",
  );
});
kat(C, "spring-scheduling-thread-pool-generator", "Spring Boot spring.task.scheduling property names", async () => {
  const props = Object.fromEntries(
    (await D("spring-scheduling-thread-pool-generator"))
      .trim()
      .split("\n")
      .filter((l) => !l.startsWith("#"))
      .map((l) => l.split("=")),
  );
  expect(props).toEqual({
    "spring.task.scheduling.pool.size": "4",
    "spring.task.scheduling.thread-name-prefix": "scheduling-",
    "spring.task.scheduling.shutdown.await-termination": "true",
    "spring.task.scheduling.shutdown.await-termination-period": "30s",
  });
});
kat(C, "spring-shedlock-configuration-generator", "ShedLock table columns and annotations from its README", async () => {
  has(
    await D("spring-shedlock-configuration-generator"),
    "name VARCHAR(64) NOT NULL, lock_until TIMESTAMP",
    "locked_by VARCHAR(255)",
    "@EnableSchedulerLock",
    '@SchedulerLock(name = "nightlyJob", lockAtMostFor = "PT10M", lockAtLeastFor = "PT30S")',
    "usingDbTime()",
  );
});
kat(C, "spring-taskscheduler-configuration-generator", "ThreadPoolTaskScheduler setters", async () => {
  has(
    await D("spring-taskscheduler-configuration-generator"),
    "setPoolSize(4)",
    'setThreadNamePrefix("sched-")',
    "setAwaitTerminationSeconds(30)",
    "setRemoveOnCancelPolicy(true)",
  );
});
kat(C, "sql-server-agent-job-generator", "sp_add_schedule: daily = freq_type 4, HHMMSS start; weekly Monday = 8 / 2", async () => {
  has(await D("sql-server-agent-job-generator"), "@freq_type = 4, @freq_interval = 1", "@active_start_time = 20000", "sp_add_jobserver");
  has(
    await D("sql-server-agent-job-generator", { schedule: "30 14 * * 1" }),
    "@freq_type = 8, @freq_interval = 2",
    "@active_start_time = 143000",
  );
});
kat(C, "systemd-monotonic-timer-generator", "systemd.timer(5) keys", async () => {
  has(await D("systemd-monotonic-timer-generator"), "[Timer]\nOnBootSec=15min\nOnUnitActiveSec=1h\n", "WantedBy=timers.target");
});
kat(C, "systemd-oncalendar-expression-explainer", "systemd.time(7) meanings", async () => {
  const j = JSON.parse(await D("systemd-oncalendar-expression-explainer", { input: "weekly" }));
  expect(j.normalized).toBe("Mon *-*-* 00:00:00");
  expect(JSON.parse(await D("systemd-oncalendar-expression-explainer", { input: "*-*-1 4:5" })).normalized).toBe("*-*-01 04:05:00");
});
