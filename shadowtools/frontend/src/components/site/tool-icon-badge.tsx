import { CalendarClock, Container, FileSearch, GitBranch, Palette, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

export function ToolIconBadge({ icon: Icon, family, className }: { icon: LucideIcon; family?: string; className?: string }) {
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
    <span aria-hidden="true" className={cn("grid size-10 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary", className)}>
      <Glyph className="size-5" strokeWidth={1.9} />
    </span>
  );
}
