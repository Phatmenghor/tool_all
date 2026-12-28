/* Cron Tools, Database Scheduled Job Tools part 1: PostgreSQL (8), MySQL, MariaDB, Oracle and SQL Server job generators (12). Part 2 (generic data jobs) is in database-more.ts. */
import { cronEscape, line, mk, nu, out, se, tx, bo, banner, shq, type CronTool, type Opts } from "../core/b-kit";
import { scheduleText, partsOf, simpleInterval, dailyTime } from "../core/b-dialect";
import { vixieSchedule } from "../core/b-sched";
import { DB, dbLim, dbScriptHead, dirOf, sqlId, sqlStatement, sqlStr } from "../core/b-db";
import { fail } from "../core/errors";
import { databaseMore } from "./database-more";

const SCHED = tx(
  "schedule",
  "0 2 * * *",
  "Schedule as a Unix 5-field cron (other dialects are converted when possible).",
  "កាលវិភាគជា cron Unix 5 វាល (គ្រាមភាសាផ្សេងត្រូវបានបម្លែងពេលអាច)។",
);
const PG = [
  "postgresql-pg-cron-configuration-generator",
  "postgresql-scheduled-backup-generator",
  "postgresql-scheduled-maintenance-generator",
];
const pgL = (extra = "") =>
  dbLim(
    "Targets PostgreSQL 13+ with the pg_cron extension, or psql/pg_dump run by the system cron.",
    "ផ្តោតលើ PostgreSQL 13+ ជាមួយផ្នែកបន្ថែម pg_cron ឬ psql/pg_dump ដែលរត់ដោយ cron ប្រព័ន្ធ។",
    extra,
  );

/** The Vixie crontab line (with % escaped) that calls a script; shown after the script. */
function crontabFor(o: Opts, script: string): string {
  const sc = vixieSchedule(line(o, "schedule", "0 2 * * *", true));
  return `# crontab -e (as the database OS user):\n${sc.text} ${cronEscape(script)} >> ${cronEscape(`/var/log/${script.slice(script.lastIndexOf("/") + 1).replace(/\.sh$/, "")}.log`)} 2>&1\n`;
}

const pgCronJob = mk({
  kh: "កម្មវិធីបង្កើតការងារ PostgreSQL pg_cron",
  subj: [
    "a pg_cron cron.schedule statement (and the statements to list, run history and remove it)",
    "សេចក្តីប្រកាស cron.schedule របស់ pg_cron (និងសេចក្តីប្រកាសបង្ហាញបញ្ជី ប្រវត្តិ និងលុបវា)",
  ],
  lim: pgL("pg_cron uses a five-field cron (and an 'N seconds' form) in the time zone set by cron.timezone, GMT by default."),
  opts: [
    SCHED,
    tx(
      "jobName",
      "nightly-cleanup",
      "Job name (cron.schedule(name, ...) needs pg_cron 1.3+).",
      "ឈ្មោះការងារ (cron.schedule(name, ...) ត្រូវការ pg_cron 1.3+)។",
    ),
    tx("command", "VACUUM ANALYZE public.events", "ONE SQL statement or CALL the job runs.", "សេចក្តីប្រកាស SQL ឬ CALL មួយដែលការងាររត់។"),
    tx(
      "targetDb",
      "",
      "Database to run in (cron.schedule_in_database, pg_cron 1.4+); empty = the database pg_cron lives in.",
      "មូលដ្ឋានទិន្នន័យដែលត្រូវរត់ (cron.schedule_in_database) ទទេ = មូលដ្ឋានដែល pg_cron រស់នៅ។",
    ),
  ],
  s: [
    {},
    { schedule: "*/10 * * * *", jobName: "refresh-mv", command: "REFRESH MATERIALIZED VIEW CONCURRENTLY public.stats", targetDb: "appdb" },
  ],
  rel: PG,
  refs: ["pg-cron"],
  run: (o) => {
    const s = scheduleText(line(o, "schedule", "0 2 * * *", true), "unix");
    const name = line(o, "jobName", "nightly-cleanup", true);
    if (!/^[A-Za-z0-9_.-]{1,63}$/.test(name)) fail("bBadName", { name: "jobName" });
    const cmd = sqlStatement(o, "command", "VACUUM ANALYZE public.events");
    if (cmd.includes("$job$")) fail("bBadName", { name: "command" });
    const tdb = line(o, "targetDb", "");
    if (tdb && !/^[A-Za-z_][A-Za-z0-9_$]{0,62}$/.test(tdb)) fail("bBadName", { name: "targetDb" });
    const call = tdb
      ? `SELECT cron.schedule_in_database(${sqlStr(name)}, ${sqlStr(s.expr)}, $job$${cmd}$job$, ${sqlStr(tdb)});`
      : `SELECT cron.schedule(${sqlStr(name)}, ${sqlStr(s.expr)}, $job$${cmd}$job$);`;
    return out(
      `${s.notes.map((n) => `-- ${n}`).join("\n")}${s.notes.length ? "\n" : ""}${call}

-- List jobs:        SELECT jobid, jobname, schedule, active FROM cron.job;
-- Run history:      SELECT jobid, status, return_message, start_time, end_time FROM cron.job_run_details ORDER BY start_time DESC LIMIT 20;
-- Pause / resume:   UPDATE cron.job SET active = false WHERE jobname = ${sqlStr(name)};
-- Remove the job:   SELECT cron.unschedule(${sqlStr(name)});
-- Keep the history table small: SELECT cron.schedule('purge-cron-history', '0 4 * * *', $$DELETE FROM cron.job_run_details WHERE end_time < now() - interval '14 days'$$);
`,
      "pg_cron-job.sql",
    );
  },
});

