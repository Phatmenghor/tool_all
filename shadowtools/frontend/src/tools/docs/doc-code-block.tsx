/* A highlighted, copyable code or command block used by the documentation and example tabs. */
"use client";

import { useState } from "react";
import { Check, Copy } from "lucide-react";
import { AppIconButton } from "@/components/custom/app-icon-button";
import { useOptionalI18n } from "@/context/i18n-provider";
import { showToast } from "@/components/shared/common/show-toast";
import { CodeView, LINE_HEIGHT } from "@/workspace/viewers/code-view";
import type { CodeLanguage } from "@/workspace/lib/types";
import type { DocCodeLanguage } from "./types";

/** A short block shows in full; a long one grows to this much of the screen before it scrolls. */
const MAX_HEIGHT = "65dvh";
/** Header row and padding around the lines. */
const CHROME = 56;

/** The workspace highlighter knows a handful of languages; nginx and shell use the generic "code" tint. */
function toCodeLanguage(language: DocCodeLanguage | undefined): CodeLanguage {
  if (!language || language === "nginx" || language === "bash") return "code";
  return language;
}

export interface DocCodeBlockProps {
  code: string;
  language?: DocCodeLanguage;
  /** Accessible name of the block. */
  label: string;
  /** Lines of a neighbouring block, so the two boxes of a pair stand the same height. */
  minLines?: number;
}

/** Code view with a copy button; the height follows the line count up to a cap. */
export function DocCodeBlock({ code, language, label, minLines }: DocCodeBlockProps) {
  const { t } = useOptionalI18n();
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      showToast.error(t("toolDocs.copyFailed"));
    }
  };

  return (
    <div
      className="flex min-w-0 flex-col overflow-hidden rounded-xl border border-border/70 bg-background"
      style={{ maxHeight: MAX_HEIGHT, minHeight: minLines ? `min(${MAX_HEIGHT}, ${minLines * LINE_HEIGHT + CHROME}px)` : undefined }}
      data-testid="doc-code"
    >
      <CodeView
        fit
        text={code}
        language={toCodeLanguage(language)}
        aria-label={label}
        actions={
          <AppIconButton
            label={copied ? t("workspace.copied") : t("toolDocs.copy")}
            onClick={copy}
            data-testid="doc-copy"
            className="mr-1 h-8 w-8 border border-border/70"
          >
            {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
          </AppIconButton>
        }
      />
    </div>
  );
}
