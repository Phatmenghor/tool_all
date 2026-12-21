"use client";

import { useMemo } from "react";
import { ROUTES } from "@/constants/app-routes/routes";
import { CardHeaderSection } from "@/components/layout/card-header-section";
import { CustomSelect } from "@/components/shared/common/custom-select";
import { DataTableWithPagination } from "@/components/shared/common/data-table";
import { useCrudListPage } from "@/redux/store/use-crud-list-page";
import { useAuditState } from "@/redux/features/audit/store/state/audit-state";
import { fetchAllAuditLogService } from "@/redux/features/audit/store/thunks/audit-thunks";
import { AUDIT_DEFAULT_FILTERS, hydrateFilters, setFilters, setPageNo, setPageSize, setSearchFilter } from "@/redux/features/audit/store/slice/audit-slice";
import { auditTableColumns } from "@/components/tables";
import { AUDIT_ACTION_FILTER, AUDIT_ENTITY_FILTER } from "@/constants/filters";

export default function AuditLogsPage() {
  const { data, content, isLoading, filters, pagination, dispatch } = useAuditState();

  const page = useCrudListPage({
    filters,
    defaults: AUDIT_DEFAULT_FILTERS,
    pagination,
    contentLength: content.length,
    items: content,
    loading: isLoading,
    dispatch,
    setPageNo,
    hydrateFilters,
    fetchList: (f, search, sort) =>
      dispatch(
        fetchAllAuditLogService({
          search,
          pageNo: f.pageNo,
          pageSize: f.pageSize,
          action: f.action === "ALL" ? undefined : f.action,
          entityType: f.entityType === "ALL" ? undefined : f.entityType,
          ...sort,
        })
      ),
    itemLabel: (l: { id: string }) => l.id,
    entityName: "Audit log",
  });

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
          {...page.headerProps}
          customSelect={
            <>
              <CustomSelect label="Action" options={AUDIT_ACTION_FILTER} value={filters.action} onValueChange={(v) => dispatch(setFilters({ action: v }))} />
              <CustomSelect label="Entity" options={AUDIT_ENTITY_FILTER} value={filters.entityType} onValueChange={(v) => dispatch(setFilters({ entityType: v }))} />
            </>
          }
        />
        <DataTableWithPagination
          tableTitle="Audit log"
          detailAudit={["actorEmail", "createdAt"]}
          totalElements={pagination.totalElements}
          data={content}
          columns={columns}
          loading={isLoading}
          emptyMessage="No audit entries found"
          getRowKey={(l) => l.id}
          pageSize={filters.pageSize}
          onPageSizeChange={(n) => dispatch(setPageSize(n))}
          currentPage={filters.pageNo}
          totalPages={pagination.totalPages}
          onPageChange={page.handlePageChange}
          viewKey={page.ui.action === "view" ? page.ui.id ?? null : null}
          onViewKeyChange={(k) => (k ? page.handlers.openAction("view", k) : page.handlers.closeAction())}
          {...page.sortProps}
        />
      </div>
    </div>
  );
}
