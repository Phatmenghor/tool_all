/* Tool usage logs: one record per tool opening. Server-side search, filters, sort and paging; details, create / edit / delete, bulk delete by filter and CSV export. */
"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Download, Eye, Plus, Trash2, Users } from "lucide-react";
import { CardHeaderSection } from "@/components/layout/card-header-section";
import { AppButton } from "@/components/custom/app-button";
import { AppInput } from "@/components/custom";
import { CustomSelect } from "@/components/shared/common/custom-select";
import { DataTableWithPagination } from "@/components/shared/common/data-table";
import { showToast } from "@/components/shared/common/show-toast";
import { DeleteConfirmationModal } from "@/components/shared/modal/delete-confirmation-modal";
import { ToolUsageModal } from "@/components/admin/tool-usage-modal";
import { ToolSlugCombobox } from "@/components/admin/tool-slug-combobox";
import { TestBadge, toolUsageTableColumns } from "@/components/tables/tool-usage-table";
import { Label } from "@/components/ui/label";
import { ROUTES } from "@/constants/app-routes/routes";
import { useOptionalI18n } from "@/context/i18n-provider";
import { usePublicCatalogs } from "@/hooks/use-public-catalogs";
import { useServerList } from "@/hooks/use-server-list";
import { getErrorMessage } from "@/lib/errors";
import { useAppDispatch, useAppSelector } from "@/redux/store";
import type { DetailFields } from "@/components/shared/common/row-detail";
import { USAGE_SOURCES, type ToolUsageLogResponse } from "@/features/tool-usage/store/models/response/tool-usage-response";
import {
  createToolUsageService,
  deleteAllToolUsageService,
  deleteToolUsageService,
  exportToolUsage,
  fetchToolUsageStatsService,
  updateToolUsageService,
} from "@/features/tool-usage/store/thunks/tool-usage-thunks";

type Filters = { tool: string; catalogSlug: string; actor: string; source: string; test: string; from: string; to: string };
const DEFAULTS: Filters = { tool: "", catalogSlug: "ALL", actor: "ALL", source: "ALL", test: "ALL", from: "", to: "" };
const ENDPOINT = "/api/v1/admin/tool-usage/all";

/** The list sends one picked tool as the API's `toolSlugs` array. */
const mapParams = (p: Record<string, unknown>) => {
  const { tool, ...rest } = p;
  return tool ? { ...rest, toolSlugs: [tool] } : rest;
};

/** datetime-local value to the API's local date-time. */
const apiDate = (v: string, end = false) => (v ? (v.length === 16 ? `${v}:${end ? "59" : "00"}` : v) : undefined);

/** The filter part of the current list request, for export and bulk delete (search + filters, never paging or sort). */
function filterBody(params: Record<string, unknown>) {
  const { pageNo: _p, pageSize: _s, sortBy: _b, sortDirection: _d, ...filter } = params;
  const body: Record<string, unknown> = { ...filter };
  if (typeof body.from === "string") body.from = apiDate(body.from);
  if (typeof body.to === "string") body.to = apiDate(body.to, true);
  if (!body.search) delete body.search;
  return body;
}

function DateFilter({ id, label, value, onChange }: { id: string; label: string; value: string; onChange: (v: string) => void }) {
  return (
    <div className="w-full min-w-0 space-y-1">
      <Label htmlFor={id} className="text-xs font-medium text-muted-foreground">
        {label}
      </Label>
      <AppInput id={id} type="datetime-local" value={value} onChange={(e) => onChange(e.target.value)} className="h-10" />
    </div>
  );
}

