/* Group 3: Query Generators (25 tools) with dialect-specific syntax and shared injection-safe quoting. */
import { ClientToolError } from "../../shared/report";
import { runtimeT } from "@/i18n/runtime";
import { DIALECT_SPECS, formatPagination, quoteIdent, quoteLiteral, quoteQualified } from "../core/dialects";
import { destructiveHeader, dialectOpt, fromSqlForm, getDialect, splitList, sqlText, type SqlTool } from "../core/spec";

function parseJsonRows(raw: string): Record<string, unknown>[] {
  try {
    const parsed = JSON.parse(raw) as unknown;
    const arr = Array.isArray(parsed) ? parsed : [parsed];
    const rows = arr.filter((r): r is Record<string, unknown> => Boolean(r) && typeof r === "object" && !Array.isArray(r));
    if (rows.length === 0) throw new Error("empty");
    return rows;
  } catch {
    throw new ClientToolError("INVALID_JSON_ROWS", runtimeT("sqlTools.errors.invalidJsonRows"));
  }
}

export const queryGenTools: Record<string, SqlTool> = {
  "select-query-generator": fromSqlForm(
    (opts) => {
      const dialect = getDialect(opts);
      const table = opts.str("table", "users") ?? "users";
      const columns = splitList(opts.str("columns", "id, email, full_name, created_at"), ["*"]);
      const whereCol = (opts.str("whereColumn", "active") ?? "").trim();
      const whereVal = opts.str("whereValue", "true") ?? "";
      const orderBy = (opts.str("orderBy", "created_at") ?? "").trim();
      const orderDir = opts.choice("orderDirection", ["ASC", "DESC"] as const, "DESC");
      const limit = opts.int("limit", 50, 1, 10000);
      const distinct = opts.bool("distinct", false);

      const colsSql = columns.map((c) => (c === "*" ? "*" : quoteIdent(c, dialect))).join(", ");
      const lines = [`SELECT ${distinct ? "DISTINCT " : ""}${colsSql}`, `FROM ${quoteQualified(table, dialect)}`];
      if (whereCol) {
        const val =
          whereVal === "true"
            ? DIALECT_SPECS[dialect].boolTrue
            : whereVal === "false"
              ? DIALECT_SPECS[dialect].boolFalse
              : /^-?\d+(\.\d+)?$/.test(whereVal)
                ? whereVal
                : quoteLiteral(whereVal, dialect);
        lines.push(`WHERE ${quoteIdent(whereCol, dialect)} = ${val}`);
      }
      if (orderBy) lines.push(`ORDER BY ${quoteIdent(orderBy, dialect)} ${orderDir}`);
      else if (dialect === "sqlserver") lines.push("ORDER BY (SELECT NULL)");
      lines.push(formatPagination(limit, 0, dialect));
      return sqlText(lines.join("\n") + ";", "select.sql", { dialect, table });
    },
    [
      dialectOpt(),
      { name: "table", type: "text", default: "users", required: true },
      { name: "columns", type: "text", default: "id, email, full_name, created_at" },
      { name: "distinct", type: "boolean", default: false },
      { name: "whereColumn", type: "text", default: "active" },
      { name: "whereValue", type: "text", default: "true" },
      { name: "orderBy", type: "text", default: "created_at" },
      { name: "orderDirection", type: "select", default: "DESC", options: [{ value: "ASC" }, { value: "DESC" }] },
      { name: "limit", type: "number", default: 50, min: 1, max: 10000 },
    ],
  ),

  "insert-query-generator": fromSqlForm(
    (opts) => {
      const dialect = getDialect(opts);
      const table = opts.str("table", "users") ?? "users";
      const columns = splitList(opts.str("columns", "email, full_name, status"), ["email", "full_name"]);
      const values = splitList(opts.str("values", "sokha@example.com, Sokha Chan, active"));
      const returning = opts.bool("returning", false);

      const colsSql = columns.map((c) => quoteIdent(c, dialect)).join(", ");
      const valsSql = columns
        .map((_, idx) => {
          const v = values[idx] ?? "";
          if (v.toUpperCase() === "NULL") return "NULL";
          if (/^-?\d+(\.\d+)?$/.test(v)) return v;
          return quoteLiteral(v, dialect);
        })
        .join(", ");
      let sql = `INSERT INTO ${quoteQualified(table, dialect)} (${colsSql})`;
      if (returning && dialect === "sqlserver") {
        sql += `\nOUTPUT INSERTED.*\nVALUES (${valsSql});`;
      } else if (returning && DIALECT_SPECS[dialect].supportsReturning) {
        sql += `\nVALUES (${valsSql})\nRETURNING *;`;
      } else {
        sql += `\nVALUES (${valsSql});`;
      }
      return sqlText(sql, "insert.sql", { dialect, table });
    },
    [
      dialectOpt(),
      { name: "table", type: "text", default: "users", required: true },
      { name: "columns", type: "text", default: "email, full_name, status", required: true },
      { name: "values", type: "text", default: "sokha@example.com, Sokha Chan, active" },
      { name: "returning", type: "boolean", default: false },
    ],
  ),

  "update-query-generator": fromSqlForm(
    (opts) => {
      const dialect = getDialect(opts);
      const table = opts.str("table", "users") ?? "users";
      const setColumn = opts.str("setColumn", "status") ?? "status";
      const setValue = opts.str("setValue", "verified") ?? "verified";
      const whereColumn = ("whereColumn" in opts.raw ? String(opts.raw.whereColumn ?? "") : "id").trim();
      const whereValue = "whereValue" in opts.raw ? String(opts.raw.whereValue ?? "") : "42";
      const returning = opts.bool("returning", false);

      const qTable = quoteQualified(table, dialect);
      const setValSql = /^-?\d+(\.\d+)?$/.test(setValue) ? setValue : quoteLiteral(setValue, dialect);
      const lines = [`UPDATE ${qTable}`, `SET ${quoteIdent(setColumn, dialect)} = ${setValSql}`];
      let prefix = "";
      if (whereColumn) {
        const wVal = /^-?\d+(\.\d+)?$/.test(whereValue) ? whereValue : quoteLiteral(whereValue, dialect);
        lines.push(`WHERE ${quoteIdent(whereColumn, dialect)} = ${wVal}`);
      } else {
        prefix = destructiveHeader("UPDATE WITHOUT WHERE", table, `SELECT COUNT(*) FROM ${qTable};`);
      }
      if (returning && DIALECT_SPECS[dialect].supportsReturning) lines.push("RETURNING *");
      return sqlText(`${prefix}${lines.join("\n")};`, "update.sql", { dialect, table, destructive: !whereColumn });
    },
    [
      dialectOpt(),
      { name: "table", type: "text", default: "users", required: true },
      { name: "setColumn", type: "text", default: "status", required: true },
      { name: "setValue", type: "text", default: "verified" },
      { name: "whereColumn", type: "text", default: "id" },
      { name: "whereValue", type: "text", default: "42" },
      { name: "returning", type: "boolean", default: false },
    ],
  ),

  "delete-query-generator": fromSqlForm(
    (opts) => {
      const dialect = getDialect(opts);
      const table = opts.str("table", "sessions") ?? "sessions";
      const whereColumn = ("whereColumn" in opts.raw ? String(opts.raw.whereColumn ?? "") : "expired").trim();
      const whereValue = "whereValue" in opts.raw ? String(opts.raw.whereValue ?? "") : "true";
      const qTable = quoteQualified(table, dialect);

      let whereClause = "";
      if (whereColumn) {
        const wVal =
          whereValue === "true"
            ? DIALECT_SPECS[dialect].boolTrue
            : whereValue === "false"
              ? DIALECT_SPECS[dialect].boolFalse
              : /^-?\d+(\.\d+)?$/.test(whereValue)
                ? whereValue
                : quoteLiteral(whereValue, dialect);
        whereClause = `WHERE ${quoteIdent(whereColumn, dialect)} = ${wVal}`;
      }
      const preview = whereClause ? `SELECT * FROM ${qTable} ${whereClause};` : `SELECT COUNT(*) FROM ${qTable};`;
      const header = destructiveHeader(whereClause ? "DELETE" : "DELETE WITHOUT WHERE", table, preview);
      const stmt = whereClause ? `DELETE FROM ${qTable}\n${whereClause};` : `DELETE FROM ${qTable};`;
      return sqlText(`${header}${stmt}`, "delete.sql", { dialect, table, destructive: true });
    },
    [
      dialectOpt(),
      { name: "table", type: "text", default: "sessions", required: true },
      { name: "whereColumn", type: "text", default: "expired" },
      { name: "whereValue", type: "text", default: "true" },
    ],
  ),

  "upsert-query-generator": fromSqlForm(
    (opts) => {
      const dialect = getDialect(opts);
      const table = opts.str("table", "products") ?? "products";
      const conflictColumns = splitList(opts.str("conflictColumns", "sku"), ["sku"]);
      const columns = splitList(opts.str("columns", "sku, name, price"), ["sku", "name", "price"]);
      const values = splitList(opts.str("values", "SKU-100, Mechanical Keyboard, 89.50"));
      const qTable = quoteQualified(table, dialect);
      const qCols = columns.map((c) => quoteIdent(c, dialect));
      const vals = columns.map((_, idx) => {
        const v = values[idx] ?? "";
        return /^-?\d+(\.\d+)?$/.test(v) ? v : quoteLiteral(v, dialect);
      });
      const updateCols = columns.filter((c) => !conflictColumns.includes(c));
      const style = DIALECT_SPECS[dialect].upsertStyle;

      let sql: string;
      if (style === "on_conflict") {
        const conflictSql = conflictColumns.map((c) => quoteIdent(c, dialect)).join(", ");
        const updates =
          updateCols.length > 0
            ? `DO UPDATE SET\n  ${updateCols.map((c) => `${quoteIdent(c, dialect)} = EXCLUDED.${quoteIdent(c, dialect)}`).join(",\n  ")}`
            : "DO NOTHING";
        sql = `INSERT INTO ${qTable} (${qCols.join(", ")})\nVALUES (${vals.join(", ")})\nON CONFLICT (${conflictSql})\n${updates};`;
      } else if (style === "on_duplicate_key") {
        const updates =
          updateCols.length > 0
            ? updateCols.map((c) => `${quoteIdent(c, dialect)} = new_row.${quoteIdent(c, dialect)}`).join(",\n  ")
            : `${quoteIdent(conflictColumns[0], dialect)} = ${quoteIdent(conflictColumns[0], dialect)}`;
        sql = `INSERT INTO ${qTable} (${qCols.join(", ")})\nVALUES (${vals.join(", ")}) AS new_row\nON DUPLICATE KEY UPDATE\n  ${updates};`;
      } else {
        const srcCols = columns.map((c, i) => `${vals[i]} AS ${quoteIdent(c, dialect)}`).join(", ");
        const fromSrc = dialect === "oracle" ? `SELECT ${srcCols} FROM DUAL` : `SELECT ${srcCols}`;
        const onCond = conflictColumns.map((c) => `t.${quoteIdent(c, dialect)} = s.${quoteIdent(c, dialect)}`).join(" AND ");
        const setClause = (updateCols.length ? updateCols : columns)
          .map((c) => `t.${quoteIdent(c, dialect)} = s.${quoteIdent(c, dialect)}`)
          .join(", ");
        sql = [
          `MERGE INTO ${qTable} t`,
          `USING (${fromSrc}) s`,
          `ON (${onCond})`,
          `WHEN MATCHED THEN`,
          `  UPDATE SET ${setClause}`,
          `WHEN NOT MATCHED THEN`,
          `  INSERT (${qCols.join(", ")})`,
          `  VALUES (${qCols.map((c) => `s.${c}`).join(", ")});`,
        ].join("\n");
      }
      return sqlText(sql, "upsert.sql", { dialect, table, style });
    },
    [
      dialectOpt(),
      { name: "table", type: "text", default: "products", required: true },
      { name: "conflictColumns", type: "text", default: "sku", required: true },
      { name: "columns", type: "text", default: "sku, name, price", required: true },
      { name: "values", type: "text", default: "SKU-100, Mechanical Keyboard, 89.50" },
    ],
  ),

  "merge-query-generator": fromSqlForm(
    (opts) => {
      const dialect = getDialect(opts);
      const targetTable = opts.str("targetTable", "inventory") ?? "inventory";
      const sourceTable = opts.str("sourceTable", "inventory_staging") ?? "inventory_staging";
      const joinKey = opts.str("joinKey", "sku") ?? "sku";
      const updateColumns = splitList(opts.str("updateColumns", "quantity, updated_at"), ["quantity"]);
      const deleteUnmatched = opts.bool("deleteUnmatched", false);

      const qT = quoteQualified(targetTable, dialect);
      const qS = quoteQualified(sourceTable, dialect);
      const qK = quoteIdent(joinKey, dialect);

      if (dialect === "mysql" || dialect === "mariadb" || dialect === "sqlite") {
        const cols = [joinKey, ...updateColumns];
        const qCols = cols.map((c) => quoteIdent(c, dialect));
        const suffix =
          dialect === "sqlite"
            ? `ON CONFLICT (${qK}) DO UPDATE SET ${updateColumns.map((c) => `${quoteIdent(c, dialect)} = excluded.${quoteIdent(c, dialect)}`).join(", ")}`
            : `ON DUPLICATE KEY UPDATE ${updateColumns.map((c) => `${quoteIdent(c, dialect)} = VALUES(${quoteIdent(c, dialect)})`).join(", ")}`;
        // SQLite needs a WHERE clause to disambiguate UPSERT from a JOIN ... ON clause.
        const filter = dialect === "sqlite" ? "\nWHERE true" : "";
        const sql = `-- Note: ${DIALECT_SPECS[dialect].label} does not implement SQL MERGE; emitting equivalent INSERT ... SELECT upsert.\nINSERT INTO ${qT} (${qCols.join(", ")})\nSELECT ${qCols.join(", ")} FROM ${qS}${filter}\n${suffix};`;
        return sqlText(sql, "merge.sql", { dialect, emulated: true });
      }

      const allCols = [joinKey, ...updateColumns];
      const qAll = allCols.map((c) => quoteIdent(c, dialect));
      const lines = [
        `MERGE INTO ${qT} AS target`,
        `USING ${qS} AS source`,
        `  ON target.${qK} = source.${qK}`,
        `WHEN MATCHED THEN`,
        `  UPDATE SET ${updateColumns.map((c) => `${quoteIdent(c, dialect)} = source.${quoteIdent(c, dialect)}`).join(", ")}`,
        `WHEN NOT MATCHED THEN`,
        `  INSERT (${qAll.join(", ")})`,
        `  VALUES (${qAll.map((c) => `source.${c}`).join(", ")})`,
      ];
      if (deleteUnmatched) {
        lines.push(
          dialect === "oracle"
            ? "  -- Oracle handles deletes inside WHEN MATCHED THEN UPDATE ... DELETE WHERE ..."
            : "WHEN NOT MATCHED BY SOURCE THEN\n  DELETE",
        );
      }
      const header = deleteUnmatched ? destructiveHeader("MERGE WITH DELETE", targetTable) : "";
      return sqlText(`${header}${lines.join("\n")};`, "merge.sql", { dialect, targetTable, sourceTable });
    },
    [
      dialectOpt(),
      { name: "targetTable", type: "text", default: "inventory", required: true },
      { name: "sourceTable", type: "text", default: "inventory_staging", required: true },
      { name: "joinKey", type: "text", default: "sku", required: true },
      { name: "updateColumns", type: "text", default: "quantity, updated_at" },
      { name: "deleteUnmatched", type: "boolean", default: false },
    ],
  ),

  "join-query-generator": fromSqlForm(
    (opts) => {
      const dialect = getDialect(opts);
      const leftTable = opts.str("leftTable", "orders") ?? "orders";
      const rightTable = opts.str("rightTable", "customers") ?? "customers";
      const joinType = opts.choice("joinType", ["INNER", "LEFT", "RIGHT", "FULL OUTER", "CROSS"] as const, "INNER");
      const leftKey = opts.str("leftKey", "customer_id") ?? "customer_id";
      const rightKey = opts.str("rightKey", "id") ?? "id";
      const columns = splitList(opts.str("columns", "l.id, l.total_amount, r.full_name"), ["l.*", "r.*"]);

      const qL = quoteQualified(leftTable, dialect);
      const qR = quoteQualified(rightTable, dialect);
      const qCols = columns
        .map((c) => {
          const m = /^(l|r)\.([A-Za-z_][A-Za-z0-9_]*|\*)$/.exec(c);
          if (m) return `${m[1]}.${m[2] === "*" ? "*" : quoteIdent(m[2], dialect)}`;
          return quoteIdent(c, dialect);
        })
        .join(", ");

      if (joinType === "FULL OUTER" && !DIALECT_SPECS[dialect].supportsFullOuterJoin) {
        const sql = [
          `-- ${DIALECT_SPECS[dialect].label} emulates FULL OUTER JOIN via LEFT JOIN UNION ALL RIGHT JOIN`,
          `SELECT ${qCols}`,
          `FROM ${qL} l`,
          `LEFT JOIN ${qR} r ON l.${quoteIdent(leftKey, dialect)} = r.${quoteIdent(rightKey, dialect)}`,
          `UNION ALL`,
          `SELECT ${qCols}`,
          `FROM ${qL} l`,
          `RIGHT JOIN ${qR} r ON l.${quoteIdent(leftKey, dialect)} = r.${quoteIdent(rightKey, dialect)}`,
          `WHERE l.${quoteIdent(leftKey, dialect)} IS NULL;`,
        ].join("\n");
        return sqlText(sql, "join.sql", { dialect, joinType, emulated: true });
      }

      const joinLine =
        joinType === "CROSS"
          ? `CROSS JOIN ${qR} r`
          : `${joinType} JOIN ${qR} r ON l.${quoteIdent(leftKey, dialect)} = r.${quoteIdent(rightKey, dialect)}`;
      return sqlText(`SELECT ${qCols}\nFROM ${qL} l\n${joinLine};`, "join.sql", { dialect, joinType });
    },
    [
      dialectOpt(),
      { name: "leftTable", type: "text", default: "orders", required: true },
      { name: "rightTable", type: "text", default: "customers", required: true },
      {
        name: "joinType",
        type: "select",
        default: "INNER",
        options: [{ value: "INNER" }, { value: "LEFT" }, { value: "RIGHT" }, { value: "FULL OUTER" }, { value: "CROSS" }],
      },
      { name: "leftKey", type: "text", default: "customer_id" },
      { name: "rightKey", type: "text", default: "id" },
      { name: "columns", type: "text", default: "l.id, l.total_amount, r.full_name" },
    ],
  ),

  "union-query-generator": fromSqlForm(
    (opts) => {
      const dialect = getDialect(opts);
      const firstTable = opts.str("firstTable", "orders_2025") ?? "orders_2025";
      const secondTable = opts.str("secondTable", "orders_2026") ?? "orders_2026";
      const columns = splitList(opts.str("columns", "id, customer_id, total_amount"), ["id"]);
      const setOp = opts.choice("operator", ["UNION ALL", "UNION", "INTERSECT", "EXCEPT"] as const, "UNION ALL");
      const orderBy = (opts.str("orderBy", "id") ?? "").trim();

      const op = setOp === "EXCEPT" && dialect === "oracle" ? "MINUS" : setOp;
      const qCols = columns.map((c) => quoteIdent(c, dialect)).join(", ");
      const lines = [
        `SELECT ${qCols} FROM ${quoteQualified(firstTable, dialect)}`,
        op,
        `SELECT ${qCols} FROM ${quoteQualified(secondTable, dialect)}`,
      ];
      if (orderBy) lines.push(`ORDER BY ${quoteIdent(orderBy, dialect)}`);
      return sqlText(lines.join("\n") + ";", "union.sql", { dialect, operator: op });
    },
    [
      dialectOpt(),
      { name: "firstTable", type: "text", default: "orders_2025", required: true },
      { name: "secondTable", type: "text", default: "orders_2026", required: true },
      { name: "columns", type: "text", default: "id, customer_id, total_amount" },
      {
        name: "operator",
        type: "select",
        default: "UNION ALL",
        options: [{ value: "UNION ALL" }, { value: "UNION" }, { value: "INTERSECT" }, { value: "EXCEPT" }],
      },
      { name: "orderBy", type: "text", default: "id" },
    ],
  ),

  "group-by-query-generator": fromSqlForm(
    (opts) => {
      const dialect = getDialect(opts);
      const table = opts.str("table", "orders") ?? "orders";
      const groupColumns = splitList(opts.str("groupColumns", "status, currency"), ["status"]);
      const metricColumn = opts.str("metricColumn", "total_amount") ?? "total_amount";
      const aggFn = opts.choice("aggregate", ["SUM", "COUNT", "AVG", "MIN", "MAX"] as const, "SUM");
      const mode = opts.choice("groupingMode", ["STANDARD", "ROLLUP", "CUBE"] as const, "STANDARD");

      const qGroups = groupColumns.map((c) => quoteIdent(c, dialect)).join(", ");
      const qMetric = quoteIdent(metricColumn, dialect);
      const alias = quoteIdent(`${aggFn.toLowerCase()}_${metricColumn}`, dialect);
      let groupClause = `GROUP BY ${qGroups}`;
      if (mode === "ROLLUP") {
        groupClause = dialect === "mysql" || dialect === "mariadb" ? `GROUP BY ${qGroups} WITH ROLLUP` : `GROUP BY ROLLUP (${qGroups})`;
      } else if (mode === "CUBE") {
        groupClause =
          dialect === "mysql" || dialect === "sqlite"
            ? `-- Note: ${DIALECT_SPECS[dialect].label} does not support CUBE; using standard GROUP BY\nGROUP BY ${qGroups}`
            : `GROUP BY CUBE (${qGroups})`;
      }
      const sql = `SELECT ${qGroups}, ${aggFn}(${qMetric}) AS ${alias}\nFROM ${quoteQualified(table, dialect)}\n${groupClause}\nORDER BY ${alias} DESC;`;
      return sqlText(sql, "group-by.sql", { dialect, table, mode });
    },
    [
      dialectOpt(),
      { name: "table", type: "text", default: "orders", required: true },
      { name: "groupColumns", type: "text", default: "status, currency", required: true },
      { name: "metricColumn", type: "text", default: "total_amount" },
      {
        name: "aggregate",
        type: "select",
        default: "SUM",
        options: [{ value: "SUM" }, { value: "COUNT" }, { value: "AVG" }, { value: "MIN" }, { value: "MAX" }],
      },
      {
        name: "groupingMode",
        type: "select",
        default: "STANDARD",
        options: [{ value: "STANDARD" }, { value: "ROLLUP" }, { value: "CUBE" }],
      },
    ],
  ),

  "having-query-generator": fromSqlForm(
    (opts) => {
      const dialect = getDialect(opts);
      const table = opts.str("table", "orders") ?? "orders";
      const groupColumn = opts.str("groupColumn", "customer_id") ?? "customer_id";
      const aggFn = opts.choice("aggregate", ["COUNT", "SUM", "AVG", "MAX", "MIN"] as const, "SUM");
      const metricColumn = opts.str("metricColumn", "total_amount") ?? "total_amount";
      const operator = opts.choice("operator", [">", ">=", "=", "<", "<="] as const, ">=");
      const threshold = opts.num("threshold", 1000);

      const qGroup = quoteIdent(groupColumn, dialect);
      const expr = aggFn === "COUNT" && metricColumn === "*" ? "COUNT(*)" : `${aggFn}(${quoteIdent(metricColumn, dialect)})`;
      const sql = [
        `SELECT ${qGroup}, ${expr} AS ${quoteIdent("metric_value", dialect)}`,
        `FROM ${quoteQualified(table, dialect)}`,
        `GROUP BY ${qGroup}`,
        `HAVING ${expr} ${operator} ${threshold}`,
        `ORDER BY ${quoteIdent("metric_value", dialect)} DESC;`,
      ].join("\n");
      return sqlText(sql, "having.sql", { dialect, table });
    },
    [
      dialectOpt(),
      { name: "table", type: "text", default: "orders", required: true },
      { name: "groupColumn", type: "text", default: "customer_id", required: true },
      {
        name: "aggregate",
        type: "select",
        default: "SUM",
        options: [{ value: "COUNT" }, { value: "SUM" }, { value: "AVG" }, { value: "MAX" }, { value: "MIN" }],
      },
      { name: "metricColumn", type: "text", default: "total_amount" },
      {
        name: "operator",
        type: "select",
        default: ">=",
        options: [{ value: ">" }, { value: ">=" }, { value: "=" }, { value: "<" }, { value: "<=" }],
      },
      { name: "threshold", type: "number", default: 1000 },
    ],
  ),

  "subquery-generator": fromSqlForm(
    (opts) => {
      const dialect = getDialect(opts);
      const outerTable = opts.str("outerTable", "customers") ?? "customers";
      const innerTable = opts.str("innerTable", "orders") ?? "orders";
      const outerKey = opts.str("outerKey", "id") ?? "id";
      const innerKey = opts.str("innerKey", "customer_id") ?? "customer_id";
      const kind = opts.choice("subqueryType", ["IN", "SCALAR", "DERIVED_TABLE", "CORRELATED"] as const, "IN");

      const qO = quoteQualified(outerTable, dialect);
      const qI = quoteQualified(innerTable, dialect);
      const qOK = quoteIdent(outerKey, dialect);
      const qIK = quoteIdent(innerKey, dialect);
      let sql: string;
      if (kind === "IN") {
        sql = `SELECT o.*\nFROM ${qO} o\nWHERE o.${qOK} IN (\n  SELECT i.${qIK}\n  FROM ${qI} i\n  WHERE i.${qIK} IS NOT NULL\n);`;
      } else if (kind === "SCALAR") {
        sql = `SELECT o.${qOK},\n  (SELECT COUNT(*) FROM ${qI} i WHERE i.${qIK} = o.${qOK}) AS ${quoteIdent("related_count", dialect)}\nFROM ${qO} o;`;
      } else if (kind === "DERIVED_TABLE") {
        sql = `SELECT o.${qOK}, agg.${quoteIdent("row_count", dialect)}\nFROM ${qO} o\nJOIN (\n  SELECT ${qIK}, COUNT(*) AS ${quoteIdent("row_count", dialect)}\n  FROM ${qI}\n  GROUP BY ${qIK}\n) agg ON agg.${qIK} = o.${qOK};`;
      } else {
        sql = `SELECT o.*\nFROM ${qO} o\nWHERE EXISTS (\n  SELECT 1\n  FROM ${qI} i\n  WHERE i.${qIK} = o.${qOK}\n);`;
      }
      return sqlText(sql, "subquery.sql", { dialect, subqueryType: kind });
    },
    [
      dialectOpt(),
      { name: "outerTable", type: "text", default: "customers", required: true },
      { name: "innerTable", type: "text", default: "orders", required: true },
      { name: "outerKey", type: "text", default: "id" },
      { name: "innerKey", type: "text", default: "customer_id" },
      {
        name: "subqueryType",
        type: "select",
        default: "IN",
        options: [{ value: "IN" }, { value: "SCALAR" }, { value: "DERIVED_TABLE" }, { value: "CORRELATED" }],
      },
    ],
  ),

  "cte-query-generator": fromSqlForm(
    (opts) => {
      const dialect = getDialect(opts);
      const cteName = opts.str("cteName", "recent_orders") ?? "recent_orders";
      const table = opts.str("table", "orders") ?? "orders";
      const columns = splitList(opts.str("columns", "id, customer_id, total_amount"), ["id"]);
      const filterColumn = opts.str("filterColumn", "status") ?? "status";
      const filterValue = opts.str("filterValue", "paid") ?? "paid";

      const qCte = quoteIdent(cteName, dialect);
      const qCols = columns.map((c) => quoteIdent(c, dialect)).join(", ");
      const sql = [
        `WITH ${qCte} AS (`,
        `  SELECT ${qCols}`,
        `  FROM ${quoteQualified(table, dialect)}`,
        `  WHERE ${quoteIdent(filterColumn, dialect)} = ${quoteLiteral(filterValue, dialect)}`,
        `)`,
        `SELECT ${qCols}`,
        `FROM ${qCte};`,
      ].join("\n");
      return sqlText(sql, "cte.sql", { dialect, cteName });
    },
    [
      dialectOpt(),
      { name: "cteName", type: "text", default: "recent_orders", required: true },
      { name: "table", type: "text", default: "orders", required: true },
      { name: "columns", type: "text", default: "id, customer_id, total_amount" },
      { name: "filterColumn", type: "text", default: "status" },
      { name: "filterValue", type: "text", default: "paid" },
    ],
  ),

  "recursive-cte-generator": fromSqlForm(
    (opts) => {
      const dialect = getDialect(opts);
      const table = opts.str("table", "categories") ?? "categories";
      const idCol = opts.str("idColumn", "id") ?? "id";
      const parentCol = opts.str("parentColumn", "parent_id") ?? "parent_id";
      const nameCol = opts.str("nameColumn", "name") ?? "name";
      const maxDepth = opts.int("maxDepth", 10, 1, 100);

      const qT = quoteQualified(table, dialect);
      const qId = quoteIdent(idCol, dialect);
      const qParent = quoteIdent(parentCol, dialect);
      const qName = quoteIdent(nameCol, dialect);
      const withKw = dialect === "sqlserver" || dialect === "oracle" ? "WITH" : "WITH RECURSIVE";
      const qTree = quoteIdent("hierarchy_tree", dialect);
      const qDepth = quoteIdent("depth", dialect);
      const sql = [
        `${withKw} ${qTree} (${qId}, ${qParent}, ${qName}, ${qDepth}) AS (`,
        `  SELECT ${qId}, ${qParent}, ${qName}, 0 AS ${qDepth}`,
        `  FROM ${qT}`,
        `  WHERE ${qParent} IS NULL`,
        `  UNION ALL`,
        `  SELECT c.${qId}, c.${qParent}, c.${qName}, t.${qDepth} + 1`,
        `  FROM ${qT} c`,
        `  INNER JOIN ${qTree} t ON c.${qParent} = t.${qId}`,
        `  WHERE t.${qDepth} < ${maxDepth}`,
        `)`,
        `SELECT ${qId}, ${qParent}, ${qName}, ${qDepth}`,
        `FROM ${qTree}`,
        `ORDER BY ${qDepth}, ${qId};`,
      ].join("\n");
      return sqlText(sql, "recursive-cte.sql", { dialect, table, maxDepth });
    },
    [
      dialectOpt(),
      { name: "table", type: "text", default: "categories", required: true },
      { name: "idColumn", type: "text", default: "id" },
      { name: "parentColumn", type: "text", default: "parent_id" },
      { name: "nameColumn", type: "text", default: "name" },
      { name: "maxDepth", type: "number", default: 10, min: 1, max: 100 },
    ],
  ),

  "window-function-generator": fromSqlForm(
    (opts) => {
      const dialect = getDialect(opts);
      const table = opts.str("table", "orders") ?? "orders";
      const fn = opts.choice(
        "windowFunction",
        ["ROW_NUMBER", "RANK", "DENSE_RANK", "SUM", "AVG", "LAG", "LEAD", "NTILE"] as const,
        "ROW_NUMBER",
      );
      const targetColumn = opts.str("targetColumn", "total_amount") ?? "total_amount";
      const partitionBy = (opts.str("partitionBy", "customer_id") ?? "").trim();
      const orderBy = opts.str("orderBy", "created_at") ?? "created_at";
      const orderDir = opts.choice("orderDirection", ["ASC", "DESC"] as const, "DESC");

      const qTarget = quoteIdent(targetColumn, dialect);
      const fnExpr =
        fn === "ROW_NUMBER" || fn === "RANK" || fn === "DENSE_RANK" ? `${fn}()` : fn === "NTILE" ? "NTILE(4)" : `${fn}(${qTarget})`;
      const overParts: string[] = [];
      if (partitionBy)
        overParts.push(
          `PARTITION BY ${splitList(partitionBy)
            .map((c) => quoteIdent(c, dialect))
            .join(", ")}`,
        );
      overParts.push(`ORDER BY ${quoteIdent(orderBy, dialect)} ${orderDir}`);
      const alias = quoteIdent(`${fn.toLowerCase()}_val`, dialect);
      const selectCols = partitionBy
        ? `${splitList(partitionBy)
            .map((c) => quoteIdent(c, dialect))
            .join(", ")}, ${qTarget}`
        : qTarget;
      const sql = `SELECT ${selectCols},\n  ${fnExpr} OVER (${overParts.join(" ")}) AS ${alias}\nFROM ${quoteQualified(table, dialect)};`;
      return sqlText(sql, "window.sql", { dialect, windowFunction: fn });
    },
    [
      dialectOpt(),
      { name: "table", type: "text", default: "orders", required: true },
      {
        name: "windowFunction",
        type: "select",
        default: "ROW_NUMBER",
        options: [
          { value: "ROW_NUMBER" },
          { value: "RANK" },
          { value: "DENSE_RANK" },
          { value: "SUM" },
          { value: "AVG" },
          { value: "LAG" },
          { value: "LEAD" },
          { value: "NTILE" },
        ],
      },
      { name: "targetColumn", type: "text", default: "total_amount" },
      { name: "partitionBy", type: "text", default: "customer_id" },
      { name: "orderBy", type: "text", default: "created_at" },
      { name: "orderDirection", type: "select", default: "DESC", options: [{ value: "ASC" }, { value: "DESC" }] },
    ],
  ),

  "pagination-query-generator": fromSqlForm(
    (opts) => {
      const dialect = getDialect(opts);
      const table = opts.str("table", "orders") ?? "orders";
      const columns = splitList(opts.str("columns", "id, created_at, total_amount"), ["id"]);
      const orderBy = opts.str("orderBy", "id") ?? "id";
      const page = opts.int("page", 2, 1, 100000);
      const pageSize = opts.int("pageSize", 20, 1, 1000);
      const mode = opts.choice("mode", ["offset", "keyset"] as const, "offset");
      const lastCursor = opts.str("lastCursor", "100") ?? "100";

      const qTable = quoteQualified(table, dialect);
      const qCols = columns.map((c) => quoteIdent(c, dialect)).join(", ");
      const qOrd = quoteIdent(orderBy, dialect);
      const offset = (page - 1) * pageSize;

      if (mode === "keyset") {
        const cursorVal = /^-?\d+(\.\d+)?$/.test(lastCursor) ? lastCursor : quoteLiteral(lastCursor, dialect);
        const sql =
          [
            `SELECT ${qCols}`,
            `FROM ${qTable}`,
            `WHERE ${qOrd} > ${cursorVal}`,
            `ORDER BY ${qOrd} ASC`,
            formatPagination(pageSize, 0, dialect),
          ].join("\n") + ";";
        return sqlText(sql, "pagination-keyset.sql", { dialect, mode, pageSize });
      }

      const sql =
        [`SELECT ${qCols}`, `FROM ${qTable}`, `ORDER BY ${qOrd} ASC`, formatPagination(pageSize, offset, dialect)].join("\n") + ";";
      return sqlText(sql, "pagination.sql", { dialect, mode, page, pageSize, offset });
    },
    [
      dialectOpt(),
      { name: "table", type: "text", default: "orders", required: true },
      { name: "columns", type: "text", default: "id, created_at, total_amount" },
      { name: "orderBy", type: "text", default: "id", required: true },
      { name: "mode", type: "select", default: "offset", options: [{ value: "offset" }, { value: "keyset" }] },
      { name: "page", type: "number", default: 2, min: 1, max: 100000 },
      { name: "pageSize", type: "number", default: 20, min: 1, max: 1000 },
      { name: "lastCursor", type: "text", default: "100" },
    ],
  ),

  "aggregate-query-generator": fromSqlForm(
    (opts) => {
      const dialect = getDialect(opts);
      const table = opts.str("table", "orders") ?? "orders";
      const metricColumn = opts.str("metricColumn", "total_amount") ?? "total_amount";
      const groupBy = (opts.str("groupBy", "currency") ?? "").trim();

      const qM = quoteIdent(metricColumn, dialect);
      const selectParts = [
        ...(groupBy ? [quoteIdent(groupBy, dialect)] : []),
        `COUNT(*) AS ${quoteIdent("row_count", dialect)}`,
        `SUM(${qM}) AS ${quoteIdent("total_sum", dialect)}`,
        `AVG(${qM}) AS ${quoteIdent("avg_value", dialect)}`,
        `MIN(${qM}) AS ${quoteIdent("min_value", dialect)}`,
        `MAX(${qM}) AS ${quoteIdent("max_value", dialect)}`,
      ];
      const lines = [`SELECT\n  ${selectParts.join(",\n  ")}`, `FROM ${quoteQualified(table, dialect)}`];
      if (groupBy) lines.push(`GROUP BY ${quoteIdent(groupBy, dialect)}`);
      return sqlText(lines.join("\n") + ";", "aggregate.sql", { dialect, table });
    },
    [
      dialectOpt(),
      { name: "table", type: "text", default: "orders", required: true },
      { name: "metricColumn", type: "text", default: "total_amount", required: true },
      { name: "groupBy", type: "text", default: "currency" },
    ],
  ),

  "case-when-generator": fromSqlForm(
    (opts) => {
      const dialect = getDialect(opts);
      const table = opts.str("table", "orders") ?? "orders";
      const column = opts.str("column", "total_amount") ?? "total_amount";
      const alias = opts.str("alias", "order_tier") ?? "order_tier";
      const rulesRaw = opts.str("rules", ">= 1000 => enterprise\n>= 100 => standard\n< 100 => small") ?? "";
      const elseLabel = opts.str("elseValue", "unknown") ?? "unknown";

      const qCol = quoteIdent(column, dialect);
      const whenLines = rulesRaw
        .split(/\n+/)
        .map((l) => l.trim())
        .filter(Boolean)
        .map((line) => {
          const [condPart, resultPart] = line.split("=>").map((s) => s.trim());
          const opMatch = /^(>=|<=|!=|<>|=|>|<)\s*(.+)$/.exec(condPart ?? "");
          const cond = opMatch
            ? `${qCol} ${opMatch[1]} ${/^-?\d+(\.\d+)?$/.test(opMatch[2]) ? opMatch[2] : quoteLiteral(opMatch[2], dialect)}`
            : `${qCol} = ${quoteLiteral(condPart ?? "", dialect)}`;
          return `    WHEN ${cond} THEN ${quoteLiteral(resultPart ?? "", dialect)}`;
        });
      const sql = [
        `SELECT ${qCol},`,
        `  CASE`,
        ...(whenLines.length ? whenLines : [`    WHEN ${qCol} IS NOT NULL THEN 'present'`]),
        `    ELSE ${quoteLiteral(elseLabel, dialect)}`,
        `  END AS ${quoteIdent(alias, dialect)}`,
        `FROM ${quoteQualified(table, dialect)};`,
      ].join("\n");
      return sqlText(sql, "case-when.sql", { dialect, rules: whenLines.length });
    },
    [
      dialectOpt(),
      { name: "table", type: "text", default: "orders", required: true },
      { name: "column", type: "text", default: "total_amount", required: true },
      { name: "alias", type: "text", default: "order_tier" },
      { name: "rules", type: "textarea", default: ">= 1000 => enterprise\n>= 100 => standard\n< 100 => small" },
      { name: "elseValue", type: "text", default: "unknown" },
    ],
  ),

  "dynamic-search-query-generator": fromSqlForm(
    (opts) => {
      const dialect = getDialect(opts);
      const table = opts.str("table", "products") ?? "products";
      const columns = splitList(opts.str("columns", "id, name, category, price"), ["id", "name"]);
      const searchColumns = splitList(opts.str("searchColumns", "name, category"), ["name"]);
      const requestedStyle = opts.choice("paramStyle", ["dollar", "question", "named_colon", "at_sign"] as const, "dollar");
      // "$1" placeholders only exist in PostgreSQL (and SQLite); other engines get their native positional/named style.
      const paramStyle =
        requestedStyle !== "dollar" || dialect === "postgresql" || dialect === "sqlite"
          ? requestedStyle
          : dialect === "mysql" || dialect === "mariadb"
            ? "question"
            : dialect === "oracle"
              ? "named_colon"
              : "at_sign";

      const ph = (n: number, name: string) =>
        paramStyle === "dollar" ? `$${n}` : paramStyle === "question" ? "?" : paramStyle === "named_colon" ? `:${name}` : `@${name}`;
      const likeOp = dialect === "postgresql" ? "ILIKE" : "LIKE";
      const qCols = columns.map((c) => quoteIdent(c, dialect)).join(", ");
      const clauses = searchColumns.map((c, idx) => {
        const p = ph(idx + 1, c);
        // PostgreSQL cannot infer the type of a parameter first seen in "IS NULL", so the null test casts it explicitly.
        const nullTest = dialect === "postgresql" ? `${p}::text` : p;
        return `  (${nullTest} IS NULL OR ${quoteIdent(c, dialect)} ${likeOp} ${p})`;
      });
      const sql = [
        `-- Parameterized optional-filter search query (bind NULL to skip a filter, or '%term%' to match)`,
        ...(paramStyle === "question" ? ["-- Each ? is bound in order, so supply every filter value twice (once per occurrence)."] : []),
        `SELECT ${qCols}`,
        `FROM ${quoteQualified(table, dialect)}`,
        `WHERE`,
        clauses.join("\n  AND "),
        `ORDER BY ${quoteIdent(columns[0], dialect)} ASC`,
        formatPagination(50, 0, dialect) + ";",
      ].join("\n");
      return sqlText(sql, "dynamic-search.sql", { dialect, filterCount: searchColumns.length });
    },
    [
      dialectOpt(),
      { name: "table", type: "text", default: "products", required: true },
      { name: "columns", type: "text", default: "id, name, category, price" },
      { name: "searchColumns", type: "text", default: "name, category" },
      {
        name: "paramStyle",
        type: "select",
        default: "dollar",
        options: [{ value: "dollar" }, { value: "question" }, { value: "named_colon" }, { value: "at_sign" }],
      },
    ],
  ),

  "bulk-insert-generator": fromSqlForm(
    (opts) => {
      const dialect = getDialect(opts);
      const table = opts.str("table", "users") ?? "users";
      const rows = parseJsonRows(
        opts.str("rowsJson", '[{"email":"a@example.com","name":"Dara"},{"email":"b@example.com","name":"Bopha"}]') ?? "[]",
      );
      const batchSize = opts.int("batchSize", 100, 1, 1000);
      const cols = [...new Set(rows.flatMap((r) => Object.keys(r)))];
      const qTable = quoteQualified(table, dialect);
      const qCols = cols.map((c) => quoteIdent(c, dialect)).join(", ");
      const statements: string[] = [];

      for (let i = 0; i < rows.length; i += batchSize) {
        const chunk = rows.slice(i, i + batchSize);
        if (dialect === "oracle") {
          const intoLines = chunk.map(
            (r) => `  INTO ${qTable} (${qCols}) VALUES (${cols.map((c) => quoteLiteral(r[c] ?? null, dialect)).join(", ")})`,
          );
          statements.push(`INSERT ALL\n${intoLines.join("\n")}\nSELECT 1 FROM DUAL;`);
        } else {
          const tuples = chunk.map((r) => `  (${cols.map((c) => quoteLiteral(r[c] ?? null, dialect)).join(", ")})`);
          statements.push(`INSERT INTO ${qTable} (${qCols})\nVALUES\n${tuples.join(",\n")};`);
        }
      }
      return sqlText(statements.join("\n\n"), "bulk-insert.sql", { dialect, rows: rows.length, batches: statements.length });
    },
    [
      dialectOpt(),
      { name: "table", type: "text", default: "users", required: true },
      {
        name: "rowsJson",
        type: "textarea",
        default: '[{"email":"a@example.com","name":"Dara"},{"email":"b@example.com","name":"Bopha"}]',
        required: true,
      },
      { name: "batchSize", type: "number", default: 100, min: 1, max: 1000 },
    ],
  ),

  "bulk-update-generator": fromSqlForm(
    (opts) => {
      const dialect = getDialect(opts);
      const table = opts.str("table", "products") ?? "products";
      const keyColumn = opts.str("keyColumn", "id") ?? "id";
      const rows = parseJsonRows(opts.str("rowsJson", '[{"id":1,"price":19.99},{"id":2,"price":29.50}]') ?? "[]");
      const qTable = quoteQualified(table, dialect);
      const qKey = quoteIdent(keyColumn, dialect);
      const updateCols = [...new Set(rows.flatMap((r) => Object.keys(r)))].filter((k) => k !== keyColumn);
      if (updateCols.length === 0) {
        throw new ClientToolError("NO_UPDATE_COLUMNS", runtimeT("sqlTools.errors.noUpdateColumns"));
      }
      const keyList = rows.map((r) => quoteLiteral(r[keyColumn], dialect)).join(", ");
      const setLines = updateCols.map((col) => {
        const cases = rows
          .map((r) => `    WHEN ${quoteLiteral(r[keyColumn], dialect)} THEN ${quoteLiteral(r[col] ?? null, dialect)}`)
          .join("\n");
        return `  ${quoteIdent(col, dialect)} = CASE ${qKey}\n${cases}\n    ELSE ${quoteIdent(col, dialect)}\n  END`;
      });
      const sql = `UPDATE ${qTable}\nSET\n${setLines.join(",\n")}\nWHERE ${qKey} IN (${keyList});`;
      return sqlText(sql, "bulk-update.sql", { dialect, rows: rows.length, updatedColumns: updateCols.length });
    },
    [
      dialectOpt(),
      { name: "table", type: "text", default: "products", required: true },
      { name: "keyColumn", type: "text", default: "id", required: true },
      { name: "rowsJson", type: "textarea", default: '[{"id":1,"price":19.99},{"id":2,"price":29.50}]', required: true },
    ],
  ),

  "bulk-delete-generator": fromSqlForm(
    (opts) => {
      const dialect = getDialect(opts);
      const table = opts.str("table", "audit_logs") ?? "audit_logs";
      const keyColumn = opts.str("keyColumn", "id") ?? "id";
      const ids = splitList(opts.str("keys", "101, 102, 103, 104"), ["101"]);
      const batchSize = opts.int("batchSize", 100, 1, 1000);
      const qTable = quoteQualified(table, dialect);
      const qKey = quoteIdent(keyColumn, dialect);

      const batches: string[] = [];
      for (let i = 0; i < ids.length; i += batchSize) {
        const chunk = ids.slice(i, i + batchSize).map((v) => (/^-?\d+$/.test(v) ? v : quoteLiteral(v, dialect)));
        batches.push(`DELETE FROM ${qTable}\nWHERE ${qKey} IN (${chunk.join(", ")});`);
      }
      const preview = `SELECT COUNT(*) FROM ${qTable} WHERE ${qKey} IN (${ids
        .slice(0, 5)
        .map((v) => (/^-?\d+$/.test(v) ? v : quoteLiteral(v, dialect)))
        .join(", ")});`;
      const header = destructiveHeader("BULK DELETE", table, preview);
      return sqlText(`${header}${batches.join("\n\n")}`, "bulk-delete.sql", {
        dialect,
        keys: ids.length,
        batches: batches.length,
        destructive: true,
      });
    },
    [
      dialectOpt(),
      { name: "table", type: "text", default: "audit_logs", required: true },
      { name: "keyColumn", type: "text", default: "id", required: true },
      { name: "keys", type: "textarea", default: "101, 102, 103, 104", required: true },
      { name: "batchSize", type: "number", default: 100, min: 1, max: 1000 },
    ],
  ),

  "transaction-query-generator": fromSqlForm(
    (opts) => {
      const dialect = getDialect(opts);
      const isolation = opts.choice(
        "isolationLevel",
        ["READ COMMITTED", "REPEATABLE READ", "SERIALIZABLE", "READ UNCOMMITTED"] as const,
        "READ COMMITTED",
      );
      const savepoint = (opts.str("savepoint", "sp_step1") ?? "").trim();
      const body = (
        opts.str(
          "statements",
          "UPDATE accounts SET balance = balance - 100 WHERE id = 1;\nUPDATE accounts SET balance = balance + 100 WHERE id = 2;",
        ) ?? ""
      ).trim();

      const lines: string[] = [];
      if (dialect === "sqlserver") {
        lines.push(`SET TRANSACTION ISOLATION LEVEL ${isolation};`, "BEGIN TRANSACTION;");
      } else if (dialect === "mysql" || dialect === "mariadb") {
        lines.push(`SET TRANSACTION ISOLATION LEVEL ${isolation};`, "START TRANSACTION;");
      } else if (dialect === "oracle") {
        lines.push(`SET TRANSACTION ISOLATION LEVEL ${isolation === "SERIALIZABLE" ? "SERIALIZABLE" : "READ COMMITTED"};`);
      } else if (dialect === "sqlite") {
        lines.push("BEGIN IMMEDIATE TRANSACTION;");
      } else {
        lines.push(`BEGIN;`, `SET TRANSACTION ISOLATION LEVEL ${isolation};`);
      }
      lines.push(body);
      if (savepoint) {
        const sp = quoteIdent(savepoint, dialect);
        lines.push(dialect === "sqlserver" ? `SAVE TRANSACTION ${sp};` : `SAVEPOINT ${sp};`);
        lines.push(
          dialect === "sqlserver"
            ? `-- On partial error: ROLLBACK TRANSACTION ${sp};`
            : `-- On partial error: ROLLBACK TO SAVEPOINT ${sp};`,
        );
      }
      lines.push("COMMIT;");
      return sqlText(lines.join("\n"), "transaction.sql", { dialect, isolation });
    },
    [
      dialectOpt(),
      {
        name: "isolationLevel",
        type: "select",
        default: "READ COMMITTED",
        options: [{ value: "READ COMMITTED" }, { value: "REPEATABLE READ" }, { value: "SERIALIZABLE" }, { value: "READ UNCOMMITTED" }],
      },
      { name: "savepoint", type: "text", default: "sp_step1" },
      {
        name: "statements",
        type: "textarea",
        default: "UPDATE accounts SET balance = balance - 100 WHERE id = 1;\nUPDATE accounts SET balance = balance + 100 WHERE id = 2;",
      },
    ],
  ),

  "exists-query-generator": fromSqlForm(
    (opts) => {
      const dialect = getDialect(opts);
      const parentTable = opts.str("parentTable", "customers") ?? "customers";
      const childTable = opts.str("childTable", "orders") ?? "orders";
      const parentKey = opts.str("parentKey", "id") ?? "id";
      const childKey = opts.str("childKey", "customer_id") ?? "customer_id";
      const negate = opts.bool("notExists", false);

      const qP = quoteQualified(parentTable, dialect);
      const qC = quoteQualified(childTable, dialect);
      const sql = [
        `SELECT p.*`,
        `FROM ${qP} p`,
        `WHERE ${negate ? "NOT EXISTS" : "EXISTS"} (`,
        `  SELECT 1`,
        `  FROM ${qC} c`,
        `  WHERE c.${quoteIdent(childKey, dialect)} = p.${quoteIdent(parentKey, dialect)}`,
        `);`,
      ].join("\n");
      return sqlText(sql, "exists.sql", { dialect, notExists: negate });
    },
    [
      dialectOpt(),
      { name: "parentTable", type: "text", default: "customers", required: true },
      { name: "childTable", type: "text", default: "orders", required: true },
      { name: "parentKey", type: "text", default: "id" },
      { name: "childKey", type: "text", default: "customer_id" },
      { name: "notExists", type: "boolean", default: false },
    ],
  ),

  "pivot-query-generator": fromSqlForm(
    (opts) => {
      const dialect = getDialect(opts);
      const table = opts.str("table", "sales") ?? "sales";
      const rowColumn = opts.str("rowColumn", "region") ?? "region";
      const pivotColumn = opts.str("pivotColumn", "quarter") ?? "quarter";
      const valueColumn = opts.str("valueColumn", "revenue") ?? "revenue";
      const pivotValues = splitList(opts.str("pivotValues", "Q1, Q2, Q3, Q4"), ["Q1", "Q2"]);

      const qTable = quoteQualified(table, dialect);
      const qRow = quoteIdent(rowColumn, dialect);
      const qPiv = quoteIdent(pivotColumn, dialect);
      const qVal = quoteIdent(valueColumn, dialect);

      if (dialect === "sqlserver" || dialect === "oracle") {
        const list =
          dialect === "oracle"
            ? pivotValues.map((v) => `${quoteLiteral(v, dialect)} AS ${quoteIdent(v, dialect)}`).join(", ")
            : pivotValues.map((v) => quoteIdent(v, dialect)).join(", ");
        const sql = [
          `SELECT ${qRow}, ${pivotValues.map((v) => quoteIdent(v, dialect)).join(", ")}`,
          `FROM (SELECT ${qRow}, ${qPiv}, ${qVal} FROM ${qTable}) src`,
          `PIVOT (SUM(${qVal}) FOR ${qPiv} IN (${list})) pvt`,
          `ORDER BY ${qRow};`,
        ].join("\n");
        return sqlText(sql, "pivot.sql", { dialect, pivotCount: pivotValues.length });
      }

      const aggCols = pivotValues.map((v) => {
        const alias = quoteIdent(v, dialect);
        if (dialect === "postgresql" || dialect === "sqlite") {
          return `  SUM(${qVal}) FILTER (WHERE ${qPiv} = ${quoteLiteral(v, dialect)}) AS ${alias}`;
        }
        return `  SUM(CASE WHEN ${qPiv} = ${quoteLiteral(v, dialect)} THEN ${qVal} ELSE 0 END) AS ${alias}`;
      });
      const sql = `SELECT\n  ${qRow},\n${aggCols.join(",\n")}\nFROM ${qTable}\nGROUP BY ${qRow}\nORDER BY ${qRow};`;
      return sqlText(sql, "pivot.sql", { dialect, pivotCount: pivotValues.length });
    },
    [
      dialectOpt(),
      { name: "table", type: "text", default: "sales", required: true },
      { name: "rowColumn", type: "text", default: "region", required: true },
      { name: "pivotColumn", type: "text", default: "quarter", required: true },
      { name: "valueColumn", type: "text", default: "revenue", required: true },
      { name: "pivotValues", type: "text", default: "Q1, Q2, Q3, Q4", required: true },
    ],
  ),

  "unpivot-query-generator": fromSqlForm(
    (opts) => {
      const dialect = getDialect(opts);
      const table = opts.str("table", "quarterly_sales") ?? "quarterly_sales";
      const idColumn = opts.str("idColumn", "region") ?? "region";
      const columns = splitList(opts.str("columns", "q1, q2, q3, q4"), ["q1", "q2"]);
      const keyAlias = opts.str("keyAlias", "quarter") ?? "quarter";
      const valueAlias = opts.str("valueAlias", "revenue") ?? "revenue";

      const qTable = quoteQualified(table, dialect);
      const qId = quoteIdent(idColumn, dialect);
      const qKey = quoteIdent(keyAlias, dialect);
      const qVal = quoteIdent(valueAlias, dialect);

      if (dialect === "sqlserver" || dialect === "oracle") {
        const sql = [
          `SELECT ${qId}, ${qKey}, ${qVal}`,
          `FROM ${qTable}`,
          `UNPIVOT (${qVal} FOR ${qKey} IN (${columns.map((c) => quoteIdent(c, dialect)).join(", ")})) unpvt;`,
        ].join("\n");
        return sqlText(sql, "unpivot.sql", { dialect, columns: columns.length });
      }
      if (dialect === "postgresql") {
        const valuesList = columns.map((c) => `  (${quoteLiteral(c, dialect)}, t.${quoteIdent(c, dialect)})`).join(",\n");
        const sql = [
          `SELECT t.${qId}, v.${qKey}, v.${qVal}`,
          `FROM ${qTable} t`,
          `CROSS JOIN LATERAL (VALUES`,
          valuesList,
          `) AS v(${qKey}, ${qVal});`,
        ].join("\n");
        return sqlText(sql, "unpivot.sql", { dialect, columns: columns.length });
      }
      const unions = columns.map(
        (c) => `SELECT ${qId}, ${quoteLiteral(c, dialect)} AS ${qKey}, ${quoteIdent(c, dialect)} AS ${qVal} FROM ${qTable}`,
      );
      return sqlText(unions.join("\nUNION ALL\n") + ";", "unpivot.sql", { dialect, columns: columns.length });
    },
    [
      dialectOpt(),
      { name: "table", type: "text", default: "quarterly_sales", required: true },
      { name: "idColumn", type: "text", default: "region", required: true },
      { name: "columns", type: "text", default: "q1, q2, q3, q4", required: true },
      { name: "keyAlias", type: "text", default: "quarter" },
      { name: "valueAlias", type: "text", default: "revenue" },
    ],
  ),
};
