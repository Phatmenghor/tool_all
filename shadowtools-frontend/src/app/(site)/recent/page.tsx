import type { Metadata } from "next";
import { PageHeader, ToolGrid } from "@/components/custom";
import { ROUTES } from "@/constants";
import { catalogServerService } from "@/services/catalog.service";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Recently added tools", description: "The newest tools available on ShadowTools.", alternates: { canonical: "/recent" } };

export default async function Page() {
  const tools = await catalogServerService.getRecentTools(50);
  return (
    <div className="space-y-6">
      <PageHeader
        title="Recently added tools"
        breadcrumbs={[{ name: "Home", href: ROUTES.PUBLIC.HOME }, { name: "Recently added tools" }]}
      />
      <ToolGrid tools={tools} showCategory />
    </div>
  );
}
