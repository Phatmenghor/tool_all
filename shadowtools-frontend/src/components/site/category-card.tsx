import Link from "next/link";
import { CategoryIcon } from "@/components/site/category-icon";
import { ROUTES } from "@/constants/app-routes/routes";
import { CategorySummary } from "@/types/catalog";

const TONE_MAP: Record<string, string> = {
  "pdf-tools": "bg-rose-500/12 text-rose-600 dark:bg-rose-500/20 dark:text-rose-400",
  "image-tools": "bg-sky-500/12 text-sky-600 dark:bg-sky-500/20 dark:text-sky-400",
  "ai-tools": "bg-violet-500/12 text-violet-600 dark:bg-violet-500/20 dark:text-violet-400",
  "developer-tools": "bg-emerald-500/12 text-emerald-600 dark:bg-emerald-500/20 dark:text-emerald-400",
  "calculator-tools": "bg-amber-500/12 text-amber-600 dark:bg-amber-500/20 dark:text-amber-400",
  "seo-marketing-tools": "bg-blue-500/12 text-blue-600 dark:bg-blue-500/20 dark:text-blue-400",
  "text-tools": "bg-green-500/12 text-green-600 dark:bg-green-500/20 dark:text-green-400",
  "qr-barcode-tools": "bg-purple-500/12 text-purple-600 dark:bg-purple-500/20 dark:text-purple-400",
  "audio-tools": "bg-pink-500/12 text-pink-600 dark:bg-pink-500/20 dark:text-pink-400",
  "video-tools": "bg-red-500/12 text-red-600 dark:bg-red-500/20 dark:text-red-400",
  "education-tools": "bg-indigo-500/12 text-indigo-600 dark:bg-indigo-500/20 dark:text-indigo-400",
  "business-tools": "bg-teal-500/12 text-teal-600 dark:bg-teal-500/20 dark:text-teal-400",
  "date-time-tools": "bg-orange-500/12 text-orange-600 dark:bg-orange-500/20 dark:text-orange-400",
  "security-privacy-tools": "bg-cyan-500/12 text-cyan-600 dark:bg-cyan-500/20 dark:text-cyan-400",
  "color-design-tools": "bg-fuchsia-500/12 text-fuchsia-600 dark:bg-fuchsia-500/20 dark:text-fuchsia-400",
};

export function CategoryCard({ category }: { category: CategorySummary }) {
  const active = category.status === "ACTIVE";
  const tone = TONE_MAP[category.slug] ?? "bg-primary/10 text-primary";

  return (
    <Link
      href={ROUTES.PUBLIC.CATEGORY(category.slug)}
      className="group flex items-center gap-2.5 rounded-xl border border-border bg-card p-3 shadow-sm transition-all duration-200 hover:-translate-y-1 hover:border-primary/40 hover:bg-accent/25 hover:shadow-md active:scale-[0.99] focus:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:p-3.5"
    >
      <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${tone}`}>
        <CategoryIcon name={category.icon} className="h-4 w-4" />
      </span>
      <div className="min-w-0 flex-1">
        <h3 className="truncate text-sm font-semibold leading-snug text-foreground transition-colors group-hover:text-primary">
          {category.name}
        </h3>
        <p className="truncate text-xs leading-normal text-muted-foreground">
          {active ? `${category.implementedTools} of ${category.plannedTools} tools` : `${category.plannedTools} tools`}
        </p>
      </div>
    </Link>
  );
}
