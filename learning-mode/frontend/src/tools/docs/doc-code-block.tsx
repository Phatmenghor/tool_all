/* A highlighted, copyable code or command block used by the documentation and example tabs. */
"use client";

import { useState } from "react";
import { Check, Copy } from "lucide-react";
import { AppIconButton } from "@/components/custom/app-icon-button";
import { useOptionalI18n } from "@/context/i18n-provider";
import { showToast } from "@/components/shared/common/show-toast";
import { CodeView } from "@/workspace/viewers/code-view";
import type { CodeLanguage } from "@/workspace/lib/types";
import type { DocCodeLanguage } from "./types";

const LINE = 20;
const MAX_HEIGHT = 360;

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
}

/** Code view with a copy button; the height follows the line count up to a cap. */
export function DocCodeBlock({ code, language, label }: DocCodeBlockProps) {
  const { t } = useOptionalI18n();
  const [copied, setCopied] = useState(false);
  const lines = code.split("\n").length;
  const height = Math.min(MAX_HEIGHT, lines * LINE + 16);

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
    <div className="relative overflow-hidden rounded-xl border border-border/70 bg-background" data-testid="doc-code">
      <div style={{ height }}>
        <CodeView text={code} language={toCodeLanguage(language)} aria-label={label} />
      </div>
      <AppIconButton
        label={copied ? t("workspace.copied") : t("toolDocs.copy")}
        onClick={copy}
        data-testid="doc-copy"
        className="absolute right-2 top-2 h-8 w-8 border border-border/70 bg-card/90 backdrop-blur"
      >
        {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
      </AppIconButton>
    </div>
  );
}
