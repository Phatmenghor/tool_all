/* Shared tool heading, description, back link, and favorite action. */
import { ArrowLeft } from "lucide-react";
import type { ReactNode } from "react";
import { AppLink } from "@/components/custom/app-link";
import { ToolTitle } from "./tool-title";
import { ToolIconBadge } from "./tool-icon-badge";
import { cn } from "@/lib/utils";
import type { ToolVisual } from "@/lib/tool-visual";

interface ToolHeaderProps {
  title: string;
  description?: string;
  visual: ToolVisual;
  slug?: string;
  backHref: string;
  backLabel: string;
  backInMobileTrail?: boolean;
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

export function ToolHeader({ title, description, visual, slug, backHref, backLabel, backInMobileTrail, badge, action }: ToolHeaderProps) {
  return (
    <header
      className={cn(
        "grid min-h-12 min-w-0 grid-cols-[auto_auto_minmax(0,1fr)_auto] items-center gap-x-2 gap-y-1 sm:gap-x-3",
        backInMobileTrail && "max-sm:grid-cols-[auto_minmax(0,1fr)_auto]",
      )}
    >
      <AppLink
        href={backHref}
        title={backLabel}
        aria-label={backLabel}
        className={cn(
          "-ml-2 inline-flex h-[var(--control-md)] w-[var(--control-md)] shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground coarse:min-h-[var(--touch-target)] coarse:min-w-[var(--touch-target)]",
          backInMobileTrail && "max-sm:hidden",
        )}
      >
        <ArrowLeft className="h-5 w-5" aria-hidden="true" />
      </AppLink>
      <ToolIconBadge icon={visual.Icon} family={slug} />
      <ToolTitle title={title} as="h1" className="text-lg font-medium leading-snug tracking-tight sm:text-xl" />
      <div>{action}</div>
      {badge && <div className="col-span-full empty:hidden">{badge}</div>}
      {description && (
        <p className="col-span-full hidden break-words text-sm text-muted-foreground sm:block">{tidyDescription(description)}</p>
      )}
    </header>
  );
}
