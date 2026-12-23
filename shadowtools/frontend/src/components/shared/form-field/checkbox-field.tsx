// src/components/shared/form-field/checkbox-field.tsx
"use client";

import React from "react";
import { Controller, Control, FieldError, FieldValues, Path } from "react-hook-form";
import { AppCheckbox } from "@/components/custom/app-checkbox";
import { AppLabel } from "@/components/custom/app-label";
import { useOptionalI18n } from "@/context/i18n-provider";

interface CheckboxFieldProps<T extends FieldValues> {
  name: Path<T>;
  label: string;
  control: Control<T>;
  error?: FieldError;
  disabled?: boolean;
  className?: string;
}

/** Checkbox bound to a react-hook-form control. */
export function CheckboxField<T extends FieldValues>({
  name,
  label,
  control,
  error,
  disabled = false,
  className = "",
}: CheckboxFieldProps<T>) {
  const { t } = useOptionalI18n();
  return (
    <div className={`space-y-2 ${className}`}>
      <Controller
        control={control}
        name={name}
        render={({ field }) => (
          <div className="flex items-center space-x-2">
            <AppCheckbox id={name} checked={field.value} onCheckedChange={field.onChange} disabled={disabled} />
            <AppLabel htmlFor={name} className="text-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70">
              {label}
            </AppLabel>
          </div>
        )}
      />
      {error && <p className="text-xs text-red-500">{t(error.message ?? "")}</p>}
    </div>
  );
}
