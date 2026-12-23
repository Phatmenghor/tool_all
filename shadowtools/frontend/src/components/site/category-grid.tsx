/** Category grid component (site area). */
import type { CategoryNode, CategorySummary } from "@/features/categories";
import { CategoryCard } from "@/components/site/category-card";
import { EmptyState } from "@/components/site/empty-state";
import { cn } from "@/lib/utils";

export interface CategoryGridProps {
  categories: (CategorySummary | CategoryNode)[];
  /** Heading of the empty state (translated by the caller). */
  emptyTitle: string;
  className?: string;
}

/** Reusable, responsive 3-column category grid with built-in empty state. */
export function CategoryGrid({ categories, emptyTitle, className }: CategoryGridProps) {
  if (categories.length === 0) {
    return <EmptyState title={emptyTitle} />;
  }

  return (
    <div className={cn("grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3", className)}>
      {categories.map((category) => (
        <CategoryCard key={category.id} category={category} />
      ))}
    </div>
  );
}
