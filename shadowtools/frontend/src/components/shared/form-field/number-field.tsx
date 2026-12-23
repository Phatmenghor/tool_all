// src/components/shared/form-field/number-field.tsx
"use client";

import React from "react";
import { Controller, Control, FieldError, FieldValues, Path } from "react-hook-form";
import { AppInput } from "@/components/custom/app-input";
import { AppLabel } from "@/components/custom/app-label";
import { useOptionalI18n } from "@/context/i18n-provider";

interface NumberFieldProps<T extends FieldValues> {
  name: Path<T>;
  label: string;
  control: Control<T>;
  error?: FieldError;
  disabled?: boolean;
  required?: boolean;
  placeholder?: string;
  className?: string;
  min?: number;
  max?: number;
  step?: number;
}

/** Number input bound to a react-hook-form control. */
export function NumberField<T extends FieldValues>({
  name,
  label,
  control,
  error,
  disabled = false,
  required = false,
  placeholder,
  className = "",
  min,
  max,
  step,
}: NumberFieldProps<T>) {
  const { t } = useOptionalI18n();
  const resolvedPlaceholder = placeholder ?? (label ? t("common.enter", { label: label.toLowerCase() }) : undefined);
  return (
    <div className={`space-y-2 ${className}`}>
      <AppLabel htmlFor={name} className="text-xs font-medium text-muted-foreground">
        {label} {required && <span className="ml-1 text-red-500">*</span>}
      </AppLabel>
      <Controller
        control={control}
        name={name}
        render={({ field }) => (
          <AppInput
            {...field}
            id={name}
            type="number"
            placeholder={resolvedPlaceholder}
            disabled={disabled}
            min={min}
            max={max}
            step={step}
            onChange={(e) => field.onChange(e.target.value === "" ? undefined : parseFloat(e.target.value))}
            value={field.value ?? ""}
            autoComplete="off"
            className={`transition-colors ${disabled ? "bg-muted/50" : ""} ${error ? "border-red-500 focus:border-red-500" : ""}`}
          />
        )}
      />
      {error && <p className="text-xs text-red-500">{t(error.message ?? "")}</p>}
    </div>
  );
}
