/** Tool card component (site area). */
import Link from "next/link";
import { ToolTitle } from "./tool-title";
import { ToolIconBadge } from "./tool-icon-badge";
import { FavoriteToolButton } from "@/components/site/favorite-tool-button";
import { ROUTES } from "@/constants/app-routes/routes";
import { toolVisual } from "@/lib/tool-visual";
import { ToolSummary } from "@/features/categories";

/** Tool card: category-coloured icon, name, favorite heart and up to three lines of description. The whole card opens the tool. */
export function ToolCard({ tool }: { tool: ToolSummary }) {
  const { Icon } = toolVisual(tool.slug);
  const description = tool.shortDescription?.replaceAll("`", "");
  return (
    <div className="ui-card-link dn-card-tool group relative flex h-full min-w-0 flex-col gap-3 p-5 sm:min-h-[11.5rem] sm:p-6 lg:p-7">
      <div className="flex min-w-0 items-center gap-3">
        <ToolIconBadge
          icon={Icon}
          family={tool.slug}
          path={tool.path || tool.categorySlug}
          className="dn-badge size-[3.25rem] rounded-2xl sm:size-14 [&_svg]:size-[1.625rem] sm:[&_svg]:size-7"
        />
        <ToolTitle title={tool.name} as="h3" className="title-tool-card flex-1">
          {/* The link covers the card, so its tooltip is where the clamped description can be read in full. */}
          <Link
            href={ROUTES.PUBLIC.TOOL(tool.slug)}
            title={description}
            className="outline-none after:absolute after:inset-0 after:content-['']"
          >
            {tool.name}
          </Link>
        </ToolTitle>
        <FavoriteToolButton tool={tool} iconOnly className="-mr-2 h-11 w-11" />
      </div>
      {description && <p className="card-desc line-clamp-3">{description}</p>}
    </div>
  );
}
