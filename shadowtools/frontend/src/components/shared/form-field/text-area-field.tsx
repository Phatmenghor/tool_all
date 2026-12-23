"use client";

/** Text area field component (form field area). */
import React from "react";
import { Controller, FieldValues } from "react-hook-form";
import { AppLabel } from "@/components/custom/app-label";
import { AppTextarea } from "@/components/custom/app-textarea";
import { TextareaFieldProps } from ".";
import { useOptionalI18n } from "@/context/i18n-provider";

/** Textarea bound to a react-hook-form control. */
export function TextareaField<T extends FieldValues = FieldValues>({
  name,
  label,
  control,
  error,
  disabled = false,
  required = false,
  placeholder,
  rows = 3,
  className = "",
}: TextareaFieldProps<T>) {
  const { t } = useOptionalI18n();
  const resolvedPlaceholder = placeholder ?? (label ? t("common.enter", { label: label.toLowerCase() }) : undefined);
  return (
    <div className={`space-y-2 ${className}`}>
      <AppLabel htmlFor={name} className="text-xs font-medium text-muted-foreground">
        {label} {required && <span className="text-red-500">*</span>}
      </AppLabel>
      <Controller
        control={control}
        name={name}
        render={({ field }) => (
          <AppTextarea
            {...field}
            value={field.value || ""}
            id={name}
            placeholder={resolvedPlaceholder}
            disabled={disabled}
            rows={rows}
            className={`resize-none transition-colors ${error ? "border-red-500 focus:border-red-500" : ""}`}
          />
        )}
      />
      {error && <p className="text-sm text-red-600">{t(error.message ?? "")}</p>}
    </div>
  );
}
