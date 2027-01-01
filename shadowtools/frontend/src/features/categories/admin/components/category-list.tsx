/* One Users-style table: the categories, the subcategories of `parent`, or every subcategory. Writes patch the loaded rows. */
"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Plus } from "lucide-react";
import { CardHeaderSection } from "@/components/layout/card-header-section";
import { DataTableWithPagination } from "@/components/shared/common/data-table";
import { AppRemoteMultiSelect } from "@/components/custom";
import { useDetailLocale } from "@/components/shared/common/detail-locale-switch";
import { DeleteConfirmationModal } from "@/components/shared/modal/delete-confirmation-modal";
import { Breadcrumbs } from "@/components/site/breadcrumbs";
import { categoriesTableColumns } from "@/components/tables/categories-table";
import { ROUTES } from "@/constants/app-routes/routes";
import { useOptionalI18n } from "@/context/i18n-provider";
import { translator } from "@/i18n";
import type { CategorySummary } from "@/features/categories";
import { useDeleteConfirm } from "@/features/common/hooks/use-delete-confirm";
import { useServerList } from "@/hooks/use-server-list";
import { useAppSelector } from "@/redux/store";
import {
  CATEGORIES_LIST_ENDPOINT,
  createCategory,
  deleteCategory,
  fetchAdminCategory,
  fetchCategoryPage,
  updateCategory,
} from "../services/categories-admin.service";
import type { CategoryDetail, CategoryPayload } from "../store/models/category-payload";
import { useAdminCategoryTree } from "../hooks/use-admin-category-tree";
import { CategoryFormModal } from "./category-form-modal";

/** The server leaves empty fields out: name them, so a cleared value does not survive the row merge. */
const full = (row: CategorySummary): CategorySummary => ({
  parentId: null,
  parentSlug: null,
  icon: null,
  description: null,
  seoTitle: null,
  seoDescription: null,
  introContent: null,
  ...row,
});

// "featured" and "sortOrder" are no longer used: hidden in case a server still sends them
const DETAIL_HIDE = ["id", "parentId", "parentSlug", "level", "featured", "sortOrder"];
const PARENT_FILTER = { parentIds: "" };
/** Several parents travel in the filter as one comma-separated string. */
const splitIds = (v: string): string[] => v.split(",").filter(Boolean);

interface Props {
  parent?: CategorySummary;
  /** Every subcategory, with a parent column and filter. */
  allSubcategories?: boolean;
}

