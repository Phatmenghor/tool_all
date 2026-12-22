import { fetchAllAdminCategories } from "@/features/categories";
import { fetchAllAdminMovieTypes } from "@/features/movie-types";
import { fetchAllAdminGroups } from "@/features/groups";
import type { Locale } from "@/i18n";

const loaders = {
  categories: fetchAllAdminCategories,
  "movie-types": fetchAllAdminMovieTypes,
  groups: fetchAllAdminGroups,
};

/** Loads every page of the requested classification for a locale. */
export function loadAllClassifications(kind: keyof typeof loaders, locale: Locale, signal: AbortSignal) {
  return loaders[kind](locale, signal);
}
