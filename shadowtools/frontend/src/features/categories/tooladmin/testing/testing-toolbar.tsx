/* Selection, bulk actions, export and evidence import above the table. */
"use client";

import { Download, Upload } from "lucide-react";
import {
  AppButton,
  AppCheckbox,
  AppDropdownMenu,
  AppDropdownMenuContent,
  AppDropdownMenuItem,
  AppDropdownMenuTrigger,
} from "@/components/custom";
import { useOptionalI18n } from "@/context/i18n-provider";
import type { BulkAction } from "./testing.model";

export type ExportScope = "all" | "filtered" | "selected";

export function TestingToolbar({
  selectedCount,
  pageSelected,
  progress,
  onSelectPage,
  onClear,
  onBulk,
  onRetestFailed,
  onTestNever,
  onExport,
  onImport,
  children,
}: {
  selectedCount: number;
  pageSelected: boolean;
  /** Text of the running operation, or null. */
  progress: string | null;
  onSelectPage: (on: boolean) => void;
  onClear: () => void;
  onBulk: (action: BulkAction) => void;
  onRetestFailed: () => void;
  onTestNever: () => void;
  onExport: (scope: ExportScope, format: "csv" | "xlsx") => void;
  onImport: () => void;
  /** Extra controls at the right (column picker). */
  children?: React.ReactNode;
}) {
  const { t } = useOptionalI18n();
  const busy = progress !== null;
  const bulk: BulkAction[] = ["ASSIGN_REVIEW", "RETEST", "RUN_AUTOMATED", "SET_PRIORITY"];
  return (
    <div className="flex flex-wrap items-center gap-2">
      <label className="flex items-center gap-2 text-sm">
        <AppCheckbox checked={pageSelected} onCheckedChange={(v) => onSelectPage(v === true)} />
        {t("admin.testing.selectPage")}
      </label>
      {selectedCount > 0 && (
        <>
          <span className="text-sm font-medium tabular-nums">{t("admin.testing.selected", { count: selectedCount })}</span>
          {bulk.map((action) => (
            <AppButton key={action} variant="outline" size="sm" disabled={busy} onClick={() => onBulk(action)}>
              {t(`admin.testing.bulk.${action}`)}
            </AppButton>
          ))}
          <AppButton variant="ghost" size="sm" onClick={onClear}>
            {t("common.clear")}
          </AppButton>
        </>
      )}
      {progress && (
        <span role="status" className="text-sm text-muted-foreground">
          {progress}
        </span>
      )}
      <span className="flex-1" />
      <AppButton variant="outline" size="sm" disabled={busy} onClick={onRetestFailed}>
        {t("admin.testing.bulk.retestFailed")}
      </AppButton>
      <AppButton variant="outline" size="sm" disabled={busy} onClick={onTestNever}>
        {t("admin.testing.bulk.testNever")}
      </AppButton>
      <AppButton variant="outline" size="sm" disabled={busy} onClick={onImport}>
        <Upload className="mr-1.5 h-4 w-4" aria-hidden="true" />
        {t("admin.testing.import")}
      </AppButton>
      <AppDropdownMenu>
        <AppDropdownMenuTrigger asChild>
          <AppButton variant="outline" size="sm" disabled={busy}>
            <Download className="mr-1.5 h-4 w-4" aria-hidden="true" />
            {t("admin.testing.export")}
          </AppButton>
        </AppDropdownMenuTrigger>
        <AppDropdownMenuContent align="end">
          {(["all", "filtered", "selected"] as const).flatMap((scope) =>
            (["csv", "xlsx"] as const).map((format) => (
              <AppDropdownMenuItem
                key={`${scope}-${format}`}
                disabled={scope === "selected" && selectedCount === 0}
                onSelect={() => onExport(scope, format)}
              >
                {t(`admin.testing.scope.${scope}`)} · {format === "csv" ? "CSV" : "Excel"}
              </AppDropdownMenuItem>
            )),
          )}
        </AppDropdownMenuContent>
      </AppDropdownMenu>
      {children}
    </div>
  );
}
