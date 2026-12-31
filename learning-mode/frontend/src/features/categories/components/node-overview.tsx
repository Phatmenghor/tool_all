"use client";

/* Overview blocks of a node page: subcategory/group cards, popular and featured rows, related nodes. */
import { ArrowRight } from "lucide-react";
import { AppLink } from "@/components/custom/app-link";
import { CategoryIconBadge } from "@/components/site/category-icon";
import { ToolCard } from "@/components/site/tool-card";
import { ROUTES } from "@/constants/app-routes/routes";
import { useOptionalI18n } from "@/context/i18n-provider";
import type { CategorySummary, ToolSummary } from "@/features/categories";

/** Card linking to a child node with its icon and tool count. */
function ChildCard({ node }: { node: CategorySummary }) {
  const { t, locale } = useOptionalI18n();
  const count = new Intl.NumberFormat(locale === "kh" ? "km-KH" : "en-US").format(node.implementedTools);
  return (
    <AppLink
      href={ROUTES.PUBLIC.CATEGORY(node.path)}
      data-testid={`child-${node.slug}`}
      className="ui-card-link group flex h-full min-w-0 flex-col items-stretch gap-3 p-5 text-foreground hover:text-foreground sm:p-7"
    >
      <span className="flex w-full min-w-0 items-center gap-3.5">
        <CategoryIconBadge
          name={node.icon}
          path={node.path || node.slug}
          className="dn-badge grid size-12 shrink-0 place-items-center rounded-2xl sm:size-14"
          iconClassName="size-6 sm:size-7"
        />
        <span className="min-w-0 flex-1">
          <span className="title-category-card block break-words" title={node.name}>
            {node.name}
          </span>
          <span className="block text-sm text-muted-foreground">
            {node.implementedTools === 1 ? t("category.toolCountOne") : t("category.toolCount", { count })}
          </span>
        </span>
        <ArrowRight
          className="size-5 shrink-0 text-muted-foreground transition-transform duration-200 group-hover:translate-x-0.5"
          strokeWidth={1.75}
          aria-hidden="true"
        />
      </span>
      {node.description && <span className="card-desc line-clamp-2">{node.description}</span>}
    </AppLink>
  );
}

/** Responsive grid of child nodes. */
export function ChildGrid({ nodes }: { nodes: readonly CategorySummary[] }) {
  return (
    <div className="ui-card-grid">
      {nodes.map((n) => (
        <ChildCard key={n.id} node={n} />
      ))}
    </div>
  );
}

/** A titled row of up to 8 tool cards (popular / featured). */
export function ToolRow({ title, tools, testId }: { title: string; tools: readonly ToolSummary[]; testId: string }) {
  if (tools.length === 0) return null;
  return (
    <section aria-label={title} data-testid={testId} className="space-y-5">
      <h2 className="title-section">{title}</h2>
      <div className="ui-card-grid">
        {tools.slice(0, 8).map((t) => (
          <ToolCard key={t.id} tool={t} />
        ))}
      </div>
    </section>
  );
}
