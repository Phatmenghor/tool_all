/* Output-correctness known-answer tests (Task A04): 80 previously unverified Cron tools asserted against
 * hand-computed calendar schedules, POSIX crontab(5), Quartz, Spring, EventBridge, Azure NCRONTAB,
 * IANA time zone / DST rules, systemd.time(7), Windows schtasks and RFC 5545 RRULE specifications. */
import { expect } from "vitest";
import { kat, run } from "../../dev/__tests__/w4-harness";

const category = "cron-tools";

async function check(slug: string, options: Record<string, unknown>): Promise<string> {
  const result = await run(category, slug, { language: "en", ...options });
  return String(result);
}

// --------------------------------------------------------------------------- Group 1: Cron Expression Generators (18)

kat(category, "advanced-cron-expression-builder", "Quartz 7-field 6#3 rule and 2027 calendar", async () => {
  const result = await check("advanced-cron-expression-builder", {
    second: "0",
    minute: "15",
    hour: "10",
    dom: "?",
    month: "*",
    dow: "6#3",
    year: "2027",
    dialect: "quartz",
    from: "2027-01-01 00:00",
    count: 2,
  });
  expect(result.split("\n")).toContain("  0 15 10 ? * 6#3 2027");
  // Jan 2027 Fridays: 1, 8, 15 (3rd); Feb 2027 Fridays: 5, 12, 19 (3rd).
  expect(result).toContain("2027-01-15 10:15:00 +00:00");
  expect(result).toContain("2027-02-19 10:15:00 +00:00");
});

kat(category, "6-field-cron-generator", "Spring 6-field seconds step and 2027 calendar", async () => {
  const result = await check("6-field-cron-generator", {
    second: "*/20",
    minute: "5",
    hour: "14",
    dom: "*",
    month: "*",
    days: "mon,wed",
    dialect: "spring",
    from: "2027-01-01 00:00",
    count: 3,
  });
  expect(result.split("\n")).toContain("  */20 5 14 * * 1,3");
  // 2027-01-01 is Friday; first Monday is 2027-01-04.
  expect(result).toContain("2027-01-04 14:05:00 +00:00");
  expect(result).toContain("2027-01-04 14:05:20 +00:00");
  expect(result).toContain("2027-01-04 14:05:40 +00:00");
});

kat(category, "7-field-cron-generator", "Quartz 7-field year bound and Gregorian leap-year rule", async () => {
  const result = await check("7-field-cron-generator", {
    second: "0",
    minute: "0",
    hour: "12",
    dom: "29",
    month: "2",
    dow: "?",
    year: "2027-2032",
    from: "2027-01-01 00:00",
    count: 3,
  });
  expect(result.split("\n")).toContain("  0 0 12 29 2 ? 2027-2032");
  expect(result).toContain("2028-02-29 12:00:00 +00:00");
  expect(result).toContain("2032-02-29 12:00:00 +00:00");
  expect(result).not.toContain("2036-02-29");
});

kat(category, "linux-cron-generator", "crontab(5) percent escaping and /etc/cron.d user column", async () => {
  const result = await check("linux-cron-generator", {
    minute: "10",
    hour: "3",
    dom: "*",
    month: "*",
    days: "sun",
    command: "date +%F",
    user: "ops",
    mailto: "ops@example.test",
    logfile: "/var/log/job.log",
    from: "2027-01-01 00:00",
    count: 2,
  });
  expect(result.split("\n")).toContain("MAILTO=ops@example.test");
  expect(result.split("\n")).toContain("10 3 * * 0 date +\\%F >> /var/log/job.log 2>&1");
  expect(result.split("\n")).toContain("10 3 * * 0 ops date +\\%F >> /var/log/job.log 2>&1");
  // First Sunday after Fri 2027-01-01 is Sun 2027-01-03.
  expect(result).toContain("2027-01-03 03:10:00 +00:00");
});

kat(category, "quartz-cron-generator", "Quartz 1-based weekday numbering and CronScheduleBuilder API", async () => {
  const result = await check("quartz-cron-generator", {
    minute: "45",
    hour: "6",
    dom: "*",
    month: "*",
    days: "sun,fri",
    timezone: "Asia/Tokyo",
    from: "2027-01-01 00:00",
    count: 2,
  });
  // Sunday=1, Friday=6 in Quartz; DOM becomes '?'.
  expect(result.split("\n")).toContain("  0 45 6 ? * 1,6");
  expect(result).toContain('CronScheduleBuilder.cronSchedule("0 45 6 ? * 1,6")');
  expect(result).toContain('TimeZone.getTimeZone("Asia/Tokyo")');
  expect(result).toContain("2027-01-01 06:45:00 +09:00");
});

kat(category, "spring-boot-cron-generator", "Spring @Scheduled 6-field syntax and zone attribute", async () => {
  const result = await check("spring-boot-cron-generator", {
    minute: "20",
    hour: "4",
    dom: "*",
    month: "*",
    days: "mon-fri",
    name: "syncLedger",
    timezone: "Asia/Phnom_Penh",
    from: "2027-01-01 00:00",
    count: 2,
  });
  expect(result.split("\n")).toContain("  0 20 4 * * 1-5");
  expect(result).toContain('@Scheduled(cron = "0 20 4 * * 1-5", zone = "Asia/Phnom_Penh")');
  expect(result).toContain("public void syncLedger()");
  expect(result).toContain("2027-01-01 04:20:00 +07:00");
  expect(result).toContain("2027-01-04 04:20:00 +07:00");
});

kat(category, "spring-scheduler-cron-generator", "Spring CronTrigger and CronExpression.parse 6-field contract", async () => {
  const result = await check("spring-scheduler-cron-generator", {
    minute: "5",
    hour: "18",
    dom: "15",
    month: "*",
    days: "*",
    timezone: "Europe/London",
    from: "2027-01-01 00:00",
    count: 2,
  });
  expect(result.split("\n")).toContain("  0 5 18 15 * *");
  expect(result).toContain('new CronTrigger("0 5 18 15 * *", TimeZone.getTimeZone("Europe/London"))');
  expect(result).toContain('CronExpression.parse("0 5 18 15 * *")');
  expect(result).toContain("2027-01-15 18:05:00 +00:00");
  expect(result).toContain("2027-02-15 18:05:00 +00:00");
});

kat(category, "jenkins-cron-generator", "Jenkins H hash substitution and TZ prefix syntax", async () => {
  const hashed = await check("jenkins-cron-generator", {
    minute: "15",
    hour: "2",
    dom: "*",
    month: "*",
    days: "mon-fri",
    hash: "yes",
    timezone: "UTC",
    from: "2027-01-01 00:00",
    count: 2,
  });
  expect(hashed).toContain("cron('H 2 * * 1-5')");
  expect(hashed.split("\n")).toContain("H 2 * * 1-5");

  const unhashed = await check("jenkins-cron-generator", {
    minute: "15",
    hour: "2",
    dom: "*",
    month: "*",
    days: "mon-fri",
    hash: "no",
    timezone: "Asia/Tokyo",
    from: "2027-01-01 00:00",
    count: 2,
  });
  expect(unhashed).toContain("cron('TZ=Asia/Tokyo\\n15 2 * * 1-5')");
  expect(unhashed).toContain("TZ=Asia/Tokyo\n15 2 * * 1-5");
});

