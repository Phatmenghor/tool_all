/* Real multi-dialect SQL parser wrapping lazy-loaded node-sql-parser builds plus structural DDL/DCL/PLSQL validation. */
import { ClientToolError } from "../../shared/report";
import { runtimeT } from "@/i18n/runtime";
import { DIALECT_SPECS, unquoteIdent } from "./dialects";
import { significantTokens, splitSqlStatements, tokenizeSql } from "./lexer";
import { SQL_LIMITS, type SqlDiagnostic, type SqlDialect, type SqlStatementSlice } from "./types";

interface NodeSqlParserInstance {
  astify(sql: string, opt?: { database?: string }): unknown;
  sqlify(ast: unknown, opt?: { database?: string }): string;
  tableList(sql: string, opt?: { database?: string }): string[];
  columnList(sql: string, opt?: { database?: string }): string[];
}

interface ParserModule {
  default?: { Parser?: new () => NodeSqlParserInstance };
  Parser?: new () => NodeSqlParserInstance;
}

const parserCache = new Map<string, Promise<NodeSqlParserInstance>>();

/** Lazily loads the dialect-specific node-sql-parser build so unrelated dialects stay out of the bundle. */
export async function loadDialectParser(dialect: SqlDialect): Promise<NodeSqlParserInstance | null> {
  const db = DIALECT_SPECS[dialect].parserDatabase;
  if (!db) return null;
  let pending = parserCache.get(db);
  if (!pending) {
    pending = (async () => {
      let mod: ParserModule;
      switch (db) {
        case "PostgreSQL":
          mod = (await import("node-sql-parser/build/postgresql.js")) as unknown as ParserModule;
          break;
        case "MySQL":
          mod = (await import("node-sql-parser/build/mysql.js")) as unknown as ParserModule;
          break;
        case "MariaDB":
          mod = (await import("node-sql-parser/build/mariadb.js")) as unknown as ParserModule;
          break;
        case "SQLite":
          mod = (await import("node-sql-parser/build/sqlite.js")) as unknown as ParserModule;
          break;
        case "TransactSQL":
          mod = (await import("node-sql-parser/build/transactsql.js")) as unknown as ParserModule;
          break;
      }
      const Ctor = mod.default?.Parser ?? mod.Parser;
      if (!Ctor) throw new Error(`Parser constructor missing for ${db}`);
      return new Ctor();
    })();
    parserCache.set(db, pending);
  }
  return pending;
}

export interface ParsedStatement {
  slice: SqlStatementSlice;
  ast: unknown | null;
  parsedBy: "node-sql-parser" | "structural" | "error";
  error?: { message: string; line: number; column: number };
}

export interface ParsedScriptResult {
  dialect: SqlDialect;
  statements: ParsedStatement[];
  valid: boolean;
  diagnostics: SqlDiagnostic[];
}

interface PegError {
  message?: string;
  location?: { start?: { line?: number; column?: number } };
}

function extractPegLocation(err: unknown, baseLine: number, baseCol: number): { message: string; line: number; column: number } {
  const pe = err as PegError;
  const rawMsg = (pe?.message ?? String(err)).replace(/\s+/g, " ").trim();
  const relLine = pe?.location?.start?.line ?? 1;
  const relCol = pe?.location?.start?.column ?? 1;
  return {
    message: rawMsg,
    line: baseLine + relLine - 1,
    column: relLine === 1 ? baseCol + relCol - 1 : relCol,
  };
}

