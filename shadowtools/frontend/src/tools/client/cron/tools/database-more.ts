/* Cron Tools, Database Scheduled Job Tools part 2: generic data jobs (cleanup, report, export, import, archiving, retention, partitions, health check, backup verification) for PostgreSQL and MySQL/MariaDB (9). */
import { cronEscape, line, mk, nu, out, tx, shq, bo, destructiveWarning, type CronTool, type Opts } from "../core/b-kit";
import { vixieSchedule } from "../core/b-sched";
import { DB, dbLim, dbScriptHead, dirOf, qMy, qPg, sqlId, sqlStatement, sqlTable } from "../core/b-db";
import { fail } from "../core/errors";

const SCHED = tx(
  "schedule",
  "0 2 * * *",
  "Five-field Vixie cron schedule (or an @macro) for the crontab line.",
  "កាលវិភាគ cron Vixie 5 វាល (ឬ @macro) សម្រាប់បន្ទាត់ crontab។",
);
const L = (extra = "") =>
  dbLim(
    "Targets PostgreSQL (psql, ~/.pgpass) and MySQL/MariaDB (mysql client, a mode-600 defaults file) run by the system cron.",
    "ផ្តោតលើ PostgreSQL (psql, ~/.pgpass) និង MySQL/MariaDB (mysql client ឯកសារលំនាំដើម mode-600) ដែលរត់ដោយ cron ប្រព័ន្ធ។",
    extra,
  );
const REL = (...r: string[]) => r;
const COMMON = [SCHED, DB.engine, DB.database, DB.user, DB.host];

type Eng = "postgresql" | "mysql";
const eng = (o: Opts): Eng => o.choice("engine", ["postgresql", "mysql"], "postgresql") as Eng;

/** Shell command that runs SQL given on stdin (a heredoc) with the credentials of the script header. */
const runSql = (e: Eng, sql: string, flags = ""): string =>
  e === "postgresql"
    ? `psql --no-password -v ON_ERROR_STOP=1 ${flags}<<'SQL'\n${sql}\nSQL`
    : `mysql --defaults-extra-file="$MYSQL_DEFAULTS" -h "$HOST" ${flags}"$DB" <<'SQL'\n${sql}\nSQL`;
const scalar = (e: Eng, sql: string): string =>
  e === "postgresql"
    ? `psql --no-password -At -c ${shq(sql)}`
    : `mysql --defaults-extra-file="$MYSQL_DEFAULTS" -h "$HOST" -N -B "$DB" -e ${shq(sql)}`;
const q = (e: Eng, id: string): string => (e === "postgresql" ? qPg(id) : qMy(id));
const cutoff = (e: Eng, col: string, days: number): string =>
  e === "postgresql" ? `${q(e, col)} < now() - interval '${days} days'` : `${q(e, col)} < NOW() - INTERVAL ${days} DAY`;

function tail(o: Opts, name: string): string {
  const sc = vixieSchedule(line(o, "schedule", "0 2 * * *", true));
  return `\n# crontab -e (as the job's OS user):\n# ${sc.text} ${cronEscape(`/usr/local/sbin/${name}.sh`)} >> ${cronEscape(`/var/log/${name}.log`)} 2>&1\n`;
}
const guard = (confirm: boolean, text: string, why: string): string =>
  confirm
    ? text
    : `# ${why}\n${text
        .split("\n")
        .map((l) => `# ${l}`)
        .join("\n")}`;

const cleanup = mk({
  kh: "កម្មវិធីបង្កើតការសម្អាតមូលដ្ឋានទិន្នន័យតាមកាលវិភាគ",
  subj: [
    "a batched DELETE script for old rows that counts first and deletes only when confirmed",
    "ស្គ្រីប DELETE ជា batch សម្រាប់ជួរចាស់ដែលរាប់ជាមុន ហើយលុបតែពេលបានបញ្ជាក់",
  ],
  sensitive: true,
  lim: L(
    "The delete loop is commented out unless you enable confirm; the count of affected rows is always printed first. Batches keep locks and the transaction log small.",
  ),
  opts: [...COMMON, DB.table, DB.column, DB.days, DB.batch, DB.confirm],
  s: [{}, { engine: "mysql", table: "app.sessions", column: "expires_at", days: 7, batch: 2000, confirm: true, schedule: "30 3 * * *" }],
  rel: REL("database-scheduled-retention-generator", "database-scheduled-archiving-generator", "postgresql-scheduled-backup-generator"),
  refs: ["man-crontab-5"],
  run: (o) => {
    const e = eng(o);
    const t = sqlTable(o, "table", "public.events");
    const c = sqlId(o, "column", "created_at");
    const days = o.int("days", 90, 1, 36500);
    const batch = o.int("batch", 5000, 100, 1_000_000);
    const conf = o.bool("confirm", false);
    const where = cutoff(e, c, days);
    const del =
      e === "postgresql"
        ? `DELETE FROM ${q(e, t)} WHERE ctid IN (SELECT ctid FROM ${q(e, t)} WHERE ${where} LIMIT ${batch})`
        : `DELETE FROM ${q(e, t)} WHERE ${where} LIMIT ${batch}`;
    const rowcnt =
      e === "postgresql"
        ? `psql --no-password -At -c ${shq(`WITH d AS (${del} RETURNING 1) SELECT count(*) FROM d`)}`
        : `mysql --defaults-extra-file="$MYSQL_DEFAULTS" -h "$HOST" -N -B "$DB" -e ${shq(`${del}; SELECT ROW_COUNT()`)}`;
    return out(
      `${dbScriptHead("db-cleanup", `Delete rows older than ${days} days from ${t}`, e, o)}
