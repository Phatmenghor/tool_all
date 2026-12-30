"use client";

/** Page for the admin/tools route. */
import { useEffect, useState } from "react";
import { useRouter } from "@/hooks/use-router";
import { Bot, CheckCheck } from "lucide-react";
import { toolsTableColumns } from "@/components/tables";
import { ActionButton } from "@/components/button/action-button";
import { AppButton } from "@/components/custom";
import { testingQuery } from "../testing/testing-filters";
import { TestingQuickDialog } from "../testing/testing-quick-dialog";
import { useIsWindowsClient, WindowsTestingNotice } from "../testing/testing-platform";
import {
  isManualDone,
  rememberScroll,
  TestingCell,
  testingChoice,
  testingChoiceFilters,
  useRestoreScroll,
  useTestingStatusActions,
  visibleFilters,
  type TestingChoice,
} from "../testing/testing-status";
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
    fetchList: (f, search, sort) => dispatch(fetchAdminToolsService(testingQuery(visibleFilters(f), search, sort))),
    itemLabel: (t) => t.name,
    entityName: t("entities.toolTitle"),
  });
  const reload = page.reload;
  const openFullEdit = (t: ToolSummary) => {
    rememberScroll();
    router.push(ROUTES.DASHBOARD.TOOL_EDIT(t.slug));
  };
  const testing = useTestingStatusActions();
  useRestoreScroll(isLoading, rows.length);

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
  const actions = base[base.length - 1];
  const columns: TableColumn<ToolRow>[] = [
    ...base.slice(0, -1),
    { key: "testing", label: t("admin.testing.done.column"), render: (row) => <TestingCell row={row} windows={windows} /> },
    {
      ...actions,
      render: (row, index) => (
        <div className="flex items-center gap-2" onClick={(e) => e.stopPropagation()}>
          {actions.render?.(row, index)}
          <ActionButton
            icon={<Bot className="h-4 w-4" />}
            tooltip={t("admin.testing.done.runAuto")}
            onClick={() => void testing.runAutoTest(row)}
          />
          <ActionButton
            icon={<CheckCheck className="h-4 w-4" />}
            tooltip={t("admin.testing.done.markManual")}
            disabled={isManualDone(row)}
            onClick={() => void testing.markManualDone(row)}
          />
        </div>
      ),
    },
  ];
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
              label={t("admin.testing.field.subcategory")}
              value={filters.subcategorySlug}
              onValueChange={(v) => dispatch(toolsActions.setFilters({ subcategorySlug: v }))}
              options={[{ value: "ALL", label: t("admin.testing.any") }, ...subcategories.map((s) => ({ value: s.slug, label: s.name }))]}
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
            <CustomSelect
              label={t("admin.testing.done.column")}
              value={testingChoice(filters)}
              onValueChange={(v) => dispatch(toolsActions.setFilters(testingChoiceFilters(v as TestingChoice)))}
              options={[
                { value: "ALL", label: t("admin.testing.any") },
                { value: "AUTO", label: t("admin.testing.done.auto") },
                { value: "MANUAL", label: t("admin.testing.done.manual") },
              ]}
            />
          </>
        }
      />
      <WindowsTestingNotice windows={windows} />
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
        detailHide={[
          "code",
          "categorySlug",
          "categoryIcon",
          "usable",
          "toolStatus",
          "version",
          "toolId",
          "automatedStatus",
          "manualStatus",
          "overallStatus",
          "retestRequired",
          "retestReason",
          "lastTestedAt",
          "testedBy",
          "issueType",
          "severity",
          "remarks",
          "priority",
        ]}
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
