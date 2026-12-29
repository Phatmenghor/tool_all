"use client";
/* Application-level Skeleton components with animated layouts for public and admin pages. */
import { useOptionalI18n } from "@/context/i18n-provider";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

/* Application-level Skeleton wrapping shadcn Skeleton with smooth shimmer sweep. */
export function AppSkeleton({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <Skeleton className={cn("skeleton-shimmer rounded-lg bg-muted/75", className)} {...props} />;
}

/* Reusable grid of loading skeletons. */
export function AppGridSkeleton({
  count = 4,
  itemClassName = "h-28",
  className = "grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4",
}: {
  count?: number;
  itemClassName?: string;
  className?: string;
}) {
  const { t } = useOptionalI18n();
  return (
    <div className={className} aria-busy="true" aria-label={t("sharedUi.loading")}>
      {Array.from({ length: count }).map((_, i) => (
        <AppSkeleton key={i} className={cn("w-full rounded-xl", itemClassName)} />
      ))}
    </div>
  );
}

/* Full animated skeleton matching a ToolCard (icon, title, description, badge). */
function ToolCardSkeleton() {
  return (
    <div className="flex h-full flex-col justify-between gap-3 rounded-xl border border-border/70 bg-card p-3.5 shadow-sm sm:p-4">
      <div className="flex items-start gap-2.5">
        <AppSkeleton className="h-9 w-9 shrink-0 rounded-lg" />
        <div className="min-w-0 flex-1 space-y-2">
          <AppSkeleton className="h-4 w-3/4 rounded-md" />
          <AppSkeleton className="h-3 w-full rounded-md" />
          <AppSkeleton className="h-3 w-2/3 rounded-md" />
        </div>
      </div>
      <div className="flex items-center justify-between pt-1">
        <AppSkeleton className="h-5 w-14 rounded-full" />
        <AppSkeleton className="h-6 w-6 rounded-full" />
      </div>
    </div>
  );
}

/* Full animated grid of ToolCardSkeleton items. */
export function ToolGridSkeleton({ count = 12 }: { count?: number }) {
  const { t } = useOptionalI18n();
  return (
    <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4" aria-busy="true" aria-label={t("sharedUi.loadingTools")}>
      {Array.from({ length: count }).map((_, i) => (
        <ToolCardSkeleton key={i} />
      ))}
    </div>
  );
}

/* Full animated grid of CategoryCard skeletons. */
export function CategoryGridSkeleton({ count = 8 }: { count?: number }) {
  const { t } = useOptionalI18n();
  return (
    <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4" aria-busy="true" aria-label={t("sharedUi.loadingCategories")}>
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="flex items-center gap-2.5 rounded-xl border border-border/70 bg-card p-3 shadow-sm sm:p-3.5">
          <AppSkeleton className="h-9 w-9 shrink-0 rounded-lg" />
          <div className="min-w-0 flex-1 space-y-1.5">
            <AppSkeleton className="h-4 w-2/3 rounded-md" />
            <AppSkeleton className="h-3 w-1/2 rounded-md" />
          </div>
        </div>
      ))}
    </div>
  );
}

/* Full animated hero banner skeleton for the home page. */
export function HeroSkeleton() {
  const { t } = useOptionalI18n();
  return (
    <section
      className="overflow-hidden rounded-[20px] border border-border/70 bg-card/60 px-5 py-7 shadow-sm sm:px-8 sm:py-9 lg:px-10 lg:py-10"
      aria-busy="true"
      aria-label={t("sharedUi.loadingHero")}
    >
      <div className="grid items-center gap-6 lg:grid-cols-12 lg:gap-8">
        <div className="space-y-5 lg:col-span-7">
          <AppSkeleton className="h-10 w-4/5 rounded-xl sm:h-12" />
          <AppSkeleton className="h-5 w-full max-w-xl rounded-lg" />
          <AppSkeleton className="h-5 w-3/4 max-w-lg rounded-lg" />
          <AppSkeleton className="h-12 w-full max-w-xl rounded-full" />
          <div className="flex flex-wrap gap-4 pt-1">
            <AppSkeleton className="h-4 w-24 rounded-md" />
            <AppSkeleton className="h-4 w-24 rounded-md" />
            <AppSkeleton className="h-4 w-28 rounded-md" />
          </div>
        </div>
        <div className="lg:col-span-5">
          <AppSkeleton className="mx-auto aspect-[4/3] w-full max-w-sm rounded-2xl lg:max-w-md" />
        </div>
      </div>
    </section>
  );
}

/* Full animated workspace skeleton for individual PDF tool pages. */
export function ToolWorkspaceSkeleton() {
  const { t } = useOptionalI18n();
  return (
    <div className="space-y-8" aria-busy="true" aria-label={t("sharedUi.loadingWorkspace")}>
      <div className="space-y-3">
        <AppSkeleton className="h-4 w-48 rounded-md" />
        <AppSkeleton className="h-9 w-72 rounded-xl" />
        <AppSkeleton className="h-5 w-full max-w-2xl rounded-lg" />
      </div>
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <AppSkeleton className="h-64 w-full rounded-2xl lg:col-span-2" />
        <AppSkeleton className="h-64 w-full rounded-2xl" />
      </div>
    </div>
  );
}

/* Full animated skeleton for account pages while session restores. */
export function AccountPageSkeleton() {
  const { t } = useOptionalI18n();
  return (
    <div className="space-y-6" aria-busy="true" aria-label={t("sharedUi.loadingAccount")}>
      <div className="space-y-2">
        <AppSkeleton className="h-7 w-44 rounded-lg" />
        <AppSkeleton className="h-4 w-72 rounded-md" />
      </div>
      <AppGridSkeleton count={3} className="grid grid-cols-1 gap-4 sm:grid-cols-3" itemClassName="h-24" />
      <AppSkeleton className="h-48 w-full rounded-2xl" />
    </div>
  );
}
