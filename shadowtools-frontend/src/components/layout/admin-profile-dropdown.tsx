/* Admin navbar profile dropdown with account links and sign-out confirmation. */
"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ChevronDown, Globe, LogOut, Settings, ShieldCheck } from "lucide-react";
import { AppBadge, AppButton } from "@/components/custom";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { ROUTES } from "@/constants/app-routes/routes";
import { useAuthState } from "@/redux/features/auth/store/state/auth-state";
import { logoutService } from "@/redux/features/auth/store/thunks/auth-thunks";

function getInitials(name: string): string {
  return name
    .split(" ")
    .filter(Boolean)
    .map((part) => part[0])
    .join("")
    .toUpperCase()
    .slice(0, 2);
}

export function AdminProfileDropdown() {
  const router = useRouter();
  const { currentUser, dispatch } = useAuthState();
  const [showLogoutAlert, setShowLogoutAlert] = useState(false);

  const displayName = currentUser?.displayName || "Administrator";
  const email = currentUser?.email || "";
  const role = currentUser?.role || "ADMIN";

  const handleLogout = async () => {
    setShowLogoutAlert(false);
    await dispatch(logoutService());
    router.replace(ROUTES.AUTH.LOGIN);
  };

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <AppButton
            variant="ghost"
            className="flex h-9 items-center gap-2.5 rounded-xl px-2 hover:bg-accent/80 transition-colors"
          >
            <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-primary/25 bg-primary/10 text-xs font-bold text-primary">
              {getInitials(displayName)}
            </div>
            <div className="hidden sm:flex flex-col items-start text-left leading-tight">
              <span className="max-w-[140px] truncate text-xs font-semibold text-foreground">
                {displayName}
              </span>
              <span className="text-[10px] font-medium text-muted-foreground">{role}</span>
            </div>
            <ChevronDown className="h-3.5 w-3.5 text-muted-foreground" />
          </AppButton>
        </DropdownMenuTrigger>

        <DropdownMenuContent align="end" className="w-60 rounded-xl p-1.5" sideOffset={8}>
          <DropdownMenuLabel className="px-2.5 py-2 font-normal">
            <div className="flex items-center justify-between gap-2">
              <span className="truncate text-sm font-semibold text-foreground">{displayName}</span>
              <AppBadge variant="secondary" className="shrink-0 text-[10px]">
                <ShieldCheck className="mr-1 h-3 w-3" />
                {role}
              </AppBadge>
            </div>
            {email && <p className="mt-0.5 truncate text-xs text-muted-foreground">{email}</p>}
          </DropdownMenuLabel>

          <DropdownMenuSeparator />

          <DropdownMenuItem onClick={() => router.push(ROUTES.ACCOUNT.SETTINGS)} className="rounded-lg">
            <Settings className="mr-2 h-4 w-4 text-muted-foreground" />
            <span>Account settings</span>
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => router.push(ROUTES.PUBLIC.HOME)} className="rounded-lg">
            <Globe className="mr-2 h-4 w-4 text-muted-foreground" />
            <span>Public website</span>
          </DropdownMenuItem>

          <DropdownMenuSeparator />

          <DropdownMenuItem
            onClick={() => setShowLogoutAlert(true)}
            className="rounded-lg text-destructive focus:bg-destructive/10 focus:text-destructive"
          >
            <LogOut className="mr-2 h-4 w-4" />
            <span>Sign out</span>
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <AlertDialog open={showLogoutAlert} onOpenChange={setShowLogoutAlert}>
        <AlertDialogContent className="rounded-2xl sm:max-w-md">
          <AlertDialogHeader>
            <AlertDialogTitle>Sign out</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to sign out of the admin dashboard?
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="rounded-xl">Stay signed in</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleLogout}
              className="rounded-xl bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              <LogOut className="mr-2 h-4 w-4" />
              Sign out
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