${destructiveWarning(`deletes rows older than ${days} days from ${t}`)}
# 1. Dry run (always active): how many rows match?
COUNT=$(${scalar(e, `SELECT count(*) FROM ${q(e, t)} WHERE ${where}`)})
log "rows older than ${days} days in ${t}: $COUNT"

# 2. Batched delete (${batch} rows per statement)
${guard(conf, `while :; do\n  N=$(${rowcnt})\n  log "deleted $N rows"\n  [ "$N" -ge ${batch} ] || break\n  sleep 1\ndone`, "Commented out: enable the confirm option after you read the count above.")}
${tail(o, "db-cleanup")}`,
      "db-cleanup.sh",
    );
  },
});

const defaultReportQuery = "SELECT date_trunc('day', created_at) AS day, count(*) AS n FROM public.events GROUP BY 1 ORDER BY 1";
const report = mk({
  kh: "កម្មវិធីបង្កើតរបាយការណ៍មូលដ្ឋានទិន្នន័យតាមកាលវិភាគ",
  subj: [
    "a script that runs a read-only report query and saves it to a dated CSV/TSV file",
    "ស្គ្រីបដែលរត់សំណួររបាយការណ៍អានតែប៉ុណ្ណោះ ហើយរក្សាទុកក្នុងឯកសារ CSV/TSV ដែលមានកាលបរិច្ឆេទ",
  ],
  sensitive: true,
  lim: L(
    "Intended for a SELECT: use a database account that only has SELECT. PostgreSQL writes real CSV; mysql --batch writes tab-separated text (.tsv). Nothing is mailed; add your own delivery.",
  ),
  opts: [
    ...COMMON,
    tx(
      "query",
      defaultReportQuery,
      "ONE SELECT statement.",
      "សេចក្តីប្រកាស SELECT មួយ។",
    ),
    DB.dir,
    nu("keepFiles", 30, 1, 3650, "Report files to keep.", "ឯកសាររបាយការណ៍ដែលត្រូវរក្សា។"),
  ],
  s: [{}, { engine: "mysql", query: "SELECT status, COUNT(*) AS n FROM orders GROUP BY status", dir: "/srv/reports", keepFiles: 10 }],
  rel: REL(
    "database-scheduled-data-export-generator",
    "postgresql-scheduled-backup-generator",
    "database-scheduled-health-check-generator",
  ),
  refs: ["man-crontab-5"],
  run: (o) => {
    const e = eng(o);
    const sqlq = sqlStatement(o, "query", e === "postgresql" ? defaultReportQuery : "SELECT 1");
    if (!/^\s*(select|with)\b/i.test(sqlq)) fail("bBadName", { name: "query (must start with SELECT or WITH)" });
    const dir = dirOf(o, "/srv/reports");
    const ext = e === "postgresql" ? "csv" : "tsv";
    const dump =
      e === "postgresql"
        ? `psql --no-password -v ON_ERROR_STOP=1 --csv -c ${shq(sqlq)} > "$OUT.part"`
        : `mysql --defaults-extra-file="$MYSQL_DEFAULTS" -h "$HOST" --batch "$DB" -e ${shq(sqlq)} > "$OUT.part"`;
    return out(
      `${dbScriptHead("db-report", "Scheduled read-only report", e, o)}
