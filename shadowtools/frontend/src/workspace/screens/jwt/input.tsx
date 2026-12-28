"use client";

/* Input pane for JWT Tools: trust/privacy notice banner above the shared OptionsForm with mode-aware field visibility. */
import { AlertTriangle, Info } from "lucide-react";
import { AppAlert } from "@/components/custom";
import { OptionsForm } from "@/components/tools/options-form";
import { useOptionalI18n } from "@/context/i18n-provider";
import { cn } from "@/lib/utils";
import notices from "@/tools/docs/jwt/notices.json";
import type { LayoutProps } from "../../lib/types";
import { filterVisibleJwtFields, isJwtReferenceSlug } from "./labels";

/** Renders the JWT trust or offline-reference notice followed by the active tool's option form. */
export function JwtInput({ detail, runner, session, shape }: LayoutProps) {
  const { t, locale } = useOptionalI18n();
  const slug = detail.tool.slug;
  const isReference = isJwtReferenceSlug(slug);
  const limit = (notices as Record<string, string[]>)[slug]?.[locale === "kh" ? 1 : 0];
  const visibleFields = filterVisibleJwtFields(slug, shape.formFields, session.values, [
    ...shape.formFields,
    ...shape.optionFields,
  ]);
  const Icon = isReference ? Info : AlertTriangle;

  return (
    <>
      <AppAlert
        role="note"
        data-testid="jwt-notice"
        data-tone={isReference ? "info" : "warning"}
        className={cn(
          "flex min-w-0 items-start gap-2.5 p-3 text-xs leading-relaxed text-foreground [&>svg]:static [&>svg]:shrink-0 [&>svg~*]:pl-0",
          isReference
            ? "border-info/30 bg-info/10 [&>svg]:text-info"
            : "border-warning/30 bg-warning/10 [&>svg]:text-warning",
        )}
      >
        <Icon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
        <div className="min-w-0 flex-1 space-y-1 break-words">
          <p>{t(isReference ? "jwtTools.privacy" : "jwtTools.trust")}</p>
          {limit && <p className="text-muted-foreground">{limit}</p>}
        </div>
      </AppAlert>
      <OptionsForm
        fields={visibleFields}
        values={session.values}
        onChange={session.setValues}
        disabled={runner.running}
        hideFieldExamples
      />
    </>
  );
}
