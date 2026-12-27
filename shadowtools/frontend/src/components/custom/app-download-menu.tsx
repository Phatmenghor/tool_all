"use client";

/** App download menu component (custom area). */
import { Check, ChevronDown, Download, FileCode, FileSpreadsheet, FileText, Globe, Loader2 } from "lucide-react";
import { useMemo, useState } from "react";
import { AppButton, type AppButtonProps } from "@/components/custom/app-button";
import { showToast } from "@/components/shared/common/show-toast";
import { useOptionalI18n } from "@/context/i18n-provider";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { DEFAULT_EXPORT_FORMATS, type ExportFormat, exportResultFile, getExtension } from "@/lib/export-result";
import { cn } from "@/lib/utils";

export type { ExportFormat };

export interface AppDownloadMenuProps {
  text?: string;
  data?: Record<string, unknown> | null;
  filename?: string;
  title?: string;
  formats?: ExportFormat[];
  size?: "sm" | "md";
  variant?: AppButtonProps["variant"];
  disabled?: boolean;
  label?: string;
  /** Hides text label visually on mobile (< sm), showing icon + chevron only while preserving accessibility. */
  iconOnlyMobile?: boolean;
  className?: string;
  "data-testid"?: string;
}

const FORMAT_META: Record<Exclude<ExportFormat, "original">, { label: string; labelKey: string; ext: string; icon: typeof FileText }> = {
  txt: { label: "Plain Text", labelKey: "download.txt", ext: ".txt", icon: FileText },
  pdf: { label: "PDF Document", labelKey: "download.pdf", ext: ".pdf", icon: FileText },
  json: { label: "JSON", labelKey: "download.json", ext: ".json", icon: FileCode },
  md: { label: "Markdown", labelKey: "download.md", ext: ".md", icon: FileText },
  csv: { label: "CSV Spreadsheet", labelKey: "download.csv", ext: ".csv", icon: FileSpreadsheet },
  html: { label: "HTML Page", labelKey: "download.html", ext: ".html", icon: Globe },
};

/** Reusable multi-format download dropdown (.txt, .pdf, .json, .md, .csv, .html, plus original extension when present). */
export function AppDownloadMenu({
  text,
  data,
  filename = "result.txt",
  title,
  formats = DEFAULT_EXPORT_FORMATS,
  size = "sm",
  variant = "outline",
  disabled = false,
  label,
  iconOnlyMobile = false,
  className,
  "data-testid": testId = "app-download-menu",
}: AppDownloadMenuProps) {
  const { t } = useOptionalI18n();
  const buttonLabel = label ?? t("workspace.download");
  const [busyFormat, setBusyFormat] = useState<ExportFormat | null>(null);
  const [savedFormat, setSavedFormat] = useState<ExportFormat | null>(null);

  const hasContent = Boolean((text && text.length > 0) || (data && Object.keys(data).length > 0));
  const origExt = useMemo(() => getExtension(filename), [filename]);

  const effectiveFormats = useMemo<ExportFormat[]>(() => {
    const base = [...formats];
    if (origExt && !base.includes(origExt as ExportFormat) && !base.includes("original")) {
      return ["original", ...base];
    }
    return base;
  }, [formats, origExt]);

  const handleSelect = async (format: ExportFormat) => {
    if (!hasContent || busyFormat) return;
    setBusyFormat(format);
    try {
      await exportResultFile({ text, data, filename, title, format });
      setSavedFormat(format);
      window.setTimeout(() => setSavedFormat(null), 1500);
    } catch (failed) {
      showToast.error(failed instanceof Error ? failed.message : String(failed));
    } finally {
      setBusyFormat(null);
    }
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <AppButton
          type="button"
          size={size === "md" ? "default" : size}
          variant={variant}
          disabled={disabled || !hasContent || busyFormat !== null}
          data-testid={testId}
          aria-label={iconOnlyMobile ? (savedFormat ? t("download.saved") : buttonLabel) : undefined}
          title={iconOnlyMobile ? buttonLabel : undefined}
          leftIcon={
            busyFormat ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : savedFormat ? (
              <Check className="h-3.5 w-3.5 text-emerald-500" />
            ) : (
              <Download className="h-3.5 w-3.5" />
            )
          }
          rightIcon={<ChevronDown className="h-3 w-3 opacity-70" />}
          className={cn(iconOnlyMobile && "gap-0.5 sm:gap-1.5", className)}
        >
          {iconOnlyMobile ? (
            <span className="sr-only sm:not-sr-only">{savedFormat ? t("download.saved") : buttonLabel}</span>
          ) : savedFormat ? (
            t("download.saved")
          ) : (
            buttonLabel
          )}
        </AppButton>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="z-[10000] min-w-44">
        <DropdownMenuLabel className="text-[11px] font-medium text-muted-foreground">{t("download.downloadAs")}</DropdownMenuLabel>
        <DropdownMenuSeparator />
        {effectiveFormats.map((fmt) => {
          const isOrig = fmt === "original";
          const meta = isOrig ? { label: t("download.original"), ext: origExt ? `.${origExt}` : "", icon: FileCode } : FORMAT_META[fmt];
          const Icon = meta.icon;
          return (
            <DropdownMenuItem
              key={fmt}
              data-testid={`${testId}-item-${fmt}`}
              onSelect={() => void handleSelect(fmt)}
              className="flex items-center justify-between gap-3 text-xs"
            >
              <span className="flex items-center gap-2">
                <Icon className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
                <span>{isOrig ? meta.label : t((meta as { labelKey: string }).labelKey)}</span>
              </span>
              {meta.ext && (
                <span className="rounded bg-muted px-1.5 py-0.5 font-mono text-[10px] font-semibold text-muted-foreground">{meta.ext}</span>
              )}
            </DropdownMenuItem>
          );
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
