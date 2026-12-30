"use client";

/* Breadcrumb trail (links, current page last). The nav label comes from the caller or the current language. */
import { ChevronRight } from "lucide-react";
import { AppLink } from "@/components/custom/app-link";
import { AppIcon } from "@/components/custom/app-icon";
import { useOptionalI18n } from "@/context/i18n-provider";

/** Breadcrumb nav; `label` overrides the translated accessible name of the nav landmark. */
export function Breadcrumbs({
  items,
  label,
  allLinks,
}: {
  items: { name: string; href?: string }[];
  label?: string;
  /** The current page is not in the list, so the last item is a link too. */
  allLinks?: boolean;
}) {
  const { t } = useOptionalI18n();
  return (
    <nav aria-label={label ?? t("adminNav.breadcrumb")} className="text-sm text-muted-foreground">
      <ol className="flex min-w-0 items-center gap-1">
        {items.map((it, i) => (
          // A phone shows only the parent and the current page, so the trail stays on one or two short lines.
          <li key={`${i}-${it.name}`} className={`min-w-0 items-center gap-1 ${i < items.length - 2 ? "hidden sm:flex" : "flex"}`}>
            {it.href && (allLinks || i < items.length - 1) ? (
              <AppLink
                href={it.href}
                variant="muted"
                className="flex min-h-[var(--control-md)] min-w-0 items-center coarse:min-h-[var(--touch-target)] coarse:min-w-[var(--touch-target)]"
              >
                <span className="truncate leading-relaxed" title={it.name}>
                  {it.name}
                </span>
              </AppLink>
            ) : (
              <span
                aria-current={i === items.length - 1 ? "page" : undefined}
                title={it.name}
                className="min-w-0 truncate font-medium text-foreground"
              >
                <span className="truncate leading-relaxed" title={it.name}>
                  {it.name}
                </span>
              </span>
            )}
            {i < items.length - 1 && <AppIcon icon={ChevronRight} size="xs" className="shrink-0" />}
          </li>
        ))}
      </ol>
    </nav>
  );
}