DIR=${shq(dir)}
[ -d "$DIR" ] || { log "directory $DIR missing"; exit 2; }
OUT="$DIR/report-$(date +%Y%m%d-%H%M%S).${ext}"
${dump}
mv "$OUT.part" "$OUT"
log "report written: $OUT ($(wc -l < "$OUT") lines)"

# Keep the newest ${o.int("keepFiles", 30, 1, 3650)} reports (listing only; enable the delete yourself after checking):
ls -1t "$DIR"/report-*.${ext} | tail -n +${o.int("keepFiles", 30, 1, 3650) + 1}
${tail(o, "db-report")}`,
      "db-report.sh",
    );
  },
});

const exportTool = mk({
  kh: "កម្មវិធីបង្កើតការនាំចេញទិន្នន័យមូលដ្ឋានទិន្នន័យតាមកាលវិភាគ",
  subj: ["a script that exports a table to a compressed, checksummed file", "ស្គ្រីបដែលនាំចេញតារាងទៅឯកសារបង្ហាប់ដែលមាន checksum"],
  sensitive: true,
  lim: L(
    "Exports one table with a plain SELECT *; large tables take time and disk. The output is data: protect the directory (the script sets umask 077).",
  ),
  opts: [
    ...COMMON,
    DB.table,
    DB.dir,
    tx(
      "where",
      "",
      "Optional filter written as a column + fixed text only is NOT supported: leave empty for the whole table.",
      "តម្រងស្រេចចិត្តមិនត្រូវបានគាំទ្រ៖ ទុកទទេសម្រាប់តារាងទាំងមូល។",
    ),
  ],
  s: [{}, { engine: "mysql", table: "shop.orders", dir: "/srv/export" }],
  rel: REL("database-scheduled-report-generator", "database-scheduled-data-import-generator", "database-scheduled-archiving-generator"),
  refs: ["man-crontab-5"],
  run: (o) => {
    const e = eng(o);
    const t = sqlTable(o, "table", "public.events");
    if (line(o, "where", "")) fail("bBadName", { name: "where" });
    const dir = dirOf(o, "/srv/export");
    const dump =
      e === "postgresql"
        ? `psql --no-password -v ON_ERROR_STOP=1 -c ${shq(`\\copy ${q(e, t)} TO STDOUT WITH (FORMAT csv, HEADER true)`)}`
        : `mysql --defaults-extra-file="$MYSQL_DEFAULTS" -h "$HOST" --batch "$DB" -e ${shq(`SELECT * FROM ${q(e, t)}`)}`;
    return out(
      `${dbScriptHead("db-export", `Export ${t}`, e, o)}
