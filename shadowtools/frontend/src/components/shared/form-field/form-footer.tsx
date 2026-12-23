/* Form footer: status text (creating / unsaved / no changes) plus the action buttons. */
"use client";

import React from "react";
import { cn } from "@/lib/utils";
import { useOptionalI18n } from "@/context/i18n-provider";

interface FormFooterProps {
  isSubmitting: boolean;
  isDirty: boolean;
  isCreate: boolean;
  createMessage?: string;
  updateMessage?: string;
  noChangesMessage?: string;
  children: React.ReactNode;
  className?: string;
}

/** Form footer with a status line and the action buttons. */
export function FormFooter({
  isSubmitting,
  isDirty,
  isCreate,
  createMessage,
  updateMessage,
  noChangesMessage,
  children,
  className,
}: FormFooterProps) {
  const { t } = useOptionalI18n();
  const getStatusMessage = () => {
    if (isSubmitting) {
      return isCreate ? (createMessage ?? t("common.creating")) : (updateMessage ?? t("common.updating"));
    }
    if (isDirty) {
      return t("common.unsavedChanges");
    }
    return noChangesMessage ?? t("common.noChanges");
  };

  return (
    <div className={cn("flex flex-shrink-0 items-center justify-between border-t border-border/70 bg-muted/25 px-6 py-4", className)}>
      <div className="flex items-center gap-2 text-xs text-muted-foreground sm:text-sm">
        {isSubmitting && <div className="h-2 w-2 animate-pulse rounded-full bg-primary" />}
        {isDirty && !isSubmitting && <div className="h-2 w-2 rounded-full bg-amber-500" />}
        <span>{getStatusMessage()}</span>
      </div>
      <div className="flex gap-2.5">{children}</div>
    </div>
  );
}