kat(category, "aws-eventbridge-cron-generator", "AWS EventBridge 6-field cron(...) weekday numbering and CLI syntax", async () => {
  const result = await check("aws-eventbridge-cron-generator", {
    minute: "30",
    hour: "14",
    dom: "*",
    month: "*",
    days: "mon-fri",
    name: "nightly-etl",
    from: "2027-01-01 00:00",
    count: 2,
  });
  // EventBridge: 1=SUN..7=SAT so MON-FRI is 2-6, DOM is '?', trailing year is '*'.
  expect(result.split("\n")).toContain("  cron(30 14 ? * 2-6 *)");
  expect(result).toContain('aws events put-rule --name nightly-etl --schedule-expression "cron(30 14 ? * 2-6 *)"');
  expect(result).toContain("2027-01-01 14:30:00 +00:00");
  expect(result).toContain("2027-01-04 14:30:00 +00:00");
});

kat(category, "azure-functions-ncrontab-generator", "Azure Functions 6-field NCRONTAB TimerTrigger format", async () => {
  const result = await check("azure-functions-ncrontab-generator", {
    minute: "*/10",
    hour: "9-11",
    dom: "*",
    month: "*",
    days: "*",
    name: "PollQueue",
    timezone: "UTC",
    from: "2027-01-01 00:00",
    count: 2,
  });
  expect(result.split("\n")).toContain("  0 */10 9-11 * * *");
  expect(result).toContain('[Function("PollQueue")]');
  expect(result).toContain('[TimerTrigger("0 */10 9-11 * * *")]');
  expect(result).toContain("2027-01-01 09:00:00 +00:00");
  expect(result).toContain("2027-01-01 09:10:00 +00:00");
});

kat(category, "google-cloud-run-job-schedule-generator", "Cloud Run jobs :run URI and gcloud scheduler flags", async () => {
  const result = await check("google-cloud-run-job-schedule-generator", {
    minute: "0",
    hour: "4",
    dom: "1",
    month: "*",
    days: "*",
    name: "run-monthly",
    project: "acme-prod",
    region: "asia-southeast1",
    job: "billing",
    timezone: "Asia/Phnom_Penh",
    from: "2027-01-01 00:00",
    count: 2,
  });
  expect(result.split("\n")).toContain("  0 4 1 * *");
  expect(result).toContain('--schedule="0 4 1 * *"');
  expect(result).toContain('--time-zone="Asia/Phnom_Penh"');
  expect(result).toContain("https://asia-southeast1-run.googleapis.com/apis/run.googleapis.com/v1/namespaces/acme-prod/jobs/billing:run");
  expect(result).toContain("2027-01-01 04:00:00 +07:00");
  expect(result).toContain("2027-02-01 04:00:00 +07:00");
});

kat(category, "nodejs-cron-generator", "node-cron 5-field vs cron CronJob 6-field syntax and 2027 calendar", async () => {
  const result = await check("nodejs-cron-generator", {
    minute: "15",
    hour: "7",
    dom: "*",
    month: "*",
    days: "tue,thu",
    timezone: "Asia/Singapore",
    from: "2027-01-01 00:00",
    count: 2,
  });
  expect(result).toContain("cron.schedule('15 7 * * 2,4'");
  expect(result).toContain("timezone: 'Asia/Singapore'");
  expect(result).toContain("new CronJob('0 15 7 * * 2,4'");
  // First Tue/Thu after Fri 2027-01-01 are Tue Jan 5 and Thu Jan 7.
  expect(result).toContain("2027-01-05 07:15:00 +08:00");
  expect(result).toContain("2027-01-07 07:15:00 +08:00");
});

kat(category, "python-cron-generator", "APScheduler named weekdays and croniter 5-field syntax", async () => {
  const result = await check("python-cron-generator", {
    minute: "40",
    hour: "22",
    dom: "*",
    month: "*",
    days: "mon,fri",
    timezone: "UTC",
    from: "2027-01-01 00:00",
    count: 2,
  });
  expect(result.split("\n")).toContain("  40 22 * * 1,5");
  expect(result).toContain('CronTrigger(minute="40", hour="22", day="*", month="*", day_of_week="mon,fri", timezone="UTC")');
  expect(result).toContain('croniter("40 22 * * 1,5"');
  expect(result).toContain("2027-01-01 22:40:00 +00:00");
  expect(result).toContain("2027-01-04 22:40:00 +00:00");
});

kat(category, "hangfire-cron-generator", "Hangfire RecurringJob.AddOrUpdate 5-field Cronos expression", async () => {
  const result = await check("hangfire-cron-generator", {
    minute: "30",
    hour: "1",
    dom: "*",
    month: "*",
    days: "sun",
    name: "purge-cache",
    timezone: "UTC",
    from: "2027-01-01 00:00",
    count: 2,
  });
  expect(result).toContain('"purge-cache"');
  expect(result).toContain('"30 1 * * 0"');
  expect(result).toContain('TimeZoneInfo.FindSystemTimeZoneById("UTC")');
  expect(result).toContain("2027-01-03 01:30:00 +00:00");
  expect(result).toContain("2027-01-10 01:30:00 +00:00");
});

kat(category, "laravel-scheduler-expression-generator", "Laravel fluent scheduler helper and cron() equivalence", async () => {
  const result = await check("laravel-scheduler-expression-generator", {
    minute: "30",
    hour: "8",
    dom: "*",
    month: "*",
    days: "mon-fri",
    command: "reports:daily",
    timezone: "Asia/Phnom_Penh",
    from: "2027-01-01 00:00",
    count: 2,
  });
  expect(result).toContain("Schedule::command('reports:daily')->weekdays()->at('08:30')->timezone('Asia/Phnom_Penh');");
  expect(result).toContain("Schedule::command('reports:daily')->cron('30 8 * * 1-5')->timezone('Asia/Phnom_Penh');");
});

kat(category, "wordpress-cron-schedule-generator", "WP-Cron interval arithmetic (hours to seconds) and hook registration", async () => {
  const result = await check("wordpress-cron-schedule-generator", {
    every: 4,
    unit: "hours",
    hook: "sync_catalog",
  });
  // 4 hours = 4 * 3600 = 14400 seconds.
  expect(result).toContain("Interval: 14400 s (4 hours)");
  expect(result).toContain("'interval' => 14400");
  expect(result).toContain("wp_schedule_event(time(), 'every_4_hours', 'sync_catalog')");
});

kat(category, "docker-cron-expression-generator", "Docker host crontab and foreground cron -f container lines", async () => {
  const result = await check("docker-cron-expression-generator", {
    minute: "0",
    hour: "5",
    dom: "*",
    month: "*",
    days: "*",
    container: "api-worker",
    image: "alpine:3.21",
    command: "/app/prune.sh",
    from: "2027-01-01 00:00",
    count: 2,
  });
  expect(result.split("\n")).toContain("0 5 * * * docker exec api-worker /app/prune.sh");
  expect(result.split("\n")).toContain("0 5 * * * docker run --rm alpine:3.21 /app/prune.sh");
  expect(result.split("\n")).toContain('CMD ["cron", "-f"]');
});

