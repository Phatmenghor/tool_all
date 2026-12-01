import Link from "next/link";
import { ROUTES } from "@/constants/app-routes/routes";
import { SITE_NAME } from "@/lib/site";
import { CategorySummary } from "@/types/catalog";

interface Labels { tagline: string; product: string; company: string; legal: string; rights: string }

export function SiteFooter({ labels, categories }: { labels: Labels; categories: CategorySummary[] }) {
  const col = "space-y-2 text-sm";
  const link = "text-muted-foreground hover:text-primary hover:underline";
  return (
    <footer className="mt-12 border-t border-border bg-card">
      <div className="mx-auto grid w-full max-w-7xl gap-8 px-4 py-12 sm:px-6 md:grid-cols-4 lg:px-8">
        <div className="space-y-3">
          <p className="text-lg font-bold">{SITE_NAME}</p>
          <p className="text-sm text-muted-foreground">{labels.tagline}</p>
        </div>
        <nav aria-label="Product" className={col}>
          <p className="font-semibold">{labels.product}</p>
          {categories.slice(0, 6).map((c) => (
            <p key={c.id}><Link href={ROUTES.PUBLIC.CATEGORY(c.slug)} className={link}>{c.name}</Link></p>
          ))}
          <p><Link href={ROUTES.PUBLIC.CATEGORIES} className={link}>All categories</Link></p>
        </nav>
        <nav aria-label="Company" className={col}>
          <p className="font-semibold">{labels.company}</p>
          <p><Link href={ROUTES.PUBLIC.ABOUT} className={link}>About</Link></p>
          <p><Link href={ROUTES.PUBLIC.BLOG} className={link}>Blog</Link></p>
          <p><Link href={ROUTES.PUBLIC.FAQ} className={link}>FAQ</Link></p>
          <p><Link href={ROUTES.PUBLIC.CONTACT} className={link}>Contact</Link></p>
        </nav>
        <nav aria-label="Legal" className={col}>
          <p className="font-semibold">{labels.legal}</p>
          <p><Link href={ROUTES.PUBLIC.PRIVACY} className={link}>Privacy Policy</Link></p>
          <p><Link href={ROUTES.PUBLIC.TERMS} className={link}>Terms of Service</Link></p>
          <p><Link href={ROUTES.PUBLIC.COOKIES} className={link}>Cookie Policy</Link></p>
        </nav>
      </div>
      <div className="border-t py-4 text-center text-xs text-muted-foreground">
        © {new Date().getFullYear()} {SITE_NAME}. {labels.rights}
      </div>
    </footer>
  );
}
