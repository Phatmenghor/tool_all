/* PublicNavbar: the one public header (same on every route): brand, navigation, search, favorites and the account menu. */
"use client";

import { useContext, useEffect, useState, useSyncExternalStore } from "react";
import { usePathname } from "next/navigation";
import { ChevronRight, Heart, Home, LayoutGrid, Menu, Search, Shapes, X } from "lucide-react";
import { ReactReduxContext } from "react-redux";
import { AppBadge, AppButton, AppLink } from "@/components/custom";
import { AppSheet, AppSheetContent, AppSheetTitle, AppSheetTrigger } from "@/components/custom/app-sheet";
import { PublicProfile } from "@/components/profile/public-profile";
import { BrandLogo } from "@/components/site/brand-logo";
import { CategoryMenu } from "@/components/site/category-menu";
import { CategoryTreeNav } from "@/features/categories/components/category-tree-nav";
import { useCategoryTree } from "@/features/categories/hooks/use-category-tree";
import { SearchBox } from "@/components/site/search-box";
import { ROUTES } from "@/constants/app-routes/routes";
import { useAuthState } from "@/features/auth/store/state/auth-state";
import type { RootState } from "@/redux/store";
import type { ToolSummary } from "@/features/categories";
import { useOptionalI18n } from "@/context/i18n-provider";
import { SITE_NAME } from "@/lib/site";
import { cn } from "@/lib/utils";
import type { Locale } from "@/i18n";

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

const NAV_LINK =
  "inline-flex h-[var(--control-md)] items-center gap-2 rounded-nav-item px-3.5 text-sm font-medium text-secondary-foreground transition-colors hover:bg-muted hover:text-title aria-[current=page]:bg-selected aria-[current=page]:text-selected-foreground coarse:min-h-[var(--touch-target)]";
/* Header icon buttons: 40px on phones, 44px from sm and on touch screens. */
const ICON_BUTTON = "dn-icon-btn size-10 shrink-0 rounded-full coarse:size-[var(--touch-target)] sm:size-11";
/* Grouped rows of the mobile menu. */
const GROUP = "overflow-hidden rounded-panel border border-border bg-card";
const ROW =
  "flex min-h-[3.25rem] items-center gap-3 border-b border-border px-3.5 text-[0.9375rem] font-medium text-secondary-foreground last:border-b-0 hover:bg-muted aria-[current=page]:bg-selected aria-[current=page]:text-selected-foreground";
const MENU_ICONS: Record<string, typeof Home> = {
  [ROUTES.PUBLIC.HOME]: Home,
  [ROUTES.PUBLIC.TOOLS]: LayoutGrid,
  [ROUTES.PUBLIC.CATEGORIES]: Shapes,
};

