/* Shared types for SQL dialects, tokens, parsed AST summaries, relational schemas, and reports. */

export const SQL_DIALECTS = ["postgresql", "mysql", "mariadb", "oracle", "sqlserver", "sqlite", "standard"] as const;
export type SqlDialect = (typeof SQL_DIALECTS)[number];

export const DIALECT_VERSIONS: Record<SqlDialect, readonly string[]> = {
  postgresql: ["17", "16", "15", "14"],
  mysql: ["8.4", "8.0", "5.7"],
  mariadb: ["11.4", "10.11", "10.6"],
  oracle: ["23ai", "19c", "12c"],
  sqlserver: ["2022", "2019", "2016"],
  sqlite: ["3.46", "3.45", "3.35"],
  standard: ["SQL:2023", "SQL:2016", "SQL:2011"],
};

export type SqlTokenKind =
  | "keyword"
  | "identifier"
  | "quoted_identifier"
  | "string"
  | "number"
  | "operator"
  | "punctuation"
  | "comment_line"
  | "comment_block"
  | "parameter"
  | "whitespace";

export interface SqlToken {
  kind: SqlTokenKind;
  value: string;
  upper: string;
  start: number;
  end: number;
  line: number;
  column: number;
}

export interface SqlStatementSlice {
  index: number;
  text: string;
  startLine: number;
  startColumn: number;
  endLine: number;
  kind: SqlStatementKind;
  tokens: SqlToken[];
}

export type SqlStatementKind =
  | "SELECT"
  | "INSERT"
  | "UPDATE"
  | "DELETE"
  | "MERGE"
  | "CREATE"
  | "ALTER"
  | "DROP"
  | "TRUNCATE"
  | "RENAME"
  | "GRANT"
  | "REVOKE"
  | "BEGIN"
  | "COMMIT"
  | "ROLLBACK"
  | "SAVEPOINT"
  | "EXPLAIN"
  | "ANALYZE"
  | "VACUUM"
  | "SET"
  | "SHOW"
  | "USE"
  | "WITH"
  | "CALL"
  | "UNKNOWN";

export interface SqlDiagnostic {
  severity: "error" | "warning" | "info";
  code: string;
  message: string;
  line?: number;
  column?: number;
  suggestion?: string;
}

export interface ConversionIssue {
  severity: "error" | "warning" | "info";
  location: string;
  feature: string;
  why: string;
  suggestedFix: string;
}

export interface SqlColumnDef {
  name: string;
  rawType: string;
  canonicalType: string;
  length?: number;
  precision?: number;
  scale?: number;
  nullable: boolean;
  explicitNotNull?: boolean;
  defaultValue?: string;
  primaryKey: boolean;
  unique: boolean;
  autoIncrement: boolean;
  check?: string;
  comment?: string;
  references?: { table: string; column: string; onDelete?: string; onUpdate?: string };
  enumValues?: string[];
  isArray?: boolean;
}

export interface SqlForeignKeyDef {
  name?: string;
  columns: string[];
  refTable: string;
  refColumns: string[];
  onDelete?: string;
  onUpdate?: string;
}

export interface SqlConstraintDef {
  name?: string;
  kind: "PRIMARY KEY" | "FOREIGN KEY" | "UNIQUE" | "CHECK" | "DEFAULT";
  columns: string[];
  expression?: string;
  refTable?: string;
  refColumns?: string[];
  onDelete?: string;
  onUpdate?: string;
}

export interface SqlIndexDef {
  name: string;
  table: string;
  columns: string[];
  unique: boolean;
  method?: string;
  where?: string;
}

export interface SqlTableDef {
  schema?: string;
  name: string;
  columns: SqlColumnDef[];
  primaryKey: string[];
  foreignKeys: SqlForeignKeyDef[];
  constraints: SqlConstraintDef[];
  indexes: SqlIndexDef[];
  temporary?: boolean;
  comment?: string;
}

export interface SqlViewDef {
  schema?: string;
  name: string;
  materialized: boolean;
  query: string;
}

export interface SqlSchemaModel {
  tables: SqlTableDef[];
  views: SqlViewDef[];
  indexes: SqlIndexDef[];
  sequences: string[];
  triggers: { name: string; table: string; timing: string; event: string }[];
  diagnostics: SqlDiagnostic[];
}

export interface SqlLimits {
  maxChars: number;
  maxTokens: number;
  maxStatements: number;
  maxNestingDepth: number;
}

export const SQL_LIMITS: SqlLimits = {
  maxChars: 200_000,
  maxTokens: 25_000,
  maxStatements: 1_000,
  maxNestingDepth: 64,
};