const pgCronConfig = mk({
  kh: "កម្មវិធីបង្កើតការកំណត់ PostgreSQL pg_cron",
  subj: [
    "postgresql.conf lines, CREATE EXTENSION and grants to enable pg_cron",
    "បន្ទាត់ postgresql.conf CREATE EXTENSION និងការផ្តល់សិទ្ធិដើម្បីបើក pg_cron",
  ],
  lim: pgL(
    "Changing shared_preload_libraries needs a PostgreSQL restart. Managed services (RDS, Cloud SQL, Azure) set these through parameter groups or flags instead of postgresql.conf.",
  ),
  opts: [
    tx(
      "database",
      "postgres",
      "Database that holds the pg_cron metadata (cron.database_name).",
      "មូលដ្ឋានទិន្នន័យដែលផ្ទុក metadata របស់ pg_cron (cron.database_name)។",
    ),
    tx("timezone", "UTC", "cron.timezone (pg_cron 1.5+; default is GMT).", "cron.timezone (pg_cron 1.5+ លំនាំដើម GMT)។"),
    tx("role", "job_runner", "Role that may schedule jobs.", "តួនាទីដែលអាចកំណត់កាលវិភាគការងារ។"),
    nu("maxRunning", 5, 1, 100, "cron.max_running_jobs.", "cron.max_running_jobs។"),
    bo(
      "useBackground",
      true,
      "cron.use_background_workers (needs a restart; allows more than 32 jobs).",
      "cron.use_background_workers (ត្រូវការចាប់ផ្តើមឡើងវិញ)។",
    ),
  ],
  s: [{}, { database: "appdb", timezone: "Asia/Phnom_Penh", role: "ops", maxRunning: 10, useBackground: false }],
  rel: ["postgresql-pg-cron-job-generator", "postgresql-scheduled-maintenance-generator", "postgresql-pgagent-job-generator"],
  refs: ["pg-cron"],
  run: (o) => {
    const dbn = sqlId(o, "database", "postgres");
    const tz = line(o, "timezone", "UTC");
    if (!/^[A-Za-z0-9_/+-]{1,64}$/.test(tz)) fail("bBadZone", { value: tz.slice(0, 40) });
    const role = sqlId(o, "role", "job_runner");
    return out(
      `-- 1. postgresql.conf (then restart PostgreSQL)
shared_preload_libraries = 'pg_cron'
cron.database_name = ${sqlStr(dbn)}
cron.timezone = ${sqlStr(tz)}
cron.max_running_jobs = ${o.int("maxRunning", 5, 1, 100)}
${o.bool("useBackground", true) ? "cron.use_background_workers = on\n" : ""}
-- 2. In database ${dbn}, as a superuser:
CREATE EXTENSION IF NOT EXISTS pg_cron;
GRANT USAGE ON SCHEMA cron TO ${role};

-- 3. Check:
SELECT extversion FROM pg_extension WHERE extname = 'pg_cron';
SHOW cron.timezone;
-- pg_cron runs jobs as the role that scheduled them; give ${role} only the privileges the jobs need.
`,
      "pg_cron-setup.sql",
    );
  },
});