/** The tool usage screen (rendered by its route). */
export function ToolUsageScreen() {
  const { t } = useOptionalI18n();
  const dispatch = useAppDispatch();
  const stats = useAppSelector((s) => s.toolUsage.stats);
  const { catalogs } = usePublicCatalogs();
  const list = useServerList<ToolUsageLogResponse, Filters>({ endpoint: ENDPOINT, filters: DEFAULTS, mapParams });
  const [deleting, setDeleting] = useState<ToolUsageLogResponse | null>(null);
  const [deletingAll, setDeletingAll] = useState(false);
  const [exporting, setExporting] = useState(false);
  const viewId = list.ui.action === "view" ? (list.ui.id ?? null) : null;
  const editing = list.ui.action === "edit" ? (list.items.find((x) => x.id === list.ui.id) ?? null) : null;
  const modalOpen = list.ui.action === "create" || !!editing;

  const refreshStats = useCallback(() => dispatch(fetchToolUsageStatsService({ includeTest: true, days: 7 })), [dispatch]);
  useEffect(() => {
    refreshStats();
  }, [refreshStats]);
  const afterChange = () => {
    list.reload();
    refreshStats();
  };

  const columns = useMemo(
    () => toolUsageTableColumns({ t, onEdit: (r) => list.openAction("edit", r.id), onDelete: setDeleting }),
    [t], // eslint-disable-line react-hooks/exhaustive-deps
  );

  const detailFields: DetailFields = useMemo(
    () => ({
      render: {
        test: (v) => (v ? <TestBadge label={t("admin.usage.badges.test")} /> : <span className="text-muted-foreground">-</span>),
        source: (v) => t(`admin.usage.sources.${String(v)}`),
        guest: (v) => (v ? t("admin.usage.badges.guest") : t("admin.usage.badges.registered")),
      },
      labels: {
        toolName: t("admin.usage.detail.tool"),
        toolSlug: t("admin.usage.detail.toolSlug"),
        catalogSlug: t("admin.usage.detail.catalog"),
        userEmail: t("admin.usage.detail.userEmail"),
        userName: t("admin.usage.detail.userName"),
        guestKey: t("admin.usage.detail.guestKey"),
        source: t("admin.usage.detail.source"),
        test: t("admin.usage.detail.test"),
        occurredAt: t("admin.usage.detail.occurredAt"),
      },
    }),
    [t],
  );

  const selectOptions = (all: string, items: { value: string; label: string }[]) => [{ value: "ALL", label: all }, ...items];

  const doExport = async () => {
    setExporting(true);
    try {
      const { blob, fileName } = await exportToolUsage({ ...filterBody(list.params), maxRows: 50000 });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      showToast.success(t("admin.usage.exported", { name: fileName }));
    } catch (e) {
      showToast.error(getErrorMessage(e, t("admin.usage.exportFailed")));
    } finally {
      setExporting(false);
    }
  };

  const testCount = stats?.testRecords ?? 0;

  return (
    <div className="flex flex-1 flex-col gap-4 px-2">
      <CardHeaderSection
        breadcrumbs={[
          { label: t("admin.common.dashboard"), href: ROUTES.DASHBOARD.INDEX },
          { label: t("admin.usage.breadcrumb"), href: "" },
        ]}
        title={t("admin.usage.title")}
        searchValue={list.search}
        searchPlaceholder={t("admin.usage.searchPlaceholder")}
        onSearchChange={(e) => list.setSearch(e.target.value)}
        {...list.headerProps}
        customAddNewButton={
          <div className="flex flex-wrap items-center gap-2">
            <AppButton
              variant="outline"
              className="h-10 gap-2 px-3 py-0"
              onClick={doExport}
              disabled={exporting}
              data-testid="usage-export"
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              {exporting ? t("admin.usage.exporting") : t("admin.usage.export")}
            </AppButton>
            <AppButton
              variant="outline"
              className="h-10 gap-2 px-3 py-0 text-destructive hover:text-destructive"
              onClick={() => setDeletingAll(true)}
              disabled={list.totalElements === 0}
              data-testid="usage-delete-all"
            >
              <Trash2 className="h-4 w-4" aria-hidden="true" />
              {t("admin.usage.deleteMatching")}
            </AppButton>
            <AppButton className="h-10 gap-2 px-4 py-0" onClick={() => list.openAction("create")} data-testid="new-button">
              <Plus className="h-4 w-4" aria-hidden="true" />
              {t("admin.usage.new")}
            </AppButton>
          </div>
        }
        customSelect={
          <>
            <div className="w-full min-w-0 space-y-1">
              <Label className="text-xs font-medium text-muted-foreground">{t("admin.usage.filters.tool")}</Label>
              <ToolSlugCombobox
                variant="field"
                value={list.filters.tool}
                onValueChange={(v) => list.setFilter("tool", v)}
                placeholder={t("admin.usage.filters.allTools")}
                searchPlaceholder={t("admin.usage.filters.tool")}
                clearLabel={t("admin.usage.filters.allTools")}
              />
            </div>
            <CustomSelect
              label={t("admin.usage.filters.catalog")}
              options={selectOptions(
                t("admin.usage.filters.allCatalogs"),
                catalogs.map((c) => ({ value: c.slug, label: c.name })),
              )}
              value={list.filters.catalogSlug}
              onValueChange={(v) => list.setFilter("catalogSlug", v)}
            />
            <CustomSelect
              label={t("admin.usage.filters.actor")}
              options={selectOptions(t("admin.usage.filters.allActors"), [
                { value: "REGISTERED", label: t("admin.usage.filters.registered") },
                { value: "GUEST", label: t("admin.usage.filters.guest") },
              ])}
              value={list.filters.actor}
              onValueChange={(v) => list.setFilter("actor", v)}
            />
            <CustomSelect
              label={t("admin.usage.filters.source")}
              options={selectOptions(
                t("admin.usage.filters.allSources"),
                USAGE_SOURCES.map((s) => ({ value: s, label: t(`admin.usage.sources.${s}`) })),
              )}
              value={list.filters.source}
              onValueChange={(v) => list.setFilter("source", v)}
            />
            <CustomSelect
              label={t("admin.usage.filters.test")}
              options={selectOptions(t("admin.usage.filters.allRecords"), [
                { value: "false", label: t("admin.usage.filters.realOnly") },
                { value: "true", label: t("admin.usage.filters.testOnly") },
              ])}
              value={list.filters.test}
              onValueChange={(v) => list.setFilter("test", v)}
            />
            <DateFilter
              id="usage-from"
              label={t("admin.usage.filters.from")}
              value={list.filters.from}
              onChange={(v) => list.setFilter("from", v)}
            />
            <DateFilter
              id="usage-to"
              label={t("admin.usage.filters.to")}
              value={list.filters.to}
              onChange={(v) => list.setFilter("to", v)}
            />
          </>
        }
      />
      <p className="flex flex-wrap items-center gap-x-4 gap-y-1 px-1 text-sm text-muted-foreground" data-testid="usage-summary">
        <span className="inline-flex items-center gap-1.5">
          <Eye className="h-4 w-4" aria-hidden="true" />
          {t("admin.usage.summary", { total: list.totalElements.toLocaleString() })}
        </span>
        {testCount > 0 && (
          <span className="inline-flex items-center gap-1.5">
            <Users className="h-4 w-4" aria-hidden="true" />
            {t("admin.usage.summaryTest", { test: testCount.toLocaleString() })}
          </span>
        )}
      </p>
      <DataTableWithPagination
        tableTitle={t("admin.usage.tableTitle")}
        detailHide={["id", "toolId", "userId", "guest"]}
        detailAudit={["createdAt", "updatedAt"]}
        detailFields={detailFields}
        totalElements={list.totalElements}
        data={list.items}
        columns={columns}
        loading={list.loading}
        emptyMessage={t("admin.usage.empty")}
        getRowKey={(r) => r.id}
        currentPage={list.page}
        totalPages={list.totalPages}
        pageSize={list.pageSize}
        onPageSizeChange={list.setPageSize}
        onPageChange={list.setPage}
        viewKey={viewId}
        onViewKeyChange={(k) => (k ? list.openAction("view", k) : list.closeAction())}
        onEditRow={(r) => list.openAction("edit", r.id)}
        {...list.sortProps}
      />
      <ToolUsageModal
        open={modalOpen}
        record={editing}
        onClose={list.closeAction}
        onCreate={async (body) => {
          try {
            await dispatch(createToolUsageService(body)).unwrap();
          } catch (e) {
            throw getErrorMessage(e, t("admin.usage.form.saveFailed"));
          }
          showToast.success(t("admin.usage.form.created"));
          afterChange();
        }}
        onUpdate={async (body) => {
          try {
            await dispatch(updateToolUsageService(body)).unwrap();
          } catch (e) {
            throw getErrorMessage(e, t("admin.usage.form.saveFailed"));
          }
          showToast.success(t("admin.usage.form.updated"));
          afterChange();
        }}
      />
      <DeleteConfirmationModal
        isOpen={!!deleting}
        onClose={() => setDeleting(null)}
        title={t("admin.usage.delete.title")}
        description={t("admin.usage.delete.description")}
        itemName={
          deleting ? `${deleting.toolName} · ${deleting.guest ? t("admin.usage.badges.guest") : (deleting.userEmail ?? "")}` : undefined
        }
        onDelete={async () => {
          try {
            await dispatch(deleteToolUsageService(deleting!.id)).unwrap();
            showToast.success(t("admin.usage.delete.done"));
            afterChange();
          } catch (e) {
            showToast.error(getErrorMessage(e, t("admin.usage.delete.failed")));
          } finally {
            setDeleting(null);
          }
        }}
      />
      <DeleteConfirmationModal
        isOpen={deletingAll}
        onClose={() => setDeletingAll(false)}
        variant="critical"
        requireConfirmation
        confirmationText={t("admin.usage.deleteAll.confirmText")}
        title={t("admin.usage.deleteAll.title")}
        description={t("admin.usage.deleteAll.description", { count: list.totalElements.toLocaleString() })}
        onDelete={async () => {
          try {
            const res = await dispatch(deleteAllToolUsageService({ ...filterBody(list.params), confirm: true })).unwrap();
            showToast.success(t("admin.usage.deleteAll.done", { count: res.deleted.toLocaleString() }));
            list.setPage(1);
            afterChange();
          } catch (e) {
            showToast.error(getErrorMessage(e, t("admin.usage.deleteAll.failed")));
          } finally {
            setDeletingAll(false);
          }
        }}
      />
    </div>
  );
}
