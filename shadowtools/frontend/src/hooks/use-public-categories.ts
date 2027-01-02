/* Top-level categories from the API, optionally searched on the server. Used by the category comboboxes. */
"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useI18n } from "@/context/i18n-provider";
import { fetchPublicCategories } from "@/features/categories/services/public-category.service";
import type { CategorySummary } from "@/features/categories";
import { useOptionCache } from "@/hooks/use-option-cache";

export function usePublicCategories() {
  const { locale } = useI18n();
  // the key names the admin categories, so editing a category drops it
  const cache = useOptionCache<CategorySummary[]>("/api/v1/admin/categories/public-options");
  const [categories, setCategories] = useState<CategorySummary[]>(() => cache.read(locale) ?? []);
  const [loading, setLoading] = useState(() => !cache.read(locale));
  const request = useRef(0);

  const search = useCallback(
    async (query = "") => {
      const id = ++request.current;
      const cached = query ? undefined : cache.read(locale);
      if (cached) {
        setCategories(cached);
        setLoading(false);
        return;
      }
      setLoading(true);
      try {
        const list = await fetchPublicCategories({ level: 0, search: query || undefined }, locale);
        if (!query) cache.write(list, locale);
        if (id === request.current) setCategories(list);
      } catch {
        if (id === request.current) setCategories([]);
      } finally {
        if (id === request.current) setLoading(false);
      }
    },
    [cache, locale],
  );

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- intentional reset/sync when the inputs change (deriving it would change timing)
    search("");
  }, [search]);

  return { categories, loading, search };
}
