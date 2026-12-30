"use client";

/** Text field component (form field area). */
import { Control, Controller, FieldError, FieldValues, Path } from "react-hook-form";
import { AppInput } from "@/components/custom/app-input";
import { AppLabel } from "@/components/custom/app-label";
import { useOptionalI18n } from "@/context/i18n-provider";

interface TextFieldProps<T extends FieldValues = FieldValues> {
  name: Path<T>;
  label: string;
  control: Control<T>;
  error?: FieldError;
  disabled?: boolean;
  required?: boolean;
  type?: "text" | "email" | "tel" | "password" | "number" | "datetime-local" | "date" | "url";
  placeholder?: string;
  autoComplete?: string;
  className?: string;
  hideRequiredMark?: boolean;
}

/** Text input bound to a react-hook-form control. */
export function TextField<T extends FieldValues = FieldValues>({
  name,
  label,
  control,
  error,
  disabled = false,
  required = false,
  type = "text",
  placeholder,
  autoComplete = "off",
  className = "",
  hideRequiredMark = false,
}: TextFieldProps<T>) {
  const { t } = useOptionalI18n();
  const resolvedPlaceholder = placeholder ?? (label ? t("common.enter", { label: label.toLowerCase() }) : undefined);
  return (
    <div className={`space-y-2 ${className}`}>
      <AppLabel htmlFor={name} className="text-xs font-medium text-muted-foreground">
        {label} {required && !hideRequiredMark && <span className="ml-1 text-destructive">*</span>}
      </AppLabel>
      <Controller
        control={control}
        name={name}
        render={({ field }) => (
          <AppInput
            {...field}
            value={field.value || ""}
            id={name}
            type={type}
            placeholder={resolvedPlaceholder}
            disabled={disabled}
            autoComplete={autoComplete}
            required={hideRequiredMark && required}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? `${name}-error` : undefined}
            className={`transition-colors ${disabled ? "bg-muted/50" : ""} ${error ? "border-destructive focus:border-destructive" : ""}`}
          />
        )}
      />
      {error && (
        <p id={`${name}-error`} className="text-xs text-destructive">
          {t(error.message ?? "")}
        </p>
      )}
    </div>
  );
}
