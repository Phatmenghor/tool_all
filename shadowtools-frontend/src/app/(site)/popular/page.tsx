import type { Metadata } from "next";
import { ToolCard } from "@/components/site/tool-card";
import { Breadcrumbs } from "@/components/site/breadcrumbs";
import { serverGet } from "@/lib/api-server";
import { ToolSummary } from "@/types/catalog";

export const dynamic = "force-dynamic"; // rendered per request; data is cached by the fetch layer, so the build needs no backend
export const metadata: Metadata = { title: "Popular tools", description: "The most used ShadowTools tools right now.", alternates: { canonical: "/popular" } };

export default async function Page() {
  const tools = await serverGet<ToolSummary[]>("/api/v1/public/tools/popular?limit=50");
  return (
    <div className="space-y-8">
      <Breadcrumbs items={[{ name: "Home", href: "/" }, { name: "Popular tools" }]} />
      <h1 className="text-3xl font-bold tracking-tight">Popular tools</h1>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">{tools.map((t) => <ToolCard key={t.id} tool={t} showCategory />)}</div>
    </div>
  );
}
