"use client";

/** Submit button for forms: create / update labels and a spinner while submitting (defaults translated). */
import React from "react";
import { AppButton } from "@/components/custom/app-button";
import { Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { useOptionalI18n } from "@/context/i18n-provider";

interface SubmitButtonProps {
  isSubmitting: boolean;
  isDirty?: boolean;
  isCreate?: boolean;
  createText?: string;
  updateText?: string;
  submittingCreateText?: string;
  submittingUpdateText?: string;
  disabled?: boolean;
  onClick?: () => void;
  className?: string;
  variant?: "default" | "destructive" | "outline" | "secondary" | "ghost" | "link";
  size?: "default" | "sm" | "lg" | "icon";
  icon?: React.ReactNode;
}

/** Submit button with create / update labels and a spinner. */
export function SubmitButton({
  isSubmitting,
  isDirty = true,
  isCreate = false,
  createText,
  updateText,
  submittingCreateText,
  submittingUpdateText,
  disabled = false,
  onClick,
  className,
  variant = "default",
  size = "default",
  icon,
}: SubmitButtonProps) {
  const { t } = useOptionalI18n();
  const isDisabled = isSubmitting || disabled || (!isDirty && !isCreate);

  const getButtonText = () => {
    if (isSubmitting) {
      return isCreate ? (submittingCreateText ?? t("common.creating")) : (submittingUpdateText ?? t("common.updating"));
    }
    return isCreate ? (createText ?? t("common.create")) : (updateText ?? t("common.update"));
  };

  return (
    <AppButton
      type="submit"
      onClick={onClick}
      disabled={isDisabled}
      variant={variant}
      size={size}
      className={cn("h-10 min-w-[7rem] px-6 transition-all", className)}
    >
      {isSubmitting ? (
        <>
          <Loader2 className="mr-2 h-4 w-4 animate-spin" />
          {getButtonText()}
        </>
      ) : (
        <>
          {icon && <span className="mr-2">{icon}</span>}
          {getButtonText()}
        </>
      )}
    </AppButton>
  );
}
