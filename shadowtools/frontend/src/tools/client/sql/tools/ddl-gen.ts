/* Group 4: Database & Schema Generators (25 DDL tools) with dialect accuracy and destructive checklists. */
import { DIALECT_SPECS, mapSqlType, quoteIdent, quoteLiteral, quoteQualified } from "../core/dialects";
import { emitCreateTable } from "../core/schema";
import {
  destructiveHeader,
  dialectOpt,
  fromSqlForm,
  getDialect,
  parseSimpleColumnSpecs,
  splitList,
  sqlText,
  type SqlTool,
} from "../core/spec";

export const ddlGenTools: Record<string, SqlTool> = {
  "create-database-generator": fromSqlForm(
    (opts) => {
      const dialect = getDialect(opts);
      const name = opts.str("databaseName", "app_db") ?? "app_db";
      const charset = opts.str("encoding", "UTF8") ?? "UTF8";
      const collation = (opts.str("collation", "") ?? "").trim();
      const ifNotExists = opts.bool("ifNotExists", true);
      const qName = quoteIdent(name, dialect);

      let sql: string;
      if (dialect === "mysql" || dialect === "mariadb") {
        const cs = charset.toLowerCase() === "utf8" ? "utf8mb4" : charset.replace(/[^A-Za-z0-9_]/g, "");
        const col = collation || `${cs}_unicode_ci`;
        sql = `CREATE DATABASE ${ifNotExists ? "IF NOT EXISTS " : ""}${qName}\n  CHARACTER SET ${cs}\n  COLLATE ${col.replace(/[^A-Za-z0-9_]/g, "")};`;
      } else if (dialect === "postgresql") {
        const parts = [`CREATE DATABASE ${qName}`, `  ENCODING ${quoteLiteral(charset, dialect)}`];
        if (collation) parts.push(`  LC_COLLATE ${quoteLiteral(collation, dialect)}`);
        sql = parts.join("\n") + ";";
      } else if (dialect === "sqlserver") {
        const guard = ifNotExists ? `IF DB_ID(${quoteLiteral(name, dialect)}) IS NULL\n` : "";
        sql = `${guard}CREATE DATABASE ${qName}${collation ? `\n  COLLATE ${collation.replace(/[^A-Za-z0-9_]/g, "")}` : ""};`;
      } else if (dialect === "sqlite") {
        sql = `-- SQLite creates databases as files on open (e.g. sqlite3 ${name.replace(/[^A-Za-z0-9_.-]/g, "")}.db).\nPRAGMA encoding = ${quoteLiteral("UTF-8", dialect)};`;
      } else {
        sql = `CREATE DATABASE ${qName};`;
      }
      return sqlText(sql, "create-database.sql", { dialect, databaseName: name });
    },
    [
      dialectOpt(),
      { name: "databaseName", type: "text", default: "app_db", required: true },
      { name: "encoding", type: "text", default: "UTF8" },
      { name: "collation", type: "text", default: "" },
      { name: "ifNotExists", type: "boolean", default: true },
    ],
  ),

  "drop-database-generator": fromSqlForm(
    (opts) => {
      const dialect = getDialect(opts);
      const name = opts.str("databaseName", "staging_db") ?? "staging_db";
      const ifExists = opts.bool("ifExists", true);
      const qName = quoteIdent(name, dialect);
      const header = destructiveHeader("DROP DATABASE", name);
      const stmt =
        dialect === "sqlite"
          ? `-- SQLite databases are files; remove the .db file from the filesystem after backing up.`
          : `DROP DATABASE ${ifExists && DIALECT_SPECS[dialect].supportsIfExists ? "IF EXISTS " : ""}${qName};`;
      return sqlText(`${header}${stmt}`, "drop-database.sql", { dialect, destructive: true });
    },
    [
      dialectOpt(),
      { name: "databaseName", type: "text", default: "staging_db", required: true },
      { name: "ifExists", type: "boolean", default: true },
    ],
  ),

  "create-schema-generator": fromSqlForm(
    (opts) => {
      const dialect = getDialect(opts);
      const schema = opts.str("schemaName", "billing") ?? "billing";
      const owner = (opts.str("owner", "") ?? "").trim();
      const ifNotExists = opts.bool("ifNotExists", true);
      const qS = quoteIdent(schema, dialect);

      let sql: string;
      if (dialect === "oracle") {
        sql = `-- In Oracle, schemas correspond to users.\nCREATE USER ${qS} IDENTIFIED BY ${quoteLiteral("<CHANGE_ME_STRONG_PASSWORD>", dialect)};`;
      } else if (dialect === "sqlite") {
        sql = `-- SQLite uses separate attached database files instead of schemas.\n-- ATTACH DATABASE 'billing.db' AS ${qS};`;
      } else if (dialect === "sqlserver") {
        sql = `CREATE SCHEMA ${qS}${owner ? ` AUTHORIZATION ${quoteIdent(owner, dialect)}` : ""};`;
      } else {
        sql = `CREATE SCHEMA ${ifNotExists && DIALECT_SPECS[dialect].supportsIfExists ? "IF NOT EXISTS " : ""}${qS}${owner && dialect === "postgresql" ? ` AUTHORIZATION ${quoteIdent(owner, dialect)}` : ""};`;
      }
      return sqlText(sql, "create-schema.sql", { dialect, schemaName: schema });
    },
    [
      dialectOpt(),
      { name: "schemaName", type: "text", default: "billing", required: true },
      { name: "owner", type: "text", default: "" },
      { name: "ifNotExists", type: "boolean", default: true },
    ],
  ),

  "drop-schema-generator": fromSqlForm(
    (opts) => {
      const dialect = getDialect(opts);
      const schema = opts.str("schemaName", "billing_old") ?? "billing_old";
      const cascade = opts.bool("cascade", false);
      const ifExists = opts.bool("ifExists", true);
      const qS = quoteIdent(schema, dialect);
      const header = destructiveHeader(cascade ? "DROP SCHEMA CASCADE" : "DROP SCHEMA", schema);
      let stmt: string;
      if (dialect === "oracle") {
        stmt = `DROP USER ${qS}${cascade ? " CASCADE" : ""};`;
      } else if (dialect === "sqlserver") {
        stmt = `DROP SCHEMA ${ifExists ? "IF EXISTS " : ""}${qS};`;
      } else {
        stmt = `DROP SCHEMA ${ifExists && DIALECT_SPECS[dialect].supportsIfExists ? "IF EXISTS " : ""}${qS}${cascade && (dialect === "postgresql" || dialect === "standard") ? " CASCADE" : ""};`;
      }
      return sqlText(`${header}${stmt}`, "drop-schema.sql", { dialect, destructive: true, cascade });
    },
    [
      dialectOpt(),
      { name: "schemaName", type: "text", default: "billing_old", required: true },
      { name: "ifExists", type: "boolean", default: true },
      { name: "cascade", type: "boolean", default: false },
    ],
  ),

  "create-table-generator": fromSqlForm(
    (opts) => {
      const dialect = getDialect(opts);
      const table = opts.str("tableName", "orders") ?? "orders";
      const schemaName = (opts.str("schemaName", "") ?? "").trim() || undefined;
      const specs = parseSimpleColumnSpecs(
        opts.str(
          "columns",
          "id:bigserial:pk:auto\ncustomer_id:bigint:not_null\nstatus:varchar(32):not_null:default='pending'\ntotal_amount:decimal(12,2):not_null\ncreated_at:timestamptz:not_null:default=CURRENT_TIMESTAMP",
        ) ?? "",
      );
      const tableDef = {
        schema: schemaName,
        name: table,
        columns: specs.map((s) => ({
          name: s.name,
          rawType: s.type,
          canonicalType: s.type.toLowerCase(),
          nullable: !s.notNull,
          primaryKey: s.pk,
          unique: s.unique,
          autoIncrement: s.autoIncrement,
          defaultValue: s.defaultValue,
        })),
        primaryKey: specs.filter((s) => s.pk).map((s) => s.name),
        foreignKeys: [],
        constraints: [],
        indexes: [],
      };
      const sql = emitCreateTable(tableDef, dialect);
      return sqlText(sql, `${table}.sql`, { dialect, columns: specs.length });
    },
    [
      dialectOpt(),
      { name: "tableName", type: "text", default: "orders", required: true },
      { name: "schemaName", type: "text", default: "" },
      {
        name: "columns",
        type: "textarea",
        default:
          "id:bigserial:pk:auto\ncustomer_id:bigint:not_null\nstatus:varchar(32):not_null:default='pending'\ntotal_amount:decimal(12,2):not_null\ncreated_at:timestamptz:not_null:default=CURRENT_TIMESTAMP",
        required: true,
      },
    ],
  ),

  "alter-table-generator": fromSqlForm(
    (opts) => {
      const dialect = getDialect(opts);
      const table = opts.str("tableName", "orders") ?? "orders";
      const action = opts.choice(
        "action",
        ["ADD_COLUMN", "DROP_COLUMN", "RENAME_COLUMN", "ALTER_TYPE", "SET_NOT_NULL"] as const,
        "ADD_COLUMN",
      );
      const column = opts.str("columnName", "notes") ?? "notes";
      const newNameOrType = opts.str("typeOrNewName", "varchar(500)") ?? "varchar(500)";
      const qT = quoteQualified(table, dialect);
      const qC = quoteIdent(column, dialect);

      let header = "";
      let sql: string;
      if (action === "ADD_COLUMN") {
        const mapped = mapSqlType(newNameOrType, dialect).type;
        sql =
          dialect === "oracle" || dialect === "sqlserver"
            ? `ALTER TABLE ${qT} ADD ${qC} ${mapped};`
            : `ALTER TABLE ${qT} ADD COLUMN ${qC} ${mapped};`;
      } else if (action === "DROP_COLUMN") {
        header = destructiveHeader("ALTER TABLE DROP COLUMN", `${table}.${column}`);
        sql = `ALTER TABLE ${qT} DROP COLUMN ${qC};`;
      } else if (action === "RENAME_COLUMN") {
        const qNew = quoteIdent(newNameOrType, dialect);
        sql =
          dialect === "sqlserver"
            ? `EXEC sp_rename ${quoteLiteral(`${table}.${column}`, dialect)}, ${quoteLiteral(newNameOrType, dialect)}, 'COLUMN';`
            : `ALTER TABLE ${qT} RENAME COLUMN ${qC} TO ${qNew};`;
      } else if (action === "ALTER_TYPE") {
        const mapped = mapSqlType(newNameOrType, dialect).type;
        if (dialect === "mysql" || dialect === "mariadb" || dialect === "oracle") {
          sql = `ALTER TABLE ${qT} MODIFY ${qC} ${mapped};`;
        } else if (dialect === "sqlserver") {
          sql = `ALTER TABLE ${qT} ALTER COLUMN ${qC} ${mapped};`;
        } else if (dialect === "sqlite") {
          sql = `-- SQLite does not support ALTER COLUMN TYPE in place; recreate table and copy rows.\n-- Target type for ${qC}: ${mapped}`;
        } else {
          sql = `ALTER TABLE ${qT} ALTER COLUMN ${qC} TYPE ${mapped};`;
        }
      } else {
        const mapped = mapSqlType(newNameOrType, dialect).type;
        if (dialect === "mysql" || dialect === "mariadb" || dialect === "oracle") {
          sql = `ALTER TABLE ${qT} MODIFY ${qC} ${mapped} NOT NULL;`;
        } else if (dialect === "sqlserver") {
          sql = `ALTER TABLE ${qT} ALTER COLUMN ${qC} ${mapped} NOT NULL;`;
        } else {
          sql = `ALTER TABLE ${qT} ALTER COLUMN ${qC} SET NOT NULL;`;
        }
      }
      return sqlText(`${header}${sql}`, "alter-table.sql", { dialect, action, destructive: action === "DROP_COLUMN" });
    },
    [
      dialectOpt(),
      { name: "tableName", type: "text", default: "orders", required: true },
      {
        name: "action",
        type: "select",
        default: "ADD_COLUMN",
        options: [
          { value: "ADD_COLUMN" },
          { value: "DROP_COLUMN" },
          { value: "RENAME_COLUMN" },
          { value: "ALTER_TYPE" },
          { value: "SET_NOT_NULL" },
        ],
      },
      { name: "columnName", type: "text", default: "notes", required: true },
      { name: "typeOrNewName", type: "text", default: "varchar(500)" },
    ],
  ),

  "drop-table-generator": fromSqlForm(
    (opts) => {
      const dialect = getDialect(opts);
      const table = opts.str("tableName", "temp_imports") ?? "temp_imports";
      const ifExists = opts.bool("ifExists", true);
      const cascade = opts.bool("cascade", false);
      const qT = quoteQualified(table, dialect);
      const header = destructiveHeader("DROP TABLE", table, `SELECT COUNT(*) FROM ${qT};`);
      const suffix =
        cascade && (dialect === "postgresql" || dialect === "standard")
          ? " CASCADE"
          : cascade && dialect === "oracle"
            ? " CASCADE CONSTRAINTS"
            : "";
      const stmt = `DROP TABLE ${ifExists && DIALECT_SPECS[dialect].supportsIfExists ? "IF EXISTS " : ""}${qT}${suffix};`;
      return sqlText(`${header}${stmt}`, "drop-table.sql", { dialect, destructive: true });
    },
    [
      dialectOpt(),
      { name: "tableName", type: "text", default: "temp_imports", required: true },
      { name: "ifExists", type: "boolean", default: true },
      { name: "cascade", type: "boolean", default: false },
    ],
  ),

  "truncate-table-generator": fromSqlForm(
    (opts) => {
      const dialect = getDialect(opts);
      const table = opts.str("tableName", "staging_events") ?? "staging_events";
      const restartIdentity = opts.bool("restartIdentity", true);
      const cascade = opts.bool("cascade", false);
      const qT = quoteQualified(table, dialect);
      const header = destructiveHeader("TRUNCATE TABLE", table, `SELECT COUNT(*) FROM ${qT};`);
      let stmt: string;
      if (dialect === "sqlite") {
        stmt = `DELETE FROM ${qT};${restartIdentity ? `\nDELETE FROM sqlite_sequence WHERE name = ${quoteLiteral(table, dialect)};` : ""}`;
      } else if (dialect === "postgresql") {
        stmt = `TRUNCATE TABLE ${qT}${restartIdentity ? " RESTART IDENTITY" : ""}${cascade ? " CASCADE" : ""};`;
      } else {
        stmt = `TRUNCATE TABLE ${qT};`;
      }
      return sqlText(`${header}${stmt}`, "truncate-table.sql", { dialect, destructive: true });
    },
    [
      dialectOpt(),
      { name: "tableName", type: "text", default: "staging_events", required: true },
      { name: "restartIdentity", type: "boolean", default: true },
      { name: "cascade", type: "boolean", default: false },
    ],
  ),

  "rename-table-generator": fromSqlForm(
    (opts) => {
      const dialect = getDialect(opts);
      const oldName = opts.str("oldName", "legacy_orders") ?? "legacy_orders";
      const newName = opts.str("newName", "orders_archive") ?? "orders_archive";
      let sql: string;
      if (dialect === "sqlserver") {
        sql = `EXEC sp_rename ${quoteLiteral(oldName, dialect)}, ${quoteLiteral(newName, dialect)};`;
      } else if (dialect === "mysql" || dialect === "mariadb") {
        sql = `RENAME TABLE ${quoteQualified(oldName, dialect)} TO ${quoteQualified(newName, dialect)};`;
      } else {
        sql = `ALTER TABLE ${quoteQualified(oldName, dialect)} RENAME TO ${quoteIdent(newName, dialect)};`;
      }
      return sqlText(sql, "rename-table.sql", { dialect, oldName, newName });
    },
    [
      dialectOpt(),
      { name: "oldName", type: "text", default: "legacy_orders", required: true },
      { name: "newName", type: "text", default: "orders_archive", required: true },
    ],
  ),

  "create-view-generator": fromSqlForm(
    (opts) => {
      const dialect = getDialect(opts);
      const viewName = opts.str("viewName", "active_customers") ?? "active_customers";
      const selectSql = (opts.str("selectQuery", "SELECT id, email, full_name FROM customers WHERE active = TRUE") ?? "").replace(
        /;\s*$/,
        "",
      );
      const orReplace = opts.bool("orReplace", true);
      const qV = quoteQualified(viewName, dialect);
      let head: string;
      if (dialect === "sqlite") head = orReplace ? `DROP VIEW IF EXISTS ${qV};\nCREATE VIEW ${qV}` : `CREATE VIEW IF NOT EXISTS ${qV}`;
      else if (dialect === "sqlserver") head = orReplace ? `CREATE OR ALTER VIEW ${qV}` : `CREATE VIEW ${qV}`;
      else head = `${orReplace ? "CREATE OR REPLACE VIEW" : "CREATE VIEW"} ${qV}`;
      return sqlText(`${head} AS\n${selectSql};`, "create-view.sql", { dialect, viewName });
    },
    [
      dialectOpt(),
      { name: "viewName", type: "text", default: "active_customers", required: true },
      { name: "selectQuery", type: "textarea", default: "SELECT id, email, full_name FROM customers WHERE active = TRUE", required: true },
      { name: "orReplace", type: "boolean", default: true },
    ],
  ),

  "materialized-view-generator": fromSqlForm(
    (opts) => {
      const dialect = getDialect(opts);
      const viewName = opts.str("viewName", "daily_revenue_mv") ?? "daily_revenue_mv";
      const selectSql = (
        opts.str("selectQuery", "SELECT DATE(created_at) AS day, SUM(total_amount) AS revenue FROM orders GROUP BY DATE(created_at)") ?? ""
      ).replace(/;\s*$/, "");
      const qV = quoteQualified(viewName, dialect);
      let sql: string;
      if (dialect === "postgresql") {
        sql = `CREATE MATERIALIZED VIEW IF NOT EXISTS ${qV} AS\n${selectSql}\nWITH DATA;\n\n-- Refresh later:\n-- REFRESH MATERIALIZED VIEW CONCURRENTLY ${qV};`;
      } else if (dialect === "oracle") {
        sql = `CREATE MATERIALIZED VIEW ${qV}\nBUILD IMMEDIATE\nREFRESH COMPLETE ON DEMAND AS\n${selectSql};`;
      } else if (dialect === "sqlserver") {
        sql = `CREATE VIEW ${qV} WITH SCHEMABINDING AS\n${selectSql};\n-- Create a UNIQUE CLUSTERED INDEX on ${qV} to materialize it.`;
      } else {
        sql = `-- ${DIALECT_SPECS[dialect].label} does not support native MATERIALIZED VIEWs; emitting a summary table pattern.\nCREATE TABLE ${qV} AS\n${selectSql};`;
      }
      return sqlText(sql, "materialized-view.sql", { dialect, native: DIALECT_SPECS[dialect].supportsMaterializedView });
    },
    [
      dialectOpt(),
      { name: "viewName", type: "text", default: "daily_revenue_mv", required: true },
      {
        name: "selectQuery",
        type: "textarea",
        default: "SELECT DATE(created_at) AS day, SUM(total_amount) AS revenue FROM orders GROUP BY DATE(created_at)",
        required: true,
      },
    ],
  ),

  "create-index-generator": fromSqlForm(
    (opts) => {
      const dialect = getDialect(opts);
      const indexName = opts.str("indexName", "idx_orders_customer_status") ?? "idx_orders_customer_status";
      const table = opts.str("tableName", "orders") ?? "orders";
      const columns = splitList(opts.str("columns", "customer_id, status"), ["customer_id"]);
      const unique = opts.bool("unique", false);
      const concurrently = opts.bool("concurrently", false);
      const whereFilter = (opts.str("whereFilter", "") ?? "").trim();

      const qIdx = quoteIdent(indexName, dialect);
      const qT = quoteQualified(table, dialect);
      const qCols = columns.map((c) => quoteIdent(c, dialect)).join(", ");
      const conc = concurrently && dialect === "postgresql" ? " CONCURRENTLY" : "";
      const ifne = dialect === "postgresql" || dialect === "sqlite" ? " IF NOT EXISTS" : "";
      const partial =
        whereFilter && (dialect === "postgresql" || dialect === "sqlite" || dialect === "sqlserver") ? `\nWHERE ${whereFilter}` : "";
      const sql = `CREATE ${unique ? "UNIQUE " : ""}INDEX${conc}${ifne} ${qIdx}\nON ${qT} (${qCols})${partial};`;
      return sqlText(sql, "create-index.sql", { dialect, indexName, unique });
    },
    [
      dialectOpt(),
      { name: "indexName", type: "text", default: "idx_orders_customer_status", required: true },
      { name: "tableName", type: "text", default: "orders", required: true },
      { name: "columns", type: "text", default: "customer_id, status", required: true },
      { name: "unique", type: "boolean", default: false },
      { name: "concurrently", type: "boolean", default: false },
      { name: "whereFilter", type: "text", default: "" },
    ],
  ),

  "drop-index-generator": fromSqlForm(
    (opts) => {
      const dialect = getDialect(opts);
      const indexName = opts.str("indexName", "idx_orders_legacy") ?? "idx_orders_legacy";
      const table = opts.str("tableName", "orders") ?? "orders";
      const ifExists = opts.bool("ifExists", true);
      const concurrently = opts.bool("concurrently", false);
      const qIdx = quoteIdent(indexName, dialect);
      const qT = quoteQualified(table, dialect);
      const header = destructiveHeader("DROP INDEX", `${indexName} on ${table}`);
      let stmt: string;
      if (dialect === "mysql" || dialect === "mariadb" || dialect === "sqlserver") {
        stmt = `DROP INDEX ${ifExists && dialect === "sqlserver" ? "IF EXISTS " : ""}${qIdx} ON ${qT};`;
      } else if (dialect === "postgresql") {
        stmt = `DROP INDEX ${concurrently ? "CONCURRENTLY " : ""}${ifExists ? "IF EXISTS " : ""}${qIdx};`;
      } else {
        stmt = `DROP INDEX ${ifExists && DIALECT_SPECS[dialect].supportsIfExists ? "IF EXISTS " : ""}${qIdx};`;
      }
      return sqlText(`${header}${stmt}`, "drop-index.sql", { dialect, destructive: true });
    },
    [
      dialectOpt(),
      { name: "indexName", type: "text", default: "idx_orders_legacy", required: true },
      { name: "tableName", type: "text", default: "orders", required: true },
      { name: "ifExists", type: "boolean", default: true },
      { name: "concurrently", type: "boolean", default: false },
    ],
  ),

  "primary-key-generator": fromSqlForm(
    (opts) => {
      const dialect = getDialect(opts);
      const table = opts.str("tableName", "order_items") ?? "order_items";
      const columns = splitList(opts.str("columns", "order_id, line_no"), ["id"]);
      const constraintName = opts.str("constraintName", `pk_${table}`) ?? `pk_${table}`;
      const qCols = columns.map((c) => quoteIdent(c, dialect)).join(", ");
      const sql =
        dialect === "sqlite"
          ? `-- SQLite requires PRIMARY KEY to be declared inside CREATE TABLE.\n-- PRIMARY KEY (${qCols})`
          : `ALTER TABLE ${quoteQualified(table, dialect)}\n  ADD CONSTRAINT ${quoteIdent(constraintName, dialect)} PRIMARY KEY (${qCols});`;
      return sqlText(sql, "primary-key.sql", { dialect, table });
    },
    [
      dialectOpt(),
      { name: "tableName", type: "text", default: "order_items", required: true },
      { name: "columns", type: "text", default: "order_id, line_no", required: true },
      { name: "constraintName", type: "text", default: "pk_order_items" },
    ],
  ),

  "foreign-key-generator": fromSqlForm(
    (opts) => {
      const dialect = getDialect(opts);
      const table = opts.str("tableName", "orders") ?? "orders";
      const column = opts.str("columnName", "customer_id") ?? "customer_id";
      const refTable = opts.str("refTable", "customers") ?? "customers";
      const refColumn = opts.str("refColumn", "id") ?? "id";
      const constraintName = opts.str("constraintName", `fk_${table}_${refTable}`) ?? `fk_${table}_${refTable}`;
      const onDelete = opts.choice("onDelete", ["RESTRICT", "CASCADE", "SET NULL", "NO ACTION"] as const, "RESTRICT");
      const onUpdate = opts.choice("onUpdate", ["NO ACTION", "CASCADE", "RESTRICT", "SET NULL"] as const, "NO ACTION");

      const fkClause = `CONSTRAINT ${quoteIdent(constraintName, dialect)} FOREIGN KEY (${quoteIdent(column, dialect)}) REFERENCES ${quoteQualified(refTable, dialect)} (${quoteIdent(refColumn, dialect)}) ON DELETE ${onDelete}${dialect !== "oracle" ? ` ON UPDATE ${onUpdate}` : ""}`;
      const sql =
        dialect === "sqlite"
          ? `-- SQLite requires FOREIGN KEY inside CREATE TABLE (enable PRAGMA foreign_keys = ON).\n-- ${fkClause}`
          : `ALTER TABLE ${quoteQualified(table, dialect)}\n  ADD ${fkClause};`;
      return sqlText(sql, "foreign-key.sql", { dialect, table, refTable });
    },
    [
      dialectOpt(),
      { name: "tableName", type: "text", default: "orders", required: true },
      { name: "columnName", type: "text", default: "customer_id", required: true },
      { name: "refTable", type: "text", default: "customers", required: true },
      { name: "refColumn", type: "text", default: "id", required: true },
      { name: "constraintName", type: "text", default: "fk_orders_customers" },
      {
        name: "onDelete",
        type: "select",
        default: "RESTRICT",
        options: [{ value: "RESTRICT" }, { value: "CASCADE" }, { value: "SET NULL" }, { value: "NO ACTION" }],
      },
      {
        name: "onUpdate",
        type: "select",
        default: "NO ACTION",
        options: [{ value: "NO ACTION" }, { value: "CASCADE" }, { value: "RESTRICT" }, { value: "SET NULL" }],
      },
    ],
  ),

  "unique-constraint-generator": fromSqlForm(
    (opts) => {
      const dialect = getDialect(opts);
      const table = opts.str("tableName", "users") ?? "users";
      const columns = splitList(opts.str("columns", "tenant_id, email"), ["email"]);
      const constraintName = opts.str("constraintName", `uq_${table}_${columns.join("_")}`) ?? "uq_constraint";
      const qCols = columns.map((c) => quoteIdent(c, dialect)).join(", ");
      const sql =
        dialect === "sqlite"
          ? `CREATE UNIQUE INDEX IF NOT EXISTS ${quoteIdent(constraintName, dialect)} ON ${quoteQualified(table, dialect)} (${qCols});`
          : `ALTER TABLE ${quoteQualified(table, dialect)}\n  ADD CONSTRAINT ${quoteIdent(constraintName, dialect)} UNIQUE (${qCols});`;
      return sqlText(sql, "unique-constraint.sql", { dialect, table });
    },
    [
      dialectOpt(),
      { name: "tableName", type: "text", default: "users", required: true },
      { name: "columns", type: "text", default: "tenant_id, email", required: true },
      { name: "constraintName", type: "text", default: "uq_users_tenant_email" },
    ],
  ),

  "check-constraint-generator": fromSqlForm(
    (opts) => {
      const dialect = getDialect(opts);
      const table = opts.str("tableName", "orders") ?? "orders";
      const column = opts.str("columnName", "total_amount") ?? "total_amount";
      const operator = opts.choice("operator", [">=", ">", "<=", "<", "IN", "BETWEEN"] as const, ">=");
      const value = opts.str("value", "0") ?? "0";
      const constraintName = opts.str("constraintName", `chk_${table}_${column}`) ?? "chk_rule";

      const qC = quoteIdent(column, dialect);
      let expr: string;
      if (operator === "IN") {
        expr = `${qC} IN (${splitList(value, ["active"])
          .map((v) => (/^-?\d+(\.\d+)?$/.test(v) ? v : quoteLiteral(v, dialect)))
          .join(", ")})`;
      } else if (operator === "BETWEEN") {
        const [a, b] = splitList(value, ["0", "100"]);
        const lower = Number(a);
        const upper = Number(b);
        expr = `${qC} BETWEEN ${Number.isFinite(lower) ? lower : 0} AND ${Number.isFinite(upper) ? upper : 100}`;
      } else {
        expr = `${qC} ${operator} ${/^-?\d+(\.\d+)?$/.test(value) ? value : quoteLiteral(value, dialect)}`;
      }
      const sql =
        dialect === "sqlite"
          ? `-- SQLite CHECK constraints must be declared in CREATE TABLE.\n-- CONSTRAINT ${quoteIdent(constraintName, dialect)} CHECK (${expr})`
          : `ALTER TABLE ${quoteQualified(table, dialect)}\n  ADD CONSTRAINT ${quoteIdent(constraintName, dialect)} CHECK (${expr});`;
      return sqlText(sql, "check-constraint.sql", { dialect, table });
    },
    [
      dialectOpt(),
      { name: "tableName", type: "text", default: "orders", required: true },
      { name: "columnName", type: "text", default: "total_amount", required: true },
      {
        name: "operator",
        type: "select",
        default: ">=",
        options: [{ value: ">=" }, { value: ">" }, { value: "<=" }, { value: "<" }, { value: "IN" }, { value: "BETWEEN" }],
      },
      { name: "value", type: "text", default: "0" },
      { name: "constraintName", type: "text", default: "chk_orders_total_amount" },
    ],
  ),

  "default-constraint-generator": fromSqlForm(
    (opts) => {
      const dialect = getDialect(opts);
      const table = opts.str("tableName", "orders") ?? "orders";
      const column = opts.str("columnName", "status") ?? "status";
      const defaultValue = opts.str("defaultValue", "pending") ?? "pending";
      const isExpression = opts.bool("isExpression", false);
      const qT = quoteQualified(table, dialect);
      const qC = quoteIdent(column, dialect);
      const valSql = isExpression ? defaultValue.replace(/[;\r\n]/g, "") : quoteLiteral(defaultValue, dialect);

      let sql: string;
      if (dialect === "sqlserver") {
        sql = `ALTER TABLE ${qT}\n  ADD CONSTRAINT ${quoteIdent(`df_${table}_${column}`, dialect)} DEFAULT ${valSql} FOR ${qC};`;
      } else if (dialect === "oracle") {
        sql = `ALTER TABLE ${qT} MODIFY ${qC} DEFAULT ${valSql};`;
      } else if (dialect === "sqlite") {
        sql = `-- SQLite defaults are declared in CREATE TABLE.\n-- ${qC} DEFAULT ${valSql}`;
      } else {
        sql = `ALTER TABLE ${qT}\n  ALTER COLUMN ${qC} SET DEFAULT ${valSql};`;
      }
      return sqlText(sql, "default-constraint.sql", { dialect, table });
    },
    [
      dialectOpt(),
      { name: "tableName", type: "text", default: "orders", required: true },
      { name: "columnName", type: "text", default: "status", required: true },
      { name: "defaultValue", type: "text", default: "pending", required: true },
      { name: "isExpression", type: "boolean", default: false },
    ],
  ),

  "sequence-generator": fromSqlForm(
    (opts) => {
      const dialect = getDialect(opts);
      const name = opts.str("sequenceName", "invoice_number_seq") ?? "invoice_number_seq";
      const start = opts.int("startWith", 1000, 1, 1_000_000_000);
      const increment = opts.int("incrementBy", 1, 1, 10000);
      const cache = opts.int("cache", 20, 1, 10000);
      const cycle = opts.bool("cycle", false);
      const qName = quoteQualified(name, dialect);

      if (dialect === "mysql" || dialect === "sqlite") {
        return sqlText(
          `-- ${DIALECT_SPECS[dialect].label} does not support standalone CREATE SEQUENCE; use AUTO_INCREMENT / AUTOINCREMENT.`,
          "sequence.sql",
          { dialect, native: false },
        );
      }
      const sql = [
        `CREATE SEQUENCE ${dialect === "postgresql" || dialect === "mariadb" ? "IF NOT EXISTS " : ""}${qName}`,
        `  START WITH ${start}`,
        `  INCREMENT BY ${increment}`,
        `  CACHE ${cache}`,
        `  ${cycle ? "CYCLE" : "NO CYCLE"};`,
      ].join("\n");
      return sqlText(sql, "sequence.sql", { dialect, sequenceName: name });
    },
    [
      dialectOpt(),
      { name: "sequenceName", type: "text", default: "invoice_number_seq", required: true },
      { name: "startWith", type: "number", default: 1000, min: 1, max: 1000000000 },
      { name: "incrementBy", type: "number", default: 1, min: 1, max: 10000 },
      { name: "cache", type: "number", default: 20, min: 1, max: 10000 },
      { name: "cycle", type: "boolean", default: false },
    ],
  ),

  "stored-procedure-generator": fromSqlForm(
    (opts) => {
      const dialect = getDialect(opts);
      const name = opts.str("procedureName", "archive_old_orders") ?? "archive_old_orders";
      const paramName = opts.str("paramName", "cutoff_days") ?? "cutoff_days";
      const paramType = opts.str("paramType", "integer") ?? "integer";
      const table = opts.str("targetTable", "orders") ?? "orders";
      const qName = quoteQualified(name, dialect);
      const qP = quoteIdent(paramName, dialect);
      const mappedType = mapSqlType(paramType, dialect).type;
      const qT = quoteQualified(table, dialect);

      let sql: string;
      if (dialect === "postgresql") {
        sql = `CREATE OR REPLACE PROCEDURE ${qName}(IN ${qP} ${mappedType})\nLANGUAGE plpgsql\nAS $$\nBEGIN\n  UPDATE ${qT} SET status = 'archived' WHERE created_at < CURRENT_TIMESTAMP - make_interval(days => ${qP});\nEND;\n$$;`;
      } else if (dialect === "mysql" || dialect === "mariadb") {
        sql = `DELIMITER //\nCREATE PROCEDURE ${qName}(IN ${qP} ${mappedType})\nBEGIN\n  UPDATE ${qT} SET status = 'archived' WHERE created_at < DATE_SUB(NOW(), INTERVAL ${qP} DAY);\nEND //\nDELIMITER ;`;
      } else if (dialect === "sqlserver") {
        sql = `CREATE OR ALTER PROCEDURE ${qName}\n  @${paramName.replace(/[^A-Za-z0-9_]/g, "")} ${mappedType}\nAS\nBEGIN\n  SET NOCOUNT ON;\n  UPDATE ${qT} SET status = 'archived' WHERE created_at < DATEADD(day, -@${paramName.replace(/[^A-Za-z0-9_]/g, "")}, SYSUTCDATETIME());\nEND;`;
      } else if (dialect === "oracle") {
        sql = `CREATE OR REPLACE PROCEDURE ${qName}(${qP} IN ${mappedType}) AS\nBEGIN\n  UPDATE ${qT} SET status = 'archived' WHERE created_at < SYSTIMESTAMP - NUMTODSINTERVAL(${qP}, 'DAY');\nEND;\n/`;
      } else {
        sql = `-- ${DIALECT_SPECS[dialect].label} does not support stored procedures directly; execute parameterized SQL from application code.`;
      }
      return sqlText(sql, "stored-procedure.sql", { dialect, procedureName: name });
    },
    [
      dialectOpt(),
      { name: "procedureName", type: "text", default: "archive_old_orders", required: true },
      { name: "paramName", type: "text", default: "cutoff_days" },
      { name: "paramType", type: "text", default: "integer" },
      { name: "targetTable", type: "text", default: "orders" },
    ],
  ),

  "database-function-generator": fromSqlForm(
    (opts) => {
      const dialect = getDialect(opts);
      const name = opts.str("functionName", "calc_tax") ?? "calc_tax";
      const paramName = opts.str("paramName", "amount") ?? "amount";
      const returnType = opts.str("returnType", "decimal(12,2)") ?? "decimal(12,2)";
      const rate = opts.num("rate", 0.1);
      const qName = quoteQualified(name, dialect);
      const qP = quoteIdent(paramName, dialect);
      const mapped = mapSqlType(returnType, dialect).type;

      let sql: string;
      if (dialect === "postgresql") {
        sql = `CREATE OR REPLACE FUNCTION ${qName}(${qP} ${mapped})\nRETURNS ${mapped}\nLANGUAGE sql\nIMMUTABLE\nAS $$\n  SELECT ROUND(${qP} * ${rate}, 2);\n$$;`;
      } else if (dialect === "mysql" || dialect === "mariadb") {
        sql = `DELIMITER //\nCREATE FUNCTION ${qName}(${qP} ${mapped})\nRETURNS ${mapped}\nDETERMINISTIC\nBEGIN\n  RETURN ROUND(${qP} * ${rate}, 2);\nEND //\nDELIMITER ;`;
      } else if (dialect === "sqlserver") {
        const p = `@${paramName.replace(/[^A-Za-z0-9_]/g, "")}`;
        sql = `CREATE OR ALTER FUNCTION ${qName}(${p} ${mapped})\nRETURNS ${mapped}\nAS\nBEGIN\n  RETURN ROUND(${p} * ${rate}, 2);\nEND;`;
      } else if (dialect === "oracle") {
        sql = `CREATE OR REPLACE FUNCTION ${qName}(${qP} IN ${mapped}) RETURN ${mapped} DETERMINISTIC AS\nBEGIN\n  RETURN ROUND(${qP} * ${rate}, 2);\nEND;\n/`;
      } else {
        sql = `-- SQLite custom functions are registered in host code; expression equivalent: ROUND(${qP} * ${rate}, 2)`;
      }
      return sqlText(sql, "function.sql", { dialect, functionName: name });
    },
    [
      dialectOpt(),
      { name: "functionName", type: "text", default: "calc_tax", required: true },
      { name: "paramName", type: "text", default: "amount" },
      { name: "returnType", type: "text", default: "decimal(12,2)" },
      { name: "rate", type: "number", default: 0.1 },
    ],
  ),

  "trigger-generator": fromSqlForm(
    (opts) => {
      const dialect = getDialect(opts);
      const triggerName = opts.str("triggerName", "trg_orders_updated_at") ?? "trg_orders_updated_at";
      const table = opts.str("tableName", "orders") ?? "orders";
      const timing = opts.choice("timing", ["BEFORE", "AFTER"] as const, "BEFORE");
      const event = opts.choice("event", ["UPDATE", "INSERT", "DELETE"] as const, "UPDATE");
      const column = opts.str("timestampColumn", "updated_at") ?? "updated_at";
      const qTrg = quoteIdent(triggerName, dialect);
      const qT = quoteQualified(table, dialect);
      const qCol = quoteIdent(column, dialect);

      let sql: string;
      if (dialect === "postgresql") {
        const fn = quoteIdent(`${triggerName}_fn`, dialect);
        sql = [
          `CREATE OR REPLACE FUNCTION ${fn}() RETURNS trigger LANGUAGE plpgsql AS $$`,
          `BEGIN`,
          `  NEW.${qCol} := CURRENT_TIMESTAMP;`,
          `  RETURN NEW;`,
          `END;`,
          `$$;`,
          ``,
          `CREATE TRIGGER ${qTrg}`,
          `${timing} ${event} ON ${qT}`,
          `FOR EACH ROW EXECUTE FUNCTION ${fn}();`,
        ].join("\n");
      } else if (dialect === "mysql" || dialect === "mariadb") {
        sql = `CREATE TRIGGER ${qTrg}\n${timing} ${event} ON ${qT}\nFOR EACH ROW\nSET NEW.${qCol} = CURRENT_TIMESTAMP;`;
      } else if (dialect === "sqlite") {
        sql = `CREATE TRIGGER IF NOT EXISTS ${qTrg}\nAFTER ${event} ON ${qT}\nFOR EACH ROW\nBEGIN\n  UPDATE ${qT} SET ${qCol} = CURRENT_TIMESTAMP WHERE rowid = NEW.rowid;\nEND;`;
      } else if (dialect === "oracle") {
        sql = `CREATE OR REPLACE TRIGGER ${qTrg}\n${timing} ${event} ON ${qT}\nFOR EACH ROW\nBEGIN\n  :NEW.${qCol} := SYSTIMESTAMP;\nEND;\n/`;
      } else {
        sql = `CREATE OR ALTER TRIGGER ${qTrg}\nON ${qT}\nAFTER ${event}\nAS\nBEGIN\n  SET NOCOUNT ON;\n  UPDATE t SET t.${qCol} = SYSUTCDATETIME() FROM ${qT} t INNER JOIN inserted i ON t.id = i.id;\nEND;`;
      }
      return sqlText(sql, "trigger.sql", { dialect, triggerName, table });
    },
    [
      dialectOpt(),
      { name: "triggerName", type: "text", default: "trg_orders_updated_at", required: true },
      { name: "tableName", type: "text", default: "orders", required: true },
      { name: "timing", type: "select", default: "BEFORE", options: [{ value: "BEFORE" }, { value: "AFTER" }] },
      { name: "event", type: "select", default: "UPDATE", options: [{ value: "UPDATE" }, { value: "INSERT" }, { value: "DELETE" }] },
      { name: "timestampColumn", type: "text", default: "updated_at" },
    ],
  ),

  "temporary-table-generator": fromSqlForm(
    (opts) => {
      const dialect = getDialect(opts);
      const name = opts.str("tableName", "tmp_order_totals") ?? "tmp_order_totals";
      const specs = parseSimpleColumnSpecs(opts.str("columns", "customer_id:bigint:not_null\ntotal:decimal(12,2):not_null") ?? "");
      const onCommit = opts.choice("onCommit", ["PRESERVE ROWS", "DELETE ROWS", "DROP"] as const, "DROP");
      const colsSql = specs
        .map((s) => `  ${quoteIdent(s.name, dialect)} ${mapSqlType(s.type, dialect).type}${s.notNull ? " NOT NULL" : ""}`)
        .join(",\n");

      let sql: string;
      if (dialect === "sqlserver") {
        const tempName = name.startsWith("#") ? name : `#${name}`;
        sql = `CREATE TABLE ${quoteIdent(tempName, dialect)} (\n${colsSql}\n);`;
      } else if (dialect === "oracle") {
        sql = `CREATE GLOBAL TEMPORARY TABLE ${quoteIdent(name, dialect)} (\n${colsSql}\n) ON COMMIT ${onCommit === "DROP" ? "DELETE ROWS" : onCommit};`;
      } else if (dialect === "postgresql") {
        sql = `CREATE TEMPORARY TABLE ${quoteIdent(name, dialect)} (\n${colsSql}\n) ON COMMIT ${onCommit};`;
      } else {
        sql = `CREATE TEMPORARY TABLE ${quoteIdent(name, dialect)} (\n${colsSql}\n);`;
      }
      return sqlText(sql, "temp-table.sql", { dialect, tableName: name });
    },
    [
      dialectOpt(),
      { name: "tableName", type: "text", default: "tmp_order_totals", required: true },
      { name: "columns", type: "textarea", default: "customer_id:bigint:not_null\ntotal:decimal(12,2):not_null", required: true },
      {
        name: "onCommit",
        type: "select",
        default: "DROP",
        options: [{ value: "DROP" }, { value: "DELETE ROWS" }, { value: "PRESERVE ROWS" }],
      },
    ],
  ),

  "table-partition-generator": fromSqlForm(
    (opts) => {
      const dialect = getDialect(opts);
      const table = opts.str("tableName", "events") ?? "events";
      const strategy = opts.choice("strategy", ["RANGE", "LIST", "HASH"] as const, "RANGE");
      const partitionColumn = opts.str("partitionColumn", "created_at") ?? "created_at";
      const qT = quoteQualified(table, dialect);
      const qCol = quoteIdent(partitionColumn, dialect);

      let sql: string;
      if (dialect === "postgresql") {
        const child =
          strategy === "RANGE"
            ? `CREATE TABLE ${quoteIdent(`${table}_2026_01`, dialect)} PARTITION OF ${qT}\n  FOR VALUES FROM ('2026-01-01') TO ('2026-02-01');`
            : strategy === "LIST"
              ? `CREATE TABLE ${quoteIdent(`${table}_apac`, dialect)} PARTITION OF ${qT}\n  FOR VALUES IN ('KH', 'SG', 'TH');`
              : `CREATE TABLE ${quoteIdent(`${table}_p0`, dialect)} PARTITION OF ${qT}\n  FOR VALUES WITH (MODULUS 4, REMAINDER 0);`;
        sql = `CREATE TABLE ${qT} (\n  ${quoteIdent("id", dialect)} BIGINT NOT NULL,\n  ${qCol} ${strategy === "RANGE" ? "DATE" : "VARCHAR(32)"} NOT NULL,\n  PRIMARY KEY (${quoteIdent("id", dialect)}, ${qCol})\n) PARTITION BY ${strategy} (${qCol});\n\n${child}`;
      } else if (dialect === "mysql" || dialect === "mariadb") {
        const clause =
          strategy === "HASH"
            ? `PARTITION BY HASH(${qCol}) PARTITIONS 4;`
            : `PARTITION BY RANGE (YEAR(${qCol})) (\n  PARTITION p2025 VALUES LESS THAN (2026),\n  PARTITION p2026 VALUES LESS THAN (2027),\n  PARTITION pmax VALUES LESS THAN MAXVALUE\n);`;
        sql = `CREATE TABLE ${qT} (\n  ${quoteIdent("id", dialect)} BIGINT NOT NULL,\n  ${qCol} DATE NOT NULL,\n  PRIMARY KEY (${quoteIdent("id", dialect)}, ${qCol})\n)\n${clause}`;
      } else {
        sql = `-- ${DIALECT_SPECS[dialect].label} partitioning template (${strategy} on ${partitionColumn})\nCREATE TABLE ${qT} (\n  ${quoteIdent("id", dialect)} ${mapSqlType("bigint", dialect).type} NOT NULL,\n  ${qCol} ${mapSqlType("date", dialect).type} NOT NULL\n);`;
      }
      return sqlText(sql, "partition.sql", { dialect, strategy, table });
    },
    [
      dialectOpt(),
      { name: "tableName", type: "text", default: "events", required: true },
      { name: "strategy", type: "select", default: "RANGE", options: [{ value: "RANGE" }, { value: "LIST" }, { value: "HASH" }] },
      { name: "partitionColumn", type: "text", default: "created_at", required: true },
    ],
  ),

  "database-migration-generator": fromSqlForm(
    (opts) => {
      const dialect = getDialect(opts);
      const version = (opts.str("migrationVersion", "V20261223_01") ?? "V20261223_01").replace(/[^A-Za-z0-9_]/g, "");
      const description = (opts.str("description", "add_customer_phone") ?? "add_customer_phone").replace(/[\r\n]/g, "");
      const table = opts.str("tableName", "customers") ?? "customers";
      const column = opts.str("columnName", "phone") ?? "phone";
      const colType = mapSqlType(opts.str("columnType", "varchar(32)") ?? "varchar(32)", dialect).type;
      const qT = quoteQualified(table, dialect);
      const qC = quoteIdent(column, dialect);

      const up =
        dialect === "oracle" || dialect === "sqlserver"
          ? `ALTER TABLE ${qT} ADD ${qC} ${colType};`
          : `ALTER TABLE ${qT} ADD COLUMN ${qC} ${colType};`;
      const down = `ALTER TABLE ${qT} DROP COLUMN ${qC};`;
      const sql = [
        `-- Migration: ${version}__${description}.sql`,
        `-- Dialect:   ${DIALECT_SPECS[dialect].label}`,
        ``,
        `-- === UP ===`,
        `BEGIN;`,
        up,
        `COMMIT;`,
        ``,
        `-- === DOWN (Rollback - review before executing) ===`,
        `-- BEGIN;`,
        `-- ${down}`,
        `-- COMMIT;`,
      ].join("\n");
      return sqlText(sql, `${version}__${description}.sql`, { dialect, version });
    },
    [
      dialectOpt(),
      { name: "migrationVersion", type: "text", default: "V20261223_01" },
      { name: "description", type: "text", default: "add_customer_phone" },
      { name: "tableName", type: "text", default: "customers", required: true },
      { name: "columnName", type: "text", default: "phone", required: true },
      { name: "columnType", type: "text", default: "varchar(32)" },
    ],
  ),
};
