/* F018: PHP and Quartz generators cannot be compiled here (no php, no quartz jar). What is asserted against hand-known
   answers: the cron expression the user typed reaches the generated code unchanged, toggles add/remove the documented
   annotations, and the quartz name is quoted. Compilation stays NOT TESTED. */
import { expect } from "vitest";
import { kat } from "../../dev/__tests__/w4-harness";
import { T } from "./f-box";

const C = "cron-tools" as const;
const braces = (s: string) => {
  let d = 0;
  for (const ch of s.replace(/"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'/g, "")) {
    if ("({[".includes(ch)) d++;
    if (")}]".includes(ch)) d--;
    if (d < 0) return false;
  }
  return d === 0;
};

kat(
  C,
  "laravel-task-scheduler-generator",
  "cron expression, timezone and toggles in Laravel Schedule code; crontab line per Laravel docs",
  async () => {
    const r = await T("laravel-task-scheduler-generator", {
      schedule: "0 */4 * * 1-5",
      timezone: "Asia/Phnom_Penh",
      artisan: "inventory:sync",
      oneServer: false,
    });
    expect(r).toContain("Schedule::command('inventory:sync')");
    expect(r).toContain("->cron('0 */4 * * 1-5')");
    expect(r).toContain("->timezone('Asia/Phnom_Penh')");
    expect(r).toContain("->withoutOverlapping()");
    expect(r).not.toContain("->onOneServer()");
    expect(r).toContain("* * * * * cd /var/www/app && php artisan schedule:run >> /dev/null 2>&1");
    expect(braces(r)).toBe(true);
    await expect(T("laravel-task-scheduler-generator", { artisan: "x; rm -rf /" })).rejects.toThrow();
    await expect(T("laravel-task-scheduler-generator", { schedule: "61 * * * *" })).rejects.toThrow();
  },
);

kat(C, "php-cron-script-generator", "crontab line carries the typed expression; lock and exit codes present", async () => {
  const r = await T("php-cron-script-generator", {
    schedule: "0 1 * * *",
    script: "/srv/app/cron/cleanup.php",
    lock: "/var/lock/cleanup.lock",
  });
  expect(r).toContain("# 0 1 * * * /usr/bin/php /srv/app/cron/cleanup.php >> /var/log/job.log 2>&1");
  expect(r).toContain("fopen('/var/lock/cleanup.lock', 'c')");
  expect(r).toContain("LOCK_EX | LOCK_NB");
  expect(r).toContain("exit(1)");
  expect(braces(r)).toBe(true);
  await expect(T("php-cron-script-generator", { script: "relative.php" })).rejects.toThrow();
  await expect(T("php-cron-script-generator", { schedule: "* * *" })).rejects.toThrow();
});

kat(C, "quartz-job-generator", "annotations follow the toggles; JobBuilder identity quoted", async () => {
  const r = await T("quartz-job-generator", {
    className: "SyncJob",
    jobName: "sync",
    group: "ops",
    disallowConcurrent: false,
    persistData: true,
    durable: true,
  });
  expect(r).toContain("public class SyncJob implements Job");
  expect(r).toContain("@PersistJobDataAfterExecution");
  expect(r).not.toContain("@DisallowConcurrentExecution");
  expect(r).toContain('.withIdentity("sync", "ops")');
  expect(r).toContain(".storeDurably()");
  expect(braces(r)).toBe(true);
  const d = await T("quartz-job-generator", {});
  expect(d).toContain("@DisallowConcurrentExecution");
  expect(d).not.toContain("storeDurably");
  await expect(T("quartz-job-generator", { className: "1bad class" })).rejects.toThrow();
});
