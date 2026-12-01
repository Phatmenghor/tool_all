"use client";

import Link from "next/link";
import { AlertTriangle, Home, RotateCcw } from "lucide-react";
import { AppButton } from "@/components/custom/app-button";
import { AppCard, AppCardContent } from "@/components/custom/app-card";
import { useI18n } from "@/context/i18n-provider";

export interface ErrorStateProps {
  title?: string;
  description?: string;
  onRetry?: () => void;
  homeHref?: string;
}

/** Reusable, user-friendly error boundary / 404 card using AppButton & AppCard. */
export function ErrorState({
  title,
  description,
  onRetry,
  homeHref = "/",
}: ErrorStateProps) {
  const { t } = useI18n();

  return (
    <div className="flex min-h-[50vh] items-center justify-center px-4 py-12">
      <AppCard className="w-full max-w-md text-center shadow-md">
        <AppCardContent className="flex flex-col items-center gap-4 p-6 sm:p-8">
          <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-destructive/10 text-destructive">
            <AlertTriangle className="h-6 w-6" strokeWidth={1.85} aria-hidden="true" />
          </span>
          <div className="space-y-1.5">
            <h1 className="text-lg font-bold text-[var(--text-primary)]">
              {title ?? t("common.error")}
            </h1>
            <p className="text-sm leading-relaxed text-[var(--text-secondary)]">
              {description ?? t("errors.unexpected")}
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
            {onRetry && (
              <AppButton type="button" onClick={onRetry} leftIcon={<RotateCcw className="h-4 w-4" strokeWidth={1.85} />}>
                {t("common.retry")}
              </AppButton>
            )}
            <AppButton asChild variant={onRetry ? "outline" : "default"} className="gap-1.5">
              <Link href={homeHref}>
                <Home className="h-4 w-4" strokeWidth={1.85} />
                {t("nav.home")}
              </Link>
            </AppButton>
          </div>
        </AppCardContent>
      </AppCard>
    </div>
  );
}
