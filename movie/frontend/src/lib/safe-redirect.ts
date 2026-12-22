import { ROUTES } from "@/constants/app-routes/routes";

export function resolvePostLoginRedirect(next: string | null, isAdmin: boolean): string {
  const fallback = isAdmin ? ROUTES.DASHBOARD.INDEX : ROUTES.PUBLIC.HOME;
  if (!next?.startsWith("/") || next.startsWith("//") || /[\\\p{Cc}]/u.test(next)) {
    return fallback;
  }

  // Check the path after browser normalization, independently of query and hash.
  const { pathname } = new URL(next, "https://internal.invalid");
  if (pathname.includes("//") || pathname.replace(/\/$/, "") === ROUTES.AUTH.LOGIN) {
    return fallback;
  }
  if (!isAdmin && (pathname === ROUTES.DASHBOARD.INDEX || pathname.startsWith("/admin/"))) {
    return fallback;
  }
  return next;
}
