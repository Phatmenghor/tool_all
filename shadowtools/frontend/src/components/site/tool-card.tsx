/** Tool card component (site area). */
import Link from "next/link";
import { ToolTitle } from "./tool-title";
import { ToolIconBadge } from "./tool-icon-badge";
import { FavoriteToolButton } from "@/components/site/favorite-tool-button";
import { ROUTES } from "@/constants/app-routes/routes";
import { toolVisual } from "@/lib/tool-visual";
import { ToolSummary } from "@/features/categories";

/** Tool card: its own icon and colour, name, two lines of description, and quick favorite button. Only usable tools are listed. */
export function ToolCard({ tool, showCategory = false }: { tool: ToolSummary; showCategory?: boolean }) {
  const { Icon } = toolVisual(tool.slug);
  return (
    <div className="group relative flex h-full min-w-0 flex-col gap-2 rounded-2xl border border-border bg-card p-4 transition-colors duration-200 hover:bg-muted/50 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring">
      <div className="flex min-w-0 items-center gap-2">
        <ToolIconBadge icon={Icon} family={tool.slug} />
        <ToolTitle title={tool.name} as="h3" className="flex-1 text-sm font-medium leading-snug">
          <Link href={ROUTES.PUBLIC.TOOL(tool.slug)} className="outline-none after:absolute after:inset-0 after:content-['']">
            {tool.name}
          </Link>
        </ToolTitle>
        <FavoriteToolButton tool={tool} iconOnly />
      </div>
      {tool.shortDescription && <p className="line-clamp-2 text-sm text-muted-foreground">{tool.shortDescription.replaceAll("`", "")}</p>}
      {showCategory && (
        <p className="mt-auto self-start rounded-md bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground">
          {tool.subcategoryName || tool.categoryName}
        </p>
      )}
    </div>
  );
}
