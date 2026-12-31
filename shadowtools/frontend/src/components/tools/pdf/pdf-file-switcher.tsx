"use client";

/** Pdf file switcher component (pdf area). */
import { FileText } from "lucide-react";
import { AppSelect } from "@/components/custom";
import { cn } from "@/lib/utils";
import { useOptionalI18n } from "@/context/i18n-provider";

interface PdfSwitcherItem {
  id: string;
  name: string;
  pageCount?: number;
}

export interface PdfFileSwitcherProps {
  items: readonly PdfSwitcherItem[];
  index: number;
  onIndexChange: (index: number) => void;
  ariaLabel?: string;
  testId?: string;
  countTestId?: string;
  label?: string;
  compact?: boolean;
  showCount?: boolean;
  className?: string;
}

/** Shared PDF selector shown whenever multiple PDFs are queued so previews/options switch cleanly between files. */
export function PdfFileSwitcher({
  items,
  index,
  onIndexChange,
  ariaLabel,
  testId = "page-picker-pdf-select",
  countTestId = "page-picker-pdf-count",
  label,
  compact = false,
  showCount = true,
  className,
}: PdfFileSwitcherProps) {
  const { t } = useOptionalI18n();
  if (items.length <= 1) return null;
  const switchLabel = ariaLabel ?? t("toolAssist.selectPdf");
  const safeIdx = Math.min(Math.max(0, index), items.length - 1);
  const options = items.map((it, i) => ({
    value: String(i),
    label: it.pageCount !== undefined ? `${i + 1}. ${it.name} (${t("toolAssist.pagesShort", { n: it.pageCount })})` : it.name,
  }));

  if (compact) {
    return (
      <div className={cn("min-w-0 max-w-full sm:max-w-[200px]", className)}>
        <AppSelect
          size="sm"
          aria-label={switchLabel}
          data-testid={testId}
          value={String(safeIdx)}
          onValueChange={(v) => onIndexChange(Number(v))}
          options={options}
        />
      </div>
    );
  }

  return (
    <div className={cn("flex flex-wrap items-center gap-2 rounded-xl border border-border/70 bg-muted/20 px-2.5 py-2", className)}>
      <FileText className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
      {label && <span className="text-xs text-muted-foreground">{label}</span>}
      <div className="min-w-0 flex-1 sm:max-w-xs">
        <AppSelect
          size="sm"
          aria-label={switchLabel}
          data-testid={testId}
          value={String(safeIdx)}
          onValueChange={(v) => onIndexChange(Number(v))}
          options={options}
        />
      </div>
      {showCount && (
        <span className="truncate text-xs tabular-nums text-muted-foreground" data-testid={countTestId}>
          {t("toolAssist.pdfOf", { n: safeIdx + 1, total: items.length })}
        </span>
      )}
    </div>
  );
}
