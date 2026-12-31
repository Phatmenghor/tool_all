/* The subcategories of one category. */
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
}

/** Loads the category named in the route, then lists its subcategories. */
export function CategoryChildrenScreen() {
  const { id } = useParams<{ id: string }>();
  const { t } = useOptionalI18n();
  const [loaded, setLoaded] = useState<Loaded | null>(null);

  const load = useCallback(async () => {
    try {
      const parent = await fetchAdminCategory(id);
      // a subcategory has no children of its own
      setLoaded({ id, parent: parent.level === 0 ? parent : null });
    } catch {
      setLoaded({ id, parent: null });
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
  return <CategoryList key={id} parent={loaded.parent} />;
}
