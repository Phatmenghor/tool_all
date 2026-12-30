"use client";

/** Page for the admin/tools route. */
import { useEffect, useState } from "react";
import { useRouter } from "@/hooks/use-router";
import { toolsTableColumns } from "@/components/tables";
import { AppButton } from "@/components/custom";
import { ColumnPicker, TestingRowMenu, testingColumns, useHiddenColumns } from "../testing/testing-columns";
import { TESTING_DEFAULT_FILTERS, testingQuery } from "../testing/testing-filters";
import { useTestingFilterControls } from "../testing/testing-filter-controls";
import { TestingQuickDialog } from "../testing/testing-quick-dialog";
import { TestingReviewSheet } from "../testing/testing-review-sheet";
import { TestingSummary, type CounterFilter } from "../testing/testing-summary";
import { useIsWindowsClient, WindowsTestingNotice } from "../testing/testing-platform";
import { TestingToolbar } from "../testing/testing-toolbar";
import { rememberScroll, useTestingTools } from "../testing/use-testing-tools";
import type { ToolRow } from "../testing/testing.model";
import { getToolStatusFilter, getToolStrategyFilter } from "@/constants/filters";
import { CardHeaderSection } from "@/components/layout/card-header-section";
import { CustomSelect } from "@/components/shared/common/custom-select";
import { DataTableWithPagination, type TableColumn } from "@/components/shared/common/data-table";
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
  const { data, content, isLoading, error, filters, pagination } = useAdminToolsState();
  const rows = content as ToolRow[];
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
    fetchList: (f, search, sort) => dispatch(fetchAdminToolsService(testingQuery(f, search, sort))),
    itemLabel: (t) => t.name,
    entityName: t("entities.toolTitle"),
  });
  const reload = page.reload;
  const openFullEdit = (t: ToolSummary) => {
    rememberScroll();
    router.push(ROUTES.DASHBOARD.TOOL_EDIT(t.slug));
  };
  const testing = useTestingTools({
    filters,
    search: filters.search,
    sort: page.sort,
    content: rows,
    totalPages: pagination.totalPages,
    loading: isLoading,
    reload,
  });
  const { hidden, toggle } = useHiddenColumns();

  const base = toolsTableColumns({
    t,
    onEdit: openFullEdit,
    onDelete: setDeleting,
    onPreview: (t) => {
      rememberScroll();
      router.push(ROUTES.DASHBOARD.TOOL_PREVIEW(t.slug));
    },
  }) as TableColumn<ToolRow>[];
  const windows = useIsWindowsClient();
  const added = testingColumns({ t, windows, selected: testing.selected, onSelect: (id, on) => testing.select([id], on) });
  const actions = base[base.length - 1];
  const dataColumns = [...base.slice(0, -1), ...added.columns];
  const columns: TableColumn<ToolRow>[] = [
    added.select,
    ...dataColumns.filter((c) => c.key === "name" || !hidden.includes(c.key)),
    {
      ...actions,
      render: (row, index) => (
        <div className="flex items-center gap-2" onClick={(e) => e.stopPropagation()}>
          {actions.render?.(row, index)}
          <TestingRowMenu row={row} onAction={testing.onAction} />
        </div>
      ),
    },
  ];

  const testingFilterControls = useTestingFilterControls(filters, categories, (patch) => dispatch(toolsActions.setFilters(patch)));
  /** A counter or quick filter replaces the other testing status filters. */
  const applyCounter = (filter: CounterFilter) =>
    dispatch(toolsActions.setFilters({ ...TESTING_DEFAULT_FILTERS, subcategorySlug: filters.subcategorySlug, ...filter }));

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
              onValueChange={(v) => dispatch(toolsActions.setFilters({ categorySlug: v, subcategorySlug: "ALL" }))}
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
            {testingFilterControls}
          </>
        }
      />
      <TestingSummary
        stats={testing.stats}
        loading={testing.statsLoading}
        error={testing.statsError}
        quickFilter={filters.quickFilter}
        onFilter={applyCounter}
        onRetry={testing.refreshStats}
      />
      <WindowsTestingNotice windows={windows} />
      <TestingToolbar
        selectedCount={testing.selected.size}
        pageSelected={rows.length > 0 && rows.every((r) => testing.selected.has(r.toolId))}
        progress={testing.progress}
        onSelectPage={(on) =>
          testing.select(
            rows.map((r) => r.toolId),
            on,
          )
        }
        onClear={testing.clearSelection}
        onBulk={testing.onBulk}
        onRetestFailed={() => testing.runMatching("FAILED", "admin.testing.bulk.retestFailed")}
        onTestNever={() => testing.runMatching("NEVER_TESTED", "admin.testing.bulk.testNever")}
        onExport={testing.onExport}
        onImport={testing.onImport}
      >
        <ColumnPicker
          columns={dataColumns.filter((c) => c.key !== "name").map((c) => ({ key: c.key, label: c.label }))}
          hidden={hidden}
          onToggle={toggle}
        />
      </TestingToolbar>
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
        detailHide={["code", "categorySlug", "categoryIcon", "usable", "toolStatus", "version"]}
        totalElements={data?.totalElements}
        data={rows}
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
      <TestingReviewSheet
        toolId={testing.sheet?.id ?? null}
        initialTab={testing.sheet?.tab}
        onClose={testing.closeSheet}
        onSaved={testing.applyRow}
        onStep={testing.step}
      />
      <TestingQuickDialog request={testing.quick} onClose={testing.closeQuick} />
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
