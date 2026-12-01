"use client";

import { useAppSelector } from "@/redux/store";
import { selectPlanLimits } from "@/redux/features/account/store/selectors/account-selectors";
import { cn } from "@/lib/utils";

export interface AdSlotProps {
  enabled: boolean;
  slotId?: string | null;
  placement: "header" | "sidebar" | "inline";
  className?: string;
}

/**
 * Advertising-ready layout container. Renders only when ads are enabled in site settings, a slot ID is configured,
 * and the current visitor is on a plan that includes ads (paid ad-free tiers have limits.adsEnabled === false).
 */
export function AdSlot({ enabled, slotId, placement, className }: AdSlotProps) {
  const limits = useAppSelector(selectPlanLimits);
  const trimmed = slotId?.trim();
  if (!enabled || !trimmed) return null;
  if (limits && limits.adsEnabled === false) return null;

  const sizeClass =
    placement === "header"
      ? "min-h-[90px] w-full"
      : placement === "sidebar"
        ? "min-h-[250px] w-full"
        : "min-h-[100px] w-full";

  return (
    <aside
      aria-label="Sponsored placement"
      data-ad-placement={placement}
      data-ad-slot={trimmed}
      className={cn(
        "flex items-center justify-center rounded-xl border border-dashed bg-muted/20 px-4 py-3 text-center text-xs text-muted-foreground",
        sizeClass,
        className,
      )}
    >
      <span>Advertisement · {trimmed}</span>
    </aside>
  );
}
