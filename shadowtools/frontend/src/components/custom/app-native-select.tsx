/** Native browser <select> for compact toolbars (page size, rows) where the themed dropdown is too heavy. */
import * as React from "react";
import { cn } from "@/lib/utils";

export interface AppNativeSelectOption {
  value: string | number;
  label?: string;
}

export interface AppNativeSelectProps extends Omit<React.SelectHTMLAttributes<HTMLSelectElement>, "children"> {
  options: AppNativeSelectOption[];
}

/* Small native select with the app border and focus ring. */
export const AppNativeSelect = React.forwardRef<HTMLSelectElement, AppNativeSelectProps>(({ options, className, ...props }, ref) => (
  <select
    ref={ref}
    className={cn(
      "h-8 rounded-lg border border-border bg-background px-2 text-xs text-foreground outline-none focus:ring-2 focus:ring-ring",
      className,
    )}
    {...props}
  >
    {options.map((o) => (
      <option key={o.value} value={o.value}>
        {o.label ?? o.value}
      </option>
    ))}
  </select>
));
AppNativeSelect.displayName = "AppNativeSelect";
