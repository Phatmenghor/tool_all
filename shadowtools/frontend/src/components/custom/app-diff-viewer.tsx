"use client";

/** App diff viewer component (custom area). */
import { cn } from "@/lib/utils";

export interface DiffRow {
  kind: "hunk" | "add" | "remove" | "context";
  sign: "@@" | "+" | "-" | " ";
  text: string;
  oldLine?: number;
  newLine?: number;
}

export interface ParsedDiff {
  identical: boolean;
  added: number;
  removed: number;
  rows: DiffRow[];
}

const HUNK_RE = /^@@ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@/;

/** Parses unified diff text into structured hunk/add/remove/context rows. */
export function parseUnifiedDiff(diffText: string): ParsedDiff {
  if (!diffText.trim() || diffText.trim() === "No differences found.") {
    return { identical: true, added: 0, removed: 0, rows: [] };
  }
  const lines = diffText.replace(/\r\n/g, "\n").split("\n");
  if (lines.length > 0 && lines[lines.length - 1] === "") lines.pop();

  const rows: DiffRow[] = [];
  let added = 0;
  let removed = 0;
  let oldLine = 1;
  let newLine = 1;

  for (const line of lines) {
    if (line.startsWith("--- ") || line.startsWith("+++ ")) continue;
    const hunk = HUNK_RE.exec(line);
    if (hunk) {
      oldLine = Number(hunk[1]);
      newLine = Number(hunk[2]);
      rows.push({ kind: "hunk", sign: "@@", text: line });
      continue;
    }
    if (line.startsWith("+")) {
      rows.push({ kind: "add", sign: "+", newLine: newLine++, text: line.slice(1) });
      added++;
    } else if (line.startsWith("-")) {
      rows.push({ kind: "remove", sign: "-", oldLine: oldLine++, text: line.slice(1) });
      removed++;
    } else if (line.startsWith(" ")) {
      rows.push({ kind: "context", sign: " ", oldLine: oldLine++, newLine: newLine++, text: line.slice(1) });
    } else if (line.length > 0) {
      rows.push({ kind: "context", sign: " ", text: line });
    }
  }

  return { identical: added === 0 && removed === 0 && rows.length === 0, added, removed, rows };
}

export interface AppDiffViewerProps {
  diff: ParsedDiff;
  identicalMessage?: string;
  className?: string;
  "data-testid"?: string;
}

/** Reusable color-coded unified diff viewer with line numbers and hunk separators. */
export function AppDiffViewer({
  diff,
  identicalMessage = "No differences found — both texts match.",
  className,
  "data-testid": testId = "diff-result-view",
}: AppDiffViewerProps) {
  if (diff.identical) {
    return (
      <div
        data-testid="diff-identical-banner"
        className={cn(
          "rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm font-medium text-emerald-700 dark:text-emerald-300",
          className,
        )}
      >
        {identicalMessage}
      </div>
    );
  }

  return (
    <div
      data-testid={testId}
      className={cn(
        "divide-y divide-border/30 overflow-hidden rounded-xl border border-border/60 bg-background/90 font-mono text-xs sm:text-[13px]",
        className,
      )}
    >
      {diff.rows.map((row, idx) =>
        row.kind === "hunk" ? (
          <div
            key={`h-${idx}`}
            className="bg-sky-500/10 px-3 py-1.5 text-xs font-medium text-sky-700 dark:text-sky-300"
          >
            {row.text}
          </div>
        ) : (
          <div
            key={`r-${idx}`}
            className={cn(
              "grid grid-cols-[2.25rem_2.25rem_1.25rem_minmax(0,1fr)] items-start leading-relaxed",
              row.kind === "add" && "bg-emerald-500/12 text-emerald-900 dark:text-emerald-200",
              row.kind === "remove" && "bg-rose-500/12 text-rose-900 dark:text-rose-200",
              row.kind === "context" && "text-foreground/80",
            )}
          >
            <span className="select-none border-r border-border/40 px-1.5 py-0.5 text-right text-[11px] tabular-nums text-muted-foreground/80">
              {row.oldLine ?? ""}
            </span>
            <span className="select-none border-r border-border/40 px-1.5 py-0.5 text-right text-[11px] tabular-nums text-muted-foreground/80">
              {row.newLine ?? ""}
            </span>
            <span
              className={cn(
                "select-none py-0.5 text-center font-semibold",
                row.kind === "add" && "text-emerald-600 dark:text-emerald-400",
                row.kind === "remove" && "text-rose-600 dark:text-rose-400",
                row.kind === "context" && "text-muted-foreground/60",
              )}
            >
              {row.sign}
            </span>
            <span className="select-all min-w-0 whitespace-pre-wrap break-words px-2 py-0.5">
              {row.text || " "}
            </span>
          </div>
        ),
      )}
    </div>
  );
}
