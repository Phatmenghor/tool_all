/* Shared tool heading, description, back link, and favorite action. */
import { ArrowLeft } from "lucide-react";
import type { ReactNode } from "react";
import { AppLink } from "@/components/custom/app-link";
import { ToolTitle } from "./tool-title";
import { ToolIconBadge } from "./tool-icon-badge";
import type { ToolVisual } from "@/lib/tool-visual";

/** Element the workspace fills with its "more actions" menu (share link, history). */
export const TOOL_HEADER_ACTIONS_ID = "tool-header-actions";

interface ToolHeaderProps {
  title: string;
  description?: string;
  visual: ToolVisual;
  slug?: string;
  /** Category path of the tool: sets the icon colour. */
  path?: string;
  backHref: string;
  backLabel: string;
  /** Status badge beside the title. */
  badge?: ReactNode;
  /** Right side, normally the favorite heart. */
  action?: ReactNode;
}

/** Seeded descriptions were cut at exactly 240 characters, often mid-word: end those on a whole word. */
function tidyDescription(description: string) {
  const text = description.replaceAll("`", "");
  if (description.length !== 240 || /[.!?។)]$/.test(text)) return text;
  return `${text.slice(0, text.lastIndexOf(" ")).replace(/[\s,;:–—-]+$/, "")}…`;
}

export function ToolHeader({
  title,
  description,
  visual,
  slug,
  path,
  backHref,
  backLabel,
  badge,
  action,
}: ToolHeaderProps) {
  return (
    <header
      className="grid min-h-12 min-w-0 grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-2 gap-y-1 sm:grid-cols-[auto_auto_minmax(0,1fr)_auto] sm:gap-x-3"
    >
      <AppLink
        href={backHref}
        title={backLabel}
        aria-label={backLabel}
        className="-ml-2 inline-flex h-[var(--control-md)] w-[var(--control-md)] shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground coarse:min-h-[var(--touch-target)] coarse:min-w-[var(--touch-target)]"
      >
        <ArrowLeft className="h-[1.375rem] w-[1.375rem]" aria-hidden="true" />
      </AppLink>
      {/* phones keep the title row light: back, title, favorite */}
      <span className="hidden sm:contents">
        <ToolIconBadge icon={visual.Icon} family={slug} path={path} />
      </span>
      <ToolTitle title={title} as="h1" className="title-tool" />
      <div className="flex items-center gap-1">
        {action}
        <div id={TOOL_HEADER_ACTIONS_ID} className="empty:hidden" />
      </div>
      {badge && <div className="col-span-full empty:hidden">{badge}</div>}
      {description && (
        <p className="col-span-full mt-2 hidden max-w-4xl break-words text-base text-description sm:block">
          {tidyDescription(description)}
        </p>
      )}
    </header>
  );
}
