"use client";

import { ReactNode, useEffect } from "react";
import { useRouter } from "next/navigation";
import Loading from "@/components/shared/common/loading";
import { useAuthState } from "@/redux/features/auth/store/state/auth-state";
import { ROUTES } from "@/constants/app-routes/routes";
import { getToken } from "@/utils/local-storage/token";

/** Client-side gate for the dashboard. The API enforces roles; this keeps non-staff from seeing an empty shell. */
export function StaffGuard({ children, adminOnly = false }: { children: ReactNode; adminOnly?: boolean }) {
  const router = useRouter();
  const { isAuthenticated, isStaff, isAdmin, currentUser } = useAuthState();
  const allowed = adminOnly ? isAdmin : isStaff;

  useEffect(() => {
    if (!getToken()) router.replace(ROUTES.AUTH.LOGIN);
    else if (isAuthenticated && currentUser && !allowed) router.replace(ROUTES.PUBLIC.HOME);
  }, [isAuthenticated, currentUser, allowed, router]);

  if (!isAuthenticated || !currentUser || !allowed) return <Loading />;
  return <>{children}</>;
}
