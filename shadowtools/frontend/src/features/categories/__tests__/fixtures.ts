/* Shared fixtures of the category tests: a small tree, node responses and tool rows. */
import type { CategoryNode, CategoryNodeData, CategorySummary, ToolSummary } from "@/features/categories";

export function node(over: Partial<CategoryNode> & Pick<CategoryNode, "id" | "slug" | "path" | "level" | "name">): CategoryNode {
  return {
    code: `cat_${over.slug}`,
    status: "ACTIVE",
    featured: false,
    sortOrder: 1,
    childCount: 0,
    toolCount: 0,
    plannedTools: 0,
    implementedTools: 0,
    icon: "Wrench",
    children: [],
    ...over,
  };
}

export const GROUP_CONFIG = node({
  id: "g1",
  slug: "configuration",
  path: "developer-tools/nginx-tools/configuration",
  level: 2,
  name: "Configuration",
  implementedTools: 2,
  toolCount: 2,
  parentSlug: "nginx-tools",
  parentId: "s1",
});
export const GROUP_SECURITY = node({
  id: "g2",
  slug: "security",
  path: "developer-tools/nginx-tools/security",
  level: 2,
  name: "Security",
  implementedTools: 1,
  toolCount: 1,
  parentSlug: "nginx-tools",
  parentId: "s1",
});
export const SUB_NGINX = node({
  id: "s1",
  slug: "nginx-tools",
  path: "developer-tools/nginx-tools",
  level: 1,
  name: "Nginx Tools",
  implementedTools: 3,
  childCount: 2,
  parentSlug: "developer-tools",
  parentId: "c1",
  children: [GROUP_CONFIG, GROUP_SECURITY],
});
export const SUB_JSON = node({
  id: "s2",
  slug: "json-tools",
  path: "developer-tools/json-tools",
  level: 1,
  name: "JSON Tools",
  implementedTools: 5,
  toolCount: 5,
  parentSlug: "developer-tools",
  parentId: "c1",
});
export const CAT_DEV = node({
  id: "c1",
  slug: "developer-tools",
  path: "developer-tools",
  level: 0,
  name: "Developer Tools",
  implementedTools: 8,
  childCount: 2,
  children: [SUB_NGINX, SUB_JSON],
});
export const CAT_DOCS = node({
  id: "c2",
  slug: "documents",
  path: "documents",
  level: 0,
  name: "Documents",
  implementedTools: 4,
  childCount: 1,
  children: [
    node({
      id: "s3",
      slug: "pdf-tools",
      path: "documents/pdf-tools",
      level: 1,
      name: "PDF Tools",
      implementedTools: 4,
      toolCount: 4,
      parentSlug: "documents",
      parentId: "c2",
    }),
  ],
});
export const TREE: CategoryNode[] = [CAT_DEV, CAT_DOCS];

export function tool(slug: string, name: string, over: Partial<ToolSummary> = {}): ToolSummary {
  return {
    id: slug,
    code: slug,
    slug,
    name,
    categorySlug: "developer-tools",
    categoryName: "Developer Tools",
    subcategorySlug: "nginx-tools",
    subcategoryName: "Nginx Tools",
    status: "READY",
    usable: true,
    strategy: "CLIENT_SIDE",
    shortDescription: `${name} description`,
    ...over,
  };
}

export const NGINX_TOOLS: ToolSummary[] = [
  tool("nginx-config-generator", "Nginx Config Generator", { groupSlug: "configuration", groupName: "Configuration", popular: true }),
  tool("nginx-config-validator", "Nginx Config Validator", { groupSlug: "configuration", groupName: "Configuration", featured: true }),
  tool("nginx-header-checker", "Security Header Checker", { groupSlug: "security", groupName: "Security" }),
];

const page = (content: ToolSummary[]) => ({
  content,
  pageNo: 1,
  pageSize: 100,
  totalElements: content.length,
  totalPages: 1,
  first: true,
  last: true,
  hasNext: false,
  hasPrevious: false,
});

/** Node response of the Nginx subcategory (two groups). */
export function nginxNodeData(tools: ToolSummary[] = NGINX_TOOLS): CategoryNodeData {
  const { children, ...summary } = SUB_NGINX;
  void children;
  return {
    node: summary as CategorySummary,
    breadcrumbs: [
      { name: "Developer Tools", slug: "developer-tools", path: "developer-tools", level: 0 },
      { name: "Nginx Tools", slug: "nginx-tools", path: "developer-tools/nginx-tools", level: 1 },
    ],
    children: [GROUP_CONFIG, GROUP_SECURITY],
    tools: page(tools),
    featuredTools: tools.filter((t) => t.featured),
    popularTools: tools.filter((t) => t.popular),
    relatedNodes: [SUB_JSON],
  };
}

/** Node response of the Developer Tools category (two subcategories). */
export function categoryNodeData(): CategoryNodeData {
  const { children, ...summary } = CAT_DEV;
  void children;
  return {
    node: summary as CategorySummary,
    breadcrumbs: [{ name: "Developer Tools", slug: "developer-tools", path: "developer-tools", level: 0 }],
    children: [SUB_NGINX, SUB_JSON],
    tools: page(NGINX_TOOLS),
    featuredTools: [NGINX_TOOLS[1]],
    popularTools: [NGINX_TOOLS[0]],
    relatedNodes: [CAT_DOCS],
  };
}
