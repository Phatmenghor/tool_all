/** Page for a category, subcategory or group: /categories/<category>[/<subcategory>[/<group>]]. */
import type { Metadata } from "next";
import { JsonLd } from "@/components/site/json-ld";
import { NodeView } from "@/features/categories/components/node-view";
import { categoryServerService } from "@/features/categories/categories.service";
import { getT } from "@/i18n/server";
import { absoluteUrl, breadcrumbLd, clip } from "@/lib/site";
import { loadNode, redirectOldSlug } from "./load";

/** Render on every request (data is not cached). */
export const dynamic = "force-dynamic";

interface Params {
  params: Promise<{ path: string[] }>;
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
