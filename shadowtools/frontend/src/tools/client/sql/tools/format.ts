/* Group 1: Formatting & Editing engines (11 new tools; sql-formatter is reused in place). */
import { khActive } from "../core/kh";
import { format as sqlFormat } from "sql-formatter";
import { ClientToolError } from "../../shared/report";
import { runtimeT } from "@/i18n/runtime";
import { DIALECT_SPECS, formatPagination, quoteIdent, quoteLiteral, quoteQualified } from "../core/dialects";
import { significantTokens, splitSqlStatements, stripSqlComments, tokenizeSql } from "../core/lexer";
import { parseSqlScript } from "../core/parser";
import { dialectOpt, fromSqlForm, fromSqlText, getDialect, indentOpt, splitList, sqlText, type SqlTool } from "../core/spec";

function safeFormat(
  source: string,
  dialect: ReturnType<typeof getDialect>,
  tabWidth = 2,
  keywordCase: "upper" | "lower" | "preserve" = "upper",
): string {
  const language = DIALECT_SPECS[dialect].formatterLanguage;
  try {
    return sqlFormat(source, { language, tabWidth, keywordCase, linesBetweenQueries: 2 });
  } catch {
    // Fallback to standard SQL formatter if vendor extension exceeds dialect formatter grammar
    return sqlFormat(source, { language: "sql", tabWidth, keywordCase, linesBetweenQueries: 2 });
  }
}

