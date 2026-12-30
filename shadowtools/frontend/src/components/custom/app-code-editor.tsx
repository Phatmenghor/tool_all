"use client";

/** App code editor component (custom area). */
import { copyText } from "@/components/shared/common/copy-text";
import { Check, Code2, Copy, Loader2, Maximize2, Minimize2, RotateCcw, Sparkles, X } from "lucide-react";
import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AppButton } from "@/components/custom/app-button";
import { AppDownloadMenu } from "@/components/custom/app-download-menu";
import { useFullscreenOverlay } from "@/hooks/use-fullscreen-overlay";
import { useOptionalI18n } from "@/context/i18n-provider";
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
  loading?: boolean;
  onClear?: () => void;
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
  minRows = 3,
  readOnly = false,
  loading = false,
  onClear,
  showFileActions: _showFileActions = false,
  className,
  "aria-label": ariaLabel = "Code editor",
}: AppCodeEditorProps) {
  void _showFileActions;
  const { t } = useOptionalI18n();
  const shortcutHintId = useId();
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
    if (!(await copyText(value))) return;
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1400);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (readOnly || !e.ctrlKey || e.altKey || e.metaKey || e.shiftKey || e.key !== "]") return;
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
  const minHeightPx = Math.max(1, minRows) * lineHeightPx + 24;
  const contentMinPx = Math.max(minHeightPx, lines.length * lineHeightPx + 24);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    if (fullscreen) {
      el.style.height = "";
      return;
    }
    const resize = () => {
      el.style.height = "auto";
      el.style.height = `${Math.max(el.scrollHeight, contentMinPx)}px`;
    };
    resize();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(resize);
    ro.observe(el);
    return () => ro.disconnect();
  }, [value, language, fullscreen, contentMinPx]);

  const editorNode = (
    <div
      className={cn(
        "flex flex-col overflow-hidden bg-background/80",
        fullscreen
          ? "fixed inset-0 z-[9999] h-dvh w-screen rounded-none border-0 bg-background shadow-xl"
          : "rounded-[var(--r-editor)] border border-border/70",
        className,
      )}
      data-testid="app-code-editor"
    >
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/60 bg-muted/35 px-3 py-1.5 text-xs">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1 rounded-full border border-border/60 bg-background/80 px-1.5 py-0.5 font-mono text-xs font-medium uppercase tracking-wide text-foreground">
            <Code2 className="h-3 w-3 text-primary" aria-hidden="true" />
            {language}
          </span>
          {language === "json" && (
            <span
              data-testid="code-editor-status"
              className={cn(
                "inline-flex items-center gap-1.5 text-xs font-medium",
                jsonState.valid ? "text-success" : "text-destructive",
              )}
            >
              <span className={cn("h-1.5 w-1.5 rounded-full", jsonState.valid ? "bg-success" : "bg-destructive")} aria-hidden="true" />
              {t(jsonState.valid ? "sharedUi.validJson" : "sharedUi.invalidJson")}
            </span>
          )}
          {modified && <span className="rounded-full bg-warning/10 px-1.5 py-0.5 text-xs font-medium text-warning">{t("sharedUi.modified")}</span>}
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
                title={t("sharedUi.format")}
                onClick={handleFormat}
                leftIcon={<Sparkles className="h-3 w-3" />}
                className="h-7 gap-0 px-1.5 text-xs sm:gap-1 sm:px-2"
              >
                <span className="sr-only sm:not-sr-only">{t("sharedUi.format")}</span>
              </AppButton>
              <AppButton
                type="button"
                size="sm"
                variant="ghost"
                disabled={!jsonState.valid}
                data-testid="code-editor-minify"
                title={t("sharedUi.minify")}
                onClick={handleMinify}
                leftIcon={<Minimize2 className="h-3 w-3" />}
                className="h-7 gap-0 px-1.5 text-xs sm:gap-1 sm:px-2"
              >
                <span className="sr-only sm:not-sr-only">{t("sharedUi.minify")}</span>
              </AppButton>
            </>
          )}
          {modified && !readOnly && (
            <AppButton
              type="button"
              size="sm"
              variant="ghost"
              data-testid="code-editor-reset"
              title={t("sharedUi.reset")}
              onClick={() => onChange(originalValue)}
              leftIcon={<RotateCcw className="h-3 w-3" />}
              className="h-7 gap-0 px-1.5 text-xs sm:gap-1 sm:px-2"
            >
              <span className="sr-only sm:not-sr-only">{t("sharedUi.reset")}</span>
            </AppButton>
          )}
          {onClear && (
            <AppButton
              type="button"
              size="sm"
              variant="ghost"
              data-testid="code-editor-clear"
              title={t("sharedUi.clear")}
              onClick={onClear}
              leftIcon={<RotateCcw className="h-3 w-3" />}
              className="h-7 gap-0 px-1.5 text-xs sm:gap-1 sm:px-2"
            >
              <span className="sr-only sm:not-sr-only">{t("sharedUi.clear")}</span>
            </AppButton>
          )}
          <AppButton
            type="button"
            size="sm"
            variant="ghost"
            disabled={!value}
            data-testid="code-editor-copy"
            title={t(copied ? "sharedUi.copied" : "sharedUi.copy")}
            onClick={() => void handleCopy()}
            leftIcon={copied ? <Check className="h-3 w-3 text-success" /> : <Copy className="h-3 w-3" />}
            className="h-7 gap-0 px-1.5 text-xs sm:gap-1 sm:px-2"
          >
            <span className="sr-only sm:not-sr-only">{t(copied ? "sharedUi.copied" : "sharedUi.copy")}</span>
          </AppButton>
          <AppDownloadMenu
            text={value}
            filename={downloadFilename}
            title={downloadFilename}
            size="sm"
            variant="ghost"
            disabled={!value}
            iconOnlyMobile
            data-testid="code-editor-download"
            className="h-7 px-1.5 text-xs sm:px-2"
          />
          <AppButton
            type="button"
            size="sm"
            variant="ghost"
            data-testid="code-editor-fullscreen"
            title={t(fullscreen ? "sharedUi.exit" : "sharedUi.fullscreen")}
            aria-pressed={fullscreen}
            onClick={() => setFullscreen((f) => !f)}
            leftIcon={fullscreen ? <X className="h-3 w-3" /> : <Maximize2 className="h-3 w-3" />}
            className="h-7 gap-0 px-1.5 text-xs sm:gap-1 sm:px-2"
          >
            <span className="sr-only sm:not-sr-only">{t(fullscreen ? "sharedUi.exit" : "sharedUi.fullscreen")}</span>
          </AppButton>
        </div>
      </div>

      {/* Gutter + Editable Code Area */}
      <div
        className={cn("relative flex", fullscreen ? "min-h-0 flex-1 overflow-hidden" : "items-stretch")}
        style={fullscreen ? undefined : { minHeight: `${contentMinPx}px` }}
      >
        <div
          ref={gutterRef}
          aria-hidden="true"
          className="w-10 shrink-0 select-none overflow-hidden border-r border-border/50 bg-muted/25 py-3 pr-2 text-right font-mono text-xs tabular-nums leading-6 text-muted-foreground"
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
          aria-describedby={readOnly ? undefined : shortcutHintId}
          aria-keyshortcuts={readOnly ? undefined : "Control+]"}
          data-testid="code-editor-textarea"
          spellCheck={false}
          autoCapitalize="off"
          autoCorrect="off"
          className={cn(
            "min-w-0 flex-1 resize-none bg-transparent px-3.5 py-3 font-mono text-xs leading-6 text-foreground transition-opacity focus-visible:-outline-offset-2",
            fullscreen ? "h-full overflow-y-auto" : "overflow-y-hidden",
            loading && "pointer-events-none opacity-40",
            language === "text" || language === "markdown"
              ? "whitespace-pre-wrap break-words"
              : fullscreen
                ? "whitespace-pre"
                : "overflow-x-auto whitespace-pre",
          )}
          style={fullscreen ? undefined : { minHeight: `${contentMinPx}px` }}
        />
        {loading && (
          <div
            role="status"
            aria-live="polite"
            data-testid="code-editor-loading"
            className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center bg-background/70"
          >
            <span className="inline-flex items-center gap-2 rounded-full border border-border/70 bg-background/95 px-3 py-1.5 text-xs font-medium text-foreground shadow-sm">
              <Loader2 className="h-3.5 w-3.5 animate-spin text-primary" aria-hidden="true" />
              {t("sharedUi.updating")}
            </span>
          </div>
        )}
      </div>

      {/* Inline JSON Syntax Error Banner */}
      {language === "json" && jsonState.error && (
        <div
          role="alert"
          data-testid="code-editor-error"
          className="border-t border-destructive/40 bg-destructive/10 px-3 py-1.5 font-mono text-xs text-destructive"
        >
          {jsonState.error}
        </div>
      )}

      {/* Status Footer */}
      <div className="flex items-center justify-between border-t border-border/50 bg-muted/20 px-3 py-1 font-mono text-xs text-muted-foreground">
        <span>
          {lines.length} {t(lines.length === 1 ? "sharedUi.line" : "sharedUi.lines")} · {value.length} {t("sharedUi.chars")}
        </span>
        <span id={shortcutHintId}>{t(readOnly ? "codeEditor.readOnly" : "codeEditor.indentShortcut")}</span>
      </div>
    </div>
  );

  return fullscreen && typeof document !== "undefined" ? createPortal(editorNode, document.body) : editorNode;
}
