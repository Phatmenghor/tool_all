/* Account area, Facebook-profile style: cover photo, overlapping avatar, name, tabs. Photos are uploaded to the API. */
"use client";

import { ReactNode, useEffect } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useRouter } from "@/hooks/use-router";
import { PublicNavbar } from "@/components/site/public-navbar";
import { ProfileHero } from "@/components/profile/profile-hero";
import { AccountPageSkeleton } from "@/components/custom";
import { ROUTES } from "@/constants/app-routes/routes";
import { useAuthState } from "@/redux/features/auth/store/state/auth-state";
import { hasAuthSession } from "@/utils/local-storage/token";
import { canAccessAdmin } from "@/lib/access";
import { cn } from "@/lib/utils";

const TABS = [
  { href: ROUTES.ACCOUNT.INDEX, label: "Information" },
  { href: ROUTES.ACCOUNT.HISTORY, label: "History" },
  { href: ROUTES.ACCOUNT.FAVORITES, label: "Saved tools" },
];

const LABELS = { tools: "All tools", categories: "Categories", history: "My History", signIn: "Sign in", signOut: "Sign out", search: "Search tools" };

export default function AccountLayout({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const { isAuthenticated, currentUser } = useAuthState();

  const staff = canAccessAdmin(currentUser);
  useEffect(() => {
    if (!hasAuthSession()) router.replace(`${ROUTES.AUTH.LOGIN}?next=${encodeURIComponent(pathname)}`);
    else if (staff) router.replace(ROUTES.DASHBOARD.PROFILE); // staff have their own profile inside the admin console
  }, [router, pathname, staff]);


  return (
    <div className="public-shell min-h-screen">
      <PublicNavbar labels={LABELS} locale="en" />
      <main id="main" className="mx-auto w-full max-w-5xl pb-16 sm:px-6 lg:px-8">
        {isAuthenticated && currentUser && !staff ? (
          <>
            <ProfileHero />

            <nav aria-label="Account" className="scrollbar-hide mx-4 mt-4 flex gap-1 overflow-x-auto border-t border-border pt-1 sm:mx-0">
              {TABS.map(({ href, label }) => {
                const active = href === ROUTES.ACCOUNT.INDEX ? pathname === href : pathname.startsWith(href);
                return (
                  <Link
                    key={href}
                    href={href}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "relative whitespace-nowrap rounded-lg px-4 py-3 text-sm font-semibold transition-colors",
                      active ? "text-primary after:absolute after:inset-x-3 after:-bottom-px after:h-[3px] after:rounded-full after:bg-primary" : "text-muted-foreground hover:bg-muted"
                    )}
                  >
                    {label}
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
