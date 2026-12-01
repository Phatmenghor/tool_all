import { ToolSummary } from "@/types/catalog";
import { ToolCard } from "@/components/site/tool-card";
import { StaggerGrid, StaggerItem } from "@/components/site/motion-primitives";
import { EmptyState } from "@/components/site/empty-state";
import { cn } from "@/lib/utils";

export interface ToolGridProps {
  tools: ToolSummary[];
  showCategory?: boolean;
  emptyTitle?: string;
  emptyDescription?: string;
  className?: string;
}

/** Reusable, animated, responsive 4-column tool grid with built-in empty state. */
export function ToolGrid({
  tools,
  showCategory = false,
  emptyTitle = "No tools found",
  emptyDescription,
  className,
}: ToolGridProps) {
  if (tools.length === 0) {
    return <EmptyState title={emptyTitle} description={emptyDescription} />;
  }

  return (
    <StaggerGrid className={cn("grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4", className)}>
      {tools.map((tool) => (
        <StaggerItem key={tool.id} className="h-full">
          <ToolCard tool={tool} showCategory={showCategory} />
        </StaggerItem>
      ))}
    </StaggerGrid>
  );
}
