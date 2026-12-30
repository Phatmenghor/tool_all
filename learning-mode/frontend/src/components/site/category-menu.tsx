/* Header "Categories" menu: categories on the left, the subcategories of the hovered one on the right. */
"use client";

import { useState } from "react";
import { ChevronDown } from "lucide-react";
import { AppLink } from "@/components/custom/app-link";
import { AppPopover, AppPopoverContent, AppPopoverTrigger, MENU_SURFACE } from "@/components/custom/app-popover";
import { AppSkeleton } from "@/components/custom/app-skeleton";
import { AppToggleButton } from "@/components/custom/app-toggle-button";
import { CategoryIconBadge } from "@/components/site/category-icon";
import { ROUTES } from "@/constants/app-routes/routes";
import { useOptionalI18n } from "@/context/i18n-provider";
import { useCategoryTree } from "@/features/categories/hooks/use-category-tree";
import { cn } from "@/lib/utils";

/** Desktop mega menu; it fetches the tree the first time it opens. */
export function CategoryMenu({ label, current: isCurrent }: { label: string; current?: boolean }) {
  const { t } = useOptionalI18n();
  const [open, setOpen] = useState(false);
  const [picked, setPicked] = useState("");
  const { tree, loading, failed } = useCategoryTree(open);
  const current = tree.find((c) => c.slug === picked) ?? tree[0];
  return (
    <AppPopover open={open} onOpenChange={setOpen}>
      <AppPopoverTrigger asChild>
        <AppToggleButton
          active={open}
          data-testid="category-menu"
          aria-haspopup="true"
          aria-current={isCurrent ? "location" : undefined}
          aria-expanded={open}
          className="inline-flex h-[var(--control-md)] items-center gap-1.5 rounded-nav-item px-3.5 text-sm font-medium text-secondary-foreground transition-colors hover:bg-muted hover:text-title aria-[current=location]:bg-selected aria-[current=location]:text-selected-foreground data-[state=open]:bg-muted coarse:min-h-[var(--touch-target)]"
        >
          {label}
          <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
        </AppToggleButton>
      </AppPopoverTrigger>
      <AppPopoverContent align="start" className={cn("w-[46rem] max-w-[92vw] overflow-hidden p-0", MENU_SURFACE)}>
        {loading ? (
          <div className="space-y-2 p-4">
            {Array.from({ length: 5 }).map((_, i) => (
              <AppSkeleton key={i} className="h-8 w-full rounded-lg" />
            ))}
          </div>
        ) : failed || tree.length === 0 ? (
          <p className="p-4 text-sm text-muted-foreground">{t("category.menuUnavailable")}</p>
        ) : (
          <div className="grid grid-cols-[14rem_1fr]">
            <ul className="max-h-96 space-y-0.5 overflow-y-auto border-r border-border/60 p-2">
              {tree.map((c) => (
                <li key={c.id}>
                  <AppLink
                    href={ROUTES.PUBLIC.CATEGORY(c.path)}
                    onClick={() => setOpen(false)}
                    onMouseEnter={() => setPicked(c.slug)}
                    onFocus={() => setPicked(c.slug)}
                    className={`flex min-h-[var(--control-md)] items-center gap-2 rounded-lg px-2 py-1 text-sm font-medium hover:bg-accent coarse:min-h-[var(--touch-target)] ${current?.slug === c.slug ? "bg-selected text-selected-foreground" : ""}`}
                  >
                    <CategoryIconBadge
                      name={c.icon}
                      path={c.path || c.slug}
                      className="grid size-8 shrink-0 place-items-center rounded-lg"
                      iconClassName="size-[1.125rem]"
                      compact
                    />
                    <span className="min-w-0 flex-1 break-words leading-snug">{c.name}</span>
                    <span className="text-xs tabular-nums text-muted-foreground">{c.implementedTools}</span>
                  </AppLink>
                </li>
              ))}
            </ul>
            {current && (
              <div className="max-h-96 overflow-y-auto p-3">
                <AppLink
                  href={ROUTES.PUBLIC.CATEGORY(current.path)}
                  onClick={() => setOpen(false)}
                  className="mb-2 flex h-[var(--control-md)] items-center text-sm font-medium text-link hover:underline coarse:min-h-[var(--touch-target)]"
                >
                  {t("category.allIn", { name: current.name })}
                </AppLink>
                <ul className="grid grid-cols-2 gap-1">
                  {current.children.map((s) => (
                    <li key={s.id}>
                      <AppLink
                        href={ROUTES.PUBLIC.CATEGORY(s.path)}
                        onClick={() => setOpen(false)}
                        className="flex min-h-[var(--control-md)] items-center justify-between gap-2 rounded-lg px-2 py-1 text-sm hover:bg-accent coarse:min-h-[var(--touch-target)]"
                      >
                        <span className="min-w-0 break-words leading-snug">{s.name}</span>
                        <span className="text-xs tabular-nums text-muted-foreground">{s.implementedTools}</span>
                      </AppLink>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}
        <div className="border-t border-border/60 p-2 text-right">
          <AppLink
            href={ROUTES.PUBLIC.CATEGORIES}
            onClick={() => setOpen(false)}
            className="inline-flex h-[var(--control-md)] items-center text-sm font-medium text-link hover:underline coarse:min-h-[var(--touch-target)]"
          >
            {t("common.viewAll")}
          </AppLink>
        </div>
      </AppPopoverContent>
    </AppPopover>
  );
}
