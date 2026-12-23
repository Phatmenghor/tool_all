/* Public category tree for client menus: loaded once per language and shared by every consumer. */
"use client";

import { useEffect, useState } from "react";
import { useOptionalI18n } from "@/context/i18n-provider";
import { fetchCategoryTree } from "../services/public-category.service";
import type { CategoryNode } from "@/features/categories";

const cache = new Map<string, Promise<CategoryNode[]>>();

/** Forgets the loaded trees (tests). */
export function resetCategoryTreeCache(): void {
  cache.clear();
}

/** Loads the tree when `enabled` turns true (e.g. a menu opens); `failed` lets the menu offer a retry via a re-open. */
export function useCategoryTree(enabled: boolean): { tree: CategoryNode[]; loading: boolean; failed: boolean } {
  const { locale } = useOptionalI18n();
  const [state, setState] = useState<{ locale: string; tree: CategoryNode[]; failed: boolean } | null>(null);
  useEffect(() => {
    if (!enabled) return;
    let live = true;
    let request = cache.get(locale);
    if (!request) {
      request = fetchCategoryTree(locale);
      cache.set(locale, request);
    }
    request
      .then((tree) => live && setState({ locale, tree, failed: false }))
      .catch(() => {
        cache.delete(locale);
        if (live) setState({ locale, tree: [], failed: true });
      });
    return () => {
      live = false;
    };
  }, [enabled, locale]);
  const ready = state?.locale === locale;
  return { tree: ready ? state.tree : [], loading: enabled && !ready, failed: ready && state.failed };
}
