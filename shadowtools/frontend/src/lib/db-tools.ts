/* The 20 Database Tools, grouped the way people use them. Used for icons/colours (tool-visual) and for the friendly guide copy (tool-guide).
 * The catalog itself lives in the backend (catalog/database-tools.json); this file only classifies slugs. */

export type DbGroup = "sqlite" | "sql" | "design";

export const DB_GROUPS: Record<DbGroup, readonly string[]> = {
  sqlite: ["sqlite-readonly-query-runner", "sqlite-table-exporter", "sqlite-schema-diff-comparator"],
  sql: [
    "json-csv-to-sql-ddl-inserts",
    "sql-minifier-compressor",
    "sql-explain-plan-formatter",
    "sql-mock-seed-data-generator",
    "sql-dialect-converter",
    "sql-index-advisor-checker",
    "sql-in-clause-list-formatter",
    "jsonb-path-query-tester",
    "sql-insert-to-json-csv-converter",
    "sql-static-safety-lint-checker",
  ],
  design: [
    "sql-create-table-ddl-builder",
    "sql-ddl-to-mermaid-erd",
    "db-connection-string-builder-parser",
    "redis-memory-ttl-estimator",
    "mongodb-query-aggregation-builder",
    "db-backup-restore-command-builder",
    "database-storage-size-estimator",
  ],
};

const GROUP_BY_SLUG = new Map<string, DbGroup>(
  (Object.entries(DB_GROUPS) as [DbGroup, readonly string[]][]).flatMap(([g, slugs]) => slugs.map((s) => [s, g] as const)),
);

export const DB_TOOL_SLUGS: ReadonlySet<string> = new Set(GROUP_BY_SLUG.keys());

export function dbGroupOf(slug: string): DbGroup | null {
  return GROUP_BY_SLUG.get(slug) ?? null;
}

/** "sqlite-readonly-query-runner" -> "sqliteReadonlyQueryRunner": the key stem used for per-tool extra guide copy (guide.db.x.<stem>). */
export function dbExtraKey(slug: string): string {
  return slug.replace(/-([a-z0-9])/g, (_, c: string) => c.toUpperCase());
}
