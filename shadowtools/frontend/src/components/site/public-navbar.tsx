/* PublicNavbar: slim public header with navigation, search, language, theme and the account menu. */
"use client";

import { useContext, useState, useSyncExternalStore } from "react";
import { usePathname } from "next/navigation";
import { Heart, Menu, Zap } from "lucide-react";
import { ReactReduxContext } from "react-redux";
import { AppBadge, AppButton, AppLink } from "@/components/custom";
import { AppSheet, AppSheetContent, AppSheetTitle, AppSheetTrigger } from "@/components/custom/app-sheet";
import { PublicProfile } from "@/components/profile/public-profile";
import { CategoryMenu } from "@/components/site/category-menu";
import { CategoryTreeNav } from "@/features/categories/components/category-tree-nav";
import { useCategoryTree } from "@/features/categories/hooks/use-category-tree";
import { SearchBox } from "@/components/site/search-box";
import { LocaleSwitcher } from "@/components/site/locale-switcher";
import { ThemeToggle } from "@/components/site/theme-toggle";
import { ROUTES } from "@/constants/app-routes/routes";
import { useAuthState } from "@/features/auth/store/state/auth-state";
import type { RootState } from "@/redux/store";
import type { ToolSummary } from "@/features/categories";
import { useOptionalI18n } from "@/context/i18n-provider";
import { Locale } from "@/i18n";
import { SITE_NAME } from "@/lib/site";

export interface HeaderLabels {
  tools: string;
  categories: string;
  history: string;
  favorites?: string;
  signIn: string;
  signOut: string;
  search: string;
}

const EMPTY_FAVS: ToolSummary[] = [];
const noopSub = () => () => {};

