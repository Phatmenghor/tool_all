"use client";

/** Password field component (form field area). */
import { useState } from "react";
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
  autoComplete,
  labelAction,
  hint,
  hideRequiredMark = false,
}: PasswordFieldProps<T>) {
  const { t } = useOptionalI18n();
  const [ownVisible, setOwnVisible] = useState(false);
  const visible = onTogglePassword ? showPassword : ownVisible;
  const toggle = onTogglePassword ?? (() => setOwnVisible((v) => !v));
  const describedBy = error ? `${name}-error` : hint ? `${name}-hint` : undefined;
  const resolvedPlaceholder = placeholder ?? (label ? t("common.enter", { label: label.toLowerCase() }) : t("common.enterPassword"));
  return (
    <div className={`space-y-2 ${className}`}>
      <div className="flex flex-wrap items-center justify-between gap-x-3">
        <AppLabel htmlFor={name} className="text-xs font-medium text-muted-foreground">
          {label} {required && !hideRequiredMark && <span className="text-error">*</span>}
        </AppLabel>
        {labelAction}
      </div>
      <div className="relative">
        <Controller
          control={control}
          name={name}
          render={({ field }) => (
            <AppInput
              {...field}
              value={field.value || ""}
              id={name}
              type={visible ? "text" : "password"}
              placeholder={resolvedPlaceholder}
              disabled={disabled}
              autoComplete={autoComplete ?? (name === "currentPassword" ? "current-password" : "new-password")}
              required={hideRequiredMark && required}
              aria-invalid={error ? true : undefined}
              aria-describedby={describedBy}
              className={`pr-12 transition-colors ${error ? "border-destructive focus:border-destructive" : ""}`}
            />
          )}
        />
        <AppIconButton
          bare
          onClick={toggle}
          disabled={disabled}
          label={visible ? t("common.hidePassword") : t("common.showPassword")}
          className="absolute inset-y-0 right-0 flex w-12 items-center justify-center rounded-xl text-muted-foreground transition-colors hover:text-foreground"
        >
          {visible ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
        </AppIconButton>
      </div>
      {error ? (
        <p id={`${name}-error`} className="text-sm text-destructive">
          {t(error.message ?? "")}
        </p>
      ) : (
        hint && (
          <p id={`${name}-hint`} className="text-[0.8125rem] text-muted-foreground">
            {hint}
          </p>
        )
      )}
    </div>
  );
}
