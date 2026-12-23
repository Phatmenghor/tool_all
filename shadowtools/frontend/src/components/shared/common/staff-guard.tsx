"use client";

/** Staff guard component (common area). */
import { ReactNode, useEffect } from "react";
import { useRouter } from "@/hooks/use-router";
import Loading from "@/components/shared/common/loading";
import { useAuthState } from "@/features/auth/store/state/auth-state";
import { ROUTES } from "@/constants/app-routes/routes";
import { canAccessAdmin } from "@/lib/access";
import { hasAuthSession } from "@/utils/local-storage/token";

/** Client-side gate for the dashboard. The API enforces roles; this keeps non-staff from seeing an empty shell. */
export function StaffGuard({ children }: { children: ReactNode }) {
  const router = useRouter();
  const { isAuthenticated, currentUser } = useAuthState();
  const allowed = canAccessAdmin(currentUser);

  useEffect(() => {
    if (!hasAuthSession())
      router.replace(`${ROUTES.AUTH.LOGIN}?next=${encodeURIComponent(window.location.pathname + window.location.search)}`);
    else if (isAuthenticated && currentUser && currentUser.adminAccess !== undefined && !allowed) router.replace(ROUTES.PUBLIC.HOME);
  }, [isAuthenticated, currentUser, allowed, router]);

  if (!isAuthenticated || !currentUser || !allowed) return <Loading />;
  return <>{children}</>;
}
