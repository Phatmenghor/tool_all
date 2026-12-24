"use client";

import { AppAlert } from "@/components/custom";
import { OptionsForm } from "@/components/tools/options-form";
import { useOptionalI18n } from "@/context/i18n-provider";
import notices from "@/tools/docs/jwt/notices.json";
import type { LayoutProps } from "../../lib/types";

export function JwtInput({ detail, runner, session, shape }: LayoutProps) {
  const { t, locale } = useOptionalI18n();
  const limit = (notices as Record<string, string[]>)[detail.tool.slug]?.[locale === "kh" ? 1 : 0];
  return (
    <>
      <AppAlert look="compact">
        <div className="space-y-1">
          <p>{t("jwtTools.privacy")}</p>
          <p>{t("jwtTools.trust")}</p>
          {limit && <p>{limit}</p>}
        </div>
      </AppAlert>
      <OptionsForm
        fields={shape.formFields}
        values={session.values}
        onChange={session.setValues}
        disabled={runner.running}
        hideFieldExamples
      />
    </>
  );
}
