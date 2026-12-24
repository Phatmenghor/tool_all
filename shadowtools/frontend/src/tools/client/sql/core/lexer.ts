/* Multi-dialect SQL lexical tokenizer and statement splitter with exact line/column tracking and input caps. */
import { ClientToolError } from "../../shared/report";
import { runtimeT } from "@/i18n/runtime";
import { SQL_LIMITS, type SqlDialect, type SqlStatementKind, type SqlStatementSlice, type SqlToken } from "./types";

export const SQL_KEYWORDS = new Set([
  "ADD",
  "AFTER",
  "ALL",
  "ALTER",
  "ANALYZE",
  "AND",
  "ANY",
  "AS",
  "ASC",
  "AUTO_INCREMENT",
  "AUTOINCREMENT",
  "BEFORE",
  "BEGIN",
  "BETWEEN",
  "BIGINT",
  "BINARY",
  "BIT",
  "BLOB",
  "BOOLEAN",
  "BY",
  "BYTEA",
  "CALL",
  "CASCADE",
  "CASE",
  "CAST",
  "CHAR",
  "CHARACTER",
  "CHECK",
  "CLOB",
  "COALESCE",
  "COLLATE",
  "COLUMN",
  "COMMENT",
  "COMMIT",
  "CONCURRENTLY",
  "CONFLICT",
  "CONSTRAINT",
  "CREATE",
  "CROSS",
  "CURRENT_DATE",
  "CURRENT_TIME",
  "CURRENT_TIMESTAMP",
  "CURRENT_USER",
  "CYCLE",
  "DATABASE",
  "DATE",
  "DATETIME",
  "DATETIME2",
  "DECIMAL",
  "DECLARE",
  "DEFAULT",
  "DEFERRABLE",
  "DELETE",
  "DENSE_RANK",
  "DESC",
  "DESCRIBE",
  "DISTINCT",
  "DO",
  "DOUBLE",
  "DROP",
  "EACH",
  "ELSE",
  "ELSIF",
  "END",
  "ENUM",
  "ESCAPE",
  "EXCEPT",
  "EXECUTE",
  "EXISTS",
  "EXPLAIN",
  "FALSE",
  "FETCH",
  "FILTER",
  "FIRST",
  "FLOAT",
  "FOLLOWING",
  "FOR",
  "FOREIGN",
  "FROM",
  "FULL",
  "FUNCTION",
  "GENERATED",
  "GLOBAL",
  "GRANT",
  "GROUP",
  "HAVING",
  "IDENTIFIED",
  "IDENTITY",
  "IF",
  "ILIKE",
  "IN",
  "INCREMENT",
  "INDEX",
  "INNER",
  "INSERT",
  "INSTEAD",
  "INT",
  "INTEGER",
  "INTERSECT",
  "INTERVAL",
  "INTO",
  "IS",
  "ISOLATION",
  "JOIN",
  "JSON",
  "JSONB",
  "KEY",
  "LAG",
  "LANGUAGE",
  "LAST",
  "LEAD",
  "LEFT",
  "LEVEL",
  "LIKE",
  "LIMIT",
  "LOCAL",
  "LOCK",
  "MATCHED",
  "MATERIALIZED",
  "MAXVALUE",
  "MERGE",
  "MINVALUE",
  "MODIFY",
  "NATURAL",
  "NEXT",
  "NO",
  "NOT",
  "NOTHING",
  "NOWAIT",
  "NULL",
  "NULLS",
  "NUMBER",
  "NUMERIC",
  "NVARCHAR",
  "OF",
  "OFFSET",
  "ON",
  "ONLY",
  "OR",
  "ORDER",
  "OUTER",
  "OVER",
  "PARTITION",
  "PASSWORD",
  "PIVOT",
  "POLICY",
  "PRAGMA",
  "PRECEDING",
  "PRECISION",
  "PRIMARY",
  "PRIVILEGES",
  "PROCEDURE",
  "PUBLIC",
  "QUALIFY",
  "RANGE",
  "RANK",
  "READ",
  "REAL",
  "RECURSIVE",
  "REFERENCES",
  "REFRESH",
  "REINDEX",
  "RELEASE",
  "RENAME",
  "REPLACE",
  "RESTRICT",
  "RETURN",
  "RETURNING",
  "RETURNS",
  "REVOKE",
  "RIGHT",
  "ROLE",
  "ROLLBACK",
  "ROW",
  "ROW_NUMBER",
  "ROWS",
  "SCHEMA",
  "SECURITY",
  "SELECT",
  "SEQUENCE",
  "SERIAL",
  "SESSION",
  "SET",
  "SHOW",
  "SMALLINT",
  "SOME",
  "START",
  "STORED",
  "SUBPARTITION",
  "SYSDATE",
  "SYSTIMESTAMP",
  "TABLE",
  "TABLESPACE",
  "TEMP",
  "TEMPORARY",
  "TEXT",
  "THEN",
  "TIME",
  "TIMESTAMP",
  "TIMESTAMPTZ",
  "TO",
  "TOP",
  "TRANSACTION",
  "TRIGGER",
  "TRUE",
  "TRUNCATE",
  "TYPE",
  "UNBOUNDED",
  "UNION",
  "UNIQUE",
  "UNPIVOT",
  "UNSIGNED",
  "UPDATE",
  "USE",
  "USER",
  "USING",
  "UUID",
  "VACUUM",
  "VALUES",
  "VARCHAR",
  "VARCHAR2",
  "VARYING",
  "VIEW",
  "WHEN",
  "WHERE",
  "WINDOW",
  "WITH",
  "WITHOUT",
  "WRITE",
  "ZONE",
]);