kat(category, "natural-language-to-cron-generator", "English schedule grammar to POSIX cron and unparseable rejection", async () => {
  const good = await check("natural-language-to-cron-generator", {
    input: "every 15 minutes between 9am and 5pm on weekdays",
    dialect: "unix",
    from: "2027-01-01 00:00",
    count: 3,
  });
  expect(good.split("\n")).toContain("  */15 9-17 * * 1,2,3,4,5");
  expect(good).toContain("2027-01-01 09:00:00 +00:00");
  expect(good).toContain("2027-01-01 09:15:00 +00:00");
  expect(good).toContain("2027-01-01 09:30:00 +00:00");

  const bad = await check("natural-language-to-cron-generator", {
    input: "make coffee tomorrow",
    dialect: "unix",
    from: "2027-01-01 00:00",
  });
  expect(bad).toContain("Cannot read the phrase.");
});

// --------------------------------------------------------------------------- Group 2: Common Schedule Generators (15)

kat(category, "every-second-cron-generator", "6-field sub-minute step and honest Unix refusal", async () => {
  const q = await check("every-second-cron-generator", {
    interval: 15,
    dialect: "quartz",
    from: "2027-01-01 00:00:00",
    count: 4,
  });
  expect(q.split("\n")).toContain("  */15 * * * * ?");
  // Strictly after 00:00:00: :15, :30, :45, 00:01:00.
  expect(q).toContain("2027-01-01 00:00:15 +00:00");
  expect(q).toContain("2027-01-01 00:00:30 +00:00");
  expect(q).toContain("2027-01-01 00:00:45 +00:00");
  expect(q).toContain("2027-01-01 00:01:00 +00:00");

  const unix = await check("every-second-cron-generator", {
    interval: 15,
    dialect: "unix",
    from: "2027-01-01 00:00:00",
  });
  expect(unix).toContain("cannot convert");
});

kat(category, "biweekly-schedule-generator", "14-day Monday cadence starting 2027-01-04", async () => {
  const result = await check("biweekly-schedule-generator", {
    days: "mon",
    time: "09:00",
    start: "2027-01-04",
    from: "2027-01-01 00:00",
    count: 3,
  });
  expect(result.split("\n")).toContain("  0 9 * * 1");
  // Mondays every 2 weeks from 2027-01-04: Jan 4, Jan 18, Feb 1 (not Jan 11 or Jan 25).
  expect(result).toContain("2027-01-04 09:00:00 +00:00");
  expect(result).toContain("2027-01-18 09:00:00 +00:00");
  expect(result).toContain("2027-02-01 09:00:00 +00:00");
  expect(result).not.toContain("2027-01-11 09:00:00");
});

kat(category, "business-hours-cron-generator", "Closing-hour boundary rule (includeEnd true vs false)", async () => {
  const withEnd = await check("business-hours-cron-generator", {
    start: 9,
    end: 17,
    every: 30,
    includeEnd: true,
    days: "mon-fri",
    from: "2027-01-01 00:00",
    count: 3,
  });
  expect(withEnd.split("\n")).toContain("  */30 9-16 * * 1-5");
  expect(withEnd.split("\n")).toContain("  0 17 * * 1-5");
  expect(withEnd).toContain("2027-01-01 09:00:00 +00:00");
  expect(withEnd).toContain("2027-01-01 09:30:00 +00:00");

  const withoutEnd = await check("business-hours-cron-generator", {
    start: 9,
    end: 17,
    every: 30,
    includeEnd: false,
    days: "mon-fri",
    from: "2027-01-01 00:00",
    count: 2,
  });
  expect(withoutEnd.split("\n")).toContain("  */30 9-16 * * 1-5");
  expect(withoutEnd.split("\n")).not.toContain("  0 17 * * 1-5");
});

kat(category, "working-days-cron-generator", "Sunday-Thursday workweek (0-4) and 2027 calendar", async () => {
  const result = await check("working-days-cron-generator", {
    days: "sun-thu",
    times: "08:15",
    from: "2027-01-01 00:00",
    count: 3,
  });
  expect(result.split("\n")).toContain("  15 8 * * 0-4");
  // Fri Jan 1 and Sat Jan 2 skipped; runs Sun Jan 3, Mon Jan 4, Tue Jan 5.
  expect(result).toContain("2027-01-03 08:15:00 +00:00");
  expect(result).toContain("2027-01-04 08:15:00 +00:00");
  expect(result).toContain("2027-01-05 08:15:00 +00:00");
});

kat(category, "morning-cron-generator", "Fixed morning HH:MM on weekdays in 2027", async () => {
  const result = await check("morning-cron-generator", {
    time: "07:25",
    days: "mon-fri",
    from: "2027-01-01 00:00",
    count: 2,
  });
  expect(result.split("\n")).toContain("  25 7 * * 1-5");
  expect(result).toContain("2027-01-01 07:25:00 +00:00");
  expect(result).toContain("2027-01-04 07:25:00 +00:00");
});

kat(category, "evening-cron-generator", "Fixed evening HH:MM on Sat/Sun (0,6) in 2027", async () => {
  const result = await check("evening-cron-generator", {
    time: "21:40",
    days: "sat,sun",
    from: "2027-01-01 00:00",
    count: 2,
  });
  expect(result.split("\n")).toContain("  40 21 * * 0,6");
  expect(result).toContain("2027-01-02 21:40:00 +00:00");
  expect(result).toContain("2027-01-03 21:40:00 +00:00");
});

kat(category, "specific-date-schedule-generator", "One-time date across Quartz, EventBridge at() and systemd OnCalendar", async () => {
  const result = await check("specific-date-schedule-generator", {
    date: "2027-06-15",
    time: "14:20",
    dialect: "quartz",
    from: "2027-01-01 00:00",
    count: 3,
  });
  expect(result.split("\n")).toContain("  0 20 14 15 6 ? 2027");
  expect(result).toContain("at(2027-06-15T14:20:00)");
  expect(result).toContain("OnCalendar=2027-06-15 14:20:00");
  expect(result).toContain("  1. 2027-06-15 14:20:00 +00:00");
  expect(result).not.toContain("  2. ");
});

kat(category, "specific-day-of-week-cron-generator", "Shared-minute grouping on Tue/Thu (2,4) in 2027", async () => {
  const result = await check("specific-day-of-week-cron-generator", {
    days: "tue,thu",
    times: "11:05,16:05",
    from: "2027-01-01 00:00",
    count: 3,
  });
  expect(result.split("\n")).toContain("  5 11,16 * * 2,4");
  expect(result).toContain("2027-01-05 11:05:00 +00:00");
  expect(result).toContain("2027-01-05 16:05:00 +00:00");
  expect(result).toContain("2027-01-07 11:05:00 +00:00");
});

kat(category, "last-day-of-month-schedule-generator", "Quartz L month-end rule across 31/28/31-day months in 2027", async () => {
  const result = await check("last-day-of-month-schedule-generator", {
    time: "23:15",
    dialect: "quartz",
    from: "2027-01-01 00:00",
    count: 3,
  });
  expect(result.split("\n")).toContain("  0 15 23 L * ?");
  expect(result).toContain("OnCalendar=*-*~01 23:15:00");
  expect(result).toContain("2027-01-31 23:15:00 +00:00");
  expect(result).toContain("2027-02-28 23:15:00 +00:00");
  expect(result).toContain("2027-03-31 23:15:00 +00:00");
});

