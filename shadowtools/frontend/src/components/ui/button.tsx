/** Button component (ui area). */
import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { Loader2 } from "lucide-react";

import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "ui-hit-target inline-flex cursor-pointer select-none items-center justify-center gap-2 whitespace-nowrap rounded-control border border-transparent text-sm font-semibold transition-[color,background-color,border-color,transform] active:scale-[0.98] motion-reduce:active:scale-100 disabled:cursor-not-allowed disabled:opacity-45 coarse:min-h-[var(--touch-target)] coarse:min-w-[var(--touch-target)] [&_svg]:pointer-events-none [&_svg]:size-[1.125rem] [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        default: "bg-primary text-primary-foreground hover:bg-[hsl(var(--primary-hover))] active:bg-[hsl(var(--primary-active))]",
        destructive: "bg-destructive text-destructive-foreground hover:bg-[hsl(var(--destructive-hover))]",
        outline: "border-border-strong bg-card text-foreground hover:border-border-hover hover:bg-card-hover",
        secondary: "bg-secondary text-secondary-foreground hover:bg-[hsl(var(--secondary-hover))]",
        soft: "bg-accent text-accent-foreground hover:bg-[hsl(var(--accent-hover))]",
        ghost: "text-muted-foreground hover:bg-muted/70 hover:text-foreground",
        link: "text-link underline-offset-4 hover:underline",
      },
      size: {
        default: "h-[var(--control-md)] px-4 text-sm",
        sm: "h-[var(--control-sm)] rounded-control-sm px-3 text-sm [&_svg]:size-4",
        lg: "h-[var(--control-lg)] rounded-control-lg px-6 text-base",
        icon: "h-[var(--control-md)] w-[var(--control-md)]",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  },
);

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement>, VariantProps<typeof buttonVariants> {
  asChild?: boolean;
  loading?: boolean;
  loadingText?: string;
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, loading = false, loadingText, disabled, children, ...props }, ref) => {
    if (asChild) {
      return (
        <Slot className={cn(buttonVariants({ variant, size, className }))} ref={ref} {...props}>
          {children}
        </Slot>
      );
    }

    return (
      <button
        className={cn(buttonVariants({ variant, size, className }))}
        ref={ref}
        disabled={Boolean(disabled || loading)}
        aria-busy={loading || undefined}
        data-loading={loading ? "true" : undefined}
        {...props}
      >
        {loading && <Loader2 className="h-4 w-4 shrink-0 animate-spin" aria-hidden="true" />}
        {loading && loadingText ? loadingText : children}
      </button>
    );
  },
);
Button.displayName = "Button";

export { Button, buttonVariants };