/** Checks input byte/character budgets before tokenizing or parsing. */
export function assertSqlInputSize(source: string): void {
  if (source.length > SQL_LIMITS.maxChars) {
    throw new ClientToolError("INPUT_TOO_LARGE", runtimeT("sqlTools.errors.inputTooLarge", { limit: String(SQL_LIMITS.maxChars) }));
  }
}

/** Tokenizes SQL text across dialects with accurate 1-based line and column positions. */
export function tokenizeSql(source: string, dialect: SqlDialect = "postgresql"): SqlToken[] {
  assertSqlInputSize(source);
  const tokens: SqlToken[] = [];
  let i = 0;
  let line = 1;
  let col = 1;
  const len = source.length;

  const push = (kind: SqlToken["kind"], start: number, end: number, sLine: number, sCol: number) => {
    if (tokens.length >= SQL_LIMITS.maxTokens) {
      throw new ClientToolError("TOKEN_LIMIT", runtimeT("sqlTools.errors.tokenLimit", { limit: String(SQL_LIMITS.maxTokens) }));
    }
    const value = source.slice(start, end);
    tokens.push({ kind, value, upper: value.toUpperCase(), start, end, line: sLine, column: sCol });
  };

  const advance = (count = 1) => {
    for (let k = 0; k < count && i < len; k += 1) {
      if (source[i] === "\n") {
        line += 1;
        col = 1;
      } else {
        col += 1;
      }
      i += 1;
    }
  };

  while (i < len) {
    const ch = source[i];
    const next = source[i + 1] ?? "";
    const start = i;
    const sLine = line;
    const sCol = col;

    // Whitespace
    if (/\s/.test(ch)) {
      while (i < len && /\s/.test(source[i])) advance();
      push("whitespace", start, i, sLine, sCol);
      continue;
    }

    // Line comment: -- or # (MySQL/MariaDB)
    if ((ch === "-" && next === "-") || (ch === "#" && (dialect === "mysql" || dialect === "mariadb"))) {
      while (i < len && source[i] !== "\n") advance();
      push("comment_line", start, i, sLine, sCol);
      continue;
    }

    // Block comment: /* ... */ (supports nesting for PostgreSQL)
    if (ch === "/" && next === "*") {
      advance(2);
      let depth = 1;
      while (i < len && depth > 0) {
        if (dialect === "postgresql" && source[i] === "/" && source[i + 1] === "*") {
          depth += 1;
          advance(2);
        } else if (source[i] === "*" && source[i + 1] === "/") {
          depth -= 1;
          advance(2);
        } else {
          advance();
        }
      }
      if (depth > 0) {
        throw new ClientToolError(
          "UNTERMINATED_COMMENT",
          runtimeT("sqlTools.errors.unterminatedComment", { line: String(sLine), column: String(sCol) }),
        );
      }
      push("comment_block", start, i, sLine, sCol);
      continue;
    }

    // PostgreSQL dollar-quoted string: $tag$...$tag$
    if (ch === "$" && dialect === "postgresql") {
      const rest = source.slice(i);
      const tagMatch = /^\$([A-Za-z_][A-Za-z0-9_]*)?\$/.exec(rest);
      if (tagMatch) {
        const tag = tagMatch[0];
        advance(tag.length);
        const closeIdx = source.indexOf(tag, i);
        if (closeIdx === -1) {
          throw new ClientToolError(
            "UNTERMINATED_STRING",
            runtimeT("sqlTools.errors.unterminatedString", { line: String(sLine), column: String(sCol) }),
          );
        }
        advance(closeIdx - i + tag.length);
        push("string", start, i, sLine, sCol);
        continue;
      }
    }

    // Prefixed string literal: E'...', N'...', X'...', B'...'
    if (/[EeNnXxBb]/.test(ch) && next === "'") {
      const isEscape = ch === "E" || ch === "e";
      advance(2);
      let closed = false;
      while (i < len) {
        if ((isEscape || dialect === "mysql" || dialect === "mariadb") && source[i] === "\\" && i + 1 < len) {
          advance(2);
          continue;
        }
        if (source[i] === "'") {
          if (source[i + 1] === "'") {
            advance(2);
            continue;
          }
          advance();
          closed = true;
          break;
        }
        advance();
      }
      if (!closed) {
        throw new ClientToolError(
          "UNTERMINATED_STRING",
          runtimeT("sqlTools.errors.unterminatedString", { line: String(sLine), column: String(sCol) }),
        );
      }
      push("string", start, i, sLine, sCol);
      continue;
    }

    // Single-quoted string literal
    if (ch === "'") {
      advance();
      let closed = false;
      while (i < len) {
        if ((dialect === "mysql" || dialect === "mariadb") && source[i] === "\\" && i + 1 < len) {
          advance(2);
          continue;
        }
        if (source[i] === "'") {
          if (source[i + 1] === "'") {
            advance(2);
            continue;
          }
          advance();
          closed = true;
          break;
        }
        advance();
      }
      if (!closed) {
        throw new ClientToolError(
          "UNTERMINATED_STRING",
          runtimeT("sqlTools.errors.unterminatedString", { line: String(sLine), column: String(sCol) }),
        );
      }
      push("string", start, i, sLine, sCol);
      continue;
    }

    // Quoted identifiers: "x", `x`, [x]
    if (ch === '"' || ch === "`" || ch === "[") {
      const closeCh = ch === "[" ? "]" : ch;
      advance();
      let closed = false;
      while (i < len) {
        if (source[i] === closeCh) {
          if (source[i + 1] === closeCh) {
            advance(2);
            continue;
          }
          advance();
          closed = true;
          break;
        }
        advance();
      }
      if (!closed) {
        throw new ClientToolError(
          "UNTERMINATED_IDENTIFIER",
          runtimeT("sqlTools.errors.unterminatedIdentifier", { line: String(sLine), column: String(sCol) }),
        );
      }
      push("quoted_identifier", start, i, sLine, sCol);
      continue;
    }

    // Bind parameters: $1, :name, @name, ?
    if (
      ch === "?" ||
      (ch === "$" && /\d/.test(next)) ||
      ((ch === ":" || ch === "@") && /[A-Za-z_]/.test(next) && !(ch === ":" && source[i - 1] === ":"))
    ) {
      advance();
      while (i < len && /[A-Za-z0-9_]/.test(source[i])) advance();
      push("parameter", start, i, sLine, sCol);
      continue;
    }

    // Numeric literal
    if (/\d/.test(ch) || (ch === "." && /\d/.test(next))) {
      while (i < len && /[\d.]/.test(source[i])) advance();
      if (i < len && (source[i] === "e" || source[i] === "E")) {
        advance();
        if (i < len && (source[i] === "+" || source[i] === "-")) advance();
        while (i < len && /\d/.test(source[i])) advance();
      }
      push("number", start, i, sLine, sCol);
      continue;
    }

    // Identifiers and keywords (Unicode-aware)
    if (/[\p{L}_]/u.test(ch)) {
      while (i < len && /[\p{L}\p{N}_$]/u.test(source[i])) advance();
      const word = source.slice(start, i);
      push(SQL_KEYWORDS.has(word.toUpperCase()) ? "keyword" : "identifier", start, i, sLine, sCol);
      continue;
    }

    // Multi-char operators
    const two = ch + next;
    const three = source.slice(i, i + 3);
    if (three === "->>" || three === "#>>" || three === "<=>") {
      advance(3);
      push("operator", start, i, sLine, sCol);
      continue;
    }
    if (["<>", "!=", "<=", ">=", "||", "::", "->", "#>", "@>", "<@", ":=", "=>", "&&"].includes(two)) {
      advance(2);
      push("operator", start, i, sLine, sCol);
      continue;
    }

    // Punctuation
    if ("(),;.".includes(ch)) {
      advance();
      push("punctuation", start, i, sLine, sCol);
      continue;
    }

    // Single-char operator
    advance();
    push("operator", start, i, sLine, sCol);
  }

  return tokens;
}

