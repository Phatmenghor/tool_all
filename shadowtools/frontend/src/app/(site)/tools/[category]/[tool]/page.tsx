/** Page for the tools/[category]/[tool] route. */
import type { Metadata } from "next";
import { ToolPageView, toolMetadata } from "@/features/categories/components/tool-page";

/** Render on every request (data is not cached). */
export const dynamic = "force-dynamic";

interface Params {
  params: Promise<{ category: string; tool: string }>;
}

/** Builds the page metadata. */
export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { category, tool } = await params;
  return toolMetadata(category, tool);
}

/** Route component: tool page. */
export default async function ToolPage({ params }: Params) {
  const { category, tool } = await params;
  return <ToolPageView category={category} toolSlug={tool} />;
}
