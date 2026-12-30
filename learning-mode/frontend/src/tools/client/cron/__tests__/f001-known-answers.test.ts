/* F001: cron tools asserted against vendor syntax, man-page facts and hand-worked calendars. */
import { execFileSync, spawnSync } from "node:child_process";
import { chmodSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { parse } from "yaml";
import { CRON_TOOLS } from "..";
import { bashSyntax, fences, pythonSyntax, runText } from "./c-helpers";

const run = (slug: string, values: Record<string, string | number | boolean> = {}) => runText(CRON_TOOLS[slug], values);
const cfn = (text: string) => parse(text, { logLevel: "silent" }).Resources;
const rows = (html: string) =>
  [...html.matchAll(/<tr>(.*?)<\/tr>/g)].map((r) => [...r[1].matchAll(/<td>(.*?)<\/td>/g)].map((c) => c[1])).filter((r) => r.length);

describe("F001 reference pages state the documented facts", () => {
  it.each([
    ["anacron-reference", [/\/etc\/anacrontab/, /period delay job-identifier command/, /\/var\/spool\/anacron/, /@monthly/]],
    [
      "aws-eventbridge-scheduler-reference",
      [/six fields/, /must be \?/, /1-7 is SUN-SAT/, /singular for 1/, /at\(\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\)/],
    ],
    [
      "azure-ncrontab-reference",
      [/\{second\} \{minute\} \{hour\} \{day\} \{month\} \{day-of-week\}/, /default is UTC/, /WEBSITE_TIME_ZONE/],
    ],
    ["cron-daylight-saving-time-reference", [/less than three hours/, /skipped jobs run immediately/, /not run twice/]],
  ])("%s", async (slug, facts) => {
    const text = await run(slug);
    for (const fact of facts) expect(text).toMatch(fact);
  });
});

describe("F001 cloud schedule generators", () => {
  // AWS counts weekdays 1=SUN, so Monday-Friday is 2-6 and Sunday is 1
  it("aws-eventbridge-rule-generator", async () => {
    const r = cfn(await run("aws-eventbridge-rule-generator", { schedule: "15 8 * * 1-5", ruleName: "report" }));
    expect(r.ScheduleRule).toMatchObject({
      Type: "AWS::Events::Rule",
      Properties: { Name: "report", ScheduleExpression: "cron(15 8 ? * 2-6 *)" },
    });
  });
  it("aws-eventbridge-scheduler-generator", async () => {
    const r = cfn(
      await run("aws-eventbridge-scheduler-generator", {
        schedule: "45 23 1 * *",
        timezone: "Asia/Phnom_Penh",
        flexMinutes: 15,
        retries: 5,
      }),
    );
    expect(r.Schedule.Type).toBe("AWS::Scheduler::Schedule");
    expect(r.Schedule.Properties).toMatchObject({
      ScheduleExpression: "cron(45 23 1 * ? *)",
      ScheduleExpressionTimezone: "Asia/Phnom_Penh",
      FlexibleTimeWindow: { Mode: "FLEXIBLE", MaximumWindowInMinutes: 15 },
      Target: { RetryPolicy: { MaximumRetryAttempts: 5 } },
    });
  });
  it("aws-lambda-scheduled-trigger-generator", async () => {
    const r = cfn(await run("aws-lambda-scheduled-trigger-generator", { schedule: "15 8 * * 0" }));
    expect(r.ScheduledFn.Type).toBe("AWS::Serverless::Function");
    expect(r.ScheduledFn.Properties.Events.Schedule.Properties.Schedule).toBe("cron(15 8 ? * 1 *)");
  });
  it("aws-rate-expression-generator uses the singular only for 1", async () => {
    expect(await run("aws-rate-expression-generator", { value: 1, unit: "hour" })).toContain("rate(1 hour)");
    expect(await run("aws-rate-expression-generator", { value: 7, unit: "day" })).toContain("rate(7 days)");
  });
  it("azure-devops-scheduled-pipeline-generator", async () => {
    const y = parse(
      await run("azure-devops-scheduled-pipeline-generator", {
        schedule: "5 4 * * 1",
        branch: "release",
        displayName: "Weekly",
        always: true,
      }),
    );
    expect(y.schedules).toEqual([{ cron: "5 4 * * 1", displayName: "Weekly", branches: { include: ["release"] }, always: true }]);
  });
  it("azure-functions-timer-trigger-generator writes six-field NCRONTAB, seconds first", async () => {
    const py = await run("azure-functions-timer-trigger-generator", { schedule: "0 15 8 * * 1-5", language: "python" });
    expect(py).toContain('@app.timer_trigger(schedule="0 15 8 * * 1-5"');
    expect(pythonSyntax(py)).toBe("");
    const cs = await run("azure-functions-timer-trigger-generator", { schedule: "15 8 * * 1-5", language: "csharp" });
    expect(cs).toContain('[TimerTrigger("0 15 8 * * 1-5"');
  });
  it("azure-logic-apps-recurrence-generator", async () => {
    const def = JSON.parse(await run("azure-logic-apps-recurrence-generator", { schedule: "15 8 * * 0,3" }));
    expect(def.definition.triggers.Recurrence.recurrence).toMatchObject({
      frequency: "Week",
      interval: 1,
      schedule: { hours: [8], minutes: [15], weekDays: ["Sunday", "Wednesday"] },
    });
  });
  it("bitbucket-scheduled-pipeline-configuration-generator", async () => {
    const text = await run("bitbucket-scheduled-pipeline-configuration-generator", {
      schedule: "15 8 * * 1-5",
      pipeline: "weekday",
      branch: "develop",
    });
    const body = JSON.parse(text.match(/-d '(\{.*\})'/)![1]);
    // Quartz order: second minute hour day month weekday, 1=SUN
    expect(body.cron_pattern).toBe("0 15 8 ? * 2-6");
    expect(body.target).toEqual({ ref_type: "branch", ref_name: "develop", selector: { type: "custom", pattern: "weekday" } });
    expect(parse(text.slice(text.indexOf("image:"))).pipelines.custom.weekday).toBeTruthy();
  });
  // developers.cloudflare.com/workers/configuration/cron-triggers: weekdays go 1 = Sunday to 7 = Saturday
  it.each([
    ["15 8 * * 1-5", "15 8 * * MON-FRI"],
    ["0 0 * * 0", "0 0 * * SUN"],
    ["0 0 * * 7", "0 0 * * SUN"],
    ["0 0 * * 1,3,6", "0 0 * * MON,WED,SAT"],
    ["0 0 * * 5-7", "0 0 * * FRI,SAT,SUN"],
    ["*/15 * * * *", "*/15 * * * *"],
    ["0 0 * * mon", "0 0 * * mon"],
  ])("cloudflare-cron-trigger-generator %s", async (schedule, expected) => {
    const text = await run("cloudflare-cron-trigger-generator", { schedule });
    expect(text).toContain(`crons = ["${expected}"]`);
  });
});

describe("F001 schedule calculators", () => {
  it("cron-cambodia-time-to-utc-converter moves Monday 02:00 to Sunday 19:00 UTC", async () => {
    const text = await run("cron-cambodia-time-to-utc-converter", { input: "0 2 * * 1", from: "2026-01-15 12:00" });
    expect(text).toContain("0 19 * * 0");
    expect(text).toContain("2026-01-19 02:00:00 +07:00  (2026-01-18T19:00:00Z)");
  });
  it("cron-boundary-date-tester: weekdays and the 23 hour day of the US spring change", async () => {
    const text = await run("cron-boundary-date-tester", {
      input: "2026-12-31\n2028-02-29\n2026-11-01",
      schedule: "30 4 * * *",
      scheduleZone: "America/New_York",
    });
    expect(rows(text)).toEqual([
      ["2026-12-31", "Thu", "1", "24 h"],
      ["2028-02-29", "Tue", "1", "24 h"],
      ["2026-11-01", "Sun", "1", "25 h"],
    ]);
  });
  it("cron-business-day-schedule-tester matches the calendar of February 2028", async () => {
    const got = rows(await run("cron-business-day-schedule-tester", { schedule: "0 9 * * 1-5", year: "2028", month: "2" }));
    const want = Array.from({ length: 29 }, (_, i) => {
      const day = new Date(Date.UTC(2028, 1, i + 1)).getUTCDay();
      return [`2028-02-${String(i + 1).padStart(2, "0")}`, day === 0 || day === 6 ? "0" : "1"];
    });
    expect(got.map((r) => [r[0], r[2]])).toEqual(want);
  });
  it("cron-daily-schedule-visualizer: every 20 minutes from 10:00 to 11:40 is 6 runs", async () => {
    const text = await run("cron-daily-schedule-visualizer", { schedule: "*/20 10-11 * * *", from: "2026-01-15T00:00:00Z" });
    expect(text).toContain("6 runs");
    expect(text).toContain("09 0, 10 3, 11 3, 12 0");
  });
  it("cron-concurrent-execution-simulator: 12 minute jobs every 5 minutes", async () => {
    const values = { schedule: "*/5 * * * *", durationMinutes: 12, days: 1, from: "2026-01-15T00:00:00Z" };
    // allow: all 288 start and ceil(12 / 5) = 3 overlap; forbid: only every third start (each 15 minutes) gets in
    expect(await run("cron-concurrent-execution-simulator", { ...values, policy: "allow" })).toContain(
      "288 started, 0 skipped, 0 replaced; most active at the same time: 3",
    );
    expect(await run("cron-concurrent-execution-simulator", { ...values, policy: "forbid" })).toContain("96 started, 192 skipped");
  });
  it("cron-daylight-saving-time-simulator: New York changes on 8 March and 1 November 2026", async () => {
    const got = rows(
      await run("cron-daylight-saving-time-simulator", {
        schedule: "30 2 * * *",
        scheduleZone: "America/New_York",
        from: "2026-01-15T00:00:00Z",
      }),
    );
    expect(got).toContainEqual(["spring forward", "2026-03-08 03:00:00", "2026-03-08T07:00:00Z", "-04:00", "gap-after"]);
    expect(got).toContainEqual(["fall back", "2026-11-01 02:30:00", "2026-11-01T07:30:00Z", "-05:00", "-"]);
  });
  it("cron-daylight-saving-time-error-analyzer finds the London gap of 29 March 2026", async () => {
    const text = await run("cron-daylight-saving-time-error-analyzer", {
      schedule: "30 1 * * *",
      scheduleZone: "Europe/London",
      from: "2026-01-01T00:00:00Z",
      days: 120,
    });
    expect(text).toMatch(/\| 2026-03-29T01:00:00Z \| 2026-03-29 02:00:00 \| gap-after/);
  });
});

describe("F001 log and crontab analyzers", () => {
  it("cron-bad-file-mode-analyzer", async () => {
    const text = await run("cron-bad-file-mode-analyzer", {
      input: "ok line\ncron[1]: (*system*x) INSECURE MODE (group/other writable) (/etc/cron.d/x)",
    });
    expect(text).toMatch(/mode, owner or hard links\. \| 1 \| line 2:/);
    expect(text).toContain("mode 0644");
  });
  it("cron-command-not-found-analyzer", async () => {
    const text = await run("cron-command-not-found-analyzer", { input: "starting\n/bin/sh: 1: node: not found" });
    expect(text).toMatch(/not found on cron's short PATH[^\n]*\| 1 \| line 2: `\/bin\/sh: 1: node: not found`/);
  });
  it("cron-docker-execution-error-analyzer", async () => {
    const text = await run("cron-docker-execution-error-analyzer", { input: "ok\nthe input device is not a TTY" });
    expect(text).toMatch(/expects a terminal[^\n]*\| 1 \| line 2:/);
    expect(text).not.toContain("container, image or name problem");
  });
  it("cron-command-injection-risk-analyzer", async () => {
    const text = await run("cron-command-injection-risk-analyzer", {
      input:
        '0 1 * * * app rm -f $TARGET\n0 2 * * * app rm -f "$TARGET"\n0 3 * * * app find /x | xargs rm\n0 4 * * * app find /x -print0 | xargs -0 rm\n',
      system: true,
    });
    expect([...text.matchAll(/^\| \w+ \| (\d+) \|/gm)].map((m) => m[1]).sort()).toEqual(["1", "3"]);
  });
  it("cron-duplicate-execution-analyzer reports only the doubled start", async () => {
    const line = (at: string, pid: number, cmd: string) => `Jan 15 ${at} web1 CRON[${pid}]: (root) CMD (${cmd})`;
    const text = await run("cron-duplicate-execution-analyzer", {
      input: [line("02:00:01", 1, "/a.sh"), line("03:00:01", 2, "/b.sh"), line("03:00:01", 3, "/b.sh"), line("04:00:01", 4, "/a.sh")].join(
        "\n",
      ),
      year: 2026,
    });
    expect(text).toContain("| /b.sh | 2026-01-15T03:00:01Z | 2026-01-15T03:00:01Z | 0 s |");
    expect(text).not.toContain("| /a.sh |");
  });
});

describe("F001 reliability generators", () => {
  it("cron-concurrent-execution-prevention-generator", async () => {
    const tab = await run("cron-concurrent-execution-prevention-generator", { platform: "crontab", jobName: "sync" });
    expect(fences(tab, "crontab")[0]).toBe("*/5 * * * * /usr/bin/flock -n /var/lock/sync.lock /usr/local/bin/sync.sh");
    const k8s = await run("cron-concurrent-execution-prevention-generator", { platform: "kubernetes", jobName: "sync" });
    expect(parse(fences(k8s, "yaml")[0])).toMatchObject({
      apiVersion: "batch/v1",
      kind: "CronJob",
      metadata: { name: "sync" },
      spec: { concurrencyPolicy: "Forbid" },
    });
  });

  /** Runs a generated script with stand-in commands first on the PATH. */
  const sandbox = (script: string, stubs: Record<string, string>) => {
    const dir = mkdtempSync(path.join(os.tmpdir(), "cron-f001-"));
    for (const [name, body] of Object.entries(stubs)) {
      writeFileSync(path.join(dir, name), `#!/bin/sh\n${body}\n`);
      chmodSync(path.join(dir, name), 0o755);
    }
    const r = spawnSync("bash", ["-c", script], {
      encoding: "utf8",
      env: { ...process.env, PATH: `${dir}:${process.env.PATH}`, TMPDIR: dir },
    });
    return { dir, ...r };
  };

  it("cron-distributed-lock-configuration-generator runs the job only when it gets the lock", async () => {
    const script = fences(await run("cron-distributed-lock-configuration-generator", { command: "echo JOB-RAN" }), "bash")[0].replace(
      "$(cat /proc/sys/kernel/random/uuid)",
      "test-token",
    ); // that file exists on Linux only
    expect(bashSyntax(script)).toBe("");
    const won = sandbox(script, { "redis-cli": 'case "$*" in *SET*) echo OK;; esac' });
    const lost = sandbox(script, { "redis-cli": "echo" });
    expect(won.stdout.trim()).toBe("JOB-RAN");
    expect(lost.stdout.trim()).toBe("lock held by another host, skipping");
    expect([won.status, lost.status]).toEqual([0, 0]);
    rmSync(won.dir, { recursive: true, force: true });
    rmSync(lost.dir, { recursive: true, force: true });
  });

  it("cron-diagnostic-script-generator writes a private report with secrets masked", async () => {
    const script = fences(await run("cron-diagnostic-script-generator", { targetUser: "alice", jobPattern: "backup" }), "bash")[0];
    expect(bashSyntax(script)).toBe("");
    const stub = "exit 0";
    const r = sandbox(script, {
      crontab: 'echo "$@"; echo "DB_PASSWORD=hunter2 /opt/backup.sh"',
      journalctl: 'echo "cron: backup token: abc123"',
      mktemp: 'mkdir -p "$TMPDIR/out"; echo "$TMPDIR/out"',
      systemctl: stub,
      pgrep: stub,
      timedatectl: stub,
      ausearch: stub,
      getenforce: stub,
    });
    expect(r.status).toBe(0);
    const file = path.join(r.dir, "out", "cron-diagnostics.txt");
    const report = readFileSync(file, "utf8");
    expect(report).toContain("-l -u alice");
    expect(report).toContain("DB_PASSWORD=***");
    expect(report).not.toMatch(/hunter2|abc123/);
    expect(execFileSync("ls", ["-l", file], { encoding: "utf8" })).toMatch(/^-rw-------/);
    rmSync(r.dir, { recursive: true, force: true });
  });
});
