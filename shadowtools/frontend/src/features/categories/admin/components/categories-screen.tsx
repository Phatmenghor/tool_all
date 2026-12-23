/* Admin categories screen: the three-level tree (category > subcategory > group) with create, edit, move, reorder, activate and delete. */
"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Plus } from "lucide-react";
import { CardHeaderSection } from "@/components/layout/card-header-section";
import { EmptyState } from "@/components/site/empty-state";
import { AppSkeleton } from "@/components/custom/app-skeleton";
import { showToast } from "@/components/shared/common/show-toast";
import { DeleteConfirmationModal } from "@/components/shared/modal/delete-confirmation-modal";
import { ROUTES } from "@/constants/app-routes/routes";
import { useOptionalI18n } from "@/context/i18n-provider";
import { getErrorMessage } from "@/lib/errors";
import { filterTree } from "@/lib/category-path";
import { useAppDispatch, useAppSelector } from "@/redux/store";
import { createCategory, deleteCategory, moveCategory, reorderCategories, updateCategory } from "../services/categories-admin.service";
import { fetchAdminCategoryTreeService } from "../store/thunks/admin-thunks";
import { siblingsOf } from "../store/models/tree";
import { CategoryFormModal } from "./category-form-modal";
import { CategoryMoveModal } from "./category-move-modal";
import { CategoryTreeAdmin } from "./category-tree-admin";
import type { CategoryNode } from "@/features/categories";
import type { CategoryPayload } from "../store/models/category-payload";

interface FormTarget {
  node: CategoryNode | null;
  parent: CategoryNode | null;
}

/** Admin categories page. */
export function CategoriesScreen() {
  const { t } = useOptionalI18n();
  const dispatch = useAppDispatch();
  const tree = useAppSelector((s) => s.admin.tree);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [search, setSearch] = useState("");
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const [form, setForm] = useState<FormTarget | null>(null);
  const [moving, setMoving] = useState<CategoryNode | null>(null);
  const [deleting, setDeleting] = useState<CategoryNode | null>(null);
  const [busyId, setBusyId] = useState("");

  const reload = useCallback(async () => {
    try {
      const next = await dispatch(fetchAdminCategoryTreeService()).unwrap();
      setFailed(false);
      return next;
    } catch {
      setFailed(true);
      return [];
    } finally {
      setLoading(false);
    }
  }, [dispatch]);

  useEffect(() => {
    void reload().then((next) => setExpanded((prev) => (prev.size ? prev : new Set(next.map((c) => c.id)))));
  }, [reload]);

  /** Runs one admin call, then reloads the tree; failures become one toast. */
  const act = async (id: string, call: () => Promise<unknown>, ok?: string) => {
    setBusyId(id);
    try {
      await call();
      if (ok) showToast.success(ok);
      await reload();
    } catch (e) {
      showToast.error(getErrorMessage(e, t("admin.categories.saveFailed")));
    } finally {
      setBusyId("");
    }
  };

  const shown = useMemo(() => filterTree(tree, search), [tree, search]);
  const expandedView = search.trim()
    ? new Set(
        tree.flatMap(function walk(n: CategoryNode): string[] {
          return [n.id, ...n.children.flatMap(walk)];
        }),
      )
    : expanded;

  const toggle = (id: string) =>
    setExpanded((prev) => {
      const next = new Set(prev);
      if (!next.delete(id)) next.add(id);
      return next;
    });

  const reorder = (node: CategoryNode, direction: -1 | 1) => {
    const siblings = siblingsOf(tree, node.id);
    const at = siblings.findIndex((s) => s.id === node.id);
    const to = at + direction;
    if (at < 0 || to < 0 || to >= siblings.length) return;
    const ids = siblings.map((s) => s.id);
    [ids[at], ids[to]] = [ids[to], ids[at]];
    void act(node.id, () => reorderCategories(ids, node.parentId));
  };

  const save = async (id: string | null, payload: CategoryPayload) => {
    if (id) await updateCategory(id, payload);
    else await createCategory(payload);
    await reload();
  };

  return (
    <div className="flex flex-1 flex-col gap-4 px-2">
      <CardHeaderSection
        breadcrumbs={[
          { label: t("admin.common.dashboard"), href: ROUTES.DASHBOARD.INDEX },
          { label: t("admin.categories.title"), href: "" },
        ]}
        title={t("admin.categories.title")}
        searchValue={search}
        searchPlaceholder={t("admin.categories.search")}
        onSearchChange={(e) => setSearch(e.target.value)}
        buttonText={t("admin.common.new")}
        buttonTooltip={t("admin.categories.create")}
        buttonIcon={<Plus className="h-3 w-3" />}
        openModal={() => setForm({ node: null, parent: null })}
      />

      {loading ? (
        <div className="space-y-2" aria-busy="true">
          {Array.from({ length: 6 }).map((_, i) => (
            <AppSkeleton key={i} className="h-12 w-full rounded-xl" />
          ))}
        </div>
      ) : failed ? (
        <EmptyState variant="error" title={t("admin.categories.loadFailed")} onRetry={() => void reload()} />
      ) : shown.length === 0 ? (
        <EmptyState title={t("admin.categories.empty")} />
      ) : (
        <CategoryTreeAdmin
          tree={shown}
          expanded={expandedView}
          busyId={busyId}
          onToggle={toggle}
          onAdd={(parent) => {
            setExpanded((prev) => new Set(prev).add(parent.id));
            setForm({ node: null, parent });
          }}
          onEdit={(node) => setForm({ node, parent: null })}
          onMove={setMoving}
          onDelete={setDeleting}
          onReorder={reorder}
          onActive={(node, active) => void act(node.id, () => updateCategory(node.id, { status: active ? "ACTIVE" : "DISABLED" }))}
          onFeatured={(node) => void act(node.id, () => updateCategory(node.id, { featured: !node.featured }))}
        />
      )}

      <CategoryFormModal
        open={!!form}
        node={form?.node ?? null}
        parent={form?.parent ?? null}
        onClose={() => setForm(null)}
        onSave={save}
      />
      <CategoryMoveModal
        node={moving}
        tree={tree}
        onClose={() => setMoving(null)}
        onMove={async (node, parentId) => {
          await moveCategory(node.id, parentId);
          await reload();
        }}
      />
      <DeleteConfirmationModal
        isOpen={!!deleting}
        onClose={() => setDeleting(null)}
        title={t("admin.categories.deleteTitle")}
        description={t("admin.categories.deleteDescription")}
        itemName={deleting?.name}
        onDelete={async () => {
          const target = deleting;
          if (!target) return;
          try {
            await deleteCategory(target.id);
            showToast.success(t("admin.categories.deleted"));
            setDeleting(null);
            await reload();
          } catch (e) {
            showToast.error(getErrorMessage(e, t("admin.categories.deleteFailed")));
            setDeleting(null);
          }
        }}
      />
    </div>
  );
}
