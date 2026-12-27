/** On/off switch (role="switch") for settings that apply immediately. */
import * as React from "react";
import { cn } from "@/lib/utils";

export interface AppSwitchProps extends Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, "onChange"> {
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
}

/* Accessible toggle switch; pass aria-label or wrap it in a label. */
export const AppSwitch = React.forwardRef<HTMLButtonElement, AppSwitchProps>(
  ({ checked, onCheckedChange, className, disabled, ...props }, ref) => (
    <button
      ref={ref}
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      onClick={() => onCheckedChange(!checked)}
      className={cn(
        "relative inline-flex h-5 w-9 shrink-0 items-center justify-center rounded-full before:absolute before:h-5 before:w-9 before:rounded-full before:transition-colors disabled:cursor-not-allowed disabled:opacity-50",
        checked ? "before:bg-primary" : "before:bg-input",
        className,
      )}
      {...props}
    >
      <span
        className={cn(
          "relative block h-4 w-4 rounded-full transition-transform",
          checked ? "translate-x-2 bg-primary-foreground" : "-translate-x-2 bg-card",
        )}
      />
    </button>
  ),
);
AppSwitch.displayName = "AppSwitch";
