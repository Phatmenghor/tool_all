/* Header of a category / subcategory / group page: breadcrumbs, icon tile, title, counts and description. */
import { Breadcrumbs } from "@/components/site/breadcrumbs";
import { CategoryIconBadge } from "@/components/site/category-icon";
import { ROUTES } from "@/constants/app-routes/routes";
import type { CategoryCrumb, CategorySummary } from "@/features/categories";

export interface NodeHeaderProps {
  node: CategorySummary;
  crumbs: readonly CategoryCrumb[];
  homeLabel: string;
  categoriesLabel: string;
  toolsLabel: string;
  breadcrumbLabel: string;
  /** Top-level category slug of this branch. */
  tone: string;
}

/** Trail "Home > Categories > ... > node" plus the title block. */
export function NodeHeader({ node, crumbs, homeLabel, categoriesLabel, toolsLabel, breadcrumbLabel }: NodeHeaderProps) {
  const trail = [
    { name: homeLabel, href: "/" },
    { name: categoriesLabel, href: ROUTES.PUBLIC.CATEGORIES },
    ...crumbs.map((c) => ({ name: c.name, href: ROUTES.PUBLIC.CATEGORY(c.path) })),
  ];
  return (
    <header className="space-y-4">
      <Breadcrumbs items={trail} label={breadcrumbLabel} />
      <div className="flex items-start gap-4">
        <CategoryIconBadge
          name={node.icon}
          path={node.path || node.slug}
          className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-muted text-foreground"
          iconClassName="h-7 w-7"
        />
        <div className="min-w-0">
          <h1 className="title-page">{node.name}</h1>
          <p className="mt-0.5 text-sm text-muted-foreground" data-testid="node-count">
            {node.implementedTools === 1 ? `1 ${toolsLabel.toLowerCase()}` : `${node.implementedTools} ${toolsLabel.toLowerCase()}`}
          </p>
          {node.description && (
            <p className="mt-2 max-w-3xl text-sm leading-relaxed text-muted-foreground sm:text-base">{node.description}</p>
          )}
        </div>
      </div>
    </header>
  );
}
