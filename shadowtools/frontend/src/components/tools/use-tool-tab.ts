/* Sections of a tool page (Tool | Documentation | Examples) on one page, linked as ?tab=docs. */
"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import type { ToolTab } from "@/tools/docs/types";

export const TOOL_SECTIONS: readonly ToolTab[] = ["tool", "docs", "examples"];

export const sectionId = (section: ToolTab) => `tool-panel-${section}`;

/** Reads a raw ?tab= value; anything unknown is the tool section. */
export function parseToolTab(value: string | null | undefined): ToolTab {
  return TOOL_SECTIONS.find((t) => t === value) ?? "tool";
}

const scrollTo = (section: ToolTab) => document.getElementById(sectionId(section))?.scrollIntoView?.({ block: "start" });

/** The section being read, and a jump that scrolls there and keeps the address linkable. */
export function useToolSection(): [ToolTab, (section: ToolTab) => void] {
  const params = useSearchParams();
  const linked = useRef(parseToolTab(params?.get("tab")));
  const [active, setActive] = useState<ToolTab>(linked.current);

  useEffect(() => {
    // a link to a heading inside a section (#errors) is scrolled by the documentation itself
    if (linked.current === "tool" || window.location.hash) return;
    const frame = requestAnimationFrame(() => scrollTo(linked.current));
    return () => cancelAnimationFrame(frame);
  }, []);

  useEffect(() => {
    if (typeof IntersectionObserver === "undefined") return;
    // the section crossing a line a third of the way down the window is the one being read
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) if (entry.isIntersecting) setActive(parseToolTab((entry.target as HTMLElement).dataset.section));
      },
      { rootMargin: "-33% 0px -66% 0px" },
    );
    for (const section of TOOL_SECTIONS) {
      const element = document.getElementById(sectionId(section));
      if (element) observer.observe(element);
    }
    return () => observer.disconnect();
  }, []);

  const jump = useCallback((next: ToolTab) => {
    setActive(next);
    const url = new URL(window.location.href);
    if (next === "tool") url.searchParams.delete("tab");
    else url.searchParams.set("tab", next);
    url.hash = "";
    window.history.replaceState(window.history.state, "", url);
    scrollTo(next);
  }, []);
  return [active, jump];
}

/** True once the element comes near the window; at once where that cannot be watched. */
export function useNearView(ref: React.RefObject<HTMLElement | null>): boolean {
  const [near, setNear] = useState(false);
  useEffect(() => {
    if (near) return;
    if (typeof IntersectionObserver === "undefined" || !ref.current) {
      setNear(true);
      return;
    }
    const observer = new IntersectionObserver((entries) => entries.some((e) => e.isIntersecting) && setNear(true), {
      rootMargin: "400px 0px",
    });
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, [near, ref]);
  return near;
}
