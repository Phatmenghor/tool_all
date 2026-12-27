/** Search box with a leading icon and an optional clear button. */
import * as React from "react";
import { cn } from "@/lib/utils";
import { Search, X } from "lucide-react";
import { AppIconButton } from "./app-icon-button";
import { AppInput, type AppInputProps } from "./app-input";

export interface AppSearchInputProps extends Omit<AppInputProps, "type" | "leftIcon" | "rightElement"> {
  /** When set, a clear button shows while the box has text. */
  onClear?: () => void;
  clearLabel?: string;
}

/* Themed search input (type="search") that keeps the icon and clear button aligned. */
export const AppSearchInput = React.forwardRef<HTMLInputElement, AppSearchInputProps>(
  ({ onClear, clearLabel = "Clear", value, className, ...props }, ref) => (
    <AppInput
      ref={ref}
      type="search"
      className={cn("border-slate-500 dark:border-slate-400", className)}
      value={value}
      leftIcon={<Search className="h-4 w-4 text-muted-foreground" aria-hidden="true" />}
      rightElement={
        onClear && value ? (
          <AppIconButton
            bare
            label={clearLabel}
            data-testid="search-clear"
            onClick={onClear}
            className="flex h-[var(--control-sm)] w-[var(--control-sm)] items-center justify-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground coarse:min-h-[var(--touch-target)] coarse:min-w-[var(--touch-target)]"
          >
            <X className="h-3.5 w-3.5" />
          </AppIconButton>
        ) : undefined
      }
      {...props}
    />
  ),
);
AppSearchInput.displayName = "AppSearchInput";
