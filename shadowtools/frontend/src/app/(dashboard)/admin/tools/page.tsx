"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "@/hooks/use-router";
import { toolsTableColumns } from "@/components/tables";
import { TOOL_STATUS_FILTER, TOOL_STRATEGY_FILTER } from "@/constants/filters";
import { CardHeaderSection } from "@/components/layout/card-header-section";
import { CustomSelect } from "@/components/shared/common/custom-select";
import { DataTableWithPagination } from "@/components/shared/common/data-table";
import { showToast } from "@/components/shared/common/show-toast";
import { DeleteConfirmationModal } from "@/components/shared/modal/delete-confirmation-modal";
import { ROUTES } from "@/constants/app-routes/routes";
import { useCrudListPage } from "@/redux/store/use-crud-list-page";
import { useAppDispatch, useAppSelector } from "@/redux/store";
import { useAdminToolsState } from "@/redux/features/tooladmin/store/selectors/tooladmin-selectors";
import { TOOL_DEFAULT_FILTERS, toolsActions } from "@/redux/features/tooladmin/store/slice/tooladmin-slices";
import { deleteAdminToolService, fetchAdminToolsService } from "@/redux/features/tooladmin/store/thunks/tooladmin-thunks";
import { fetchAdminCategoriesService } from "@/redux/features/admin/store/thunks/admin-thunks";
import { ToolSummary } from "@/types/catalog";

export default function AdminToolsPage() {
  const dispatch = useAppDispatch();
  const router = useRouter();
  const { data, content, isLoading, filters, pagination } = useAdminToolsState();
  const categories = useAppSelector((s) => s.admin.categories);
  const [deleting, setDeleting] = useState<ToolSummary | null>(null);

  useEffect(() => { dispatch(fetchAdminCategoriesService()); }, [dispatch]);
  const page = useCrudListPage<ToolSummary, typeof filters>({
    filters,
    defaults: TOOL_DEFAULT_FILTERS,
    pagination,
    contentLength: content.length,
    items: content,
    loading: isLoading,
    dispatch,
    setPageNo: toolsActions.setPageNo,
    hydrateFilters: toolsActions.hydrateFilters,
    fetchList: (f, search, sort) =>
      dispatch(fetchAdminToolsService({
        search, pageNo: f.pageNo, pageSize: f.pageSize,
        categorySlug: f.categorySlug === "ALL" ? undefined : f.categorySlug,
        status: f.status === "ALL" ? undefined : f.status,
        strategy: f.strategy === "ALL" ? undefined : f.strategy,
        ...sort,
      })),
    itemLabel: (t) => t.name,
    entityName: "Tool",
  });
  const reload = page.reload;
  const openFullEdit = (t: ToolSummary) => router.push(ROUTES.DASHBOARD.TOOL_EDIT(t.slug));

  const columns = useMemo(
    () => toolsTableColumns({
      onEdit: openFullEdit,
      onDelete: setDeleting,
      onPreview: (t) => router.push(ROUTES.DASHBOARD.TOOL_PREVIEW(t.slug)),
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [router]
  );

  return (
    <div className="flex flex-1 flex-col gap-4 px-2">
      <CardHeaderSection
        breadcrumbs={[{ label: "Dashboard", href: ROUTES.DASHBOARD.INDEX }, { label: "Tool catalog", href: "" }]}
        title="Tool catalog"
        {...page.headerProps}
        searchValue={filters.search}
        searchPlaceholder="Search tools..."
        onSearchChange={(e) => dispatch(toolsActions.setSearchFilter(e.target.value))}
        customSelect={
          <>
            <CustomSelect label="Category" value={filters.categorySlug} onValueChange={(v) => dispatch(toolsActions.setFilters({ categorySlug: v }))}
              options={[{ value: "ALL", label: "All categories" }, ...categories.map((c) => ({ value: c.slug, label: c.name }))]} />
            <CustomSelect label="Status" value={filters.status} onValueChange={(v) => dispatch(toolsActions.setFilters({ status: v }))}
              options={TOOL_STATUS_FILTER} />
            <CustomSelect label="Runtime" value={filters.strategy} onValueChange={(v) => dispatch(toolsActions.setFilters({ strategy: v }))}
              options={TOOL_STRATEGY_FILTER} />
          </>
        }
      />
      <DataTableWithPagination tableTitle="Tools" detailHide={["code", "categorySlug", "categoryIcon"]} totalElements={data?.totalElements} data={content} columns={columns} loading={isLoading} emptyMessage="No tools found" getRowKey={(t) => t.id}
        pageSize={filters.pageSize} onPageSizeChange={(n) => dispatch(toolsActions.setPageSize(n))}
        currentPage={filters.pageNo} totalPages={pagination.totalPages} onPageChange={page.handlePageChange}
        viewKey={page.ui.action === "view" ? page.ui.id ?? null : null}
        onViewKeyChange={(k) => (k ? page.handlers.openAction("view", k) : page.handlers.closeAction())}
        onEditRow={openFullEdit}
        {...page.sortProps} />
      <DeleteConfirmationModal
        isOpen={!!deleting}
        onClose={() => setDeleting(null)}
        title="Delete tool"
        description="The tool is removed from the site and its pages stop working."
        itemName={deleting?.name}
        onDelete={async () => {
          try {
            await dispatch(deleteAdminToolService(deleting!.id)).unwrap();
            showToast.success("Tool deleted successfully");
            reload();
          } catch (e) {
            showToast.error((e as string) || "Could not delete the tool");
          } finally {
            setDeleting(null);
          }
        }}
      />
    </div>
  );
}
