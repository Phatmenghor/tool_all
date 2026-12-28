"use client";

/* Collapsible tree for any JSON value. Big arrays and objects show their first items and a "show more" row. */
import { ChevronRight } from "lucide-react";
import { useState } from "react";
import { cn } from "@/lib/utils";
import { TOKEN_CLASS } from "./highlight";
import { AppButton } from "@/components/custom";

const PAGE = 100;

function Scalar({ v }: { v: unknown }) {
  if (v === null) return <span className={TOKEN_CLASS.keyword}>null</span>;
  if (typeof v === "string") return <span className={cn(TOKEN_CLASS.string, "break-all")}>{JSON.stringify(v)}</span>;
  if (typeof v === "number") return <span className={TOKEN_CLASS.number}>{String(v)}</span>;
  return <span className={TOKEN_CLASS.keyword}>{String(v)}</span>;
}

function Node({ name, value, depth, openDepth }: { name?: string; value: unknown; depth: number; openDepth: number }) {
  const complex = value !== null && typeof value === "object";
  const [open, setOpen] = useState(depth < openDepth);
  const [shown, setShown] = useState(PAGE);
  const label =
    name !== undefined ? (
      <span className={cn(TOKEN_CLASS.key, "mr-1.5")}>
        {name}
        <span className={TOKEN_CLASS.punct}>:</span>
      </span>
    ) : null;

  if (!complex) {
    return (
      <li className="flex py-0.5 pl-5 leading-5">
        {label}
        <Scalar v={value} />
      </li>
    );
  }
  const isArr = Array.isArray(value);
  const entries: [string, unknown][] = isArr
    ? (value as unknown[]).map((v, i) => [String(i), v])
    : Object.entries(value as Record<string, unknown>);
  const summary = isArr ? `[${entries.length}]` : `{${entries.length}}`;
  return (
    <li>
      <AppButton
        bare
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="flex w-full items-center gap-1 rounded py-0.5 text-left leading-5 hover:bg-muted/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
      >
        <ChevronRight
          className={cn("h-4 w-4 shrink-0 text-muted-foreground transition-transform motion-reduce:transition-none", open && "rotate-90")}
          aria-hidden="true"
        />
        {label}
        <span className="text-muted-foreground">{summary}</span>
      </AppButton>
      {open && (
        <ul role="list" className="ml-2 border-l border-border/60 pl-2">
          {entries.slice(0, shown).map(([k, v]) => (
            <Node key={k} name={k} value={v} depth={depth + 1} openDepth={openDepth} />
          ))}
          {entries.length > shown && (
            <li>
              <AppButton
                bare
                type="button"
                onClick={() => setShown((s) => s + PAGE)}
                className="py-1 pl-5 text-xs font-medium text-primary hover:underline"
              >
                + {entries.length - shown}
              </AppButton>
            </li>
          )}
        </ul>
      )}
    </li>
  );
}

/** `openDepth`: how many levels start expanded (the root counts as the first). */
export function TreeView({ value, className, openDepth = 2 }: { value: unknown; className?: string; openDepth?: number }) {
  return (
    <ul className={cn("h-full overflow-auto bg-background p-3 font-mono text-[13px]", className)} data-testid="tree-view" role="list">
      <Node key={openDepth} value={value} depth={0} openDepth={openDepth} />
    </ul>
  );
}
