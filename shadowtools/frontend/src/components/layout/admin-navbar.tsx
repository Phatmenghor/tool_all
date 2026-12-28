/* AdminNavbar: admin dashboard top bar with breadcrumbs, theme toggle and profile menu. */
"use client";

import { ChevronRight, Menu } from "lucide-react";
import { usePathname } from "next/navigation";
import { useRouter } from "@/hooks/use-router";
import { AppButton, AppLinkButton } from "@/components/custom";
import { ThemeToggle } from "@/components/site/theme-toggle";
import { AdminProfile } from "@/components/profile/admin-profile";
import { useOptionalI18n } from "@/context/i18n-provider";
import { ADMIN_LABEL_KEYS, getAdminBreadcrumbs } from "@/constants/app-routes/routes";

interface AdminNavbarProps {
  onMenuClick?: () => void;
}

/** Sticky admin top bar (menu button, translated breadcrumbs, theme toggle, profile). */
export function AdminNavbar({ onMenuClick }: AdminNavbarProps) {
  const { t } = useOptionalI18n();
  const pathname = usePathname();
  const router = useRouter();
  const breadcrumbs = getAdminBreadcrumbs(pathname).map((c) => ({ ...c, label: t(ADMIN_LABEL_KEYS[c.label] ?? c.label) }));

  return (
    <header className="sticky top-0 z-20 flex h-[var(--header-height)] items-center gap-2.5 border-b border-border bg-card/95 px-3 backdrop-blur-xl supports-[backdrop-filter]:bg-card/85 light:bg-header light:supports-[backdrop-filter]:bg-header sm:gap-3 sm:px-6">
      <div className="flex min-w-0 flex-1 items-center gap-2 sm:gap-2.5">
        <AppButton
          variant="ghost"
          size="icon"
          onClick={onMenuClick}
          className="shrink-0 rounded-lg hover:bg-primary/10 hover:text-primary md:hidden"
          aria-label={t("adminNav.toggleMenu")}
        >
          <Menu className="h-4 w-4" />
        </AppButton>

        {breadcrumbs.length > 0 && (
          <span className="truncate text-sm font-medium text-foreground sm:hidden">{breadcrumbs[breadcrumbs.length - 1]?.label}</span>
        )}

        <nav aria-label={t("adminNav.breadcrumb")} className="hidden min-w-0 items-center gap-1.5 text-sm sm:flex">
          {breadcrumbs.map((crumb, index) => {
            const isLast = index === breadcrumbs.length - 1;
            return (
              <div key={`${crumb.label}-${index}`} className="flex min-w-0 items-center gap-1.5">
                {index > 0 && <ChevronRight className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />}
                {crumb.href && !isLast ? (
                  <AppLinkButton
                    onClick={() => router.push(crumb.href!)}
                    className="min-h-[var(--control-md)] truncate coarse:min-h-[var(--touch-target)] coarse:min-w-[var(--touch-target)]"
                  >
                    {crumb.label}
                  </AppLinkButton>
                ) : (
                  <span className="truncate font-medium text-foreground">{crumb.label}</span>
                )}
              </div>
            );
          })}
        </nav>
      </div>

      <div className="flex items-center gap-2">
        <ThemeToggle />
        <AdminProfile />
      </div>
    </header>
  );
}
