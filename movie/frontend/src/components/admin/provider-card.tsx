"use client";

import { AppBadge, AppButton } from "@/components/custom";
import { useI18n } from "@/context/i18n-provider";
import { type Provider } from "@/features/providers";

/** Shows provider health, connection status, and available actions. */
export function ProviderCard({
  provider,
  admin,
  testing,
  onOpen,
  onTest,
}: {
  provider: Provider;
  admin: boolean;
  testing: boolean;
  onOpen: () => void;
  onTest: () => void;
}) {
  const { t, formatDate, formatNumber } = useI18n();
  return (
    <article className="grid gap-3 rounded-xl border bg-card p-4">
      <h2 className="font-semibold">{provider.display_name}</h2>
      <AppBadge variant={provider.enabled ? "default" : "secondary"}>
        {t(provider.enabled ? "common.enabled" : "common.disabled")}
      </AppBadge>
      <dl className="grid grid-cols-2 gap-2 text-sm">
        <dt>{t("providers.health")}</dt>
        <dd>{t("providers.states." + provider.health_status)}</dd>
        <dt>{t("providers.connection")}</dt>
        <dd>{t("providers.states." + provider.connection_status)}</dd>
        <dt>{t("providers.priority")}</dt>
        <dd>{formatNumber(provider.priority)}</dd>
        <dt>{t("providers.lastCheck")}</dt>
        <dd>{provider.last_checked_at ? formatDate(provider.last_checked_at) : t("providers.never")}</dd>
      </dl>
      <div className="flex gap-2">
        <AppButton variant="outline" onClick={onOpen}>{t(admin ? "common.edit" : "common.details")}</AppButton>
        {admin && <AppButton disabled={testing} onClick={onTest}>{t("providers.test")}</AppButton>}
      </div>
    </article>
  );
}
