"use client";

import { Check, Code2, Copy, Download, Maximize2, Minimize2, RotateCcw, Sparkles, X } from "lucide-react";
import { useCallback, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AppButton } from "@/components/custom/app-button";
import { useFullscreenOverlay } from "@/hooks/use-fullscreen-overlay";
import { saveBlobAs } from "@/lib/download";
import { cn } from "@/lib/utils";

export type CodeEditorLanguage = "json" | "yaml" | "csv" | "sql" | "diff" | "html" | "markdown" | "text";

export interface AppCodeEditorProps {
  value: string;
  onChange: (value: string) => void;
  language?: CodeEditorLanguage;
  /** Original upstream value; when set and different from `value`, shows Modified state and a Reset button. */
  originalValue?: string;
  downloadFilename?: string;
  minRows?: number;
  readOnly?: boolean;
  /** Shows Copy and Save buttons in the editor toolbar (off by default to keep inline editors lean). */
  showFileActions?: boolean;
  className?: string;
  "aria-label"?: string;
}

/** Reusable IDE-style editable JSON/text code editor with line numbers, validation, format/minify, copy, and download. */
export function AppCodeEditor({
  value,
  onChange,
  language = "json",
  originalValue,
  downloadFilename = "result.json",
  minRows = 18,
  readOnly = false,
  showFileActions = false,
  className,
  "aria-label": ariaLabel = "Code editor",
}: AppCodeEditorProps) {
  const [copied, setCopied] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const gutterRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const exitFullscreen = useCallback(() => setFullscreen(false), []);
  useFullscreenOverlay(fullscreen, exitFullscreen);

  const lines = useMemo(() => {
    const count = Math.max(1, value.split("\n").length);
    return Array.from({ length: count }, (_, i) => i + 1);
  }, [value]);

  const jsonState = useMemo<{ valid: boolean; parsed: unknown; error: string | null }>(() => {
    if (language !== "json") return { valid: true, parsed: null, error: null };
    try {
      const parsed = JSON.parse(value);
      return { valid: true, parsed, error: null };
    } catch (e) {
      return {
        valid: false,
        parsed: null,
        error: e instanceof Error ? e.message : "Invalid JSON",
      };
    }
  }, [language, value]);

  const modified = originalValue !== undefined && value !== originalValue;

  const syncScroll = () => {
    if (gutterRef.current && textareaRef.current) {
      gutterRef.current.scrollTop = textareaRef.current.scrollTop;
    }
  };

  const handleFormat = () => {
    if (language !== "json" || !jsonState.valid || readOnly) return;
    onChange(JSON.stringify(jsonState.parsed, null, 2));
  };

  const handleMinify = () => {
    if (language !== "json" || !jsonState.valid || readOnly) return;
    onChange(JSON.stringify(jsonState.parsed));
  };

  const handleCopy = async () => {
    try {
      await navigator?.clipboard?.writeText?.(value);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1400);
    } catch {
      // ignore
    }
  };

  const handleDownload = () => {
    if (!value) return;
    const mimeMap: Record<CodeEditorLanguage, string> = {
      json: "application/json;charset=utf-8",
      yaml: "application/yaml;charset=utf-8",
      csv: "text/csv;charset=utf-8",
      sql: "text/plain;charset=utf-8",
      diff: "text/plain;charset=utf-8",
      html: "text/html;charset=utf-8",
      markdown: "text/markdown;charset=utf-8",
      text: "text/plain;charset=utf-8",
    };
    saveBlobAs(new Blob([value], { type: mimeMap[language] }), downloadFilename);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (readOnly || e.key !== "Tab") return;
    e.preventDefault();
    const el = e.currentTarget;
    const start = el.selectionStart ?? 0;
    const end = el.selectionEnd ?? start;
    const next = `${value.slice(0, start)}  ${value.slice(end)}`;
    onChange(next);
    window.requestAnimationFrame(() => {
      if (textareaRef.current) {
        textareaRef.current.selectionStart = start + 2;
        textareaRef.current.selectionEnd = start + 2;
      }
    });
  };

  const lineHeightPx = 24;
  const minHeightPx = Math.max(4, minRows) * lineHeightPx + 24;

  const editorNode = (
    <div
      className={cn(
        "flex flex-col overflow-hidden bg-background/80",
        fullscreen ? "fixed inset-0 z-[9999] h-dvh w-screen rounded-none border-0 bg-background shadow-2xl" : "rounded-xl border border-border/70",
        className,
      )}
      data-testid="app-code-editor"
    >
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/60 bg-muted/35 px-3 py-1.5 text-xs">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1 rounded-md border border-border/60 bg-background/80 px-1.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wide text-foreground">
            <Code2 className="h-3 w-3 text-primary" aria-hidden="true" />
            {language}
          </span>
          {language === "json" && (
            <span
              data-testid="code-editor-status"
              className={cn(
                "inline-flex items-center gap-1.5 text-[11px] font-medium",
                jsonState.valid ? "text-emerald-600 dark:text-emerald-400" : "text-destructive",
              )}
            >
              <span
                className={cn("h-1.5 w-1.5 rounded-full", jsonState.valid ? "bg-emerald-500" : "bg-destructive")}
                aria-hidden="true"
              />
              {jsonState.valid ? "Valid JSON" : "Invalid JSON"}
            </span>
          )}
          {modified && (
            <span className="rounded-md bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-medium text-amber-600 dark:text-amber-400">
              Modified
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1">
          {language === "json" && !readOnly && (
            <>
              <AppButton
                type="button"
                size="sm"
                variant="ghost"
                disabled={!jsonState.valid}
                data-testid="code-editor-format"
                onClick={handleFormat}
                leftIcon={<Sparkles className="h-3 w-3" />}
                className="h-7 px-2 text-[11px]"
              >
                Format
              </AppButton>
              <AppButton
                type="button"
                size="sm"
                variant="ghost"
                disabled={!jsonState.valid}
                data-testid="code-editor-minify"
                onClick={handleMinify}
                leftIcon={<Minimize2 className="h-3 w-3" />}
                className="h-7 px-2 text-[11px]"
              >
                Minify
              </AppButton>
            </>
          )}
          {modified && !readOnly && (
            <AppButton
              type="button"
              size="sm"
              variant="ghost"
              data-testid="code-editor-reset"
              onClick={() => onChange(originalValue)}
              leftIcon={<RotateCcw className="h-3 w-3" />}
              className="h-7 px-2 text-[11px]"
            >
              Reset
            </AppButton>
          )}
          {showFileActions && (
            <>
              <AppButton
                type="button"
                size="sm"
                variant="ghost"
                data-testid="code-editor-copy"
                onClick={() => void handleCopy()}
                leftIcon={copied ? <Check className="h-3 w-3 text-emerald-500" /> : <Copy className="h-3 w-3" />}
                className="h-7 px-2 text-[11px]"
              >
                {copied ? "Copied" : "Copy"}
              </AppButton>
              <AppButton
                type="button"
                size="sm"
                variant="ghost"
                disabled={!value}
                data-testid="code-editor-download"
                onClick={handleDownload}
                leftIcon={<Download className="h-3 w-3" />}
                className="h-7 px-2 text-[11px]"
              >
                Save
              </AppButton>
            </>
          )}
          <AppButton
            type="button"
            size="sm"
            variant="ghost"
            data-testid="code-editor-fullscreen"
            aria-pressed={fullscreen}
            onClick={() => setFullscreen((f) => !f)}
            leftIcon={fullscreen ? <X className="h-3 w-3" /> : <Maximize2 className="h-3 w-3" />}
            className="h-7 px-2 text-[11px]"
          >
            {fullscreen ? "Exit" : "Fullscreen"}
          </AppButton>
        </div>
      </div>

      {/* Gutter + Editable Code Area */}
      <div
        className={cn("relative flex overflow-hidden", fullscreen ? "min-h-0 flex-1" : "max-h-[560px] flex-1")}
        style={fullscreen ? undefined : { minHeight: `${minHeightPx}px` }}
      >
        <div
          ref={gutterRef}
          aria-hidden="true"
          className="w-10 shrink-0 select-none overflow-hidden border-r border-border/50 bg-muted/25 py-3 pr-2 text-right font-mono text-[11px] leading-6 tabular-nums text-muted-foreground/70"
        >
          {lines.map((n) => (
            <div key={n}>{n}</div>
          ))}
        </div>
        <textarea
          ref={textareaRef}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onScroll={syncScroll}
          onKeyDown={handleKeyDown}
          readOnly={readOnly}
          aria-label={ariaLabel}
          data-testid="code-editor-textarea"
          spellCheck={false}
          autoCapitalize="off"
          autoCorrect="off"
          className={cn(
            "min-w-0 flex-1 resize-none overflow-y-auto bg-transparent px-3.5 py-3 font-mono text-xs leading-6 text-foreground outline-none",
            fullscreen && "h-full",
            language === "text" || language === "markdown" ? "whitespace-pre-wrap break-words" : "whitespace-pre",
          )}
          style={fullscreen ? undefined : { minHeight: `${minHeightPx}px` }}
        />
      </div>

      {/* Inline JSON Syntax Error Banner */}
      {language === "json" && jsonState.error && (
        <div
          role="alert"
          data-testid="code-editor-error"
          className="border-t border-destructive/40 bg-destructive/10 px-3 py-1.5 font-mono text-[11px] text-destructive"
        >
          {jsonState.error}
        </div>
      )}

      {/* Status Footer */}
      <div className="flex items-center justify-between border-t border-border/50 bg-muted/20 px-3 py-1 font-mono text-[10px] text-muted-foreground">
        <span>
          {lines.length} {lines.length === 1 ? "line" : "lines"} · {value.length} chars
        </span>
        <span>{readOnly ? "Read-only" : "Editable (Tab = 2 spaces)"}</span>
      </div>
    </div>
  );

  return fullscreen && typeof document !== "undefined" ? createPortal(editorNode, document.body) : editorNode;
}
