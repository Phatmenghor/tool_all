"use client";

/** App regex highlight component (custom area). */
import { useOptionalI18n } from "@/context/i18n-provider";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export interface RegexMatchSpan {
  index: number;
  end: number;
  match: string;
}

export interface AppRegexHighlightProps {
  text: string;
  matches: RegexMatchSpan[];
  label?: string;
  className?: string;
  "data-testid"?: string;
}

/** Reusable inline regex match highlighter using Unicode code-point offsets matching regexTester. */
export function AppRegexHighlight({
  text,
  matches,
  label: labelProp,
  className,
  "data-testid": testId = "app-regex-highlight",
}: AppRegexHighlightProps) {
  const { t } = useOptionalI18n();
  const label = labelProp ?? t("sharedUi.highlightedMatches");
  const cps = Array.from(text);
  const sorted = [...matches]
    .filter((m) => Number.isFinite(m.index) && Number.isFinite(m.end) && m.end > m.index && m.index >= 0 && m.end <= cps.length)
    .sort((a, b) => a.index - b.index || a.end - b.end);

  const nodes: ReactNode[] = [];
  let cursor = 0;
  let hitCount = 0;

  for (let i = 0; i < sorted.length; i++) {
    const m = sorted[i];
    if (m.index < cursor) continue;
    if (m.index > cursor) {
      nodes.push(cps.slice(cursor, m.index).join(""));
    }
    const piece = cps.slice(m.index, m.end).join("");
    const alt = hitCount % 2 === 1;
    nodes.push(
      <mark
        key={`${m.index}-${m.end}-${i}`}
        data-testid="regex-highlight-mark"
        title={`#${hitCount + 1} [${m.index}–${m.end}]`}
        className={cn(
          "rounded px-0.5 font-medium text-foreground",
          alt ? "bg-info/25 ring-1 ring-info/45" : "bg-warning/30 ring-1 ring-warning/45",
        )}
      >
        {piece}
      </mark>,
    );
    hitCount += 1;
    cursor = m.end;
  }

  if (cursor < cps.length) {
    nodes.push(cps.slice(cursor).join(""));
  }

  return (
    <div data-testid={testId} className={cn("overflow-hidden rounded-xl border border-border/60 bg-background/80", className)}>
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/50 bg-muted/25 px-3.5 py-2 text-xs">
        <span className="font-medium text-muted-foreground">{label}</span>
        <span className="font-mono text-xs font-medium text-foreground">
          {hitCount === 0
            ? t("sharedUi.noMatches")
            : hitCount === 1
              ? t("sharedUi.oneHighlighted")
              : t("sharedUi.manyHighlighted", { count: hitCount })}
        </span>
      </div>
      <div className="select-all whitespace-pre-wrap break-words px-3.5 py-3 font-mono text-xs leading-relaxed text-foreground sm:text-[13px]">
        {nodes.length > 0 ? nodes : <span className="text-muted-foreground">{t("sharedUi.emptyText")}</span>}
      </div>
    </div>
  );
}
