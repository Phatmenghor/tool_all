/* Only what someone has to act on: unread and pending feedback, blocked tools, services that are down. */
"use client";

import { ArrowRight, Ban, CheckCircle2, Clock, LucideIcon, MailWarning, ServerCrash } from "lucide-react";
import { AppLink } from "@/components/custom";
import { ChartCard } from "@/components/admin/charts";
import { ROUTES } from "@/constants/app-routes/routes";
import { useOptionalI18n } from "@/context/i18n-provider";
import type { AdminDashboard, SystemHealth } from "../../store/models/dashboard";
import { PanelBody } from "./panel-body";

interface Item {
  key: string;
  icon: LucideIcon;
  label: string;
  href?: string;
  urgent?: boolean;
}

export function AttentionPanel({
  dashboard,
  health,
  error,
}: {
  dashboard: AdminDashboard | null;
  health: SystemHealth | null;
  error: string | null;
}) {
  const { t } = useOptionalI18n();

  const items = (d: AdminDashboard): Item[] => {
    const down = health?.services.filter((s) => s.status === "DOWN") ?? [];
    const blocked = d.toolsByStatus.BLOCKED ?? 0;
    return [
      ...down.map((s) => ({
        key: s.key,
        icon: ServerCrash,
        label: t("admin.dashboard.serviceDown", { name: t(`admin.dashboard.service.${s.key}`) }),
        urgent: true,
      })),
      ...(d.feedback.unread
        ? [
            {
              key: "unread",
              icon: MailWarning,
              label: t("admin.dashboard.unread", { count: d.feedback.unread }),
              href: ROUTES.DASHBOARD.FEEDBACK,
            },
          ]
        : []),
      ...(d.feedback.pending
        ? [
            {
              key: "pending",
              icon: Clock,
              label: t("admin.dashboard.pending", { count: d.feedback.pending }),
              href: ROUTES.DASHBOARD.FEEDBACK,
            },
          ]
        : []),
      ...(blocked
        ? [{ key: "blocked", icon: Ban, label: t("admin.dashboard.blockedTools", { count: blocked }), href: ROUTES.DASHBOARD.TOOLS }]
        : []),
    ];
  };

  return (
    <ChartCard title={t("admin.dashboard.attention")}>
      <PanelBody data={dashboard} error={error} className="h-40">
        {(d) => {
          const list = items(d);
          if (!list.length)
            return (
              <p className="flex items-center justify-center gap-2 py-8 text-sm text-muted-foreground">
                <CheckCircle2 className="h-5 w-5 text-success" aria-hidden="true" />
                {t(health ? "admin.dashboard.allClear" : "admin.dashboard.allClearNoHealth")}
              </p>
            );
          return (
            <ul className="divide-y divide-border" data-testid="attention">
              {list.map((i) => {
                const row = (
                  <>
                    <i.icon
                      className={i.urgent ? "h-4 w-4 shrink-0 text-destructive" : "h-4 w-4 shrink-0 text-warning"}
                      aria-hidden="true"
                    />
                    <span className="min-w-0 flex-1 text-sm">{i.label}</span>
                  </>
                );
                return (
                  <li key={i.key}>
                    {i.href ? (
                      <AppLink href={i.href} className="flex min-h-[var(--touch-target)] items-center gap-3 rounded-md px-1 hover:bg-muted">
                        {row}
                        <ArrowRight className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                      </AppLink>
                    ) : (
                      <div className="flex min-h-[var(--touch-target)] items-center gap-3 px-1">{row}</div>
                    )}
                  </li>
                );
              })}
            </ul>
          );
        }}
      </PanelBody>
    </ChartCard>
  );
}
