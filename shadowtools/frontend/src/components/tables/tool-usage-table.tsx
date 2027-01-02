/** Tool usage logs table component (tables area). */
import { Edit, Trash } from "lucide-react";
import { ActionButton } from "@/components/button/action-button";
import { isPrivateIp } from "@/lib/client-ip";
import { dateTimeFormat } from "@/utils/date/date-time-format";
import type { TableColumn } from "@/components/shared/common/data-table";
import type { ToolUsageLogResponse } from "@/features/tool-usage/store/models/response/tool-usage-response";

type T = (key: string, vars?: Record<string, string | number>) => string;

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

/** The recorded address; a private one is marked, so it is not read as the visitor's public IP. */
export function IpCell({ ip, t }: { ip?: string | null; t: T }) {
  if (!ip) return <span className="font-mono text-xs text-muted-foreground">---</span>;
  return (
    <div className="min-w-0 text-muted-foreground">
      <p className="font-mono text-xs">{ip}</p>
      {isPrivateIp(ip) ? (
        <p className="text-xs" title={t("admin.usage.badges.privateIpHint")}>
          {t("admin.usage.badges.privateIp")}
        </p>
      ) : null}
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
      <div className="min-w-0">
        <p className="truncate text-sm font-medium">{r.toolName}</p>
        <p className="truncate font-mono text-xs text-muted-foreground">{r.toolSlug}</p>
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
    key: "clientIp",
    label: h.t("admin.usage.columns.ip"),
    render: (r) => <IpCell ip={r.clientIp} t={h.t} />,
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