/** Returns only non-whitespace, non-comment tokens. */
export function significantTokens(tokens: readonly SqlToken[]): SqlToken[] {
  return tokens.filter((t) => t.kind !== "whitespace" && t.kind !== "comment_line" && t.kind !== "comment_block");
}

/** Classifies a statement from its leading significant tokens. */
export function detectStatementKind(tokens: readonly SqlToken[]): SqlStatementKind {
  const sig = significantTokens(tokens);
  if (sig.length === 0) return "UNKNOWN";
  const first = sig[0].upper;
  const known: readonly SqlStatementKind[] = [
    "SELECT",
    "INSERT",
    "UPDATE",
    "DELETE",
    "MERGE",
    "CREATE",
    "ALTER",
    "DROP",
    "TRUNCATE",
    "RENAME",
    "GRANT",
    "REVOKE",
    "BEGIN",
    "COMMIT",
    "ROLLBACK",
    "SAVEPOINT",
    "EXPLAIN",
    "ANALYZE",
    "VACUUM",
    "SET",
    "SHOW",
    "USE",
    "WITH",
    "CALL",
  ];
  if ((known as readonly string[]).includes(first)) return first as SqlStatementKind;
  if (first === "START" && sig[1]?.upper === "TRANSACTION") return "BEGIN";
  if (first === "REPLACE" && sig[1]?.upper === "INTO") return "INSERT";
  if (first === "EXEC" || first === "EXECUTE") return "CALL";
  return "UNKNOWN";
}

