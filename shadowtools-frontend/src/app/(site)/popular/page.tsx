import type { Metadata } from "next";
import { PageHeader, ToolGrid } from "@/components/custom";
import { ROUTES } from "@/constants";
import { catalogServerService } from "@/services/catalog.service";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Popular tools", description: "The most used ShadowTools tools right now.", alternates: { canonical: "/popular" } };

export default async function Page() {
  const tools = await catalogServerService.getPopularTools(50);
  return (
    <div className="space-y-6">
      <PageHeader
        title="Popular tools"
        breadcrumbs={[{ name: "Home", href: ROUTES.PUBLIC.HOME }, { name: "Popular tools" }]}
      />
      <ToolGrid tools={tools} showCategory />
    </div>
  );
}
