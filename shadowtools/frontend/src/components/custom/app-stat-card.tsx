/** App stat card component (custom area). */
import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { AppCard, AppCardContent } from "@/components/custom/app-card";
import { AppIcon } from "@/components/custom/app-icon";
import { AppLink } from "@/components/custom/app-link";
import { cn } from "@/lib/utils";

export interface StatCardProps {
  icon: LucideIcon;
  label: string;
  value: string;
  hint?: ReactNode;
  /** Makes the whole card a link (e.g. to the list behind the number). */
  href?: string;
  /** Icon tile colour; defaults to neutral. Pass a status colour only when it carries meaning. */
  iconClassName?: string;
  className?: string;
}

/* Reusable KPI / statistics card for dashboards and overview pages. */
export function StatCard({ icon, label, value, hint, href, iconClassName, className }: StatCardProps) {
  const card = (
    <AppCard className={cn("h-full", href && "transition-colors hover:border-border-hover hover:bg-card-hover", className)}>
      <AppCardContent className="flex items-center gap-4 p-5">
        <div className={cn("icon-tile rounded-lg bg-muted p-3 text-muted-foreground", iconClassName)}>
          <AppIcon icon={icon} size="md" />
        </div>
        <div className="min-w-0">
          <p className="text-xs text-muted-foreground">{label}</p>
          <p className="truncate text-2xl font-medium tabular-nums">{value}</p>
          {hint && <div className="truncate text-xs text-muted-foreground">{hint}</div>}
        </div>
      </AppCardContent>
    </AppCard>
  );
  return href ? (
    <AppLink href={href} className="block h-full rounded-2xl focus-visible:outline-2 focus-visible:outline-ring">
      {card}
    </AppLink>
  ) : (
    card
  );
}
