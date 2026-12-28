"use client";

/* Contextual safety and scope banners displayed beside SQL tool inputs. */
import { AppAlert } from "@/components/custom";
import { OptionsForm } from "@/components/tools/options-form";
import { useOptionalI18n } from "@/context/i18n-provider";
import type { LayoutProps } from "../../lib/types";

export const DESTRUCTIVE_SQL_SLUGS = new Set([
  "delete-query-generator",
  "bulk-delete-generator",
  "drop-database-generator",
  "drop-schema-generator",
  "drop-table-generator",
  "truncate-table-generator",
  "drop-index-generator",
  "drop-user-generator",
  "drop-role-generator",
  "sql-duplicate-data-remover",
  "sql-data-masking-generator",
  "sql-data-anonymization-generator",
  "sql-data-cleanup-generator",
]);

export const STATIC_SCOPE_SQL_SLUGS = new Set([
  "sql-query-optimization-analyzer",
  "sql-index-recommendation-tool",
  "sql-slow-query-analyzer",
  "sql-join-analyzer",
  "sql-subquery-analyzer",
  "sql-query-anti-pattern-detector",
  "sql-n-plus-1-query-pattern-analyzer",
  "sql-index-usage-analyzer",
  "sql-injection-risk-analyzer",
  "sql-query-security-analyzer",
  "database-normalization-analyzer",
]);

/** Renders an input banner when a SQL tool is in MySQL compatibility mode, destructive, or static-analysis scope. */
export function sqlInputNotice({ detail }: LayoutProps) {
  return (
    <div className="shrink-0 border-b border-border/60 px-3 py-2">
      <SqlInputNoticeBanner slug={detail.tool.slug} />
    </div>
  );
}

export function sqlFormInput({ detail, runner, session, shape }: LayoutProps) {
  return (
    <>
      <SqlInputNoticeBanner slug={detail.tool.slug} />
      <OptionsForm
        fields={shape.formFields}
        values={session.values}
        onChange={session.setValues}
        disabled={runner.running && !shape.live}
        hideFieldExamples
      />
    </>
  );
}

function SqlInputNoticeBanner({ slug }: { slug: string }) {
  const { t } = useOptionalI18n();
  if (slug === "mysql-playground") {
    return (
      <AppAlert role="note" look="soft">
        {t("sqlTools.notices.mysqlSubset")}
      </AppAlert>
    );
  }
  if (DESTRUCTIVE_SQL_SLUGS.has(slug)) {
    return (
      <AppAlert role="note" look="soft">
        {t("sqlTools.notices.destructive")}
      </AppAlert>
    );
  }
  if (STATIC_SCOPE_SQL_SLUGS.has(slug)) {
    return (
      <AppAlert role="note" look="compact">
        {t("sqlTools.notices.staticScope")}
      </AppAlert>
    );
  }
  return null;
}
