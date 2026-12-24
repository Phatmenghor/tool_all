/* Group 6: Database Dialect Tools (17 tools) and shared AST/token-level dialect converter with conversion reports. */
import {
  DIALECT_SPECS,
  SQL_FUNCTION_MATRIX,
  SQL_TYPE_MATRIX,
  mapSqlType,
  normalizeDialect,
  quoteIdent,
  unquoteIdent,
} from "../core/dialects";
import { splitSqlStatements, tokenizeSql } from "../core/lexer";
import { emitCreateTable, parseSchemaDdl } from "../core/schema";
import { dialectOpt, fromSqlForm, fromSqlText, getDialect, sqlText, type SqlTool } from "../core/spec";
import type { ConversionIssue, SqlDialect } from "../core/types";

export interface DialectConversionResult {
  sourceDialect: SqlDialect;
  targetDialect: SqlDialect;
  sql: string;
  conversionReport: {
    issueCount: number;
    errors: number;
    warnings: number;
    issues: ConversionIssue[];
  };
}

/** Converts SQL statements between two dialects and produces a detailed conversion report for incompatibilities. */
export function convertSqlDialect(
  source: string,
  fromDialect: SqlDialect,
  toDialect: SqlDialect,
  targetVersion?: string,
): DialectConversionResult {
  const issues: ConversionIssue[] = [];
  const slices = splitSqlStatements(source, fromDialect);
  const convertedStatements: string[] = [];

  for (const slice of slices) {
    const loc = `statement ${slice.index} (line ${slice.startLine})`;

    // If CREATE TABLE, emit via structured DDL schema converter for full type/identity/quoting fidelity
    if (slice.kind === "CREATE" && /\bCREATE\s+(?:TEMP(?:ORARY)?\s+)?TABLE\b/i.test(slice.text)) {
      const schema = parseSchemaDdl(slice.text, fromDialect);
      if (schema.tables.length === 1) {
        const tbl = schema.tables[0];
        for (const col of tbl.columns) {
          if (col.enumValues && (toDialect === "sqlite" || toDialect === "sqlserver" || toDialect === "oracle")) {
            issues.push({
              severity: "warning",
              location: `${loc}, column ${col.name}`,
              feature: "ENUM column",
              why: `${DIALECT_SPECS[toDialect].label} does not support inline MySQL/PostgreSQL ENUM types.`,
              suggestedFix: `Use VARCHAR with a CHECK (${col.name} IN (${col.enumValues.map((v) => `'${v}'`).join(", ")})) constraint.`,
            });
          }
          if (col.isArray && toDialect !== "postgresql") {
            issues.push({
              severity: "error",
              location: `${loc}, column ${col.name}`,
              feature: "Array column",
              why: `Native SQL array columns (${col.rawType}[]) are PostgreSQL-specific.`,
              suggestedFix: "Normalize into a child table or store as JSON.",
            });
          }
          const mapped = mapSqlType(col.rawType, toDialect, targetVersion);
          if (mapped.note) {
            issues.push({
              severity: "info",
              location: `${loc}, column ${col.name}`,
              feature: `Data type ${col.rawType} -> ${mapped.type}`,
              why: mapped.note,
              suggestedFix: "Verify precision and target engine version compatibility.",
            });
          }
        }
        convertedStatements.push(emitCreateTable(tbl, toDialect, targetVersion));
        continue;
      }
    }

    // Token-level rewrite for DML/DQL/other statements
    const tokens = tokenizeSql(slice.text, fromDialect);
    const out: string[] = [];

    for (let i = 0; i < tokens.length; i += 1) {
      const tok = tokens[i];
      if (tok.kind === "quoted_identifier") {
        out.push(quoteIdent(unquoteIdent(tok.value), toDialect));
        continue;
      }

      // PostgreSQL :: cast -> CAST(prev AS type)
      if (tok.value === "::" && toDialect !== "postgresql" && out.length > 0 && tokens[i + 1]) {
        const expr = out.pop()!;
        const targetType = mapSqlType(tokens[i + 1].value, toDialect, targetVersion).type;
        out.push(`CAST(${expr} AS ${targetType})`);
        i += 1;
        continue;
      }

      // ILIKE -> LOWER/LIKE warning
      if (tok.upper === "ILIKE" && toDialect !== "postgresql") {
        out.push("LIKE");
        issues.push({
          severity: "warning",
          location: `${loc} (line ${tok.line})`,
          feature: "ILIKE",
          why: `${DIALECT_SPECS[toDialect].label} does not support ILIKE.`,
          suggestedFix: "Wrap both operands with LOWER(...) or confirm case-insensitive collation.",
        });
        continue;
      }

      // Function name mappings
      if ((tok.kind === "identifier" || tok.kind === "keyword") && tokens[i + 1]?.value === "(") {
        const u = tok.upper;
        if (["IFNULL", "NVL", "ISNULL"].includes(u)) {
          out.push("COALESCE");
          continue;
        }
        if (u === "NOW" && toDialect === "oracle") {
          out.push("SYSTIMESTAMP");
          if (tokens[i + 1]?.value === "(" && tokens[i + 2]?.value === ")") i += 2;
          continue;
        }
        if (u === "NOW" && toDialect === "sqlserver") {
          out.push("SYSUTCDATETIME");
          continue;
        }
        if (u === "NOW" && toDialect === "sqlite") {
          out.push("CURRENT_TIMESTAMP");
          if (tokens[i + 1]?.value === "(" && tokens[i + 2]?.value === ")") i += 2;
          continue;
        }
        if (u === "GETDATE" && toDialect !== "sqlserver") {
          out.push(toDialect === "oracle" ? "SYSTIMESTAMP" : "CURRENT_TIMESTAMP");
          if (tokens[i + 1]?.value === "(" && tokens[i + 2]?.value === ")") i += 2;
          continue;
        }
        if (u === "SYSDATE" && toDialect !== "oracle") {
          out.push("CURRENT_TIMESTAMP");
          continue;
        }
        if (u === "LEN" && toDialect !== "sqlserver") {
          out.push("LENGTH");
          continue;
        }
        if (u === "SUBSTR" && toDialect === "sqlserver") {
          out.push("SUBSTRING");
          continue;
        }
        if (u === "GROUP_CONCAT" && (toDialect === "postgresql" || toDialect === "sqlserver")) {
          out.push("STRING_AGG");
          issues.push({
            severity: "warning",
            location: `${loc} (line ${tok.line})`,
            feature: "GROUP_CONCAT -> STRING_AGG",
            why: "STRING_AGG requires an explicit delimiter argument and different ORDER BY syntax.",
            suggestedFix: "Rewrite as STRING_AGG(col, ', ' ORDER BY col).",
          });
          continue;
        }
        if (u === "STRING_AGG" && (toDialect === "mysql" || toDialect === "mariadb" || toDialect === "sqlite")) {
          out.push("GROUP_CONCAT");
          issues.push({
            severity: "warning",
            location: `${loc} (line ${tok.line})`,
            feature: "STRING_AGG -> GROUP_CONCAT",
            why: "GROUP_CONCAT uses SEPARATOR syntax in MySQL/MariaDB.",
            suggestedFix: "Verify delimiter syntax for GROUP_CONCAT(col SEPARATOR ', ').",
          });
          continue;
        }
        if (u === "GEN_RANDOM_UUID" && toDialect !== "postgresql") {
          out.push(toDialect === "sqlserver" ? "NEWID" : toDialect === "oracle" ? "SYS_GUID" : "UUID");
          continue;
        }
        if (u === "UUID" && toDialect === "postgresql") {
          out.push("gen_random_uuid");
          continue;
        }
      }

      // Boolean literals for dialects using 1/0
      if (
        tok.upper === "TRUE" &&
        (toDialect === "sqlserver" || toDialect === "sqlite" || (toDialect === "oracle" && targetVersion !== "23ai"))
      ) {
        out.push("1");
        continue;
      }
      if (
        tok.upper === "FALSE" &&
        (toDialect === "sqlserver" || toDialect === "sqlite" || (toDialect === "oracle" && targetVersion !== "23ai"))
      ) {
        out.push("0");
        continue;
      }

      out.push(tok.value);
    }

    let rewritten = out.join("").trim();

    // Rewrite LIMIT n [OFFSET m] for Oracle/SQL Server
    if (toDialect === "oracle" || toDialect === "sqlserver") {
      const limMatch = /\bLIMIT\s+(\d+)(?:\s+OFFSET\s+(\d+))?\s*$/i.exec(rewritten);
      if (limMatch) {
        const limitNum = limMatch[1];
        const offsetNum = limMatch[2] ?? "0";
        const replacement = `OFFSET ${offsetNum} ROWS FETCH NEXT ${limitNum} ROWS ONLY`;
        rewritten = rewritten.slice(0, limMatch.index).trimEnd() + "\n" + replacement;
        if (toDialect === "sqlserver" && !/\bORDER\s+BY\b/i.test(rewritten)) {
          issues.push({
            severity: "warning",
            location: loc,
            feature: "OFFSET/FETCH requires ORDER BY",
            why: "SQL Server requires an ORDER BY clause before OFFSET ... FETCH.",
            suggestedFix: "Add an explicit ORDER BY clause.",
          });
        }
      }
    }

    // Rewrite SELECT TOP n -> LIMIT n when leaving SQL Server
    if (fromDialect === "sqlserver" && toDialect !== "sqlserver") {
      const topMatch = /\bSELECT\s+(DISTINCT\s+)?TOP\s+\(?(\d+)\)?\s+/i.exec(rewritten);
      if (topMatch) {
        const n = topMatch[2];
        rewritten =
          rewritten.replace(topMatch[0], `SELECT ${topMatch[1] ?? ""}`) +
          (toDialect === "oracle" ? `\nFETCH FIRST ${n} ROWS ONLY` : `\nLIMIT ${n}`);
      }
    }

    // Flag constructs needing manual migration
    if (/\bRETURNING\b/i.test(rewritten) && !DIALECT_SPECS[toDialect].supportsReturning) {
      issues.push({
        severity: "error",
        location: loc,
        feature: "RETURNING clause",
        why: `${DIALECT_SPECS[toDialect].label} does not support RETURNING.`,
        suggestedFix:
          toDialect === "sqlserver" ? "Replace RETURNING with OUTPUT INSERTED.*." : "Query LAST_INSERT_ID() or use an OUT parameter.",
      });
    }
    if (/\bON\s+CONFLICT\b/i.test(rewritten) && !["postgresql", "sqlite"].includes(toDialect)) {
      issues.push({
        severity: "error",
        location: loc,
        feature: "ON CONFLICT upsert",
        why: `${DIALECT_SPECS[toDialect].label} uses a different upsert statement.`,
        suggestedFix:
          toDialect === "mysql" || toDialect === "mariadb" ? "Rewrite using ON DUPLICATE KEY UPDATE." : "Rewrite using MERGE INTO.",
      });
    }
    if (/\bON\s+DUPLICATE\s+KEY\b/i.test(rewritten) && !["mysql", "mariadb"].includes(toDialect)) {
      issues.push({
        severity: "error",
        location: loc,
        feature: "ON DUPLICATE KEY UPDATE",
        why: `${DIALECT_SPECS[toDialect].label} does not support ON DUPLICATE KEY UPDATE.`,
        suggestedFix:
          toDialect === "postgresql" || toDialect === "sqlite"
            ? "Rewrite using ON CONFLICT (...) DO UPDATE SET ... ."
            : "Rewrite using MERGE INTO.",
      });
    }
    if (/\bFULL\s+(?:OUTER\s+)?JOIN\b/i.test(rewritten) && !DIALECT_SPECS[toDialect].supportsFullOuterJoin) {
      issues.push({
        severity: "error",
        location: loc,
        feature: "FULL OUTER JOIN",
        why: `${DIALECT_SPECS[toDialect].label} does not natively support FULL OUTER JOIN.`,
        suggestedFix: "Rewrite as LEFT JOIN UNION ALL RIGHT JOIN WHERE left_key IS NULL.",
      });
    }
    if (/\bFROM\s+DUAL\b/i.test(rewritten) && toDialect !== "oracle") {
      rewritten = rewritten.replace(/\s+FROM\s+DUAL\b/gi, "");
    }
    if (/\bCONNECT\s+BY\b/i.test(rewritten) && toDialect !== "oracle") {
      issues.push({
        severity: "error",
        location: loc,
        feature: "Oracle CONNECT BY hierarchical query",
        why: "CONNECT BY / START WITH is Oracle-specific.",
        suggestedFix: "Rewrite using a standard WITH RECURSIVE CTE.",
      });
    }
    if (/\bLATERAL\b/i.test(rewritten) && (toDialect === "sqlite" || toDialect === "sqlserver")) {
      issues.push({
        severity: "error",
        location: loc,
        feature: "LATERAL join",
        why:
          toDialect === "sqlserver"
            ? "SQL Server uses CROSS APPLY / OUTER APPLY instead of LATERAL."
            : "SQLite does not support LATERAL joins.",
        suggestedFix:
          toDialect === "sqlserver" ? "Replace JOIN LATERAL with CROSS APPLY or OUTER APPLY." : "Rewrite using a subquery or CTE.",
      });
    }

    convertedStatements.push(rewritten.endsWith(";") ? rewritten : `${rewritten};`);
  }

  return {
    sourceDialect: fromDialect,
    targetDialect: toDialect,
    sql: convertedStatements.join("\n\n"),
    conversionReport: {
      issueCount: issues.length,
      errors: issues.filter((i) => i.severity === "error").length,
      warnings: issues.filter((i) => i.severity === "warning").length,
      issues,
    },
  };
}