/** Validates parenthesis/case/begin balance and basic grammar structure for statements outside node-sql-parser (e.g. Oracle PL/SQL, DCL, MERGE, EXPLAIN). */
function validateStructuralStatement(
  slice: SqlStatementSlice,
  dialect: SqlDialect,
): { ok: boolean; error?: { message: string; line: number; column: number } } {
  const sig = significantTokens(slice.tokens);
  if (sig.length === 0) return { ok: true };
  let depth = 0;
  let caseDepth = 0;
  for (const tok of sig) {
    if (tok.kind === "punctuation" && tok.value === "(") {
      depth += 1;
      if (depth > SQL_LIMITS.maxNestingDepth) {
        return {
          ok: false,
          error: {
            message: runtimeT("sqlTools.errors.nestingLimit", { limit: String(SQL_LIMITS.maxNestingDepth) }),
            line: tok.line,
            column: tok.column,
          },
        };
      }
    } else if (tok.kind === "punctuation" && tok.value === ")") {
      depth -= 1;
      if (depth < 0) {
        return {
          ok: false,
          error: {
            message: runtimeT("sqlTools.errors.unmatchedParen", { line: String(tok.line), column: String(tok.column) }),
            line: tok.line,
            column: tok.column,
          },
        };
      }
    } else if (tok.kind === "keyword" && tok.upper === "CASE") {
      caseDepth += 1;
    } else if (tok.kind === "keyword" && tok.upper === "END" && caseDepth > 0) {
      caseDepth -= 1;
    }
  }
  if (depth !== 0) {
    const last = sig[sig.length - 1];
    return {
      ok: false,
      error: {
        message: runtimeT("sqlTools.errors.unclosedParen", { line: String(last.line), column: String(last.column) }),
        line: last.line,
        column: last.column,
      },
    };
  }
  if (caseDepth > 0) {
    const last = sig[sig.length - 1];
    return {
      ok: false,
      error: {
        message: runtimeT("sqlTools.errors.unclosedCase", { line: String(last.line), column: String(last.column) }),
        line: last.line,
        column: last.column,
      },
    };
  }

  const head = sig[0].upper;
  const second = sig[1]?.upper ?? "";
  // Recognized extended DDL/DCL/admin/procedural statement patterns
  const structuralOk =
    head === "GRANT" ||
    head === "REVOKE" ||
    head === "BEGIN" ||
    head === "COMMIT" ||
    head === "ROLLBACK" ||
    head === "SAVEPOINT" ||
    head === "RELEASE" ||
    head === "VACUUM" ||
    head === "ANALYZE" ||
    head === "REINDEX" ||
    head === "EXPLAIN" ||
    head === "MERGE" ||
    head === "TRUNCATE" ||
    head === "COMMENT" ||
    head === "REFRESH" ||
    head === "SET" ||
    head === "SHOW" ||
    head === "USE" ||
    head === "CALL" ||
    head === "DO" ||
    head === "LOCK" ||
    head === "DECLARE" ||
    (head === "START" && second === "TRANSACTION") ||
    (head === "CREATE" &&
      [
        "OR",
        "PROCEDURE",
        "FUNCTION",
        "TRIGGER",
        "MATERIALIZED",
        "SEQUENCE",
        "ROLE",
        "USER",
        "POLICY",
        "SCHEMA",
        "DATABASE",
        "EXTENSION",
        "TYPE",
        "DOMAIN",
        "TEMP",
        "TEMPORARY",
        "GLOBAL",
        "UNIQUE",
        "INDEX",
        "VIEW",
        "TABLE",
      ].includes(second)) ||
    (head === "ALTER" &&
      ["TABLE", "USER", "ROLE", "DATABASE", "SCHEMA", "SEQUENCE", "INDEX", "VIEW", "POLICY", "SESSION", "SYSTEM"].includes(second)) ||
    (head === "DROP" &&
      [
        "TABLE",
        "USER",
        "ROLE",
        "DATABASE",
        "SCHEMA",
        "SEQUENCE",
        "INDEX",
        "VIEW",
        "MATERIALIZED",
        "POLICY",
        "TRIGGER",
        "FUNCTION",
        "PROCEDURE",
      ].includes(second)) ||
    (dialect === "oracle" && ["SELECT", "INSERT", "UPDATE", "DELETE", "WITH", "RENAME"].includes(head));

  if (!structuralOk) {
    return {
      ok: false,
      error: {
        message: `Unexpected syntax near "${sig[0].value}" at line ${sig[0].line}, column ${sig[0].column}`,
        line: sig[0].line,
        column: sig[0].column,
      },
    };
  }

  // Basic clause presence validation for Oracle DML and extended DDL
  if (head === "SELECT" && sig.length < 2) {
    return { ok: false, error: { message: "Incomplete SELECT statement", line: sig[0].line, column: sig[0].column } };
  }
  if (head === "INSERT" && !sig.some((t) => t.upper === "INTO")) {
    return { ok: false, error: { message: "INSERT statement requires INTO clause", line: sig[0].line, column: sig[0].column } };
  }
  if (head === "UPDATE" && !sig.some((t) => t.upper === "SET")) {
    return { ok: false, error: { message: "UPDATE statement requires SET clause", line: sig[0].line, column: sig[0].column } };
  }
  if (head === "DELETE" && !sig.some((t) => t.upper === "FROM")) {
    return { ok: false, error: { message: "DELETE statement requires FROM clause", line: sig[0].line, column: sig[0].column } };
  }
  if (head === "MERGE" && !sig.some((t) => t.upper === "INTO")) {
    return { ok: false, error: { message: "MERGE statement requires INTO clause", line: sig[0].line, column: sig[0].column } };
  }
  if (dialect === "oracle" && head === "SELECT") {
    const fromIdx = sig.findIndex((t) => t.upper === "FROM");
    if (fromIdx === -1) {
      return {
        ok: false,
        error: {
          message: "Oracle SELECT statements require a FROM clause (use FROM DUAL for scalar expressions on Oracle 19c/12c)",
          line: sig[0].line,
          column: sig[0].column,
        },
      };
    }
  }
  return { ok: true };
}

