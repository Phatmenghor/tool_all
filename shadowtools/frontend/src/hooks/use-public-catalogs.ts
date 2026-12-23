/* Public catalogs from the API, optionally searched on the server. Used by the navbar menu and the catalog combobox. */
"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useI18n } from "@/context/i18n-provider";
import { axiosClient } from "@/utils/axios";
import type { CatalogSummary } from "@/features/catalogs";

export function usePublicCatalogs() {
  const { locale } = useI18n();
  const [catalogs, setCatalogs] = useState<CatalogSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const request = useRef(0);

  const search = useCallback(
    async (query = "") => {
      const id = ++request.current;
      setLoading(true);
      try {
        const res = await axiosClient.get<{ data: CatalogSummary[] }>("/api/v1/public/catalogs", {
          params: query ? { search: query, lang: locale } : { lang: locale },
        });
        if (id === request.current) setCatalogs(res.data.data ?? []);
      } catch {
        if (id === request.current) setCatalogs([]);
      } finally {
        if (id === request.current) setLoading(false);
      }
    },
    [locale],
  );

  useEffect(() => {
    search("");
  }, [search]);

  return { catalogs, loading, search };
}
