"use client";

/** Password field component (form field area). */
import React from "react";
import { Controller, FieldValues } from "react-hook-form";
import { AppIconButton } from "@/components/custom/app-icon-button";
import { AppInput } from "@/components/custom/app-input";
import { useOptionalI18n } from "@/context/i18n-provider";

import { AppLabel } from "@/components/custom/app-label";
import { Eye, EyeOff } from "lucide-react";
import { PasswordFieldProps } from ".";

/** Password input with a show / hide toggle. */
export function PasswordField<T extends FieldValues = FieldValues>({
  name,
  label,
  control,
  error,
  disabled = false,
  required = false,
  placeholder,
  onTogglePassword,
  showPassword = false,
  className = "",
}: PasswordFieldProps<T>) {
  const { t } = useOptionalI18n();
  const resolvedPlaceholder = placeholder ?? (label ? t("common.enter", { label: label.toLowerCase() }) : t("common.enterPassword"));
  return (
    <div className={`space-y-2 ${className}`}>
      <AppLabel htmlFor={name} className="text-xs font-medium text-muted-foreground">
        {label} {required && <span className="text-red-500">*</span>}
      </AppLabel>
      <div className="relative">
        <Controller
          control={control}
          name={name}
          render={({ field }) => (
            <AppInput
              {...field}
              value={field.value || ""}
              id={name}
              type={showPassword ? "text" : "password"}
              placeholder={resolvedPlaceholder}
              disabled={disabled}
              autoComplete="new-password"
              className={`pr-12 transition-colors ${error ? "border-destructive focus:border-destructive" : ""}`}
            />
          )}
        />
        {onTogglePassword && (
          <AppIconButton
            bare
            onClick={onTogglePassword}
            label={showPassword ? t("common.hidePassword") : t("common.showPassword")}
            className="absolute inset-y-0 right-0 flex items-center pr-3 text-muted-foreground transition-colors hover:text-foreground"
          >
            {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
          </AppIconButton>
        )}
      </div>
      {error && <p className="text-sm text-destructive">{t(error.message ?? "")}</p>}
    </div>
  );
}