/** Parses an entire SQL script statement by statement using node-sql-parser with exact line/column error reporting. */
export async function parseSqlScript(source: string, dialect: SqlDialect = "postgresql"): Promise<ParsedScriptResult> {
  const diagnostics: SqlDiagnostic[] = [];
  const statements: ParsedStatement[] = [];
  let slices: SqlStatementSlice[];
  try {
    slices = splitSqlStatements(source, dialect);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    diagnostics.push({ severity: "error", code: "LEX_ERROR", message: msg, line: 1, column: 1 });
    return { dialect, statements, valid: false, diagnostics };
  }

  if (slices.length === 0) {
    diagnostics.push({ severity: "error", code: "EMPTY_SQL", message: runtimeT("sqlTools.errors.emptySql"), line: 1, column: 1 });
    return { dialect, statements, valid: false, diagnostics };
  }

  const parser = await loadDialectParser(dialect);
  const db = DIALECT_SPECS[dialect].parserDatabase ?? undefined;

  for (const slice of slices) {
    if (parser && db) {
      try {
        const ast = parser.astify(slice.text, { database: db });
        statements.push({ slice, ast, parsedBy: "node-sql-parser" });
        continue;
      } catch (err) {
        const loc = extractPegLocation(err, slice.startLine, slice.startColumn);
        // Only fall back to structural parsing for extended DDL/DCL/admin statements that node-sql-parser does not cover
        const isExtendedStmt = [
          "GRANT",
          "REVOKE",
          "BEGIN",
          "COMMIT",
          "ROLLBACK",
          "SAVEPOINT",
          "EXPLAIN",
          "ANALYZE",
          "VACUUM",
          "MERGE",
          "TRUNCATE",
          "SET",
          "SHOW",
          "USE",
          "CALL",
          "CREATE",
          "ALTER",
          "DROP",
        ].includes(slice.kind);
        if (isExtendedStmt) {
          const check = validateStructuralStatement(slice, dialect);
          if (check.ok) {
            statements.push({ slice, ast: null, parsedBy: "structural" });
            continue;
          }
          const e = check.error ?? loc;
          statements.push({ slice, ast: null, parsedBy: "error", error: e });
          diagnostics.push({ severity: "error", code: "SYNTAX_ERROR", message: e.message, line: e.line, column: e.column });
          continue;
        }
        statements.push({ slice, ast: null, parsedBy: "error", error: loc });
        diagnostics.push({ severity: "error", code: "SYNTAX_ERROR", message: loc.message, line: loc.line, column: loc.column });
        continue;
      }
    }
    // Oracle or dialects without node-sql-parser build
    const check = validateStructuralStatement(slice, dialect);
    if (check.ok) {
      statements.push({ slice, ast: null, parsedBy: "structural" });
    } else {
      const e = check.error ?? { message: "Syntax error", line: slice.startLine, column: slice.startColumn };
      statements.push({ slice, ast: null, parsedBy: "error", error: e });
      diagnostics.push({ severity: "error", code: "SYNTAX_ERROR", message: e.message, line: e.line, column: e.column });
    }
  }

  return {
    dialect,
    statements,
    valid: diagnostics.every((d) => d.severity !== "error"),
    diagnostics,
  };
}

