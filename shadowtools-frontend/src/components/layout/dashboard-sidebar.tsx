"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChevronLeft, Zap } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { cn } from "@/lib/utils";
import { sidebarItems } from "@/constants/app-routes/routes";
import { useIsMobile } from "@/redux/store/use-mobile";
import { useAuthState } from "@/redux/features/auth/store/state/auth-state";

interface DashboardSidebarProps {
  isOpen: boolean;
  collapsed: boolean;
  onToggleCollapse: () => void;
  onToggle: () => void;
}

export function DashboardSidebar({ isOpen, collapsed, onToggleCollapse, onToggle }: DashboardSidebarProps) {
  const pathname = usePathname();
  const isMobile = useIsMobile();
  const { isAdmin } = useAuthState();
  const isCollapsed = !isMobile && collapsed;

  const items = sidebarItems.filter((item) => !item.adminOnly || isAdmin);
  const isActive = (href?: string) =>
    !!href && (pathname === href || (href !== "/admin" && href !== "/" && pathname.startsWith(href)));

  return (
    <>
      {isMobile && isOpen && (
        <div className="fixed inset-0 z-40 bg-black/30 backdrop-blur-sm" onClick={onToggle} />
      )}

      <aside
        aria-label="Admin sidebar"
        className={cn(
          "fixed inset-y-0 left-0 z-50 flex flex-col border-r border-border/60 bg-background/95 backdrop-blur-xl transition-all duration-300 ease-out shadow-sm",
          isCollapsed ? "w-16" : "w-60",
          isMobile && !isOpen && "hidden"
        )}
      >
        <div className="flex h-16 items-center justify-between border-b border-border/60 px-3.5">
          {!isCollapsed && (
            <Link href="/admin" className="flex items-center gap-2.5 transition hover:opacity-90">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-violet-600 to-blue-600 text-white shadow-sm">
                <Zap className="h-4 w-4 fill-current" />
              </div>
              <div className="flex flex-col">
                <span className="text-sm font-bold leading-tight tracking-tight text-foreground">ShadowTools</span>
                <span className="text-[11px] font-medium text-muted-foreground">Admin</span>
              </div>
            </Link>
          )}
          {!isMobile && (
            <Button
              variant="ghost"
              size="icon"
              onClick={onToggleCollapse}
              className="h-8 w-8 rounded-full hover:bg-accent"
              aria-label="Toggle sidebar"
            >
              <ChevronLeft className={cn("h-4 w-4 transition-transform", isCollapsed && "rotate-180")} />
            </Button>
          )}
        </div>

        <ScrollArea className="flex-1 py-4">
          <nav className="space-y-1 px-2.5">
            {items.map((route) => (
              <Button
                key={route.title}
                variant="ghost"
                asChild
                className={cn(
                  "w-full justify-start rounded-xl transition-colors hover:bg-accent hover:text-foreground",
                  isActive(route.href) && "bg-primary/12 font-semibold text-primary hover:bg-primary/15 hover:text-primary"
                )}
              >
                <Link
                  href={route.href || "#"}
                  onClick={() => isMobile && onToggle()}
                  className="flex items-center gap-3 px-3 py-2"
                  title={isCollapsed ? route.title : undefined}
                >
                  {route.icon && <route.icon className="h-4 w-4 shrink-0" />}
                  {!isCollapsed && <span className="truncate text-sm">{route.title}</span>}
                </Link>
              </Button>
            ))}
          </nav>
        </ScrollArea>
      </aside>
    </>
  );
}
