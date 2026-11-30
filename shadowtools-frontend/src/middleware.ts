// src/middleware.ts
import { NextRequest, NextResponse } from "next/server";

/** Pages that need a signed-in user. Roles are enforced by the API; the dashboard also redirects non-staff client-side. */
const PROTECTED_PREFIXES = ["/admin", "/account"];

export default function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  const token = req.cookies.get("st-auth-token")?.value;
  if (PROTECTED_PREFIXES.some((p) => pathname === p || pathname.startsWith(`${p}/`)) && !token) {
    const url = new URL("/login", req.url);
    url.searchParams.set("next", pathname);
    return NextResponse.redirect(url);
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!api|_next/static|_next/image|favicon.ico|fonts|.*\\..*).*)"],
};
