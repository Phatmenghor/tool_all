/* Tools of a subcategory as group sections with counts, plus the sticky group index that keeps 100+ tools navigable. */
"use client";

import { ArrowUp } from "lucide-react";
import { AppLinkButton } from "@/components/custom/app-link-button";
import { AppButton } from "@/components/custom/app-button";
import { ChipScroller } from "@/components/site/chip-scroller";
import { LAZY_CARDS } from "@/components/site/infinite-list";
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
      data-testid="group-index"
      className={cn(
        "sticky top-[var(--header-height)] z-30 -mx-3 border-b border-border/60 bg-background/90 px-3 py-1 backdrop-blur sm:mx-0 sm:rounded-xl sm:border",
        className,
      )}
    >
      <ChipScroller label={t("category.groupIndex")} selectedKey={sections.find((s) => anchor(s.key) === active)?.key}>
        {sections.map((s) => (
          <AppButton
            bare
            key={s.key}
            className="ui-chip"
            data-chip-key={s.key}
            aria-pressed={active === anchor(s.key)}
            onClick={() => jump(s.key)}
            data-testid={`group-chip-${s.key}`}
          >
            {s.name}
            <span className="tabular-nums opacity-80">{s.tools.length}</span>
          </AppButton>
        ))}
      </ChipScroller>
    </div>
  );
}

/** One heading plus grid per group; empty groups are hidden while a search or filter is on. */
export function ToolSections({ sections, hideEmpty }: { sections: readonly ToolSection[]; hideEmpty: boolean }) {
  const { t } = useOptionalI18n();
  const shown = hideEmpty ? sections.filter((s) => s.tools.length > 0) : sections;
  return (
    <div className="space-y-12 lg:space-y-14">
      {shown.map((s) => (
        <section key={s.key} id={anchor(s.key)} aria-labelledby={`${anchor(s.key)}-title`} className="scroll-mt-40 space-y-5">
          <div className="flex items-center justify-between gap-3">
            <h2 id={`${anchor(s.key)}-title`} className="title-section flex min-w-0 flex-wrap items-baseline gap-x-2 break-words">
              {s.name}
              <span className="text-sm font-normal tabular-nums text-muted-foreground">
                {s.tools.length === s.total ? s.total : t("category.countOf", { shown: s.tools.length, total: s.total })}
              </span>
            </h2>
            <AppLinkButton
              onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
              className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-end gap-1 text-sm"
            >
              <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
              {t("category.backToTop")}
            </AppLinkButton>
          </div>
          <ToolGrid tools={s.tools} className={LAZY_CARDS} emptyTitle={t("category.noToolsFound")} />
        </section>
      ))}
    </div>
  );
}
