/* Tools of a subcategory as group sections with counts, plus the sticky group index that keeps 100+ tools navigable. */
"use client";

import { ArrowUp } from "lucide-react";
import { AppBadge } from "@/components/custom/app-badge";
import { AppLinkButton } from "@/components/custom/app-link-button";
import { AppToggleButton } from "@/components/custom/app-toggle-button";
import { ToolGrid } from "@/components/site/tool-grid";
import { useOptionalI18n } from "@/context/i18n-provider";
import { cn } from "@/lib/utils";
import { useActiveSection } from "@/features/categories/hooks/use-active-section";
import type { ToolSummary } from "@/features/categories";

export interface ToolSection {
  key: string;
  name: string;
  /** Tools of the whole group (before search / filters), for the "x of y" count. */
  total: number;
  tools: ToolSummary[];
}

const anchor = (key: string) => `group-${key}`;

/** Sticky strip of group chips with counts; picking one scrolls to its section. */
export function GroupIndex({ sections, className }: { sections: readonly ToolSection[]; className?: string }) {
  const { t } = useOptionalI18n();
  const active = useActiveSection(sections.map((s) => anchor(s.key)));
  const jump = (key: string) => document.getElementById(anchor(key))?.scrollIntoView({ behavior: "smooth", block: "start" });
  return (
    <div
      role="group"
      aria-label={t("category.groupIndex")}
      data-testid="group-index"
      className={cn(
        "scrollbar-hide sticky top-14 z-30 -mx-3 flex items-center gap-2 overflow-x-auto border-b border-border/60 bg-background/90 px-3 py-2 backdrop-blur sm:mx-0 sm:rounded-xl sm:border",
        className,
      )}
    >
      {sections.map((s) => (
        <AppToggleButton
          key={s.key}
          look="pill"
          active={active === anchor(s.key)}
          onClick={() => jump(s.key)}
          data-testid={`group-chip-${s.key}`}
          className="shrink-0"
        >
          {s.name}
          <AppBadge soft className="ml-1.5 px-1.5 text-[11px] tabular-nums">
            {s.tools.length}
          </AppBadge>
        </AppToggleButton>
      ))}
    </div>
  );
}

/** One heading plus grid per group; empty groups are hidden while a search or filter is on. */
export function ToolSections({ sections, hideEmpty }: { sections: readonly ToolSection[]; hideEmpty: boolean }) {
  const { t } = useOptionalI18n();
  const shown = hideEmpty ? sections.filter((s) => s.tools.length > 0) : sections;
  return (
    <div className="space-y-10">
      {shown.map((s) => (
        <section key={s.key} id={anchor(s.key)} aria-labelledby={`${anchor(s.key)}-title`} className="scroll-mt-32 space-y-4">
          <div className="flex items-center justify-between gap-3">
            <h2 id={`${anchor(s.key)}-title`} className="flex items-center gap-2 text-xl font-medium tracking-tight">
              {s.name}
              <AppBadge soft className="tabular-nums">
                {s.tools.length === s.total ? s.total : t("category.countOf", { shown: s.tools.length, total: s.total })}
              </AppBadge>
            </h2>
            <AppLinkButton
              onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
              className="inline-flex items-center gap-1 text-xs"
            >
              <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
              {t("category.backToTop")}
            </AppLinkButton>
          </div>
          <ToolGrid tools={s.tools} emptyTitle={t("category.noToolsFound")} />
        </section>
      ))}
    </div>
  );
}
