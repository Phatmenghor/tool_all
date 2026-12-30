"use client";

/* Unified line diff viewer. */
import { cn } from "@/lib/utils";
import type { DiffLine } from "../lib/json-views";

/** Unified line diff: removed lines in red, added lines in green. */
export function DiffView({ lines, className }: { lines: DiffLine[]; className?: string }) {
  let a = 0;
  let b = 0;
  return (
    <div className={cn("h-full overflow-auto code-surface font-mono text-[15px]", className)} data-testid="diff-view">
      <div style={{ minWidth: "max-content" }}>
        {lines.map((l, i) => {
          if (l.type !== "add") a++;
          if (l.type !== "del") b++;
          return (
            <div
              key={i}
              className={cn(
                "flex whitespace-pre leading-[26px]",
                l.type === "add" && "bg-[var(--code-add-bg)] text-[color:var(--code-add)]",
                l.type === "del" && "bg-[var(--code-del-bg)] text-[color:var(--code-del)]",
              )}
            >
              <span
                aria-hidden="true"
                className="sticky left-0 w-9 shrink-0 select-none bg-muted/40 pr-2 text-right tabular-nums text-muted-foreground"
              >
                {l.type === "add" ? "" : a}
              </span>
              <span
                aria-hidden="true"
                className="w-9 shrink-0 select-none bg-muted/40 pr-2 text-right tabular-nums text-muted-foreground"
              >
                {l.type === "del" ? "" : b}
              </span>
              <span
                aria-hidden="true"
                className={cn(
                  "w-5 shrink-0 select-none text-center",
                  l.type === "add" && "text-success",
                  l.type === "del" && "text-destructive",
                )}
              >
                {l.type === "add" ? "+" : l.type === "del" ? "−" : ""}
              </span>
              <span className="pr-3">{l.text || " "}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