DIR=${shq(dir)}
[ -d "$DIR" ] || { log "directory $DIR missing"; exit 2; }
OUT="$DIR/${t.replace(/[^A-Za-z0-9_]/g, "_")}-$(date +%Y%m%d-%H%M%S).${e === "postgresql" ? "csv" : "tsv"}.gz"
${dump} | gzip -9 > "$OUT.part"
mv "$OUT.part" "$OUT"
sha256sum "$OUT" > "$OUT.sha256"
log "exported ${t} to $OUT"
${tail(o, "db-export")}`,
      "db-export.sh",
    );
  },
});

const importTool = mk({
  kh: "កម្មវិធីបង្កើតការនាំចូលទិន្នន័យមូលដ្ឋានទិន្នន័យតាមកាលវិភាគ",
  subj: [
    "a script that loads a CSV/TSV file into a staging table and only then lets you merge it",
    "ស្គ្រីបដែលផ្ទុកឯកសារ CSV/TSV ចូលតារាងដំណាក់កាល ហើយទើបអនុញ្ញាតឲ្យអ្នកបញ្ចូលគ្នា",
  ],
  sensitive: true,
  lim: L(
    "Loads into a STAGING table you create (same columns); it never truncates or overwrites the real table. MySQL needs local_infile enabled on client and server (a security trade-off). The file is renamed after a successful load so it is not loaded twice.",
  ),
  opts: [
    ...COMMON,
    tx("staging", "public.events_staging", "Staging table (schema.table), created beforehand.", "តារាងដំណាក់កាល (schema.table) បង្កើតជាមុន។"),
    tx("file", "/srv/incoming/events.csv", "Absolute path of the file to load.", "ផ្លូវពេញនៃឯកសារដែលត្រូវផ្ទុក។"),
  ],
  s: [{}, { engine: "mysql", staging: "shop.orders_staging", file: "/srv/incoming/orders.tsv" }],
  rel: REL("database-scheduled-data-export-generator", "database-scheduled-cleanup-generator", "database-scheduled-health-check-generator"),
  refs: ["man-crontab-5"],
  run: (o) => {
    const e = eng(o);
    const t = sqlTable(o, "staging", "public.events_staging");
    const f = line(o, "file", "/srv/incoming/events.csv");
    if (!/^\/[A-Za-z0-9._/-]{1,200}$/.test(f) || f.includes("..")) fail("bBadPath", { value: f.slice(0, 40) });
    const load =
      e === "postgresql"
        ? `psql --no-password -v ON_ERROR_STOP=1 -c ${shq(`\\copy ${q(e, t)} FROM '${f}' WITH (FORMAT csv, HEADER true)`)}`
        : `mysql --defaults-extra-file="$MYSQL_DEFAULTS" -h "$HOST" --local-infile=1 "$DB" -e ${shq(`LOAD DATA LOCAL INFILE '${f}' INTO TABLE ${q(e, t)} IGNORE 1 LINES`)}`;
    return out(
      `${dbScriptHead("db-import", `Load ${f} into ${t}`, e, o)}
FILE=${shq(f)}
[ -s "$FILE" ] || { log "no file to import: $FILE"; exit 0; }
${load}
mv "$FILE" "$FILE.loaded-$(date +%Y%m%d%H%M%S)"
log "loaded into staging table ${t}; validate and merge it with your own INSERT ... SELECT"
${tail(o, "db-import")}`,
      "db-import.sh",
    );
  },
});

const archiving = mk({
  kh: "កម្មវិធីបង្កើតការទុកក្នុងប័ណ្ណសារមូលដ្ឋានទិន្នន័យតាមកាលវិភាគ",
  subj: [
    "a script that moves old rows to an archive table in one transaction (dry-run count first)",
    "ស្គ្រីបដែលផ្លាស់ទីជួរចាស់ទៅតារាងប័ណ្ណសារក្នុងប្រតិបត្តិការតែមួយ (រាប់សាកល្បងជាមុន)",
  ],
  sensitive: true,
  lim: L(
    "The archive table must exist with the same columns (CREATE TABLE ... (LIKE ...)). The move runs only when confirm is on and is one transaction per run, so it can lock a big table; use a batch size. A copy in the archive is not a backup.",
  ),
  opts: [
    ...COMMON,
    DB.table,
    tx("archive", "public.events_archive", "Archive table (schema.table).", "តារាងប័ណ្ណសារ (schema.table)។"),
    DB.column,
    DB.days,
    DB.batch,
    DB.confirm,
  ],
  s: [
    {},
    { engine: "mysql", table: "shop.orders", archive: "shop.orders_archive", column: "created_at", days: 365, batch: 10000, confirm: true },
  ],
  rel: REL(
    "database-scheduled-retention-generator",
    "database-scheduled-cleanup-generator",
    "database-scheduled-partition-maintenance-generator",
  ),
  refs: ["man-crontab-5"],
  run: (o) => {
    const e = eng(o);
    const t = sqlTable(o, "table", "public.events");
    const a = sqlTable(o, "archive", "public.events_archive");
    const c = sqlId(o, "column", "created_at");
    const days = o.int("days", 365, 1, 36500);
    const batch = o.int("batch", 5000, 100, 1_000_000);
    const conf = o.bool("confirm", false);
    const where = cutoff(e, c, days);
    const mv =
      e === "postgresql"
        ? `BEGIN;\nWITH moved AS (DELETE FROM ${q(e, t)} WHERE ctid IN (SELECT ctid FROM ${q(e, t)} WHERE ${where} ORDER BY ${q(e, c)} LIMIT ${batch}) RETURNING *)\nINSERT INTO ${q(e, a)} SELECT * FROM moved;\nCOMMIT;`
        : `START TRANSACTION;\nSET @cut = NOW() - INTERVAL ${days} DAY;\nINSERT INTO ${q(e, a)} SELECT * FROM ${q(e, t)} WHERE ${q(e, c)} < @cut ORDER BY ${q(e, c)} LIMIT ${batch};\nDELETE FROM ${q(e, t)} WHERE ${q(e, c)} < @cut ORDER BY ${q(e, c)} LIMIT ${batch};\nCOMMIT;`;
    return out(
      `${dbScriptHead("db-archive", `Archive rows older than ${days} days from ${t} to ${a}`, e, o)}
