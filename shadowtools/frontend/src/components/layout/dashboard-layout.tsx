/* Admin dashboard shell with collapsible sidebar, top navbar, and scroll-to-top action. */
"use client";

import type React from "react";
import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { ChevronUp } from "lucide-react";
import { cn } from "@/lib/utils";
import { AppButton } from "@/components/custom";
import { DashboardSidebar } from "@/components/layout/dashboard-sidebar";
import { AdminNavbar } from "./admin-navbar";
import { ScrollToTop } from "@/components/site/scroll-to-top";
import { useIsMobile } from "@/redux/store/use-mobile";
import { useOptionalI18n } from "@/context/i18n-provider";

/** Admin shell: sidebar, top bar, content area and a scroll-to-top button. */
export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const [isSidebarOpen, setIsSidebarOpen] = useState(true);
  const [collapsed, setCollapsed] = useState(false);
  const [showScrollTop, setShowScrollTop] = useState(false);
  const contentRef = useRef<HTMLDivElement>(null);
  const { t } = useOptionalI18n();
  const isMobile = useIsMobile();
  const pathname = usePathname();

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- intentional reset/sync when the inputs change (deriving it would change timing)
    setIsSidebarOpen(!isMobile);
  }, [pathname, isMobile]);

  useEffect(() => {
    const handleScroll = () => {
      setShowScrollTop(window.scrollY > 280);
    };
    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  return (
    <div className="flex min-h-screen w-full overflow-x-clip bg-background text-foreground">
      {/* A reload starts at the top; the layout stays mounted between admin pages */}
      <ScrollToTop />
      <DashboardSidebar
        isOpen={isSidebarOpen}
        collapsed={collapsed}
        onToggleCollapse={() => setCollapsed((c) => !c)}
        onToggle={() => setIsSidebarOpen(!isSidebarOpen)}
      />
      <div
        ref={contentRef}
        className={cn(
          "dashboard-content flex min-w-0 flex-1 flex-col transition-all duration-200 motion-reduce:transition-none",
          isMobile ? "w-full" : collapsed ? "ml-16" : "ml-60",
        )}
      >
        <AdminNavbar onMenuClick={() => setIsSidebarOpen(!isSidebarOpen)} />
        <main className="dashboard-main w-full min-w-0 max-w-full flex-1 overflow-x-hidden p-4 sm:p-6 lg:p-5 min-[1920px]:p-6">
          {children}
        </main>
      </div>

      {showScrollTop && (
        <AppButton
          type="button"
          size="icon"
          variant="secondary"
          onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
          className="fixed bottom-6 right-6 z-30 h-[var(--control-md)] w-[var(--control-md)] rounded-full border border-border shadow-md"
          aria-label={t("adminNav.scrollTop")}
        >
          <ChevronUp className="h-4 w-4" />
        </AppButton>
      )}
    </div>
  );
}
