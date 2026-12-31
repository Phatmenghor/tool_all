/** Custom select component (common area). */
"use client";

import { useId } from "react";

import {
  AppSelectRoot as Select,
  AppSelectContent as SelectContent,
  AppSelectItem as SelectItem,
  AppSelectTrigger as SelectTrigger,
  AppSelectValue as SelectValue,
} from "@/components/custom/app-select-parts";
import { AppLabel } from "@/components/custom/app-label";
import { useOptionalI18n } from "@/context/i18n-provider";

interface SelectOption {
  value: string | undefined;
  label: string;
  disabled?: boolean;
}

interface CustomSelectProps {
  options: SelectOption[];
  value?: string;
  placeholder?: string;
  onValueChange: (value: string) => void;
  className?: string;
  disabled?: boolean;
  size?: "sm" | "md" | "lg";
  label?: string; // Add label prop
  required?: boolean; // Optional required indicator
}

export const CustomSelect: React.FC<CustomSelectProps> = ({
  options,
  value,
  placeholder,
  onValueChange,
  className = "",
  disabled = false,
  size = "md",
  label,
  required = false,
}) => {
  const { t } = useOptionalI18n();
  const shownLabel = label ?? t("common.selectOption");
  const id = useId();
  const sizeClasses = {
    sm: "text-sm",
    md: "text-sm",
    lg: "text-base",
  };

  const triggerHeights = {
    sm: "h-[var(--control-sm)]",
    md: undefined,
    lg: "h-[var(--control-lg)]",
  };

  return (
    <div className="w-full min-w-0 space-y-1">
      {shownLabel && (
        <AppLabel htmlFor={id} className="text-xs font-medium text-muted-foreground">
          {shownLabel}
          {required && <span className="ml-1 text-destructive">*</span>}
        </AppLabel>
      )}
      <Select value={value} onValueChange={onValueChange} disabled={disabled}>
        <SelectTrigger id={id} className={`w-full min-w-0 ${triggerHeights[size] ?? ""} ${sizeClasses[size]} ${className}`}>
          <SelectValue placeholder={placeholder ?? t("common.selectOption")} />
        </SelectTrigger>
        <SelectContent>
          {options.map((option) => (
            <SelectItem
              key={option.value}
              value={option.value == undefined ? "All" : option.value}
              disabled={option.disabled}
              className={sizeClasses[size]}
            >
              {option.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
};