kat(category, "first-weekday-of-month-schedule-generator", "Quartz 1W rule including Saturday May 1 -> Monday May 3 2027", async () => {
  const result = await check("first-weekday-of-month-schedule-generator", {
    time: "08:00",
    dialect: "quartz",
    from: "2027-04-01 00:00",
    count: 3,
  });
  expect(result.split("\n")).toContain("  0 0 8 1W * ?");
  // 2027-04-01 is Thu; 2027-05-01 is Sat -> Mon 2027-05-03; 2027-06-01 is Tue.
  expect(result).toContain("2027-04-01 08:00:00 +00:00");
  expect(result).toContain("2027-05-03 08:00:00 +00:00");
  expect(result).toContain("2027-06-01 08:00:00 +00:00");
});

kat(category, "last-weekday-of-month-schedule-generator", "Quartz LW rule across Sunday and Wednesday month-ends in 2027", async () => {
  const result = await check("last-weekday-of-month-schedule-generator", {
    time: "17:30",
    dialect: "quartz",
    from: "2027-01-01 00:00",
    count: 3,
  });
  expect(result.split("\n")).toContain("  0 30 17 LW * ?");
  // Jan 31 Sun -> Fri Jan 29; Feb 28 Sun -> Fri Feb 26; Mar 31 Wed -> Wed Mar 31.
  expect(result).toContain("2027-01-29 17:30:00 +00:00");
  expect(result).toContain("2027-02-26 17:30:00 +00:00");
  expect(result).toContain("2027-03-31 17:30:00 +00:00");
});

kat(category, "nth-weekday-of-month-schedule-generator", "Quartz 3#2 (2nd Tuesday) across Jan-Mar 2027", async () => {
  const result = await check("nth-weekday-of-month-schedule-generator", {
    nth: "2",
    weekday: "tue",
    time: "10:00",
    dialect: "quartz",
    from: "2027-01-01 00:00",
    count: 3,
  });
  expect(result.split("\n")).toContain("  0 0 10 ? * 3#2");
  // Jan 2027: 1st Tue=5, 2nd Tue=12; Feb 2027: 1st Tue=2, 2nd Tue=9; Mar 2027: 1st Tue=2, 2nd Tue=9.
  expect(result).toContain("2027-01-12 10:00:00 +00:00");
  expect(result).toContain("2027-02-09 10:00:00 +00:00");
  expect(result).toContain("2027-03-09 10:00:00 +00:00");
});

kat(category, "custom-time-range-cron-generator", "Exact minute-group decomposition of 08:30-10:00 every 30 min", async () => {
  const result = await check("custom-time-range-cron-generator", {
    start: "08:30",
    end: "10:00",
    every: 30,
    days: "mon-fri",
    from: "2027-01-01 00:00",
    count: 4,
  });
  expect(result.split("\n")).toContain("  0 9,10 * * 1-5");
  expect(result.split("\n")).toContain("  30 8,9 * * 1-5");
  expect(result).toContain("4 runs per day.");
  expect(result).toContain("2027-01-01 08:30:00 +00:00");
  expect(result).toContain("2027-01-01 09:00:00 +00:00");
  expect(result).toContain("2027-01-01 09:30:00 +00:00");
  expect(result).toContain("2027-01-01 10:00:00 +00:00");
});

kat(category, "seasonal-schedule-generator", "Meteorological southern summer (Dec-Feb) and Cambodian wet season (May-Oct)", async () => {
  const southSummer = await check("seasonal-schedule-generator", {
    season: "summer",
    hemisphere: "south",
    time: "06:30",
    days: "*",
    from: "2027-01-01 00:00",
    count: 2,
  });
  expect(southSummer.split("\n")).toContain("  30 6 * 1,2,12 *");
  expect(southSummer).toContain("2027-01-01 06:30:00 +00:00");

  const wet = await check("seasonal-schedule-generator", {
    season: "wet",
    time: "06:30",
    days: "*",
    from: "2027-01-01 00:00",
    count: 2,
  });
  expect(wet.split("\n")).toContain("  30 6 * 5-10 *");
  expect(wet).toContain("2027-05-01 06:30:00 +00:00");
});

kat(category, "holiday-aware-schedule-generator", "Weekday schedule skipping Friday Jan 1 and Monday Jan 4 2027 holidays", async () => {
  const result = await check("holiday-aware-schedule-generator", {
    days: "mon-fri",
    time: "08:00",
    holidays: "2027-01-01\n2027-01-04",
    from: "2027-01-01 00:00",
    count: 2,
  });
  expect(result.split("\n")).toContain("  0 8 * * 1-5");
  expect(result).toContain("2027-01-05 08:00:00 +00:00");
  expect(result).toContain("2027-01-06 08:00:00 +00:00");
  expect(result).not.toContain("2027-01-01 08:00:00");
  expect(result).not.toContain("2027-01-04 08:00:00");
});

// --------------------------------------------------------------------------- Group 3: Cron Parsing & Explanation (3)

kat(category, "cron-special-character-inspector", "Special-character field positions and dialect support table", async () => {
  const result = await check("cron-special-character-inspector", { input: "0 15 10 ? * 6#3" });
  expect(result).toContain('"?" Question mark  - field 4 (?)');
  expect(result).toContain('"*" Asterisk  - field 5 (*)');
  expect(result).toContain('"#" Hash (nth)  - field 6 (6#3)');
  expect(result).toContain("Supported in: Quartz, Spring, AWS EventBridge");
});

kat(category, "cron-expression-breakdown", "POSIX 5-field positional breakdown diagram", async () => {
  const result = await check("cron-expression-breakdown", { input: "15 4 1,10 * 1-5" });
  expect(result.split("\n")[0]).toBe("15 4 1,10 * 1-5");
  expect(result).toContain("+-- minutes:");
  expect(result).toContain("+-- hours:");
  expect(result).toContain("+-- day of month:");
  expect(result).toContain("+-- month:");
  expect(result).toContain("+-- day of week:");
});

kat(category, "cron-expression-comparison", "Semantic schedule equivalence (@weekly == 0 0 * * 0) and inequality", async () => {
  const same = await check("cron-expression-comparison", {
    input: "0 0 * * 0\n@weekly",
    from: "2027-01-01 00:00",
  });
  expect(same).toContain("Same schedule: the next 400 runs are identical (UTC).");

  const diff = await check("cron-expression-comparison", {
    input: "0 9 * * 1\n0 10 * * 1",
    from: "2027-01-01 00:00",
  });
  expect(diff).toContain("! hours: A 9  |  B 10");
  expect(diff).toContain("Different schedules (UTC).");
});

// --------------------------------------------------------------------------- Group 4: Cron Validation & Analysis (13)

kat(category, "cron-syntax-checker", "Cross-dialect acceptance matrix for 6-field Quartz expression with ? and #", async () => {
  const result = await check("cron-syntax-checker", { input: "0 15 10 ? * 6#3" });
  expect(result).toContain("OK     Quartz");
  expect(result).toContain("OK     Spring");
  expect(result).toContain("FAIL   Unix cron");
  expect(result).toContain("FAIL   GitHub Actions");
  expect(result).toContain("FAIL   Azure NCRONTAB");
});

