"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ExternalLink } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { CardHeaderSection } from "@/components/layout/card-header-section";
import { CustomSelect } from "@/components/shared/common/custom-select";
import { DataTableWithPagination, TableColumn } from "@/components/shared/common/data-table";
import { showToast } from "@/components/shared/common/show-toast";
import { ROUTES } from "@/constants/app-routes/routes";
import { useDebounce } from "@/utils/debounce/debounce";
import { usePagination } from "@/redux/store/use-pagination";
import { useAppDispatch, useAppSelector } from "@/redux/store";
import { useAdminToolsState } from "@/redux/features/tooladmin/store/selectors/tooladmin-selectors";
import { toolsActions } from "@/redux/features/tooladmin/store/slice/tooladmin-slices";
import { fetchAdminToolsService, updateAdminToolService } from "@/redux/features/tooladmin/store/thunks/tooladmin-thunks";
import { fetchAdminCategoriesService } from "@/redux/features/admin/store/thunks/admin-thunks";
import { ToolSummary } from "@/types/catalog";
import { getStatusColor } from "@/utils/styles/enum-style";

const STATUSES = ["PLANNED", "DESIGNED", "IN_PROGRESS", "IMPLEMENTED", "TESTED", "READY", "BLOCKED"];

export default function AdminToolsPage() {
  const dispatch = useAppDispatch();
  const { data, content, isLoading, filters, pagination } = useAdminToolsState();
  const categories = useAppSelector((s) => s.admin.categories);
  const debounced = useDebounce(filters.search, 400);
  const { handlePageChange } = usePagination({ baseRoute: ROUTES.DASHBOARD.TOOLS, defaultPageSize: 15 });
  const [saving, setSaving] = useState<string | null>(null);

  useEffect(() => { dispatch(fetchAdminCategoriesService()); }, [dispatch]);
  useEffect(() => {
    dispatch(fetchAdminToolsService({
      search: debounced, pageNo: filters.pageNo, pageSize: 15,
      categorySlug: filters.categorySlug === "ALL" ? undefined : filters.categorySlug,
      status: filters.status === "ALL" ? undefined : filters.status,
    }));
  }, [dispatch, debounced, filters.pageNo, filters.categorySlug, filters.status]);

  const update = async (t: ToolSummary, patch: Record<string, unknown>) => {
    setSaving(t.id);
    try {
      await dispatch(updateAdminToolService({ id: t.id, update: patch })).unwrap();
      showToast.success(`${t.name} updated`);
    } catch (e) {
      showToast.error((e as string) || "Update failed");
    } finally {
      setSaving(null);
    }
  };

  const columns = useMemo<TableColumn<ToolSummary>[]>(() => [
    { key: "name", label: "Tool", render: (t) => (<div><Link href={ROUTES.PUBLIC.TOOL(t.categorySlug, t.slug)} target="_blank" className="inline-flex items-center gap-1 text-sm font-medium hover:text-primary">{t.name}<ExternalLink className="h-3 w-3" /></Link><div className="text-xs text-muted-foreground">{t.code} · {t.categoryName}</div></div>) },
    { key: "status", label: "Status", render: (t) => (
      <Select value={t.status} onValueChange={(v) => update(t, { status: v })} disabled={saving === t.id}>
        <SelectTrigger className="h-8 w-36 text-xs" aria-label={`Status of ${t.name}`}><SelectValue /></SelectTrigger>
        <SelectContent>{STATUSES.map((s) => <SelectItem key={s} value={s}>{s}</SelectItem>)}</SelectContent>
      </Select>) },
    { key: "usable", label: "Usable now", render: (t) => <Badge variant="outline" className={getStatusColor(t.usable ? "ACTIVE" : "INACTIVE")}>{t.usable ? "Yes" : "No"}</Badge> },
    { key: "tier", label: "Tier", render: (t) => <span className="text-xs">{t.tier}</span> },
    { key: "premium", label: "Premium", render: (t) => <Checkbox checked={t.premium} onCheckedChange={(c) => update(t, { premium: c === true })} aria-label={`Premium: ${t.name}`} /> },
    { key: "featured", label: "Featured", render: (t) => <Checkbox checked={t.featured} onCheckedChange={(c) => update(t, { featured: c === true })} aria-label={`Featured: ${t.name}`} /> },
  // eslint-disable-next-line react-hooks/exhaustive-deps
  ], [saving]);

  return (
    <div className="flex flex-1 flex-col gap-4 px-2">
      <CardHeaderSection
        breadcrumbs={[{ label: "Dashboard", href: ROUTES.DASHBOARD.INDEX }, { label: "Tool catalog", href: "" }]}
        title="Tool catalog"
        searchValue={filters.search}
        searchPlaceholder="Search tools..."
        onSearchChange={(e) => dispatch(toolsActions.setSearchFilter(e.target.value))}
        customSelect={
          <div className="flex gap-2">
            <CustomSelect label="Category" size="sm" value={filters.categorySlug} onValueChange={(v) => dispatch(toolsActions.setFilters({ categorySlug: v }))}
              options={[{ value: "ALL", label: "All categories" }, ...categories.map((c) => ({ value: c.slug, label: c.name }))]} />
            <CustomSelect label="Status" size="sm" value={filters.status} onValueChange={(v) => dispatch(toolsActions.setFilters({ status: v }))}
              options={[{ value: "ALL", label: "All statuses" }, ...STATUSES.map((s) => ({ value: s, label: s }))]} />
          </div>
        }
      />
      <p className="px-1 text-xs text-muted-foreground">A tool can only be marked IMPLEMENTED / TESTED / READY if the processing service actually implements it. Never mark an unfinished tool READY.</p>
      <DataTableWithPagination data={content} columns={columns} loading={isLoading} emptyMessage="No tools found" getRowKey={(t) => t.id}
        currentPage={filters.pageNo} totalPages={pagination.totalPages} onPageChange={(p) => { dispatch(toolsActions.setPageNo(p)); handlePageChange(p); }} />
      <span className="sr-only">{data?.totalElements} tools</span>
    </div>
  );
}
