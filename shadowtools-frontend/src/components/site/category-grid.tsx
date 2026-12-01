import { CategorySummary } from "@/types/catalog";
import { CategoryCard } from "@/components/site/category-card";
import { StaggerGrid, StaggerItem } from "@/components/site/motion-primitives";
import { EmptyState } from "@/components/site/empty-state";
import { cn } from "@/lib/utils";

export interface CategoryGridProps {
  categories: CategorySummary[];
  emptyTitle?: string;
  className?: string;
}

/** Reusable, animated, responsive 5-column category grid with built-in empty state. */
export function CategoryGrid({
  categories,
  emptyTitle = "No categories available",
  className,
}: CategoryGridProps) {
  if (categories.length === 0) {
    return <EmptyState title={emptyTitle} />;
  }

  return (
    <StaggerGrid className={cn("grid grid-cols-1 gap-3 xs:grid-cols-2 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5", className)}>
      {categories.map((category) => (
        <StaggerItem key={category.id}>
          <CategoryCard category={category} />
        </StaggerItem>
      ))}
    </StaggerGrid>
  );
}