function pairConverter(from: SqlDialect, to: SqlDialect): SqlTool {
  return fromSqlText(
    (source, opts) => {
      const targetVersion = opts.str("targetVersion", DIALECT_SPECS[to].defaultVersion) ?? DIALECT_SPECS[to].defaultVersion;
      const includeReportComment = opts.bool("includeReportComment", false);
      const result = convertSqlDialect(source, from, to, targetVersion);
      if (includeReportComment) {
        const header =
          result.conversionReport.issueCount === 0
            ? `-- Converted ${DIALECT_SPECS[from].label} -> ${DIALECT_SPECS[to].label} (${targetVersion}): 0 manual review items.\n\n`
            : [
                `-- Conversion report (${DIALECT_SPECS[from].label} -> ${DIALECT_SPECS[to].label} ${targetVersion}): ${result.conversionReport.issueCount} item(s)`,
                ...result.conversionReport.issues.map(
                  (i) => `-- [${i.severity.toUpperCase()}] ${i.location} - ${i.feature}: ${i.why} Fix: ${i.suggestedFix}`,
                ),
                "",
              ].join("\n");
        return sqlText(`${header}${result.sql}`, `${from}-to-${to}.sql`, {
          from,
          to,
          issues: result.conversionReport.issueCount,
        });
      }
      return {
        sourceDialect: from,
        targetDialect: to,
        targetVersion,
        convertedSql: result.sql,
        conversionReport: result.conversionReport,
      };
    },
    [
      { name: "targetVersion", type: "text", default: DIALECT_SPECS[to].defaultVersion },
      { name: "includeReportComment", type: "boolean", default: false },
    ],
  );
}

