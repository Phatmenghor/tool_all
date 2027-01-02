/* What a dashboard panel shows before, without and after its data. Data already shown stays when a refresh fails. */
"use client";

import { ReactNode } from "react";
import { AppSkeleton } from "@/components/custom/app-skeleton";
import { useOptionalI18n } from "@/context/i18n-provider";
import { cn } from "@/lib/utils";

export function PanelBody<T>({
  data,
  error,
  className = "h-48",
  children,
}: {
  data: T | null | undefined;
  error?: string | null;
  /** Height of the placeholder, close to the height of the content. */
  className?: string;
  children: (data: T) => ReactNode;
}) {
  const { t } = useOptionalI18n();
  if (!data) {
    if (!error) return <AppSkeleton className={cn("w-full rounded-lg", className)} />;
    return (
      <p role="alert" className={cn("flex items-center justify-center text-center text-sm text-destructive", className)}>
        {error}
      </p>
    );
  }
  return (
    <>
      {error && (
        <p role="alert" className="mb-2 text-xs text-destructive">
          {t("admin.dashboard.stale", { error })}
        </p>
      )}
      {children(data)}
    </>
  );
}
