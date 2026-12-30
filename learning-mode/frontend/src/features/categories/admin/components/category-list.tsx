/* One Users-style table: the categories, the children of `parent`, or every subcategory. Writes patch the loaded rows. */
"use client";

import { useCallback, useEffect, useMemo } from "react";
import { Plus } from "lucide-react";
import { CardHeaderSection } from "@/components/layout/card-header-section";
import { DataTableWithPagination } from "@/components/shared/common/data-table";
import { CustomSelect } from "@/components/shared/common/custom-select";
import { DeleteConfirmationModal } from "@/components/shared/modal/delete-confirmation-modal";
import { Breadcrumbs } from "@/components/site/breadcrumbs";
import { categoriesTableColumns } from "@/components/tables/categories-table";
import { ROUTES } from "@/constants/app-routes/routes";
import { useOptionalI18n } from "@/context/i18n-provider";
import type { CategorySummary } from "@/features/categories";
import { useDeleteConfirm } from "@/features/common/hooks/use-delete-confirm";
import { useServerList } from "@/hooks/use-server-list";
import { useAppDispatch, useAppSelector } from "@/redux/store";
import { CATEGORIES_LIST_ENDPOINT, createCategory, deleteCategory, updateCategory } from "../services/categories-admin.service";
import type { CategoryPayload } from "../store/models/category-payload";
import { fetchAdminCategoryTreeService } from "../store/thunks/admin-thunks";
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
const PARENT_FILTER = { parentId: "ALL" };

interface Props {
  parent?: CategorySummary;
  grand?: CategorySummary | null;
  /** Every subcategory, with a parent column and filter. */
  allSubcategories?: boolean;
}

export function CategoryList({ parent, grand, allSubcategories = false }: Props) {
  const { t } = useOptionalI18n();
  const dispatch = useAppDispatch();
  const tree = useAppSelector((s) => s.admin.tree);
  const parentId = parent?.id;
  const level = parent ? parent.level + 1 : allSubcategories ? 1 : 0;

  // the parent column, filter and form select need the category names
  useEffect(() => {
    if (allSubcategories) void dispatch(fetchAdminCategoryTreeService());
  }, [allSubcategories, dispatch]);

  const mapParams = useCallback(
    (p: Record<string, unknown>) => ({
      ...p,
      ...(!p.sortBy && { sortBy: "createdAt", sortDirection: "DESC" }),
      ...(parentId ? { parentId } : { level: allSubcategories ? 1 : 0 }),
    }),
    [parentId, allSubcategories],
  );
  const list = useServerList<CategorySummary, Record<string, string>>({
    endpoint: CATEGORIES_LIST_ENDPOINT,
    listId: `categories:${parentId ?? (allSubcategories ? "subcategories" : "top")}`,
    filters: allSubcategories ? PARENT_FILTER : undefined,
    mapParams,
  });
  const parentFilter = list.filters.parentId ?? "ALL";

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

  const creating = list.ui.action === "create";
  const save = async (id: string | null, payload: CategoryPayload) => {
    if (id) return list.updateItem(full(await updateCategory(id, payload)));
    const row = full(await createCategory(payload));
    // a subcategory of another category does not belong in a filtered list
    if (parentFilter === "ALL" || row.parentId === parentFilter) list.addItem(row);
  };

  const tableTitle = t(level === 0 ? "admin.categories.title" : level === 1 ? "admin.categories.subcategories" : "admin.categories.groups");
  const title = parent ? parent.name : tableTitle;
  const newLabel = t(
    level === 0 ? "admin.categories.create" : level === 1 ? "admin.categories.addSubcategory" : "admin.categories.addGroup",
  );
  // a group has no children, so its own page offers nothing to create
  const canCreate = level <= 2;

  return (
    <div className="flex flex-1 flex-col gap-4 px-2">
      <CardHeaderSection
        back={!!parent}
        title={title}
        searchValue={list.search}
        searchPlaceholder={t("admin.categories.search")}
        onSearchChange={(e) => list.setSearch(e.target.value)}
        buttonText={canCreate ? t("admin.common.new") : undefined}
        buttonTooltip={newLabel}
        buttonIcon={<Plus className="h-3 w-3" />}
        openModal={() => list.openAction("create")}
        {...list.headerProps}
        customSelect={
          allSubcategories ? (
            <CustomSelect
              label={t("admin.categories.parent")}
              value={parentFilter}
              onValueChange={(v) => list.setFilter("parentId", v)}
              options={[{ value: "ALL", label: t("admin.common.allCategories") }, ...tree.map((c) => ({ value: c.id, label: c.name }))]}
            />
          ) : undefined
        }
      >
        {parent && (
          <Breadcrumbs
            items={[
              { name: t("admin.categories.title"), href: ROUTES.DASHBOARD.CATEGORIES },
              ...(grand ? [{ name: grand.name, href: ROUTES.DASHBOARD.CATEGORY(grand.id) }] : []),
              { name: parent.name },
            ]}
          />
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
        defaultParentId={parentFilter === "ALL" ? "" : parentFilter}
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
