/* Localized category names by slug, for figures that only carry the slug. */
"use client";

import { useEffect, useState } from "react";
import { useOptionalI18n } from "@/context/i18n-provider";
import { fetchPublicCategories } from "@/features/categories/services/public-category.service";

export function useCategoryNames(): (slug: string) => string {
  const { locale } = useOptionalI18n();
  const [names, setNames] = useState<Record<string, string>>({});
  useEffect(() => {
    let live = true;
    // every level: a tool may sit in a category, a subcategory or a group
    fetchPublicCategories({}, locale)
      .then((list) => live && setNames(Object.fromEntries(list.map((c) => [c.slug, c.name]))))
      .catch(() => undefined); // the slug is shown instead
    return () => {
      live = false;
    };
  }, [locale]);
  return (slug) => names[slug] ?? slug;
}
