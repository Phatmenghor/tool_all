"use client";

import { ReactNode, useEffect } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Clock, CreditCard, Heart, LayoutDashboard, Settings } from "lucide-react";
import { SiteHeader } from "@/components/site/site-header";
import Loading from "@/components/shared/common/loading";
import { ROUTES } from "@/constants/app-routes/routes";
import { useAuthState } from "@/redux/features/auth/store/state/auth-state";
import { getToken } from "@/utils/local-storage/token";
import { cn } from "@/lib/utils";

const NAV = [
  { href: ROUTES.ACCOUNT.INDEX, label: "Usage", icon: LayoutDashboard },
  { href: ROUTES.ACCOUNT.HISTORY, label: "History", icon: Clock },
  { href: ROUTES.ACCOUNT.FAVORITES, label: "Saved tools", icon: Heart },
  { href: ROUTES.ACCOUNT.SETTINGS, label: "Settings", icon: Settings },
];

const LABELS = { tools: "All tools", categories: "Categories", history: "My History", signIn: "Sign in", dashboard: "Dashboard", signOut: "Sign out", search: "Search tools" };

export default function AccountLayout({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const { isAuthenticated, currentUser } = useAuthState();

  useEffect(() => {
    if (!getToken()) router.replace(`${ROUTES.AUTH.LOGIN}?next=${encodeURIComponent(pathname)}`);
  }, [router, pathname]);

  return (
    <div className="public-shell min-h-screen">
      <SiteHeader labels={LABELS} locale="en" />
      <main id="main" className="mx-auto grid w-full max-w-[1600px] gap-8 px-4 py-8 sm:px-6 md:grid-cols-[240px_1fr] lg:px-10">
        <nav aria-label="Account" className="flex gap-1 overflow-x-auto md:flex-col">
          {NAV.map(({ href, label, icon: Icon }) => (
            <Link key={href} href={href} aria-current={pathname === href ? "page" : undefined}
              className={cn("flex items-center gap-2 whitespace-nowrap rounded-md px-3 py-2 text-sm hover:bg-accent", pathname === href && "bg-primary/10 font-medium text-primary")}>
              <Icon className="h-4 w-4" aria-hidden="true" /> {label}
            </Link>
          ))}
        </nav>
        <section>{isAuthenticated && currentUser ? children : <Loading />}</section>
      </main>
    </div>
  );
}
