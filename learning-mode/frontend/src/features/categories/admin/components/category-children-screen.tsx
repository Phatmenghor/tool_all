/* The children of one node: subcategories of a category, or groups of a subcategory. */
"use client";

import { useCallback, useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { AppSkeleton } from "@/components/custom/app-skeleton";
import { EmptyState } from "@/components/site/empty-state";
import { useOptionalI18n } from "@/context/i18n-provider";
import { fetchAdminCategory } from "../services/categories-admin.service";
import type { CategoryDetail } from "../store/models/category-payload";
import { CategoryList } from "./category-list";

interface Loaded {
  id: string;
  parent: CategoryDetail | null;
  /** The parent's own parent (only for a subcategory), for the trail. */
  grand: CategoryDetail | null;
}

/** Loads the node named in the route, then lists its children. */
export function CategoryChildrenScreen() {
  const { id } = useParams<{ id: string }>();
  const { t } = useOptionalI18n();
  const [loaded, setLoaded] = useState<Loaded | null>(null);

  const load = useCallback(async () => {
    try {
      const parent = await fetchAdminCategory(id);
      const grand = parent.parentId ? await fetchAdminCategory(parent.parentId) : null;
      setLoaded({ id, parent, grand });
    } catch {
      setLoaded({ id, parent: null, grand: null });
    }
  }, [id]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- load again when the route names another node
    void load();
  }, [load]);

  if (!loaded || loaded.id !== id) {
    return (
      <div className="space-y-4 px-2" aria-busy="true">
        <AppSkeleton className="h-24 w-full rounded-2xl" />
        <AppSkeleton className="h-72 w-full rounded-2xl" />
      </div>
    );
  }
  if (!loaded.parent) return <EmptyState variant="error" title={t("admin.categories.loadFailed")} onRetry={() => void load()} />;
  return <CategoryList key={id} parent={loaded.parent} grand={loaded.grand} />;
}