export function PublicNavbar({ labels, locale }: { labels: HeaderLabels; locale: Locale }) {
  const { t } = useOptionalI18n();
  const pathname = usePathname();
  const { isAuthenticated } = useAuthState();
  const [open, setOpen] = useState(false);
  const { tree } = useCategoryTree(open);
  const reduxCtx = useContext(ReactReduxContext);
  const store = reduxCtx?.store;
  const favCount = useSyncExternalStore(
    store ? store.subscribe : noopSub,
    () => (store ? ((store.getState() as RootState).account?.favorites?.length ?? 0) : EMPTY_FAVS.length),
    () => 0,
  );

  const favLabel = labels.favorites || t("nav.favorites");
  const nav = [
    { href: ROUTES.PUBLIC.TOOLS, label: labels.tools, badge: 0, isFav: false },
    { href: ROUTES.PUBLIC.CATEGORIES, label: labels.categories, badge: 0, isFav: false },
    { href: ROUTES.PUBLIC.FAVORITES, label: favLabel, badge: isAuthenticated ? favCount : 0, isFav: true },
  ];

  return (
    <header className="sticky top-0 z-40 border-b border-border/60 bg-background/80 backdrop-blur-xl light:border-border light:bg-header">
      <div className="mx-auto flex h-[var(--header-height)] w-full light:h-[calc(var(--header-height)-1px)] max-w-6xl items-center gap-1.5 px-3 sm:gap-3 sm:px-6 lg:px-8">
        <AppSheet open={open} onOpenChange={setOpen}>
          <AppSheetTrigger asChild>
            <AppButton variant="ghost" size="icon" className="md:hidden" aria-label={t("nav.openMenu")}>
              <Menu className="h-5 w-5" />
            </AppButton>
          </AppSheetTrigger>
          <AppSheetContent side="left" className="w-72 overflow-y-auto">
            <AppSheetTitle className="sr-only">{t("nav.menu")}</AppSheetTitle>
            <div className="mt-12">
              <SearchBox placeholder={labels.search} />
            </div>
            <nav className="mt-4 flex flex-col gap-1" aria-label={t("nav.mobileNav")}>
              {nav.map((n) => (
                <AppLink
                  key={n.href}
                  href={n.href}
                  onClick={() => setOpen(false)}
                  aria-current={pathname === n.href ? "page" : undefined}
                  className="flex h-[var(--control-md)] items-center justify-between rounded-xl px-3 text-sm font-medium hover:bg-accent aria-[current=page]:bg-accent light:aria-[current=page]:bg-selected coarse:min-h-[var(--touch-target)]"
                >
                  <span className="inline-flex items-center gap-2">
                    {n.isFav && <Heart className="h-4 w-4" aria-hidden="true" />}
                    {n.label}
                  </span>
                  {n.badge > 0 && (
                    <AppBadge soft className="px-2 font-medium tabular-nums">
                      {n.badge}
                    </AppBadge>
                  )}
                </AppLink>
              ))}
            </nav>
            <div className="mt-4 flex items-center gap-2 border-t border-border pt-3 min-[480px]:hidden">
              <LocaleSwitcher current={locale} />
              <ThemeToggle />
            </div>
            {tree.length > 0 && (
              <CategoryTreeNav tree={tree} onNavigate={() => setOpen(false)} className="mt-4 border-t border-border/60 pt-4" />
            )}
          </AppSheetContent>
        </AppSheet>

        <AppLink
          href="/"
          className="flex h-[var(--control-md)] min-w-0 items-center gap-1.5 font-medium tracking-tight coarse:min-h-[var(--touch-target)] coarse:min-w-[var(--touch-target)]"
        >
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-primary text-primary-foreground">
            <Zap className="h-4 w-4 fill-current" aria-hidden="true" />
          </span>
          <span className="truncate text-base">{SITE_NAME}</span>
        </AppLink>

        <nav className="ml-3 hidden items-center gap-1 md:flex" aria-label={t("nav.mainNav")}>
          {nav.map((n) =>
            n.href === ROUTES.PUBLIC.CATEGORIES ? (
              <CategoryMenu key={n.href} label={n.label} current={pathname === n.href || pathname?.startsWith(`${n.href}/`)} />
            ) : (
              <AppLink
                key={n.href}
                href={n.href}
                aria-current={pathname === n.href ? "page" : undefined}
                className="inline-flex h-[var(--control-md)] items-center gap-1.5 rounded-full px-3.5 text-sm font-medium text-muted-foreground transition hover:bg-accent hover:text-foreground aria-[current=page]:bg-accent light:aria-[current=page]:bg-selected aria-[current=page]:text-foreground coarse:min-h-[var(--touch-target)]"
              >
                {n.isFav && <Heart className="h-3.5 w-3.5" aria-hidden="true" />}
                <span>{n.label}</span>
                {n.badge > 0 && (
                  <AppBadge soft className="px-1.5 text-xs font-medium tabular-nums leading-none">
                    {n.badge}
                  </AppBadge>
                )}
              </AppLink>
            ),
          )}
        </nav>

        {pathname !== ROUTES.PUBLIC.TOOLS && pathname !== ROUTES.PUBLIC.CATEGORIES && (
          <div className="ml-auto hidden w-full max-w-xs lg:block">
            <SearchBox placeholder={labels.search} />
          </div>
        )}

        <div className="ml-auto flex shrink-0 items-center gap-1 sm:gap-1.5 lg:ml-2">
          <AppLink
            href={ROUTES.PUBLIC.FAVORITES}
            title={favLabel}
            aria-label={favLabel}
            className="relative inline-flex h-[var(--control-md)] w-[var(--control-md)] items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground coarse:min-h-[var(--touch-target)] coarse:min-w-[var(--touch-target)] max-[479px]:hidden md:hidden"
          >
            <Heart className="h-4 w-4" aria-hidden="true" />
            {isAuthenticated && favCount > 0 && (
              <span className="absolute -right-0.5 -top-0.5 inline-flex h-4 min-w-[16px] items-center justify-center rounded-full bg-error px-1 text-xs font-medium tabular-nums leading-none text-error-foreground">
                {favCount > 99 ? "99+" : favCount}
              </span>
            )}
          </AppLink>
          <div className="hidden items-center gap-1 min-[480px]:flex">
            <LocaleSwitcher current={locale} />
            <ThemeToggle />
          </div>

          {isAuthenticated ? (
            <PublicProfile labels={labels} />
          ) : (
            <AppButton asChild className="whitespace-nowrap rounded-full light:rounded-lg px-2.5 text-xs sm:px-5 sm:text-sm">
              <AppLink href={ROUTES.AUTH.LOGIN}>{labels.signIn}</AppLink>
            </AppButton>
          )}
        </div>
      </div>
    </header>
  );
}
