/** Tool usage logs table component (tables area). */
import { Edit, Trash } from "lucide-react";
import { ActionButton } from "@/components/button/action-button";
import { dateTimeFormat } from "@/utils/date/date-time-format";
import type { TableColumn } from "@/components/shared/common/data-table";
import type { ToolUsageLogResponse } from "@/features/tool-usage/store/models/response/tool-usage-response";

type T = (key: string, vars?: Record<string, string | number>) => string;

export function TestBadge({ label }: { label: string }) {
  return (
    <span className="inline-flex shrink-0 items-center rounded-full bg-amber-500/15 px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-amber-700 dark:text-amber-400">
      {label}
    </span>
  );
}

/** Who opened the tool: the signed-in user, or "Guest" with the short visitor key. */
export function VisitorCell({ row, t }: { row: ToolUsageLogResponse; t: T }) {
  if (row.guest) {
    return (
      <span className="text-sm text-muted-foreground">
        {t("admin.usage.badges.guest")}
        {row.guestKey ? <span className="ml-1.5 font-mono text-xs">{row.guestKey}</span> : null}
      </span>
    );
  }
  return (
    <div className="min-w-0">
      <p className="truncate text-sm">{row.userEmail ?? row.userName ?? "-"}</p>
      {row.userName && row.userEmail ? <p className="truncate text-xs text-muted-foreground">{row.userName}</p> : null}
    </div>
  );
}

/* The table adds "#" and the eye (view details) itself, like every other admin table. */
export const toolUsageTableColumns = (h: {
  t: T;
  onEdit: (r: ToolUsageLogResponse) => void;
  onDelete: (r: ToolUsageLogResponse) => void;
}): TableColumn<ToolUsageLogResponse>[] => [
  {
    key: "toolSlug",
    label: h.t("admin.usage.columns.tool"),
    sortable: true,
    render: (r) => (
      <div className="flex min-w-0 items-center gap-2">
        <div className="min-w-0">
          <p className="truncate text-sm font-medium">{r.toolName}</p>
          <p className="truncate font-mono text-xs text-muted-foreground">{r.toolSlug}</p>
        </div>
        {r.test && <TestBadge label={h.t("admin.usage.badges.test")} />}
      </div>
    ),
  },
  {
    key: "categorySlug",
    label: h.t("admin.usage.columns.category"),
    render: (r) => <span className="text-sm text-muted-foreground">{r.categorySlug ?? "-"}</span>,
  },
  {
    key: "userEmail",
    label: h.t("admin.usage.columns.visitor"),
    sortable: true,
    maxWidth: "240px",
    render: (r) => <VisitorCell row={r} t={h.t} />,
  },
  {
    key: "source",
    label: h.t("admin.usage.columns.source"),
    sortable: true,
    render: (r) => <span className="text-sm">{h.t(`admin.usage.sources.${r.source}`)}</span>,
  },
  {
    key: "occurredAt",
    label: h.t("admin.usage.columns.when"),
    sortable: true,
    render: (r) => <span className="whitespace-nowrap text-sm text-muted-foreground">{dateTimeFormat(r.occurredAt)}</span>,
  },
  {
    key: "actions",
    label: h.t("admin.usage.columns.actions"),
    isPinnedRight: true,
    render: (r) => (
      <div className="flex items-center gap-2">
        <ActionButton icon={<Edit className="h-4 w-4" />} tooltip={h.t("admin.usage.actions.edit")} onClick={() => h.onEdit(r)} />
        <ActionButton
          icon={<Trash className="h-4 w-4" />}
          tooltip={h.t("admin.usage.actions.delete")}
          variant="destructive"
          onClick={() => h.onDelete(r)}
        />
      </div>
    ),
  },
];
