"use client";

/* Read-only code view with line numbers and syntax tint. Only the visible lines are drawn, so a result of a hundred thousand lines scrolls smoothly. */
import { memo, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { AppButton, AppTextarea } from "@/components/custom";
import { useOptionalI18n } from "@/context/i18n-provider";
import { cn } from "@/lib/utils";
import type { CodeLanguage } from "../lib/types";
import { TOKEN_CLASS, tokenizeLine } from "./highlight";

export const LINE_HEIGHT = 26;
const OVERSCAN = 20;
/** Past this many characters per document the tint is skipped; the text itself is always shown in full. */
export const HIGHLIGHT_LIMIT = 400_000;
/** Text laid out in columns (a "----  ----" rule, or a header row of four spaced names) is unreadable when wrapped: it scrolls. */
export function isColumnLayout(lines: readonly string[]): boolean {
  return /^\S+(?: {2,}\S[^ ]*(?: [^ ]+)*){3,}$/.test(lines[0] ?? "") || lines.some((l) => /^-+(?: {2,}-+){2,}\s*$/.test(l));
}

/** Long lines wrap up to this size; bigger documents keep one row per line (and scroll sideways) so they can be virtualised. */
export const WRAP_LINES = 500;
export const WRAP_CHARS = 100_000;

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
  /** Buttons shown in the header row beside the plain-text switch. */
  actions?: ReactNode;
  /** Take the height of the content (inside a parent that caps it) instead of filling a fixed box. */
  fit?: boolean;
  "aria-label"?: string;
  "data-testid"?: string;
}

/** Read-only highlighted code view. */
export function CodeView({ text, language = "text", errorLine, className, actions, fit, "aria-label": ariaLabel, ...rest }: Props) {
  const { t } = useOptionalI18n();
  const plainLabel = t("categoryText.plain_text");
  const [plain, setPlain] = useState(false);
  const lines = useMemo(() => text.split("\n"), [text]);
  const tint = text.length <= HIGHLIGHT_LIMIT && language !== "text";
  // Source code keeps one row per line and scrolls sideways: wrapping would cut names and imports in the middle.
  const wrap =
    language !== "code" &&
    language !== "typescript" &&
    lines.length <= WRAP_LINES &&
    text.length <= WRAP_CHARS &&
    !(language === "text" && isColumnLayout(lines));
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
  const first = wrap ? 0 : Math.max(0, Math.floor(scrollTop / LINE_HEIGHT) - OVERSCAN);
  const last = wrap ? total : Math.min(total, Math.ceil((scrollTop + height) / LINE_HEIGHT) + OVERSCAN);
  const gutter = String(total).length;
  const complete = total <= OVERSCAN;

  return (
    <div className={cn("flex min-h-0 flex-col", fit ? "flex-auto" : "h-full", className)} data-testid={rest["data-testid"] ?? "code-view"}>
      <div className="flex shrink-0 items-center justify-end gap-1">
        <AppButton type="button" variant="ghost" size="sm" aria-pressed={plain} onClick={() => setPlain((current) => !current)}>
          {plainLabel}
        </AppButton>
        {actions}
      </div>
      {plain && (
        <AppTextarea
          aria-label={ariaLabel ? `${ariaLabel} · ${plainLabel}` : plainLabel}
          rows={fit ? lines.length + 1 : undefined}
          className="code-surface min-h-0 flex-1 resize-none font-mono text-[15px] leading-[26px] md:text-[15px]"
          value={text}
          readOnly
          spellCheck={false}
          wrap={wrap ? "soft" : "off"}
        />
      )}
      <div
        ref={ref}
        hidden={plain}
        role={complete ? "textbox" : "region"}
        aria-readonly={complete ? true : undefined}
        aria-multiline={complete ? true : undefined}
        aria-label={ariaLabel}
        tabIndex={0}
        onScroll={(e) => setScrollTop(e.currentTarget.scrollTop)}
        className={cn(
          "code-surface relative min-h-0 overflow-auto font-mono text-[15px] outline-none focus-visible:ring-2 focus-visible:ring-primary/40",
          fit ? "flex-auto" : "flex-1",
        )}
      >
        <div style={wrap ? undefined : { height: total * LINE_HEIGHT, minWidth: "max-content" }} className="relative">
          <div style={{ transform: `translateY(${first * LINE_HEIGHT}px)` }}>
            {lines.slice(first, last).map((line, i) => {
              const n = first + i + 1;
              const bad = errorLine === n;
              return (
                <div
                  key={n}
                  style={wrap ? { minHeight: LINE_HEIGHT } : { height: LINE_HEIGHT }}
                  className={cn("flex leading-[26px]", wrap ? "whitespace-pre-wrap" : "whitespace-pre", bad && "bg-destructive/10")}
                >
                  <span
                    aria-hidden="true"
                    style={{ minWidth: `calc(${gutter}ch + 1.25rem)` }}
                    className={cn(
                      "code-gutter sticky left-0 z-[1] shrink-0 select-none px-2.5 text-right tabular-nums",
                      bad && "bg-destructive/20 font-semibold text-destructive",
                    )}
                  >
                    {n}
                  </span>
                  <span className={cn("px-3", wrap && "min-w-0 flex-1 [overflow-wrap:anywhere]")}>
                    <Line text={line} lang={language} tint={tint} />
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
