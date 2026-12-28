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
      className="group flex h-full min-w-0 flex-col items-start gap-2 rounded-2xl border border-border bg-card p-3 light:p-4 transition-colors hover:border-primary/40"
    >
      <span className="flex w-full min-w-0 items-center gap-2">
        <CategoryIconBadge
          name={node.icon}
          path={node.path || node.slug}
          className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary"
        />
        <span className="min-w-0 flex-1">
          <span className="block truncate font-medium" title={node.name}>
            {node.name}
          </span>
          <span className="block text-xs text-muted-foreground">
            {node.implementedTools === 1 ? t("category.toolCountOne") : t("category.toolCount", { count })}
          </span>
        </span>
        <ArrowRight className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
      </span>
      {node.description && <span className="line-clamp-2 text-xs text-muted-foreground">{node.description}</span>}
    </AppLink>
  );
}

/** Responsive grid of child nodes. */
export function ChildGrid({ nodes }: { nodes: readonly CategorySummary[] }) {
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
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
    <section aria-label={title} data-testid={testId} className="space-y-3">
      <h2 className="title-section">{title}</h2>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {tools.slice(0, 8).map((t) => (
          <ToolCard key={t.id} tool={t} />
        ))}
      </div>
    </section>
  );
}
