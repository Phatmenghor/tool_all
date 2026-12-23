"use client";

/* Pane frame with a thin header, plus the small action button used in pane headers. */
import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from "react";
import { cn } from "@/lib/utils";
import { AppButton } from "@/components/custom";

/** One pane: a thin header (label left, actions right) over its content. */
export function PaneFrame({
  label,
  actions,
  children,
  className,
  testId,
  hideHeader,
}: {
  label: string;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
  testId?: string;
  hideHeader?: boolean;
}) {
  return (
    <div className={cn("flex h-full min-h-0 flex-col bg-background", className)} data-testid={testId}>
      {!hideHeader && (
        <div className="flex min-h-9 shrink-0 items-center justify-between gap-2 border-b border-border/60 bg-muted/20 px-3 py-1 [container-type:inline-size]">
          <h3 className="truncate text-xs font-semibold uppercase tracking-wide text-muted-foreground">{label}</h3>
          <div className="flex shrink-0 items-center gap-0.5">{actions}</div>
        </div>
      )}
      <div className="relative min-h-0 flex-1">{children}</div>
    </div>
  );
}

/** Small icon-and-label button used in pane headers. The label hides on narrow screens and in narrow panes, but stays for screen readers. */
export const PaneButton = forwardRef<
  HTMLButtonElement,
  { icon: ReactNode; children: ReactNode; testId?: string; pressed?: boolean } & Omit<ButtonHTMLAttributes<HTMLButtonElement>, "children">
>(function PaneButton({ icon, children, testId, pressed, className, ...rest }, ref) {
  return (
    <AppButton
      bare
      ref={ref}
      type="button"
      aria-pressed={pressed}
      data-testid={testId}
      title={typeof children === "string" ? children : undefined}
      {...rest}
      className={cn(
        "inline-flex h-7 items-center gap-1.5 rounded-md px-2 text-xs font-medium text-muted-foreground outline-none transition-colors hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-primary/40 disabled:pointer-events-none disabled:opacity-40 aria-pressed:bg-primary/10 aria-pressed:text-primary motion-reduce:transition-none [&_svg]:h-3.5 [&_svg]:w-3.5",
        className,
      )}
    >
      {icon}
      <span className="sr-only sm:not-sr-only [@container(max-width:440px)]:sr-only">{children}</span>
    </AppButton>
  );
});
