/** Tools table component (tables area). */
import Link from "next/link";
import { Edit, Layers, Leaf, Monitor, Play, Terminal, Trash, Wrench } from "lucide-react";
import { ActionButton } from "@/components/button/action-button";
import { dateTimeFormat } from "@/utils/date/date-time-format";
import type { TableColumn } from "@/components/shared/common/data-table";
import { ROUTES } from "@/constants/app-routes/routes";
import { getStatusColor } from "@/utils/styles/enum-style";
import type { ToolSummary } from "@/features/catalogs";

export function ToolRuntimePill({ strategy }: { strategy?: string | null }) {
  const key = (strategy ?? "SERVER_WORKER").toUpperCase();
  if (key === "CLIENT_SIDE") {
    return (
      <span
        data-testid="runtime-frontend"
        title={strategy ?? "CLIENT_SIDE"}
        className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full bg-blue-500/10 px-2.5 py-0.5 text-xs font-medium text-blue-700 dark:text-blue-300"
      >
        <Monitor className="h-3.5 w-3.5" aria-hidden="true" />
        Frontend
      </span>
    );
  }
  if (key === "JAVA_BACKEND" || key === "SERVER_JAVA") {
    return (
      <span
        data-testid="runtime-spring"
        title={strategy ?? key}
        className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full bg-emerald-500/10 px-2.5 py-0.5 text-xs font-medium text-emerald-700 dark:text-emerald-300"
      >
        <Leaf className="h-3.5 w-3.5" aria-hidden="true" />
        Spring
      </span>
    );
  }
  if (key === "HYBRID") {
    return (
      <span
        data-testid="runtime-hybrid"
        title={strategy ?? "HYBRID"}
        className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full bg-violet-500/10 px-2.5 py-0.5 text-xs font-medium text-violet-700 dark:text-violet-300"
      >
        <Layers className="h-3.5 w-3.5" aria-hidden="true" />
        Frontend + Python
      </span>
    );
  }
  if (key === "CUSTOM") {
    return (
      <span
        data-testid="runtime-custom"
        title={strategy ?? "CUSTOM"}
        className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full bg-muted px-2.5 py-0.5 text-xs font-medium text-muted-foreground"
      >
        <Wrench className="h-3.5 w-3.5" aria-hidden="true" />
        Custom
      </span>
    );
  }
  return (
    <span
      data-testid="runtime-python"
      title={strategy ?? "SERVER_WORKER"}
      className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full bg-amber-500/10 px-2.5 py-0.5 text-xs font-medium text-amber-700 dark:text-amber-300"
    >
      <Terminal className="h-3.5 w-3.5" aria-hidden="true" />
      Python
    </span>
  );
}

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
  { key: "catalog", label: "Catalog", render: (t) => <span className="text-sm">{t.catalogName}</span> },
  { key: "strategy", label: "Runtime", render: (t) => <ToolRuntimePill strategy={t.strategy} /> },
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
