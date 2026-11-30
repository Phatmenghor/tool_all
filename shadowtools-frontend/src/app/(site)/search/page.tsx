import type { Metadata } from "next";
import { SearchBox } from "@/components/site/search-box";
import { ToolCard } from "@/components/site/tool-card";
import { Breadcrumbs } from "@/components/site/breadcrumbs";
import { serverPost } from "@/lib/api-server";
import { Paged, ToolSummary } from "@/types/catalog";

export const dynamic = "force-dynamic";
// Search result pages are thin by nature: keep them out of the index.
export const metadata: Metadata = { title: "Search tools", robots: { index: false, follow: true } };

export default async function SearchPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const resolved = await searchParams;
  const q = (resolved.q ?? "").trim().slice(0, 100);
  const res = q ? await serverPost<Paged<ToolSummary>>("/api/v1/public/tools/all", { search: q, pageSize: 60 }, 0) : null;
  return (
    <div className="space-y-8">
      <Breadcrumbs items={[{ name: "Home", href: "/" }, { name: "Search" }]} />
      <h1 className="text-3xl font-bold tracking-tight">{q ? `Results for “${q}”` : "Search tools"}</h1>
      <div className="max-w-xl"><SearchBox size="lg" placeholder="Search tools, e.g. compress PDF" initial={q} /></div>
      {res && (res.content.length ? (
        <>
          <p className="text-sm text-muted-foreground" aria-live="polite">{res.totalElements} result{res.totalElements === 1 ? "" : "s"}</p>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">{res.content.map((t) => <ToolCard key={t.id} tool={t} showCategory />)}</div>
        </>
      ) : (
        <p className="rounded-xl border border-dashed p-10 text-center text-muted-foreground">No tools match “{q}”. Try a shorter word such as “pdf” or “merge”.</p>
      ))}
    </div>
  );
}
