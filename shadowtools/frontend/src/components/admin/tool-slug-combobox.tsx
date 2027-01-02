/* Tool picker for admin forms and filters: searches the public tool list on the server and loads further pages on scroll. */
"use client";

import { AppCombobox } from "@/components/custom/app-combobox";
import type { LoadRemoteOptions } from "@/components/custom/use-remote-options";
import { searchPublicTools } from "@/features/categories/services/public-category.service";

const loadTools: LoadRemoteOptions = async (query, page, size) => {
  const r = await searchPublicTools({ search: query, pageNo: page + 1, pageSize: size });
  return {
    options: r.content.map((t) => ({ value: t.slug, label: t.name, description: t.slug })),
    hasMore: r.pageNo < r.totalPages,
  };
};

export function ToolSlugCombobox({
  value,
  onValueChange,
  placeholder,
  searchPlaceholder,
  clearLabel,
  id,
  variant = "field",
  className,
  valueLabel,
}: {
  value: string;
  onValueChange: (slug: string) => void;
  placeholder: string;
  searchPlaceholder: string;
  /** Adds a "clear" row that sets the value to "" (e.g. "All tools"). */
  clearLabel?: string;
  id?: string;
  variant?: "pill" | "field";
  className?: string;
  /** Display name of the current value when the list has not loaded it (e.g. the tool of the record being edited). */
  valueLabel?: string;
}) {
  return (
    <AppCombobox
      id={id}
      variant={variant}
      className={className}
      loadOptions={loadTools}
      value={value}
      onValueChange={onValueChange}
      placeholder={placeholder}
      searchPlaceholder={searchPlaceholder}
      clearLabel={clearLabel}
      valueLabel={valueLabel}
      aria-label={placeholder}
    />
  );
}