kat(category, "cron-field-range-validator", "POSIX field range bounds (0-59, 0-23, 1-31, 1-12, 0-7)", async () => {
  const bad = await check("cron-field-range-validator", {
    input: "60 25 32 13 9",
    dialect: "unix",
    from: "2027-01-01 00:00",
  });
  expect(bad).toContain("Out of range:");
  expect(bad).toContain("ERROR [minute]");
  expect(bad).toContain("ERROR [hour]");
  expect(bad).toContain("ERROR [dom]");
  expect(bad).toContain("ERROR [month]");
  expect(bad).toContain("ERROR [dow]");

  const good = await check("cron-field-range-validator", {
    input: "59 23 31 12 7",
    dialect: "unix",
    from: "2027-01-01 00:00",
  });
  expect(good).toContain("OK: all values are inside their ranges.");
});

kat(category, "cron-special-character-validator", "Dialect-specific L and ? support rules", async () => {
  const bad = await check("cron-special-character-validator", {
    input: "0 9 L * *",
    dialect: "unix",
    from: "2027-01-01 00:00",
  });
  expect(bad).toContain('FAIL "L" in field 3 (L): not supported here; supported in Quartz, Spring, AWS EventBridge');

  const good = await check("cron-special-character-validator", {
    input: "0 0 12 L * ?",
    dialect: "quartz",
    from: "2027-01-01 00:00",
  });
  expect(good).toContain('OK   "L" in field 4 (L):');
  expect(good).toContain('OK   "?" in field 6 (?):');
});

kat(category, "cron-dialect-detector", "Unique syntax markers for Jenkins H and AWS EventBridge cron(...)", async () => {
  const jenkins = await check("cron-dialect-detector", { input: "H/15 * * * *" });
  expect(jenkins).toContain("Most likely: Jenkins (5 fields with H)");

  const eb = await check("cron-dialect-detector", { input: "cron(0 12 ? * MON-FRI *)" });
  expect(eb).toContain("Most likely: AWS EventBridge cron (6 fields with year)");
});

kat(category, "cron-invalid-date-detector", "Gregorian calendar month lengths (Feb 30 impossible, day 31 in 7 months)", async () => {
  const feb30 = await check("cron-invalid-date-detector", {
    input: "0 0 30 2 *",
    from: "2027-01-01 00:00",
  });
  expect(feb30).toContain("ERROR [dom]: Day 30 never exists in month 2: this schedule can never run.");

  const day31 = await check("cron-invalid-date-detector", {
    input: "0 0 31 * *",
    from: "2027-01-01 00:00",
  });
  expect(day31).toContain("WARNING [dom]: Day 31 exists in only 7 months");
});

kat(category, "cron-duplicate-schedule-detector", "Sunday equivalence across 0, 7 and @weekly", async () => {
  const result = await check("cron-duplicate-schedule-detector", {
    input: "0 0 * * 0\n@weekly\n0 9 * * 1\n0 0 * * 7",
    from: "2027-01-01 00:00",
  });
  expect(result).toContain("4 schedules, 1 duplicate group(s)");
  expect(result).toContain("  line 1: 0 0 * * 0");
  expect(result).toContain("  line 2: @weekly");
  expect(result).toContain("  line 4: 0 0 * * 7");
  expect(result).not.toContain("  line 3:");
});

kat(category, "cron-overlapping-schedule-detector", "Same-minute collision of hourly :00 and */20 schedules", async () => {
  const hit = await check("cron-overlapping-schedule-detector", {
    input: "0 * * * *\n*/20 * * * *",
    from: "2027-01-01 00:00",
  });
  expect(hit).toContain("2027-01-01 01:00Z  #1 & #2  (same minute)");

  const clean = await check("cron-overlapping-schedule-detector", {
    input: "10 * * * *\n25 * * * *",
    from: "2027-01-01 00:00",
  });
  expect(clean).toContain("No overlap found in the next runs.");
});

kat(category, "cron-schedule-conflict-detector", "Near-collision within 5-minute conflict window", async () => {
  const result = await check("cron-schedule-conflict-detector", {
    input: "0 3 * * *\n4 3 * * *",
    window: 5,
    from: "2027-01-01 00:00",
  });
  expect(result).toContain("2027-01-01 03:00Z  #1 & #2  (+4 min)");
});

kat(category, "cron-execution-frequency-analyzer", "Daily noon schedule in non-leap 2027 (365 runs/year, 1 d gap)", async () => {
  const result = await check("cron-execution-frequency-analyzer", {
    input: "0 12 * * *",
    from: "2027-01-01 00:00",
  });
  expect(result).toContain("Per year (exact): 365");
  expect(result).toContain("Shortest gap: 1 d");
  expect(result).toContain("Longest gap: 1 d");
  expect(result).toContain("Average gap: 1 d");
});

kat(category, "cron-excessive-frequency-detector", "Threshold (>500/day) and GitHub Actions 5-min minimum check", async () => {
  const loud = await check("cron-excessive-frequency-detector", {
    input: "*/2 * * * *",
    maxPerDay: 500,
    from: "2027-01-01 00:00",
  });
  // */2 = 720 runs/day > 500 and gap 2 min < 5 min.
  expect(loud).toContain("EXCESSIVE: more than 500 runs per day.");
  expect(loud).toContain("GitHub Actions: documented shortest interval 5 min.");

  const quiet = await check("cron-excessive-frequency-detector", {
    input: "0 */2 * * *",
    maxPerDay: 500,
    from: "2027-01-01 00:00",
  });
  expect(quiet).toContain("OK: the frequency is below the thresholds.");
});

kat(category, "cron-schedule-gap-analyzer", "Non-divisor step */25 yields 25 min and 10 min gaps", async () => {
  const result = await check("cron-schedule-gap-analyzer", {
    input: "*/25 * * * *",
    from: "2027-01-01 00:00",
    count: 10,
  });
  // Minutes 0, 25, 50 -> gaps 25m, 25m, 10m.
  expect(result).toContain("Shortest: 10 min");
  expect(result).toContain("Longest: 25 min");
  expect(result).toContain("Uneven: the gaps differ.");
});

kat(category, "cron-schedule-coverage-analyzer", "Active hours 9-11 Mon-Fri leave 21 idle hours and empty Sat/Sun rows", async () => {
  const result = await check("cron-schedule-coverage-analyzer", {
    input: "0 9-11 * * 1-5",
    from: "2027-01-01 00:00",
  });
  expect(result).toContain("Hours with no run on any day: 0, 1, 2, 3, 4, 5, 6, 7, 8, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23");
  const sunRow = result.split("\n").find((line) => line.startsWith("Sun  "));
  expect(sunRow).toBeDefined();
  expect(sunRow?.replace(/^Sun\s+/, "").replace(/[.\s]/g, "")).toBe("");
});

kat(category, "cron-day-of-month-and-day-of-week-analyzer", "Vixie OR rule vs Spring AND rule on 13th and Friday in 2027", async () => {
  const unixOr = await check("cron-day-of-month-and-day-of-week-analyzer", {
    input: "0 9 13 * 5",
    dialect: "unix",
    from: "2027-01-01 00:00",
  });
  expect(unixOr).toContain("EITHER field matches (Vixie OR rule)");
  // Jan 1 Fri, Jan 8 Fri, Jan 13 Wed (13th), Jan 15 Fri.
  expect(unixOr).toContain("  2027-01-01");
  expect(unixOr).toContain("  2027-01-08");
  expect(unixOr).toContain("  2027-01-13");

  const springAnd = await check("cron-day-of-month-and-day-of-week-analyzer", {
    input: "0 0 9 13 * 5",
    dialect: "spring",
    from: "2027-01-01 00:00",
  });
  expect(springAnd).toContain("must match BOTH fields");
  // First Friday the 13th in 2027 is 2027-08-13.
  expect(springAnd).toContain("  2027-08-13");
  expect(springAnd).not.toContain("  2027-01-13");
});

