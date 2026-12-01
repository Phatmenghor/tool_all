import type { Metadata } from "next";
import { ToolsExplorer } from "@/components/site/tools-explorer";

export const metadata: Metadata = {
  title: "All online tools",
  description: "Every ShadowTools tool you can use right now. Search by name or pick a category.",
  alternates: { canonical: "/tools" },
};

export default async function AllToolsPage({ searchParams }: { searchParams: Promise<{ category?: string; group?: string; q?: string }> }) {
  const { category = "", group = "", q = "" } = await searchParams;
  return <ToolsExplorer initialCategory={category.slice(0, 80)} initialGroup={group.slice(0, 80)} initialQuery={q.slice(0, 100)} />;
}
