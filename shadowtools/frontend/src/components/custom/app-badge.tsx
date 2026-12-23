/** App badge component (custom area). */
import { Badge, type BadgeProps } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

/** Application-level Badge with Khmer-safe padding; `soft` gives the tinted count-pill look. */
export function AppBadge({ className, soft = false, ...props }: BadgeProps & { soft?: boolean }) {
  return (
    <Badge
      className={cn(
        "rounded-full px-2.5 py-0.5 text-xs font-medium leading-normal",
        soft && "border-transparent bg-primary/15 text-primary shadow-none hover:bg-primary/15",
        className,
      )}
      {...props}
    />
  );
}