${destructiveWarning(`moves rows older than ${days} days from ${t} to ${a} (deleting them from the source)`)}
COUNT=$(${scalar(e, `SELECT count(*) FROM ${q(e, t)} WHERE ${where}`)})
log "rows to archive from ${t}: $COUNT"
${guard(conf, runSql(e, mv), "Commented out: enable the confirm option after you check the count and that the archive table exists.")}
${tail(o, "db-archive")}`,
      "db-archive.sh",
    );
  },
});

const retention = mk({
  kh: "កម្មវិធីបង្កើតគោលនយោបាយរក្សាទុកទិន្នន័យតាមកាលវិភាគ",
  subj: [
    "a retention script that applies one age limit to several tables (counts first, deletes only when confirmed)",
    "ស្គ្រីបរក្សាទុកដែលអនុវត្តដែនកំណត់អាយុមួយលើតារាងច្រើន (រាប់ជាមុន លុបតែពេលបានបញ្ជាក់)",
  ],
  sensitive: true,
  lim: L(
    "Every listed table must have the same timestamp column. Deletion is batched and commented out unless confirm is on. Check legal retention rules before choosing the days; this tool gives no legal advice.",
  ),
  opts: [
    ...COMMON,
    tx("tables", "public.events,public.audit_log", "Comma-separated tables (schema.table).", "តារាងដែលបំបែកដោយក្បៀស (schema.table)។"),
    DB.column,
    DB.days,
    DB.batch,
    DB.confirm,
  ],
  s: [{}, { engine: "mysql", tables: "app.logs,app.sessions", column: "created_at", days: 30, batch: 1000, confirm: true }],
  rel: REL("database-scheduled-cleanup-generator", "database-scheduled-archiving-generator", "postgresql-scheduled-backup-generator"),
  refs: ["man-crontab-5"],
  run: (o) => {
    const e = eng(o);
    const tables = line(o, "tables", "public.events", true)
      .split(",")
      .map((x) => x.trim())
      .filter(Boolean);
    if (!tables.length || tables.length > 30) fail("bBadName", { name: "tables" });
    for (const t of tables)
      if (!/^[A-Za-z_][A-Za-z0-9_$]{0,62}(\.[A-Za-z_][A-Za-z0-9_$]{0,62})?$/.test(t)) fail("bBadName", { name: "tables" });
    const c = sqlId(o, "column", "created_at");
    const days = o.int("days", 90, 1, 36500);
    const batch = o.int("batch", 5000, 100, 1_000_000);
    const conf = o.bool("confirm", false);
    const where = cutoff(e, c, days);
    const blocks = tables.map((t) => {
      const del =
        e === "postgresql"
          ? `DELETE FROM ${q(e, t)} WHERE ctid IN (SELECT ctid FROM ${q(e, t)} WHERE ${where} LIMIT ${batch})`
          : `DELETE FROM ${q(e, t)} WHERE ${where} LIMIT ${batch}`;
      const cmd =
        e === "postgresql"
          ? `psql --no-password -v ON_ERROR_STOP=1 -c ${shq(del)}`
          : `mysql --defaults-extra-file="$MYSQL_DEFAULTS" -h "$HOST" "$DB" -e ${shq(del)}`;
      return `log "${t}: $(${scalar(e, `SELECT count(*) FROM ${q(e, t)} WHERE ${where}`)}) rows older than ${days} days"\n${guard(conf, cmd, "Commented out: enable confirm to delete one batch per run.")}`;
    });
    return out(
      `${dbScriptHead("db-retention", `Retention of ${days} days`, e, o)}
