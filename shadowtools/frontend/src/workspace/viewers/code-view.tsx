"use client";

/* Read-only code view with line numbers and syntax tint. Only the visible lines are drawn, so a result of a hundred thousand lines scrolls smoothly. */
import { memo, useEffect, useMemo, useRef, useState } from "react";
import { cn } from "@/lib/utils";
import type { CodeLanguage } from "../lib/types";
import { TOKEN_CLASS, tokenizeLine } from "./highlight";

export const LINE_HEIGHT = 20;
const OVERSCAN = 20;
/** Past this many characters per document the tint is skipped; the text itself is always shown in full. */
export const HIGHLIGHT_LIMIT = 400_000;

/** One highlighted line of code. */
export const Line = memo(function Line({ text, lang, tint }: { text: string; lang: CodeLanguage; tint: boolean }) {
  if (!tint) return <>{text || " "}</>;
  const tokens = tokenizeLine(text, lang);
  return (
    <>
      {tokens.length === 0 ? " " : null}
      {tokens.map((t, i) =>
        t.kind === "plain" ? (
          t.text
        ) : (
          <span key={i} className={TOKEN_CLASS[t.kind]}>
            {t.text}
          </span>
        ),
      )}
    </>
  );
});

interface Props {
  text: string;
  language?: CodeLanguage;
  /** 1-based line to mark as an error. */
  errorLine?: number | null;
  wrap?: boolean;
  className?: string;
  "aria-label"?: string;
  "data-testid"?: string;
}

/** Read-only highlighted code view. */
export function CodeView({ text, language = "text", errorLine, className, "aria-label": ariaLabel, ...rest }: Props) {
  const lines = useMemo(() => text.split("\n"), [text]);
  const tint = text.length <= HIGHLIGHT_LIMIT && language !== "text";
  const ref = useRef<HTMLDivElement>(null);
  const [scrollTop, setScrollTop] = useState(0);
  const [height, setHeight] = useState(400);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => setHeight(el.clientHeight || 400);
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const total = lines.length;
  const first = Math.max(0, Math.floor(scrollTop / LINE_HEIGHT) - OVERSCAN);
  const last = Math.min(total, Math.ceil((scrollTop + height) / LINE_HEIGHT) + OVERSCAN);
  const gutter = String(total).length;

  return (
    <div
      ref={ref}
      role="textbox"
      aria-readonly="true"
      aria-multiline="true"
      aria-label={ariaLabel}
      tabIndex={0}
      onScroll={(e) => setScrollTop(e.currentTarget.scrollTop)}
      className={cn(
        "relative h-full min-h-0 overflow-auto bg-background font-mono text-[13px] outline-none focus-visible:ring-2 focus-visible:ring-primary/40",
        className,
      )}
      data-testid={rest["data-testid"] ?? "code-view"}
    >
      <div style={{ height: total * LINE_HEIGHT, minWidth: "max-content" }} className="relative">
        <div style={{ transform: `translateY(${first * LINE_HEIGHT}px)` }}>
          {lines.slice(first, last).map((line, i) => {
            const n = first + i + 1;
            const bad = errorLine === n;
            return (
              <div key={n} style={{ height: LINE_HEIGHT }} className={cn("flex whitespace-pre leading-5", bad && "bg-destructive/10")}>
                <span
                  aria-hidden="true"
                  style={{ minWidth: `${gutter + 2}ch` }}
                  className={cn(
                    "sticky left-0 z-[1] shrink-0 select-none bg-muted/40 px-2 text-right tabular-nums text-muted-foreground/70",
                    bad && "bg-destructive/20 font-semibold text-destructive",
                  )}
                >
                  {n}
                </span>
                <span className="px-3">
                  <Line text={line} lang={language} tint={tint} />
                </span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