/** Splits a SQL script into individual statements while respecting strings, comments, dollar-quoting, and BEGIN..END blocks. */
export function splitSqlStatements(source: string, dialect: SqlDialect = "postgresql"): SqlStatementSlice[] {
  const tokens = tokenizeSql(source, dialect);
  const statements: SqlStatementSlice[] = [];
  let current: SqlToken[] = [];
  let parenDepth = 0;
  let blockDepth = 0;
  let inRoutineDef = false;

  const flush = () => {
    const sig = significantTokens(current);
    if (sig.length === 0) {
      current = [];
      return;
    }
    if (statements.length >= SQL_LIMITS.maxStatements) {
      throw new ClientToolError("STATEMENT_LIMIT", runtimeT("sqlTools.errors.statementLimit", { limit: String(SQL_LIMITS.maxStatements) }));
    }
    const startIdx = sig[0].start;
    const endIdx = sig[sig.length - 1].end;
    const text = source.slice(startIdx, endIdx).trim();
    statements.push({
      index: statements.length + 1,
      text,
      startLine: sig[0].line,
      startColumn: sig[0].column,
      endLine: sig[sig.length - 1].line,
      kind: detectStatementKind(current),
      tokens: current,
    });
    current = [];
    blockDepth = 0;
    inRoutineDef = false;
  };

  for (let i = 0; i < tokens.length; i += 1) {
    const tok = tokens[i];
    if (tok.kind === "punctuation" && tok.value === "(") parenDepth += 1;
    else if (tok.kind === "punctuation" && tok.value === ")") parenDepth = Math.max(0, parenDepth - 1);

    if (tok.kind === "keyword") {
      if (tok.upper === "PROCEDURE" || tok.upper === "FUNCTION" || tok.upper === "TRIGGER") {
        inRoutineDef = true;
      } else if (tok.upper === "BEGIN" && inRoutineDef) {
        blockDepth += 1;
      } else if (tok.upper === "CASE") {
        blockDepth += 1;
      } else if (tok.upper === "END" && blockDepth > 0) {
        blockDepth -= 1;
      }
    }

    // Oracle SQL*Plus block terminator `/` on its own line
    if (dialect === "oracle" && tok.kind === "operator" && tok.value === "/" && tok.column === 1 && parenDepth === 0 && blockDepth === 0) {
      flush();
      continue;
    }

    if (tok.kind === "punctuation" && tok.value === ";" && parenDepth === 0 && blockDepth === 0) {
      flush();
      continue;
    }
    current.push(tok);
  }
  flush();
  return statements;
}

/** Strips SQL comments while preserving quoted strings and identifiers intact. */
export function stripSqlComments(source: string, dialect: SqlDialect = "postgresql", keepHints = false): string {
  const tokens = tokenizeSql(source, dialect);
  const out: string[] = [];
  for (const tok of tokens) {
    if (tok.kind === "comment_line") continue;
    if (tok.kind === "comment_block") {
      if (keepHints && tok.value.startsWith("/*+")) out.push(tok.value);
      continue;
    }
    out.push(tok.value);
  }
  return out
    .join("")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}
