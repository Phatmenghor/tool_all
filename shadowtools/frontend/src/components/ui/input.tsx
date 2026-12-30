/** Input component (ui area). */
import * as React from "react";

import { cn } from "@/lib/utils";

const Input = React.forwardRef<HTMLInputElement, React.ComponentProps<"input">>(({ className, type, onWheel, ...props }, ref) => {
  return (
    <input
      type={type}
      // number fields: the mouse wheel scrolls the page instead of changing the value
      onWheel={(e) => {
        if (type === "number" && document.activeElement === e.currentTarget) e.currentTarget.blur();
        onWheel?.(e);
      }}
      className={cn(
        "ui-field flex h-[var(--control-md)] w-full rounded-xl px-3 py-1 text-sm file:border-0 file:bg-transparent file:text-sm file:font-medium file:text-foreground disabled:cursor-not-allowed disabled:opacity-50 coarse:min-h-[var(--touch-target)]",
        type === "search" && "rounded-full px-4",
        // number fields: no up / down spinner arrows
        type === "number" &&
          "[appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none",
        className,
      )}
      ref={ref}
      {...props}
    />
  );
});
Input.displayName = "Input";

export { Input };
