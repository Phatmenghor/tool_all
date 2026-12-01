import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

/* Application-level Skeleton wrapping shadcn Skeleton. */
export function AppSkeleton({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <Skeleton className={cn("rounded-lg bg-muted/70", className)} {...props} />;
}

/* Reusable card-shaped loading skeleton for dashboard & account pages. */
export function AppCardSkeleton({ className }: { className?: string }) {
  return <AppSkeleton className={cn("h-28 w-full rounded-xl", className)} />;
}

/* Reusable grid of loading skeletons. */
export function AppGridSkeleton({
  count = 4,
  itemClassName = "h-28",
  className = "grid gap-4 sm:grid-cols-2 lg:grid-cols-4",
}: {
  count?: number;
  itemClassName?: string;
  className?: string;
}) {
  return (
    <div className={className} aria-busy="true" aria-label="Loading">
      {Array.from({ length: count }).map((_, i) => (
        <AppSkeleton key={i} className={cn("w-full rounded-xl", itemClassName)} />
      ))}
    </div>
  );
}
