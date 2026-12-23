/** Icon-only button with a required accessible label (also used as the tooltip). */
import * as React from "react";
import { AppButton, type AppButtonProps } from "./app-button";

export interface AppIconButtonProps extends Omit<AppButtonProps, "aria-label" | "leftIcon" | "rightIcon"> {
  /** Accessible name; also shown as the native tooltip. */
  label: string;
}

/* Square icon button: ghost style by default, pass `bare` plus className for custom looks. */
export const AppIconButton = React.forwardRef<HTMLButtonElement, AppIconButtonProps>(
  ({ label, variant = "ghost", size = "icon", title, children, ...props }, ref) => (
    <AppButton ref={ref} type="button" variant={variant} size={size} aria-label={label} title={title ?? label} {...props}>
      {children}
    </AppButton>
  ),
);
AppIconButton.displayName = "AppIconButton";
