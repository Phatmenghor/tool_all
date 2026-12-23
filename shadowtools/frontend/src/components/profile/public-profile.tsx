/* The ONE profile menu for the public navbar (Facebook-style). Always opens the dedicated Public Customer Profile. */
"use client";

import { useState } from "react";
import { AppIconButton } from "@/components/custom";
import { useOptionalI18n } from "@/context/i18n-provider";
import { useRouter } from "@/hooks/use-router";
import { Heart, History, LayoutDashboard, LogOut } from "lucide-react";
import { AppDropdownMenu, AppDropdownMenuContent, AppDropdownMenuTrigger } from "@/components/custom/app-dropdown-menu";
import { ROUTES } from "@/constants/app-routes/routes";
import { canAccessAdmin } from "@/lib/access";
import { selectFavorites } from "@/features/auth/account/store/selectors/account-selectors";
import { useAuthState } from "@/features/auth/store/state/auth-state";
import { logoutService } from "@/features/auth/store/thunks/auth-thunks";
import { useAppSelector } from "@/redux/store";
import { LogoutConfirm, MenuRow, ProfileAvatar, ProfileCard, ThemeSegment } from "./profile-parts";

/** Translated labels the public navbar passes to the profile menu. */
export interface PublicProfileLabels {
  history?: string;
  favorites?: string;
  signOut?: string;
}

/** Public navbar account menu (profile, favorites, history, theme, sign out). */
export function PublicProfile({ labels }: { labels?: PublicProfileLabels }) {
  const { t } = useOptionalI18n();
  const router = useRouter();
  const { currentUser, dispatch } = useAuthState();
  const favoriteCount = useAppSelector(selectFavorites).length;
  const [confirm, setConfirm] = useState(false);
  const name = currentUser?.fullName || t("profile.account");
  const isAdmin = canAccessAdmin(currentUser);

  const logout = async () => {
    setConfirm(false);
    await dispatch(logoutService());
    router.replace(ROUTES.PUBLIC.HOME);
  };
  const icon = "h-[18px] w-[18px]";

  return (
    <>
      <AppDropdownMenu>
        <AppDropdownMenuTrigger asChild>
          <AppIconButton bare label={t("profile.accountMenu")} className="rounded-full p-0.5 hover:bg-muted">
            <ProfileAvatar name={name} src={currentUser?.avatarUrl} />
          </AppIconButton>
        </AppDropdownMenuTrigger>
        <AppDropdownMenuContent
          align="end"
          sideOffset={10}
          className="w-[22rem] max-w-[calc(100vw-1.5rem)] rounded-3xl bg-popover p-2.5 shadow-xl"
        >
          <ProfileCard
            name={name}
            email={currentUser?.email}
            src={currentUser?.avatarUrl}
            roleName={currentUser?.roleName ?? currentUser?.role}
            actionLabel={t("profile.seeProfile")}
            onAction={() => router.push(ROUTES.ACCOUNT.INDEX)}
          />
          <div className="mt-2 space-y-0.5">
            <MenuRow
              icon={<Heart className={icon} />}
              label={
                favoriteCount > 0
                  ? `${labels?.favorites || t("nav.favorites")} (${favoriteCount})`
                  : labels?.favorites || t("nav.favorites")
              }
              onSelect={() => router.push(ROUTES.ACCOUNT.FAVORITES)}
            />
            <MenuRow
              icon={<History className={icon} />}
              label={labels?.history || t("profile.myHistory")}
              onSelect={() => router.push(ROUTES.ACCOUNT.HISTORY)}
            />
            {isAdmin && (
              <MenuRow
                icon={<LayoutDashboard className={icon} />}
                label={t("profile.adminConsole")}
                onSelect={() => router.push(ROUTES.DASHBOARD.INDEX)}
              />
            )}
            <ThemeSegment />
            <MenuRow
              danger
              chevron={false}
              icon={<LogOut className={icon} />}
              label={labels?.signOut || t("profile.logOut")}
              onSelect={() => setConfirm(true)}
            />
          </div>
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