/** `locale` stays in the props for the callers; the header reads the language from the i18n context. */
export function PublicNavbar({ labels }: { labels: HeaderLabels; locale: Locale }) {
  const { t } = useOptionalI18n();
  const pathname = usePathname();
  const { isAuthenticated } = useAuthState();
  const [open, setOpen] = useState(false);
  const [searchOpenOn, setSearchOpenOn] = useState<string | null>(null);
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
    { href: ROUTES.PUBLIC.TOOLS, label: labels.tools },
    { href: ROUTES.PUBLIC.CATEGORIES, label: labels.categories },
  ];
  const isCurrent = (href: string) => pathname === href || Boolean(pathname?.startsWith(`${href}/`));
  const onFavorites = isCurrent(ROUTES.PUBLIC.FAVORITES) || isCurrent(ROUTES.ACCOUNT.FAVORITES);
  // the mobile search row closes by itself after navigating
  const searchOpen = searchOpenOn === pathname;
  // slightly more opaque once the page has moved
  const scrolled = useSyncExternalStore(
    (onChange) => {
      window.addEventListener("scroll", onChange, { passive: true });
      return () => window.removeEventListener("scroll", onChange);
    },
    () => window.scrollY > 4,
    () => false,
  );

  // Ctrl+K / Cmd+K goes to search: the visible box if there is one, else the search row
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // an editor that already used the shortcut keeps it
      if (e.defaultPrevented || e.key.toLowerCase() !== "k" || !(e.ctrlKey || e.metaKey) || e.altKey || e.shiftKey) return;
      const box = Array.from(document.querySelectorAll<HTMLInputElement>('input[role="combobox"][data-search]')).find(
        (el) => el.getClientRects().length > 0,
      );
      e.preventDefault();
      if (box) box.focus();
      else setSearchOpenOn(pathname);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [pathname]);

  return (
    <header data-scrolled={scrolled} className="pointer-events-none sticky top-0 z-40 px-3 pt-[var(--header-gap)] sm:px-6 lg:px-10">
      <div className="ui-glass pointer-events-auto relative mx-auto flex h-[calc(var(--header-height)-var(--header-gap))] w-full max-w-[85rem] items-center gap-2 rounded-header px-2.5 sm:px-5">
        <AppLink
          href="/"
          aria-label={SITE_NAME}
          className="flex h-[var(--control-md)] min-w-0 items-center coarse:min-h-[var(--touch-target)]"
        >
          {/* the wordmark goes first on narrow phones, before anything can overlap */}
          <BrandLogo
            className="gap-2 sm:gap-2.5"
            wordmarkClassName="hidden whitespace-nowrap text-[1.1875rem] min-[400px]:inline sm:text-xl"
          />
        </AppLink>

        <nav className="hidden shrink-0 items-center gap-1 md:flex lg:ml-4" aria-label={t("nav.mainNav")}>
          {nav.map((n) =>
            n.href === ROUTES.PUBLIC.CATEGORIES ? (
              <CategoryMenu key={n.href} label={n.label} current={isCurrent(n.href)} />
            ) : (
              <AppLink key={n.href} href={n.href} aria-current={isCurrent(n.href) ? "page" : undefined} className={NAV_LINK}>
                {n.label}
              </AppLink>
            ),
          )}
        </nav>

        <div className="ml-auto flex min-w-0 items-center justify-end gap-0 sm:gap-1.5">
          <div className="mr-1 hidden w-80 min-w-0 lg:block xl:w-[26rem]">
            <SearchBox placeholder={labels.search} />
          </div>
          <AppButton
            variant="ghost"
            size="icon"
            className={cn(ICON_BUTTON, "lg:hidden")}
            aria-label={t("common.search")}
            title={t("common.search")}
            aria-expanded={searchOpen}
            onClick={() => setSearchOpenOn(searchOpen ? null : pathname)}
          >
            {searchOpen ? <X className="size-5" /> : <Search className="size-5" />}
          </AppButton>
          <AppButton
            asChild
            variant="ghost"
            size="icon"
            className={cn(ICON_BUTTON, "relative", onFavorites && "bg-selected text-selected-foreground hover:bg-selected")}
          >
            <AppLink href={ROUTES.PUBLIC.FAVORITES} aria-label={favLabel} title={favLabel} aria-current={onFavorites ? "page" : undefined}>
              <Heart className={cn("size-5", onFavorites && "fill-current")} strokeWidth={1.75} aria-hidden="true" />
              {isAuthenticated && favCount > 0 && (
                <AppBadge soft aria-hidden="true" className="absolute -right-0.5 -top-0.5 px-1 text-[0.625rem] tabular-nums leading-4">
                  {favCount}
                </AppBadge>
              )}
            </AppLink>
          </AppButton>
          <PublicProfile labels={labels} />
          <AppSheet open={open} onOpenChange={setOpen}>
            <AppSheetTrigger asChild>
              <AppButton variant="ghost" size="icon" className={cn(ICON_BUTTON, "md:hidden")} aria-label={t("nav.openMenu")}>
                <Menu className="size-[1.375rem]" />
              </AppButton>
            </AppSheetTrigger>
            <AppSheetContent side="right" className="w-[20rem] max-w-[88vw] overflow-y-auto rounded-l-[24px]">
              <AppSheetTitle className="sr-only">{t("nav.menu")}</AppSheetTitle>
              <BrandLogo />
              <nav className={`mt-5 ${GROUP}`} aria-label={t("nav.mobileNav")}>
                {[{ href: ROUTES.PUBLIC.HOME, label: t("nav.home") }, ...nav].map((n) => {
                  const Icon = MENU_ICONS[n.href] ?? LayoutGrid;
                  return (
                    <AppLink
                      key={n.href}
                      href={n.href}
                      onClick={() => setOpen(false)}
                      aria-current={pathname === n.href ? "page" : undefined}
                      className={ROW}
                    >
                      <Icon className="size-5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                      <span className="min-w-0 flex-1">{n.label}</span>
                      <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                    </AppLink>
                  );
                })}
              </nav>
              {tree.length > 0 && (
                <CategoryTreeNav tree={tree} onNavigate={() => setOpen(false)} className="mt-4 border-t border-border pt-4" />
              )}
            </AppSheetContent>
          </AppSheet>
        </div>
      </div>
      {searchOpen && (
        <div className="ui-glass pointer-events-auto mx-auto mt-2 max-w-[85rem] rounded-header p-3 lg:hidden">
          <SearchBox placeholder={labels.search} autoFocus />
        </div>
      )}
    </header>
  );
}
