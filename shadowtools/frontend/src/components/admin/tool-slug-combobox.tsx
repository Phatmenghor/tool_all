/* Tool picker for admin forms and filters: searches the public tool list on the server as you type (nothing is filtered in the browser). */
"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AppCombobox, type ComboboxOption } from "@/components/custom/app-combobox";
import { axiosClient } from "@/utils/axios";

type ToolHit = { slug: string; name: string; catalogName?: string };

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
  const [hits, setHits] = useState<ToolHit[]>([]);
  const [loading, setLoading] = useState(false);
  const [known, setKnown] = useState<Record<string, ToolHit>>({});
  const request = useRef(0);

  const search = useCallback(async (query: string) => {
    const mine = ++request.current;
    setLoading(true);
    try {
      const res = await axiosClient.post<{ data: { content: ToolHit[] } }>("/api/v1/public/tools/all", {
        search: query.trim(),
        pageNo: 1,
        pageSize: 20,
      });
      if (mine !== request.current) return;
      const content = res.data.data?.content ?? [];
      setHits(content);
      setKnown((k) => ({ ...k, ...Object.fromEntries(content.map((h) => [h.slug, h])) }));
    } catch {
      if (mine === request.current) setHits([]);
    } finally {
      if (mine === request.current) setLoading(false);
    }
  }, []);

  // first page of tools, so the list is not empty before anything is typed
  useEffect(() => {
    let live = true;
    axiosClient
      .post<{ data: { content: ToolHit[] } }>("/api/v1/public/tools/all", { search: "", pageNo: 1, pageSize: 20 })
      .then((res) => {
        if (!live || request.current) return; // a typed search already answered
        const content = res.data.data?.content ?? [];
        setHits(content);
        setKnown((k) => ({ ...k, ...Object.fromEntries(content.map((h) => [h.slug, h])) }));
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, []);

  const options = useMemo<ComboboxOption[]>(() => {
    const list = hits.map((h) => ({ value: h.slug, label: h.name, description: h.slug, searchText: `${h.name} ${h.slug}` }));
    // keep the chosen tool selectable even when the current search no longer lists it
    if (value && !list.some((o) => o.value === value))
      list.unshift({ value, label: known[value]?.name ?? valueLabel ?? value, description: value, searchText: value });
    return list;
  }, [hits, value, known, valueLabel]);

  return (
    <AppCombobox
      id={id}
      variant={variant}
      className={className}
      options={options}
      value={value}
      onValueChange={onValueChange}
      placeholder={placeholder}
      searchPlaceholder={searchPlaceholder}
      onSearchChange={search}
      loading={loading}
      clearLabel={clearLabel}
      aria-label={placeholder}
    />
  );
}
