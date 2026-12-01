import type { Metadata } from "next";
import { ToolPageView, toolMetadata } from "@/components/site/tool-page";

export const dynamic = "force-dynamic";

interface Params { params: Promise<{ category: string; tool: string }> }

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { category, tool } = await params;
  return toolMetadata(category, tool);
}

export default async function ToolPage({ params }: Params) {
  const { category, tool } = await params;
  return <ToolPageView category={category} toolSlug={tool} />;
}
