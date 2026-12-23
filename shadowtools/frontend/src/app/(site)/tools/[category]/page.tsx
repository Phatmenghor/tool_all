/** Page for the tools/[category] route: an old category URL redirects to /categories/<path>, anything else is the short tool URL. */
import type { Metadata } from "next";
import { permanentRedirect } from "next/navigation";
import { ToolPageView, toolMetadata } from "@/features/categories/components/tool-page";
import { categoryServerService } from "@/features/categories/categories.service";

/** Render on every request (data is not cached). */
export const dynamic = "force-dynamic";

interface Params {
  params: Promise<{ category: string }>;
}

/** /tools/json-tools (old category slug) -> /categories/<new path>, 308. */
async function redirectIfOldCategory(slug: string) {
  const hit = (await categoryServerService.getRedirects()).find((r) => r.oldSlug === slug);
  if (hit) permanentRedirect(`/categories/${hit.path}`);
}

/** The single segment is the tool slug (Next needs one param name per level). Short URL per tool: /tools/merge-pdf (same page as /merge-pdf). */
export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { category: slug } = await params;
  await redirectIfOldCategory(slug);
  return toolMetadata(undefined, slug);
}

/** Route component: short tool page. */
export default async function ShortToolPage({ params }: Params) {
  const { category: slug } = await params;
  await redirectIfOldCategory(slug);
  return <ToolPageView toolSlug={slug} />;
}
