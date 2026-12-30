"use client";

/* Editable code box: a kit textarea over a tinted copy of its text, with line numbers and an error-line marker. No editor library. */
import { useEffect, useMemo, useRef } from "react";
import { AppTextarea } from "@/components/custom/app-textarea";
import { cn } from "@/lib/utils";
import type { CodeLanguage } from "../lib/types";
import { LINE_HEIGHT, Line, HIGHLIGHT_LIMIT } from "./code-view";

export interface CodeEditorProps {
  value: string;
  onChange: (v: string) => void;
  language?: CodeLanguage;
  placeholder?: string;
  errorLine?: number | null;
  readOnly?: boolean;
  disabled?: boolean;
  maxLength?: number;
  id?: string;
  autoFocus?: boolean;
  className?: string;
  "aria-label"?: string;
  "aria-describedby"?: string;
}

/** Lines past this are not tinted while editing (the copy behind the textarea would cost more than it helps). */
const EDIT_TINT_LINES = 3000;
/** Typing wraps long lines up to this size; past it one row per line keeps typing responsive. */
const EDIT_WRAP_LINES = 500;
const EDIT_WRAP_CHARS = 100_000;

/** Editable text area with line numbers and highlighting. */
export function CodeEditor({
  value,
  onChange,
  language = "text",
  placeholder,
  errorLine,
  readOnly,
  disabled,
  maxLength,
  id,
  autoFocus,
  className,
  ...aria
}: CodeEditorProps) {
  const area = useRef<HTMLTextAreaElement>(null);
  const gutter = useRef<HTMLDivElement>(null);
  const tintRef = useRef<HTMLDivElement>(null);

  const lines = useMemo(() => value.split("\n"), [value]);
  const tint = language !== "text" && value.length <= HIGHLIGHT_LIMIT && lines.length <= EDIT_TINT_LINES;
  const digits = String(lines.length).length;
  const wrap = lines.length <= EDIT_WRAP_LINES && value.length <= EDIT_WRAP_CHARS;
  const gutterWidth = `${digits + 2}ch`;

  const syncScroll = () => {
    const a = area.current;
    if (!a) return;
    if (gutter.current) gutter.current.scrollTop = a.scrollTop;
    if (tintRef.current) {
      tintRef.current.scrollTop = a.scrollTop;
      tintRef.current.scrollLeft = a.scrollLeft;
    }
  };

  useEffect(() => {
    if (autoFocus) area.current?.focus();
  }, [autoFocus]);
  useEffect(syncScroll, [value]);

  const onKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (readOnly) return;
    // Match the shared editor shortcut so Tab and Shift+Tab can move focus.
    if (e.key === "]" && !e.shiftKey && (e.ctrlKey || e.metaKey) && !e.altKey) {
      e.preventDefault();
      const a = e.currentTarget;
      const { selectionStart: s, selectionEnd: en } = a;
      const next = `${value.slice(0, s)}  ${value.slice(en)}`;
      onChange(next);
      requestAnimationFrame(() => a.setSelectionRange(s + 2, s + 2));
    }
  };

  const bad = errorLine && errorLine > 0 ? errorLine : null;

  return (
    <div
      className={cn("code-surface relative flex h-full min-h-0 overflow-hidden font-mono text-[15px]", className)}
      data-testid="code-editor"
    >
      {!wrap && (
        <div
          ref={gutter}
          aria-hidden="true"
          className="code-gutter shrink-0 select-none overflow-hidden py-2 text-right tabular-nums"
          style={{ minWidth: gutterWidth }}
        >
          {lines.map((_, i) => (
            <div
              key={i}
              style={{ height: LINE_HEIGHT }}
              className={cn("px-2 leading-[26px]", bad === i + 1 && "bg-destructive/20 font-semibold text-destructive")}
            >
              {i + 1}
            </div>
          ))}
        </div>
      )}
      <div className="relative min-w-0 flex-1">
        {wrap ? (
          // Numbers and tinted text share one row per line, so a wrapped line keeps its number beside it.
          <div
            ref={tintRef}
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 overflow-hidden py-2 [scrollbar-gutter:stable]"
          >
            {lines.map((l, i) => (
              <div key={i} style={{ minHeight: LINE_HEIGHT }} className={cn("flex leading-[26px]", bad === i + 1 && "bg-destructive/10")}>
                <div
                  className={cn(
                    "code-gutter shrink-0 select-none px-2 text-right tabular-nums",
                    bad === i + 1 && "bg-destructive/20 font-semibold text-destructive",
                  )}
                  style={{ width: gutterWidth }}
                >
                  {i + 1}
                </div>
                <div className={cn("min-w-0 flex-1 whitespace-pre-wrap break-words px-3", !tint && "invisible")}>
                  <Line text={l} lang={language} tint={tint} />
                </div>
              </div>
            ))}
          </div>
        ) : (
          tint && (
            <div ref={tintRef} aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden py-2">
              <div style={{ minWidth: "max-content" }}>
                {lines.map((l, i) => (
                  <div
                    key={i}
                    style={{ height: LINE_HEIGHT }}
                    className={cn("whitespace-pre px-3 leading-[26px]", bad === i + 1 && "bg-destructive/10")}
                  >
                    <Line text={l} lang={language} tint />
                  </div>
                ))}
              </div>
            </div>
          )
        )}
        <AppTextarea
          ref={area}
          id={id}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onScroll={syncScroll}
          onKeyDown={onKeyDown}
          aria-keyshortcuts={readOnly ? undefined : "Control+] Meta+]"}
          placeholder={placeholder}
          readOnly={readOnly}
          disabled={disabled}
          maxLength={maxLength}
          spellCheck={false}
          autoCapitalize="off"
          autoCorrect="off"
          wrap={wrap ? "soft" : "off"}
          aria-label={aria["aria-label"]}
          aria-describedby={aria["aria-describedby"]}
          style={{ lineHeight: `${LINE_HEIGHT}px`, ...(wrap && { left: gutterWidth, width: `calc(100% - ${gutterWidth})` }) }}
          className={cn(
            wrap ? "whitespace-pre-wrap break-words [scrollbar-gutter:stable]" : "whitespace-pre",
            "absolute inset-0 h-full min-h-0 w-full resize-none overflow-auto rounded-none border-0 bg-transparent px-3 py-2 font-mono text-[15px] shadow-none outline-none placeholder:text-muted-foreground hover:border-0 focus-visible:border-0 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary/40 md:text-[15px]",
            tint
              ? "text-transparent caret-[color:var(--code-cursor)] selection:bg-primary/25 selection:text-transparent"
              : "text-[color:var(--code-fg)]",
          )}
          data-testid="code-editor-input"
        />
      </div>
    </div>
  );
}
