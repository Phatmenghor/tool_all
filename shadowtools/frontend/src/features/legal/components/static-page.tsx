/* Layout for plain text pages (privacy, terms): breadcrumbs, title, last-updated line and styled content. */
import { ReactNode } from "react";
import { Breadcrumbs } from "@/components/site/breadcrumbs";
import { getT } from "@/i18n/server";

/** Static content page shell (server component, translated chrome). */
export async function StaticPage({ title, updated, children }: { title: string; updated?: string; children: ReactNode }) {
  const { t, locale } = await getT();
  const date = updated
    ? new Intl.DateTimeFormat(locale === "kh" ? "km-KH" : "en-US", { dateStyle: "medium" }).format(new Date(updated))
    : "";
  return (
    <article className="mx-auto max-w-3xl space-y-6">
      <Breadcrumbs label={t("adminNav.breadcrumb")} items={[{ name: t("nav.home"), href: "/" }, { name: title }]} />
      <h1 className="text-4xl font-bold tracking-tight">{title}</h1>
      {updated && <p className="text-sm text-muted-foreground">{t("site.lastUpdated", { date })}</p>}
      <div className="space-y-5 leading-relaxed [&_a]:text-primary [&_a]:underline [&_h2]:mt-8 [&_h2]:text-2xl [&_h2]:font-semibold [&_ul]:list-disc [&_ul]:space-y-1 [&_ul]:pl-6">
        {children}
      </div>
    </article>
  );
}
