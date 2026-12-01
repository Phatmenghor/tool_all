import type { LucideIcon } from "lucide-react";
import { AppCard, AppCardContent } from "@/components/custom/app-card";
import { AppIcon } from "@/components/custom/app-icon";
import { cn } from "@/lib/utils";

export interface StatCardProps {
  icon: LucideIcon;
  label: string;
  value: string;
  hint?: string;
  className?: string;
}

/* Reusable KPI / statistics card for dashboards and overview pages. */
export function StatCard({ icon, label, value, hint, className }: StatCardProps) {
  return (
    <AppCard className={className}>
      <AppCardContent className="flex items-center gap-4 p-5">
        <div className="rounded-lg bg-primary/10 p-3 text-primary">
          <AppIcon icon={icon} size="md" />
        </div>
        <div className="min-w-0">
          <p className="text-xs text-muted-foreground">{label}</p>
          <p className="text-2xl font-bold tabular-nums">{value}</p>
          {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
        </div>
      </AppCardContent>
    </AppCard>
  );
}