${destructiveWarning(`deletes rows older than ${days} days from ${tables.length} table(s)`)}
${blocks.join("\n")}
${tail(o, "db-retention")}`,
      "db-retention.sh",
    );
  },
});

const partition = mk({
  kh: "កម្មវិធីបង្កើតការថែទាំ Partition មូលដ្ឋានទិន្នន័យតាមកាលវិភាគ",
  subj: [
    "a monthly partition maintenance script (create next partitions, list old ones to drop)",
    "ស្គ្រីបថែទាំ partition ប្រចាំខែ (បង្កើត partition បន្ទាប់ បង្ហាញបញ្ជី partition ចាស់ដែលត្រូវទម្លាក់)",
  ],
  sensitive: true,
  lim: L(
    "PostgreSQL: declarative RANGE partitions of a parent table, named <table>_pYYYYMM. MySQL/MariaDB: RANGE COLUMNS partitions with a catch-all pmax that is reorganized. Dropping a partition deletes its data at once: it is only written when confirm is on.",
  ),
  opts: [
    ...COMMON,
    tx("table", "public.events", "Partitioned parent table.", "តារាងមេដែលបែងចែក។"),
    nu("ahead", 3, 1, 24, "Months of partitions to create ahead.", "ចំនួនខែនៃ partition ដែលត្រូវបង្កើតទុកមុន។"),
    nu("keepMonths", 12, 1, 240, "Months of partitions to keep.", "ចំនួនខែនៃ partition ដែលរក្សា។"),
    DB.confirm,
  ],
  s: [{}, { engine: "mysql", table: "shop.events", ahead: 2, keepMonths: 6, confirm: false }],
  rel: REL("database-scheduled-retention-generator", "database-scheduled-archiving-generator", "database-scheduled-cleanup-generator"),
  refs: ["man-crontab-5"],
  run: (o) => {
    const e = eng(o);
    const t = sqlTable(o, "table", "public.events");
    const ahead = o.int("ahead", 3, 1, 24);
    const keep = o.int("keepMonths", 12, 1, 240);
    const conf = o.bool("confirm", false);
    const base = t.replace(/^.*\./, "");
    const schema = t.includes(".") ? t.replace(/\..*$/, ".") : "";
    const create =
      e === "postgresql"
        ? `for i in $(seq 0 ${ahead}); do
  START=$(date -u -d "$(date -u +%Y-%m-01) + $i month" +%Y-%m-01)
  END=$(date -u -d "$START + 1 month" +%Y-%m-01)
  NAME="${base}_p$(date -u -d "$START" +%Y%m)"
  psql --no-password -v ON_ERROR_STOP=1 -c "CREATE TABLE IF NOT EXISTS ${schema ? `\\"${schema.slice(0, -1)}\\".` : ""}\\"$NAME\\" PARTITION OF ${q(e, t).replace(/"/g, '\\"')} FOR VALUES FROM ('$START') TO ('$END')"
done`
        : `for i in $(seq 0 ${ahead}); do
  START=$(date -u -d "$(date -u +%Y-%m-01) + $i month" +%Y-%m-01)
  END=$(date -u -d "$START + 1 month" +%Y-%m-01)
  NAME="p$(date -u -d "$START" +%Y%m)"
  mysql --defaults-extra-file="$MYSQL_DEFAULTS" -h "$HOST" "$DB" -e "ALTER TABLE ${q(e, t)} REORGANIZE PARTITION pmax INTO (PARTITION $NAME VALUES LESS THAN ('$END'), PARTITION pmax VALUES LESS THAN (MAXVALUE))" || true
done`;
    const list =
      e === "postgresql"
        ? `psql --no-password -At -c ${shq(`SELECT inhrelid::regclass FROM pg_inherits WHERE inhparent = '${q(e, t)}'::regclass ORDER BY 1`)}`
        : `mysql --defaults-extra-file="$MYSQL_DEFAULTS" -h "$HOST" -N -B "$DB" -e ${shq(`SELECT PARTITION_NAME FROM information_schema.PARTITIONS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = '${base}' ORDER BY PARTITION_ORDINAL_POSITION`)}`;
    const dropOld =
      e === "postgresql"
        ? `OLD="${base}_p$(date -u -d "$(date -u +%Y-%m-01) - ${keep} month" +%Y%m)"\npsql --no-password -v ON_ERROR_STOP=1 -c "DROP TABLE IF EXISTS ${schema ? `\\"${schema.slice(0, -1)}\\".` : ""}\\"$OLD\\""`
        : `OLD="p$(date -u -d "$(date -u +%Y-%m-01) - ${keep} month" +%Y%m)"\nmysql --defaults-extra-file="$MYSQL_DEFAULTS" -h "$HOST" "$DB" -e "ALTER TABLE ${q(e, t)} DROP PARTITION $OLD"`;
    return out(
      `${dbScriptHead("db-partitions", `Partition maintenance of ${t}`, e, o)}
