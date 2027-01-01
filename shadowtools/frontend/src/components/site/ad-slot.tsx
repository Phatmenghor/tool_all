"use client";

/* Ad slot: a labelled placeholder container for ads, shown only when ads are enabled in the site settings. */
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import { useOptionalI18n } from "@/context/i18n-provider";

/** Props of AdSlot. */
export interface AdSlotProps {
  enabled: boolean;
  slotId?: string | null;
  placement: "header" | "sidebar" | "inline";
  className?: string;
}

/**
 * Advertising-ready layout container. Renders only when ads are enabled in site settings, a slot ID is configured,
 * (the platform is free for everyone, so there is no per-visitor ad switch).
 */
export function AdSlot({ enabled, slotId, placement, className }: AdSlotProps) {
  const { t } = useOptionalI18n();
  const path = usePathname();
  if (
    (path?.startsWith("/free-api") || path === "/free-movie-api") &&
    (placement === "header" || ["/free-api/playground", "/free-api/my-keys", "/free-api/dashboard"].includes(path))
  )
    return null;
  const trimmed = slotId?.trim();
  if (!enabled || !trimmed) return null;

  const sizeClass =
    placement === "header" ? "min-h-[90px] w-full" : placement === "sidebar" ? "min-h-[250px] w-full" : "min-h-[100px] w-full";

  return (
    <aside
      aria-label={t("site.sponsored")}
      data-ad-placement={placement}
      data-ad-slot={trimmed}
      className={cn(
        "flex items-center justify-center rounded-xl border border-dashed bg-muted/20 px-4 py-3 text-center text-xs text-muted-foreground",
        sizeClass,
        className,
      )}
    >
      <span>
        {t("site.advertisement")} · {trimmed}
      </span>
    </aside>
  );
}
