/* Public catalogs from the API, optionally searched on the server. Used by the navbar menu and the catalog combobox. */
"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useI18n } from "@/context/i18n-provider";
import { fetchPublicCatalogs } from "@/features/catalogs/services/public-catalog.service";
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
        const list = await fetchPublicCatalogs(locale, query);
        if (id === request.current) setCatalogs(list);
      } catch {
        if (id === request.current) setCatalogs([]);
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

  return { catalogs, loading, search };
}