// --------------------------------------------------------------------------- Group 5: Cron Execution Calculators (12)

kat(category, "cron-execution-date-calculator", "Per-day run counts on 1st and 15th across Jan-Feb 2027", async () => {
  const result = await check("cron-execution-date-calculator", {
    input: "0 8,20 1,15 * *",
    from: "2027-01-01 00:00",
    to: "2027-03-01 00:00",
  });
  expect(result).toContain("4 days with runs, 8 runs");
  expect(result).toContain("2027-01-01  x 2");
  expect(result).toContain("2027-01-15  x 2");
  expect(result).toContain("2027-02-01  x 2");
  expect(result).toContain("2027-02-15  x 2");
});

kat(category, "cron-execution-time-calculator", "Cartesian product of minutes (15,45) and hours (9,14)", async () => {
  const result = await check("cron-execution-time-calculator", {
    input: "15,45 9,14 * * *",
    from: "2027-01-01 00:00",
  });
  expect(result).toContain("Times on the first matching day (2027-01-01): 4");
  expect(result).toContain("First: 09:15:00   Last: 14:45:00");
  expect(result).toContain("09:15:00  09:45:00  14:15:00  14:45:00");
});

kat(category, "cron-execution-interval-calculator", "Hand-computed min/max/avg gaps for 09:00, 12:00, 18:00 daily", async () => {
  const result = await check("cron-execution-interval-calculator", {
    input: "0 9,12,18 * * *",
    from: "2027-01-01 00:00",
    count: 10,
  });
  // Gaps: 3h, 6h, 15h repeated 3 times = 72h / 9 gaps = 8h average.
  expect(result).toContain("Shortest: 3 h");
  expect(result).toContain("Longest: 15 h");
  expect(result).toContain("Average: 8 h");
});

kat(category, "cron-execution-frequency-calculator", "Every-4-hour exact count over 365 days from 2027-01-01 00:00", async () => {
  const result = await check("cron-execution-frequency-calculator", {
    input: "0 */4 * * *",
    from: "2027-01-01 00:00",
  });
  // 365 days * 6 runs/day = 2190 exactly (window 2027-01-01 00:00 up to, not including, 2028-01-01 00:00).
  expect(result).toContain("Per year:   2190 (exact, next 365 days)");
  expect(result).toContain("Per day:    6\n");
  expect(result).toContain("One run every 4 h (average)");
});

kat(category, "cron-execution-count-calculator", "Exact arithmetic count: 7 days * 24 hours * 4 runs/hour = 672", async () => {
  const result = await check("cron-execution-count-calculator", {
    input: "*/15 * * * *",
    from: "2027-01-01 00:00",
    to: "2027-01-08 00:00",
  });
  expect(result).toContain("Runs in this window: 672");
});

kat(category, "cron-average-execution-interval-calculator", "Every 3 hours = 3 h = 10800 s", async () => {
  const result = await check("cron-average-execution-interval-calculator", {
    input: "0 */3 * * *",
    from: "2027-01-01 00:00",
  });
  expect(result).toContain("Average interval: 3 h  (10800 s)");
});

kat(category, "cron-execution-window-calculator", "Half-open [02:00, 04:00) window with */20 gives 6 runs", async () => {
  const result = await check("cron-execution-window-calculator", {
    input: "*/20 * * * *",
    from: "2027-01-10 02:00",
    to: "2027-01-10 04:00",
  });
  expect(result).toContain("Runs in the window: 6");
  expect(result).toContain("First: 2027-01-10 02:00:00 +00:00");
  expect(result).toContain("Last:  2027-01-10 03:40:00 +00:00");
});

kat(category, "cron-schedule-duration-calculator", "5th run of 0 */6 * * * strictly after 2027-01-01 00:00 is +30 h", async () => {
  const result = await check("cron-schedule-duration-calculator", {
    input: "0 */6 * * *",
    from: "2027-01-01 00:00",
    runs: 5,
  });
  expect(result).toContain("Run number 5: 2027-01-02 06:00:00 +00:00");
  expect(result).toContain("Duration: 1 d 6 h");
});

kat(category, "cron-missed-schedule-calculator", "Missed run count in (lastRun, now] and Kubernetes >100 missed-start rule", async () => {
  const unix = await check("cron-missed-schedule-calculator", {
    input: "*/15 * * * *",
    lastRun: "2027-01-01 09:00",
    from: "2027-01-01 10:30",
  });
  // (09:00, 10:30]: 09:15, 09:30, 09:45, 10:00, 10:15, 10:30 = 6 runs.
  expect(unix).toContain("Missed scheduled runs: 6");
  expect(unix).toContain("Plain cron does not catch up");

  const k8s = await check("cron-missed-schedule-calculator", {
    input: "* * * * *",
    dialect: "k8s",
    lastRun: "2027-01-01 08:00",
    from: "2027-01-01 10:00",
  });
  expect(k8s).toContain("Missed scheduled runs: 120");
  expect(k8s).toContain("too many missed start times");
});

kat(category, "cron-schedule-capacity-calculator", "7-day aggregate count and peak minute/hour across 3 schedules", async () => {
  const result = await check("cron-schedule-capacity-calculator", {
    input: "0 2 * * *\n0 2 * * *\n30 2 * * *",
    from: "2027-01-01 00:00",
  });
  // 3 schedules * 7 days = 21 runs; 21/168 = 0.125 -> 0.13; peak minute 02:00Z has 2, peak hour 02:00Z has 3.
  expect(result).toContain("Total runs counted: 21");
  expect(result).toContain("Average per hour: 0.13");
  expect(result).toContain("Busiest minute: 2027-01-01 02:00Z with 2 jobs starting");
  expect(result).toContain("Busiest hour: 2027-01-01 02:00Z with 3 runs");
});

kat(category, "cron-job-runtime-overlap-calculator", "Overlap detection and ceil(runtime / gap) max concurrency", async () => {
  const overlapping = await check("cron-job-runtime-overlap-calculator", {
    input: "*/10 * * * *",
    runtimeMinutes: 25,
    from: "2027-01-01 00:00",
  });
  expect(overlapping).toContain("Runs that start before the previous one ends: 499 / 499");
  expect(overlapping).toContain("Up to this many instances at once: 3");

  const clean = await check("cron-job-runtime-overlap-calculator", {
    input: "0 * * * *",
    runtimeMinutes: 15,
    from: "2027-01-01 00:00",
  });
  expect(clean).toContain("Runs that start before the previous one ends: 0 / 499");
  expect(clean).toContain("No overlap:");
});

kat(category, "cron-resource-usage-estimator", "Hand arithmetic: 365 runs * 3600 s * 2 GB and * $2/h", async () => {
  const result = await check("cron-resource-usage-estimator", {
    input: "0 12 * * *",
    runtimeSeconds: 3600,
    memoryMb: 2048,
    pricePerHour: 2,
    from: "2027-01-01 00:00",
  });
  // 365 runs/year * 1 h = 365 h; 365 * 3600 * 2 GB = 2,628,000 GB-s; 365 * 2 = 730.
  expect(result).toContain("Runs per year: 365");
  expect(result).toContain("Compute time per year: 365 h");
  expect(result).toContain("GB-seconds per year: 2,628,000");
  expect(result).toContain("Cost per year: 730");
});

