import { CalendarClock, Container, FileSearch, GitBranch, Palette, type LucideIcon } from "lucide-react";
import { categoryTone } from "@/components/site/category-icon";
import { cn } from "@/lib/utils";

/** A tool's icon on a soft tile in its category colour (`path` is the category path or slug). */
export function ToolIconBadge({
  icon: Icon,
  family,
  path,
  className,
}: {
  icon: LucideIcon;
  family?: string;
  path?: string | null;
  className?: string;
}) {
  const Glyph = family?.startsWith("git")
    ? GitBranch
    : family?.startsWith("cron")
      ? CalendarClock
      : family?.startsWith("docker")
        ? Container
        : family?.startsWith("color")
          ? Palette
          : family?.startsWith("mime")
            ? FileSearch
            : Icon;
  return (
    <span
      aria-hidden="true"
      data-category-tone={categoryTone(path)}
      className={cn("dn-badge-sm grid size-11 shrink-0 place-items-center rounded-xl sm:size-12", className)}
    >
      <Glyph className="size-6" strokeWidth={1.75} />
    </span>
  );
}
