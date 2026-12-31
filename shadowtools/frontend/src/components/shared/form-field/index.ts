// components/shared/form/index.ts
import type { ReactNode } from "react";
import { Control, FieldError, FieldValues, Path } from "react-hook-form";

export interface BaseFieldProps<T extends FieldValues = FieldValues> {
  name: Path<T>;
  label: string;
  control: Control<T>;
  error?: FieldError;
  disabled?: boolean;
  required?: boolean;
  className?: string;
  /** Auth screens: no asterisk; `required` goes to the input itself instead. */
  hideRequiredMark?: boolean;
}

export interface TextFieldProps<T extends FieldValues = FieldValues> extends BaseFieldProps<T> {
  type?: "text" | "email" | "tel" | "password" | "number" | "datetime-local" | "url";
  placeholder?: string;
}

export interface PasswordFieldProps<T extends FieldValues = FieldValues> extends BaseFieldProps<T> {
  placeholder?: string;
  /** Controlled visibility; without `onTogglePassword` the field keeps its own state. */
  showPassword?: boolean;
  onTogglePassword?: () => void;
  /** Defaults to "current-password" for a field named currentPassword, else "new-password". */
  autoComplete?: "current-password" | "new-password";
  /** Sits opposite the label, for example the "Forgot password?" link. */
  labelAction?: ReactNode;
  /** Short requirement text, replaced by the error message when there is one. */
  hint?: string;
}

export interface SelectFieldProps<T extends FieldValues = FieldValues> extends BaseFieldProps<T> {
  options: Array<{ value: string; label: string }>;
  placeholder?: string;
  onValueChange?: (value: string) => void;
}

export { TextField } from "./text-field";
export { PasswordField } from "./password-field";
export { DateField } from "./date-field";
export { TextareaField } from "./text-area-field";
export { SelectField } from "./select-field";

export interface TextareaFieldProps<T extends FieldValues = FieldValues> extends BaseFieldProps<T> {
  placeholder?: string;
  rows?: number;
}
