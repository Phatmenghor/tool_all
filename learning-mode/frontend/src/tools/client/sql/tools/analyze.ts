/* Group 2: Validation & Analysis engines (12 tools) using real AST parsing and structured DDL analysis. */
import { DIALECT_SPECS, canonicalizeSqlType, normalizeDialect, unquoteIdent } from "../core/dialects";
import { significantTokens, splitSqlStatements, tokenizeSql } from "../core/lexer";
import { extractReferences, parseSqlScript } from "../core/parser";
import { parseSchemaDdl } from "../core/schema";
import { dialectOpt, fromSqlText, getDialect, versionOpt, type SqlTool } from "../core/spec";
import type { SqlDiagnostic, SqlDialect } from "../core/types";

const KNOWN_TYPES_BY_DIALECT: Record<SqlDialect, Set<string>> = {
  postgresql: new Set([
    "SMALLINT",
    "INTEGER",
    "INT",
    "INT2",
    "INT4",
    "INT8",
    "BIGINT",
    "DECIMAL",
    "NUMERIC",
    "REAL",
    "DOUBLE",
    "DOUBLE PRECISION",
    "SMALLSERIAL",
    "SERIAL",
    "BIGSERIAL",
    "MONEY",
    "CHAR",
    "CHARACTER",
    "VARCHAR",
    "CHARACTER VARYING",
    "TEXT",
    "BYTEA",
    "TIMESTAMP",
    "TIMESTAMPTZ",
    "DATE",
    "TIME",
    "TIMETZ",
    "INTERVAL",
    "BOOLEAN",
    "BOOL",
    "UUID",
    "JSON",
    "JSONB",
    "XML",
    "INET",
    "CIDR",
    "MACADDR",
    "CITEXT",
    "TSVECTOR",
    "OID",
  ]),
  mysql: new Set([
    "TINYINT",
    "SMALLINT",
    "MEDIUMINT",
    "INT",
    "INTEGER",
    "BIGINT",
    "DECIMAL",
    "NUMERIC",
    "FLOAT",
    "DOUBLE",
    "BIT",
    "CHAR",
    "VARCHAR",
    "BINARY",
    "VARBINARY",
    "TINYBLOB",
    "BLOB",
    "MEDIUMBLOB",
    "LONGBLOB",
    "TINYTEXT",
    "TEXT",
    "MEDIUMTEXT",
    "LONGTEXT",
    "ENUM",
    "SET",
    "DATE",
    "TIME",
    "DATETIME",
    "TIMESTAMP",
    "YEAR",
    "JSON",
    "BOOLEAN",
    "BOOL",
  ]),
  mariadb: new Set([
    "TINYINT",
    "SMALLINT",
    "MEDIUMINT",
    "INT",
    "INTEGER",
    "BIGINT",
    "DECIMAL",
    "NUMERIC",
    "FLOAT",
    "DOUBLE",
    "BIT",
    "CHAR",
    "VARCHAR",
    "BINARY",
    "VARBINARY",
    "BLOB",
    "LONGBLOB",
    "TEXT",
    "MEDIUMTEXT",
    "LONGTEXT",
    "ENUM",
    "SET",
    "DATE",
    "TIME",
    "DATETIME",
    "TIMESTAMP",
    "YEAR",
    "JSON",
    "UUID",
    "INET4",
    "INET6",
    "BOOLEAN",
    "BOOL",
  ]),
  oracle: new Set([
    "VARCHAR2",
    "NVARCHAR2",
    "CHAR",
    "NCHAR",
    "NUMBER",
    "FLOAT",
    "BINARY_FLOAT",
    "BINARY_DOUBLE",
    "LONG",
    "DATE",
    "TIMESTAMP",
    "INTERVAL",
    "RAW",
    "BLOB",
    "CLOB",
    "NCLOB",
    "BFILE",
    "ROWID",
    "XMLTYPE",
    "JSON",
    "BOOLEAN",
  ]),
  sqlserver: new Set([
    "BIGINT",
    "INT",
    "INTEGER",
    "SMALLINT",
    "TINYINT",
    "BIT",
    "DECIMAL",
    "NUMERIC",
    "MONEY",
    "SMALLMONEY",
    "FLOAT",
    "REAL",
    "DATE",
    "TIME",
    "DATETIME",
    "DATETIME2",
    "SMALLDATETIME",
    "DATETIMEOFFSET",
    "CHAR",
    "VARCHAR",
    "TEXT",
    "NCHAR",
    "NVARCHAR",
    "NTEXT",
    "BINARY",
    "VARBINARY",
    "IMAGE",
    "UNIQUEIDENTIFIER",
    "XML",
    "JSON",
  ]),
  sqlite: new Set(["INTEGER", "INT", "REAL", "TEXT", "BLOB", "NUMERIC", "VARCHAR", "BOOLEAN", "DATETIME", "DATE", "DECIMAL"]),
  standard: new Set([
    "SMALLINT",
    "INTEGER",
    "INT",
    "BIGINT",
    "DECIMAL",
    "NUMERIC",
    "REAL",
    "DOUBLE PRECISION",
    "FLOAT",
    "CHARACTER",
    "CHAR",
    "CHARACTER VARYING",
    "VARCHAR",
    "CLOB",
    "BLOB",
    "BOOLEAN",
    "DATE",
    "TIME",
    "TIMESTAMP",
    "INTERVAL",
    "JSON",
  ]),
};

