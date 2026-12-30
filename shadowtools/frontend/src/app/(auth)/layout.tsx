/** Shared shell of the auth routes: brand and preferences header, the card centred, natural page scroll, safe areas. */
import type { ReactNode } from "react";
import { AuthHeader } from "@/components/auth/auth-header";

export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="auth-shell flex min-h-dvh flex-col pb-[max(1rem,env(safe-area-inset-bottom))] pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] pt-[env(safe-area-inset-top)] sm:px-6 lg:px-[5vw]">
      <AuthHeader />
      <main className="flex flex-1 items-center justify-center py-2 sm:py-4">{children}</main>
    </div>
  );
}
