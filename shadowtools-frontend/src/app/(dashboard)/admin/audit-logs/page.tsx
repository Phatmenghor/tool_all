"use client";

import { useEffect, useMemo } from "react";
import { ROUTES } from "@/constants/app-routes/routes";
import { CardHeaderSection } from "@/components/layout/card-header-section";
import { CustomSelect } from "@/components/shared/common/custom-select";
import { DataTableWithPagination } from "@/components/shared/common/data-table";
import { useDebounce } from "@/utils/debounce/debounce";
import { usePagination } from "@/redux/store/use-pagination";
import { useAuditState } from "@/redux/features/audit/store/state/audit-state";
import { fetchAllAuditLogService } from "@/redux/features/audit/store/thunks/audit-thunks";
import { setFilters, setPageNo, setSearchFilter } from "@/redux/features/audit/store/slice/audit-slice";
import { auditTableColumns } from "@/redux/features/audit/table/audit-table";
import { useSearchParams } from "next/navigation";

const ACTIONS = ["ALL", "CREATE", "UPDATE", "DELETE", "LOGIN"].map((a) => ({ value: a, label: a === "ALL" ? "All actions" : a }));
const ENTITIES = ["ALL", "TOOL", "TOOL_CATEGORY", "BLOG_POST", "PLAN", "SETTING", "USER"].map((a) => ({ value: a, label: a === "ALL" ? "All entities" : a }));

export default function AuditLogsPage() {
  const { data, content, isLoading, filters, pagination, dispatch } = useAuditState();
  const searchParams = useSearchParams();
  const debouncedSearch = useDebounce(filters.search, 400);
  const { handlePageChange } = usePagination({ baseRoute: ROUTES.DASHBOARD.AUDIT_LOGS, defaultPageSize: 15 });

  useEffect(() => {
    const p = Number(searchParams.get("pageNo")) || 1;
    if (p !== pagination.currentPage) dispatch(setPageNo(p));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams]);

  useEffect(() => {
    dispatch(
      fetchAllAuditLogService({
        search: debouncedSearch,
        pageNo: filters.pageNo,
        action: filters.action === "ALL" ? undefined : filters.action,
        entityType: filters.entityType === "ALL" ? undefined : filters.entityType,
      })
    );
  }, [dispatch, debouncedSearch, filters.pageNo, filters.action, filters.entityType]);

  const columns = useMemo(() => auditTableColumns(data), [data]);

  return (
    <div className="flex flex-1 flex-col gap-4 px-2">
      <div className="space-y-4">
        <CardHeaderSection
          breadcrumbs={[{ label: "Dashboard", href: ROUTES.DASHBOARD.INDEX }, { label: "Audit logs", href: "" }]}
          title="Audit logs"
          searchValue={filters.search}
          searchPlaceholder="Search by actor or details..."
          onSearchChange={(e) => dispatch(setSearchFilter(e.target.value))}
          customSelect={
            <div className="flex gap-2">
              <CustomSelect label="Action" options={ACTIONS} value={filters.action} onValueChange={(v) => dispatch(setFilters({ action: v }))} size="sm" />
              <CustomSelect label="Entity" options={ENTITIES} value={filters.entityType} onValueChange={(v) => dispatch(setFilters({ entityType: v }))} size="sm" />
            </div>
          }
        />
        <DataTableWithPagination
          data={content}
          columns={columns}
          loading={isLoading}
          emptyMessage="No audit entries found"
          getRowKey={(l) => l.id}
          currentPage={filters.pageNo}
          totalPages={pagination.totalPages}
          onPageChange={handlePageChange}
        />
      </div>
    </div>
  );
}