function countSubqueriesAndJoins(tokens: ReturnType<typeof significantTokens>) {
  let joins = 0;
  let subqueries = 0;
  let ctes = 0;
  let windowFns = 0;
  let unions = 0;
  let predicates = 0;
  let maxDepth = 0;
  let depth = 0;
  for (let i = 0; i < tokens.length; i += 1) {
    const u = tokens[i].upper;
    if (tokens[i].value === "(") {
      depth += 1;
      maxDepth = Math.max(maxDepth, depth);
      if (tokens[i + 1]?.upper === "SELECT") subqueries += 1;
    } else if (tokens[i].value === ")") {
      depth = Math.max(0, depth - 1);
    }
    if (u === "JOIN") joins += 1;
    if (u === "WITH") ctes += 1;
    if (u === "OVER" && tokens[i + 1]?.value === "(") windowFns += 1;
    if (u === "UNION" || u === "INTERSECT" || u === "EXCEPT") unions += 1;
    if (u === "AND" || u === "OR" || u === "WHERE" || u === "HAVING") predicates += 1;
  }
  return { joins, subqueries, ctes, windowFns, unions, predicates, maxDepth };
}

export const analysisTools: Record<string, SqlTool> = {
  "sql-syntax-validator": fromSqlText(
    async (source, opts) => {
      const dialect = getDialect(opts);
      const version = opts.str("version", DIALECT_SPECS[dialect].defaultVersion) ?? DIALECT_SPECS[dialect].defaultVersion;
      const parsed = await parseSqlScript(source, dialect);
      return {
        dialect,
        version,
        valid: parsed.valid,
        statementCount: parsed.statements.length,
        diagnostics: parsed.diagnostics,
        statements: parsed.statements.map((s) => ({
          index: s.slice.index,
          kind: s.slice.kind,
          line: s.slice.startLine,
          column: s.slice.startColumn,
          parsedBy: s.parsedBy,
          valid: !s.error,
          ...(s.error ? { error: s.error } : {}),
        })),
      };
    },
    [dialectOpt(), versionOpt("17")],
  ),

  "sql-query-analyzer": fromSqlText(
    async (source, opts) => {
      const dialect = getDialect(opts);
      const parsed = await parseSqlScript(source, dialect);
      const refs = await extractReferences(source, dialect);
      const sig = significantTokens(tokenizeSql(source, dialect));
      const metrics = countSubqueriesAndJoins(sig);
      const hasSelectStar = sig.some((t, i) => t.upper === "SELECT" && sig[i + 1]?.value === "*");
      const hasOrderBy = sig.some((t, i) => t.upper === "ORDER" && sig[i + 1]?.upper === "BY");
      const hasGroupBy = sig.some((t, i) => t.upper === "GROUP" && sig[i + 1]?.upper === "BY");
      const hasDistinct = sig.some((t) => t.upper === "DISTINCT");
      return {
        analysisMode: "STATIC ANALYSIS",
        dialect,
        valid: parsed.valid,
        statementCount: parsed.statements.length,
        statementKinds: parsed.statements.map((s) => s.slice.kind),
        tables: refs.tables,
        columns: refs.columns,
        metrics: { ...metrics, hasSelectStar, hasOrderBy, hasGroupBy, hasDistinct },
        diagnostics: parsed.diagnostics,
      };
    },
    [dialectOpt()],
  ),

  "sql-linter": fromSqlText(
    async (source, opts) => {
      const dialect = getDialect(opts);
      const enforceUppercaseKeywords = opts.bool("enforceUppercaseKeywords", true);
      const forbidSelectStar = opts.bool("forbidSelectStar", true);
      const parsed = await parseSqlScript(source, dialect);
      const findings: SqlDiagnostic[] = [...parsed.diagnostics];

      for (const stmt of parsed.statements) {
        const sig = significantTokens(stmt.slice.tokens);
        if (forbidSelectStar) {
          for (let i = 0; i < sig.length - 1; i += 1) {
            if (sig[i].upper === "SELECT" && (sig[i + 1].value === "*" || (sig[i + 1].value === "DISTINCT" && sig[i + 2]?.value === "*"))) {
              findings.push({
                severity: "warning",
                code: "LINT_SELECT_STAR",
                message: "Avoid SELECT *; specify explicit columns for schema stability and index-only scans.",
                line: sig[i].line,
                column: sig[i].column,
              });
            }
          }
        }
        if ((stmt.slice.kind === "UPDATE" || stmt.slice.kind === "DELETE") && !sig.some((t) => t.upper === "WHERE")) {
          findings.push({
            severity: "error",
            code: "LINT_UNBOUNDED_DML",
            message: `${stmt.slice.kind} statement has no WHERE clause and will affect every row.`,
            line: stmt.slice.startLine,
            column: stmt.slice.startColumn,
          });
        }
        if (sig.some((t, i) => t.upper === "LIMIT" && !sig.slice(0, i).some((p) => p.upper === "ORDER"))) {
          findings.push({
            severity: "warning",
            code: "LINT_LIMIT_WITHOUT_ORDER",
            message: "LIMIT/FETCH without ORDER BY produces non-deterministic row ordering.",
            line: stmt.slice.startLine,
          });
        }
        if (enforceUppercaseKeywords) {
          const lowerKw = sig.find((t) => t.kind === "keyword" && t.value !== t.upper);
          if (lowerKw) {
            findings.push({
              severity: "info",
              code: "LINT_KEYWORD_CASE",
              message: `Keyword "${lowerKw.value}" is not uppercase.`,
              line: lowerKw.line,
              column: lowerKw.column,
              suggestion: `Use ${lowerKw.upper}.`,
            });
          }
        }
        if (sig.some((t, i) => t.value === "!=" || (t.upper === "NOT" && sig[i + 1]?.upper === "IN"))) {
          const notIn = sig.find((t, i) => t.upper === "NOT" && sig[i + 1]?.upper === "IN");
          if (notIn) {
            findings.push({
              severity: "warning",
              code: "LINT_NOT_IN_NULL",
              message: "NOT IN with a nullable subquery returns zero rows when any NULL is present; prefer NOT EXISTS.",
              line: notIn.line,
              column: notIn.column,
            });
          }
        }
      }

      return {
        dialect,
        valid: parsed.valid,
        issueCount: findings.length,
        errors: findings.filter((f) => f.severity === "error").length,
        warnings: findings.filter((f) => f.severity === "warning").length,
        findings,
      };
    },
    [
      dialectOpt(),
      { name: "enforceUppercaseKeywords", type: "boolean", default: true },
      { name: "forbidSelectStar", type: "boolean", default: true },
    ],
  ),

  "sql-statement-analyzer": fromSqlText(
    async (source, opts) => {
      const dialect = getDialect(opts);
      const parsed = await parseSqlScript(source, dialect);
      const summary: Record<string, number> = {};
      const statements = parsed.statements.map((s) => {
        summary[s.slice.kind] = (summary[s.slice.kind] ?? 0) + 1;
        const sig = significantTokens(s.slice.tokens);
        const category = ["SELECT", "WITH"].includes(s.slice.kind)
          ? "DQL"
          : ["INSERT", "UPDATE", "DELETE", "MERGE"].includes(s.slice.kind)
            ? "DML"
            : ["CREATE", "ALTER", "DROP", "TRUNCATE", "RENAME"].includes(s.slice.kind)
              ? "DDL"
              : ["GRANT", "REVOKE"].includes(s.slice.kind)
                ? "DCL"
                : ["BEGIN", "COMMIT", "ROLLBACK", "SAVEPOINT"].includes(s.slice.kind)
                  ? "TCL"
                  : "ADMIN";
        const destructive =
          ["DROP", "TRUNCATE"].includes(s.slice.kind) ||
          (["DELETE", "UPDATE"].includes(s.slice.kind) && !sig.some((t) => t.upper === "WHERE"));
        return {
          index: s.slice.index,
          kind: s.slice.kind,
          category,
          destructive,
          startLine: s.slice.startLine,
          endLine: s.slice.endLine,
          tokenCount: sig.length,
          parsedBy: s.parsedBy,
          valid: !s.error,
        };
      });
      return { dialect, valid: parsed.valid, totalStatements: statements.length, byKind: summary, statements };
    },
    [dialectOpt()],
  ),

  "sql-table-reference-extractor": fromSqlText(
    async (source, opts) => {
      const dialect = getDialect(opts);
      const refs = await extractReferences(source, dialect);
      const uniqueTables = [...new Set(refs.tables.map((t) => (t.schema ? `${t.schema}.${t.table}` : t.table)))];
      return {
        dialect,
        uniqueTableCount: uniqueTables.length,
        uniqueTables,
        references: refs.tables,
      };
    },
    [dialectOpt()],
  ),

  "sql-column-reference-extractor": fromSqlText(
    async (source, opts) => {
      const dialect = getDialect(opts);
      const refs = await extractReferences(source, dialect);
      const uniqueColumns = [...new Set(refs.columns.map((c) => (c.table ? `${c.table}.${c.column}` : c.column)))];
      return {
        dialect,
        uniqueColumnCount: uniqueColumns.length,
        uniqueColumns,
        references: refs.columns,
      };
    },
    [dialectOpt()],
  ),

  "sql-dependency-analyzer": fromSqlText(
    async (source, opts) => {
      const dialect = getDialect(opts);
      const schema = parseSchemaDdl(source, dialect);
      const edges: { from: string; to: string; kind: string; detail: string }[] = [];
      const nodes = new Set<string>();

      for (const table of schema.tables) {
        nodes.add(table.name);
        for (const fk of table.foreignKeys) {
          nodes.add(fk.refTable);
          edges.push({
            from: table.name,
            to: fk.refTable,
            kind: "foreign_key",
            detail: `${fk.columns.join(", ")} -> ${fk.refTable}(${fk.refColumns.join(", ")})`,
          });
        }
      }
      for (const view of schema.views) {
        nodes.add(view.name);
        const refs = await extractReferences(view.query, dialect);
        for (const t of refs.tables) {
          nodes.add(t.table);
          edges.push({ from: view.name, to: t.table, kind: view.materialized ? "materialized_view" : "view", detail: "reads from" });
        }
      }
      for (const trig of schema.triggers) {
        if (trig.table) {
          nodes.add(trig.name);
          nodes.add(trig.table);
          edges.push({ from: trig.name, to: trig.table, kind: "trigger", detail: `${trig.timing} ${trig.event}` });
        }
      }

      // Topological creation order (referenced tables first)
      const inDegree = new Map<string, number>();
      const dependents = new Map<string, string[]>();
      for (const n of nodes) {
        inDegree.set(n, 0);
        dependents.set(n, []);
      }
      for (const e of edges) {
        if (e.from === e.to) continue;
        inDegree.set(e.from, (inDegree.get(e.from) ?? 0) + 1);
        dependents.get(e.to)?.push(e.from);
      }
      const queue = [...inDegree.entries()].filter(([, d]) => d === 0).map(([n]) => n);
      const creationOrder: string[] = [];
      while (queue.length > 0) {
        const cur = queue.shift()!;
        creationOrder.push(cur);
        for (const dep of dependents.get(cur) ?? []) {
          const next = (inDegree.get(dep) ?? 1) - 1;
          inDegree.set(dep, next);
          if (next === 0) queue.push(dep);
        }
      }
      const cyclicNodes = [...nodes].filter((n) => !creationOrder.includes(n));

      return {
        dialect,
        objectCount: nodes.size,
        dependencyCount: edges.length,
        hasCycles: cyclicNodes.length > 0,
        cyclicNodes,
        creationOrder,
        dependencies: edges,
      };
    },
    [dialectOpt()],
  ),

  "sql-data-type-validator": fromSqlText(
    (source, opts) => {
      const dialect = getDialect(opts);
      const schema = parseSchemaDdl(source, dialect);
      const allowed = KNOWN_TYPES_BY_DIALECT[dialect];
      const findings: SqlDiagnostic[] = [];
      const columnsChecked: { table: string; column: string; rawType: string; canonicalType: string; valid: boolean }[] = [];

      for (const tbl of schema.tables) {
        for (const col of tbl.columns) {
          const base = col.rawType
            .replace(/\(.*\)/, "")
            .trim()
            .toUpperCase();
          const baseWord = base.split(/\s+/)[0];
          const supported = allowed.has(base) || allowed.has(baseWord);
          const missingVarcharLength = (dialect === "mysql" || dialect === "mariadb") && base === "VARCHAR" && !col.length;
          columnsChecked.push({
            table: tbl.name,
            column: col.name,
            rawType: col.rawType,
            canonicalType: col.canonicalType,
            valid: supported && !missingVarcharLength,
          });
          if (!supported) {
            findings.push({
              severity: "error",
              code: "UNSUPPORTED_TYPE",
              message: `Column "${tbl.name}.${col.name}" uses type "${col.rawType}" which is not native to ${DIALECT_SPECS[dialect].label}.`,
              suggestion: `Canonical type "${col.canonicalType}" can be mapped via Database Data Type Converter.`,
            });
          }
          if (missingVarcharLength) {
            findings.push({
              severity: "error",
              code: "MISSING_VARCHAR_LENGTH",
              message: `MySQL/MariaDB requires an explicit length on VARCHAR for "${tbl.name}.${col.name}".`,
              suggestion: "Specify VARCHAR(255) or an appropriate bound.",
            });
          }
          if (dialect === "oracle" && base === "VARCHAR") {
            findings.push({
              severity: "warning",
              code: "ORACLE_VARCHAR2",
              message: `Oracle recommends VARCHAR2 instead of VARCHAR for "${tbl.name}.${col.name}".`,
            });
          }
        }
      }

      return {
        dialect,
        tablesChecked: schema.tables.length,
        columnsCheckedCount: columnsChecked.length,
        valid: findings.every((f) => f.severity !== "error"),
        columns: columnsChecked,
        findings,
      };
    },
    [dialectOpt()],
  ),

  "sql-constraint-validator": fromSqlText(
    (source, opts) => {
      const dialect = getDialect(opts);
      const schema = parseSchemaDdl(source, dialect);
      const findings: SqlDiagnostic[] = [];
      const tableMap = new Map(schema.tables.map((t) => [t.name.toLowerCase(), t]));
      let totalConstraints = 0;

      for (const tbl of schema.tables) {
        const colNames = new Set(tbl.columns.map((c) => c.name.toLowerCase()));
        if (tbl.primaryKey.length === 0) {
          findings.push({
            severity: "warning",
            code: "MISSING_PRIMARY_KEY",
            message: `Table "${tbl.name}" has no PRIMARY KEY defined.`,
          });
        } else {
          totalConstraints += 1;
          for (const pk of tbl.primaryKey) {
            if (!colNames.has(pk.toLowerCase())) {
              findings.push({
                severity: "error",
                code: "UNKNOWN_PK_COLUMN",
                message: `Primary key column "${pk}" does not exist on table "${tbl.name}".`,
              });
            }
          }
        }
        for (const fk of tbl.foreignKeys) {
          totalConstraints += 1;
          for (const c of fk.columns) {
            if (!colNames.has(c.toLowerCase())) {
              findings.push({
                severity: "error",
                code: "UNKNOWN_FK_COLUMN",
                message: `Foreign key column "${c}" not found on "${tbl.name}".`,
              });
            }
          }
          const parent = tableMap.get(fk.refTable.toLowerCase());
          if (!parent) {
            findings.push({
              severity: "warning",
              code: "EXTERNAL_FK_TARGET",
              message: `Foreign key on "${tbl.name}" references "${fk.refTable}" which is not defined in this script.`,
            });
          } else {
            const parentCols = new Set(parent.columns.map((c) => c.name.toLowerCase()));
            for (const rc of fk.refColumns) {
              if (!parentCols.has(rc.toLowerCase())) {
                findings.push({
                  severity: "error",
                  code: "UNKNOWN_REF_COLUMN",
                  message: `Foreign key on "${tbl.name}" references missing column "${fk.refTable}.${rc}".`,
                });
              }
            }
          }
        }
        for (const con of tbl.constraints) {
          if (con.kind === "UNIQUE" || con.kind === "CHECK") totalConstraints += 1;
        }
      }

      return {
        dialect,
        tablesChecked: schema.tables.length,
        totalConstraints,
        valid: findings.every((f) => f.severity !== "error"),
        findings,
      };
    },
    [dialectOpt()],
  ),

  "sql-schema-validator": fromSqlText(
    async (source, opts) => {
      const dialect = getDialect(opts);
      const parsed = await parseSqlScript(source, dialect);
      const schema = parseSchemaDdl(source, dialect);
      const findings: SqlDiagnostic[] = [...parsed.diagnostics, ...schema.diagnostics];
      const seenTables = new Set<string>();

      for (const tbl of schema.tables) {
        const key = `${tbl.schema ?? ""}.${tbl.name}`.toLowerCase();
        if (seenTables.has(key)) {
          findings.push({ severity: "error", code: "DUPLICATE_TABLE", message: `Duplicate table definition "${tbl.name}".` });
        }
        seenTables.add(key);
        const seenCols = new Set<string>();
        for (const col of tbl.columns) {
          const ck = col.name.toLowerCase();
          if (seenCols.has(ck)) {
            findings.push({
              severity: "error",
              code: "DUPLICATE_COLUMN",
              message: `Duplicate column "${col.name}" in table "${tbl.name}".`,
            });
          }
          seenCols.add(ck);
        }
        if (tbl.primaryKey.length === 0) {
          findings.push({ severity: "warning", code: "NO_PRIMARY_KEY", message: `Table "${tbl.name}" lacks a PRIMARY KEY.` });
        }
        for (const fk of tbl.foreignKeys) {
          const hasIndex =
            tbl.indexes.some((ix) => ix.columns[0]?.toLowerCase() === fk.columns[0]?.toLowerCase()) ||
            tbl.primaryKey[0]?.toLowerCase() === fk.columns[0]?.toLowerCase();
          if (!hasIndex) {
            findings.push({
              severity: "info",
              code: "UNINDEXED_FK",
              message: `Foreign key "${tbl.name}(${fk.columns.join(", ")})" has no explicit leading index.`,
            });
          }
        }
      }

      return {
        dialect,
        valid: findings.every((f) => f.severity !== "error"),
        tableCount: schema.tables.length,
        viewCount: schema.views.length,
        indexCount: schema.indexes.length,
        sequenceCount: schema.sequences.length,
        findings,
      };
    },
    [dialectOpt()],
  ),

  "sql-query-complexity-analyzer": fromSqlText(
    async (source, opts) => {
      const dialect = getDialect(opts);
      const parsed = await parseSqlScript(source, dialect);
      const sig = significantTokens(tokenizeSql(source, dialect));
      const m = countSubqueriesAndJoins(sig);
      const score =
        1 +
        m.joins * 2 +
        m.subqueries * 3 +
        m.ctes * 2 +
        m.windowFns * 2 +
        m.unions * 2 +
        Math.min(10, Math.floor(m.predicates / 2)) +
        Math.max(0, m.maxDepth - 1);
      const band = score <= 5 ? "low" : score <= 12 ? "moderate" : score <= 22 ? "high" : "very_high";
      return {
        analysisMode: "STATIC ANALYSIS",
        dialect,
        valid: parsed.valid,
        complexityScore: score,
        complexityBand: band,
        formula:
          "1 + 2*joins + 3*subqueries + 2*ctes + 2*windowFunctions + 2*setOps + min(10, floor(predicates/2)) + max(0, maxParenDepth-1)",
        breakdown: m,
      };
    },
    [dialectOpt()],
  ),

  "sql-compatibility-checker": fromSqlText(
    (source, opts) => {
      const targetDialect = normalizeDialect(opts.str("targetDialect", "mysql") ?? "mysql");
      const targetVersion =
        opts.str("targetVersion", DIALECT_SPECS[targetDialect].defaultVersion) ?? DIALECT_SPECS[targetDialect].defaultVersion;
      const tokens = tokenizeSql(source, targetDialect);
      const sig = significantTokens(tokens);
      const issues: SqlDiagnostic[] = [];
      const upperSql = source.toUpperCase();

      const check = (cond: boolean, code: string, severity: SqlDiagnostic["severity"], message: string, suggestion: string) => {
        if (cond) issues.push({ severity, code, message, suggestion });
      };

      check(
        /\bILIKE\b/.test(upperSql) && targetDialect !== "postgresql",
        "COMPAT_ILIKE",
        "error",
        `ILIKE is PostgreSQL-specific and not supported in ${DIALECT_SPECS[targetDialect].label}.`,
        "Use LOWER(col) LIKE LOWER(pattern) or a case-insensitive collation.",
      );
      check(
        sig.some((t) => t.value === "::") && targetDialect !== "postgresql",
        "COMPAT_PG_CAST",
        "error",
        `PostgreSQL "::" cast operator is not supported in ${DIALECT_SPECS[targetDialect].label}.`,
        "Use standard CAST(expr AS type).",
      );
      check(
        /\bRETURNING\b/.test(upperSql) && !DIALECT_SPECS[targetDialect].supportsReturning,
        "COMPAT_RETURNING",
        "error",
        `RETURNING clause is not supported in ${DIALECT_SPECS[targetDialect].label}.`,
        targetDialect === "sqlserver" ? "Use OUTPUT INSERTED.*." : "Query inserted keys separately or use LAST_INSERT_ID().",
      );
      check(
        /\bFULL\s+(OUTER\s+)?JOIN\b/.test(upperSql) && !DIALECT_SPECS[targetDialect].supportsFullOuterJoin,
        "COMPAT_FULL_JOIN",
        "error",
        `${DIALECT_SPECS[targetDialect].label} does not natively support FULL OUTER JOIN.`,
        "Emulate with LEFT JOIN UNION ALL RIGHT JOIN WHERE left.id IS NULL.",
      );
      check(
        /\bON\s+CONFLICT\b/.test(upperSql) &&
          (targetDialect === "mysql" || targetDialect === "mariadb" || targetDialect === "oracle" || targetDialect === "sqlserver"),
        "COMPAT_UPSERT",
        "error",
        `ON CONFLICT upsert syntax is not supported in ${DIALECT_SPECS[targetDialect].label}.`,
        targetDialect === "mysql" || targetDialect === "mariadb" ? "Use ON DUPLICATE KEY UPDATE." : "Use MERGE INTO.",
      );
      check(
        /\bON\s+DUPLICATE\s+KEY\b/.test(upperSql) && targetDialect !== "mysql" && targetDialect !== "mariadb",
        "COMPAT_ON_DUP",
        "error",
        `ON DUPLICATE KEY UPDATE is MySQL/MariaDB-specific.`,
        targetDialect === "postgresql" || targetDialect === "sqlite" ? "Use ON CONFLICT (...) DO UPDATE." : "Use MERGE INTO.",
      );
      check(
        /\bLIMIT\b/.test(upperSql) && (targetDialect === "oracle" || targetDialect === "sqlserver"),
        "COMPAT_LIMIT",
        "error",
        `${DIALECT_SPECS[targetDialect].label} does not support LIMIT.`,
        "Use ORDER BY ... OFFSET n ROWS FETCH NEXT m ROWS ONLY.",
      );
      check(
        /\bTOP\s+\d+/.test(upperSql) && targetDialect !== "sqlserver",
        "COMPAT_TOP",
        "error",
        `SELECT TOP n is SQL Server-specific.`,
        "Use LIMIT n or FETCH FIRST n ROWS ONLY.",
      );
      check(
        /\bJSONB\b/.test(upperSql) && targetDialect !== "postgresql",
        "COMPAT_JSONB",
        "warning",
        `JSONB is PostgreSQL-specific.`,
        targetDialect === "sqlserver" ? "Use NVARCHAR(MAX) with ISJSON() check." : "Use JSON (or TEXT in SQLite).",
      );
      check(
        /\bAUTO_INCREMENT\b/.test(upperSql) && targetDialect !== "mysql" && targetDialect !== "mariadb",
        "COMPAT_AUTO_INC",
        "error",
        `AUTO_INCREMENT is MySQL/MariaDB-specific.`,
        `Use ${DIALECT_SPECS[targetDialect].autoIncrementSql}.`,
      );
      check(
        /\bWITH\s+RECURSIVE\b/.test(upperSql) && targetDialect === "mysql" && targetVersion === "5.7",
        "COMPAT_MYSQL57_CTE",
        "error",
        "MySQL 5.7 does not support CTEs (WITH / WITH RECURSIVE); requires MySQL 8.0+.",
        "Upgrade to MySQL 8.0/8.4 or rewrite with derived tables.",
      );
      check(
        /\bOVER\s*\(/.test(upperSql) && targetDialect === "mysql" && targetVersion === "5.7",
        "COMPAT_MYSQL57_WINDOW",
        "error",
        "MySQL 5.7 does not support window functions (OVER); requires MySQL 8.0+.",
        "Upgrade to MySQL 8.0/8.4 or use correlated aggregates.",
      );

      void canonicalizeSqlType;
      void unquoteIdent;
      void splitSqlStatements;

      return {
        targetDialect,
        targetVersion,
        compatible: issues.every((i) => i.severity !== "error"),
        issueCount: issues.length,
        issues,
      };
    },
    [
      { name: "targetDialect", type: "select", default: "mysql", options: dialectOpt().options },
      { name: "targetVersion", type: "text", default: "8.4" },
    ],
  ),
};
