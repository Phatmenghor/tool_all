/* Selected tab of a tool page (Tool | Documentation | Examples), kept in the URL as ?tab=docs so it can be linked. */
"use client";

import { useCallback, useState } from "react";
import { useSearchParams } from "next/navigation";
import type { ToolTab } from "@/tools/docs/types";

const TABS: readonly ToolTab[] = ["tool", "docs", "examples"];

/** Reads a raw ?tab= value; anything unknown is the tool tab. */
export function parseToolTab(value: string | null | undefined): ToolTab {
  return TABS.find((t) => t === value) ?? "tool";
}

/** Current tab and a setter that updates the address bar without navigating. */
export function useToolTab(): [ToolTab, (tab: ToolTab) => void] {
  const params = useSearchParams();
  const [tab, setTab] = useState<ToolTab>(() => parseToolTab(params?.get("tab")));
  const select = useCallback((next: ToolTab) => {
    setTab(next);
    const url = new URL(window.location.href);
    if (next === "tool") url.searchParams.delete("tab");
    else url.searchParams.set("tab", next);
    window.history.replaceState(window.history.state, "", url);
  }, []);
  return [tab, select];
}
