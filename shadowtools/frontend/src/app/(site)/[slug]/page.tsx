/** Page for the [slug] route. */
import type { Metadata } from "next";
import { ToolPageView, toolMetadata } from "@/features/catalogs/components/tool-page";

export const dynamic = "force-dynamic";

interface Params {
  params: Promise<{ slug: string }>;
}

/** Shortest URL: /merge-pdf. Fixed routes (/tools, /login, /admin …) win over this; unknown names 404 via the tool lookup. */
export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { slug } = await params;
  return toolMetadata(undefined, slug);
}

export default async function ShortToolPage({ params }: Params) {
  const { slug } = await params;
  return <ToolPageView toolSlug={slug} />;
}
