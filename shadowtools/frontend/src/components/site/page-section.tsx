/** Page section component (site area). */
import type { ReactNode } from "react";
import { ArrowRight } from "lucide-react";
import { AppLink } from "@/components/custom/app-link";
import { cn } from "@/lib/utils";

export interface PageSectionProps {
  title: string;
  description?: string;
  icon?: ReactNode;
  href?: string;
  linkLabel?: string;
  action?: ReactNode;
  className?: string;
  children: ReactNode;
}

/** Reusable section wrapper with consistent heading scale, optional "View All" link, and custom action slot. */
export function PageSection({
  title,
  description,
  icon,
  href,
  linkLabel,
  action,
  className,
  children,
}: PageSectionProps) {
  return (
    <section className={cn("space-y-4", className)} aria-label={title}>
      <div className="flex items-end justify-between gap-3">
        <div className="min-w-0">
          <h2 className="flex items-center gap-2 text-xl font-bold tracking-tight sm:text-2xl">
            {icon}
            <span className="truncate">{title}</span>
          </h2>
          {description && <p className="mt-0.5 text-sm text-muted-foreground">{description}</p>}
        </div>
        <div className="flex shrink-0 items-center gap-3">
          {action}
          {href && linkLabel && (
            <AppLink href={href} className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline">
              {linkLabel}
              <ArrowRight className="h-4 w-4" strokeWidth={1.85} />
            </AppLink>
          )}
        </div>
      </div>
      {children}
    </section>
  );
}
