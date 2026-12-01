/* Application routes, grouped admin sidebar navigation, and breadcrumb helpers. */
import { BarChart3, FileText, FolderTree, ListChecks, Megaphone, ScrollText, Settings, ShieldCheck, Users, Wrench, Home, LucideIcon } from "lucide-react";

export const ROUTES = {
  PUBLIC: {
    HOME: "/",
    TOOLS: "/tools",
    CATEGORIES: "/categories",
    CATEGORY: (slug: string) => `/categories/${slug}`,
    TOOL: (category: string, slug: string) => `/tools/${category}/${slug}`,
    POPULAR: "/popular",
    RECENT: "/recent",
    SEARCH: "/search",
    PRICING: "/pricing",
    BLOG: "/blog",
    POST: (slug: string) => `/blog/${slug}`,
    ABOUT: "/about",
    CONTACT: "/contact",
    PRIVACY: "/privacy",
    TERMS: "/terms",
    COOKIES: "/cookies",
    FAQ: "/faq",
  },
  AUTH: { LOGIN: "/login", REGISTER: "/register", FORGOT: "/forgot-password" },
  ACCOUNT: {
    INDEX: "/account",
    HISTORY: "/account/history",
    FAVORITES: "/account/favorites",
    SUBSCRIPTION: "/account/subscription",
    SETTINGS: "/account/settings",
  },
  DASHBOARD: {
    INDEX: "/admin",
    TOOLS: "/admin/tools",
    CATEGORIES: "/admin/categories",
    JOBS: "/admin/jobs",
    USERS: "/admin/users",
    ROLES: "/admin/roles",
    PLANS: "/admin/plans",
    BLOG: "/admin/blog",
    SETTINGS: "/admin/settings",
    AUDIT_LOGS: "/admin/audit-logs",
  },
} as const;

export type SidebarItem = {
  title: string;
  href?: string;
  icon?: LucideIcon;
  adminOnly?: boolean;
  items?: SidebarItem[];
};

/* Grouped admin sidebar menu (collapsible sections, Users & Roles on top). */
export const SIDEBAR_MENU: SidebarItem[] = [
  { title: "Dashboard", href: ROUTES.DASHBOARD.INDEX, icon: BarChart3 },
  {
    title: "Users & Roles",
    icon: Users,
    adminOnly: true,
    items: [
      { title: "Users", href: ROUTES.DASHBOARD.USERS, icon: Users, adminOnly: true },
      { title: "Roles", href: ROUTES.DASHBOARD.ROLES, icon: ShieldCheck, adminOnly: true },
    ],
  },
  {
    title: "Catalog",
    icon: Wrench,
    items: [
      { title: "Tool catalog", href: ROUTES.DASHBOARD.TOOLS, icon: Wrench },
      { title: "Categories", href: ROUTES.DASHBOARD.CATEGORIES, icon: FolderTree },
      { title: "Processing jobs", href: ROUTES.DASHBOARD.JOBS, icon: ListChecks },
    ],
  },
  {
    title: "Content",
    icon: FileText,
    items: [{ title: "Blog & SEO", href: ROUTES.DASHBOARD.BLOG, icon: FileText }],
  },
  {
    title: "System",
    icon: Settings,
    adminOnly: true,
    items: [
      { title: "Ads & settings", href: ROUTES.DASHBOARD.SETTINGS, icon: Megaphone, adminOnly: true },
      { title: "Audit logs", href: ROUTES.DASHBOARD.AUDIT_LOGS, icon: ScrollText, adminOnly: true },
    ],
  },
  { title: "View website", href: ROUTES.PUBLIC.HOME, icon: Home },
];

export const sidebarItems: SidebarItem[] = SIDEBAR_MENU;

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
  "/admin/jobs": "Processing jobs",
  "/admin/blog": "Blog & SEO",
  "/admin/settings": "Ads & settings",
  "/admin/audit-logs": "Audit logs",
};

/* Resolve breadcrumbs for the admin topbar from the current pathname. */
export function getAdminBreadcrumbs(pathname: string): AdminBreadcrumb[] {
  const crumbs: AdminBreadcrumb[] = [{ label: "Dashboard", href: ROUTES.DASHBOARD.INDEX }];
  if (!pathname || pathname === ROUTES.DASHBOARD.INDEX) return crumbs;
  const label = ADMIN_LABELS[pathname];
  if (label) {
    crumbs.push({ label });
  }
  return crumbs;
}

export const BRAND_ICON = Settings;
