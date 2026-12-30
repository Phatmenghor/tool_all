/* Group 11: Database Administration engines (25 tools) — CLI commands, monitoring queries, and server configs. */
import { khActive } from "../core/kh";
import { TextOut } from "../../shared/report";
import { DIALECT_SPECS, quoteIdent, quoteQualified, shellQuote } from "../core/dialects";
import { destructiveHeader, dialectOpt, fromSqlForm, fromSqlText, getDialect, sqlText, type SqlTool } from "../core/spec";

export const adminTools: Record<string, SqlTool> = {
  "database-backup-command-generator": fromSqlForm(
    (opts) => {
      const dialect = getDialect(opts);
      const host = opts.str("host", "db.internal") ?? "db.internal";
      const port = opts.int("port", dialect === "mysql" || dialect === "mariadb" ? 3306 : dialect === "sqlserver" ? 1433 : 5432, 1, 65535);
      const user = opts.str("username", "backup_user") ?? "backup_user";
      const db = opts.str("database", "app_db") ?? "app_db";
      const outFile = opts.str("outputFile", `${db}_backup.dump`) ?? "backup.dump";

      let cmd: string;
      if (dialect === "postgresql") {
        cmd = `pg_dump -h ${shellQuote(host)} -p ${port} -U ${shellQuote(user)} -d ${shellQuote(db)} -Fc --no-owner --no-acl -f ${shellQuote(outFile)}`;
      } else if (dialect === "mysql" || dialect === "mariadb") {
        const bin = dialect === "mariadb" ? "mariadb-dump" : "mysqldump";
        cmd = `${bin} -h ${shellQuote(host)} -P ${port} -u ${shellQuote(user)} -p --single-transaction --routines --triggers ${shellQuote(db)} > ${shellQuote(outFile)}`;
      } else if (dialect === "sqlite") {
        cmd = `sqlite3 ${shellQuote(db)} ".backup ${outFile.replace(/["\\]/g, "")}"`;
      } else if (dialect === "sqlserver") {
        cmd = `sqlcmd -S ${shellQuote(`${host},${port}`)} -U ${shellQuote(user)} -Q ${shellQuote(`BACKUP DATABASE [${db.replace(/\]/g, "]]")}] TO DISK = N'${outFile.replace(/'/g, "''")}' WITH COMPRESSION, CHECKSUM`)}`;
      } else {
        cmd = `expdp ${shellQuote(`${user}@${host}:${port}/${db}`)} directory=DATA_PUMP_DIR dumpfile=${shellQuote(outFile)} full=Y`;
      }
      return new TextOut(
        `# Supply password via PGPASSWORD / ~/.pgpass / MYSQL_PWD / env — never inline on CLI.\n${cmd}\n`,
        "backup.sh",
        "text/x-shellscript",
        { dialect },
      );
    },
    [
      dialectOpt(),
      { name: "host", type: "text", default: "db.internal" },
      { name: "port", type: "number", default: 5432, min: 1, max: 65535 },
      { name: "username", type: "text", default: "backup_user" },
      { name: "database", type: "text", default: "app_db", required: true },
      { name: "outputFile", type: "text", default: "app_db_backup.dump" },
    ],
  ),

  "database-restore-command-generator": fromSqlForm(
    (opts) => {
      const dialect = getDialect(opts);
      const host = opts.str("host", "db.internal") ?? "db.internal";
      const port = opts.int("port", dialect === "mysql" || dialect === "mariadb" ? 3306 : 5432, 1, 65535);
      const user = opts.str("username", "restore_user") ?? "restore_user";
      const db = opts.str("database", "app_db_restore") ?? "app_db_restore";
      const inFile = opts.str("backupFile", "app_db_backup.dump") ?? "app_db_backup.dump";
      const cleanFirst = opts.bool("cleanBeforeRestore", false);
      const warn = cleanFirst ? destructiveHeader("CLEAN RESTORE (OVERWRITES OBJECTS)", db) : "";

      let cmd: string;
      if (dialect === "postgresql") {
        cmd = `pg_restore -h ${shellQuote(host)} -p ${port} -U ${shellQuote(user)} -d ${shellQuote(db)} ${cleanFirst ? "--clean --if-exists " : ""}--no-owner --single-transaction ${shellQuote(inFile)}`;
      } else if (dialect === "mysql" || dialect === "mariadb") {
        const bin = dialect === "mariadb" ? "mariadb" : "mysql";
        cmd = `${bin} -h ${shellQuote(host)} -P ${port} -u ${shellQuote(user)} -p ${shellQuote(db)} < ${shellQuote(inFile)}`;
      } else if (dialect === "sqlite") {
        cmd = `sqlite3 ${shellQuote(db)} ".restore ${inFile.replace(/["\\]/g, "")}"`;
      } else if (dialect === "sqlserver") {
        cmd = `sqlcmd -S ${shellQuote(`${host},${port}`)} -U ${shellQuote(user)} -Q ${shellQuote(`RESTORE DATABASE [${db.replace(/\]/g, "]]")}] FROM DISK = N'${inFile.replace(/'/g, "''")}' WITH RECOVERY`)}`;
      } else {
        cmd = `impdp ${shellQuote(`${user}@${host}:${port}/${db}`)} directory=DATA_PUMP_DIR dumpfile=${shellQuote(inFile)}`;
      }
      return new TextOut(`${warn}${cmd}\n`, "restore.sh", "text/x-shellscript", { dialect, cleanFirst });
    },
    [
      dialectOpt(),
      { name: "host", type: "text", default: "db.internal" },
      { name: "port", type: "number", default: 5432, min: 1, max: 65535 },
      { name: "username", type: "text", default: "restore_user" },
      { name: "database", type: "text", default: "app_db_restore", required: true },
      { name: "backupFile", type: "text", default: "app_db_backup.dump", required: true },
      { name: "cleanBeforeRestore", type: "boolean", default: false },
    ],
  ),

  "database-export-command-generator": fromSqlForm(
    (opts) => {
      const dialect = getDialect(opts);
      const table = opts.str("tableName", "orders") ?? "orders";
      const file = opts.str("outputFile", "orders.csv") ?? "orders.csv";
      const db = opts.str("database", "app_db") ?? "app_db";
      let cmd: string;
      if (dialect === "postgresql") {
        cmd = `psql -d ${shellQuote(db)} -c ${shellQuote(`\\copy ${quoteQualified(table, dialect)} TO '${file.replace(/'/g, "''")}' WITH (FORMAT csv, HEADER true)`)}`;
      } else if (dialect === "mysql" || dialect === "mariadb") {
        cmd = `mysql -D ${shellQuote(db)} -e ${shellQuote(`SELECT * FROM ${quoteQualified(table, dialect)}`)} --batch > ${shellQuote(file)}`;
      } else if (dialect === "sqlite") {
        cmd = `sqlite3 -header -csv ${shellQuote(db)} ${shellQuote(`SELECT * FROM ${quoteQualified(table, dialect)};`)} > ${shellQuote(file)}`;
      } else {
        cmd = `bcp ${shellQuote(`${db}.dbo.${table}`)} out ${shellQuote(file)} -c -t, -T`;
      }
      return new TextOut(`${cmd}\n`, "export.sh", "text/x-shellscript", { dialect, table });
    },
    [
      dialectOpt(),
      { name: "database", type: "text", default: "app_db", required: true },
      { name: "tableName", type: "text", default: "orders", required: true },
      { name: "outputFile", type: "text", default: "orders.csv", required: true },
    ],
  ),

  "database-import-command-generator": fromSqlForm(
    (opts) => {
      const dialect = getDialect(opts);
      const table = opts.str("tableName", "orders") ?? "orders";
      const file = opts.str("inputFile", "orders.csv") ?? "orders.csv";
      const db = opts.str("database", "app_db") ?? "app_db";
      let cmd: string;
      if (dialect === "postgresql") {
        cmd = `psql -d ${shellQuote(db)} -c ${shellQuote(`\\copy ${quoteQualified(table, dialect)} FROM '${file.replace(/'/g, "''")}' WITH (FORMAT csv, HEADER true)`)}`;
      } else if (dialect === "mysql" || dialect === "mariadb") {
        cmd = `mysql --local-infile=1 -D ${shellQuote(db)} -e ${shellQuote(`LOAD DATA LOCAL INFILE '${file.replace(/'/g, "''")}' INTO TABLE ${quoteQualified(table, dialect)} FIELDS TERMINATED BY ',' OPTIONALLY ENCLOSED BY '"' IGNORE 1 LINES;`)}`;
      } else if (dialect === "sqlite") {
        cmd = `sqlite3 ${shellQuote(db)} ".mode csv" ".import --skip 1 ${file.replace(/["\\]/g, "")} ${table.replace(/[^A-Za-z0-9_]/g, "")}"`;
      } else {
        cmd = `bcp ${shellQuote(`${db}.dbo.${table}`)} in ${shellQuote(file)} -c -t, -F 2 -T`;
      }
      return new TextOut(`${cmd}\n`, "import.sh", "text/x-shellscript", { dialect, table });
    },
    [
      dialectOpt(),
      { name: "database", type: "text", default: "app_db", required: true },
      { name: "tableName", type: "text", default: "orders", required: true },
      { name: "inputFile", type: "text", default: "orders.csv", required: true },
    ],
  ),

  "database-connection-string-generator": fromSqlForm(
    (opts) => {
      const dialect = getDialect(opts);
      const host = (opts.str("host", "db.example.internal") ?? "db.example.internal").trim();
      const port = opts.int(
        "port",
        dialect === "mysql" || dialect === "mariadb" ? 3306 : dialect === "sqlserver" ? 1433 : dialect === "oracle" ? 1521 : 5432,
        1,
        65535,
      );
      const db = (opts.str("database", "app_db") ?? "app_db").trim();
      const user = (opts.str("username", "app_user") ?? "app_user").trim();
      const sslMode = opts.choice("sslMode", ["require", "verify-full", "prefer", "disable"] as const, "verify-full");
      const encUser = encodeURIComponent(user);
      const encDb = encodeURIComponent(db);

      const results: Record<string, string> = {};
      if (dialect === "postgresql") {
        results.uri = `postgresql://${encUser}:<PASSWORD>@${host}:${port}/${encDb}?sslmode=${sslMode}`;
        results.jdbc = `jdbc:postgresql://${host}:${port}/${encDb}?user=${encUser}&password=<PASSWORD>&sslmode=${sslMode}`;
      } else if (dialect === "mysql" || dialect === "mariadb") {
        const scheme = dialect === "mariadb" ? "mariadb" : "mysql";
        results.uri = `${scheme}://${encUser}:<PASSWORD>@${host}:${port}/${encDb}?ssl-mode=${sslMode.toUpperCase()}`;
        results.jdbc = `jdbc:${scheme}://${host}:${port}/${encDb}?user=${encUser}&password=<PASSWORD>&sslMode=${sslMode === "verify-full" ? "VERIFY_IDENTITY" : "REQUIRED"}`;
      } else if (dialect === "sqlserver") {
        results.adoNet = `Server=${host},${port};Database=${db};User Id=${user};Password=<PASSWORD>;Encrypt=True;TrustServerCertificate=${sslMode === "disable" ? "True" : "False"};`;
        results.jdbc = `jdbc:sqlserver://${host}:${port};databaseName=${db};user=${user};password=<PASSWORD>;encrypt=true;trustServerCertificate=false;`;
      } else if (dialect === "oracle") {
        results.jdbc = `jdbc:oracle:thin:${encUser}/<PASSWORD>@//${host}:${port}/${encDb}`;
      } else {
        results.uri = `sqlite:///${db}.db`;
        results.jdbc = `jdbc:sqlite:${db}.db`;
      }
      return {
        dialect,
        securityNotice: "Passwords use <PASSWORD> placeholder. Connection strings are never stored in browser history or share links.",
        ...results,
      };
    },
    [
      dialectOpt(),
      { name: "host", type: "text", default: "db.example.internal", required: true },
      { name: "port", type: "number", default: 5432, min: 1, max: 65535 },
      { name: "database", type: "text", default: "app_db", required: true },
      { name: "username", type: "text", default: "app_user" },
      {
        name: "sslMode",
        type: "select",
        default: "verify-full",
        options: [{ value: "verify-full" }, { value: "require" }, { value: "prefer" }, { value: "disable" }],
      },
    ],
  ),

  "database-ssl-connection-generator": fromSqlForm(
    (opts) => {
      const dialect = getDialect(opts);
      const host = opts.str("host", "db.example.internal") ?? "db.example.internal";
      const port = opts.int("port", dialect === "mysql" || dialect === "mariadb" ? 3306 : 5432, 1, 65535);
      const db = opts.str("database", "app_db") ?? "app_db";
      const user = opts.str("username", "app_user") ?? "app_user";
      const caPath = opts.str("caCertPath", "/etc/ssl/certs/db-ca.pem") ?? "/etc/ssl/certs/db-ca.pem";

      let out: string;
      if (dialect === "postgresql") {
        out = `psql "host=${host} port=${port} dbname=${db} user=${user} sslmode=verify-full sslrootcert=${caPath}"\n# URI:\npostgresql://${encodeURIComponent(user)}:<PASSWORD>@${host}:${port}/${encodeURIComponent(db)}?sslmode=verify-full&sslrootcert=${encodeURIComponent(caPath)}`;
      } else if (dialect === "mysql" || dialect === "mariadb") {
        out = `mysql -h ${shellQuote(host)} -P ${port} -u ${shellQuote(user)} -p --ssl-mode=VERIFY_IDENTITY --ssl-ca=${shellQuote(caPath)} ${shellQuote(db)}`;
      } else if (dialect === "sqlserver") {
        out = `Server=${host},${port};Database=${db};User Id=${user};Password=<PASSWORD>;Encrypt=Strict;HostNameInCertificate=${host};`;
      } else {
        out = `jdbc:oracle:thin:@(DESCRIPTION=(ADDRESS=(PROTOCOL=TCPS)(HOST=${host})(PORT=2484))(CONNECT_DATA=(SERVICE_NAME=${db})))`;
      }
      return new TextOut(`${out}\n`, "ssl-connection.txt", "text/plain", { dialect });
    },
    [
      dialectOpt(),
      { name: "host", type: "text", default: "db.example.internal", required: true },
      { name: "port", type: "number", default: 5432, min: 1, max: 65535 },
      { name: "database", type: "text", default: "app_db", required: true },
      { name: "username", type: "text", default: "app_user" },
      { name: "caCertPath", type: "text", default: "/etc/ssl/certs/db-ca.pem" },
    ],
  ),

  "database-health-check-query-generator": fromSqlForm(
    (opts) => {
      const dialect = getDialect(opts);
      const queries: Record<string, string> = {
        postgresql:
          "SELECT 1 AS ok, current_database() AS db, version() AS engine_version, pg_is_in_recovery() AS is_replica, now() - pg_postmaster_start_time() AS uptime;",
        mysql: "SELECT 1 AS ok, DATABASE() AS db, VERSION() AS engine_version, @@read_only AS is_read_only;",
        mariadb: "SELECT 1 AS ok, DATABASE() AS db, VERSION() AS engine_version, @@read_only AS is_read_only;",
        oracle: "SELECT 1 AS ok, sys_context('USERENV', 'DB_NAME') AS db, banner AS engine_version FROM v$version WHERE ROWNUM = 1;",
        sqlserver: "SELECT 1 AS ok, DB_NAME() AS db, @@VERSION AS engine_version, SERVERPROPERTY('IsHadrEnabled') AS hadr_enabled;",
        sqlite: "SELECT 1 AS ok, sqlite_version() AS engine_version;",
        standard: "SELECT 1 AS ok, CURRENT_TIMESTAMP AS checked_at;",
      };
      return sqlText(queries[dialect], "health-check.sql", { dialect });
    },
    [dialectOpt()],
  ),

  "database-session-monitoring-query-generator": fromSqlForm(
    (opts) => {
      const dialect = getDialect(opts);
      const minSeconds = opts.int("minRunningSeconds", 5, 0, 86400);
      const queries: Record<string, string> = {
        postgresql: `SELECT pid, usename, application_name, state, statement_timestamp() - query_start AS duration, wait_event_type, wait_event, LEFT(query, 200) AS query\nFROM pg_stat_activity\nWHERE state <> 'idle' AND statement_timestamp() - query_start >= INTERVAL '${minSeconds} seconds'\nORDER BY duration DESC;`,
        mysql: `SELECT id, user, host, db, command, time AS duration_sec, state, LEFT(info, 200) AS query\nFROM information_schema.processlist\nWHERE command <> 'Sleep' AND time >= ${minSeconds}\nORDER BY time DESC;`,
        mariadb: `SELECT id, user, host, db, command, time AS duration_sec, state, LEFT(info, 200) AS query\nFROM information_schema.processlist\nWHERE command <> 'Sleep' AND time >= ${minSeconds}\nORDER BY time DESC;`,
        oracle: `SELECT sid, serial#, username, status, last_call_et AS duration_sec, event\nFROM v$session\nWHERE type = 'USER' AND status = 'ACTIVE' AND last_call_et >= ${minSeconds}\nORDER BY last_call_et DESC;`,
        sqlserver: `SELECT r.session_id, s.login_name, r.status, r.total_elapsed_time / 1000 AS duration_sec, r.wait_type\nFROM sys.dm_exec_requests r\nJOIN sys.dm_exec_sessions s ON s.session_id = r.session_id\nWHERE r.total_elapsed_time >= ${minSeconds * 1000}\nORDER BY r.total_elapsed_time DESC;`,
        sqlite: `-- SQLite is embedded (in-process) and does not maintain a multi-client session table.`,
        standard: `-- Inspect engine-specific session views (e.g. pg_stat_activity, information_schema.processlist).`,
      };
      return sqlText(queries[dialect], "session-monitoring.sql", { dialect, minSeconds });
    },
    [dialectOpt(), { name: "minRunningSeconds", type: "number", default: 5, min: 0, max: 86400 }],
  ),

  "database-connection-monitoring-query-generator": fromSqlForm(
    (opts) => {
      const dialect = getDialect(opts);
      const queries: Record<string, string> = {
        postgresql:
          "SELECT datname, usename, state, COUNT(*) AS connections,\n  (SELECT setting::int FROM pg_settings WHERE name = 'max_connections') AS max_connections\nFROM pg_stat_activity\nGROUP BY datname, usename, state\nORDER BY connections DESC;",
        mysql:
          "SELECT user, SUBSTRING_INDEX(host, ':', 1) AS client_host, COUNT(*) AS connections\nFROM information_schema.processlist\nGROUP BY user, client_host\nORDER BY connections DESC;",
        mariadb:
          "SELECT user, SUBSTRING_INDEX(host, ':', 1) AS client_host, COUNT(*) AS connections\nFROM information_schema.processlist\nGROUP BY user, client_host\nORDER BY connections DESC;",
        oracle:
          "SELECT username, status, COUNT(*) AS sessions FROM v$session WHERE type = 'USER' GROUP BY username, status ORDER BY sessions DESC;",
        sqlserver:
          "SELECT login_name, status, COUNT(*) AS connections FROM sys.dm_exec_sessions WHERE is_user_process = 1 GROUP BY login_name, status ORDER BY connections DESC;",
        sqlite: "-- SQLite operates directly on local files without a network connection pool.",
        standard: "-- Query your engine's active session catalog view.",
      };
      return sqlText(queries[dialect], "connection-monitoring.sql", { dialect });
    },
    [dialectOpt()],
  ),

  "database-lock-monitoring-query-generator": fromSqlForm(
    (opts) => {
      const dialect = getDialect(opts);
      const queries: Record<string, string> = {
        postgresql:
          "SELECT blocked.pid AS blocked_pid, blocked.usename AS blocked_user, blocking.pid AS blocking_pid,\n  now() - blocked.query_start AS wait_duration, LEFT(blocked.query, 150) AS blocked_query\nFROM pg_stat_activity blocked\nJOIN LATERAL unnest(pg_blocking_pids(blocked.pid)) AS blocker_pid ON TRUE\nJOIN pg_stat_activity blocking ON blocking.pid = blocker_pid\nORDER BY wait_duration DESC;",
        mysql:
          "SELECT r.trx_id AS waiting_trx_id, r.trx_mysql_thread_id AS waiting_thread, b.trx_id AS blocking_trx_id,\n  b.trx_mysql_thread_id AS blocking_thread, LEFT(r.trx_query, 150) AS waiting_query\nFROM performance_schema.data_lock_waits w\nJOIN information_schema.innodb_trx b ON b.trx_id = w.blocking_engine_transaction_id\nJOIN information_schema.innodb_trx r ON r.trx_id = w.requesting_engine_transaction_id;",
        mariadb: "SHOW ENGINE INNODB STATUS;",
        oracle:
          "SELECT blocking_session, sid AS blocked_session, wait_class, seconds_in_wait FROM v$session WHERE blocking_session IS NOT NULL ORDER BY seconds_in_wait DESC;",
        sqlserver:
          "SELECT r.session_id AS blocked_session, r.blocking_session_id, r.wait_type, r.wait_time AS wait_ms\nFROM sys.dm_exec_requests r WHERE r.blocking_session_id > 0 ORDER BY r.wait_time DESC;",
        sqlite: "-- SQLite uses database-level file locking (WAL allows concurrent readers with one writer).",
        standard: "-- Query engine lock views (pg_locks, performance_schema.data_lock_waits, sys.dm_tran_locks).",
      };
      return sqlText(queries[dialect], "lock-monitoring.sql", { dialect });
    },
    [dialectOpt()],
  ),

  "database-replication-monitoring-query-generator": fromSqlForm(
    (opts) => {
      const dialect = getDialect(opts);
      const queries: Record<string, string> = {
        postgresql:
          "SELECT client_addr, application_name, state, sync_state,\n  pg_wal_lsn_diff(pg_current_wal_lsn(), replay_lsn) AS replay_lag_bytes,\n  replay_lag\nFROM pg_stat_replication;",
        mysql: "SHOW REPLICA STATUS;",
        mariadb: "SHOW ALL SLAVES STATUS;",
        oracle: "SELECT name, value, time_computed FROM v$dataguard_stats WHERE name IN ('transport lag', 'apply lag');",
        sqlserver:
          "SELECT ag.name AS ag_name, ar.replica_server_name, drs.synchronization_state_desc, drs.log_send_queue_size, drs.redo_queue_size\nFROM sys.dm_hadr_database_replica_states drs\nJOIN sys.availability_replicas ar ON ar.replica_id = drs.replica_id\nJOIN sys.availability_groups ag ON ag.group_id = ar.group_id;",
        sqlite: "-- SQLite does not have built-in streaming replication; see Litestream or rqlite for external replication.",
        standard: "-- Check engine-specific replication catalog views.",
      };
      return sqlText(queries[dialect], "replication-monitoring.sql", { dialect });
    },
    [dialectOpt()],
  ),

  "database-table-size-query-generator": fromSqlForm(
    (opts) => {
      const dialect = getDialect(opts);
      const limit = opts.int("topN", 20, 1, 200);
      const queries: Record<string, string> = {
        postgresql: `SELECT schemaname, relname AS table_name,\n  pg_size_pretty(pg_total_relation_size(relid)) AS total_size,\n  pg_size_pretty(pg_relation_size(relid)) AS table_size,\n  pg_size_pretty(pg_indexes_size(relid)) AS index_size\nFROM pg_catalog.pg_statio_user_tables\nORDER BY pg_total_relation_size(relid) DESC\nLIMIT ${limit};`,
        mysql: `SELECT table_schema, table_name,\n  ROUND((data_length + index_length) / 1024 / 1024, 2) AS total_mb,\n  ROUND(data_length / 1024 / 1024, 2) AS data_mb,\n  ROUND(index_length / 1024 / 1024, 2) AS index_mb\nFROM information_schema.tables\nWHERE table_schema NOT IN ('mysql', 'information_schema', 'performance_schema', 'sys')\nORDER BY (data_length + index_length) DESC\nLIMIT ${limit};`,
        mariadb: `SELECT table_schema, table_name,\n  ROUND((data_length + index_length) / 1024 / 1024, 2) AS total_mb\nFROM information_schema.tables\nWHERE table_schema NOT IN ('mysql', 'information_schema', 'performance_schema')\nORDER BY (data_length + index_length) DESC\nLIMIT ${limit};`,
        oracle: `SELECT owner, segment_name AS table_name, ROUND(SUM(bytes) / 1024 / 1024, 2) AS size_mb\nFROM dba_segments WHERE segment_type = 'TABLE'\nGROUP BY owner, segment_name ORDER BY size_mb DESC FETCH FIRST ${limit} ROWS ONLY;`,
        sqlserver: `SELECT TOP (${limit}) s.name AS schema_name, t.name AS table_name,\n  SUM(a.total_pages) * 8 / 1024 AS total_mb\nFROM sys.tables t\nJOIN sys.schemas s ON s.schema_id = t.schema_id\nJOIN sys.indexes i ON t.object_id = i.object_id\nJOIN sys.partitions p ON i.object_id = p.object_id AND i.index_id = p.index_id\nJOIN sys.allocation_units a ON p.partition_id = a.container_id\nGROUP BY s.name, t.name ORDER BY total_mb DESC;`,
        sqlite: `SELECT name AS table_name, SUM(pgsize) AS bytes FROM dbstat GROUP BY name ORDER BY bytes DESC LIMIT ${limit};`,
        standard: `-- Use engine-specific system views to inspect table sizes.`,
      };
      return sqlText(queries[dialect], "table-sizes.sql", { dialect, limit });
    },
    [dialectOpt(), { name: "topN", type: "number", default: 20, min: 1, max: 200 }],
  ),

  "database-index-size-query-generator": fromSqlForm(
    (opts) => {
      const dialect = getDialect(opts);
      const queries: Record<string, string> = {
        postgresql:
          "SELECT schemaname, relname AS table_name, indexrelname AS index_name,\n  pg_size_pretty(pg_relation_size(indexrelid)) AS index_size, idx_scan\nFROM pg_stat_user_indexes\nORDER BY pg_relation_size(indexrelid) DESC LIMIT 25;",
        mysql:
          "SELECT database_name, table_name, index_name, ROUND(stat_value * @@innodb_page_size / 1024 / 1024, 2) AS size_mb\nFROM mysql.innodb_index_stats WHERE stat_name = 'size'\nORDER BY stat_value DESC LIMIT 25;",
        mariadb:
          "SELECT table_schema, table_name, ROUND(index_length / 1024 / 1024, 2) AS index_mb FROM information_schema.tables ORDER BY index_length DESC LIMIT 25;",
        oracle:
          "SELECT owner, segment_name AS index_name, ROUND(SUM(bytes) / 1024 / 1024, 2) AS size_mb FROM dba_segments WHERE segment_type = 'INDEX' GROUP BY owner, segment_name ORDER BY size_mb DESC FETCH FIRST 25 ROWS ONLY;",
        sqlserver:
          "SELECT TOP (25) OBJECT_NAME(i.object_id) AS table_name, i.name AS index_name, SUM(s.used_page_count) * 8 / 1024 AS size_mb\nFROM sys.dm_db_partition_stats s JOIN sys.indexes i ON s.object_id = i.object_id AND s.index_id = i.index_id\nWHERE i.index_id > 0 GROUP BY i.object_id, i.name ORDER BY size_mb DESC;",
        sqlite:
          "SELECT name, SUM(pgsize) AS bytes FROM dbstat WHERE name IN (SELECT name FROM sqlite_master WHERE type = 'index') GROUP BY name ORDER BY bytes DESC;",
        standard: "-- Inspect engine-specific index size catalog views.",
      };
      return sqlText(queries[dialect], "index-sizes.sql", { dialect });
    },
    [dialectOpt()],
  ),

  "database-storage-usage-query-generator": fromSqlForm(
    (opts) => {
      const dialect = getDialect(opts);
      const queries: Record<string, string> = {
        postgresql:
          "SELECT datname AS database_name, pg_size_pretty(pg_database_size(datname)) AS size FROM pg_database ORDER BY pg_database_size(datname) DESC;",
        mysql:
          "SELECT table_schema AS database_name, ROUND(SUM(data_length + index_length) / 1024 / 1024, 2) AS total_mb FROM information_schema.tables GROUP BY table_schema ORDER BY total_mb DESC;",
        mariadb:
          "SELECT table_schema AS database_name, ROUND(SUM(data_length + index_length) / 1024 / 1024, 2) AS total_mb FROM information_schema.tables GROUP BY table_schema ORDER BY total_mb DESC;",
        oracle:
          "SELECT tablespace_name, ROUND(SUM(bytes) / 1024 / 1024, 2) AS allocated_mb FROM dba_data_files GROUP BY tablespace_name ORDER BY allocated_mb DESC;",
        sqlserver:
          "SELECT name AS file_name, type_desc, size * 8 / 1024 AS size_mb, FILEPROPERTY(name, 'SpaceUsed') * 8 / 1024 AS used_mb FROM sys.database_files;",
        sqlite: "SELECT (SELECT page_count FROM pragma_page_count) * (SELECT page_size FROM pragma_page_size) AS db_bytes;",
        standard: "-- Inspect storage usage via engine system views.",
      };
      return sqlText(queries[dialect], "storage-usage.sql", { dialect });
    },
    [dialectOpt()],
  ),

  "database-maintenance-query-generator": fromSqlForm(
    (opts) => {
      const dialect = getDialect(opts);
      const table = opts.str("tableName", "orders") ?? "orders";
      const qT = quoteQualified(table, dialect);
      const queries: Record<string, string> = {
        postgresql: `VACUUM (VERBOSE, ANALYZE) ${qT};\n-- Check bloat / dead tuples:\nSELECT relname, n_live_tup, n_dead_tup, last_autovacuum, last_autoanalyze FROM pg_stat_user_tables WHERE relname = '${table.replace(/'/g, "''")}';`,
        mysql: `ANALYZE TABLE ${qT};\nCHECK TABLE ${qT};\n-- OPTIMIZE TABLE ${qT}; -- rebuilds table; schedule during maintenance window`,
        mariadb: `ANALYZE TABLE ${qT};\nCHECK TABLE ${qT};`,
        oracle: `EXEC DBMS_STATS.GATHER_TABLE_STATS(ownname => USER, tabname => '${table.toUpperCase().replace(/'/g, "''")}', cascade => TRUE);`,
        sqlserver: `UPDATE STATISTICS ${qT} WITH FULLSCAN;\nDBCC CHECKTABLE (${quoteIdent(table, dialect)});`,
        sqlite: `PRAGMA integrity_check;\nANALYZE ${qT};\nPRAGMA optimize;`,
        standard: `ANALYZE ${qT};`,
      };
      return sqlText(queries[dialect], "maintenance.sql", { dialect, table });
    },
    [dialectOpt(), { name: "tableName", type: "text", default: "orders", required: true }],
  ),

  "database-vacuum-command-generator": fromSqlForm(
    (opts) => {
      const dialect = getDialect(opts);
      const table = opts.str("tableName", "orders") ?? "orders";
      const analyze = opts.bool("analyze", true);
      const full = opts.bool("fullLocking", false);
      const qT = quoteQualified(table, dialect);
      const warn = full ? destructiveHeader("VACUUM FULL (ACCESS EXCLUSIVE LOCK)", table) : "";
      let sql: string;
      if (dialect === "postgresql") {
        const flags = [full ? "FULL" : "", analyze ? "ANALYZE" : "", "VERBOSE"].filter(Boolean).join(", ");
        sql = `${warn}VACUUM (${flags}) ${qT};`;
      } else if (dialect === "sqlite") {
        sql = `${warn}VACUUM;`;
      } else {
        sql = `-- ${DIALECT_SPECS[dialect].label} does not use VACUUM; use OPTIMIZE TABLE (MySQL) or ALTER INDEX REORGANIZE (SQL Server).`;
      }
      return sqlText(sql, "vacuum.sql", { dialect, table, full });
    },
    [
      dialectOpt(),
      { name: "tableName", type: "text", default: "orders", required: true },
      { name: "analyze", type: "boolean", default: true },
      { name: "fullLocking", type: "boolean", default: false },
    ],
  ),

  "database-analyze-command-generator": fromSqlForm(
    (opts) => {
      const dialect = getDialect(opts);
      const table = opts.str("tableName", "orders") ?? "orders";
      const qT = quoteQualified(table, dialect);
      const sql =
        dialect === "postgresql"
          ? `ANALYZE VERBOSE ${qT};`
          : dialect === "mysql" || dialect === "mariadb"
            ? `ANALYZE TABLE ${qT};`
            : dialect === "sqlserver"
              ? `UPDATE STATISTICS ${qT};`
              : dialect === "oracle"
                ? `EXEC DBMS_STATS.GATHER_TABLE_STATS(USER, '${table.toUpperCase().replace(/'/g, "''")}');`
                : `ANALYZE ${qT};`;
      return sqlText(sql, "analyze.sql", { dialect, table });
    },
    [dialectOpt(), { name: "tableName", type: "text", default: "orders", required: true }],
  ),

  "database-reindex-command-generator": fromSqlForm(
    (opts) => {
      const dialect = getDialect(opts);
      const target = opts.str("targetName", "orders") ?? "orders";
      const concurrently = opts.bool("concurrently", true);
      const qT = quoteQualified(target, dialect);
      const sql =
        dialect === "postgresql"
          ? `REINDEX TABLE ${concurrently ? "CONCURRENTLY " : ""}${qT};`
          : dialect === "sqlserver"
            ? `ALTER INDEX ALL ON ${qT} REBUILD WITH (ONLINE = ${concurrently ? "ON" : "OFF"});`
            : dialect === "oracle"
              ? `ALTER INDEX ${qT} REBUILD${concurrently ? " ONLINE" : ""};`
              : dialect === "sqlite"
                ? `REINDEX ${qT};`
                : `ALTER TABLE ${qT} ENGINE=InnoDB, ALGORITHM=INPLACE, LOCK=NONE;`;
      return sqlText(sql, "reindex.sql", { dialect, target, concurrently });
    },
    [
      dialectOpt(),
      { name: "targetName", type: "text", default: "orders", required: true },
      { name: "concurrently", type: "boolean", default: true },
    ],
  ),

  "database-connection-pool-configuration-generator": fromSqlForm(
    (opts) => {
      const poolType = opts.choice("poolLibrary", ["hikaricp", "node-pg", "sqlalchemy"] as const, "hikaricp");
      const maxPoolSize = opts.int("maxPoolSize", 16, 1, 500);
      const minIdle = opts.int("minIdle", 4, 0, 200);
      const connTimeoutMs = opts.int("connectionTimeoutMs", 5000, 500, 60000);
      const maxLifetimeMs = opts.int("maxLifetimeMs", 1800000, 60000, 7200000);

      let out: string;
      if (poolType === "hikaricp") {
        out = [
          "spring:",
          "  datasource:",
          "    hikari:",
          `      maximum-pool-size: ${maxPoolSize}`,
          `      minimum-idle: ${minIdle}`,
          `      connection-timeout: ${connTimeoutMs}`,
          `      max-lifetime: ${maxLifetimeMs}`,
          "      idle-timeout: 600000",
          "      leak-detection-threshold: 15000",
        ].join("\n");
      } else if (poolType === "node-pg") {
        out = JSON.stringify(
          {
            max: maxPoolSize,
            min: minIdle,
            connectionTimeoutMillis: connTimeoutMs,
            idleTimeoutMillis: 30000,
            statement_timeout: 15000,
          },
          null,
          2,
        );
      } else {
        out = [
          "engine = create_engine(",
          '    os.environ["DATABASE_URL"],',
          `    pool_size=${minIdle},`,
          `    max_overflow=${Math.max(0, maxPoolSize - minIdle)},`,
          `    pool_timeout=${Math.ceil(connTimeoutMs / 1000)},`,
          `    pool_recycle=${Math.ceil(maxLifetimeMs / 1000)},`,
          "    pool_pre_ping=True,",
          ")",
        ].join("\n");
      }
      return new TextOut(`${out}\n`, `pool-${poolType}.txt`, "text/plain", { poolType, maxPoolSize });
    },
    [
      {
        name: "poolLibrary",
        type: "select",
        default: "hikaricp",
        options: [{ value: "hikaricp" }, { value: "node-pg" }, { value: "sqlalchemy" }],
      },
      { name: "maxPoolSize", type: "number", default: 16, min: 1, max: 500 },
      { name: "minIdle", type: "number", default: 4, min: 0, max: 200 },
      { name: "connectionTimeoutMs", type: "number", default: 5000, min: 500, max: 60000 },
      { name: "maxLifetimeMs", type: "number", default: 1800000, min: 60000, max: 7200000 },
    ],
  ),

  "pgbouncer-configuration-generator": fromSqlForm(
    (opts) => {
      const dbName = (opts.str("databaseName", "app_db") ?? "app_db").replace(/[\r\n=]/g, "");
      const dbHost = (opts.str("dbHost", "127.0.0.1") ?? "127.0.0.1").replace(/[\r\n=]/g, "");
      const dbPort = opts.int("dbPort", 5432, 1, 65535);
      const poolMode = opts.choice("poolMode", ["transaction", "session", "statement"] as const, "transaction");
      const maxClientConn = opts.int("maxClientConn", 500, 10, 50000);
      const defaultPoolSize = opts.int("defaultPoolSize", 25, 1, 500);

      const ini = [
        "[databases]",
        `${dbName} = host=${dbHost} port=${dbPort} dbname=${dbName}`,
        "",
        "[pgbouncer]",
        "listen_addr = 127.0.0.1",
        "listen_port = 6432",
        "auth_type = scram-sha-256",
        "auth_file = /etc/pgbouncer/userlist.txt",
        `pool_mode = ${poolMode}`,
        `max_client_conn = ${maxClientConn}`,
        `default_pool_size = ${defaultPoolSize}`,
        "min_pool_size = 5",
        "reserve_pool_size = 5",
        "server_reset_query = DISCARD ALL",
        "server_tls_sslmode = verify-full",
        "client_tls_sslmode = require",
        "ignore_startup_parameters = extra_float_digits",
      ].join("\n");
      return new TextOut(`${ini}\n`, "pgbouncer.ini", "text/plain", { poolMode, defaultPoolSize });
    },
    [
      { name: "databaseName", type: "text", default: "app_db", required: true },
      { name: "dbHost", type: "text", default: "127.0.0.1" },
      { name: "dbPort", type: "number", default: 5432, min: 1, max: 65535 },
      {
        name: "poolMode",
        type: "select",
        default: "transaction",
        options: [{ value: "transaction" }, { value: "session" }, { value: "statement" }],
      },
      { name: "maxClientConn", type: "number", default: 500, min: 10, max: 50000 },
      { name: "defaultPoolSize", type: "number", default: 25, min: 1, max: 500 },
    ],
  ),

  "postgresql-replication-configuration-generator": fromSqlForm(
    (opts) => {
      const replUser = (opts.str("replicationUser", "replicator") ?? "replicator").replace(/[^A-Za-z0-9_]/g, "");
      const slotName = (opts.str("slotName", "replica_slot_1") ?? "replica_slot_1").replace(/[^A-Za-z0-9_]/g, "");
      const standbySubnet = (opts.str("standbySubnet", "10.0.2.0/24") ?? "10.0.2.0/24").replace(/[\r\n]/g, "");
      const synchronous = opts.bool("synchronousCommit", false);

      const conf = [
        "# === Primary: postgresql.conf ===",
        "wal_level = replica",
        "max_wal_senders = 10",
        "max_replication_slots = 10",
        "wal_keep_size = 1024MB",
        "hot_standby = on",
        synchronous ? "synchronous_commit = on\nsynchronous_standby_names = 'FIRST 1 (replica1)'" : "synchronous_commit = local",
        "",
        "# === Primary: pg_hba.conf ===",
        `hostssl replication ${replUser} ${standbySubnet} scram-sha-256`,
        "",
        "# === Primary SQL ===",
        `CREATE ROLE ${quoteIdent(replUser, "postgresql")} WITH REPLICATION LOGIN PASSWORD '<STRONG_REPL_PASSWORD>';`,
        `SELECT pg_create_physical_replication_slot('${slotName}');`,
        "",
        "# === Standby bootstrap ===",
        `pg_basebackup -h primary.internal -U ${shellQuote(replUser)} -D /var/lib/postgresql/data -Fp -Xs -P -R -S ${shellQuote(slotName)}`,
      ].join("\n");
      return new TextOut(`${conf}\n`, "pg-replication.conf", "text/plain", { synchronous, slotName });
    },
    [
      { name: "replicationUser", type: "text", default: "replicator", required: true },
      { name: "slotName", type: "text", default: "replica_slot_1" },
      { name: "standbySubnet", type: "text", default: "10.0.2.0/24" },
      { name: "synchronousCommit", type: "boolean", default: false },
    ],
  ),

  "postgresql-hba-configuration-generator": fromSqlForm(
    (opts) => {
      const db = (opts.str("database", "app_db") ?? "app_db").replace(/[\r\n\s]/g, "");
      const user = (opts.str("username", "app_service") ?? "app_service").replace(/[\r\n\s]/g, "");
      const cidr = (opts.str("clientCidr", "10.0.0.0/16") ?? "10.0.0.0/16").replace(/[\r\n\s]/g, "");
      const requireSsl = opts.bool("requireSsl", true);
      const auth = opts.choice("authMethod", ["scram-sha-256", "cert", "reject"] as const, "scram-sha-256");

      const hba = [
        "# TYPE  DATABASE        USER            ADDRESS                 METHOD",
        "local   all             postgres                                peer",
        `${requireSsl ? "hostssl" : "host"}    ${db.padEnd(15)} ${user.padEnd(15)} ${cidr.padEnd(23)} ${auth}`,
        khActive()
          ? "# បដិសេធការតភ្ជាប់ពីចម្ងាយដែលមិនប្រើ TLS ប្រសិនបើតម្រូវឱ្យប្រើ SSL"
          : "# Explicitly reject non-TLS remote traffic if SSL is required",
        ...(requireSsl ? [`hostnossl all           all             0.0.0.0/0               reject`] : []),
      ].join("\n");
      return new TextOut(`${hba}\n`, "pg_hba.conf", "text/plain", { auth, requireSsl });
    },
    [
      { name: "database", type: "text", default: "app_db", required: true },
      { name: "username", type: "text", default: "app_service", required: true },
      { name: "clientCidr", type: "text", default: "10.0.0.0/16", required: true },
      { name: "requireSsl", type: "boolean", default: true },
      {
        name: "authMethod",
        type: "select",
        default: "scram-sha-256",
        options: [{ value: "scram-sha-256" }, { value: "cert" }, { value: "reject" }],
      },
    ],
  ),

  "postgresql-configuration-analyzer": fromSqlText((source) => {
    const params = new Map<string, string>();
    for (const rawLine of source.split(/\r?\n/)) {
      const line = rawLine.replace(/#.*$/, "").trim();
      const m = /^([a-z_]+)\s*=\s*'?([^']+?)'?\s*$/i.exec(line);
      if (m) params.set(m[1].toLowerCase(), m[2].trim());
    }
    const findings: { parameter: string; value: string; severity: "error" | "warning" | "info"; recommendation: string }[] = [];
    if (params.get("password_encryption") === "md5") {
      findings.push({ parameter: "password_encryption", value: "md5", severity: "error", recommendation: "Switch to scram-sha-256." });
    }
    if (params.get("ssl") === "off") {
      findings.push({ parameter: "ssl", value: "off", severity: "error", recommendation: "Enable ssl = on with valid certificates." });
    }
    if (params.get("fsync") === "off") {
      findings.push({
        parameter: "fsync",
        value: "off",
        severity: "error",
        recommendation: "Never disable fsync in production; risks unrecoverable corruption.",
      });
    }
    if (params.get("autovacuum") === "off") {
      findings.push({
        parameter: "autovacuum",
        value: "off",
        severity: "error",
        recommendation: "Keep autovacuum = on to prevent table bloat and transaction ID wraparound.",
      });
    }
    const maxConn = Number(params.get("max_connections") ?? 0);
    if (maxConn > 500) {
      findings.push({
        parameter: "max_connections",
        value: String(maxConn),
        severity: "warning",
        recommendation: "High max_connections increases memory overhead; use PgBouncer instead.",
      });
    }
    return {
      analysisMode: "STATIC CONFIG ANALYSIS",
      parametersParsed: params.size,
      findingCount: findings.length,
      passed: findings.every((f) => f.severity !== "error"),
      findings,
    };
  }),

  "mysql-configuration-analyzer": fromSqlText((source) => {
    const params = new Map<string, string>();
    for (const rawLine of source.split(/\r?\n/)) {
      const line = rawLine.replace(/#.*$/, "").trim();
      const m = /^([a-z0-9_-]+)\s*=\s*(.+)$/i.exec(line);
      if (m) params.set(m[1].toLowerCase().replace(/-/g, "_"), m[2].trim());
    }
    const findings: { parameter: string; value: string; severity: "error" | "warning" | "info"; recommendation: string }[] = [];
    if (params.get("bind_address") === "0.0.0.0") {
      findings.push({
        parameter: "bind_address",
        value: "0.0.0.0",
        severity: "warning",
        recommendation: "Bind to a private interface or enforce strict network firewall rules.",
      });
    }
    if (params.get("local_infile") === "1" || params.get("local_infile")?.toLowerCase() === "on") {
      findings.push({
        parameter: "local_infile",
        value: params.get("local_infile")!,
        severity: "warning",
        recommendation: "Disable local_infile unless explicitly needed to reduce client file-read risk.",
      });
    }
    if (params.get("innodb_flush_log_at_trx_commit") === "0") {
      findings.push({
        parameter: "innodb_flush_log_at_trx_commit",
        value: "0",
        severity: "warning",
        recommendation: "Use 1 for full ACID durability on crash.",
      });
    }
    if (params.get("character_set_server") && params.get("character_set_server") !== "utf8mb4") {
      findings.push({
        parameter: "character_set_server",
        value: params.get("character_set_server")!,
        severity: "warning",
        recommendation: "Use utf8mb4 for full Unicode (Khmer/emoji) support.",
      });
    }
    return {
      analysisMode: "STATIC CONFIG ANALYSIS",
      parametersParsed: params.size,
      findingCount: findings.length,
      passed: findings.every((f) => f.severity !== "error"),
      findings,
    };
  }),

  "database-docker-compose-generator": fromSqlForm(
    (opts) => {
      const engine = opts.choice("engine", ["postgresql", "mysql", "mariadb"] as const, "postgresql");
      const serviceName = (opts.str("serviceName", "db") ?? "db").replace(/[^A-Za-z0-9_-]/g, "") || "db";
      const dbName = (opts.str("databaseName", "app_db") ?? "app_db").replace(/[\r\n]/g, "");
      const port = opts.int("hostPort", engine === "postgresql" ? 5432 : 3306, 1024, 65535);

      let yaml: string;
      if (engine === "postgresql") {
        yaml = [
          "services:",
          `  ${serviceName}:`,
          "    image: postgres:17-alpine",
          "    restart: unless-stopped",
          "    environment:",
          `      POSTGRES_DB: ${JSON.stringify(dbName)}`,
          "      POSTGRES_USER: ${DB_USER:-app_user}",
          "      POSTGRES_PASSWORD: ${DB_PASSWORD:?Set DB_PASSWORD in .env}",
          "    ports:",
          `      - "127.0.0.1:${port}:5432"`,
          "    volumes:",
          `      - ${serviceName}_data:/var/lib/postgresql/data`,
          "    healthcheck:",
          `      test: ["CMD-SHELL", "pg_isready -U \${DB_USER:-app_user} -d ${dbName.replace(/[^A-Za-z0-9_]/g, "")}"]`,
          "      interval: 10s",
          "      timeout: 5s",
          "      retries: 5",
          "",
          "volumes:",
          `  ${serviceName}_data:`,
        ].join("\n");
      } else {
        const image = engine === "mariadb" ? "mariadb:11.4" : "mysql:8.4";
        const prefix = engine === "mariadb" ? "MARIADB" : "MYSQL";
        yaml = [
          "services:",
          `  ${serviceName}:`,
          `    image: ${image}`,
          "    restart: unless-stopped",
          "    environment:",
          `      ${prefix}_DATABASE: ${JSON.stringify(dbName)}`,
          `      ${prefix}_USER: \${DB_USER:-app_user}`,
          `      ${prefix}_PASSWORD: \${DB_PASSWORD:?Set DB_PASSWORD in .env}`,
          `      ${prefix}_ROOT_PASSWORD: \${DB_ROOT_PASSWORD:?Set DB_ROOT_PASSWORD in .env}`,
          "    ports:",
          `      - "127.0.0.1:${port}:3306"`,
          "    volumes:",
          `      - ${serviceName}_data:/var/lib/mysql`,
          "    healthcheck:",
          `      test: ["CMD", "mysqladmin", "ping", "-h", "localhost"]`,
          "      interval: 10s",
          "      timeout: 5s",
          "      retries: 5",
          "",
          "volumes:",
          `  ${serviceName}_data:`,
        ].join("\n");
      }
      return new TextOut(`${yaml}\n`, "compose.yaml", "application/yaml", { engine, serviceName });
    },
    [
      {
        name: "engine",
        type: "select",
        default: "postgresql",
        options: [{ value: "postgresql" }, { value: "mysql" }, { value: "mariadb" }],
      },
      { name: "serviceName", type: "text", default: "db" },
      { name: "databaseName", type: "text", default: "app_db", required: true },
      { name: "hostPort", type: "number", default: 5432, min: 1024, max: 65535 },
    ],
  ),
};
