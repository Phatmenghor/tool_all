// src/app/(dashboard)/layout.tsx
import DashboardLayout from "@/components/layout/dashboard-layout";
import { StaffGuard } from "@/components/shared/common/staff-guard";
import { AdminEnglishScope } from "@/context/i18n-provider";
import { translator } from "@/i18n";
import type { Metadata } from "next";
import type { ReactNode } from "react";

/** Dashboard metadata, English like the rest of the admin area. */
export function generateMetadata(): Metadata {
  const t = translator("en");
  const name = t("adminNav.dashboard");
  return {
    title: { template: `%s | ${name}`, default: name },
    description: t("meta.dashboardDescription"),
    robots: { index: false, follow: false },
  };
}

export default function DashboardGroupLayout({ children }: { children: ReactNode }) {
  return (
    <AdminEnglishScope>
      <DashboardLayout>
        <StaffGuard>
          <div className="flex-1 space-y-4">{children}</div>
        </StaffGuard>
      </DashboardLayout>
    </AdminEnglishScope>
  );
}
