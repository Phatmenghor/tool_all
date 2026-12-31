// src/app/(dashboard)/layout.tsx
import DashboardLayout from "@/components/layout/dashboard-layout";
import { StaffGuard } from "@/components/shared/common/staff-guard";
import { getT } from "@/i18n/server";
import type { Metadata } from "next";
import type { ReactNode } from "react";

/** Dashboard metadata in the visitor's language. */
export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  const name = t("adminNav.dashboard");
  return {
    title: { template: `%s | ${name}`, default: name },
    description: t("meta.dashboardDescription"),
    robots: { index: false, follow: false },
  };
}

export default function DashboardGroupLayout({ children }: { children: ReactNode }) {
  return (
    <DashboardLayout>
      <StaffGuard>
        <div className="flex-1 space-y-4">{children}</div>
      </StaffGuard>
    </DashboardLayout>
  );
}