const pgagent = mk({
  kh: "កម្មវិធីបង្កើតការងារ PostgreSQL pgAgent",
  subj: ["SQL that creates a pgAgent job with one SQL step and a schedule", "SQL ដែលបង្កើតការងារ pgAgent ជាមួយជំហាន SQL មួយ និងកាលវិភាគ"],
  lim: pgL(
    "pgAgent stores its schedule as boolean arrays (jscminutes, jschours, jscweekdays, jscmonthdays, jscmonths), generated here from your cron; it has no seconds. Using the pgAdmin dialog is the supported way; this SQL writes the pgagent catalogue directly and should be reviewed against your pgAgent version.",
  ),
  opts: [
    SCHED,
    tx("jobName", "nightly-job", "Job name.", "ឈ្មោះការងារ។"),
    tx("command", "VACUUM ANALYZE", "SQL of the step.", "SQL នៃជំហាន។"),
    tx("database", "appdb", "Database the step runs in.", "មូលដ្ឋានទិន្នន័យដែលជំហានរត់។"),
  ],
  s: [{}, { schedule: "15 6 * * 1-5", jobName: "weekday-report", command: "REFRESH MATERIALIZED VIEW public.daily", database: "reports" }],
  rel: ["postgresql-pg-cron-job-generator", "postgresql-pg-cron-configuration-generator", "postgresql-scheduled-maintenance-generator"],
  refs: ["pg-cron"],
  run: (o) => {
    const s = scheduleText(line(o, "schedule", "15 6 * * 1-5", true), "unix");
    const f = s.cron.fields;
    const arr = (vals: readonly number[], n: number, off: number) =>
      `'{${Array.from({ length: n }, (_, i) => (vals.includes(i + off) ? "t" : "f")).join(",")}}'`;
    const name = sqlStr(line(o, "jobName", "nightly-job", true));
    const cmd = sqlStr(sqlStatement(o, "command", "VACUUM ANALYZE"));
    const dbn = sqlStr(sqlId(o, "database", "appdb"));
    const days = f.dom.star ? Array.from({ length: 32 }, (_, i) => i + 1) : f.dom.values;
    const months = f.month.star ? Array.from({ length: 12 }, (_, i) => i + 1) : f.month.values;
    const wd = f.dow.star ? [0, 1, 2, 3, 4, 5, 6] : f.dow.values;
    return out(
      `${s.notes.map((n) => `-- ${n}`).join("\n")}${s.notes.length ? "\n" : ""}-- pgAgent catalogue (schema pgagent). jscweekdays: index 1 = Sunday; jscmonthdays: index 32 = last day of month.
WITH j AS (
  INSERT INTO pgagent.pga_job (jobjclid, jobname, jobdesc, jobenabled)
  VALUES ((SELECT jclid FROM pgagent.pga_jobclass WHERE jclname = 'Routine Maintenance'), ${name}, 'created from a cron expression', true)
  RETURNING jobid
), st AS (
  INSERT INTO pgagent.pga_jobstep (jstjobid, jstname, jstenabled, jstkind, jstcode, jstdbname, jstonerror)
  SELECT jobid, 'step 1', true, 's', ${cmd}, ${dbn}, 'f' FROM j
)
INSERT INTO pgagent.pga_schedule (jscjobid, jscname, jscenabled, jscstart, jscminutes, jschours, jscweekdays, jscmonthdays, jscmonths)
SELECT jobid, 'schedule 1', true, now(), ${arr(f.minute.values, 60, 0)}, ${arr(f.hour.values, 24, 0)}, ${arr(wd, 7, 0)}, ${arr(days, 32, 1)}, ${arr(months, 12, 1)} FROM j;
-- Disable:  UPDATE pgagent.pga_job SET jobenabled = false WHERE jobname = ${name};
`,
      "pgagent-job.sql",
    );
  },
});

