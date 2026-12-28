"use client";
/* The three AI accounts that work on the tools: what each one really reports, and nothing more. */
import { useCallback, useEffect, useState } from "react";
import { AlertTriangle, CheckCircle2, CircleHelp, CircleSlash, RefreshCw, UserRoundCog } from "lucide-react";
import { AppBadge } from "@/components/custom/app-badge";
import { AppCard, AppCardContent } from "@/components/custom/app-card";
import { AppDialog, AppDialogContent, AppDialogHeader, AppDialogTitle } from "@/components/custom/app-dialog";
import { AppIconButton } from "@/components/custom/app-icon-button";
import { AppProgress } from "@/components/custom/app-progress";
import { AppTooltip } from "@/components/custom/app-tooltip";
import { showToast } from "@/components/shared/common/show-toast";
import { useOptionalI18n } from "@/context/i18n-provider";
import { fetchAi, refreshAi, type AiProvider, type AiStatus } from "../verification";

const PROVIDERS = [
  { id: "claude", name: "Claude Code", switchSteps: ["claude", "/logout", "/login"] },
  { id: "codex", name: "Codex CLI", switchSteps: ["codex logout", "codex login"] },
  { id: "antigravity", name: "Gemini / Antigravity", switchSteps: [] },
];
const STATE: Record<string, { icon: typeof CheckCircle2; className: string }> = {
  available: { icon: CheckCircle2, className: "bg-success/15 text-success" },
  limitReached: { icon: AlertTriangle, className: "bg-warning/15 text-warning" },
  notConnected: { icon: CircleSlash, className: "bg-offline/15 text-offline" },
  cliUnavailable: { icon: CircleSlash, className: "bg-offline/15 text-offline" },
  unknown: { icon: CircleHelp, className: "bg-offline/15 text-offline" },
};
const time = (iso: string | null) =>
  iso
    ? new Date(iso).toLocaleString(undefined, { month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false })
    : "-";

export function AiCards() {
  const { t } = useOptionalI18n();
  const [status, setStatus] = useState<AiStatus>();
  const [switching, setSwitching] = useState<(typeof PROVIDERS)[number]>();

  const load = useCallback(() => {
    fetchAi()
      .then(setStatus)
      .catch(() => {});
  }, []);
  useEffect(() => {
    load();
    const timer = setInterval(load, 10_000);
    return () => clearInterval(timer);
  }, [load]);

  const refresh = () =>
    refreshAi()
      .then(() => {
        showToast.success(t("verification.ai.refreshAsked"));
        setTimeout(load, 4000);
      })
      .catch(() => showToast.error(t("verification.actionFailed")));

  const row = (label: string, value: string) => (
    <div className="flex items-center justify-between gap-2 whitespace-nowrap">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="truncate tabular-nums" title={value}>
        {value}
      </dd>
    </div>
  );

  return (
    <>
      <div className="grid gap-3 md:grid-cols-3" data-testid="ai-cards">
        {PROVIDERS.map((provider) => {
          const data: AiProvider | undefined = status?.providers.find((p) => p.id === provider.id);
          const used = data?.usedPercent ?? null;
          const na = t("verification.ai.notAvailable");
          // A program that cannot be reached is never shown as out of quota.
          const state = !data ? "unknown" : data.connection !== "connected" ? data.connection : data.quota;
          const StateIcon = (STATE[state] ?? STATE.unknown).icon;
          return (
            <AppCard key={provider.id} className="min-w-0">
              <AppCardContent className="space-y-2 p-3 text-xs">
                <div className="flex items-center gap-2">
                  <h2 className="min-w-0 flex-1 truncate text-sm font-medium">{provider.name}</h2>
                  <AppTooltip content={t("verification.ai.refresh")}>
                    <AppIconButton label={t("verification.ai.refresh")} title="" onClick={() => void refresh()}>
                      <RefreshCw className="h-4 w-4" />
                    </AppIconButton>
                  </AppTooltip>
                  <AppTooltip content={t("verification.ai.switch")}>
                    <AppIconButton label={t("verification.ai.switch")} title="" onClick={() => setSwitching(provider)}>
                      <UserRoundCog className="h-4 w-4" />
                    </AppIconButton>
                  </AppTooltip>
                </div>
                <AppBadge soft className={`gap-1 whitespace-nowrap ${STATE[state]?.className ?? STATE.unknown.className}`}>
                  <StateIcon className="h-3 w-3 shrink-0" aria-hidden="true" />
                  {t(`verification.ai.state.${state}`)}
                </AppBadge>
                <AppProgress value={used ?? 0} aria-label={`${provider.name} ${t("verification.ai.used")}`} />
                <dl className="space-y-0.5">
                  {row(t("verification.ai.account"), data?.account ?? na)}
                  {row(t("verification.ai.connection"), data ? t(`verification.ai.state.${data.connection}`) : na)}
                  {row(t("verification.ai.used"), used === null ? na : `${Math.round(used)}%`)}
                  {data?.windows.map((w) => (
                    <div key={w.label} className="contents">
                      {row(
                        w.label,
                        `${Math.max(0, Math.round(100 - w.usedPercent))}% ${t("verification.ai.left")}${w.resetsAt ? ` · ${time(w.resetsAt)}` : ""}`,
                      )}
                    </div>
                  ))}
                  {row(t("verification.ai.completed"), String(data?.completed ?? 0))}
                  {row(t("verification.ai.remaining"), String(data?.remaining ?? 0))}
                  {row(t("verification.ai.tasks"), data?.tasks.length ? data.tasks.join(", ") : "0")}
                  {row(t("verification.ai.readAt"), data?.readAt ? time(data.readAt) : na)}
                </dl>
              </AppCardContent>
            </AppCard>
          );
        })}
      </div>
      <AppDialog open={!!switching} onOpenChange={(open) => !open && setSwitching(undefined)}>
        <AppDialogContent className="w-[95vw] max-w-md">
          {switching && (
            <>
              <AppDialogHeader>
                <AppDialogTitle>
                  {t("verification.ai.switch")}: {switching.name}
                </AppDialogTitle>
              </AppDialogHeader>
              <p className="text-sm text-muted-foreground">
                {t(switching.switchSteps.length ? "verification.ai.switchCli" : "verification.ai.switchApp")}
              </p>
              {switching.switchSteps.length > 0 && (
                <pre className="overflow-x-auto rounded-md bg-muted p-3 text-xs">{switching.switchSteps.join("\n")}</pre>
              )}
            </>
          )}
        </AppDialogContent>
      </AppDialog>
    </>
  );
}
