/** Text-only button that looks like a link (breadcrumb, "show more", inline action). */
import * as React from "react";
import { cn } from "@/lib/utils";
import { AppButton, type AppButtonProps } from "./app-button";

export interface AppLinkButtonProps extends Omit<AppButtonProps, "bare" | "variant" | "size"> {
  /** "muted" turns foreground on hover; "primary" underlines on hover. */
  tone?: "muted" | "primary";
}

/* Link-styled button for in-page actions that are not navigation. */
export const AppLinkButton = React.forwardRef<HTMLButtonElement, AppLinkButtonProps>(({ tone = "muted", className, ...props }, ref) => (
  <AppButton
    ref={ref}
    bare
    className={cn(
      "transition-colors",
      tone === "muted" ? "text-muted-foreground hover:text-foreground" : "text-primary hover:underline",
      className,
    )}
    {...props}
  />
));
AppLinkButton.displayName = "AppLinkButton";
