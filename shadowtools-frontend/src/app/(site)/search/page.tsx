import type { Metadata } from "next";
import { PageHeader, SearchBox, ToolGrid } from "@/components/custom";
import { ROUTES } from "@/constants";
import { catalogServerService } from "@/services/catalog.service";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Search tools", robots: { index: false, follow: true } };

export default async function SearchPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const resolved = await searchParams;
  const q = (resolved.q ?? "").trim().slice(0, 100);
  const res = q ? await catalogServerService.searchTools(q, 60) : null;
  return (
    <div className="space-y-6">
      <PageHeader
        title={q ? `Results for “${q}”` : "Search tools"}
        breadcrumbs={[{ name: "Home", href: ROUTES.PUBLIC.HOME }, { name: "Search" }]}
        action={<div className="max-w-xl"><SearchBox size="lg" placeholder="Search tools, e.g. compress PDF" initial={q} /></div>}
      />
      {res && (
        <>
          {res.content.length > 0 && (
            <p className="text-sm text-muted-foreground" aria-live="polite">
              {res.totalElements} result{res.totalElements === 1 ? "" : "s"}
            </p>
          )}
          <ToolGrid
            tools={res.content}
            showCategory
            emptyTitle={`No tools match “${q}”`}
            emptyDescription="Try a shorter word such as “pdf” or “merge”."
          />
        </>
      )}
    </div>
  );
}
