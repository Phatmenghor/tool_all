import { BarChart3, FileText, FolderTree, ListChecks, Megaphone, ScrollText, Settings, Users, Wrench, CreditCard, Home, LucideIcon } from "lucide-react";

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
    PLANS: "/admin/plans",
    BLOG: "/admin/blog",
    SETTINGS: "/admin/settings",
    AUDIT_LOGS: "/admin/audit-logs",
  },
} as const;

export type SidebarItem = { title: string; href?: string; icon?: LucideIcon; adminOnly?: boolean };

export const sidebarItems: SidebarItem[] = [
  { title: "Dashboard", href: ROUTES.DASHBOARD.INDEX, icon: BarChart3 },
  { title: "Tool catalog", href: ROUTES.DASHBOARD.TOOLS, icon: Wrench },
  { title: "Categories", href: ROUTES.DASHBOARD.CATEGORIES, icon: FolderTree },
  { title: "Processing jobs", href: ROUTES.DASHBOARD.JOBS, icon: ListChecks },
  { title: "Blog & SEO", href: ROUTES.DASHBOARD.BLOG, icon: FileText },
  { title: "Users", href: ROUTES.DASHBOARD.USERS, icon: Users, adminOnly: true },
  { title: "Plans & billing", href: ROUTES.DASHBOARD.PLANS, icon: CreditCard, adminOnly: true },
  { title: "Ads & settings", href: ROUTES.DASHBOARD.SETTINGS, icon: Megaphone, adminOnly: true },
  { title: "Audit logs", href: ROUTES.DASHBOARD.AUDIT_LOGS, icon: ScrollText, adminOnly: true },
  { title: "View website", href: ROUTES.PUBLIC.HOME, icon: Home },
];

export const BRAND_ICON = Settings;
