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
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-0.5">
          <h2 className="flex items-center gap-2 text-[1.25rem] font-bold leading-[1.45] tracking-tight text-[var(--text-primary)]">
            {icon}
            <span>{title}</span>
          </h2>
          {description && (
            <p className="text-sm text-[var(--text-secondary)]">{description}</p>
          )}
        </div>
        <div className="flex items-center gap-2">
          {action}
          {href && linkLabel && (
            <AppLink href={href} variant="pill">
              <span>{linkLabel}</span>
              <ArrowRight className="h-4 w-4" strokeWidth={1.85} />
            </AppLink>
          )}
        </div>
      </div>
      {children}
    </section>
  );
}
