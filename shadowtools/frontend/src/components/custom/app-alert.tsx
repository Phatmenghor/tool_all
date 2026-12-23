/** App alert component (custom area). */
import * as React from "react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { cn } from "@/lib/utils";

/** "box" is the default panel; "soft" a tinted error strip; "compact" a flat inline message under a field. */
export type AppAlertLook = "box" | "soft" | "compact";

const LOOKS: Record<AppAlertLook, string> = {
  box: "",
  soft: "flex items-center gap-2 rounded-xl border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive [&>svg]:text-destructive",
  compact:
    "flex items-center gap-1.5 rounded-none border-0 bg-transparent p-0 text-xs font-medium text-destructive [&>svg]:text-destructive",
};

export type AppAlertProps = React.ComponentPropsWithoutRef<typeof Alert> & { look?: AppAlertLook };

/* Application-level Alert wrapping shadcn Alert with consistent radius, plus `look` for soft and compact error messages. */
export const AppAlert = React.forwardRef<HTMLDivElement, AppAlertProps>(({ className, look = "box", ...props }, ref) => (
  <Alert ref={ref} className={cn("rounded-xl", LOOKS[look], className)} {...props} />
));
AppAlert.displayName = "AppAlert";

export { AlertTitle as AppAlertTitle, AlertDescription as AppAlertDescription };
