import type { Metadata } from "next";
import Link from "next/link";
import { Breadcrumbs } from "@/components/site/breadcrumbs";
import { ROUTES } from "@/constants/app-routes/routes";
import { serverGet } from "@/lib/api-server";
import { BlogSummary, Paged } from "@/types/catalog";

export const dynamic = "force-dynamic"; // rendered per request; data is cached by the fetch layer, so the build needs no backend
export const metadata: Metadata = { title: "Guides & tutorials", description: "How-to guides for working with PDFs and documents.", alternates: { canonical: "/blog" } };

export default async function BlogPage() {
  const posts = await serverGet<Paged<BlogSummary>>("/api/v1/public/blog?pageSize=30");
  return (
    <div className="space-y-8">
      <Breadcrumbs items={[{ name: "Home", href: "/" }, { name: "Blog" }]} />
      <h1 className="text-3xl font-bold tracking-tight">Guides &amp; tutorials</h1>
      {posts.content.length === 0 ? <p className="text-muted-foreground">No articles have been published yet.</p> : (
        <div className="grid gap-5 md:grid-cols-2">
          {posts.content.map((p) => (
            <article key={p.id} className="rounded-xl border bg-card p-5">
              <h2 className="text-lg font-semibold"><Link href={ROUTES.PUBLIC.POST(p.slug)} className="hover:text-primary hover:underline">{p.title}</Link></h2>
              {p.publishedAt && <time dateTime={p.publishedAt} className="text-xs text-muted-foreground">{new Date(p.publishedAt).toLocaleDateString("en-US", { dateStyle: "medium" })}</time>}
              {p.summary && <p className="mt-2 text-sm text-muted-foreground">{p.summary}</p>}
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
