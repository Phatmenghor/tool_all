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
  const surface = SURFACE_MAP[tool.categorySlug] ?? "from-slate-50/80 to-background dark:from-slate-900/50 dark:to-card";
  const iconTone = ICON_MAP[tool.categorySlug] ?? "bg-blue-600 text-white";

  return (
    <Link
      href={ROUTES.PUBLIC.TOOL(tool.categorySlug, tool.slug)}
      className={`group flex h-full flex-col justify-between gap-4 rounded-2xl border border-border/60 bg-gradient-to-br ${surface} p-4 shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:border-blue-500/40 hover:shadow-md focus:outline-none focus-visible:ring-2 focus-visible:ring-ring`}
    >
      <div className="flex items-start gap-3">
        <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl shadow-sm ${iconTone}`}>
          <CategoryIcon name={tool.categoryIcon} className="h-5 w-5" />
        </span>
        <div className="min-w-0 flex-1 space-y-1">
          <h3 className="truncate text-sm font-semibold tracking-tight group-hover:text-blue-600 dark:group-hover:text-blue-400">
            {tool.name}
          </h3>
          {tool.shortDescription && (
            <p className="line-clamp-2 text-xs leading-relaxed text-muted-foreground">{tool.shortDescription}</p>
          )}
          {showCategory && <p className="text-[11px] text-muted-foreground">{tool.categoryName}</p>}
        </div>
      </div>

      <div className="flex items-center justify-between pt-1">
        <Badge
          variant={live ? "secondary" : "outline"}
          className={live ? "rounded-full bg-blue-500/10 text-[11px] font-medium text-blue-700 dark:text-blue-300" : "rounded-full text-[11px]"}
        >
          {live ? "Free" : "Coming soon"}
        </Badge>
        <span className="flex h-7 w-7 items-center justify-center rounded-full border border-border/70 bg-background/80 text-muted-foreground transition group-hover:border-blue-500/40 group-hover:text-blue-600">
          <ArrowRight className="h-3.5 w-3.5" />
        </span>
      </div>
    </Link>
  );
}
