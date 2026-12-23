"use client";

/** Page for the admin/tools route. */
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "@/hooks/use-router";
import { toolsTableColumns } from "@/components/tables";
import { getToolStatusFilter, getToolStrategyFilter } from "@/constants/filters";
import { CardHeaderSection } from "@/components/layout/card-header-section";
import { CustomSelect } from "@/components/shared/common/custom-select";
import { DataTableWithPagination } from "@/components/shared/common/data-table";
import { showToast } from "@/components/shared/common/show-toast";
import { DeleteConfirmationModal } from "@/components/shared/modal/delete-confirmation-modal";
import { ROUTES } from "@/constants/app-routes/routes";
import { useCrudListPage } from "@/redux/store/use-crud-list-page";
import { useAppDispatch, useAppSelector } from "@/redux/store";
import { useAdminToolsState } from "@/features/categories/tooladmin/store/selectors/tooladmin-selectors";
import { TOOL_DEFAULT_FILTERS, toolsActions } from "@/features/categories/tooladmin/store/slice/tooladmin-slices";
import { deleteAdminToolService, fetchAdminToolsService } from "@/features/categories/tooladmin/store/thunks/tooladmin-thunks";
import { fetchAdminCategoryTreeService } from "@/features/categories/admin/store/thunks/admin-thunks";
import { ToolSummary } from "@/features/categories";
import { useOptionalI18n } from "@/context/i18n-provider";
import { getErrorMessage } from "@/lib/errors";

/** The tools screen (rendered by its route). */
export function ToolsScreen() {
  const { t } = useOptionalI18n();
  const dispatch = useAppDispatch();
  const router = useRouter();
  const { data, content, isLoading, filters, pagination } = useAdminToolsState();
  const categories = useAppSelector((s) => s.admin.tree);
  const [deleting, setDeleting] = useState<ToolSummary | null>(null);

  useEffect(() => {
    dispatch(fetchAdminCategoryTreeService());
  }, [dispatch]);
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
      dispatch(
        fetchAdminToolsService({
          search,
          pageNo: f.pageNo,
          pageSize: f.pageSize,
          categorySlug: f.categorySlug === "ALL" ? undefined : f.categorySlug,
          status: f.status === "ALL" ? undefined : f.status,
          strategy: f.strategy === "ALL" ? undefined : f.strategy,
          ...sort,
        }),
      ),
    itemLabel: (t) => t.name,
    entityName: t("entities.toolTitle"),
  });
  const reload = page.reload;
  const openFullEdit = (t: ToolSummary) => router.push(ROUTES.DASHBOARD.TOOL_EDIT(t.slug));

  const columns = useMemo(
    () =>
      toolsTableColumns({
        t,
        onEdit: openFullEdit,
        onDelete: setDeleting,
        onPreview: (t) => router.push(ROUTES.DASHBOARD.TOOL_PREVIEW(t.slug)),
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [router, t],
  );

  return (
    <div className="flex flex-1 flex-col gap-4 px-2">
      <CardHeaderSection
        breadcrumbs={[
          { label: t("admin.common.dashboard"), href: ROUTES.DASHBOARD.INDEX },
          { label: t("admin.tools.title"), href: "" },
        ]}
        title={t("admin.tools.title")}
        {...page.headerProps}
        searchValue={filters.search}
        searchPlaceholder={t("admin.tools.search")}
        onSearchChange={(e) => dispatch(toolsActions.setSearchFilter(e.target.value))}
        customSelect={
          <>
            <CustomSelect
              label={t("admin.common.category")}
              value={filters.categorySlug}
              onValueChange={(v) => dispatch(toolsActions.setFilters({ categorySlug: v }))}
              options={[
                { value: "ALL", label: t("admin.common.allCategories") },
                ...categories.map((c) => ({ value: c.slug, label: c.name })),
              ]}
            />
            <CustomSelect
              label={t("admin.common.status")}
              value={filters.status}
              onValueChange={(v) => dispatch(toolsActions.setFilters({ status: v }))}
              options={getToolStatusFilter(t)}
            />
            <CustomSelect
              label={t("admin.tools.runtime")}
              value={filters.strategy}
              onValueChange={(v) => dispatch(toolsActions.setFilters({ strategy: v }))}
              options={getToolStrategyFilter(t)}
            />
          </>
        }
      />
      <DataTableWithPagination
        tableTitle={t("admin.tools.tableTitle")}
        detailHide={["code", "categorySlug", "categoryIcon"]}
        totalElements={data?.totalElements}
        data={content}
        columns={columns}
        loading={isLoading}
        emptyMessage={t("admin.tools.empty")}
        getRowKey={(t) => t.id}
        pageSize={filters.pageSize}
        onPageSizeChange={(n) => dispatch(toolsActions.setPageSize(n))}
        currentPage={filters.pageNo}
        totalPages={pagination.totalPages}
        onPageChange={page.handlePageChange}
        viewKey={page.ui.action === "view" ? (page.ui.id ?? null) : null}
        onViewKeyChange={(k) => (k ? page.handlers.openAction("view", k) : page.handlers.closeAction())}
        onEditRow={openFullEdit}
        {...page.sortProps}
      />
      <DeleteConfirmationModal
        isOpen={!!deleting}
        onClose={() => setDeleting(null)}
        title={t("admin.tools.deleteTitle")}
        description={t("admin.tools.deleteDescription")}
        itemName={deleting?.name}
        onDelete={async () => {
          try {
            await dispatch(deleteAdminToolService(deleting!.id)).unwrap();
            showToast.success(t("admin.tools.deleted"));
            reload();
          } catch (e) {
            showToast.error(getErrorMessage(e, t("admin.tools.deleteFailed")));
          } finally {
            setDeleting(null);
          }
        }}
      />
    </div>
  );
}