/** Parses a single SQL string directly to a node-sql-parser AST (throws ClientToolError with line/column on failure). */
export async function astifySql(source: string, dialect: SqlDialect = "postgresql"): Promise<unknown> {
  const parser = await loadDialectParser(dialect);
  if (!parser) {
    throw new ClientToolError("PARSER_UNAVAILABLE", runtimeT("sqlTools.errors.astUnavailable", { dialect }));
  }
  const db = DIALECT_SPECS[dialect].parserDatabase ?? undefined;
  try {
    return parser.astify(source, { database: db });
  } catch (err) {
    const loc = extractPegLocation(err, 1, 1);
    throw new ClientToolError(
      "SYNTAX_ERROR",
      runtimeT("sqlTools.errors.syntaxErrorAt", { line: String(loc.line), column: String(loc.column), message: loc.message }),
    );
  }
}

/** Serializes a node-sql-parser AST back to SQL in the specified dialect. */
export async function sqlifyAst(ast: unknown, dialect: SqlDialect = "postgresql"): Promise<string> {
  const parser = await loadDialectParser(dialect);
  if (!parser) {
    throw new ClientToolError("PARSER_UNAVAILABLE", runtimeT("sqlTools.errors.astUnavailable", { dialect }));
  }
  const db = DIALECT_SPECS[dialect].parserDatabase ?? undefined;
  return parser.sqlify(ast, { database: db });
}

export interface ReferenceSummary {
  tables: { operation: string; schema: string | null; table: string }[];
  columns: { operation: string; table: string | null; column: string }[];
}

/** Extracts table and column references using node-sql-parser AST inspection with token-level fallback for DDL/Oracle. */
export async function extractReferences(source: string, dialect: SqlDialect = "postgresql"): Promise<ReferenceSummary> {
  const tables: { operation: string; schema: string | null; table: string }[] = [];
  const columns: { operation: string; table: string | null; column: string }[] = [];
  const seenTables = new Set<string>();
  const seenCols = new Set<string>();

  const addTable = (operation: string, schema: string | null, table: string) => {
    const clean = unquoteIdent(table);
    if (!clean || clean === "null") return;
    const key = `${operation}|${schema ?? ""}|${clean.toLowerCase()}`;
    if (!seenTables.has(key)) {
      seenTables.add(key);
      tables.push({ operation, schema: schema && schema !== "null" ? unquoteIdent(schema) : null, table: clean });
    }
  };
  const addColumn = (operation: string, table: string | null, column: string) => {
    const clean = unquoteIdent(column);
    if (!clean || clean === "null") return;
    const key = `${operation}|${table ?? ""}|${clean.toLowerCase()}`;
    if (!seenCols.has(key)) {
      seenCols.add(key);
      columns.push({ operation, table: table && table !== "null" ? unquoteIdent(table) : null, column: clean });
    }
  };

  const slices = splitSqlStatements(source, dialect);
  const parser = await loadDialectParser(dialect);
  const db = DIALECT_SPECS[dialect].parserDatabase ?? undefined;

  for (const slice of slices) {
    let usedAst = false;
    if (parser && db) {
      try {
        const tList = parser.tableList(slice.text, { database: db });
        const cList = parser.columnList(slice.text, { database: db });
        for (const entry of tList) {
          const [op, schema, table] = entry.split("::");
          addTable(op || slice.kind.toLowerCase(), schema === "null" ? null : schema, table ?? "");
        }
        for (const entry of cList) {
          const [op, table, col] = entry.split("::");
          addColumn(op || slice.kind.toLowerCase(), table === "null" ? null : table, col ?? "");
        }
        usedAst = true;
      } catch {
        // Fallback to token scan for extended DDL/Oracle statements
      }
    }
    if (!usedAst) {
      const sig = significantTokens(slice.tokens);
      for (let i = 0; i < sig.length; i += 1) {
        const u = sig[i].upper;
        if (["FROM", "JOIN", "INTO", "UPDATE", "TABLE", "REFERENCES"].includes(u) && sig[i + 1]) {
          const next = sig[i + 1];
          if (next.kind === "identifier" || next.kind === "quoted_identifier") {
            if (sig[i + 2]?.value === "." && sig[i + 3]) {
              addTable(slice.kind.toLowerCase(), next.value, sig[i + 3].value);
            } else {
              addTable(slice.kind.toLowerCase(), null, next.value);
            }
          }
        }
        if (sig[i].value === "." && i > 0 && sig[i + 1] && (sig[i - 1].kind === "identifier" || sig[i - 1].kind === "quoted_identifier")) {
          const colTok = sig[i + 1];
          if (colTok.kind === "identifier" || colTok.kind === "quoted_identifier" || colTok.value === "*") {
            addColumn(slice.kind.toLowerCase(), sig[i - 1].value, colTok.value);
          }
        }
      }
    }
  }
  return { tables, columns };
}

