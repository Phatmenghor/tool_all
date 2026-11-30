"use client";

import { useEffect, useMemo } from "react";
import { Badge } from "@/components/ui/badge";
import { CardHeaderSection } from "@/components/layout/card-header-section";
import { CustomSelect } from "@/components/shared/common/custom-select";
import { DataTableWithPagination, TableColumn } from "@/components/shared/common/data-table";
import { formatBytes } from "@/components/tools/file-dropzone";
import { ROUTES } from "@/constants/app-routes/routes";
import { useDebounce } from "@/utils/debounce/debounce";
import { usePagination } from "@/redux/store/use-pagination";
import { useAppDispatch } from "@/redux/store";
import { useAdminJobsState } from "@/redux/features/tooladmin/store/selectors/tooladmin-selectors";
import { jobsActions } from "@/redux/features/tooladmin/store/slice/tooladmin-slices";
import { fetchAdminJobsService } from "@/redux/features/tooladmin/store/thunks/tooladmin-thunks";
import { dateTimeFormat } from "@/utils/date/date-time-format";
import { JobResponse } from "@/types/catalog";

const STATUS = ["ALL", "COMPLETED", "FAILED", "PROCESSING", "EXPIRED", "QUEUED"].map((s) => ({ value: s, label: s === "ALL" ? "All statuses" : s }));

export default function AdminJobsPage() {
  const dispatch = useAppDispatch();
  const { content, isLoading, filters, pagination } = useAdminJobsState();
  const debounced = useDebounce(filters.search, 400);
  const { handlePageChange } = usePagination({ baseRoute: ROUTES.DASHBOARD.JOBS, defaultPageSize: 15 });
  useEffect(() => {
    dispatch(fetchAdminJobsService({ toolSlug: debounced || undefined, pageNo: filters.pageNo, pageSize: 15, status: filters.status === "ALL" ? undefined : filters.status }));
  }, [dispatch, debounced, filters.pageNo, filters.status]);

  const columns = useMemo<TableColumn<JobResponse>[]>(() => [
    { key: "createdAt", label: "When", render: (j) => <span className="text-xs text-muted-foreground">{dateTimeFormat(j.createdAt)}</span> },
    { key: "tool", label: "Tool", render: (j) => <span className="text-sm font-medium">{j.tool}</span> },
    { key: "status", label: "Status", render: (j) => <Badge variant={j.status === "FAILED" ? "destructive" : "secondary"}>{j.status}</Badge> },
    { key: "size", label: "Output", render: (j) => <span className="text-xs">{j.sizeBytes ? formatBytes(j.sizeBytes) : "—"}</span> },
    { key: "duration", label: "Time", render: (j) => <span className="text-xs">{j.durationMs ? `${(j.durationMs / 1000).toFixed(1)} s` : "—"}</span> },
    { key: "error", label: "Error", truncate: true, maxWidth: "320px", render: (j) => <span className="text-xs text-muted-foreground" title={j.errorMessage ?? ""}>{j.errorCode ? `${j.errorCode}: ${j.errorMessage ?? ""}` : "—"}</span> },
  ], []);

  return (
    <div className="flex flex-1 flex-col gap-4 px-2">
      <CardHeaderSection breadcrumbs={[{ label: "Dashboard", href: ROUTES.DASHBOARD.INDEX }, { label: "Processing jobs", href: "" }]} title="Processing jobs"
        searchValue={filters.search} searchPlaceholder="Filter by tool slug, e.g. merge-pdf" onSearchChange={(e) => dispatch(jobsActions.setSearchFilter(e.target.value))}
        customSelect={<CustomSelect label="Status" size="sm" options={STATUS} value={filters.status} onValueChange={(v) => dispatch(jobsActions.setFilters({ status: v }))} />} />
      <DataTableWithPagination data={content} columns={columns} loading={isLoading} emptyMessage="No jobs found" getRowKey={(j) => j.id}
        currentPage={filters.pageNo} totalPages={pagination.totalPages} onPageChange={(p) => { dispatch(jobsActions.setPageNo(p)); handlePageChange(p); }} />
    </div>
  );
}
