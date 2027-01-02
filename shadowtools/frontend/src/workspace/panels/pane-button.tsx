"use client";

/* The small action button used in pane headers. */
import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from "react";
import { cn } from "@/lib/utils";
import { AppButton } from "@/components/custom";

/** Small icon-and-label button used in pane headers. The label hides on narrow screens and in narrow panes, but stays for screen readers. */
export const PaneButton = forwardRef<
  HTMLButtonElement,
  { icon: ReactNode; children: ReactNode; testId?: string; pressed?: boolean } & Omit<ButtonHTMLAttributes<HTMLButtonElement>, "children">
>(function PaneButton({ icon, children, testId, pressed, className, title, ...rest }, ref) {
  return (
    <AppButton
      bare
      ref={ref}
      type="button"
      aria-pressed={pressed}
      data-testid={testId}
      title={title ?? (typeof children === "string" ? children : undefined)}
      aria-label={typeof children === "string" ? children : undefined}
      {...rest}
      className={cn(
        "inline-flex min-h-[var(--control-sm)] shrink-0 items-center gap-1.5 rounded-lg px-2.5 text-sm font-medium text-secondary-foreground outline-none transition-colors hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-40 aria-pressed:bg-selected aria-pressed:text-selected-foreground coarse:min-h-[var(--touch-target)] motion-reduce:transition-none [&_svg]:h-4 [&_svg]:w-4",
        className,
      )}
    >
      {icon}
      <span className="sr-only sm:not-sr-only [@container(max-width:35rem)]:sr-only">{children}</span>
    </AppButton>
  );
});
