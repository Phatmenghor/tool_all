/* Shared profile dropdown used identically in both the Admin TopBar and Public SiteHeader. */
"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ChevronDown, Globe, History, LayoutDashboard, LogOut, Settings, ShieldCheck, User } from "lucide-react";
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

interface ProfileDropdownProps {
  mode?: "admin" | "public";
  labels?: {
    history?: string;
    dashboard?: string;
    signOut?: string;
  };
}

function getInitials(name: string): string {
  return name
    .split(" ")
    .filter(Boolean)
    .map((part) => part[0])
    .join("")
    .toUpperCase()
    .slice(0, 2);
}

export function ProfileDropdown({ mode = "public", labels }: ProfileDropdownProps) {
  const router = useRouter();
  const { currentUser, isStaff, dispatch } = useAuthState();
  const [showLogoutAlert, setShowLogoutAlert] = useState(false);

  const displayName = currentUser?.displayName || (mode === "admin" ? "Administrator" : "Account");
  const email = currentUser?.email || "";
  const role = currentUser?.role || "USER";

  const handleLogout = async () => {
    setShowLogoutAlert(false);
    await dispatch(logoutService());
    router.replace(mode === "admin" ? ROUTES.AUTH.LOGIN : ROUTES.PUBLIC.HOME);
  };

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <AppButton
            variant="ghost"
            className="flex h-9 items-center gap-2.5 rounded-xl px-2 hover:bg-accent/80 transition-colors"
            aria-label="Account menu"
          >
            <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-primary/25 bg-primary/10 text-xs font-bold text-primary">
              {getInitials(displayName)}
            </div>
            <div className="hidden sm:flex flex-col items-start text-left leading-tight">
              <span className="max-w-[140px] truncate text-xs font-semibold text-foreground">
                {displayName}
              </span>
              {mode === "admin" ? (
                <span className="text-[10px] font-medium text-muted-foreground">{role}</span>
              ) : (
                email && <span className="max-w-[140px] truncate text-[10px] text-muted-foreground">{email}</span>
              )}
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

          {mode === "public" ? (
            <>
              <DropdownMenuItem onClick={() => router.push(ROUTES.ACCOUNT.INDEX)} className="cursor-pointer rounded-lg">
                <User className="mr-2 h-4 w-4 text-muted-foreground" />
                <span>My account</span>
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => router.push(ROUTES.ACCOUNT.HISTORY)} className="cursor-pointer rounded-lg">
                <History className="mr-2 h-4 w-4 text-muted-foreground" />
                <span>{labels?.history || "My History"}</span>
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => router.push(ROUTES.ACCOUNT.SETTINGS)} className="cursor-pointer rounded-lg">
                <Settings className="mr-2 h-4 w-4 text-muted-foreground" />
                <span>Account settings</span>
              </DropdownMenuItem>
              {isStaff && (
                <DropdownMenuItem onClick={() => router.push(ROUTES.DASHBOARD.INDEX)} className="cursor-pointer rounded-lg">
                  <LayoutDashboard className="mr-2 h-4 w-4 text-muted-foreground" />
                  <span>{labels?.dashboard || "Dashboard"}</span>
                </DropdownMenuItem>
              )}
            </>
          ) : (
            <>
              <DropdownMenuItem onClick={() => router.push(ROUTES.ACCOUNT.SETTINGS)} className="cursor-pointer rounded-lg">
                <Settings className="mr-2 h-4 w-4 text-muted-foreground" />
                <span>Account settings</span>
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => router.push(ROUTES.PUBLIC.HOME)} className="cursor-pointer rounded-lg">
                <Globe className="mr-2 h-4 w-4 text-muted-foreground" />
                <span>Public website</span>
              </DropdownMenuItem>
            </>
          )}

          <DropdownMenuSeparator />

          <DropdownMenuItem
            onClick={() => setShowLogoutAlert(true)}
            className="cursor-pointer rounded-lg text-destructive focus:bg-destructive/10 focus:text-destructive"
          >
            <LogOut className="mr-2 h-4 w-4" />
            <span>{labels?.signOut || "Sign out"}</span>
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <AlertDialog open={showLogoutAlert} onOpenChange={setShowLogoutAlert}>
        <AlertDialogContent className="rounded-2xl sm:max-w-md">
          <AlertDialogHeader>
            <AlertDialogTitle>Sign out</AlertDialogTitle>
            <AlertDialogDescription>
              {mode === "admin"
                ? "Are you sure you want to sign out of the admin dashboard?"
                : "Are you sure you want to sign out of your account?"}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="rounded-xl">Stay signed in</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleLogout}
              className="rounded-xl bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              <LogOut className="mr-2 h-4 w-4" />
              {labels?.signOut || "Sign out"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
