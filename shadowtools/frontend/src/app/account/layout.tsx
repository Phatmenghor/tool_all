/* Route layout: wraps every /account page in the AccountShell feature container. */
import type { ReactNode } from "react";
import { AccountShell } from "@/features/auth/account/components/account-shell";

export default function AccountLayout({ children }: { children: ReactNode }) {
  return <AccountShell>{children}</AccountShell>;
}
