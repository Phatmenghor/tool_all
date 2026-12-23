/** Page for a category, subcategory or group: /categories/<category>[/<subcategory>[/<group>]]. */
import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";
import { JsonLd } from "@/components/site/json-ld";
import { NodeView } from "@/features/categories/components/node-view";
import { categoryServerService } from "@/features/categories/categories.service";
import { getT } from "@/i18n/server";
import { absoluteUrl, breadcrumbLd, clip } from "@/lib/site";
import type { CategoryNodeData } from "@/features/categories";

/** Render on every request (data is not cached). */
export const dynamic = "force-dynamic";

interface Params {
  params: Promise<{ path: string[] }>;
}

const VALID = /^[a-z0-9-]+$/;

/** Loads the node, or null when the API says 404 (any other failure throws to the error page). */
async function loadNode(path: string[]): Promise<CategoryNodeData | null> {
  if (path.length > 3 || !path.every((s) => VALID.test(s))) return null;
  try {
    return await categoryServerService.getNode({ path, pageNo: 1, pageSize: path.length > 1 ? 100 : 24 });
  } catch (e) {
    if (e instanceof Error && e.message.includes("Backend 404")) return null;
    throw e;
  }
}

/** Old top-level slugs live on: /categories/json-tools -> /categories/developer-tools/json-tools (308). */
async function redirectOldSlug(path: string[]): Promise<never> {
  const hit = (await categoryServerService.getRedirects()).find((r) => r.oldSlug === path[0]);
  if (hit && hit.path !== path[0]) permanentRedirect(`/categories/${[hit.path, ...path.slice(1)].join("/")}`);
  notFound();
}

/** Title, description and canonical URL of the node. */
export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { path } = await params;
  const data = await loadNode(path);
  if (!data) return {};
  const { node } = data;
  const title = node.seoTitle || node.name;
  const description = clip(node.seoDescription || node.description, 158);
  const canonical = `/categories/${node.path}`;
  return { title, description, alternates: { canonical }, openGraph: { title, description, url: absoluteUrl(canonical) } };
}

/** Route component: category, subcategory or group page. */
export default async function CategoryNodePage({ params }: Params) {
  const { path } = await params;
  const [{ t }, data, tree] = await Promise.all([getT(), loadNode(path), categoryServerService.getTree().catch(() => [])]);
  if (!data) return redirectOldSlug(path);
  return (
    <>
      <JsonLd
        data={breadcrumbLd([
          { name: t("nav.home"), path: "/" },
          { name: t("nav.categories"), path: "/categories" },
          ...data.breadcrumbs.map((c) => ({ name: c.name, path: `/categories/${c.path}` })),
        ])}
      />
      <NodeView initial={data} tree={tree} tone={path[0]} />
    </>
  );
}
