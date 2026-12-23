/* Cancel button for form footers (label defaults to the translated "Cancel"). */
"use client";

import React from "react";
import { AppButton } from "@/components/custom/app-button";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";
import { useOptionalI18n } from "@/context/i18n-provider";

interface CancelButtonProps {
  onClick: () => void;
  disabled?: boolean;
  text?: string;
  className?: string;
  variant?: "default" | "destructive" | "outline" | "secondary" | "ghost" | "link";
  showIcon?: boolean;
}

/** Cancel button for form footers. */
export function CancelButton({ onClick, disabled = false, text, className, variant = "secondary", showIcon = false }: CancelButtonProps) {
  const { t } = useOptionalI18n();
  return (
    <AppButton
      type="button"
      variant={variant}
      onClick={onClick}
      disabled={disabled}
      className={cn("h-10 min-w-[7rem] px-6 transition-all", className)}
    >
      {showIcon && <X className="mr-2 h-4 w-4" />}
      {text ?? t("common.cancel")}
    </AppButton>
  );
}
