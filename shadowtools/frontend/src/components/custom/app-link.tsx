/** App link component (custom area). */
import * as React from "react";
import Link, { type LinkProps } from "next/link";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const appLinkVariants = cva("ui-hit-target inline-flex items-center gap-1.5 transition-colors rounded-sm", {
  variants: {
    variant: {
      default: "text-foreground hover:text-primary",
      primary: "font-medium text-primary hover:underline",
      muted: "text-muted-foreground hover:text-foreground hover:underline",
      nav: "rounded-full px-3.5 py-1.5 text-sm font-medium text-muted-foreground hover:bg-accent hover:text-foreground",
      pill: "rounded-full border border-border bg-card px-3.5 py-1.5 text-sm font-medium text-foreground hover:border-border-hover hover:bg-card-hover hover:text-primary",
    },
  },
  defaultVariants: {
    variant: "default",
  },
});

export interface AppLinkProps
  extends Omit<React.AnchorHTMLAttributes<HTMLAnchorElement>, "href">, LinkProps, VariantProps<typeof appLinkVariants> {
  external?: boolean;
}

/* Application-level Link wrapping next/link with consistent variants and safe external-link defaults. */
export const AppLink = React.forwardRef<HTMLAnchorElement, AppLinkProps>(({ className, variant, external = false, ...props }, ref) => {
  return (
    <Link
      ref={ref}
      className={cn(appLinkVariants({ variant, className }))}
      {...(external ? { target: "_blank", rel: "noopener noreferrer" } : {})}
      {...props}
    />
  );
});
AppLink.displayName = "AppLink";
