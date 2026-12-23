/* Application routes, grouped admin sidebar navigation, and breadcrumb helpers. */
import {
  Activity,
  BarChart3,
  FolderTree,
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
    CATALOGS: "/catalogs",
    CATALOG: (slug: string) => `/tools?catalog=${slug}`,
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
    CATALOGS: "/admin/catalogs",
    USERS: "/admin/users",
    ROLES: "/admin/roles",
    SETTINGS: "/admin/settings",
    FEEDBACK: "/admin/feedback",
    TOOL_USAGE: "/admin/tool-usage",
    PROFILE: "/admin/profile",
  },
} as const;

/** One admin sidebar entry (a link or a group of links). */
export type SidebarItem = {
  /** English title; also the stable id of the item. */
  title: string;
  /** i18n key (adminNav.*) used to show the title. */
  titleKey: string;
  href?: string;
  icon?: LucideIcon;
  items?: SidebarItem[];
  /** Live counter shown next to the title (read from Redux by the sidebar). */
  badge?: "feedbackUnread";
};

/* Grouped admin sidebar menu (collapsible sections, Users & Roles on top). */
export const SIDEBAR_MENU: SidebarItem[] = [
  { title: "Dashboard", titleKey: "adminNav.dashboard", href: ROUTES.DASHBOARD.INDEX, icon: BarChart3 },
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
      { title: "Catalogs", titleKey: "adminNav.catalogs", href: ROUTES.DASHBOARD.CATALOGS, icon: FolderTree },
      { title: "Free API Management", titleKey: "adminNav.freeApi", href: "/admin/free-api", icon: Wrench },
      { title: "Tool catalog", titleKey: "adminNav.toolCatalog", href: ROUTES.DASHBOARD.TOOLS, icon: Wrench },
    ],
  },
  { title: "Tool usage", titleKey: "adminNav.toolUsage", href: ROUTES.DASHBOARD.TOOL_USAGE, icon: Activity },
  { title: "Feedback", titleKey: "adminNav.feedback", href: ROUTES.DASHBOARD.FEEDBACK, icon: MessageSquareText, badge: "feedbackUnread" },
  {
    title: "System",
    titleKey: "adminNav.system",
    icon: Settings,
    items: [{ title: "Settings", titleKey: "adminNav.settings", href: ROUTES.DASHBOARD.SETTINGS, icon: Megaphone }],
  },
  { title: "View website", titleKey: "adminNav.viewWebsite", href: ROUTES.PUBLIC.HOME, icon: Home },
];

/** Maps an English breadcrumb label to its i18n key (labels not listed, such as tool slugs, stay as they are). */
export const ADMIN_LABEL_KEYS: Record<string, string> = {
  Dashboard: "adminNav.dashboard",
  Users: "adminNav.users",
  Roles: "adminNav.roles",
  "Tool catalog": "adminNav.toolCatalog",
  Catalogs: "adminNav.catalogs",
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
  "/admin/tools": "Tool catalog",
  "/admin/catalogs": "Catalogs",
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
      { label: "Tool catalog", href: ROUTES.DASHBOARD.TOOLS },
      { label: slug, href: ROUTES.DASHBOARD.TOOL_PREVIEW(slug) },
      { label: "Edit" },
    );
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
