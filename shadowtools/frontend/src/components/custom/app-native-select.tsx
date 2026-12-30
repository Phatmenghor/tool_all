/** Native browser <select> for compact toolbars (page size, rows) where the themed dropdown is too heavy. */
import * as React from "react";
import { cn } from "@/lib/utils";

interface AppNativeSelectOption {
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
    className={cn("ui-field h-[var(--control-md)] rounded-xl px-2 text-xs coarse:min-h-[var(--touch-target)]", className)}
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