export function CategoryList({ parent, allSubcategories = false }: Props) {
  const { t } = useOptionalI18n();
  const tree = useAppSelector((s) => s.admin.tree);
  const parentId = parent?.id;
  const level = parent ? parent.level + 1 : allSubcategories ? 1 : 0;

  // the parent column, filter and form select need the category names
  useAdminCategoryTree(allSubcategories);

  const mapParams = useCallback(
    (p: Record<string, unknown>) => ({
      ...p,
      ...(!p.sortBy && { sortBy: "createdAt", sortDirection: "DESC" }),
      ...(parentId ? { parentId } : { level: allSubcategories ? 1 : 0 }),
      ...(typeof p.parentIds === "string" && { parentIds: splitIds(p.parentIds) }),
    }),
    [parentId, allSubcategories],
  );
  const list = useServerList<CategorySummary, Record<string, string>>({
    endpoint: CATEGORIES_LIST_ENDPOINT,
    listId: `categories:${parentId ?? (allSubcategories ? "subcategories" : "top")}`,
    filters: allSubcategories ? PARENT_FILTER : undefined,
    mapParams,
  });
  const parentIds = splitIds(list.filters.parentIds ?? "");
  const [detailLocale, localeSwitch] = useDetailLocale();
  const [detail, setDetail] = useState<CategoryDetail | null>(null);
  const viewId = list.ui.action === "view" ? (list.ui.id ?? null) : null;
  useEffect(() => {
    setDetail(null);
    if (!viewId) return;
    let live = true;
    fetchAdminCategory(viewId).then(
      (d) => live && setDetail(d),
      () => undefined,
    );
    return () => {
      live = false;
    };
  }, [viewId]);
  /** The open record with its texts in the language chosen in the dialog header. */
  const inLocale = useCallback(
    (c: CategorySummary): CategorySummary => {
      const tr = detail?.id === c.id ? detail.translations?.[detailLocale] : undefined;
      return tr
        ? {
            ...c,
            name: tr.name || c.name,
            description: tr.description,
            seoTitle: tr.seoTitle,
            seoDescription: tr.seoDescription,
            introContent: tr.introContent,
          }
        : c;
    },
    [detail, detailLocale],
  );

  // kept while the dialog is open: patching the row after a save must not reload the form
  const editing = useMemo(
    () => (list.ui.action === "edit" ? (list.items.find((c) => c.id === list.ui.id) ?? null) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the row is looked up when the dialog or the loading state changes; a patched row must not reload the form
    [list.ui.action, list.ui.id, list.loading],
  );

  const del = useDeleteConfirm<CategorySummary>({
    remove: (c) => deleteCategory(c.id),
    onDeleted: (c) => list.removeItem(c.id),
    successMessage: t("admin.categories.deleted"),
    failureMessage: t("admin.categories.deleteFailed"),
  });

  const columns = categoriesTableColumns({
    t,
    level,
    parentName: allSubcategories ? (c) => tree.find((x) => x.id === c.parentId)?.name ?? c.parentSlug ?? "---" : undefined,
    handlers: { edit: (c) => list.openAction("edit", c.id), remove: del.setDeleting },
  });

  // the detail dialog's own words follow its language switch, not the site language
  const dt = translator(detailLocale);
  const titleKey = level === 0 ? "admin.categories.title" : "admin.categories.subcategories";
  const detailView = {
    locale: detailLocale,
    title: dt("table.detailsOf", { title: dt(titleKey) }),
    labels: Object.fromEntries(
      categoriesTableColumns({ t: dt, level, handlers: { edit: () => undefined, remove: () => undefined } })
        .filter((c) => c.key !== "actions")
        .map((c) => [c.key, c.label]),
    ),
  };

  const creating = list.ui.action === "create";
  const save = async (id: string | null, payload: CategoryPayload) => {
    if (id) return list.updateItem(full(await updateCategory(id, payload)));
    const row = full(await createCategory(payload));
    // a subcategory of another category does not belong in a filtered list
    if (!parentIds.length || (row.parentId && parentIds.includes(row.parentId))) list.addItem(row);
  };

  const tableTitle = t(level === 0 ? "admin.categories.title" : "admin.categories.subcategories");
  const title = parent ? parent.name : tableTitle;
  const newLabel = t(level === 0 ? "admin.categories.create" : "admin.categories.addSubcategory");

  return (
    <div className="flex flex-1 flex-col gap-4 px-2">
      <CardHeaderSection
        back={!!parent}
        title={title}
        searchValue={list.search}
        searchPlaceholder={t("admin.categories.search")}
        onSearchChange={(e) => list.setSearch(e.target.value)}
        buttonText={t("admin.common.new")}
        buttonTooltip={newLabel}
        buttonIcon={<Plus className="h-3 w-3" />}
        openModal={() => list.openAction("create")}
        {...list.headerProps}
        customSelect={
          allSubcategories ? (
            <AppRemoteMultiSelect
              aria-label={t("admin.categories.parent")}
              placeholder={t("admin.common.allCategories")}
              value={parentIds}
              onChange={(v) => list.setFilter("parentIds", v.join(","))}
              initialLabels={Object.fromEntries(tree.map((c) => [c.id, c.name]))}
              loadOptions={async (query, page, size) => {
                const r = await fetchCategoryPage({ search: query, pageNo: page + 1, pageSize: size, level: 0 });
                return { options: r.content.map((c) => ({ value: c.id, label: c.name })), hasMore: r.pageNo < r.totalPages };
              }}
            />
          ) : undefined
        }
      >
        {parent && (
          <Breadcrumbs items={[{ name: t("admin.categories.title"), href: ROUTES.DASHBOARD.CATEGORIES }, { name: parent.name }]} />
        )}
      </CardHeaderSection>

      <DataTableWithPagination
        tableTitle={tableTitle}
        totalElements={list.totalElements}
        data={list.items}
        columns={columns}
        loading={list.loading}
        emptyMessage={t("admin.categories.empty")}
        getRowKey={(c) => c.id}
        currentPage={list.page}
        totalPages={list.totalPages}
        pageSize={list.pageSize}
        onPageSizeChange={list.setPageSize}
        onPageChange={list.setPage}
        detailHide={DETAIL_HIDE}
        detailItem={inLocale}
        detailHeaderActions={() => localeSwitch}
        detailView={detailView}
        viewKey={list.ui.action === "view" ? (list.ui.id ?? null) : null}
        onViewKeyChange={(k) => (k ? list.openAction("view", k) : list.closeAction())}
        onEditRow={(c) => list.openAction("edit", c.id)}
        {...list.sortProps}
      />

      <CategoryFormModal
        open={creating || !!editing}
        node={editing}
        parent={editing ? null : (parent ?? null)}
        parentOptions={allSubcategories ? tree : undefined}
        defaultParentId={parentIds.length === 1 ? parentIds[0] : ""}
        onClose={list.closeAction}
        onSave={save}
      />
      <DeleteConfirmationModal
        isOpen={!!del.deleting}
        onClose={() => del.setDeleting(null)}
        title={t("admin.categories.deleteTitle")}
        description={t("admin.categories.deleteDescription")}
        itemName={del.deleting?.name}
        onDelete={del.confirm}
      />
    </div>
  );
}
