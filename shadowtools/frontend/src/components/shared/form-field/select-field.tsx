"use client";

/** Select field component (form field area). */
import React from "react";
import { Controller, FieldValues } from "react-hook-form";
import { AppLabel } from "@/components/custom/app-label";
import {
  AppSelectRoot as Select,
  AppSelectContent as SelectContent,
  AppSelectItem as SelectItem,
  AppSelectTrigger as SelectTrigger,
  AppSelectValue as SelectValue,
} from "@/components/custom/app-select-parts";
import { SelectFieldProps } from ".";
import { useOptionalI18n } from "@/context/i18n-provider";

/** Select bound to a react-hook-form control. */
export function SelectField<T extends FieldValues = FieldValues>({
  name,
  label,
  control,
  error,
  disabled = false,
  required = false,
  options,
  placeholder,
  onValueChange,
  className = "",
}: SelectFieldProps<T>) {
  const { t } = useOptionalI18n();
  return (
    <div className={`space-y-2 ${className}`}>
      <AppLabel htmlFor={name} className="text-xs font-medium text-muted-foreground">
        {label} {required && <span className="text-red-500">*</span>}
      </AppLabel>
      <Controller
        control={control}
        name={name}
        render={({ field }) => {
          // Handle array values (for roles field)
          const currentValue = Array.isArray(field.value) ? field.value[0] || "" : field.value || "";

          return (
            <Select
              value={currentValue}
              onValueChange={(value) => {
                if (onValueChange) {
                  onValueChange(value);
                } else {
                  field.onChange(value);
                }
              }}
              disabled={disabled}
            >
              <SelectTrigger className={`transition-colors ${error ? "border-red-500 focus:border-red-500" : ""}`}>
                <SelectValue placeholder={placeholder ?? t("common.selectOption")} />
              </SelectTrigger>
              <SelectContent>
                {options.map((option) => (
                  <SelectItem key={option.value} value={option.value}>
                    {option.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          );
        }}
      />
      {error && <p className="text-sm text-red-600">{t(error.message ?? "")}</p>}
    </div>
  );
}
