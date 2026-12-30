/* Admin navbar profile: a plain, normal menu (who you are + log out). */
"use client";

import { useState } from "react";
import { AppIconButton } from "@/components/custom";
import { useOptionalI18n } from "@/context/i18n-provider";
import { useRouter } from "@/hooks/use-router";
import { LogOut, UserRound } from "lucide-react";
import {
  AppDropdownMenu,
  AppDropdownMenuContent,
  AppDropdownMenuItem,
  AppDropdownMenuSeparator,
  AppDropdownMenuTrigger,
} from "@/components/custom/app-dropdown-menu";
import { ROUTES } from "@/constants/app-routes/routes";
import { useAuthState } from "@/features/auth/store/state/auth-state";
import { logoutService } from "@/features/auth/store/thunks/auth-thunks";
import { authToast } from "@/components/auth/auth-toast";
import { showToast } from "@/components/shared/common/show-toast";
import { LogoutConfirm, ProfileAvatar } from "./profile-parts";

/** Admin top-bar profile menu with a sign-out confirmation. */
export function AdminProfile() {
  const { t } = useOptionalI18n();
  const router = useRouter();
  const { currentUser, dispatch } = useAuthState();
  const [confirm, setConfirm] = useState(false);
  const name = currentUser?.fullName || t("profile.administrator");

  const logout = async () => {
    setConfirm(false);
    await dispatch(logoutService());
    showToast.success(t("auth.signedOut"), authToast("signed-out"));
    router.replace(ROUTES.AUTH.LOGIN);
  };

  return (
    <>
      <AppDropdownMenu>
        <AppDropdownMenuTrigger asChild>
          <AppIconButton bare label={t("profile.menu")} className="rounded-full p-0.5 hover:bg-muted">
            <ProfileAvatar name={name} src={currentUser?.avatarUrl} />
          </AppIconButton>
        </AppDropdownMenuTrigger>
        <AppDropdownMenuContent align="end" sideOffset={8} className="w-60 rounded-2xl p-1.5">
          <div className="px-2.5 py-2">
            <p className="truncate text-sm font-medium">{name}</p>
            <p className="truncate text-xs text-muted-foreground">{currentUser?.email}</p>
          </div>
          <AppDropdownMenuSeparator />
          <AppDropdownMenuItem onSelect={() => router.push(ROUTES.DASHBOARD.PROFILE)} className="gap-2 rounded-xl">
            <UserRound className="h-4 w-4" />
            {t("profile.profileItem")}
          </AppDropdownMenuItem>
          <AppDropdownMenuItem
            onSelect={() => setConfirm(true)}
            className="gap-2 rounded-xl text-destructive focus:bg-destructive/10 focus:text-destructive"
          >
            <LogOut className="h-4 w-4" />
            {t("profile.logOut")}
          </AppDropdownMenuItem>
        </AppDropdownMenuContent>
      </AppDropdownMenu>
      <LogoutConfirm
        open={confirm}
        onOpenChange={setConfirm}
        onConfirm={logout}
        description={t("profile.signOutAdmin")}
        confirmLabel={t("profile.logOut")}
      />
    </>
  );
}
