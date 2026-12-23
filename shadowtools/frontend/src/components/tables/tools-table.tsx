/** Tools table component (tables area). */
"use client";

import Link from "next/link";
import { Edit, Leaf, Monitor, Play, Trash, Wrench } from "lucide-react";
import { ActionButton } from "@/components/button/action-button";
import { dateTimeFormat } from "@/utils/date/date-time-format";
import type { TableColumn } from "@/components/shared/common/data-table";
import { ROUTES } from "@/constants/app-routes/routes";
import { getStatusColor } from "@/utils/styles/enum-style";
import { useOptionalI18n } from "@/context/i18n-provider";
import type { ToolSummary } from "@/features/categories";

/** Translator passed in by the screen (column factories are not components). */
type T = (key: string) => string;

/** Small pill showing where a tool runs (browser, server or custom). */
function ToolRuntimePill({ strategy }: { strategy?: string | null }) {
  const { t } = useOptionalI18n();
  const key = (strategy ?? "CLIENT_SIDE").toUpperCase();
  if (key === "CLIENT_SIDE") {
    return (
      <span
        data-testid="runtime-frontend"
        title={strategy ?? "CLIENT_SIDE"}
        className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full bg-blue-500/10 px-2.5 py-0.5 text-xs font-medium text-blue-700 dark:text-blue-300"
      >
        <Monitor className="h-3.5 w-3.5" aria-hidden="true" />
        {t("admin.tools.runtimeFrontend")}
      </span>
    );
  }
  if (key === "SERVER_API") {
    return (
      <span
        data-testid="runtime-spring"
        title={strategy ?? key}
        className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full bg-emerald-500/10 px-2.5 py-0.5 text-xs font-medium text-emerald-700 dark:text-emerald-300"
      >
        <Leaf className="h-3.5 w-3.5" aria-hidden="true" />
        {t("admin.tools.runtimeSpring")}
      </span>
    );
  }
  return (
    <span
      data-testid="runtime-custom"
      title={strategy ?? "CUSTOM"}
      className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full bg-muted px-2.5 py-0.5 text-xs font-medium text-muted-foreground"
    >
      <Wrench className="h-3.5 w-3.5" aria-hidden="true" />
      {t("admin.tools.runtimeCustom")}
    </span>
  );
}

export const toolsTableColumns = (h: {
  t: T;
  onEdit: (t: ToolSummary) => void;
  onDelete: (t: ToolSummary) => void;
  onPreview?: (t: ToolSummary) => void;
}): TableColumn<ToolSummary>[] => [
  {
    key: "name",
    label: h.t("admin.tools.tool"),
    render: (t) => (
      <div>
        <Link
          href={ROUTES.DASHBOARD.TOOL_PREVIEW(t.slug)}
          onClick={(e) => e.stopPropagation()}
          className="inline-flex items-center gap-1 text-sm font-medium hover:text-primary"
        >
          {t.name}
        </Link>
      </div>
    ),
  },
  {
    key: "category",
    label: h.t("admin.common.category"),
    render: (t) => <span className="text-sm">{[t.categoryName, t.subcategoryName, t.groupName].filter(Boolean).join(" / ")}</span>,
  },
  { key: "strategy", label: h.t("admin.tools.runtime"), render: (t) => <ToolRuntimePill strategy={t.strategy} /> },
  {
    key: "status",
    label: h.t("admin.common.status"),
    render: (t) => (
      <span
        className={`text-sm ${getStatusColor(["IMPLEMENTED", "TESTED", "READY"].includes(t.status) ? "ACTIVE" : t.status === "BLOCKED" ? "FAILED" : "DRAFT")}`}
      >
        {t.status}
      </span>
    ),
  },
  {
    key: "createdAt",
    label: h.t("admin.common.created"),
    sortable: true,
    render: (t) => <span className="text-sm text-muted-foreground">{dateTimeFormat(t.createdAt)}</span>,
  },
  {
    key: "actions",
    label: h.t("admin.common.actions"),
    render: (t) => (
      <div className="flex items-center gap-2" onClick={(e) => e.stopPropagation()}>
        <ActionButton icon={<Play className="h-4 w-4" />} tooltip={h.t("admin.tools.preview")} onClick={() => h.onPreview?.(t)} />
        <ActionButton icon={<Edit className="h-4 w-4" />} tooltip={h.t("admin.tools.edit")} onClick={() => h.onEdit(t)} />
        <ActionButton
          icon={<Trash className="h-4 w-4" />}
          tooltip={h.t("admin.tools.delete")}
          variant="destructive"
          onClick={() => h.onDelete(t)}
        />
      </div>
    ),
  },
];