export const dialectTools: Record<string, SqlTool> = {
  "postgresql-to-mysql": pairConverter("postgresql", "mysql"),
  "mysql-to-postgresql": pairConverter("mysql", "postgresql"),
  "oracle-to-postgresql": pairConverter("oracle", "postgresql"),
  "postgresql-to-oracle": pairConverter("postgresql", "oracle"),
  "sql-server-to-postgresql": pairConverter("sqlserver", "postgresql"),
  "postgresql-to-sql-server": pairConverter("postgresql", "sqlserver"),
  "oracle-to-mysql": pairConverter("oracle", "mysql"),
  "mysql-to-oracle": pairConverter("mysql", "oracle"),
  "sql-server-to-mysql": pairConverter("sqlserver", "mysql"),
  "mysql-to-sql-server": pairConverter("mysql", "sqlserver"),
  "sqlite-to-postgresql": pairConverter("sqlite", "postgresql"),
  "postgresql-to-sqlite": pairConverter("postgresql", "sqlite"),
  "sqlite-to-mysql": pairConverter("sqlite", "mysql"),
  "mysql-to-sqlite": pairConverter("mysql", "sqlite"),

  "database-data-type-converter": fromSqlForm(
    (opts) => {
      const sourceType = (opts.str("dataType", "VARCHAR(255)") ?? "VARCHAR(255)").trim();
      const targetDialect = getDialect(opts, "targetDialect", "oracle");
      const targetVersion =
        opts.str("targetVersion", DIALECT_SPECS[targetDialect].defaultVersion) ?? DIALECT_SPECS[targetDialect].defaultVersion;
      const mapped = mapSqlType(sourceType, targetDialect, targetVersion);
      const allDialects = Object.fromEntries(
        (["postgresql", "mysql", "mariadb", "oracle", "sqlserver", "sqlite", "standard"] as const).map((d) => [
          d,
          mapSqlType(sourceType, d).type,
        ]),
      );
      return {
        inputType: sourceType,
        canonicalType: mapped.canonical,
        targetDialect,
        targetVersion,
        convertedType: mapped.type,
        note: mapped.note ?? "Direct equivalent available.",
        allDialects,
      };
    },
    [
      { name: "dataType", type: "text", default: "VARCHAR(255)", required: true },
      { name: "targetDialect", type: "select", default: "oracle", options: dialectOpt().options },
      { name: "targetVersion", type: "text", default: "23ai" },
    ],
  ),

  "database-function-converter": fromSqlForm(
    (opts) => {
      const query = (opts.str("functionQuery", "COALESCE") ?? "COALESCE").trim().toLowerCase();
      const sourceDialect = getDialect(opts, "sourceDialect", "postgresql");
      const targetDialect = getDialect(opts, "targetDialect", "oracle");
      const matches = SQL_FUNCTION_MATRIX.filter(
        (row) => row.concept.includes(query) || Object.values(row).some((val) => val.toLowerCase().includes(query)),
      );
      return {
        query,
        sourceDialect,
        targetDialect,
        matchCount: matches.length,
        conversions: (matches.length ? matches : SQL_FUNCTION_MATRIX).map((row) => ({
          concept: row.concept,
          source: row[sourceDialect],
          target: row[targetDialect],
          standard: row.standard,
        })),
      };
    },
    [
      { name: "functionQuery", type: "text", default: "COALESCE", required: true },
      { name: "sourceDialect", type: "select", default: "postgresql", options: dialectOpt().options },
      { name: "targetDialect", type: "select", default: "oracle", options: dialectOpt().options },
    ],
  ),

  "database-dialect-comparison": fromSqlForm(
    (opts) => {
      const left = normalizeDialect(opts.str("leftDialect", "postgresql") ?? "postgresql");
      const right = normalizeDialect(opts.str("rightDialect", "mysql") ?? "mysql");
      const lSpec = DIALECT_SPECS[left];
      const rSpec = DIALECT_SPECS[right];
      return {
        leftDialect: lSpec.label,
        rightDialect: rSpec.label,
        featureComparison: [
          {
            feature: "Identifier Quoting",
            left: `${lSpec.quoteOpen}col${lSpec.quoteClose}`,
            right: `${rSpec.quoteOpen}col${rSpec.quoteClose}`,
          },
          { feature: "Auto-Increment / Identity", left: lSpec.autoIncrementSql, right: rSpec.autoIncrementSql },
          { feature: "Pagination", left: lSpec.paginationStyle, right: rSpec.paginationStyle },
          { feature: "Upsert Syntax", left: lSpec.upsertStyle, right: rSpec.upsertStyle },
          { feature: "String Concatenation", left: lSpec.stringConcat, right: rSpec.stringConcat },
          { feature: "Boolean Literals", left: `${lSpec.boolTrue} / ${lSpec.boolFalse}`, right: `${rSpec.boolTrue} / ${rSpec.boolFalse}` },
          { feature: "RETURNING Clause", left: lSpec.supportsReturning, right: rSpec.supportsReturning },
          { feature: "Materialized Views", left: lSpec.supportsMaterializedView, right: rSpec.supportsMaterializedView },
          { feature: "FULL OUTER JOIN", left: lSpec.supportsFullOuterJoin, right: rSpec.supportsFullOuterJoin },
          { feature: "Row-Level Security", left: lSpec.supportsRls, right: rSpec.supportsRls },
        ],
        typeComparison: SQL_TYPE_MATRIX.map((r) => ({ canonical: r.canonical, left: r[left], right: r[right] })),
        functionComparison: SQL_FUNCTION_MATRIX.map((r) => ({ concept: r.concept, left: r[left], right: r[right] })),
      };
    },
    [
      { name: "leftDialect", type: "select", default: "postgresql", options: dialectOpt().options },
      { name: "rightDialect", type: "select", default: "mysql", options: dialectOpt().options },
    ],
  ),
};
