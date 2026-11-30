import type { Metadata } from "next";
import { ToolCard } from "@/components/site/tool-card";
import { Breadcrumbs } from "@/components/site/breadcrumbs";
import { serverGet } from "@/lib/api-server";
import { ToolSummary } from "@/types/catalog";

export const dynamic = "force-dynamic"; // rendered per request; data is cached by the fetch layer, so the build needs no backend
export const metadata: Metadata = { title: "Recently added tools", description: "The newest tools available on ShadowTools.", alternates: { canonical: "/recent" } };

export default async function Page() {
  const tools = await serverGet<ToolSummary[]>("/api/v1/public/tools/recent?limit=50");
  return (
    <div className="space-y-8">
      <Breadcrumbs items={[{ name: "Home", href: "/" }, { name: "Recently added tools" }]} />
      <h1 className="text-3xl font-bold tracking-tight">Recently added tools</h1>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">{tools.map((t) => <ToolCard key={t.id} tool={t} showCategory />)}</div>
    </div>
  );
}
