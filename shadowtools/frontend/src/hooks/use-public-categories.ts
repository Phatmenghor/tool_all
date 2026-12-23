/* Top-level categories from the API, optionally searched on the server. Used by the category comboboxes. */
"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useI18n } from "@/context/i18n-provider";
import { fetchPublicCategories } from "@/features/categories/services/public-category.service";
import type { CategorySummary } from "@/features/categories";

export function usePublicCategories() {
  const { locale } = useI18n();
  const [categories, setCategories] = useState<CategorySummary[]>([]);
  const [loading, setLoading] = useState(true);
  const request = useRef(0);

  const search = useCallback(
    async (query = "") => {
      const id = ++request.current;
      setLoading(true);
      try {
        const list = await fetchPublicCategories({ level: 0, search: query || undefined }, locale);
        if (id === request.current) setCategories(list);
      } catch {
        if (id === request.current) setCategories([]);
      } finally {
        if (id === request.current) setLoading(false);
      }
    },
    [locale],
  );

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- intentional reset/sync when the inputs change (deriving it would change timing)
    search("");
  }, [search]);

  return { categories, loading, search };
}
