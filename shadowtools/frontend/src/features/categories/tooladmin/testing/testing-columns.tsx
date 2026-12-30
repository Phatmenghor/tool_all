/* Testing columns added to the admin tools table, the row action menu and column visibility. */
"use client";

import { useState } from "react";
import {
  CheckCircle2,
  Columns3,
  Edit,
  ExternalLink,
  FileSearch,
  History,
  MoreHorizontal,
  Play,
  RotateCcw,
  SquarePen,
  Triangle,
  XCircle,
  ArrowUpRight,
} from "lucide-react";
import {
  AppButton,
  AppCheckbox,
  AppDropdownMenu,
  AppDropdownMenuContent,
  AppDropdownMenuItem,
  AppDropdownMenuSeparator,
  AppDropdownMenuTrigger,
  AppPopover,
  AppPopoverContent,
  AppPopoverTrigger,
} from "@/components/custom";
import type { TableColumn } from "@/components/shared/common/data-table";
import { useOptionalI18n } from "@/context/i18n-provider";
import { dateTimeFormat } from "@/utils/date/date-time-format";
import { TestStatusBadge } from "./testing-badges";
import { showWindowsRemark, WindowsRemark } from "./testing-platform";
import type { ToolRow } from "./testing.model";

type T = (key: string, vars?: Record<string, string | number>) => string;

export type RowAction = "open" | "openTab" | "update" | "passed" | "failed" | "partial" | "retest" | "details" | "history" | "run" | "edit";

const ACTIONS: [RowAction, typeof Edit][] = [
  ["open", ArrowUpRight],
  ["openTab", ExternalLink],
  ["update", SquarePen],
  ["passed", CheckCircle2],
  ["failed", XCircle],
  ["partial", Triangle],
  ["retest", RotateCcw],
  ["details", FileSearch],
  ["history", History],
  ["run", Play],
  ["edit", Edit],
];

/** The "..." menu of one row. */
export function TestingRowMenu({ row, onAction }: { row: ToolRow; onAction: (action: RowAction, row: ToolRow) => void }) {
  const { t } = useOptionalI18n();
  return (
    <AppDropdownMenu>
      <AppDropdownMenuTrigger asChild>
        <AppButton variant="outline" size="sm" aria-label={t("admin.testing.actionsFor", { name: row.name })}>
          <MoreHorizontal className="h-4 w-4" aria-hidden="true" />
        </AppButton>
      </AppDropdownMenuTrigger>
      <AppDropdownMenuContent align="end">
        {ACTIONS.map(([action, Icon]) => (
          <div key={action}>
            {(action === "update" || action === "details") && <AppDropdownMenuSeparator />}
            <AppDropdownMenuItem onSelect={() => onAction(action, row)}>
              <Icon className="mr-2 h-4 w-4" aria-hidden="true" />
              {t(`admin.testing.actions.${action}`)}
            </AppDropdownMenuItem>
          </div>
        ))}
      </AppDropdownMenuContent>
    </AppDropdownMenu>
  );
}

/** The select box and testing columns. */
export function testingColumns(h: { t: T; selected: ReadonlySet<string>; onSelect: (id: string, on: boolean) => void; windows?: boolean }) {
  const select: TableColumn<ToolRow> = {
    key: "select",
    label: "",
    width: "44px",
    render: (r) => (
      <span onClick={(e) => e.stopPropagation()}>
        <AppCheckbox
          aria-label={h.t("admin.testing.selectTool", { name: r.name })}
          checked={h.selected.has(r.toolId)}
          onCheckedChange={(v) => h.onSelect(r.toolId, v === true)}
        />
      </span>
    ),
  };
  const columns: TableColumn<ToolRow>[] = [
    { key: "automatedStatus", label: h.t("admin.testing.col.automated"), render: (r) =>
        showWindowsRemark(r, h.windows === true) ? (
          <div>
            <TestStatusBadge status={r.automatedStatus} />
            <WindowsRemark />
          </div>
        ) : (
          <TestStatusBadge status={r.automatedStatus} />
        ),
    },
    { key: "manualStatus", label: h.t("admin.testing.col.manual"), render: (r) => <TestStatusBadge status={r.manualStatus} /> },
    { key: "overallStatus", label: h.t("admin.testing.col.overall"), render: (r) => <TestStatusBadge status={r.overallStatus} /> },
    {
      key: "retestRequired",
      label: h.t("admin.testing.col.retest"),
      render: (r) =>
        r.retestRequired ? (
          <TestStatusBadge status="RETEST_REQUIRED" title={r.retestReason ?? undefined} />
        ) : (
          <span className="text-sm text-muted-foreground">{h.t("common.no")}</span>
        ),
    },
    {
      key: "lastTestedAt",
      label: h.t("admin.testing.col.lastTested"),
      sortable: true,
      render: (r) => <span className="text-sm text-muted-foreground">{r.lastTestedAt ? dateTimeFormat(r.lastTestedAt) : "—"}</span>,
    },
    {
      key: "testedBy",
      label: h.t("admin.testing.col.testedBy"),
      render: (r) => <span className="text-sm text-muted-foreground">{r.testedBy || "—"}</span>,
    },
  ];
  return { select, columns };
}

const STORAGE_KEY = "admin.tools.hiddenColumns";

/** Hidden column keys, remembered on this computer. */
export function useHiddenColumns() {
  const [hidden, setHidden] = useState<string[]>(() => {
    try {
      const saved = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? "[]");
      return Array.isArray(saved) ? saved : [];
    } catch {
      return [];
    }
  });
  const toggle = (key: string) =>
    setHidden((old) => {
      const next = old.includes(key) ? old.filter((k) => k !== key) : [...old, key];
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      return next;
    });
  return { hidden, toggle };
}

export function ColumnPicker({
  columns,
  hidden,
  onToggle,
}: {
  columns: { key: string; label: string }[];
  hidden: string[];
  onToggle: (key: string) => void;
}) {
  const { t } = useOptionalI18n();
  return (
    <AppPopover>
      <AppPopoverTrigger asChild>
        <AppButton variant="outline" size="sm">
          <Columns3 className="mr-1.5 h-4 w-4" aria-hidden="true" />
          {t("admin.testing.columns")}
        </AppButton>
      </AppPopoverTrigger>
      <AppPopoverContent align="end" className="w-60 space-y-1">
        {columns.map((c) => (
          <label key={c.key} className="flex cursor-pointer items-center gap-2 rounded-md px-1 py-1 text-sm hover:bg-muted">
            <AppCheckbox checked={!hidden.includes(c.key)} onCheckedChange={() => onToggle(c.key)} />
            {c.label}
          </label>
        ))}
      </AppPopoverContent>
    </AppPopover>
  );
}
