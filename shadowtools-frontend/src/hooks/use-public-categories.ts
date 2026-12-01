/* Public categories from the API, optionally searched on the server. Used by the navbar menu and the category combobox. */
"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { axiosClient } from "@/utils/axios";
import type { CategorySummary } from "@/types/catalog";

export function usePublicCategories() {
  const [categories, setCategories] = useState<CategorySummary[]>([]);
  const [loading, setLoading] = useState(false);
  const request = useRef(0);

  const search = useCallback(async (query = "") => {
    const id = ++request.current;
    setLoading(true);
    try {
      const res = await axiosClient.get<{ data: CategorySummary[] }>("/api/v1/public/categories", { params: query ? { search: query } : undefined });
      if (id === request.current) setCategories(res.data.data ?? []);
    } catch {
      if (id === request.current) setCategories([]);
    } finally {
      if (id === request.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    search("");
  }, [search]);

  return { categories, loading, search };
}
