/* Small labelled field helpers so every admin edit modal looks like the Users / Roles ones. */
"use client";

import type { ReactNode } from "react";
import { AppInput } from "@/components/custom";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

const labelCls = "text-xs font-medium text-foreground/80";

/** Groups a form control with its label and optional hint. */
export function FieldShell({
  id,
  label,
  required,
  hint,
  className,
  children,
}: {
  id?: string;
  label: string;
  required?: boolean;
  hint?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div className={`space-y-2 ${className ?? ""}`}>
      <Label htmlFor={id} className={`block ${labelCls}`}>
        {label} {required && <span className="ml-1 text-destructive">*</span>}
      </Label>
      {children}
      {hint}
    </div>
  );
}

/** Renders a labeled single-line admin form field. */
export function TextInput({
  id,
  label,
  value,
  onChange,
  disabled,
  placeholder,
  required,
  className,
  type = "text",
  min,
  max,
  step,
  lang,
  hint,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (v: string) => void;
  disabled?: boolean;
  placeholder?: string;
  required?: boolean;
  className?: string;
  type?: string;
  min?: number;
  max?: number;
  step?: number;
  lang?: string;
  hint?: ReactNode;
}) {
  return (
    <FieldShell
      id={id}
      label={label}
      required={required}
      className={className}
      hint={
        hint ? (
          <p className="text-xs text-muted-foreground">{hint}</p>
        ) : undefined
      }
    >
      <AppInput
        id={id}
        type={type}
        min={min}
        max={max}
        step={step}
        lang={lang}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        disabled={disabled}
        placeholder={placeholder ?? `Enter ${label.toLowerCase()}`}
        autoComplete="off"
        className="h-10"
      />
    </FieldShell>
  );
}

/** Renders a labeled multiline field with an optional character count. */
export function TextArea({
  id,
  label,
  value,
  onChange,
  disabled,
  placeholder,
  required,
  rows = 3,
  max = 1000,
  showCount = true,
  className,
  readOnly,
  hint,
  textareaClassName,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (v: string) => void;
  disabled?: boolean;
  placeholder?: string;
  required?: boolean;
  rows?: number;
  max?: number;
  showCount?: boolean;
  className?: string;
  readOnly?: boolean;
  /** Replaces the default "n/max" counter. */
  hint?: ReactNode;
  textareaClassName?: string;
}) {
  const counter = showCount ? (
    <p className="text-right text-xs text-muted-foreground">
      {value.length}/{max}
    </p>
  ) : undefined;
  return (
    <FieldShell
      id={id}
      label={label}
      required={required}
      className={className}
      hint={hint ?? counter}
    >
      <Textarea
        id={id}
        rows={rows}
        maxLength={max}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        disabled={disabled}
        readOnly={readOnly}
        placeholder={placeholder ?? `Enter ${label.toLowerCase()}`}
        className={textareaClassName}
      />
    </FieldShell>
  );
}
