/* Registers workspace screens, syntax languages, and custom panels for all SQL Tools. */
import { CLIENT_CATEGORY_SLUGS } from "@/tools/client/slugs";
import type { CodeLanguage } from "../../lib/types";
import { registerToolScreen } from "../../registry";
import { SqlEditorLayout } from "./editor";
import { DESTRUCTIVE_SQL_SLUGS, STATIC_SCOPE_SQL_SLUGS, sqlFormInput, sqlInputNotice } from "./notices";
import { SqlDiffOutput, SqlErDiagramOutput, SqlReferenceOutput, SqlResultPane, SqlTableOutput } from "./results";

const TABLE_OUTPUT_SLUGS = new Set([
  "sql-query-playground",
  "postgresql-playground",
  "mysql-playground",
  "sqlite-playground",
  "sql-query-result-viewer",
  "sql-join-visualizer",
  "sql-window-function-visualizer",
  "sql-query-execution-visualizer",
]);

const DIFF_OUTPUT_SLUGS = new Set(["sql-diff-checker", "sql-semantic-comparison"]);

const FORM_ONLY_SLUGS = new Set([
  "sql-query-builder",
  "select-query-generator",
  "insert-query-generator",
  "update-query-generator",
  "delete-query-generator",
  "upsert-query-generator",
  "merge-query-generator",
  "join-query-generator",
  "union-query-generator",
  "group-by-query-generator",
  "having-query-generator",
  "subquery-generator",
  "cte-query-generator",
  "recursive-cte-generator",
  "window-function-generator",
  "pagination-query-generator",
  "aggregate-query-generator",
  "case-when-generator",
  "dynamic-search-query-generator",
  "bulk-insert-generator",
  "bulk-update-generator",
  "bulk-delete-generator",
  "transaction-query-generator",
  "exists-query-generator",
  "pivot-query-generator",
  "unpivot-query-generator",
  "create-database-generator",
  "drop-database-generator",
  "create-schema-generator",
  "drop-schema-generator",
  "create-table-generator",
  "alter-table-generator",
  "drop-table-generator",
  "truncate-table-generator",
  "rename-table-generator",
  "create-view-generator",
  "materialized-view-generator",
  "create-index-generator",
  "drop-index-generator",
  "primary-key-generator",
  "foreign-key-generator",
  "unique-constraint-generator",
  "check-constraint-generator",
  "default-constraint-generator",
  "sequence-generator",
  "stored-procedure-generator",
  "database-function-generator",
  "trigger-generator",
  "temporary-table-generator",
  "table-partition-generator",
  "database-migration-generator",
  "database-data-type-converter",
  "database-function-converter",
  "database-dialect-comparison",
  "sql-random-data-generator",
  "sql-uuid-generator",
  "sql-date-and-time-generator",
  "sql-sequence-data-generator",
  "sql-duplicate-data-finder",
  "sql-duplicate-data-remover",
  "sql-null-data-analyzer",
  "sql-data-masking-generator",
  "sql-data-anonymization-generator",
  "sql-data-cleanup-generator",
  "sql-data-migration-script-generator",
  "sql-pagination-optimization-generator",
  "sql-table-size-calculator",
  "sql-storage-estimator",
  "sql-partition-recommendation-tool",
  "sql-connection-pool-calculator",
  "sql-create-user-generator",
  "sql-alter-user-generator",
  "sql-drop-user-generator",
  "sql-create-role-generator",
  "sql-drop-role-generator",
  "sql-grant-generator",
  "sql-revoke-generator",
  "sql-read-only-access-generator",
  "sql-row-level-security-generator",
  "sql-audit-configuration-generator",
  "sql-password-policy-generator",
  "sql-database-security-checklist",
  "database-backup-command-generator",
  "database-restore-command-generator",
  "database-export-command-generator",
  "database-import-command-generator",
  "database-connection-string-generator",
  "database-ssl-connection-generator",
  "database-health-check-query-generator",
  "database-session-monitoring-query-generator",
  "database-connection-monitoring-query-generator",
  "database-lock-monitoring-query-generator",
  "database-replication-monitoring-query-generator",
  "database-table-size-query-generator",
  "database-index-size-query-generator",
  "database-storage-usage-query-generator",
  "database-maintenance-query-generator",
  "database-vacuum-command-generator",
  "database-analyze-command-generator",
  "database-reindex-command-generator",
  "database-connection-pool-configuration-generator",
  "pgbouncer-configuration-generator",
  "postgresql-replication-configuration-generator",
  "postgresql-hba-configuration-generator",
  "database-docker-compose-generator",
  "sql-join-visualizer",
  "sql-window-function-visualizer",
]);