const pgBackup = mk({
  kh: "កម្មវិធីបង្កើតការបម្រុងទុក PostgreSQL តាមកាលវិភាគ",
  subj: [
    "a pg_dump backup script with checksum, atomic rename, retention listing and the crontab line",
    "ស្គ្រីបបម្រុងទុក pg_dump ជាមួយ checksum ការប្តូរឈ្មោះអាតូមិច បញ្ជីរក្សាទុក និងបន្ទាត់ crontab",
  ],
  sensitive: true,
  lim: pgL(
    "Uses pg_dump -Fc (custom format) and ~/.pgpass for the password. pg_dump is a logical backup of one database: it does not capture roles and is not point-in-time recovery. A backup you never restored is not verified: see the Backup Verification generator.",
  ),
  opts: [
    SCHED,
    DB.database,
    DB.user,
    DB.host,
    DB.dir,
    nu("keepDays", 14, 1, 3650, "Days of backups kept.", "ចំនួនថ្ងៃនៃការបម្រុងទុកដែលរក្សា។"),
    DB.confirm,
  ],
  s: [
    {},
    {
      schedule: "15 1 * * *",
      database: "shop",
      dbUser: "backup_ro",
      dbHost: "10.0.0.5",
      dir: "/srv/backups/pg",
      keepDays: 7,
      confirm: true,
    },
  ],
  rel: [
    "database-scheduled-backup-verification-generator",
    "postgresql-scheduled-maintenance-generator",
    "database-scheduled-retention-generator",
  ],
  refs: ["man-crontab-5"],
  run: (o) => {
    const dir = dirOf(o);
    const dbn = sqlId(o, "database", "appdb");
    const days = o.int("keepDays", 14, 1, 3650);
    const conf = o.bool("confirm", false);
    const path = `${dir}/pg-backup.sh`;
    return out(
      `${dbScriptHead("pg-backup", `Nightly pg_dump of ${dbn}`, "postgresql", o)}
DIR=${shq(dir)}
[ -d "$DIR" ] || { log "backup directory $DIR does not exist"; exit 2; }
STAMP=$(date +%Y%m%d-%H%M%S)
OUT="$DIR/${dbn}-$STAMP.dump"
pg_dump --format=custom --no-password --file="$OUT.part"
mv "$OUT.part" "$OUT"          # rename only after pg_dump succeeded (set -e)
sha256sum "$OUT" > "$OUT.sha256"
log "backup written: $OUT"

# Retention: list the files older than ${days} days first.
find "$DIR" -maxdepth 1 -type f -name ${shq(`${dbn}-*.dump*`)} -mtime +${days} -print
${conf ? "" : "# "}find "$DIR" -maxdepth 1 -type f -name ${shq(`${dbn}-*.dump*`)} -mtime +${days} -delete
${conf ? "" : "# (retention delete is commented out: enable it with the confirm option after you read the list above)\n"}
${crontabFor(o, path)
  .trimEnd()
  .split("\n")
  .map((l) => (l.startsWith("#") ? l : `# ${l}`))
  .join("\n")}
`,
      "pg-backup.sh",
    );
  },
});

function pgMaint(
  slug: string,
  kh: string,
  what: [string, string],
  body: (o: Opts) => string,
  extra: Parameters<typeof mk>[0]["opts"],
  sample: Record<string, string | number | boolean>,
  extraLim: string,
) {
  void slug;
  return mk({
    kh,
    subj: what,
    sensitive: true,
    lim: pgL(extraLim),
    opts: [SCHED, DB.database, DB.user, DB.host, ...(extra ?? [])],
    s: [{}, sample],
    rel: ["postgresql-pg-cron-job-generator", "postgresql-scheduled-maintenance-generator", "postgresql-scheduled-backup-generator"],
    refs: ["pg-cron", "man-crontab-5"],
    run: (o) => {
      const path = `/usr/local/sbin/${slug}.sh`;
      return out(
        `${dbScriptHead(slug, what[0], "postgresql", o)}
${body(o)}
${crontabFor(o, path)
  .trimEnd()
  .split("\n")
  .map((l) => (l.startsWith("#") ? l : `# ${l}`))
  .join("\n")}
`,
        `${slug}.sh`,
      );
    },
  });
}

const pgVacuum = pgMaint(
  "pg-vacuum",
  "កម្មវិធីបង្កើត PostgreSQL Vacuum តាមកាលវិភាគ",
  ["a scheduled VACUUM (ANALYZE) script for one table or the database", "ស្គ្រីប VACUUM (ANALYZE) តាមកាលវិភាគសម្រាប់តារាងមួយ ឬមូលដ្ឋានទិន្នន័យ"],
  (o) => {
    const t = line(o, "table", "");
    if (t && !/^[A-Za-z_][A-Za-z0-9_$]{0,62}(\.[A-Za-z_][A-Za-z0-9_$]{0,62})?$/.test(t)) fail("bBadName", { name: "table" });
    const full = o.bool("full", false);
    const target = t
      ? ` ${t
          .split(".")
          .map((p) => `"${p}"`)
          .join(".")}`
      : "";
    return `# autovacuum already vacuums most tables: schedule this only for tables where it lags (check pg_stat_user_tables.n_dead_tup).
${full ? "# VACUUM FULL takes an ACCESS EXCLUSIVE lock and rewrites the table: schedule it in a maintenance window only.\n" : ""}psql --no-password -v ON_ERROR_STOP=1 -c ${shq(`VACUUM (${full ? "FULL, " : ""}ANALYZE, VERBOSE)${target}`)}
log "vacuum finished"`;
  },
  [
    tx("table", "", "Table (schema.table); empty = the whole database.", "តារាង (schema.table) ទទេ = មូលដ្ឋានទិន្នន័យទាំងមូល។"),
    bo("full", false, "VACUUM FULL (exclusive lock!).", "VACUUM FULL (សោផ្តាច់មុខ!)។"),
  ],
  { schedule: "0 3 * * 0", table: "public.events", full: false },
  "",
);

const pgAnalyze = pgMaint(
  "pg-analyze",
  "កម្មវិធីបង្កើត PostgreSQL Analyze តាមកាលវិភាគ",
  ["a scheduled ANALYZE script that refreshes planner statistics", "ស្គ្រីប ANALYZE តាមកាលវិភាគដែលធ្វើឲ្យស្ថិតិ planner ថ្មី"],
  (o) => {
    const t = line(o, "table", "");
    if (t && !/^[A-Za-z_][A-Za-z0-9_$]{0,62}(\.[A-Za-z_][A-Za-z0-9_$]{0,62})?$/.test(t)) fail("bBadName", { name: "table" });
    return `psql --no-password -v ON_ERROR_STOP=1 -c ${shq(
      `ANALYZE${o.bool("verbose", true) ? " VERBOSE" : ""}${
        t
          ? ` ${t
              .split(".")
              .map((p) => `"${p}"`)
              .join(".")}`
          : ""
      }`,
    )}\nlog "analyze finished"`;
  },
  [
    tx("table", "", "Table (schema.table); empty = the whole database.", "តារាង (schema.table) ទទេ = មូលដ្ឋានទិន្នន័យទាំងមូល។"),
    bo("verbose", true, "VERBOSE output.", "លទ្ធផល VERBOSE។"),
  ],
  { schedule: "30 4 * * *", table: "", verbose: false },
  "ANALYZE only reads and samples; it is safe to run often.",
);

const pgMaintenance = pgMaint(
  "pg-maintenance",
  "កម្មវិធីបង្កើតការថែទាំ PostgreSQL តាមកាលវិភាគ",
  [
    "a maintenance script: stats check, ANALYZE, bloat report and optional REINDEX CONCURRENTLY",
    "ស្គ្រីបថែទាំ៖ ការពិនិត្យស្ថិតិ ANALYZE របាយការណ៍ bloat និង REINDEX CONCURRENTLY ស្រេចចិត្ត",
  ],
  (o) => {
    const re = o.bool("reindex", false);
    return `psql --no-password -v ON_ERROR_STOP=1 <<'SQL'
SELECT relname, n_live_tup, n_dead_tup, last_autovacuum, last_autoanalyze FROM pg_stat_user_tables ORDER BY n_dead_tup DESC LIMIT 20;
ANALYZE;
SQL
${
  re
    ? `# REINDEX CONCURRENTLY (PostgreSQL 12+) does not block writes but needs extra disk space and cannot run in a transaction block.
psql --no-password -v ON_ERROR_STOP=1 -c "REINDEX DATABASE CONCURRENTLY \\"$PGDATABASE\\""`
    : "# REINDEX is off: enable the reindex option to add REINDEX DATABASE CONCURRENTLY."
}
log "maintenance finished"`;
  },
  [bo("reindex", false, "Add REINDEX DATABASE CONCURRENTLY.", "បន្ថែម REINDEX DATABASE CONCURRENTLY។")],
  { schedule: "0 3 * * 6", reindex: true },
  "REINDEX CONCURRENTLY needs PostgreSQL 12+.",
);

const pgReplication = pgMaint(
  "pg-replication-check",
  "កម្មវិធីបង្កើតការពិនិត្យ Replication PostgreSQL តាមកាលវិភាគ",
  ["a replication lag check script that exits non-zero when the lag is too large", "ស្គ្រីបពិនិត្យ lag replication ដែលចេញកូដមិនសូន្យពេល lag ធំពេក"],
  (o) => {
    const sec = o.int("maxLagSeconds", 60, 1, 86400);
    return `# Run on a STANDBY: seconds since the last replayed transaction.
LAG=$(psql --no-password -At -c "SELECT COALESCE(EXTRACT(EPOCH FROM now() - pg_last_xact_replay_timestamp()), 0)::int")
RECOVERY=$(psql --no-password -At -c "SELECT pg_is_in_recovery()")
[ "$RECOVERY" = "t" ] || { log "this server is not a standby"; exit 3; }
log "replication lag: \${LAG}s (limit ${sec}s)"
if [ "$LAG" -gt ${sec} ]; then log "ALERT: replication lag too high"; exit 1; fi
# On the primary: SELECT client_addr, state, replay_lag FROM pg_stat_replication;
# An idle primary also shows a growing lag here: pair this with the primary-side view.`;
  },
  [nu("maxLagSeconds", 60, 1, 86400, "Alert when the lag is above this many seconds.", "ជូនដំណឹងពេល lag លើសពីចំនួនវិនាទីនេះ។")],
  { schedule: "*/5 * * * *", maxLagSeconds: 120 },
  "Replay lag is measured from the last replayed transaction, so a quiet primary can look lagged.",
);

// ------------------------------------------------------------------------------------------------- MySQL / MariaDB
function eventSql(o: Opts, maria: boolean) {
  const s = scheduleText(line(o, "schedule", "0 2 * * *", true), "unix");
  const iv = simpleInterval(s.cron);
  const dt = dailyTime(s.cron);
  const name = sqlId(o, "eventName", "nightly_cleanup");
  const body = sqlStatement(o, "command", "DELETE FROM sessions WHERE expires_at < NOW() LIMIT 10000");
  let sched: string;
  if (iv) {
    const u =
      iv.seconds % 86400 === 0
        ? [iv.seconds / 86400, "DAY"]
        : iv.seconds % 3600 === 0
          ? [iv.seconds / 3600, "HOUR"]
          : [iv.seconds / 60, "MINUTE"];
    sched = `EVERY ${u[0]} ${u[1]}`;
  } else if (dt) sched = `EVERY 1 DAY\n  STARTS TIMESTAMP(CURRENT_DATE, ${sqlStr(`${dt}:00`)})`;
  else {
    const p = partsOf(s.cron);
    const f = s.cron.fields;
    if (
      !p ||
      f.minute.values.length !== 1 ||
      f.hour.values.length !== 1 ||
      !f.month.star ||
      !f.dom.star ||
      f.dow.star ||
      f.dow.values.length !== 1
    )
      fail("bConvert", {
        detail: "events repeat at fixed intervals: only an interval, one daily time or one weekday at a time can be written",
      });
    const t = `${String(f.hour.values[0]).padStart(2, "0")}:${String(f.minute.values[0]).padStart(2, "0")}:00`;
    const wd = f.dow.values[0];
    sched = `EVERY 1 WEEK\n  STARTS TIMESTAMP(DATE_ADD(CURRENT_DATE, INTERVAL MOD(${wd} - DAYOFWEEK(CURRENT_DATE) + 8, 7) DAY), ${sqlStr(t)})`;
  }
  return `${s.notes.map((n) => `-- ${n}`).join("\n")}${s.notes.length ? "\n" : ""}-- The event scheduler must be ON:  SET GLOBAL event_scheduler = ON;  (and event_scheduler=ON in my.cnf to survive a restart)
-- Event times use the SERVER time zone (@@time_zone), not UTC unless it is set to UTC.
DELIMITER $$
CREATE EVENT IF NOT EXISTS \`${name}\`
  ON SCHEDULE ${sched}
  ON COMPLETION PRESERVE${maria ? "" : "\n  COMMENT 'created from a cron expression'"}
  DO
  BEGIN
    ${body};
  END$$
DELIMITER ;

-- Inspect: SELECT event_name, status, last_executed FROM information_schema.events WHERE event_name = ${sqlStr(name)};
-- Disable: ALTER EVENT \`${name}\` DISABLE;      Drop: DROP EVENT IF EXISTS \`${name}\`;
`;
}
const evOpts = [
  SCHED,
  tx("eventName", "nightly_cleanup", "Event name.", "ឈ្មោះ event។"),
  tx(
    "command",
    "DELETE FROM sessions WHERE expires_at < NOW() LIMIT 10000",
    "ONE statement; deletes should be batched with LIMIT.",
    "សេចក្តីប្រកាសមួយ ការលុបគួរធ្វើជា batch ជាមួយ LIMIT។",
  ),
];
const evSamples = [{}, { schedule: "*/30 * * * *", eventName: "refresh_stats", command: "CALL refresh_stats()" }] as const;
const mysqlEvent = mk({
  kh: "កម្មវិធីបង្កើត MySQL Event Scheduler",
  subj: ["a MySQL CREATE EVENT statement from a cron-like schedule", "សេចក្តីប្រកាស CREATE EVENT របស់ MySQL ពីកាលវិភាគដូច cron"],
  lim: dbLim(
    "Targets MySQL 8 CREATE EVENT. MySQL events are not cron: they repeat at fixed intervals from a start time, so only an interval, one daily time or one weekday at a time can be written.",
    "ផ្តោតលើ CREATE EVENT របស់ MySQL 8។ event របស់ MySQL មិនមែន cron ទេ៖ វាធ្វើម្តងទៀតតាមចន្លោះថេរពីម៉ោងចាប់ផ្តើម ដូច្នេះមានតែចន្លោះ ម៉ោងប្រចាំថ្ងៃមួយ ឬថ្ងៃក្នុងសប្តាហ៍មួយអាចសរសេរបាន។",
  ),
  opts: evOpts,
  s: evSamples,
  rel: ["mariadb-event-scheduler-generator", "database-scheduled-cleanup-generator", "postgresql-pg-cron-job-generator"],
  refs: ["mysql-events"],
  run: (o) => out(eventSql(o, false), "mysql-event.sql"),
});
const mariaEvent = mk({
  kh: "កម្មវិធីបង្កើត MariaDB Event Scheduler",
  subj: ["a MariaDB CREATE EVENT statement from a cron-like schedule", "សេចក្តីប្រកាស CREATE EVENT របស់ MariaDB ពីកាលវិភាគដូច cron"],
  lim: dbLim(
    "Targets MariaDB 10.x CREATE EVENT. MariaDB events repeat at fixed intervals from a start time, so only an interval, one daily time or one weekday at a time can be written.",
    "ផ្តោតលើ CREATE EVENT របស់ MariaDB 10.x។ event របស់ MariaDB ធ្វើម្តងទៀតតាមចន្លោះថេរ ដូច្នេះមានតែចន្លោះ ម៉ោងប្រចាំថ្ងៃមួយ ឬថ្ងៃក្នុងសប្តាហ៍មួយអាចសរសេរបាន។",
  ),
  opts: evOpts,
  s: evSamples,
  rel: ["mysql-event-scheduler-generator", "database-scheduled-cleanup-generator", "database-scheduled-retention-generator"],
  refs: ["mysql-events"],
  run: (o) => out(eventSql(o, true), "mariadb-event.sql"),
});

// ------------------------------------------------------------------------------------------------- Oracle, SQL Server
const ORA_DAYS = ["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"];
const oracle = mk({
  kh: "កម្មវិធីបង្កើតការងារ Oracle DBMS_SCHEDULER",
  subj: [
    "an Oracle DBMS_SCHEDULER.CREATE_JOB block with a calendaring repeat_interval",
    "ប្លុក DBMS_SCHEDULER.CREATE_JOB របស់ Oracle ជាមួយ repeat_interval ប្រតិទិន",
  ],
  lim: dbLim(
    "Targets Oracle 12c+ DBMS_SCHEDULER with a calendaring syntax repeat_interval (FREQ=...;BYHOUR=...). Oracle ANDs the BY clauses, so a cron with both day-of-month and day-of-week restricted is refused. The job runs in the database time zone unless start_date carries one.",
    "ផ្តោតលើ DBMS_SCHEDULER របស់ Oracle 12c+ ជាមួយ repeat_interval ប្រតិទិន។ Oracle ផ្គូផ្គងឃ្លា BY ទាំងអស់ (AND) ដូច្នេះ cron ដែលកំណត់ទាំងថ្ងៃនៃខែ និងថ្ងៃក្នុងសប្តាហ៍ត្រូវបានបដិសេធ។",
  ),
  opts: [
    SCHED,
    tx("jobName", "NIGHTLY_CLEANUP", "Job name (letters, digits, _ $ #).", "ឈ្មោះការងារ។"),
    tx("plsql", "BEGIN cleanup_pkg.run; END;", "PL/SQL block the job runs.", "ប្លុក PL/SQL ដែលការងាររត់។"),
    tx("timezone", "UTC", "Time zone region for start_date.", "តំបន់ល្វែងម៉ោងសម្រាប់ start_date។"),
  ],
  s: [{}, { schedule: "*/15 * * * *", jobName: "SYNC_JOB", plsql: "BEGIN sync_pkg.go; END;", timezone: "Asia/Phnom_Penh" }],
  rel: ["sql-server-agent-job-generator", "postgresql-pg-cron-job-generator", "mysql-event-scheduler-generator"],
  refs: ["oracle-scheduler"],
  run: (o) => {
    const s = scheduleText(line(o, "schedule", "0 2 * * *", true), "unix");
    const p = partsOf(s.cron);
    if (!p || p.bothDays) fail("bConvert", { detail: "Oracle needs one day rule; both day-of-month and day-of-week are restricted" });
    const f = s.cron.fields;
    const job = line(o, "jobName", "NIGHTLY_CLEANUP", true);
    if (!/^[A-Za-z][A-Za-z0-9_$#]{0,29}$/.test(job)) fail("bBadName", { name: "jobName" });
    const tz = line(o, "timezone", "UTC");
    if (!/^[A-Za-z0-9_/+-]{1,64}$/.test(tz)) fail("bBadZone", { value: tz.slice(0, 40) });
    const block = line(o, "plsql", "BEGIN cleanup_pkg.run; END;", true);
    if (block.includes("'") && !/q'\[/.test(block)) {
      /* quotes are doubled below */
    }
    const iv = simpleInterval(s.cron);
    const by: string[] = [];
    let rep: string;
    if (iv && iv.seconds % 60 === 0 && iv.seconds < 3600) rep = `FREQ=MINUTELY;INTERVAL=${iv.seconds / 60}`;
    else if (iv && iv.seconds % 3600 === 0 && iv.seconds < 86400) rep = `FREQ=HOURLY;INTERVAL=${iv.seconds / 3600}`;
    else {
      rep = "FREQ=DAILY";
      if (!f.month.star) by.push(`BYMONTH=${f.month.values.join(",")}`);
      if (!f.dom.star) by.push(`BYMONTHDAY=${f.dom.values.join(",")}`);
      if (!f.dow.star) by.push(`BYDAY=${f.dow.values.map((d) => ORA_DAYS[d]).join(",")}`);
      by.push(`BYHOUR=${f.hour.values.join(",")}`, `BYMINUTE=${f.minute.values.join(",")}`);
    }
    const ri = [rep, ...by].join(";");
    return out(
      `${s.notes.map((n) => `-- ${n}`).join("\n")}${s.notes.length ? "\n" : ""}BEGIN
  DBMS_SCHEDULER.CREATE_JOB(
    job_name        => ${sqlStr(job)},
    job_type        => 'PLSQL_BLOCK',
    job_action      => ${sqlStr(block)},
    start_date      => SYSTIMESTAMP AT TIME ZONE ${sqlStr(tz)},
    repeat_interval => ${sqlStr(ri)},
    enabled         => TRUE,
    comments        => 'created from a cron expression');
END;
/
-- Check:   SELECT job_name, enabled, next_run_date FROM user_scheduler_jobs;  SELECT * FROM user_scheduler_job_run_details ORDER BY log_date DESC;
-- Disable: EXEC DBMS_SCHEDULER.DISABLE(${sqlStr(job)});   Drop: EXEC DBMS_SCHEDULER.DROP_JOB(${sqlStr(job)});
`,
      "oracle-scheduler-job.sql",
    );
  },
});

const SQLA_BIT = [1, 2, 4, 8, 16, 32, 64]; // Sunday..Saturday
const sqlAgent = mk({
  kh: "កម្មវិធីបង្កើតការងារ SQL Server Agent",
  subj: [
    "T-SQL (msdb) that creates a SQL Server Agent job, a T-SQL step and a schedule",
    "T-SQL (msdb) ដែលបង្កើតការងារ SQL Server Agent ជំហាន T-SQL និងកាលវិភាគ",
  ],
  lim: dbLim(
    "Targets SQL Server Agent (msdb.dbo.sp_add_job, sp_add_jobstep, sp_add_schedule). Agent schedules are not cron: only an interval (every N minutes or hours), one daily time, or one time on chosen weekdays can be written. Times use the server time zone.",
    "ផ្តោតលើ SQL Server Agent (msdb.dbo.sp_add_job sp_add_jobstep sp_add_schedule)។ កាលវិភាគ Agent មិនមែន cron ទេ៖ មានតែចន្លោះ ម៉ោងប្រចាំថ្ងៃមួយ ឬម៉ោងមួយលើថ្ងៃក្នុងសប្តាហ៍ដែលបានជ្រើសអាចសរសេរបាន។ ម៉ោងប្រើល្វែងម៉ោងម៉ាស៊ីនបម្រើ។",
  ),
  opts: [
    SCHED,
    tx("jobName", "Nightly cleanup", "Job name.", "ឈ្មោះការងារ។"),
    tx("command", "EXEC dbo.usp_cleanup;", "T-SQL of the step.", "T-SQL នៃជំហាន។"),
    tx("database", "AppDb", "Database the step runs in.", "មូលដ្ឋានទិន្នន័យដែលជំហានរត់។"),
  ],
  s: [{}, { schedule: "0 */4 * * *", jobName: "Four hourly sync", command: "EXEC dbo.usp_sync;", database: "Shop" }],
  rel: ["oracle-dbms-scheduler-job-generator", "mysql-event-scheduler-generator", "database-scheduled-health-check-generator"],
  refs: ["sql-server-agent"],
  run: (o) => {
    const s = scheduleText(line(o, "schedule", "0 2 * * *", true), "unix");
    const f = s.cron.fields;
    const iv = simpleInterval(s.cron);
    const dt = dailyTime(s.cron);
    const name = line(o, "jobName", "Nightly cleanup", true);
    if (!/^[A-Za-z0-9 _.-]{1,100}$/.test(name)) fail("bBadName", { name: "jobName" });
    const cmd = sqlStr(sqlStatement(o, "command", "EXEC dbo.usp_cleanup;").replace(/;?$/, ";"));
    const dbn = sqlStr(sqlId(o, "database", "AppDb"));
    let sch: string;
    const t = (h: number, m: number) => h * 10000 + m * 100;
    if (iv && iv.seconds < 86400) {
      const mins = iv.seconds % 3600 === 0;
      sch = `@freq_type = 4, @freq_interval = 1, @freq_subday_type = ${mins ? 8 : 4}, @freq_subday_interval = ${mins ? iv.seconds / 3600 : iv.seconds / 60}, @active_start_time = 0`;
    } else if (dt)
      sch = `@freq_type = 4, @freq_interval = 1, @freq_subday_type = 1, @active_start_time = ${t(f.hour.values[0], f.minute.values[0])}`;
    else if (f.minute.values.length === 1 && f.hour.values.length === 1 && f.dom.star && f.month.star && !f.dow.star)
      sch = `@freq_type = 8, @freq_interval = ${f.dow.values.reduce((a, d) => a + SQLA_BIT[d], 0)}, @freq_recurrence_factor = 1, @freq_subday_type = 1, @active_start_time = ${t(f.hour.values[0], f.minute.values[0])}`;
    else fail("bConvert", { detail: "SQL Server Agent needs an interval, one daily time or one time on chosen weekdays" });
    return out(
      `${s.notes.map((n) => `-- ${n}`).join("\n")}${s.notes.length ? "\n" : ""}USE msdb;
GO
EXEC dbo.sp_add_job @job_name = ${sqlStr(name)}, @enabled = 1;
EXEC dbo.sp_add_jobstep @job_name = ${sqlStr(name)}, @step_name = N'step 1', @subsystem = N'TSQL', @command = N${cmd}, @database_name = N${dbn}, @on_fail_action = 2;
EXEC dbo.sp_add_schedule @schedule_name = N${sqlStr(`${name} schedule`)}, ${sch};
EXEC dbo.sp_attach_schedule @job_name = ${sqlStr(name)}, @schedule_name = N${sqlStr(`${name} schedule`)};
EXEC dbo.sp_add_jobserver @job_name = ${sqlStr(name)};
GO
-- Disable: EXEC dbo.sp_update_job @job_name = ${sqlStr(name)}, @enabled = 0;   Remove: EXEC dbo.sp_delete_job @job_name = ${sqlStr(name)};
`,
      "sql-server-agent-job.sql",
    );
  },
});

void banner;
void se;

export const databaseTools: Record<string, CronTool> = {
  "postgresql-pg-cron-job-generator": pgCronJob,
  "postgresql-pg-cron-configuration-generator": pgCronConfig,
  "postgresql-pgagent-job-generator": pgagent,
  "postgresql-scheduled-backup-generator": pgBackup,
  "postgresql-scheduled-vacuum-generator": pgVacuum,
  "postgresql-scheduled-analyze-generator": pgAnalyze,
  "postgresql-scheduled-maintenance-generator": pgMaintenance,
  "postgresql-scheduled-replication-check-generator": pgReplication,
  "mysql-event-scheduler-generator": mysqlEvent,
  "mariadb-event-scheduler-generator": mariaEvent,
  "oracle-dbms-scheduler-job-generator": oracle,
  "sql-server-agent-job-generator": sqlAgent,
  ...databaseMore,
};
