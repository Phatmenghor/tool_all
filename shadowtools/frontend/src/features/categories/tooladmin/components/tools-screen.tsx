"use client";

/** Page for the admin/tools route. */
import { useState } from "react";
import { useRouter } from "@/hooks/use-router";
import { toolsTableColumns } from "@/components/tables";
import { AppButton } from "@/components/custom";
import { rememberScroll, useRestoreScroll } from "../scroll-restore";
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
import { TOOL_DEFAULT_FILTERS, toolsActions, type ToolFilters } from "@/features/categories/tooladmin/store/slice/tooladmin-slices";
import {
  deleteAdminToolService,
  fetchAdminToolsService,
  setAdminToolTestStatusService,
} from "@/features/categories/tooladmin/store/thunks/tooladmin-thunks";
import { useAdminCategoryTree } from "@/features/categories/admin/hooks/use-admin-category-tree";
import { ToolSummary } from "@/features/categories";
import { useOptionalI18n } from "@/context/i18n-provider";
import { getErrorMessage } from "@/lib/errors";

/** "ALL" and blank filters are left out of the request. */
function toolsQuery(f: ToolFilters, search: string, sort?: { sortBy: string; sortDirection: string }) {
  const pick = (v: string) => (v === "ALL" || v.trim() === "" ? undefined : v);
  return {
    search: search || undefined,
    pageNo: f.pageNo,
    pageSize: f.pageSize,
    categorySlug: pick(f.categorySlug),
    subcategorySlug: pick(f.subcategorySlug),
    status: pick(f.status),
    strategy: pick(f.strategy),
    ...sort,
  };
}

/** The tools screen (rendered by its route). */
export function ToolsScreen() {
  const { t } = useOptionalI18n();
  const dispatch = useAppDispatch();
  const router = useRouter();
  const { data, content, isLoading, error, filters, pagination } = useAdminToolsState();
  const categories = useAppSelector((s) => s.admin.tree);
  const [deleting, setDeleting] = useState<ToolSummary | null>(null);

  const [savingTested, setSavingTested] = useState<ReadonlySet<string>>(new Set());
  const toggleTested = async (tool: ToolSummary, tested: boolean) => {
    setSavingTested((ids) => new Set(ids).add(tool.id));
    try {
      await dispatch(setAdminToolTestStatusService({ id: tool.id, status: tested ? "SUCCESS" : "PENDING" })).unwrap();
    } catch (e) {
      showToast.error(getErrorMessage(e, t("admin.tools.testedFailed")));
    } finally {
      setSavingTested((ids) => new Set([...ids].filter((id) => id !== tool.id)));
    }
  };

  useAdminCategoryTree();
  const page = useCrudListPage<ToolSummary, typeof filters>({
    listId: "tools",
    filters,
    defaults: TOOL_DEFAULT_FILTERS,
    pagination,
    contentLength: content.length,
    items: content,
    loading: isLoading,
    dispatch,
    setPageNo: toolsActions.setPageNo,
    hydrateFilters: toolsActions.hydrateFilters,
    fetchList: (f, search, sort) => dispatch(fetchAdminToolsService(toolsQuery(f, search, sort))),
    itemLabel: (t) => t.name,
    entityName: t("entities.toolTitle"),
  });
  const reload = page.reload;
  const openFullEdit = (t: ToolSummary) => {
    rememberScroll();
    router.push(ROUTES.DASHBOARD.TOOL_EDIT(t.slug));
  };
  useRestoreScroll(isLoading, content.length);

  const columns = toolsTableColumns({
    t,
    onEdit: openFullEdit,
    onDelete: setDeleting,
    onToggleTested: toggleTested,
    savingTested,
    onPreview: (t) => {
      rememberScroll();
      router.push(ROUTES.DASHBOARD.TOOL_PREVIEW(t.slug));
    },
  });
  const subcategories = categories.find((c) => c.slug === filters.categorySlug)?.children ?? [];

  return (
    <div className="flex flex-1 flex-col gap-4 px-2">
      <CardHeaderSection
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
              onValueChange={(v) => dispatch(toolsActions.setFilters({ categorySlug: v, subcategorySlug: "ALL" }))}
              options={[
                { value: "ALL", label: t("admin.common.allCategories") },
                ...categories.map((c) => ({ value: c.slug, label: c.name })),
              ]}
            />
            <CustomSelect
              label={t("admin.common.subcategory")}
              value={filters.subcategorySlug}
              onValueChange={(v) => dispatch(toolsActions.setFilters({ subcategorySlug: v }))}
              options={[{ value: "ALL", label: t("admin.common.any") }, ...subcategories.map((s) => ({ value: s.slug, label: s.name }))]}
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
      {error && !isLoading && (
        <div role="alert" className="flex flex-wrap items-center gap-2 text-sm text-destructive">
          {error}
          <AppButton variant="outline" size="sm" onClick={reload}>
            {t("common.retry")}
          </AppButton>
        </div>
      )}
      <DataTableWithPagination
        tableTitle={t("admin.tools.tableTitle")}
        detailHide={["code", "categorySlug", "categoryIcon", "usable", "testStatus"]}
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
            page.afterDelete();
            showToast.success(t("admin.tools.deleted"));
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
