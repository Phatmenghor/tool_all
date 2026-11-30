/**
 * Audit Log - Redux Slice (built with the shared CRUD factory, read-only)
 */
import { createCrudSlice } from "@/redux/store/crud-factory";
import { AuditLogResponseModel } from "../models/response/audit-response";
import { AuditFilters } from "../models/type/audit-type";
import { fetchAllAuditLogService } from "../thunks/audit-thunks";

const auditSlice = createCrudSlice<AuditLogResponseModel, AuditFilters>({
  name: "audit",
  initialFilters: { search: "", pageNo: 1, action: "ALL", entityType: "ALL" },
  thunks: { fetchAll: fetchAllAuditLogService },
});

export const { setSearchFilter, setPageNo, setFilters, clearError, resetFilters, resetState } = auditSlice.actions;
export default auditSlice.reducer;
