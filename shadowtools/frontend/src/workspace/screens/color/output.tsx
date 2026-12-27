"use client";

/* Interactive output pane for Color Tools: keyboard- and touch-accessible swatches (click/Enter to copy),
 * live CSS gradient preview when `previewCss` is present, and the standard structured report below. */
import { AppButton } from "@/components/custom/app-button";
import { copyText } from "@/components/shared/common/copy-text";
import { useState } from "react";
import { KeyValueReport } from "@/components/tools/key-value-report";
import { useOptionalI18n } from "@/context/i18n-provider";
import { ResultPane } from "../../panels/result-pane";
import type { LayoutProps } from "../../lib/types";

interface SwatchItem {
  hex: string;
  label?: string;
}

function isSwatchList(v: unknown): v is SwatchItem[] {
  return Array.isArray(v) && v.length > 0 && v.every((x) => x && typeof x === "object" && typeof (x as SwatchItem).hex === "string");
}

function SwatchBar({ items }: { items: SwatchItem[] }) {
  const { t } = useOptionalI18n();
  const [copied, setCopied] = useState<string | null>(null);

  const copyHex = async (hex: string) => {
    if (!(await copyText(hex))) return;
    setCopied(hex);
    window.setTimeout(() => setCopied((prev) => (prev === hex ? null : prev)), 1500);
  };

  return (
    <div className="space-y-1.5" role="region" aria-label={t("colorTools.views.swatches")}>
      <div className="text-xs font-medium text-muted-foreground">{t("colorTools.views.swatches")}</div>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
        {items.slice(0, 66).map((item, idx) => (
          <AppButton
            bare
            key={`${item.hex}-${idx}`}
            type="button"
            onClick={() => void copyHex(item.hex)}
            aria-label={`${t("colorTools.actions.copy")} ${item.label ? `${item.label} ` : ""}${item.hex}`}
            className="group flex flex-col overflow-hidden rounded-lg border border-border bg-card text-left transition hover:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <span className="block h-12 w-full" style={{ backgroundColor: item.hex }} />
            <span className="flex flex-col px-2 py-1 text-[11px] leading-tight">
              <span className="truncate font-mono font-medium text-foreground">
                {copied === item.hex ? t("colorTools.actions.copied") : item.hex}
              </span>
              {item.label ? <span className="truncate text-muted-foreground">{item.label}</span> : null}
            </span>
          </AppButton>
        ))}
      </div>
    </div>
  );
}

export function ColorOutput(props: LayoutProps) {
  const { t } = useOptionalI18n();
  return (
    <ResultPane
      {...props}
      renderReport={(data) => {
        const rec = data as Record<string, unknown>;
        const swatches = isSwatchList(rec.swatches) ? rec.swatches : null;
        const previewCss = typeof rec.previewCss === "string" && rec.previewCss.trim() ? rec.previewCss : null;
        const rest = Object.fromEntries(Object.entries(rec).filter(([k]) => k !== "swatches" && k !== "previewCss"));
        return (
          <div className="space-y-4" data-testid="color-report">
            {previewCss ? (
              <div className="space-y-1.5">
                <div className="text-xs font-medium text-muted-foreground">{t("colorTools.views.preview")}</div>
                <div
                  className="h-28 w-full rounded-lg border border-border shadow-inner"
                  style={{ backgroundImage: previewCss }}
                  aria-label={t("colorTools.views.preview")}
                />
              </div>
            ) : null}
            {swatches ? <SwatchBar items={swatches} /> : null}
            <KeyValueReport data={rest} />
          </div>
        );
      }}
    />
  );
}