export const formatTools: Record<string, SqlTool> = {
  "sql-minifier": fromSqlText(
    async (source, opts) => {
      const dialect = getDialect(opts);
      const keepComments = opts.bool("keepComments", false);
      const parsed = await parseSqlScript(source, dialect);
      if (!parsed.valid) {
        const first = parsed.diagnostics[0];
        throw new ClientToolError("SYNTAX_ERROR", `${first.message}${first.line ? ` (line ${first.line}, col ${first.column ?? 1})` : ""}`);
      }
      const tokens = tokenizeSql(source, dialect);
      const parts: string[] = [];
      let prevKind = "";
      let prevVal = "";
      for (const tok of tokens) {
        if (tok.kind === "whitespace") continue;
        if (!keepComments && (tok.kind === "comment_line" || tok.kind === "comment_block")) continue;
        if (tok.kind === "comment_line") {
          parts.push((parts.length ? " " : "") + tok.value + "\n");
          prevKind = "comment_line";
          prevVal = "\n";
          continue;
        }
        const needSpace =
          parts.length > 0 &&
          prevKind !== "comment_line" &&
          prevVal !== "(" &&
          prevVal !== "." &&
          tok.value !== ")" &&
          tok.value !== "," &&
          tok.value !== ";" &&
          tok.value !== "." &&
          !(
            prevKind === "keyword" &&
            tok.value === "(" &&
            ["COUNT", "SUM", "AVG", "MIN", "MAX", "COALESCE", "CAST"].includes(prevVal.toUpperCase())
          );
        if (needSpace) parts.push(" ");
        parts.push(tok.value);
        prevKind = tok.kind;
        prevVal = tok.value;
      }
      const out = parts.join("").trim();
      return sqlText(out, "minified.sql", {
        dialect,
        originalBytes: source.length,
        minifiedBytes: out.length,
        statements: parsed.statements.length,
      });
    },
    [dialectOpt(), { name: "keepComments", type: "boolean", default: false }],
  ),

  "sql-editor": fromSqlText(
    async (source, opts) => {
      const dialect = getDialect(opts);
      const indent = opts.int("indent", 2, 0, 8);
      const formatOnRun = opts.bool("formatOnRun", true);
      const parsed = await parseSqlScript(source, dialect);
      if (!parsed.valid) {
        const first = parsed.diagnostics[0];
        throw new ClientToolError("SYNTAX_ERROR", `${first.message}${first.line ? ` (line ${first.line}, col ${first.column ?? 1})` : ""}`);
      }
      const text = formatOnRun ? safeFormat(source, dialect, indent) : source.trim();
      return sqlText(text, "edited.sql", {
        dialect,
        valid: true,
        statements: parsed.statements.length,
        parserEngines: [...new Set(parsed.statements.map((s) => s.parsedBy))].join(", "),
      });
    },
    [dialectOpt(), indentOpt, { name: "formatOnRun", type: "boolean", default: true }],
  ),

  "sql-viewer": fromSqlText(
    async (source, opts) => {
      const dialect = getDialect(opts);
      const parsed = await parseSqlScript(source, dialect);
      const tokens = tokenizeSql(source, dialect);
      const lines = source.replace(/\r\n/g, "\n").split("\n");
      return {
        dialect,
        valid: parsed.valid,
        lineCount: lines.length,
        characterCount: source.length,
        tokenCount: tokens.filter((t) => t.kind !== "whitespace").length,
        statementCount: parsed.statements.length,
        statements: parsed.statements.map((s) => ({
          index: s.slice.index,
          kind: s.slice.kind,
          startLine: s.slice.startLine,
          endLine: s.slice.endLine,
          parsedBy: s.parsedBy,
          preview: s.slice.text.replace(/\s+/g, " ").slice(0, 120),
        })),
        diagnostics: parsed.diagnostics,
        source,
      };
    },
    [dialectOpt()],
  ),

  "sql-syntax-highlighter": fromSqlText(
    (source, opts) => {
      const dialect = getDialect(opts);
      const includeWhitespace = opts.bool("includeWhitespace", false);
      const tokens = tokenizeSql(source, dialect);
      const filtered = includeWhitespace ? tokens : tokens.filter((t) => t.kind !== "whitespace");
      const counts: Record<string, number> = {};
      for (const tok of filtered) counts[tok.kind] = (counts[tok.kind] ?? 0) + 1;
      return {
        dialect,
        tokenCount: filtered.length,
        counts,
        tokens: filtered.map((t) => ({
          kind: t.kind,
          value: t.value,
          line: t.line,
          column: t.column,
        })),
        source,
      };
    },
    [dialectOpt(), { name: "includeWhitespace", type: "boolean", default: false }],
  ),

  "sql-comment-remover": fromSqlText(
    (source, opts) => {
      const dialect = getDialect(opts);
      const keepHints = opts.bool("keepHints", false);
      const before = tokenizeSql(source, dialect).filter((t) => t.kind === "comment_line" || t.kind === "comment_block").length;
      const cleaned = stripSqlComments(source, dialect, keepHints);
      const after = tokenizeSql(cleaned, dialect).filter((t) => t.kind === "comment_line" || t.kind === "comment_block").length;
      return sqlText(cleaned, "no-comments.sql", {
        dialect,
        removedComments: before - after,
        keptHints: after,
      });
    },
    [dialectOpt(), { name: "keepHints", type: "boolean", default: false }],
  ),

  "sql-comment-generator": fromSqlText(
    async (source, opts) => {
      const dialect = getDialect(opts);
      const style = opts.choice("style", ["line", "block", "header"] as const, "header");
      const author = (opts.str("author", "team") ?? "team").replace(/[\r\n*\/]/g, "").trim() || "team";
      const km = khActive();
      const purposeLabel = km ? "គោលបំណង" : "Purpose";
      const authorLabel = km ? "អ្នកនិពន្ធ" : "Author";
      const rawPurpose = (opts.str("purpose", "Describe query intent") ?? "Describe query intent").replace(/[\r\n*\/]/g, "").trim();
      const purpose = km && rawPurpose === "Describe query intent" ? "ពណ៌នាគោលបំណងនៃសំណួរ" : rawPurpose;
      const slices = splitSqlStatements(source, dialect);
      if (slices.length === 0) throw new ClientToolError("EMPTY_SQL", runtimeT("sqlTools.errors.emptySql"));
      const annotated = slices
        .map((slice) => {
          const summary = km
            ? `សេចក្តីបញ្ជា ${slice.index}: ${slice.kind} (បន្ទាត់ ${slice.startLine}-${slice.endLine})`
            : `Statement ${slice.index}: ${slice.kind} (lines ${slice.startLine}-${slice.endLine})`;
          if (style === "line") {
            return `-- ${summary}\n-- ${purposeLabel}: ${purpose}\n${slice.text};`;
          }
          if (style === "block") {
            return `/* ${summary} | ${authorLabel}: ${author} | ${purposeLabel}: ${purpose} */\n${slice.text};`;
          }
          return [
            "/*",
            ` * ${summary}`,
            ` * ${km ? "គ្រាមភាសា SQL" : "Dialect"}: ${DIALECT_SPECS[dialect].label}`,
            ` * ${authorLabel}:  ${author}`,
            ` * ${purposeLabel}: ${purpose}`,
            " */",
            `${slice.text};`,
          ].join("\n");
        })
        .join("\n\n");
      return sqlText(annotated, "commented.sql", { dialect, statements: slices.length, style });
    },
    [
      dialectOpt(),
      { name: "style", type: "select", default: "header", options: [{ value: "header" }, { value: "line" }, { value: "block" }] },
      { name: "author", type: "text", default: "team" },
      { name: "purpose", type: "text", default: "Describe query intent" },
    ],
  ),

  "sql-indentation-fixer": fromSqlText(
    async (source, opts) => {
      const dialect = getDialect(opts);
      const indent = opts.int("indent", 2, 1, 8);
      const useTabs = opts.bool("useTabs", false);
      const parsed = await parseSqlScript(source, dialect);
      if (!parsed.valid) {
        const first = parsed.diagnostics[0];
        throw new ClientToolError("SYNTAX_ERROR", `${first.message}${first.line ? ` (line ${first.line}, col ${first.column ?? 1})` : ""}`);
      }
      const formatted = sqlFormat(source, {
        language: DIALECT_SPECS[dialect].formatterLanguage,
        tabWidth: indent,
        useTabs,
        keywordCase: "preserve",
        linesBetweenQueries: 2,
      });
      return sqlText(formatted, "indented.sql", { dialect, indent: useTabs ? "tab" : indent, statements: parsed.statements.length });
    },
    [dialectOpt(), indentOpt, { name: "useTabs", type: "boolean", default: false }],
  ),

  "sql-keyword-case-converter": fromSqlText(
    (source, opts) => {
      const dialect = getDialect(opts);
      const targetCase = opts.choice("keywordCase", ["upper", "lower", "capitalize"] as const, "upper");
      const tokens = tokenizeSql(source, dialect);
      let converted = 0;
      const out = tokens
        .map((tok) => {
          if (tok.kind !== "keyword") return tok.value;
          converted += 1;
          if (targetCase === "upper") return tok.upper;
          if (targetCase === "lower") return tok.value.toLowerCase();
          return tok.value[0].toUpperCase() + tok.value.slice(1).toLowerCase();
        })
        .join("");
      return sqlText(out, "cased.sql", { dialect, keywordCase: targetCase, keywordsConverted: converted });
    },
    [
      dialectOpt(),
      { name: "keywordCase", type: "select", default: "upper", options: [{ value: "upper" }, { value: "lower" }, { value: "capitalize" }] },
    ],
  ),

  "sql-query-splitter": fromSqlText(
    (source, opts) => {
      const dialect = getDialect(opts);
      const includeEmpty = opts.bool("includeEmpty", false);
      const slices = splitSqlStatements(source, dialect);
      const items = slices
        .filter((s) => includeEmpty || s.text.length > 0)
        .map((s) => ({
          index: s.index,
          kind: s.kind,
          startLine: s.startLine,
          endLine: s.endLine,
          statement: `${s.text};`,
        }));
      return {
        dialect,
        totalStatements: items.length,
        statements: items,
      };
    },
    [dialectOpt(), { name: "includeEmpty", type: "boolean", default: false }],
  ),

  "sql-statement-extractor": fromSqlText(
    (source, opts) => {
      const dialect = getDialect(opts);
      const filterKind = opts.choice(
        "statementType",
        ["ALL", "SELECT", "INSERT", "UPDATE", "DELETE", "CREATE", "ALTER", "DROP", "GRANT", "REVOKE", "WITH"] as const,
        "SELECT",
      );
      const slices = splitSqlStatements(source, dialect);
      const matched = filterKind === "ALL" ? slices : slices.filter((s) => s.kind === filterKind);
      const out = matched.map((s) => `${s.text};`).join("\n\n");
      return sqlText(out || `-- No ${filterKind} statements found.`, `${filterKind.toLowerCase()}-statements.sql`, {
        dialect,
        filterType: filterKind,
        matched: matched.length,
        total: slices.length,
      });
    },
    [
      dialectOpt(),
      {
        name: "statementType",
        type: "select",
        default: "SELECT",
        options: [
          { value: "ALL" },
          { value: "SELECT" },
          { value: "INSERT" },
          { value: "UPDATE" },
          { value: "DELETE" },
          { value: "CREATE" },
          { value: "ALTER" },
          { value: "DROP" },
          { value: "GRANT" },
          { value: "REVOKE" },
          { value: "WITH" },
        ],
      },
    ],
  ),

  "sql-query-builder": fromSqlForm(
    (opts) => {
      const dialect = getDialect(opts);
      const table = opts.str("table", "orders") ?? "orders";
      const columns = splitList(opts.str("columns", "id, customer_id, status, total_amount"), ["*"]);
      const whereCol = (opts.str("whereColumn", "status") ?? "").trim();
      const whereOp = opts.choice("whereOperator", ["=", "!=", ">", ">=", "<", "<=", "LIKE", "IS NOT NULL"] as const, "=");
      const whereVal = opts.str("whereValue", "paid") ?? "";
      const orderBy = (opts.str("orderBy", "id") ?? "").trim();
      const orderDir = opts.choice("orderDirection", ["ASC", "DESC"] as const, "DESC");
      const limit = opts.int("limit", 25, 1, 10_000);
      const offset = opts.int("offset", 0, 0, 1_000_000);
      const distinct = opts.bool("distinct", false);

      const colsSql = columns.map((c) => (c === "*" ? "*" : quoteIdent(c, dialect))).join(", ");
      const lines = [`SELECT ${distinct ? "DISTINCT " : ""}${colsSql}`, `FROM ${quoteQualified(table, dialect)}`];
      if (whereCol) {
        const qCol = quoteIdent(whereCol, dialect);
        if (whereOp === "IS NOT NULL") {
          lines.push(`WHERE ${qCol} IS NOT NULL`);
        } else {
          const valSql = /^-?\d+(\.\d+)?$/.test(whereVal.trim()) && whereOp !== "LIKE" ? whereVal.trim() : quoteLiteral(whereVal, dialect);
          lines.push(`WHERE ${qCol} ${whereOp} ${valSql}`);
        }
      }
      if (orderBy) {
        lines.push(`ORDER BY ${quoteIdent(orderBy, dialect)} ${orderDir}`);
      } else if (dialect === "sqlserver") {
        lines.push("ORDER BY (SELECT NULL)");
      }
      lines.push(formatPagination(limit, offset, dialect));
      return sqlText(lines.join("\n") + ";", "built-query.sql", { dialect, table });
    },
    [
      dialectOpt(),
      { name: "table", type: "text", default: "orders", required: true },
      { name: "columns", type: "text", default: "id, customer_id, status, total_amount" },
      { name: "distinct", type: "boolean", default: false },
      { name: "whereColumn", type: "text", default: "status" },
      {
        name: "whereOperator",
        type: "select",
        default: "=",
        options: [
          { value: "=" },
          { value: "!=" },
          { value: ">" },
          { value: ">=" },
          { value: "<" },
          { value: "<=" },
          { value: "LIKE" },
          { value: "IS NOT NULL" },
        ],
      },
      { name: "whereValue", type: "text", default: "paid" },
      { name: "orderBy", type: "text", default: "id" },
      { name: "orderDirection", type: "select", default: "DESC", options: [{ value: "ASC" }, { value: "DESC" }] },
      { name: "limit", type: "number", default: 25, min: 1, max: 10000 },
      { name: "offset", type: "number", default: 0, min: 0, max: 1000000 },
    ],
  ),
};

void significantTokens;
