"use client";

import { AlertTriangle } from "lucide-react";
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
      <AppAlert
        role="note"
        className="flex items-start gap-2 border-warning/40 bg-warning/10 p-3 text-sm text-foreground [&>svg]:static [&>svg]:shrink-0 [&>svg]:text-warning [&>svg~*]:pl-0"
      >
        <AlertTriangle className="mt-0.5 size-4" aria-hidden="true" />
        <div className="space-y-1">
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
