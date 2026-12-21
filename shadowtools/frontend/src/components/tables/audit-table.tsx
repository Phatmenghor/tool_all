import { getStatusColor } from "@/utils/styles/enum-style";
import { TableColumn } from "@/components/shared/common/data-table";
import { indexDisplay } from "@/utils/common/common";
import { dateTimeFormat } from "@/utils/date/date-time-format";
import { AllAuditLogResponseModel, AuditLogResponseModel } from "@/redux/features/audit/store/models/response/audit-response";

export const auditTableColumns = (data: AllAuditLogResponseModel | null): TableColumn<AuditLogResponseModel>[] => [
  {
    key: "index",
    label: "#",
    render: (_, index) => <span className="font-medium">{indexDisplay(data?.pageNo || 1, data?.pageSize || 15, index + 1)}</span>,
  },
  { key: "createdAt", label: "When", sortable: true, render: (l) => <span className="text-sm text-muted-foreground">{dateTimeFormat(l.createdAt)}</span> },
  { key: "actorEmail", label: "Actor", truncate: true, render: (l) => <span className="text-sm">{l.actorEmail}</span> },
  { key: "action", label: "Action", render: (l) => <span className={`text-sm font-medium ${getStatusColor(l.action === "DELETE" ? "FAILED" : l.action === "UPDATE" ? "DRAFT" : "ACTIVE")}`}>{l.action}</span> },
  { key: "entityType", label: "Entity", render: (l) => <span className="text-xs font-medium">{l.entityType}</span> },
  { key: "details", label: "Details", truncate: true, maxWidth: "420px", render: (l) => <span className="text-xs text-muted-foreground" title={l.details ?? ""}>{l.details || "---"}</span> },
];
