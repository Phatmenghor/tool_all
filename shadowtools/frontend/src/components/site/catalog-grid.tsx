/** Catalog grid component (site area). */
import { CatalogSummary } from "@/features/catalogs";
import { CatalogCard } from "@/components/site/catalog-card";
import { EmptyState } from "@/components/site/empty-state";
import { cn } from "@/lib/utils";

export interface CatalogGridProps {
  catalogs: CatalogSummary[];
  /** Heading of the empty state (translated by the caller). */
  emptyTitle: string;
  className?: string;
}

/** Reusable, responsive 3-column catalog grid with built-in empty state. */
export function CatalogGrid({ catalogs, emptyTitle, className }: CatalogGridProps) {
  if (catalogs.length === 0) {
    return <EmptyState title={emptyTitle} />;
  }

  return (
    <div className={cn("grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3", className)}>
      {catalogs.map((catalog) => (
        <CatalogCard key={catalog.id} catalog={catalog} />
      ))}
    </div>
  );
}
