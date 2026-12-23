"use client";

/* Breadcrumb trail (links, current page last). The nav label comes from the caller or the current language. */
import { ChevronRight } from "lucide-react";
import { AppLink } from "@/components/custom/app-link";
import { AppIcon } from "@/components/custom/app-icon";
import { useOptionalI18n } from "@/context/i18n-provider";

/** Breadcrumb nav; `label` overrides the translated accessible name of the nav landmark. */
export function Breadcrumbs({ items, label }: { items: { name: string; href?: string }[]; label?: string }) {
  const { t } = useOptionalI18n();
  return (
    <nav aria-label={label ?? t("adminNav.breadcrumb")} className="text-sm text-muted-foreground">
      <ol className="flex flex-wrap items-center gap-1">
        {items.map((it, i) => (
          <li key={it.name} className="flex items-center gap-1">
            {it.href && i < items.length - 1 ? (
              <AppLink href={it.href} variant="muted">
                {it.name}
              </AppLink>
            ) : (
              <span
                aria-current={i === items.length - 1 ? "page" : undefined}
                className={i === items.length - 1 ? "font-medium text-foreground" : ""}
              >
                {it.name}
              </span>
            )}
            {i < items.length - 1 && <AppIcon icon={ChevronRight} size="xs" />}
          </li>
        ))}
      </ol>
    </nav>
  );
}
