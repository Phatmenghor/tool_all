/* The ONE profile menu of the public header, for guests and signed-in people: account, language, appearance, sign in or out. */
"use client";

import { useState } from "react";
import { History, LayoutDashboard, LogIn, LogOut, UserPlus, UserRound } from "lucide-react";
import { AppIconButton } from "@/components/custom";
import {
  AppDropdownMenu,
  AppDropdownMenuContent,
  AppDropdownMenuItem,
  AppDropdownMenuSeparator,
  AppDropdownMenuTrigger,
} from "@/components/custom/app-dropdown-menu";
import { MENU_SURFACE } from "@/components/custom/app-popover";
import { useOptionalI18n } from "@/context/i18n-provider";
import { useRouter } from "@/hooks/use-router";
import { ROUTES } from "@/constants/app-routes/routes";
import { canAccessAdmin } from "@/lib/access";
import { useAuthState } from "@/features/auth/store/state/auth-state";
import { logoutService } from "@/features/auth/store/thunks/auth-thunks";
import { authToast } from "@/components/auth/auth-toast";
import { showToast } from "@/components/shared/common/show-toast";
import { cn } from "@/lib/utils";
import { AccountSummary, LanguageRows, LogoutConfirm, MENU_ROW, ProfileAvatar, ThemeSegment } from "./profile-parts";

/** Translated labels the public navbar passes to the profile menu. */
export interface PublicProfileLabels {
  history?: string;
  signIn?: string;
  signOut?: string;
}

/** Header account menu. */
export function PublicProfile({ labels }: { labels?: PublicProfileLabels }) {
  const { t } = useOptionalI18n();
  const router = useRouter();
  const { isAuthenticated, currentUser, dispatch } = useAuthState();
  const [confirm, setConfirm] = useState(false);
  const name = currentUser?.fullName || t("profile.account");

  const logout = async () => {
    setConfirm(false);
    await dispatch(logoutService());
    showToast.success(t("auth.signedOut"), authToast("signed-out"));
    router.replace(ROUTES.PUBLIC.HOME);
  };

  return (
    <>
      <AppDropdownMenu>
        <AppDropdownMenuTrigger asChild>
          <AppIconButton
            bare
            label={t("profile.accountMenu")}
            className="grid size-10 shrink-0 place-items-center rounded-full hover:bg-muted data-[state=open]:bg-muted coarse:size-[var(--touch-target)] sm:size-11"
          >
            {isAuthenticated ? (
              <ProfileAvatar name={name} src={currentUser?.avatarUrl} />
            ) : (
              <span className="icon-tile grid size-9 place-items-center rounded-full bg-muted text-secondary-foreground">
                <UserRound className="size-5" strokeWidth={1.75} aria-hidden="true" />
              </span>
            )}
          </AppIconButton>
        </AppDropdownMenuTrigger>
        <AppDropdownMenuContent align="end" sideOffset={10} className={cn("w-80 max-w-[calc(100vw-1.5rem)] p-2", MENU_SURFACE)}>
          {isAuthenticated && (
            <>
              <AccountSummary
                name={name}
                email={currentUser?.email}
                src={currentUser?.avatarUrl}
                roleName={currentUser?.roleName ?? currentUser?.role}
              />
              <AppDropdownMenuSeparator />
              <AppDropdownMenuItem onSelect={() => router.push(ROUTES.ACCOUNT.INDEX)} className={MENU_ROW}>
                <UserRound aria-hidden="true" />
                {t("profile.myProfile")}
              </AppDropdownMenuItem>
              <AppDropdownMenuItem onSelect={() => router.push(ROUTES.ACCOUNT.HISTORY)} className={MENU_ROW}>
                <History aria-hidden="true" />
                {labels?.history || t("profile.myHistory")}
              </AppDropdownMenuItem>
              {canAccessAdmin(currentUser) && (
                <AppDropdownMenuItem onSelect={() => router.push(ROUTES.DASHBOARD.INDEX)} className={MENU_ROW}>
                  <LayoutDashboard aria-hidden="true" />
                  {t("profile.adminConsole")}
                </AppDropdownMenuItem>
              )}
              <AppDropdownMenuSeparator />
            </>
          )}
          <LanguageRows />
          <ThemeSegment />
          <AppDropdownMenuSeparator />
          {isAuthenticated ? (
            <AppDropdownMenuItem
              onSelect={() => setConfirm(true)}
              className={cn(MENU_ROW, "text-destructive focus:bg-destructive/10 focus:text-destructive")}
            >
              <LogOut aria-hidden="true" />
              {labels?.signOut || t("profile.logOut")}
            </AppDropdownMenuItem>
          ) : (
            <>
              <AppDropdownMenuItem onSelect={() => router.push(ROUTES.AUTH.LOGIN)} className={MENU_ROW}>
                <LogIn aria-hidden="true" />
                {labels?.signIn || t("nav.signIn")}
              </AppDropdownMenuItem>
              <AppDropdownMenuItem onSelect={() => router.push(ROUTES.AUTH.REGISTER)} className={MENU_ROW}>
                <UserPlus aria-hidden="true" />
                {t("nav.register")}
              </AppDropdownMenuItem>
            </>
          )}
        </AppDropdownMenuContent>
      </AppDropdownMenu>
      <LogoutConfirm
        open={confirm}
        onOpenChange={setConfirm}
        onConfirm={logout}
        description={t("profile.signOutPublic")}
        confirmLabel={labels?.signOut || t("profile.logOut")}
      />
    </>
  );
}