${destructiveWarning(`drops the partition that is ${keep} months old (all its rows)`)}
# GNU date is required (-d). On macOS install coreutils.
${create}
log "current partitions:"
${list}
${guard(conf, dropOld, "Commented out: enable confirm to drop the partition that is older than the keep window (check the list above first).")}
${tail(o, "db-partitions")}`,
      "db-partitions.sh",
    );
  },
});

const health = mk({
  kh: "កម្មវិធីបង្កើតការត្រួតពិនិត្យសុខភាពមូលដ្ឋានទិន្នន័យតាមកាលវិភាគ",
  subj: [
    "a health check script (reachable, connections, optional replication) that exits non-zero on failure",
    "ស្គ្រីបត្រួតពិនិត្យសុខភាព (ចូលដល់បាន ការតភ្ជាប់ replication ស្រេចចិត្ត) ដែលចេញកូដមិនសូន្យពេលបរាជ័យ",
  ],
  sensitive: true,
  lim: L(
    "Read-only checks. Output goes to the log; cron mails output only when the job prints something, so the script prints on failure. Wire the exit code to your monitoring.",
  ),
  opts: [
    ...COMMON,
    nu("maxConnectionsPercent", 80, 1, 100, "Alert above this percent of max_connections.", "ជូនដំណឹងពេលលើសភាគរយនេះនៃ max_connections។"),
  ],
  s: [{}, { engine: "mysql", schedule: "*/5 * * * *", maxConnectionsPercent: 90 }],
  rel: REL(
    "postgresql-scheduled-replication-check-generator",
    "database-scheduled-backup-verification-generator",
    "postgresql-scheduled-maintenance-generator",
  ),
  refs: ["man-crontab-5"],
  run: (o) => {
    const e = eng(o);
    const pct = o.int("maxConnectionsPercent", 80, 1, 100);
    const body =
      e === "postgresql"
        ? `pg_isready -q -h "$PGHOST" || { echo "$(date -Is) database not accepting connections" >&2; exit 1; }
USED=$(psql --no-password -At -c "SELECT count(*) FROM pg_stat_activity")
MAX=$(psql --no-password -At -c "SHOW max_connections")`
        : `mysqladmin --defaults-extra-file="$MYSQL_DEFAULTS" -h "$HOST" ping >/dev/null 2>&1 || { echo "$(date -Is) database not answering" >&2; exit 1; }
USED=$(mysql --defaults-extra-file="$MYSQL_DEFAULTS" -h "$HOST" -N -B -e "SHOW STATUS LIKE 'Threads_connected'" | awk '{print $2}')
MAX=$(mysql --defaults-extra-file="$MYSQL_DEFAULTS" -h "$HOST" -N -B -e "SELECT @@max_connections")`;
    return out(
      `${dbScriptHead("db-health", "Database health check", e, o)}
