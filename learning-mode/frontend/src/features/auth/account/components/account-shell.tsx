/* Customer account shell: navbar, cover + avatar hero and the Information / Favorites / History tabs around the page content.
 * Separate from the admin profile so public profile clicks always open this customer profile. */
"use client";

import { ReactNode, useEffect } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useRouter } from "@/hooks/use-router";
import { PublicNavbar } from "@/components/site/public-navbar";
import { ProfileHero } from "@/features/auth/account/components/profile-hero";
import { AccountPageSkeleton } from "@/components/custom";
import { ROUTES } from "@/constants/app-routes/routes";
import { useOptionalI18n } from "@/context/i18n-provider";
import { selectFavorites } from "@/features/auth/account/store/selectors/account-selectors";
import { useAuthState } from "@/features/auth/store/state/auth-state";
import { useAppSelector } from "@/redux/store";
import { hasAuthSession } from "@/utils/local-storage/token";
import { cn } from "@/lib/utils";

/** Account area frame (client): redirects visitors without a session, shows the hero and tab bar. */
export function AccountShell({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const { t, locale } = useOptionalI18n();
  const { isAuthenticated, currentUser } = useAuthState();
  const favoriteCount = useAppSelector(selectFavorites).length;

  useEffect(() => {
    if (!hasAuthSession()) {
      router.replace(`${ROUTES.AUTH.LOGIN}?next=${encodeURIComponent(pathname)}`);
    }
  }, [router, pathname]);

  const tabs = [
    { href: ROUTES.ACCOUNT.INDEX, label: t("account.tabInfo"), count: 0 },
    { href: ROUTES.ACCOUNT.FAVORITES, label: t("account.tabFavorites"), count: favoriteCount },
    { href: ROUTES.ACCOUNT.HISTORY, label: t("account.tabHistory"), count: 0 },
  ];

  const navLabels = {
    tools: t("nav.tools"),
    categories: t("nav.categories"),
    favorites: t("nav.favorites"),
    history: t("nav.history"),
    signIn: t("nav.signIn"),
    signOut: t("nav.signOut"),
    search: t("hero.searchPlaceholder"),
  };

  return (
    <div className="public-shell min-h-screen">
      <PublicNavbar labels={navLabels} locale={locale} />
      <main id="main" className="mx-auto w-full max-w-5xl pb-16 sm:px-6 lg:px-8">
        {isAuthenticated && currentUser ? (
          <>
            <ProfileHero />

            <nav
              aria-label={t("account.navLabel")}
              className="scrollbar-hide mx-4 mt-4 flex gap-1 overflow-x-auto border-t border-border pt-1 sm:mx-0"
            >
              {tabs.map(({ href, label, count }) => {
                const active = href === ROUTES.ACCOUNT.INDEX ? pathname === href : pathname.startsWith(href);
                return (
                  <Link
                    key={href}
                    href={href}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "relative inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg px-4 py-3 text-sm font-medium transition-colors",
                      active
                        ? "text-primary after:absolute after:inset-x-3 after:-bottom-px after:h-[3px] after:rounded-full after:bg-primary"
                        : "text-muted-foreground hover:bg-muted hover:text-foreground",
                    )}
                  >
                    <span>{label}</span>
                    {count > 0 && (
                      <span className="rounded-full bg-primary/15 px-1.5 py-0.5 text-xs font-medium tabular-nums leading-none text-primary">
                        {count}
                      </span>
                    )}
                  </Link>
                );
              })}
            </nav>

            <section className="px-4 pt-6 sm:px-0">{children}</section>
          </>
        ) : (
          <AccountPageSkeleton />
        )}
      </main>
    </div>
  );
}