const OUTPUT_LANGS: Record<string, CodeLanguage> = {
  "sql-to-json": "json",
  "sql-to-xml": "html",
  "sql-to-yaml": "yaml",
  "sql-to-csv": "csv",
  "sql-to-markdown": "markdown",
  "sql-to-html": "html",
  "sql-to-typescript": "typescript",
  "sql-to-dbml": "text",
  "sql-to-prisma-schema": "code",
  "sql-to-java-entity": "code",
  "sql-to-java-dto": "code",
  "sql-to-python-model": "code",
  "sql-to-c-sharp-model": "code",
  "sql-to-kotlin-model": "code",
  "sql-to-go-struct": "code",
  "sql-to-php-model": "code",
  "sql-database-dictionary-generator": "markdown",
  "sql-schema-documentation-generator": "markdown",
  "database-docker-compose-generator": "yaml",
};

const INPUT_LANGS: Record<string, CodeLanguage> = {
  "dbml-to-sql": "text",
  "prisma-schema-to-sql": "code",
  "sql-execution-plan-analyzer": "text",
  "postgresql-explain-analyzer": "json",
  "mysql-explain-analyzer": "json",
  "oracle-execution-plan-analyzer": "text",
  "sql-server-execution-plan-analyzer": "html",
  "sql-lock-analyzer": "text",
  "sql-deadlock-analyzer": "text",
  "postgresql-configuration-analyzer": "text",
  "mysql-configuration-analyzer": "text",
  "sql-query-result-viewer": "text",
  "sql-query-result-comparison": "text",
};

for (const slug of CLIENT_CATEGORY_SLUGS["sql-tools"]) {
  const isRef = slug.endsWith("-reference") || slug === "sql-security-best-practices";
  const layout = slug === "excel-to-sql" ? "file-batch" : isRef || FORM_ONLY_SLUGS.has(slug) ? "form-result" : "editor-output";
  const output =
    slug === "sql-er-diagram-generator"
      ? SqlErDiagramOutput
      : TABLE_OUTPUT_SLUGS.has(slug)
        ? SqlTableOutput
        : DIFF_OUTPUT_SLUGS.has(slug)
          ? SqlDiffOutput
          : isRef
            ? SqlReferenceOutput
            : SqlResultPane;
  const hasNotice = slug === "mysql-playground" || DESTRUCTIVE_SQL_SLUGS.has(slug) || STATIC_SCOPE_SQL_SLUGS.has(slug);
  registerToolScreen(slug, {
    layout,
    ...(layout === "editor-output" ? { Layout: SqlEditorLayout } : {}),
    inputLanguage: INPUT_LANGS[slug] ?? "sql",
    outputLanguage: OUTPUT_LANGS[slug] ?? "sql",
    live: false,
    regenerate: false,
    inlineOptions: ["dialect", "sourceDialect", "targetDialect", "sampleDatabase", "exerciseId", "finalAction", "ignoreRowOrder"],
    panels: {
      output,
      ...(hasNotice ? (layout === "form-result" ? { input: sqlFormInput } : { inputNotice: sqlInputNotice }) : {}),
    },
  });
}
