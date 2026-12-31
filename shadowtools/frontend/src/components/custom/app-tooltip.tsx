/** Tooltip: wrap any element to show a hint on hover and focus. */
import * as React from "react";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";

export interface AppTooltipProps {
  /** Hint text or node. */
  content: React.ReactNode;
  /** The element that triggers the tooltip. */
  children: React.ReactElement;
  side?: "top" | "right" | "bottom" | "left";
  /** Show nothing when false (e.g. only hint a truncated label). */
  enabled?: boolean;
}

/* One-line tooltip with its own provider. */
export function AppTooltip({ content, children, side = "top", enabled = true }: AppTooltipProps) {
  if (!enabled) return children;
  return (
    <TooltipProvider>
      <Tooltip>
        <TooltipTrigger asChild>{children}</TooltipTrigger>
        <TooltipContent side={side}>{content}</TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}

export {
  Tooltip as AppTooltipRoot,
  TooltipTrigger as AppTooltipTrigger,
  TooltipContent as AppTooltipContent,
  TooltipProvider as AppTooltipProvider,
};
