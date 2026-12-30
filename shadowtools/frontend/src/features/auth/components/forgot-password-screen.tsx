/* Forgot-password screen: an honest note that email recovery is not enabled yet. */
"use client";

import { AppLink, AuthCard } from "@/components/custom";
import { ROUTES } from "@/constants";
import { useOptionalI18n } from "@/context/i18n-provider";

/** Explains how to recover access while no email provider is configured. */
export function ForgotPasswordScreen() {
  const { t } = useOptionalI18n();

  return (
    <AuthCard
      title={t("auth.forgot.title")}
      hero={{ line1: t("auth.forgot.heroLine1"), line2: t("auth.forgot.heroLine2"), text: t("auth.forgot.heroText") }}
      footer={
        <AppLink href={ROUTES.AUTH.LOGIN} variant="primary">
          {t("auth.forgot.back")}
        </AppLink>
      }
    >
      <div className="space-y-3 text-[0.9375rem] leading-relaxed text-muted-foreground">
        <p className="rounded-alert border border-border bg-muted/50 p-4 text-foreground" role="note">
          {t("auth.forgot.notEnabled")}
        </p>
        <p>
          {t("auth.forgot.signedIn")}{" "}
          <AppLink href={ROUTES.ACCOUNT.INDEX} variant="primary" className="underline">
            {t("auth.forgot.settings")}
          </AppLink>
          {t("auth.forgot.otherwise")}
        </p>
      </div>
    </AuthCard>
  );
}
