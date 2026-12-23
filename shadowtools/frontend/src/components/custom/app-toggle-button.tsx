/** Selectable chip / tab / radio button with the right ARIA state for its role. */
import * as React from "react";
import { cn } from "@/lib/utils";
import { AppButton, type AppButtonProps } from "./app-button";

export interface AppToggleButtonProps extends Omit<AppButtonProps, "bare" | "variant" | "size"> {
  /** Selected / pressed state. */
  active: boolean;
  /** "button" = toggle (aria-pressed), "tab" = aria-selected, "radio" = aria-checked. */
  role?: "button" | "tab" | "radio";
  /** "pill" gives the rounded filled-chip look; "plain" adds no styling beyond className. */
  look?: "pill" | "plain";
  activeClassName?: string;
  inactiveClassName?: string;
}

const PILL = "rounded-full px-3 py-1 text-xs font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring/60";
const PILL_ACTIVE = "shadow-xs bg-primary text-primary-foreground";
const PILL_INACTIVE = "bg-card text-muted-foreground ring-1 ring-border/70 hover:text-foreground";

/* One selectable option: use inside a tablist, radiogroup or chip row. */
export const AppToggleButton = React.forwardRef<HTMLButtonElement, AppToggleButtonProps>(
  ({ active, role = "button", look = "plain", className, activeClassName, inactiveClassName, ...props }, ref) => {
    const aria = role === "tab" ? { "aria-selected": active } : role === "radio" ? { "aria-checked": active } : { "aria-pressed": active };
    return (
      <AppButton
        ref={ref}
        bare
        role={role === "button" ? undefined : role}
        {...aria}
        className={cn(
          look === "pill" && PILL,
          look === "pill" && (active ? PILL_ACTIVE : PILL_INACTIVE),
          className,
          active ? activeClassName : inactiveClassName,
        )}
        {...props}
      />
    );
  },
);
AppToggleButton.displayName = "AppToggleButton";