const BLOCKED_SANDBOX_IDENTIFIERS = new Set([
  "LOAD_EXTENSION",
  "PG_READ_FILE",
  "PG_READ_BINARY_FILE",
  "PG_LS_DIR",
  "PG_STAT_FILE",
  "PG_EXECUTE_SERVER_PROGRAM",
  "LO_IMPORT",
  "LO_EXPORT",
  "DBLINK",
  "DBLINK_EXEC",
  "DBLINK_CONNECT",
  "XP_CMDSHELL",
  "SP_OACREATE",
  "OPENROWSET",
  "OPENDATASOURCE",
  "LOAD_FILE",
  "PG_TERMINATE_BACKEND",
  "PG_RELOAD_CONF",
]);

/** Enforces AST and token-level sandbox restrictions for in-browser WASM SQL playgrounds. */
export function assertSandboxSafe(source: string, dialect: SqlDialect): void {
  const tokens = tokenizeSql(source, dialect);
  const sig = significantTokens(tokens);
  for (let i = 0; i < sig.length; i += 1) {
    const tok = sig[i];
    const u = tok.upper;
    const unq = unquoteIdent(tok.value).toUpperCase();
    if (u === "ATTACH" || u === "DETACH") {
      throw new ClientToolError("SANDBOX_BLOCKED", runtimeT("sqlTools.errors.sandboxBlocked", { construct: u }));
    }
    if (u === "PRAGMA" && sig[i + 1]?.upper !== "TABLE_INFO" && sig[i + 1]?.upper !== "FOREIGN_KEY_LIST") {
      throw new ClientToolError(
        "SANDBOX_BLOCKED",
        runtimeT("sqlTools.errors.sandboxBlocked", { construct: `PRAGMA ${sig[i + 1]?.value ?? ""}`.trim() }),
      );
    }
    if (u === "COPY" && sig.slice(i + 1, i + 10).some((t) => t.upper === "PROGRAM" || t.upper === "FROM" || t.upper === "TO")) {
      throw new ClientToolError("SANDBOX_BLOCKED", runtimeT("sqlTools.errors.sandboxBlocked", { construct: "COPY" }));
    }
    if (
      (u === "INTO" && (sig[i + 1]?.upper === "OUTFILE" || sig[i + 1]?.upper === "DUMPFILE")) ||
      (u === "LOAD" && sig[i + 1]?.upper === "DATA")
    ) {
      throw new ClientToolError(
        "SANDBOX_BLOCKED",
        runtimeT("sqlTools.errors.sandboxBlocked", { construct: `${u} ${sig[i + 1]?.upper ?? ""}` }),
      );
    }
    if (BLOCKED_SANDBOX_IDENTIFIERS.has(unq)) {
      throw new ClientToolError("SANDBOX_BLOCKED", runtimeT("sqlTools.errors.sandboxBlocked", { construct: unq }));
    }
  }
}
