/** Page for the tools/[catalog] route. */
import type { Metadata } from "next";
import { ToolPageView, toolMetadata } from "@/features/catalogs/components/tool-page";

/** Render on every request (data is not cached). */
export const dynamic = "force-dynamic";

interface Params {
  params: Promise<{ catalog: string }>;
}

/** The single segment is the tool slug (Next needs one param name per level). Short URL per tool: /tools/merge-pdf (same page as /tools/pdf-tools/merge-pdf, canonical points to the long one). */
export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { catalog: slug } = await params;
  return toolMetadata(undefined, slug);
}

/** Route component: short tool page. */
export default async function ShortToolPage({ params }: Params) {
  const { catalog: slug } = await params;
  return <ToolPageView toolSlug={slug} />;
}
