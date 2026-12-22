"use client";

/** Tool grid component (site area). */
import { ToolSummary } from "@/features/catalogs";
import { ToolCard } from "@/components/site/tool-card";
import { EmptyState } from "@/components/site/empty-state";
import { useOptionalI18n } from "@/context/i18n-provider";
import { cn } from "@/lib/utils";

export interface ToolGridProps {
  tools: ToolSummary[];
  showCatalog?: boolean;
  emptyTitle?: string;
  emptyDescription?: string;
  className?: string;
}

/** Reusable, responsive 3-column tool grid with built-in empty state. */
export function ToolGrid({
  tools,
  showCatalog = false,
  emptyTitle,
  emptyDescription,
  className,
}: ToolGridProps) {
  const { t } = useOptionalI18n();
  if (tools.length === 0) {
    return <EmptyState title={emptyTitle ?? t("catalog.noToolsFound")} description={emptyDescription} />;
  }

  return (
    <div className={cn("grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3", className)}>
      {tools.map((tool) => (
        <ToolCard key={tool.id} tool={tool} showCatalog={showCatalog} />
      ))}
    </div>
  );
}
