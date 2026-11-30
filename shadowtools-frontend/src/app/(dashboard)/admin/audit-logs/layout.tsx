import { StaffGuard } from "@/components/shared/common/staff-guard";
import type { ReactNode } from "react";

export default function AdminOnlyLayout({ children }: { children: ReactNode }) {
  return <StaffGuard adminOnly>{children}</StaffGuard>;
}
