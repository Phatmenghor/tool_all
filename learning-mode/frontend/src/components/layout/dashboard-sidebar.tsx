/* Collapsible grouped admin sidebar navigation. */
"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { ChevronDown, ChevronLeft } from "lucide-react";
import { BrandMark } from "@/components/site/brand-logo";
import { AppButton, AppLink } from "@/components/custom";
import { AppScrollArea } from "@/components/custom/app-scroll-area";
import { cn } from "@/lib/utils";
import { ROUTES, SIDEBAR_MENU } from "@/constants/app-routes/routes";
import { useOptionalI18n } from "@/context/i18n-provider";
import { useIsMobile } from "@/redux/store/use-mobile";
import { useAppDispatch, useAppSelector } from "@/redux/store";
import { fetchFeedbackUnreadService } from "@/features/feedback/store/thunks/feedback-thunks";

interface DashboardSidebarProps {
  isOpen: boolean;
  collapsed: boolean;
  onToggleCollapse: () => void;
  onToggle: () => void;
}

/** Collapsible admin sidebar with grouped navigation. */
export function DashboardSidebar({ isOpen, collapsed, onToggleCollapse, onToggle }: DashboardSidebarProps) {
  const { t } = useOptionalI18n();
  const pathname = usePathname();
  const isMobile = useIsMobile();
  const isCollapsed = !isMobile && collapsed;
  const dispatch = useAppDispatch();
  const feedbackUnread = useAppSelector((s) => s.feedback.unread);

  // Unread feedback badge: load once, then refresh every 2 minutes and when the tab gets focus again.
  useEffect(() => {
    const load = () => {
      if (document.visibilityState === "visible") dispatch(fetchFeedbackUnreadService());
    };
    load();
    const timer = window.setInterval(load, 120_000);
    document.addEventListener("visibilitychange", load);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", load);
    };
  }, [dispatch]);
  const badgeValue = (b?: string) => (b === "feedbackUnread" ? feedbackUnread : 0);

  const isActive = (href: string) =>
    pathname === href || (href !== ROUTES.DASHBOARD.INDEX && href !== ROUTES.PUBLIC.HOME && pathname.startsWith(href));

  // Groups start open; only the ones the user closed are remembered.
  const [closedSections, setClosedSections] = useState<Record<string, boolean>>({});
  const toggleSection = (section: string) => setClosedSections((prev) => ({ ...prev, [section]: !prev[section] }));

  // Navigating to a page reopens its group.
  const [lastPath, setLastPath] = useState(pathname);
  if (lastPath !== pathname) {
    setLastPath(pathname);
    const active = SIDEBAR_MENU.find((group) => group.items.some((item) => isActive(item.href)));
    if (active) setClosedSections((prev) => ({ ...prev, [active.title]: false }));
  }

  const visibleMenu = SIDEBAR_MENU.filter((group) => group.items.length > 0);

  return (
    <>
      {isMobile && isOpen && <div className="fixed inset-0 z-40 bg-[hsl(var(--overlay)/0.4)] backdrop-blur-sm" onClick={onToggle} />}

      <aside
        aria-label={t("adminNav.sidebar")}
        className={cn(
          "fixed inset-y-0 left-0 z-50 flex flex-col border-r border-[hsl(var(--sidebar-border))] bg-[hsl(var(--sidebar-background))] text-[hsl(var(--sidebar-foreground))] transition-all duration-200 ease-out",
          isCollapsed ? "w-16" : "w-60",
          isMobile && !isOpen && "hidden",
        )}
      >
        <div className="flex h-[var(--header-height)] items-center justify-between border-b border-border/60 px-3.5">
          {!isCollapsed && (
            <AppLink href={ROUTES.DASHBOARD.INDEX} className="flex items-center gap-2.5 transition hover:opacity-90">
              <BrandMark />
              <div className="flex flex-col">
                <span className="text-sm font-medium leading-tight tracking-tight text-foreground">Learning Mode</span>
                <span className="text-xs font-medium text-muted-foreground">{t("adminNav.console")}</span>
              </div>
            </AppLink>
          )}
          {!isMobile && (
            <AppButton
              variant="ghost"
              size="icon"
              onClick={onToggleCollapse}
              className={cn("h-[var(--control-sm)] w-[var(--control-sm)] rounded-full hover:bg-accent", isCollapsed && "mx-auto")}
              aria-label={t("adminNav.toggleSidebar")}
            >
              <ChevronLeft className={cn("h-4 w-4 transition-transform duration-200", isCollapsed && "rotate-180")} />
            </AppButton>
          )}
        </div>

        <AppScrollArea className="flex-1 py-3">
          <nav className="flex flex-col gap-1 px-2.5">
            {visibleMenu.map((group) => {
              const sectionOpen = !closedSections[group.title];
              const groupActive = group.items.some((item) => isActive(item.href));
              const groupUnread = group.items.some((item) => badgeValue(item.badge) > 0);

              if (isCollapsed) {
                return (
                  <div key={group.title} className="space-y-1 border-t border-border/40 py-1 first:border-t-0">
                    {group.items.map((sub) => (
                      <AppButton
                        key={sub.title}
                        variant="ghost"
                        asChild
                        className={cn(
                          "mx-auto flex w-[var(--control-md)] items-center justify-center rounded-lg p-0 transition-colors hover:bg-[hsl(var(--sidebar-accent))]/60 hover:text-[hsl(var(--sidebar-accent-foreground))]",
                          isActive(sub.href) &&
                            "bg-selected font-medium text-selected-foreground hover:bg-selected hover:text-selected-foreground",
                        )}
                      >
                        <AppLink href={sub.href} title={t(sub.titleKey)} className="flex items-center justify-center">
                          <span className="relative shrink-0">
                            <sub.icon className="h-4 w-4" />
                            {badgeValue(sub.badge) > 0 && (
                              <span className="absolute -right-1 -top-1 h-2 w-2 rounded-full bg-primary" aria-hidden="true" />
                            )}
                          </span>
                        </AppLink>
                      </AppButton>
                    ))}
                  </div>
                );
              }

              if (group.standalone) {
                return group.items.map((item) => (
                  <AppButton
                    key={item.title}
                    variant="ghost"
                    asChild
                    className={cn(
                      "w-full justify-start rounded-lg px-3 text-sm font-medium text-muted-foreground transition-colors hover:bg-[hsl(var(--sidebar-accent))]/60 hover:text-[hsl(var(--sidebar-accent-foreground))]",
                      isActive(item.href) &&
                        "bg-selected font-medium text-selected-foreground hover:bg-selected hover:text-selected-foreground",
                    )}
                  >
                    <AppLink href={item.href} onClick={() => isMobile && onToggle()} className="flex w-full items-center gap-2.5">
                      <item.icon className="h-4 w-4 shrink-0" />
                      <span className="truncate">{t(item.titleKey)}</span>
                    </AppLink>
                  </AppButton>
                ));
              }

              return (
                <div key={group.title} className="w-full pt-1">
                  <AppButton
                    type="button"
                    variant="ghost"
                    aria-expanded={sectionOpen}
                    onClick={() => toggleSection(group.title)}
                    className={cn(
                      "w-full justify-between rounded-lg px-3 py-2 text-xs font-medium text-muted-foreground transition-colors hover:bg-accent/70 hover:text-foreground",
                      groupActive && "text-foreground",
                    )}
                  >
                    <span className="flex items-center gap-2.5">
                      <group.icon className="pointer-events-none h-3.5 w-3.5 shrink-0" />
                      <span>{t(group.titleKey)}</span>
                      {!sectionOpen && groupUnread && <span className="h-2 w-2 rounded-full bg-primary" aria-hidden="true" />}
                    </span>
                    <ChevronDown
                      className={cn(
                        "pointer-events-none h-3.5 w-3.5 shrink-0 transition-transform duration-200 ease-out",
                        sectionOpen ? "rotate-0" : "-rotate-90",
                      )}
                    />
                  </AppButton>

                  <div
                    inert={!sectionOpen}
                    className={cn(
                      "grid transition-[grid-template-rows,opacity] duration-200 ease-out motion-reduce:transition-none",
                      sectionOpen ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0",
                    )}
                  >
                    <div className="min-h-0 overflow-hidden">
                      <div className="ml-3 mt-1 flex flex-col gap-0.5 border-l border-border/60 pl-2.5">
                        {group.items.map((sub) => (
                          <AppButton
                            key={sub.title}
                            variant="ghost"
                            asChild
                            className={cn(
                              "w-full justify-start rounded-lg px-2.5 text-sm font-medium text-muted-foreground transition-colors hover:bg-[hsl(var(--sidebar-accent))]/60 hover:text-[hsl(var(--sidebar-accent-foreground))]",
                              isActive(sub.href) &&
                                "bg-selected font-medium text-selected-foreground hover:bg-selected hover:text-selected-foreground",
                            )}
                          >
                            <AppLink href={sub.href} onClick={() => isMobile && onToggle()} className="flex w-full items-center gap-2.5">
                              <sub.icon className="h-4 w-4 shrink-0" />
                              <span className="truncate">{t(sub.titleKey)}</span>
                              {badgeValue(sub.badge) > 0 && (
                                <span
                                  className="ml-auto rounded-full bg-primary px-1.5 py-px text-xs font-medium tabular-nums text-primary-foreground"
                                  aria-label={t("admin.feedback.unread", { count: badgeValue(sub.badge) })}
                                >
                                  {badgeValue(sub.badge) > 99 ? "99+" : badgeValue(sub.badge)}
                                </span>
                              )}
                            </AppLink>
                          </AppButton>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </nav>
        </AppScrollArea>
      </aside>
    </>
  );
}
