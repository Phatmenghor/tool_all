import { Badge } from "@/components/ui/badge";
import { TableColumn } from "@/components/shared/common/data-table";
import { indexDisplay } from "@/utils/common/common";
import { dateTimeFormat } from "@/utils/date/date-time-format";
import { AllAuditLogResponseModel, AuditLogResponseModel } from "../store/models/response/audit-response";

const ACTION_COLOR: Record<string, string> = {
  CREATE: "bg-green-50 text-green-700 border-green-200",
  UPDATE: "bg-blue-50 text-blue-700 border-blue-200",
  DELETE: "bg-red-50 text-red-700 border-red-200",
  LOGIN: "bg-purple-50 text-purple-700 border-purple-200",
};

export const auditTableColumns = (data: AllAuditLogResponseModel | null): TableColumn<AuditLogResponseModel>[] => [
  {
    key: "index",
    label: "#",
    render: (_, index) => <span className="font-medium">{indexDisplay(data?.pageNo || 1, data?.pageSize || 15, index + 1)}</span>,
  },
  { key: "createdAt", label: "When", render: (l) => <span className="text-sm text-muted-foreground">{dateTimeFormat(l.createdAt)}</span> },
  { key: "actorEmail", label: "Actor", truncate: true, render: (l) => <span className="text-sm">{l.actorEmail}</span> },
  { key: "action", label: "Action", render: (l) => <Badge variant="outline" className={ACTION_COLOR[l.action] ?? ""}>{l.action}</Badge> },
  { key: "entityType", label: "Entity", render: (l) => <span className="text-xs font-medium">{l.entityType}</span> },
  { key: "details", label: "Details", truncate: true, maxWidth: "420px", render: (l) => <span className="text-xs text-muted-foreground" title={l.details ?? ""}>{l.details || "---"}</span> },
];
