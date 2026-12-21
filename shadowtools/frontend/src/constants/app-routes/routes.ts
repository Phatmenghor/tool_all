/* Application routes, grouped admin sidebar navigation, and breadcrumb helpers. */
import { BarChart3, FolderTree, MessageSquareText, Megaphone, ScrollText, Settings, ShieldCheck, Users, Wrench, Home, LucideIcon } from "lucide-react";

export const ROUTES = {
  PUBLIC: {
    HOME: "/",
    TOOLS: "/tools",
    FAVORITES: "/favorites",
    PROFILE: "/profile",
    CATEGORIES: "/categories",
    CATEGORY: (slug: string) => `/tools?category=${slug}`,
    TOOL: (slug: string) => `/${slug}`,
    PRIVACY: "/privacy",
    TERMS: "/terms",
  },
  AUTH: { LOGIN: "/login", REGISTER: "/register", FORGOT: "/forgot-password" },
  ACCOUNT: {
    INDEX: "/account",
    HISTORY: "/account/history",
    FAVORITES: "/account/favorites",
  },
  DASHBOARD: {
    INDEX: "/admin",
    TOOLS: "/admin/tools",
    TOOL_PREVIEW: (slug: string) => `/admin/tools/${slug}`,
    TOOL_EDIT: (slug: string) => `/admin/tools/${slug}/edit`,
    CATEGORIES: "/admin/categories",
    USERS: "/admin/users",
    ROLES: "/admin/roles",
    SETTINGS: "/admin/settings",
    AUDIT_LOGS: "/admin/audit-logs",
    FEEDBACK: "/admin/feedback",
    PROFILE: "/admin/profile",
  },
} as const;

export type SidebarItem = {
  title: string;
  href?: string;
  icon?: LucideIcon;
  items?: SidebarItem[];
  /** Live counter shown next to the title (read from Redux by the sidebar). */
  badge?: "feedbackUnread";
};

/* Grouped admin sidebar menu (collapsible sections, Users & Roles on top). */
export const SIDEBAR_MENU: SidebarItem[] = [
  { title: "Dashboard", href: ROUTES.DASHBOARD.INDEX, icon: BarChart3 },
  {
    title: "Users & Roles",
    icon: Users,
    items: [
      { title: "Roles", href: ROUTES.DASHBOARD.ROLES, icon: ShieldCheck },
      { title: "Users", href: ROUTES.DASHBOARD.USERS, icon: Users },
    ],
  },
  {
    title: "Catalog",
    icon: Wrench,
    items: [
      { title: "Categories", href: ROUTES.DASHBOARD.CATEGORIES, icon: FolderTree },
      { title: "Free API Management", href: "/admin/free-api", icon: Wrench },
      { title: "Tool catalog", href: ROUTES.DASHBOARD.TOOLS, icon: Wrench },
    ],
  },
  { title: "Feedback", href: ROUTES.DASHBOARD.FEEDBACK, icon: MessageSquareText, badge: "feedbackUnread" },
  {
    title: "System",
    icon: Settings,
    items: [
      { title: "Settings", href: ROUTES.DASHBOARD.SETTINGS, icon: Megaphone },
      { title: "Audit logs", href: ROUTES.DASHBOARD.AUDIT_LOGS, icon: ScrollText },
    ],
  },
  { title: "View website", href: ROUTES.PUBLIC.HOME, icon: Home },
];

export interface AdminBreadcrumb {
  label: string;
  href?: string;
}

const ADMIN_LABELS: Record<string, string> = {
  "/admin": "Dashboard",
  "/admin/users": "Users",
  "/admin/roles": "Roles",
  "/admin/tools": "Tool catalog",
  "/admin/categories": "Categories",
  "/admin/settings": "Settings",
  "/admin/audit-logs": "Audit logs",
  "/admin/feedback": "Feedback",
  "/admin/profile": "My profile",
};

/* Resolve breadcrumbs for the admin topbar from the current pathname. */
export function getAdminBreadcrumbs(pathname: string): AdminBreadcrumb[] {
  const crumbs: AdminBreadcrumb[] = [{ label: "Dashboard", href: ROUTES.DASHBOARD.INDEX }];
  if (!pathname || pathname === ROUTES.DASHBOARD.INDEX) return crumbs;
  const editSlug = /^\/admin\/tools\/([^/]+)\/edit\/?$/.exec(pathname)?.[1];
  if (editSlug) {
    const slug = decodeURIComponent(editSlug);
    crumbs.push({ label: "Tool catalog", href: ROUTES.DASHBOARD.TOOLS }, { label: slug, href: ROUTES.DASHBOARD.TOOL_PREVIEW(slug) }, { label: "Edit" });
    return crumbs;
  }
  const toolSlug = /^\/admin\/tools\/([^/]+)\/?$/.exec(pathname)?.[1];
  if (toolSlug) {
    crumbs.push({ label: "Tool catalog", href: ROUTES.DASHBOARD.TOOLS }, { label: decodeURIComponent(toolSlug) });
    return crumbs;
  }
  const label = ADMIN_LABELS[pathname];
  if (label) {
    crumbs.push({ label });
  }
  return crumbs;
}

