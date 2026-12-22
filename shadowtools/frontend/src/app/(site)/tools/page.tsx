/** Page for the tools route. */
import type { Metadata } from "next";
import { ToolsExplorer } from "@/components/site/tools-explorer";

export const metadata: Metadata = {
  title: "All online tools",
  description: "Every ShadowTools tool you can use right now. Search by name or pick a catalog.",
  alternates: { canonical: "/tools" },
};

export default async function AllToolsPage({ searchParams }: { searchParams: Promise<{ catalog?: string; group?: string; q?: string }> }) {
  const { catalog = "", group = "", q = "" } = await searchParams;
  return <ToolsExplorer initialCatalog={catalog.slice(0, 80)} initialGroup={group.slice(0, 80)} initialQuery={q.slice(0, 100)} />;
}
