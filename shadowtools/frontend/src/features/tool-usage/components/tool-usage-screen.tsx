/* Tool usage logs: one record per tool opening. Server-side search, filters, sort and paging; details and create / edit / delete of one record. */
"use client";

import { useMemo, useState } from "react";
import { Plus } from "lucide-react";
import { CardHeaderSection } from "@/components/layout/card-header-section";
import { AppInput, AppLabel as Label } from "@/components/custom";
import { CustomSelect } from "@/components/shared/common/custom-select";
import { DataTableWithPagination } from "@/components/shared/common/data-table";
import { showToast } from "@/components/shared/common/show-toast";
import { DeleteConfirmationModal } from "@/components/shared/modal/delete-confirmation-modal";
import { ToolUsageModal } from "@/components/admin/tool-usage-modal";
import { ToolSlugCombobox } from "@/components/admin/tool-slug-combobox";
import { TestBadge, toolUsageTableColumns } from "@/components/tables/tool-usage-table";
import { ROUTES } from "@/constants/app-routes/routes";
import { useOptionalI18n } from "@/context/i18n-provider";
import { usePublicCategories } from "@/hooks/use-public-categories";
import { useServerList } from "@/hooks/use-server-list";
import { getErrorMessage } from "@/lib/errors";
import { useAppDispatch } from "@/redux/store";
import type { DetailFields } from "@/components/shared/common/row-detail";
import { USAGE_SOURCES, type ToolUsageLogResponse } from "@/features/tool-usage/store/models/response/tool-usage-response";
import {
  createToolUsageService,
  deleteToolUsageService,
  updateToolUsageService,
} from "@/features/tool-usage/store/thunks/tool-usage-thunks";

type Filters = { tool: string; categorySlug: string; actor: string; source: string; test: string; from: string; to: string };
const DEFAULTS: Filters = { tool: "", categorySlug: "ALL", actor: "ALL", source: "ALL", test: "ALL", from: "", to: "" };
const ENDPOINT = "/api/v1/admin/tool-usage/all";

/** The list sends one picked tool as the API's `toolSlugs` array. */
const mapParams = (p: Record<string, unknown>) => {
  const { tool, ...rest } = p;
  return tool ? { ...rest, toolSlugs: [tool] } : rest;
};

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
  const { categories } = usePublicCategories();
  const list = useServerList<ToolUsageLogResponse, Filters>({ endpoint: ENDPOINT, filters: DEFAULTS, mapParams });
  const [deleting, setDeleting] = useState<ToolUsageLogResponse | null>(null);
  const viewId = list.ui.action === "view" ? (list.ui.id ?? null) : null;
  const editing = list.ui.action === "edit" ? (list.items.find((x) => x.id === list.ui.id) ?? null) : null;
  const modalOpen = list.ui.action === "create" || !!editing;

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
        categorySlug: t("admin.usage.detail.category"),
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
        buttonIcon={<Plus className="h-3 w-3" />}
        buttonText={t("admin.common.new")}
        buttonTooltip={t("admin.usage.new")}
        openModal={() => list.openAction("create")}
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
              label={t("admin.usage.filters.category")}
              options={selectOptions(
                t("admin.usage.filters.allCategories"),
                categories.map((c) => ({ value: c.slug, label: c.name })),
              )}
              value={list.filters.categorySlug}
              onValueChange={(v) => list.setFilter("categorySlug", v)}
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
            list.addItem(await dispatch(createToolUsageService(body)).unwrap());
          } catch (e) {
            throw getErrorMessage(e, t("admin.usage.form.saveFailed"));
          }
          showToast.success(t("admin.usage.form.created"));
        }}
        onUpdate={async (body) => {
          try {
            list.updateItem(await dispatch(updateToolUsageService(body)).unwrap());
          } catch (e) {
            throw getErrorMessage(e, t("admin.usage.form.saveFailed"));
          }
          showToast.success(t("admin.usage.form.updated"));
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
            list.removeItem(deleting!.id);
            showToast.success(t("admin.usage.delete.done"));
          } catch (e) {
            showToast.error(getErrorMessage(e, t("admin.usage.delete.failed")));
          } finally {
            setDeleting(null);
          }
        }}
      />
    </div>
  );
}