${body}
PCT=$(( USED * 100 / MAX ))
log "connections: $USED / $MAX ($PCT%)"
if [ "$PCT" -gt ${pct} ]; then echo "$(date -Is) ALERT: connections at $PCT% (limit ${pct}%)" >&2; exit 1; fi
${tail(o, "db-health")}`,
      "db-health.sh",
    );
  },
});

const verification = mk({
  kh: "កម្មវិធីបង្កើតការផ្ទៀងផ្ទាត់ការបម្រុងទុកមូលដ្ឋានទិន្នន័យតាមកាលវិភាគ",
  subj: [
    "a script that checks the newest backup's checksum and restores it into a scratch database",
    "ស្គ្រីបដែលពិនិត្យ checksum នៃការបម្រុងទុកថ្មីបំផុត ហើយស្តារវាចូលមូលដ្ឋានទិន្នន័យសាកល្បង",
  ],
  sensitive: true,
  lim: L(
    "PostgreSQL: .dump files from pg_dump -Fc with a .sha256 beside them; MySQL: .sql.gz files. The scratch database is always named verify_<name> and is the only thing the script drops. A restore into a scratch database proves the file loads, not that the data is the data you need.",
  ),
  opts: [
    ...COMMON,
    tx("pattern", "appdb-*.dump", "File name pattern of the backups inside the directory.", "លំនាំឈ្មោះឯកសារនៃការបម្រុងទុកក្នុងថត។"),
    DB.dir,
    bo("keepScratch", false, "Keep the scratch database after the check (for manual inspection).", "រក្សាមូលដ្ឋានទិន្នន័យសាកល្បងក្រោយការពិនិត្យ។"),
  ],
  s: [{}, { engine: "mysql", pattern: "shop-*.sql.gz", dir: "/srv/backups/mysql", keepScratch: true }],
  rel: REL("postgresql-scheduled-backup-generator", "database-scheduled-health-check-generator", "database-scheduled-retention-generator"),
  refs: ["man-crontab-5"],
  run: (o) => {
    const e = eng(o);
    const dir = dirOf(o);
    const pat = line(o, "pattern", "appdb-*.dump");
    if (!/^[A-Za-z0-9._*-]{1,80}$/.test(pat)) fail("bBadName", { name: "pattern" });
    const scratch = `verify_${sqlId(o, "database", "appdb")}`.slice(0, 60);
    const keep = o.bool("keepScratch", false);
    const restore =
      e === "postgresql"
        ? `createdb "$SCRATCH"\npg_restore --no-password --dbname="$SCRATCH" --exit-on-error "$LATEST"\nTABLES=$(psql --no-password -At -d "$SCRATCH" -c "SELECT count(*) FROM information_schema.tables WHERE table_schema NOT IN ('pg_catalog','information_schema')")`
        : `mysql --defaults-extra-file="$MYSQL_DEFAULTS" -h "$HOST" -e "CREATE DATABASE \\\`$SCRATCH\\\`"\ngunzip -c "$LATEST" | mysql --defaults-extra-file="$MYSQL_DEFAULTS" -h "$HOST" "$SCRATCH"\nTABLES=$(mysql --defaults-extra-file="$MYSQL_DEFAULTS" -h "$HOST" -N -B -e "SELECT count(*) FROM information_schema.tables WHERE table_schema = '$SCRATCH'")`;
    const drop =
      e === "postgresql"
        ? `dropdb --if-exists "$SCRATCH"`
        : `mysql --defaults-extra-file="$MYSQL_DEFAULTS" -h "$HOST" -e "DROP DATABASE IF EXISTS \\\`$SCRATCH\\\`"`;
    return out(
      `${dbScriptHead("db-verify-backup", "Restore test of the newest backup", e, o)}
DIR=${shq(dir)}
LATEST=$(ls -1t "$DIR"/${pat} 2>/dev/null | head -n 1 || true)
[ -n "$LATEST" ] || { echo "no backup found in $DIR" >&2; exit 1; }
log "verifying $LATEST"
${e === "postgresql" ? `[ -r "$LATEST.sha256" ] && (cd "$DIR" && sha256sum -c "$(basename "$LATEST").sha256")\n` : ""}SCRATCH=${shq(scratch)}   # fixed prefix verify_: the only database this script ever drops
${drop}
${restore}
log "restored $TABLES tables into $SCRATCH"
[ "$TABLES" -gt 0 ] || { echo "restore produced no tables" >&2; exit 1; }
${keep ? `log "scratch database kept: $SCRATCH (drop it yourself when done)"` : drop}
${tail(o, "db-verify-backup")}`,
      "db-verify-backup.sh",
    );
  },
});

export const databaseMore: Record<string, CronTool> = {
  "database-scheduled-cleanup-generator": cleanup,
  "database-scheduled-report-generator": report,
  "database-scheduled-data-export-generator": exportTool,
  "database-scheduled-data-import-generator": importTool,
  "database-scheduled-archiving-generator": archiving,
  "database-scheduled-retention-generator": retention,
  "database-scheduled-partition-maintenance-generator": partition,
  "database-scheduled-health-check-generator": health,
  "database-scheduled-backup-verification-generator": verification,
};