// --------------------------------------------------------------------------- Group 6: Cron Time Zone Tools (14)

kat(category, "cron-time-zone-comparison", "IANA winter standard offsets on 2027-01-15 12:00Z", async () => {
  const result = await check("cron-time-zone-comparison", {
    input: "2027-01-15 12:00",
    zones: "UTC,Asia/Phnom_Penh,Asia/Kolkata,America/New_York",
  });
  expect(result).toContain("2027-01-15 12:00:00  +00:00  (base)");
  expect(result).toContain("2027-01-15 19:00:00  +07:00  +7 h");
  expect(result).toContain("2027-01-15 17:30:00  +05:30  +5.5 h");
  expect(result).toContain("2027-01-15 07:00:00  -05:00  -5 h");
});

kat(category, "cron-multi-time-zone-preview", "Same instant 09:00 +07:00 displayed in UTC (+00:00) and Tokyo (+09:00)", async () => {
  const result = await check("cron-multi-time-zone-preview", {
    input: "0 9 * * *",
    timezone: "Asia/Phnom_Penh",
    zones: "UTC,Asia/Tokyo",
    from: "2027-01-15 00:00",
    count: 2,
  });
  expect(result).toContain("2027-01-15 09:00:00 +07:00");
  expect(result).toContain("2027-01-15 02:00:00 +00:00");
  expect(result).toContain("2027-01-15 11:00:00 +09:00");
});

kat(category, "cron-time-zone-validator", "IANA zone validation, DST presence and abbreviation rejection", async () => {
  const result = await check("cron-time-zone-validator", {
    input: "Asia/Phnom_Penh\nAmerica/New_York\nEST\nMars/Olympus",
    from: "2027-01-15 12:00",
  });
  expect(result).toContain("4 names, 2 invalid");
  expect(result).toContain("OK       Asia/Phnom_Penh  +07:00  no daylight saving this year");
  expect(result).toContain("OK       America/New_York  -05:00  has daylight saving this year");
  expect(result).toContain("INVALID  EST  (abbreviations are not IANA zones)");
  expect(result).toContain("INVALID  Mars/Olympus");
});

kat(category, "cron-time-zone-offset-calculator", "Summer EDT (-04:00) and Nepal (+05:45) UTC offsets on 2027-07-15", async () => {
  const result = await check("cron-time-zone-offset-calculator", {
    input: "2027-07-15 12:00",
    zones: "UTC,America/New_York,Asia/Kathmandu",
  });
  expect(result).toContain("-04:00  -4 h from base   offsets in 2027: -05:00, -04:00");
  expect(result).toContain("+05:45  5.75 h from base   offsets in 2027: +05:45");
});

kat(category, "cron-daylight-saving-time-analyzer", "US 2027 DST transitions (Mar 14 spring-forward, Nov 7 fall-back)", async () => {
  const result = await check("cron-daylight-saving-time-analyzer", {
    input: "30 2 * * *",
    timezone: "America/New_York",
    year: 2027,
    from: "2027-01-01 00:00",
  });
  expect(result).toContain("2027-03-14 07:00:00Z  -05:00 -> -04:00");
  expect(result).toContain("local interval: 2027-03-14 02:00 - 03:00");
  expect(result).toContain("1 scheduled time(s) fall into the gap");
  expect(result).toContain("2027-11-07 06:00:00Z  -04:00 -> -05:00");
  expect(result).toContain("1 of 2 change(s) touch this schedule.");
});

kat(category, "cron-dst-transition-preview", "Vixie fixed-time spring-forward gap runs right after jump at 03:00 EDT", async () => {
  const result = await check("cron-dst-transition-preview", {
    input: "30 2 * * *",
    timezone: "America/New_York",
    dialect: "unix",
    year: 2027,
    from: "2027-01-01 00:00",
  });
  expect(result).toContain("2027-03-14 03:00:00 -04:00  [time did not exist, runs right after the jump]");
  expect(result).toContain("2027-11-07 02:30:00 -05:00");
});

kat(
  category,
  "cron-ambiguous-local-time-detector",
  "US fall-back fold 01:00-02:00 on 2027-11-07 runs once on first occurrence",
  async () => {
    const result = await check("cron-ambiguous-local-time-detector", {
      input: "30 1 * * *",
      timezone: "America/New_York",
      year: 2027,
      from: "2027-01-01 00:00",
    });
    expect(result).toContain("2027-11-07 06:00:00Z  -04:00 -> -05:00");
    expect(result).toContain("local interval: 2027-11-07 01:00 - 02:00");
    expect(result).toContain("1 scheduled time(s) fall into the overlap");
    expect(result).toContain("2027-11-07 01:30:00 -04:00  [time occurs twice, first occurrence]");
  },
);

kat(
  category,
  "cron-missing-local-time-detector",
  "UK spring-forward gap 01:00-02:00 on 2027-03-28 skipped by Kubernetes model",
  async () => {
    const result = await check("cron-missing-local-time-detector", {
      input: "30 1 * * *",
      timezone: "Europe/London",
      dialect: "k8s",
      year: 2027,
      from: "2027-01-01 00:00",
    });
    expect(result).toContain("2027-03-28 01:00:00Z  +00:00 -> +01:00");
    expect(result).toContain("local interval: 2027-03-28 01:00 - 02:00");
    expect(result).toContain("1 scheduled time(s) fall into the gap");
    expect(result).not.toContain("2027-03-28 01:30:00");
    expect(result).not.toContain("2027-03-28 02:00:00");
  },
);

kat(category, "cron-time-zone-schedule-generator", "Multi-platform IANA time zone schedule output and UTC conversion", async () => {
  const result = await check("cron-time-zone-schedule-generator", {
    time: "08:30",
    days: "mon-fri",
    timezone: "Asia/Phnom_Penh",
    from: "2027-01-01 00:00",
  });
  expect(result).toContain("Local schedule: 30 8 * * mon-fri  (Asia/Phnom_Penh)");
  expect(result).toContain("CRON_TZ=Asia/Phnom_Penh");
  expect(result).toContain('@Scheduled(cron = "0 30 8 * * mon-fri", zone = "Asia/Phnom_Penh")');
  expect(result).toContain('spec.timeZone: "Asia/Phnom_Penh"');
  expect(result).toContain("2027-01-01 08:30:00 +07:00  (2027-01-01T01:30:00Z)");
});

kat(category, "cron-tz-configuration-generator", "CRON_TZ/TZ crontab lines and Asia/Tokyo (+09:00) prior-day UTC rollover", async () => {
  const result = await check("cron-tz-configuration-generator", {
    input: "15 7 * * 1-5",
    timezone: "Asia/Tokyo",
    name: "sync",
    from: "2027-01-01 00:00",
  });
  expect(result.split("\n")).toContain("CRON_TZ=Asia/Tokyo");
  expect(result.split("\n")).toContain("15 7 * * 1-5 /path/to/sync");
  expect(result.split("\n")).toContain("TZ=Asia/Tokyo");
  // 2027-01-01 07:15 +09:00 = 2026-12-31T22:15:00Z.
  expect(result).toContain("2027-01-01 07:15:00 +09:00  (2026-12-31T22:15:00Z)");
});

