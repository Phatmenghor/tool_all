/* Application routes, grouped admin sidebar navigation, and breadcrumb helpers. */
import {
  Activity,
  BarChart3,
  FolderTree,
  Folders,
  MessageSquareText,
  Megaphone,
  Settings,
  ShieldCheck,
  Users,
  Wrench,
  Home,
  LucideIcon,
} from "lucide-react";

/** Every app route in one place. */
export const ROUTES = {
  PUBLIC: {
    HOME: "/",
    TOOLS: "/tools",
    FAVORITES: "/favorites",
    PROFILE: "/profile",
    CATEGORIES: "/categories",
    /** Page of a category, subcategory or group: a path of slugs ("developer-tools/nginx-tools") or its segments. */
    CATEGORY: (path: string | readonly string[]) => `/categories/${typeof path === "string" ? path : path.join("/")}`,
    /** All-tools explorer filtered by a category / subcategory slug. */
    TOOLS_IN: (slug: string) => `/tools?category=${slug}`,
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
    CATEGORY: (id: string) => `/admin/categories/${id}`,
    SUBCATEGORIES: "/admin/subcategories",
    USERS: "/admin/users",
    ROLES: "/admin/roles",
    SETTINGS: "/admin/settings",
    FEEDBACK: "/admin/feedback",
    TOOL_USAGE: "/admin/tool-usage",
    PROFILE: "/admin/profile",
  },
} as const;

/** One admin sidebar link. */
export type SidebarItem = {
  /** English title; also the stable id of the item. */
  title: string;
  /** i18n key (adminNav.*) used to show the title. */
  titleKey: string;
  href: string;
  icon: LucideIcon;
  /** Live counter shown next to the title (read from Redux by the sidebar). */
  badge?: "feedbackUnread";
};

/** A named, collapsible section of the admin sidebar. */
export type SidebarGroup = {
  title: string;
  titleKey: string;
  icon: LucideIcon;
  items: SidebarItem[];
  /** Shown as plain links, without a collapsible group header. */
  standalone?: boolean;
};

/* Grouped admin sidebar menu: Dashboard stands alone, the other links sit in collapsible groups. */
export const SIDEBAR_MENU: SidebarGroup[] = [
  {
    title: "Dashboard",
    titleKey: "adminNav.dashboard",
    icon: BarChart3,
    standalone: true,
    items: [{ title: "Dashboard", titleKey: "adminNav.dashboard", href: ROUTES.DASHBOARD.INDEX, icon: BarChart3 }],
  },
  {
    title: "Users & Roles",
    titleKey: "adminNav.usersRoles",
    icon: Users,
    items: [
      { title: "Roles", titleKey: "adminNav.roles", href: ROUTES.DASHBOARD.ROLES, icon: ShieldCheck },
      { title: "Users", titleKey: "adminNav.users", href: ROUTES.DASHBOARD.USERS, icon: Users },
    ],
  },
  {
    title: "Catalog",
    titleKey: "adminNav.catalog",
    icon: Wrench,
    items: [
      { title: "Categories", titleKey: "adminNav.categories", href: ROUTES.DASHBOARD.CATEGORIES, icon: FolderTree },
      { title: "Subcategories", titleKey: "adminNav.subcategories", href: ROUTES.DASHBOARD.SUBCATEGORIES, icon: Folders },
      { title: "Free API Management", titleKey: "adminNav.freeApi", href: "/admin/free-api", icon: Wrench },
      { title: "Tool category", titleKey: "adminNav.toolCategory", href: ROUTES.DASHBOARD.TOOLS, icon: Wrench },
    ],
  },
  {
    title: "Overview",
    titleKey: "adminNav.overview",
    icon: Activity,
    items: [
      { title: "Tool usage", titleKey: "adminNav.toolUsage", href: ROUTES.DASHBOARD.TOOL_USAGE, icon: Activity },
      {
        title: "Feedback",
        titleKey: "adminNav.feedback",
        href: ROUTES.DASHBOARD.FEEDBACK,
        icon: MessageSquareText,
        badge: "feedbackUnread",
      },
    ],
  },
  {
    title: "System",
    titleKey: "adminNav.system",
    icon: Settings,
    items: [
      { title: "Settings", titleKey: "adminNav.settings", href: ROUTES.DASHBOARD.SETTINGS, icon: Megaphone },
      { title: "View website", titleKey: "adminNav.viewWebsite", href: ROUTES.PUBLIC.HOME, icon: Home },
    ],
  },
];

/** Maps an English breadcrumb label to its i18n key (labels not listed, such as tool slugs, stay as they are). */
export const ADMIN_LABEL_KEYS: Record<string, string> = {
  Dashboard: "adminNav.dashboard",
  Users: "adminNav.users",
  Roles: "adminNav.roles",
  "Tool category": "adminNav.toolCategory",
  Categories: "adminNav.categories",
  Subcategories: "adminNav.subcategories",
  "Free API Management": "adminNav.freeApi",
  Settings: "adminNav.settings",
  Feedback: "adminNav.feedback",
  "Tool usage logs": "adminNav.toolUsageLogs",
  "My profile": "adminNav.myProfile",
  Edit: "adminNav.edit",
};

/** One breadcrumb of the admin top bar. */
export interface AdminBreadcrumb {
  label: string;
  href?: string;
}

const ADMIN_LABELS: Record<string, string> = {
  "/admin": "Dashboard",
  "/admin/users": "Users",
  "/admin/roles": "Roles",
  "/admin/tools": "Tool category",
  "/admin/categories": "Categories",
  "/admin/subcategories": "Subcategories",
  "/admin/free-api": "Free API Management",
  "/admin/settings": "Settings",
  "/admin/feedback": "Feedback",
  "/admin/tool-usage": "Tool usage logs",
  "/admin/profile": "My profile",
};

/* Resolve breadcrumbs for the admin topbar from the current pathname. */
export function getAdminBreadcrumbs(pathname: string): AdminBreadcrumb[] {
  const crumbs: AdminBreadcrumb[] = [{ label: "Dashboard", href: ROUTES.DASHBOARD.INDEX }];
  if (!pathname || pathname === ROUTES.DASHBOARD.INDEX) return crumbs;
  const editSlug = /^\/admin\/tools\/([^/]+)\/edit\/?$/.exec(pathname)?.[1];
  if (editSlug) {
    const slug = decodeURIComponent(editSlug);
    crumbs.push(
      { label: "Tool category", href: ROUTES.DASHBOARD.TOOLS },
      { label: slug, href: ROUTES.DASHBOARD.TOOL_PREVIEW(slug) },
      { label: "Edit" },
    );
    return crumbs;
  }
  const toolSlug = /^\/admin\/tools\/([^/]+)\/?$/.exec(pathname)?.[1];
  if (toolSlug) {
    crumbs.push({ label: "Tool category", href: ROUTES.DASHBOARD.TOOLS }, { label: decodeURIComponent(toolSlug) });
    return crumbs;
  }
  if (/^\/admin\/categories\/[^/]+\/?$/.test(pathname)) {
    crumbs.push({ label: "Categories", href: ROUTES.DASHBOARD.CATEGORIES }, { label: "Subcategories" });
    return crumbs;
  }
  const label = ADMIN_LABELS[pathname];
  if (label) {
    crumbs.push({ label });
  }
  return crumbs;
}
