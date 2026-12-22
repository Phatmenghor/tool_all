import type { Locale } from "@/i18n";

export interface BaseGetAllRequest {
  locale?: Locale;
  search?: string;
  pageNo?: number;
  pageSize?: number;
  sortBy?: string;
  sortDirection?: string;
}
