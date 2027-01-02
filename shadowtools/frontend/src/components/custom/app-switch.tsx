/** On/off switch (role="switch") for settings that apply immediately. */
import * as React from "react";
import { cn } from "@/lib/utils";

export interface AppSwitchProps extends Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, "onChange"> {
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  /** Optional decorative icon shown inside the thumb when on / off. */
  checkedIcon?: React.ReactNode;
  uncheckedIcon?: React.ReactNode;
}

/* Accessible toggle switch; pass aria-label or wrap it in a label. */
export const AppSwitch = React.forwardRef<HTMLButtonElement, AppSwitchProps>(
  ({ checked, onCheckedChange, checkedIcon, uncheckedIcon, className, disabled, ...props }, ref) => (
    <button
      ref={ref}
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      onClick={() => onCheckedChange(!checked)}
      className={cn(
        "relative inline-flex h-7 w-12 shrink-0 items-center justify-center rounded-full before:absolute before:h-7 before:w-12 before:rounded-full before:transition-colors disabled:cursor-not-allowed disabled:opacity-50",
        checked ? "before:bg-primary" : "before:bg-input",
        className,
      )}
      {...props}
    >
      <span
        className={cn(
          "ease-[cubic-bezier(0.32,0.72,0,1)] relative flex h-6 w-6 items-center justify-center rounded-full text-primary shadow-md transition-transform duration-200",
          checked ? "translate-x-2.5 bg-primary-foreground" : "-translate-x-2.5 bg-primary-foreground",
        )}
      >
        {checked ? checkedIcon : uncheckedIcon}
      </span>
    </button>
  ),
);
AppSwitch.displayName = "AppSwitch";
