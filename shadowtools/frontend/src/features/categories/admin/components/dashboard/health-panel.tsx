/* System health as the backend measured it on the last refresh. */
"use client";

import { AlertTriangle, CheckCircle2 } from "lucide-react";
import { AppProgress } from "@/components/custom/app-progress";
import { ChartCard } from "@/components/admin/charts";
import { useOptionalI18n } from "@/context/i18n-provider";
import { cn } from "@/lib/utils";
import type { SystemCapacity, SystemHealth } from "../../store/models/dashboard";
import { PanelBody } from "./panel-body";

const gigabytes = (bytes: number) => `${(bytes / 1024 ** 3).toFixed(1)} GB`;

function Capacity({ label, value }: { label: string; value: SystemCapacity }) {
  const percent = value.totalBytes > 0 ? Math.round((value.usedBytes / value.totalBytes) * 100) : 0;
  return (
    <div>
      <div className="mb-1 flex flex-wrap justify-between gap-x-3 text-xs text-muted-foreground">
        <span>{label}</span>
        <span className="tabular-nums">
          {gigabytes(value.usedBytes)} / {gigabytes(value.totalBytes)} · {percent}%
        </span>
      </div>
      <AppProgress value={percent} aria-label={label} />
    </div>
  );
}

export function HealthPanel({ health, error }: { health: SystemHealth | null; error: string | null }) {
  const { t } = useOptionalI18n();
  const uptime = (seconds: number) =>
    t("admin.dashboard.uptime", {
      days: Math.floor(seconds / 86400),
      hours: Math.floor((seconds % 86400) / 3600),
      minutes: Math.floor((seconds % 3600) / 60),
    });

  return (
    <ChartCard title={t("admin.dashboard.health")} subtitle={health ? uptime(health.uptimeSeconds) : undefined}>
      <PanelBody data={health} error={error} className="h-40">
        {(h) => (
          <div className="space-y-3">
            <ul className="grid grid-cols-1 gap-x-6 sm:grid-cols-2" data-testid="health">
              {h.services.map((s) => {
                const up = s.status === "UP";
                const Icon = up ? CheckCircle2 : AlertTriangle;
                return (
                  <li key={s.key} className="flex items-center gap-2 py-1.5 text-sm">
                    <Icon className={cn("h-4 w-4 shrink-0", up ? "text-success" : "text-destructive")} aria-hidden="true" />
                    <span className="min-w-0 flex-1 truncate">{t(`admin.dashboard.service.${s.key}`)}</span>
                    <span className={cn("shrink-0 text-xs", up ? "text-muted-foreground" : "font-medium text-destructive")}>
                      {up ? t("admin.dashboard.up") : t("admin.dashboard.down")}
                      {up && s.key !== "backend" && <span className="ml-1 tabular-nums">{s.latencyMs} ms</span>}
                    </span>
                  </li>
                );
              })}
            </ul>
            <Capacity label={t("admin.dashboard.memory")} value={h.memory} />
            {h.disk && <Capacity label={t("admin.dashboard.disk")} value={h.disk} />}
          </div>
        )}
      </PanelBody>
    </ChartCard>
  );
}
