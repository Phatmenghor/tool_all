/* Public site header with navigation, search, locale switcher, theme toggle, and account menu. */
"use client";

import { useState } from "react";
import { Menu, Zap } from "lucide-react";
import { AppButton, AppLink } from "@/components/custom";
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { ProfileDropdown } from "@/components/shared/common/profile-dropdown";
import { SearchBox } from "@/components/site/search-box";
import { LocaleSwitcher } from "@/components/site/locale-switcher";
import { ThemeToggle } from "@/components/site/theme-toggle";
import { ROUTES } from "@/constants/app-routes/routes";
import { useAuthState } from "@/redux/features/auth/store/state/auth-state";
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
  const { isAuthenticated } = useAuthState();
  const [open, setOpen] = useState(false);

  const nav = [
    { href: ROUTES.PUBLIC.TOOLS, label: labels.tools },
    { href: ROUTES.PUBLIC.CATEGORIES, label: labels.categories },
    ...(isAuthenticated ? [{ href: ROUTES.ACCOUNT.HISTORY, label: labels.history }] : []),
  ];

  return (
    <header className="sticky top-0 z-40 border-b border-border bg-card/90 backdrop-blur-md">
      <div className="mx-auto flex h-16 w-full max-w-7xl items-center gap-3 px-4 sm:px-6 lg:px-8">
        <Sheet open={open} onOpenChange={setOpen}>
          <SheetTrigger asChild>
            <AppButton variant="ghost" size="icon" className="md:hidden" aria-label="Open menu">
              <Menu className="h-5 w-5" />
            </AppButton>
          </SheetTrigger>
          <SheetContent side="left" className="w-72">
            <SheetTitle className="sr-only">Menu</SheetTitle>
            <div className="mt-8">
              <SearchBox placeholder={labels.search} />
            </div>
            <nav className="mt-4 flex flex-col gap-1" aria-label="Mobile">
              {nav.map((n) => (
                <AppLink key={n.href} href={n.href} onClick={() => setOpen(false)} className="rounded-xl px-3 py-2 text-sm font-medium hover:bg-accent">
                  {n.label}
                </AppLink>
              ))}
            </nav>
            <div className="mt-6 flex items-center gap-2 px-3">
              <LocaleSwitcher current={locale} />
              <ThemeToggle />
            </div>
          </SheetContent>
        </Sheet>

        <AppLink href="/" className="flex items-center gap-2.5 font-bold tracking-tight">
          <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-sm">
            <Zap className="h-4 w-4 fill-current" aria-hidden="true" />
          </span>
          <span className="text-base">{SITE_NAME}</span>
        </AppLink>

        <nav className="ml-3 hidden items-center gap-1 md:flex" aria-label="Main">
          {nav.map((n) => (
            <AppLink key={n.href} href={n.href} className="rounded-full px-3.5 py-1.5 text-sm font-medium text-muted-foreground transition hover:bg-accent hover:text-foreground">
              {n.label}
            </AppLink>
          ))}
        </nav>

        <div className="ml-auto hidden w-full max-w-sm lg:block">
          <SearchBox placeholder={labels.search} />
        </div>

        <div className="ml-auto flex items-center gap-1.5 lg:ml-2">
          <div className="hidden md:block"><LocaleSwitcher current={locale} /></div>
          <ThemeToggle />

          {isAuthenticated ? (
            <ProfileDropdown mode="public" labels={labels} />
          ) : (
            <AppButton asChild size="sm" className="rounded-full bg-primary px-5 text-primary-foreground hover:bg-primary/90">
              <AppLink href={ROUTES.AUTH.LOGIN}>{labels.signIn}</AppLink>
            </AppButton>
          )}
        </div>
      </div>
    </header>
  );
}