kat(category, "spring-scheduler-time-zone-generator", "Spring 6-field @Scheduled zone snippet and UTC instant", async () => {
  const result = await check("spring-scheduler-time-zone-generator", {
    input: "45 9 * * 1-5",
    timezone: "Asia/Phnom_Penh",
    name: "daily-billing",
    from: "2027-01-01 00:00",
  });
  expect(result).toContain('@Scheduled(cron = "0 45 9 * * 1-5", zone = "Asia/Phnom_Penh")');
  expect(result).toContain("public void dailyBilling()");
  expect(result).toContain("2027-01-01 09:45:00 +07:00  (2027-01-01T02:45:00Z)");
});

kat(category, "quartz-scheduler-time-zone-generator", "Quartz inTimeZone snippet with 1-based weekday renumbering", async () => {
  const result = await check("quartz-scheduler-time-zone-generator", {
    input: "20 6 * * 1-5",
    timezone: "Europe/London",
    name: "audit",
    from: "2027-01-01 00:00",
  });
  expect(result).toContain('CronScheduleBuilder.cronSchedule("0 20 6 ? * 2-6")');
  expect(result).toContain('.inTimeZone(TimeZone.getTimeZone("Europe/London"))');
  expect(result).toContain("2027-01-01 06:20:00 +00:00  (2027-01-01T06:20:00Z)");
});

kat(
  category,
  "kubernetes-cronjob-time-zone-generator",
  "Kubernetes CronJob manifest spec.schedule + spec.timeZone from Quartz input",
  async () => {
    const result = await check("kubernetes-cronjob-time-zone-generator", {
      input: "0 0 10 ? * MON-FRI",
      dialect: "quartz",
      timezone: "Asia/Singapore",
      name: "Nightly Report",
      from: "2027-01-01 00:00",
    });
    expect(result).toContain("  name: nightly-report");
    expect(result).toContain('  schedule: "0 10 * * 1-5"');
    expect(result).toContain('  timeZone: "Asia/Singapore"');
    expect(result).toContain("2027-01-01 10:00:00 +08:00  (2027-01-01T02:00:00Z)");
  },
);

kat(category, "cloud-scheduler-time-zone-generator", "gcloud scheduler --schedule and --time-zone flags with UTC instant", async () => {
  const result = await check("cloud-scheduler-time-zone-generator", {
    input: "30 14 1 * *",
    timezone: "Asia/Phnom_Penh",
    name: "invoice-run",
    from: "2027-01-01 00:00",
  });
  expect(result).toContain("gcloud scheduler jobs create http invoice-run");
  expect(result).toContain('--schedule="30 14 1 * *"');
  expect(result).toContain('--time-zone="Asia/Phnom_Penh"');
  expect(result).toContain("2027-01-01 14:30:00 +07:00  (2027-01-01T07:30:00Z)");
});

// --------------------------------------------------------------------------- Group 7: Cron Conversion Tools (5)

kat(category, "cron-to-systemd-timer-converter", "systemd.time(7) OnCalendar syntax and dual-line Vixie OR split", async () => {
  const simple = await check("cron-to-systemd-timer-converter", {
    input: "30 8 * * 1-5",
    name: "ledger",
    command: "/opt/ledger.sh",
  });
  expect(simple.split("\n")).toContain("OnCalendar=Mon..Fri *-*-* 08:30:00");
  expect(simple.split("\n")).toContain("ExecStart=/opt/ledger.sh");
  expect(simple).toContain("OK Checked: the next 60 run times are identical");

  const orRule = await check("cron-to-systemd-timer-converter", {
    input: "0 9 13 * 5",
  });
  expect(orRule.split("\n")).toContain("OnCalendar=Fri *-*-* 09:00:00");
  expect(orRule.split("\n")).toContain("OnCalendar=*-*-13 09:00:00");
  expect(orRule).toContain("OK Checked: the next 60 run times are identical");
});

kat(category, "systemd-timer-to-cron-converter", "systemd.time(7) OnCalendar to Unix and Quartz cron", async () => {
  const unix = await check("systemd-timer-to-cron-converter", {
    input: "Mon..Fri *-*-* 09:30:00",
    target: "unix",
  });
  expect(unix.split("\n")).toContain("  30 9 * * 1-5");
  expect(unix).toContain("OK Checked: the next 60 run times are identical");

  const quartz = await check("systemd-timer-to-cron-converter", {
    input: "*-*-01 04:15:00",
    target: "quartz",
  });
  expect(quartz.split("\n")).toContain("  0 15 4 1 * ?");
  expect(quartz).toContain("OK Checked: the next 60 run times are identical");
});

kat(category, "cron-to-windows-task-scheduler-converter", "Windows schtasks /Create weekly, minute and unsupported L refusal", async () => {
  const weekly = await check("cron-to-windows-task-scheduler-converter", {
    input: "30 8 * * 1,3,5",
    name: "SyncJob",
    command: "C:\\Tools\\sync.bat",
  });
  expect(weekly.split("\n")).toContain('schtasks /Create /TN "SyncJob" /TR "C:\\Tools\\sync.bat" /SC WEEKLY /D MON,WED,FRI /ST 08:30');

  const minutely = await check("cron-to-windows-task-scheduler-converter", {
    input: "*/15 * * * *",
    name: "Poll",
    command: "C:\\Tools\\poll.exe",
  });
  expect(minutely.split("\n")).toContain('schtasks /Create /TN "Poll" /TR "C:\\Tools\\poll.exe" /SC MINUTE /MO 15');

  const unsupported = await check("cron-to-windows-task-scheduler-converter", {
    input: "0 0 12 L * ?",
    dialect: "quartz",
  });
  expect(unsupported).toContain("CANNOT CONVERT");
});

kat(category, "cron-to-kubernetes-cronjob-converter", "Quartz to Kubernetes 5-field conversion and sub-minute refusal", async () => {
  const ok = await check("cron-to-kubernetes-cronjob-converter", {
    input: "0 15 10 ? * MON-FRI",
    dialect: "quartz",
  });
  expect(ok.split("\n")).toContain("  15 10 * * 1-5");
  expect(ok).toContain("OK Checked: the next 60 run times are identical");

  const refused = await check("cron-to-kubernetes-cronjob-converter", {
    input: "*/10 * * * * *",
    dialect: "cron6",
  });
  expect(refused).toContain("CANNOT CONVERT");
});

kat(category, "cron-to-rrule-converter", "RFC 5545 DTSTART and RRULE for weekday and 3rd-Friday schedules", async () => {
  const weekday = await check("cron-to-rrule-converter", {
    input: "30 9 * * 1-5",
    timezone: "UTC",
    from: "2027-01-01 00:00",
  });
  expect(weekday.split("\n")).toContain("DTSTART:20270101T093000Z");
  expect(weekday.split("\n")).toContain("RRULE:FREQ=DAILY;BYDAY=MO,TU,WE,TH,FR;BYHOUR=9;BYMINUTE=30;BYSECOND=0");

  const thirdFri = await check("cron-to-rrule-converter", {
    input: "0 15 10 ? * 6#3",
    dialect: "quartz",
    timezone: "UTC",
    from: "2027-01-01 00:00",
  });
  expect(thirdFri.split("\n")).toContain("DTSTART:20270115T101500Z");
  expect(thirdFri.split("\n")).toContain("RRULE:FREQ=MONTHLY;BYDAY=3FR;BYHOUR=10;BYMINUTE=15;BYSECOND=0");
});
