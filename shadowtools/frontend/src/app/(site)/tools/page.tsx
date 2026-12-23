/** Page for the tools route. */
import type { Metadata } from "next";
import { ToolsExplorer } from "@/features/categories/components/tools-explorer";
import { getT } from "@/i18n/server";

/** Translated title and description for the tools page. */
export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t("meta.toolsTitle"), description: t("meta.toolsDescription"), alternates: { canonical: "/tools" } };
}

/** Route component: all tools page. */
export default async function AllToolsPage({ searchParams }: { searchParams: Promise<{ category?: string; group?: string; q?: string }> }) {
  const { category = "", group = "", q = "" } = await searchParams;
  return <ToolsExplorer initialCategory={category.slice(0, 80)} initialGroup={group.slice(0, 80)} initialQuery={q.slice(0, 100)} />;
}
