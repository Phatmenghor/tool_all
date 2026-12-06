import Link from "next/link";
import { Edit, Play, Trash } from "lucide-react";
import { ActionButton } from "@/components/button/action-button";
import { dateTimeFormat } from "@/utils/date/date-time-format";
import type { TableColumn } from "@/components/shared/common/data-table";
import { ROUTES } from "@/constants/app-routes/routes";
import { getStatusColor } from "@/utils/styles/enum-style";
import type { ToolSummary } from "@/types/catalog";

export const toolsTableColumns = (h: { onEdit: (t: ToolSummary) => void; onDelete: (t: ToolSummary) => void; onPreview?: (t: ToolSummary) => void }): TableColumn<ToolSummary>[] => [
  {
    key: "name",
    label: "Tool",
    render: (t) => (
      <div>
        <Link href={ROUTES.DASHBOARD.TOOL_PREVIEW(t.slug)} onClick={(e) => e.stopPropagation()} className="inline-flex items-center gap-1 text-sm font-medium hover:text-primary">
          {t.name}
        </Link>
      </div>
    ),
  },
  { key: "category", label: "Category", render: (t) => <span className="text-sm">{t.categoryName}</span> },
  { key: "status", label: "Status", render: (t) => <span className={`text-sm ${getStatusColor(["IMPLEMENTED", "TESTED", "READY"].includes(t.status) ? "ACTIVE" : t.status === "BLOCKED" ? "FAILED" : "DRAFT")}`}>{t.status}</span> },
  { key: "createdAt", label: "Created", sortable: true, render: (t) => <span className="text-sm text-muted-foreground">{dateTimeFormat(t.createdAt)}</span> },
  {
    key: "actions",
    label: "Actions",
    render: (t) => (
      <div className="flex items-center gap-2" onClick={(e) => e.stopPropagation()}>
        <ActionButton icon={<Play className="h-4 w-4" />} tooltip="Preview tool" onClick={() => h.onPreview?.(t)} />
        <ActionButton icon={<Edit className="h-4 w-4" />} tooltip="Edit tool" onClick={() => h.onEdit(t)} />
        <ActionButton icon={<Trash className="h-4 w-4" />} tooltip="Delete tool" variant="destructive" onClick={() => h.onDelete(t)} />
      </div>
    ),
  },
];
