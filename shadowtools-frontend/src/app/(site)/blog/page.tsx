import type { Metadata } from "next";
import { AppCard, AppCardContent, AppLink, EmptyState, PageHeader } from "@/components/custom";
import { ROUTES } from "@/constants";
import { catalogServerService } from "@/services/catalog.service";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Guides & tutorials", description: "How-to guides for working with PDFs and documents.", alternates: { canonical: "/blog" } };

export default async function BlogPage() {
  const posts = await catalogServerService.getBlogPosts(30);
  return (
    <div className="space-y-6">
      <PageHeader
        title="Guides & tutorials"
        breadcrumbs={[{ name: "Home", href: ROUTES.PUBLIC.HOME }, { name: "Blog" }]}
      />
      {posts.content.length === 0 ? (
        <EmptyState title="No articles have been published yet." />
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {posts.content.map((p) => (
            <AppCard key={p.id}>
              <AppCardContent className="p-5">
                <h2 className="text-base font-semibold">
                  <AppLink href={ROUTES.PUBLIC.POST(p.slug)} variant="primary">
                    {p.title}
                  </AppLink>
                </h2>
                {p.publishedAt && (
                  <time dateTime={p.publishedAt} className="text-xs text-muted-foreground">
                    {new Date(p.publishedAt).toLocaleDateString("en-US", { dateStyle: "medium" })}
                  </time>
                )}
                {p.summary && <p className="mt-2 text-sm text-muted-foreground">{p.summary}</p>}
              </AppCardContent>
            </AppCard>
          ))}
        </div>
      )}
    </div>
  );
}
