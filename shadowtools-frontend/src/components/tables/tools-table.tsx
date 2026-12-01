import Link from "next/link";
import { Edit, ExternalLink, Trash } from "lucide-react";
import { ActionButton } from "@/components/button/action-button";
import type { TableColumn } from "@/components/shared/common/data-table";
import { ROUTES } from "@/constants/app-routes/routes";
import { getStatusColor } from "@/utils/styles/enum-style";
import type { ToolSummary } from "@/types/catalog";

export const toolsTableColumns = (h: { onEdit: (t: ToolSummary) => void; onDelete: (t: ToolSummary) => void }): TableColumn<ToolSummary>[] => [
  {
    key: "name",
    label: "Tool",
    render: (t) => (
      <div>
        <Link href={ROUTES.PUBLIC.TOOL(t.slug)} target="_blank" className="inline-flex items-center gap-1 text-sm font-medium hover:text-primary">
          {t.name}
          <ExternalLink className="h-3 w-3" />
        </Link>
      </div>
    ),
  },
  { key: "category", label: "Category", render: (t) => <span className="text-sm">{t.categoryName}</span> },
  { key: "status", label: "Status", render: (t) => <span className={`text-sm ${getStatusColor(["IMPLEMENTED", "TESTED", "READY"].includes(t.status) ? "ACTIVE" : t.status === "BLOCKED" ? "FAILED" : "DRAFT")}`}>{t.status}</span> },
  { key: "featured", label: "Featured", render: (t) => <span className="text-sm">{t.featured ? "Yes" : "No"}</span> },
  {
    key: "actions",
    label: "Actions",
    render: (t) => (
      <div className="flex items-center gap-2">
        <ActionButton icon={<Edit className="h-4 w-4" />} tooltip="Edit tool" onClick={() => h.onEdit(t)} />
        <ActionButton icon={<Trash className="h-4 w-4" />} tooltip="Delete tool" variant="destructive" onClick={() => h.onDelete(t)} />
      </div>
    ),
  },
];
