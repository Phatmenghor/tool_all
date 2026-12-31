"use client";

/** Site footer component (site area). */
import Link from "next/link";
import { ROUTES } from "@/constants/app-routes/routes";
import { useOptionalI18n } from "@/context/i18n-provider";
import { SITE_NAME } from "@/lib/site";
import { BrandLogo } from "@/components/site/brand-logo";

interface Labels {
  tagline: string;
  rights: string;
  tools: string;
  categories: string;
  privacy: string;
  terms: string;
}

/** Minimal footer: brand, four useful links, copyright. */
export function SiteFooter({ labels }: { labels: Labels }) {
  const { t } = useOptionalI18n();
  const link =
    "inline-flex h-[var(--control-md)] coarse:min-h-[var(--touch-target)] items-center text-muted-foreground transition-colors hover:text-foreground";
  return (
    <footer id="site-footer" tabIndex={-1} className="dn-footer mt-16 border-t border-border bg-surface-1">
      <div className="mx-auto flex w-full max-w-[90rem] flex-col gap-4 px-4 py-10 sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-10">
        <div>
          <BrandLogo />
          <p className="mt-2 text-sm text-muted-foreground">{labels.tagline}</p>
        </div>
        <nav aria-label={t("nav.footerNav")} className="flex flex-wrap gap-x-6 gap-y-2 text-sm">
          <Link href={ROUTES.PUBLIC.TOOLS} className={link}>
            {labels.tools}
          </Link>
          <Link href={ROUTES.PUBLIC.CATEGORIES} className={link}>
            {labels.categories}
          </Link>
          <Link href={ROUTES.PUBLIC.PRIVACY} className={link}>
            {labels.privacy}
          </Link>
          <Link href={ROUTES.PUBLIC.TERMS} className={link}>
            {labels.terms}
          </Link>
        </nav>
      </div>
      <p className="pb-6 text-center text-xs text-muted-foreground">
        © {new Date().getFullYear()} {SITE_NAME}. {labels.rights}
      </p>
    </footer>
  );
}
