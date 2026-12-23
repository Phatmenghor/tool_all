/** Static page component (site area). */
import { ReactNode } from "react";
import { Breadcrumbs } from "@/components/site/breadcrumbs";

export function StaticPage({ title, updated, children }: { title: string; updated?: string; children: ReactNode }) {
  return (
    <article className="mx-auto max-w-3xl space-y-6">
      <Breadcrumbs items={[{ name: "Home", href: "/" }, { name: title }]} />
      <h1 className="text-4xl font-bold tracking-tight">{title}</h1>
      {updated && <p className="text-sm text-muted-foreground">Last updated: {updated}</p>}
      <div className="space-y-5 leading-relaxed [&_a]:text-primary [&_a]:underline [&_h2]:mt-8 [&_h2]:text-2xl [&_h2]:font-semibold [&_ul]:list-disc [&_ul]:space-y-1 [&_ul]:pl-6">
        {children}
      </div>
    </article>
  );
}
