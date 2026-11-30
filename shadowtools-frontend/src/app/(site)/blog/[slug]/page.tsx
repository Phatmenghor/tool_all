import type { Metadata } from "next";
import Link from "next/link";
import { Breadcrumbs } from "@/components/site/breadcrumbs";
import { JsonLd } from "@/components/site/json-ld";
import { ROUTES } from "@/constants/app-routes/routes";
import { serverGet } from "@/lib/api-server";
import { SITE_NAME, absoluteUrl, breadcrumbLd, clip } from "@/lib/site";
import { BlogDetail } from "@/types/catalog";

export const dynamic = "force-dynamic"; // rendered per request; data is cached by the fetch layer, so the build needs no backend

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const p = await serverGet<BlogDetail>(`/api/v1/public/blog/${slug}`);
  return {
    title: p.seoTitle || p.title,
    description: clip(p.seoDescription || p.summary, 158),
    alternates: { canonical: `/blog/${p.slug}` },
    openGraph: { type: "article", title: p.title, description: clip(p.seoDescription || p.summary, 158), url: absoluteUrl(`/blog/${p.slug}`), siteName: SITE_NAME, publishedTime: p.publishedAt ?? undefined },
  };
}

/** Post bodies are plain text with blank-line paragraphs: rendered as text nodes (never HTML), so an editor account cannot inject script. */
export default async function PostPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const p = await serverGet<BlogDetail>(`/api/v1/public/blog/${slug}`);
  const tools = (p.relatedToolSlugs ?? "").split(",").map((s) => s.trim()).filter(Boolean);
  return (
    <article className="mx-auto max-w-3xl space-y-6">
      <JsonLd data={{ "@context": "https://schema.org", "@type": "Article", headline: p.title, datePublished: p.publishedAt, mainEntityOfPage: absoluteUrl(`/blog/${p.slug}`), publisher: { "@type": "Organization", name: SITE_NAME } }} />
      <JsonLd data={breadcrumbLd([{ name: "Home", path: "/" }, { name: "Blog", path: "/blog" }, { name: p.title, path: `/blog/${p.slug}` }])} />
      <Breadcrumbs items={[{ name: "Home", href: "/" }, { name: "Blog", href: "/blog" }, { name: p.title }]} />
      <h1 className="text-4xl font-bold tracking-tight">{p.title}</h1>
      {p.publishedAt && <time dateTime={p.publishedAt} className="text-sm text-muted-foreground">{new Date(p.publishedAt).toLocaleDateString("en-US", { dateStyle: "long" })}</time>}
      <div className="space-y-4 leading-relaxed">{p.body.split(/\n{2,}/).map((para, i) => <p key={i}>{para}</p>)}</div>
      {tools.length > 0 && <p className="text-sm text-muted-foreground">Related tools: {tools.map((s, i) => <span key={s}>{i ? ", " : ""}<Link href={`${ROUTES.PUBLIC.SEARCH}?q=${s}`} className="text-primary hover:underline">{s}</Link></span>)}</p>}
    </article>
  );
}
