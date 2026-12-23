/* Overview blocks of a node page: subcategory/group cards, popular and featured rows, related nodes. */
import { ArrowRight } from "lucide-react";
import { AppLink } from "@/components/custom/app-link";
import { CategoryIcon } from "@/components/site/category-icon";
import { ToolCard } from "@/components/site/tool-card";
import { ROUTES } from "@/constants/app-routes/routes";
import { categoryGlow, categoryGradient } from "@/lib/category-tone";
import type { CategorySummary, ToolSummary } from "@/features/categories";

/** Card linking to a child node with its icon and tool count. */
function ChildCard({ node, tone, toolsLabel }: { node: CategorySummary; tone: string; toolsLabel: string }) {
  return (
    <AppLink
      href={ROUTES.PUBLIC.CATEGORY(node.path)}
      data-testid={`child-${node.slug}`}
      className="group flex h-full items-center gap-4 rounded-2xl bg-card p-4 ring-1 ring-border/60 transition-all hover:-translate-y-0.5 hover:shadow-lg hover:ring-primary/40"
    >
      <span
        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-white"
        style={{ background: categoryGradient(tone), boxShadow: categoryGlow(tone) }}
      >
        <CategoryIcon name={node.icon} className="h-5 w-5" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate font-semibold">{node.name}</span>
        <span className="block text-xs text-muted-foreground">{`${node.implementedTools} ${toolsLabel.toLowerCase()}`}</span>
        {node.description && <span className="mt-1 line-clamp-2 block text-xs text-muted-foreground">{node.description}</span>}
      </span>
      <ArrowRight className="h-4 w-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-1" aria-hidden="true" />
    </AppLink>
  );
}

/** Responsive grid of child nodes. */
export function ChildGrid({ nodes, tone, toolsLabel }: { nodes: readonly CategorySummary[]; tone: string; toolsLabel: string }) {
  return (
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
      {nodes.map((n) => (
        <ChildCard key={n.id} node={n} tone={tone} toolsLabel={toolsLabel} />
      ))}
    </div>
  );
}

/** A titled row of up to 8 tool cards (popular / featured). */
export function ToolRow({ title, tools, testId }: { title: string; tools: readonly ToolSummary[]; testId: string }) {
  if (tools.length === 0) return null;
  return (
    <section aria-label={title} data-testid={testId} className="space-y-3">
      <h2 className="text-lg font-bold tracking-tight">{title}</h2>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {tools.slice(0, 8).map((t) => (
          <ToolCard key={t.id} tool={t} />
        ))}
      </div>
    </section>
  );
}
