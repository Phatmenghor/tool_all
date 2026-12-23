/** App progress component (custom area). */
import * as React from "react";
import { Progress } from "@/components/ui/progress";
import { cn } from "@/lib/utils";

export type AppProgressProps = React.ComponentPropsWithoutRef<typeof Progress> & {
  /** Unknown duration: show a moving bar instead of a percentage. */
  indeterminate?: boolean;
};

/* Application-level Progress bar wrapping shadcn Progress, with an optional indeterminate mode. */
export const AppProgress = React.forwardRef<React.ElementRef<typeof Progress>, AppProgressProps>(
  ({ className, indeterminate = false, ...props }, ref) => {
    if (indeterminate) {
      return (
        <div
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label={props["aria-label"]}
          className={cn("h-2 w-full overflow-hidden rounded-full bg-muted", className)}
        >
          <div className="h-full w-1/3 rounded-full bg-gradient-to-r from-primary/40 via-primary to-primary/40 motion-safe:[animation:preview-indeterminate_1.25s_ease-in-out_infinite]" />
        </div>
      );
    }
    return <Progress ref={ref} className={cn("h-2 rounded-full", className)} {...props} />;
  },
);
AppProgress.displayName = "AppProgress";
