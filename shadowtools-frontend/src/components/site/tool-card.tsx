import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { CategoryIcon } from "@/components/site/category-icon";
import { ROUTES } from "@/constants/app-routes/routes";
import { ToolSummary } from "@/types/catalog";

const SURFACE_MAP: Record<string, string> = {
  "pdf-tools": "from-rose-50/90 to-background dark:from-rose-950/30 dark:to-card",
  "image-tools": "from-sky-50/90 to-background dark:from-sky-950/30 dark:to-card",
  "ai-tools": "from-violet-50/90 to-background dark:from-violet-950/30 dark:to-card",
  "developer-tools": "from-emerald-50/90 to-background dark:from-emerald-950/30 dark:to-card",
};

const ICON_MAP: Record<string, string> = {
  "pdf-tools": "bg-rose-500 text-white",
  "image-tools": "bg-sky-500 text-white",
  "ai-tools": "bg-violet-500 text-white",
  "developer-tools": "bg-emerald-500 text-white",
};

export function ToolCard({ tool, showCategory = false }: { tool: ToolSummary; showCategory?: boolean }) {
  const live = tool.status === "IMPLEMENTED" || tool.status === "TESTED" || tool.status === "READY";
  const surface = SURFACE_MAP[tool.categorySlug] ?? "from-muted/40 to-card";
  const iconTone = ICON_MAP[tool.categorySlug] ?? "bg-primary text-primary-foreground";

  return (
    <Link
      href={ROUTES.PUBLIC.TOOL(tool.categorySlug, tool.slug)}
      className="group flex h-full flex-col justify-between gap-3 rounded-xl border border-border bg-card p-3.5 shadow-sm transition-all duration-200 hover:-translate-y-1 hover:border-primary/40 hover:bg-accent/25 hover:shadow-lg active:scale-[0.99] focus:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:p-4"
    >
      <div className="flex items-start gap-2.5">
        <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg shadow-sm ${iconTone}`}>
          <CategoryIcon name={tool.categoryIcon} className="h-4 w-4" />
        </span>
        <div className="min-w-0 flex-1 space-y-0.5">
          <h3 className="truncate text-sm font-semibold leading-snug text-foreground transition-colors group-hover:text-primary">
            {tool.name}
          </h3>
          {tool.shortDescription && (
            <p className="line-clamp-2 text-xs leading-relaxed text-muted-foreground">{tool.shortDescription}</p>
          )}
          {showCategory && <p className="truncate text-[11px] text-muted-foreground">{tool.categoryName}</p>}
        </div>
      </div>

      <div className="flex items-center justify-between pt-0.5">
        <Badge
          variant={live ? "secondary" : "outline"}
          className={live ? "rounded-full bg-primary/12 px-2.5 py-0.5 text-[11px] font-medium leading-normal text-primary" : "rounded-full px-2.5 py-0.5 text-[11px] font-medium leading-normal"}
        >
          {live ? "Free" : "Coming soon"}
        </Badge>
        <span className="flex h-6 w-6 items-center justify-center rounded-full border border-border bg-background text-muted-foreground transition group-hover:border-primary/40 group-hover:text-primary">
          <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.85} />
        </span>
      </div>
    </Link>
  );
}
