// src/middleware.ts
import { NextRequest, NextResponse } from "next/server";

/** Pages that need a signed-in user. Roles are enforced by the API; the dashboard also redirects non-staff client-side. */
const PROTECTED_PREFIXES = ["/admin", "/account"];

export default function middleware(req: NextRequest) {
  const { pathname, search } = req.nextUrl;
  const hasSession = Boolean(req.cookies.get("st-auth-token")?.value || req.cookies.get("st-refresh-token")?.value);
  if (PROTECTED_PREFIXES.some((p) => pathname === p || pathname.startsWith(`${p}/`)) && !hasSession) {
    const url = new URL("/login", req.url);
    url.searchParams.set("next", search ? `${pathname}${search}` : pathname);
    return NextResponse.redirect(url);
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!api|_next/static|_next/image|favicon.ico|fonts|.*\\..*).*)"],
};
