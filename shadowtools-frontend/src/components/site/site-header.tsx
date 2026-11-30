"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { History, LayoutDashboard, LogOut, Menu, User, Zap } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { SearchBox } from "@/components/site/search-box";
import { LocaleSwitcher } from "@/components/site/locale-switcher";
import { ThemeToggle } from "@/components/site/theme-toggle";
import { ROUTES } from "@/constants/app-routes/routes";
import { useAuthState } from "@/redux/features/auth/store/state/auth-state";
import { logoutService } from "@/redux/features/auth/store/thunks/auth-thunks";
import { Locale } from "@/i18n";
import { SITE_NAME } from "@/lib/site";

export interface HeaderLabels {
  tools: string;
  categories: string;
  history: string;
  signIn: string;
  dashboard: string;
  signOut: string;
  search: string;
}

export function SiteHeader({ labels, locale }: { labels: HeaderLabels; locale: Locale }) {
  const router = useRouter();
  const { isAuthenticated, currentUser, isStaff, dispatch } = useAuthState();
  const [open, setOpen] = useState(false);

  const nav = [
    { href: ROUTES.PUBLIC.TOOLS, label: labels.tools },
    { href: ROUTES.PUBLIC.CATEGORIES, label: labels.categories },
    ...(isAuthenticated ? [{ href: ROUTES.ACCOUNT.HISTORY, label: labels.history }] : []),
  ];

  const signOut = async () => {
    await dispatch(logoutService());
    router.replace(ROUTES.PUBLIC.HOME);
  };

  return (
    <header className="sticky top-0 z-40 border-b border-border/60 bg-background/80 backdrop-blur-xl">
      <div className="mx-auto flex h-16 w-full max-w-[1600px] items-center gap-3 px-4 sm:px-6 lg:px-10">
        <Sheet open={open} onOpenChange={setOpen}>
          <SheetTrigger asChild>
            <Button variant="ghost" size="icon" className="md:hidden" aria-label="Open menu">
              <Menu className="h-5 w-5" />
            </Button>
          </SheetTrigger>
          <SheetContent side="left" className="w-72">
            <SheetTitle className="sr-only">Menu</SheetTitle>
            <nav className="mt-8 flex flex-col gap-1" aria-label="Mobile">
              {nav.map((n) => (
                <Link key={n.href} href={n.href} onClick={() => setOpen(false)} className="rounded-xl px-3 py-2 text-sm font-medium hover:bg-accent">
                  {n.label}
                </Link>
              ))}
            </nav>
            <div className="mt-6 flex items-center gap-2 px-3">
              <LocaleSwitcher current={locale} />
              <ThemeToggle />
            </div>
          </SheetContent>
        </Sheet>

        <Link href="/" className="flex items-center gap-2.5 font-bold tracking-tight">
          <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-violet-600 to-blue-600 text-white shadow-sm">
            <Zap className="h-4 w-4 fill-current" aria-hidden="true" />
          </span>
          <span className="text-base">{SITE_NAME}</span>
        </Link>

        <nav className="ml-3 hidden items-center gap-1 md:flex" aria-label="Main">
          {nav.map((n) => (
            <Link key={n.href} href={n.href} className="rounded-full px-3.5 py-1.5 text-sm font-medium text-muted-foreground transition hover:bg-accent hover:text-foreground">
              {n.label}
            </Link>
          ))}
        </nav>

        <div className="ml-auto hidden w-full max-w-sm lg:block">
          <SearchBox placeholder={labels.search} />
        </div>

        <div className="ml-auto flex items-center gap-1.5 lg:ml-2">
          <div className="hidden md:block"><LocaleSwitcher current={locale} /></div>
          <ThemeToggle />

          {isAuthenticated ? (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="secondary" size="icon" className="shrink-0 rounded-full" aria-label="Account menu">
                  <User className="h-4 w-4" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56">
                <DropdownMenuLabel>
                  <div className="truncate text-sm">{currentUser?.displayName}</div>
                  <div className="truncate text-xs font-normal text-muted-foreground">{currentUser?.email}</div>
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={() => router.push(ROUTES.ACCOUNT.INDEX)}>
                  <User className="mr-2 h-4 w-4" /> My account
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => router.push(ROUTES.ACCOUNT.HISTORY)}>
                  <History className="mr-2 h-4 w-4" /> {labels.history}
                </DropdownMenuItem>
                {isStaff && (
                  <DropdownMenuItem onClick={() => router.push(ROUTES.DASHBOARD.INDEX)}>
                    <LayoutDashboard className="mr-2 h-4 w-4" /> {labels.dashboard}
                  </DropdownMenuItem>
                )}
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={signOut} className="text-destructive focus:text-destructive">
                  <LogOut className="mr-2 h-4 w-4" /> {labels.signOut}
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          ) : (
            <Button asChild size="sm" className="rounded-full bg-blue-600 px-5 text-white hover:bg-blue-700">
              <Link href={ROUTES.AUTH.LOGIN}>{labels.signIn}</Link>
            </Button>
          )}
        </div>
      </div>
    </header>
  );
}
