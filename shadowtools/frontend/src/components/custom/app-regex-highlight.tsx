"use client";

/** App regex highlight component (custom area). */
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
  label = "Highlighted Matches",
  className,
  "data-testid": testId = "app-regex-highlight",
}: AppRegexHighlightProps) {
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
          "rounded px-0.5 font-semibold text-foreground",
          alt ? "bg-sky-400/25 ring-1 ring-sky-500/45" : "bg-amber-400/30 ring-1 ring-amber-500/45",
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
    <div
      data-testid={testId}
      className={cn("overflow-hidden rounded-xl border border-border/60 bg-background/80", className)}
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/50 bg-muted/25 px-3.5 py-2 text-xs">
        <span className="font-medium text-muted-foreground">{label}</span>
        <span className="font-mono text-[11px] font-semibold text-foreground">
          {hitCount === 0 ? "No matches" : `${hitCount} ${hitCount === 1 ? "match" : "matches"} highlighted`}
        </span>
      </div>
      <div className="select-all whitespace-pre-wrap break-words px-3.5 py-3 font-mono text-xs leading-relaxed text-foreground sm:text-[13px]">
        {nodes.length > 0 ? nodes : <span className="text-muted-foreground">(empty text)</span>}
      </div>
    </div>
  );
}
