/* The testing filter controls shown with the existing category / status / runtime filters. */
"use client";

import { AppInput } from "@/components/custom";
import { CustomSelect } from "@/components/shared/common/custom-select";
import { useOptionalI18n } from "@/context/i18n-provider";
import type { TestingFilters } from "./testing-filters";
import { ISSUE_TYPES, OVERALL_STATUSES, SEVERITIES, TEST_STATUSES } from "./testing.model";

/** Returns the controls as a list, so the page header can lay each one out. */
export function useTestingFilterControls(
  filters: TestingFilters & { categorySlug: string },
  categories: { slug: string; children?: { slug: string; name: string }[] }[],
  onChange: (patch: Partial<TestingFilters>) => void,
) {
  const { t } = useOptionalI18n();
  const select = (key: keyof TestingFilters, label: string, values: readonly { value: string; label: string }[]) => (
    <CustomSelect
      key={key}
      label={label}
      value={filters[key]}
      onValueChange={(v) => onChange({ [key]: v })}
      options={[{ value: "ALL", label: t("admin.testing.any") }, ...values]}
    />
  );
  const input = (key: "testedBy" | "testedFrom" | "testedTo", label: string, type: string) => (
    <label key={key} className="block w-full space-y-1 text-xs font-medium text-muted-foreground">
      {label}
      <AppInput type={type} value={filters[key]} onChange={(e) => onChange({ [key]: e.target.value })} />
    </label>
  );
  const options = (ns: string, values: readonly string[]) => values.map((value) => ({ value, label: t(`admin.testing.${ns}.${value}`) }));
  const yesNo = [
    { value: "YES", label: t("common.yes") },
    { value: "NO", label: t("common.no") },
  ];
  const subcategories = categories.find((c) => c.slug === filters.categorySlug)?.children ?? [];

  return [
    select(
      "subcategorySlug",
      t("admin.testing.field.subcategory"),
      subcategories.map((s) => ({ value: s.slug, label: s.name })),
    ),
    select("automatedStatus", t("admin.testing.col.automated"), options("status", TEST_STATUSES)),
    select("manualStatus", t("admin.testing.col.manual"), options("status", TEST_STATUSES)),
    select("overallStatus", t("admin.testing.col.overall"), options("status", OVERALL_STATUSES)),
    select("retestRequired", t("admin.testing.col.retest"), yesNo),
    select("issueType", t("admin.testing.field.issueType"), options("issue", ISSUE_TYPES)),
    select("severity", t("admin.testing.field.severity"), options("level", SEVERITIES)),
    select("hasRemarks", t("admin.testing.field.hasRemarks"), yesNo),
    select("hasUnresolved", t("admin.testing.field.hasUnresolved"), yesNo),
    input("testedBy", t("admin.testing.col.testedBy"), "text"),
    input("testedFrom", t("admin.testing.field.testedFrom"), "date"),
    input("testedTo", t("admin.testing.field.testedTo"), "date"),
  ];
}
