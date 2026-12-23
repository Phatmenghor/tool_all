/** Textarea component (ui area). */
import * as React from "react";

import { cn } from "@/lib/utils";

const Textarea = React.forwardRef<HTMLTextAreaElement, React.ComponentProps<"textarea">>(({ className, ...props }, ref) => {
  return (
    <textarea
      className={cn(
        "shadow-2xs flex min-h-[60px] w-full rounded-xl border border-[var(--border-subtle-hex)] bg-[var(--bg-surface)] px-3.5 py-2 text-base transition-colors placeholder:text-muted-foreground/75 hover:border-border focus-visible:border-primary/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/20 disabled:cursor-not-allowed disabled:opacity-50 md:text-sm",
        className,
      )}
      ref={ref}
      {...props}
    />
  );
});
Textarea.displayName = "Textarea";

export { Textarea };
