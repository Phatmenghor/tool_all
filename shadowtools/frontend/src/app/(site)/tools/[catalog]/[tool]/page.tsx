/** Page for the tools/[catalog]/[tool] route. */
import type { Metadata } from "next";
import { ToolPageView, toolMetadata } from "@/features/catalogs/components/tool-page";

/** Render on every request (data is not cached). */
export const dynamic = "force-dynamic";

interface Params {
  params: Promise<{ catalog: string; tool: string }>;
}

/** Builds the page metadata. */
export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { catalog, tool } = await params;
  return toolMetadata(catalog, tool);
}

/** Route component: tool page. */
export default async function ToolPage({ params }: Params) {
  const { catalog, tool } = await params;
  return <ToolPageView catalog={catalog} toolSlug={tool} />;
}
