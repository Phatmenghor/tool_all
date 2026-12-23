/** Tool card component (site area). */
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { FavoriteToolButton } from "@/components/site/favorite-tool-button";
import { ROUTES } from "@/constants/app-routes/routes";
import { toolVisual } from "@/lib/tool-visual";
import { ToolSummary } from "@/features/categories";

/** Tool card: its own icon and colour, name, two lines of description, and quick favorite button. Only usable tools are listed. */
export function ToolCard({ tool, showCategory = false }: { tool: ToolSummary; showCategory?: boolean }) {
  const { Icon, gradient, glow } = toolVisual(tool.slug);
  return (
    <Link
      href={ROUTES.PUBLIC.TOOL(tool.slug)}
      className="group relative flex h-full flex-col gap-4 overflow-hidden rounded-3xl bg-card p-5 ring-1 ring-border/60 transition-all duration-300 hover:-translate-y-1 hover:shadow-xl hover:ring-primary/40 focus:outline-none focus-visible:ring-2 focus-visible:ring-ring active:scale-[0.99]"
    >
      <div className="flex items-start justify-between gap-2">
        <span
          className="flex h-12 w-12 items-center justify-center rounded-2xl text-white"
          style={{ background: gradient, boxShadow: glow }}
        >
          <Icon className="h-6 w-6" strokeWidth={1.9} />
        </span>
        <div className="flex items-center gap-1.5">
          <FavoriteToolButton tool={tool} iconOnly />
          <span className="flex h-8 w-8 items-center justify-center rounded-full bg-muted text-muted-foreground opacity-0 transition-all duration-300 group-hover:bg-primary group-hover:text-primary-foreground group-hover:opacity-100">
            <ArrowUpRight className="h-4 w-4" strokeWidth={2} />
          </span>
        </div>
      </div>
      <div className="min-w-0 space-y-1">
        <h3 className="text-base font-semibold leading-snug tracking-tight">{tool.name}</h3>
        {tool.shortDescription && <p className="line-clamp-2 text-sm leading-relaxed text-muted-foreground">{tool.shortDescription}</p>}
      </div>
      {showCategory && <p className="mt-auto text-xs font-medium text-muted-foreground">{tool.categoryName}</p>}
    </Link>
  );
}
