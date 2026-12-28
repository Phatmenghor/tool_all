"use client";

import { AppButton } from "@/components/custom/app-button";
import { copyText } from "@/components/shared/common/copy-text";
import { KeyValueReport } from "@/components/tools/key-value-report";
import { useOptionalI18n } from "@/context/i18n-provider";
import type { SwatchItem } from "@/tools/client/color/core/spec";
import { useState } from "react";
import type { LayoutProps } from "../../lib/types";
import { ResultPane } from "../../panels/result-pane";

const SWATCHES_PER_PAGE = 36;

function isSwatchList(value: unknown): value is SwatchItem[] {
  return (
    Array.isArray(value) &&
    value.length > 0 &&
    value.every((item) => item && typeof item.hex === "string" && /^#(?:[\da-f]{6}|[\da-f]{8})$/i.test(item.hex))
  );
}

function SwatchBar({ items }: { items: SwatchItem[] }) {
  const { t, locale } = useOptionalI18n();
  const [requestedPage, setPage] = useState(0);
  const lastPage = Math.ceil(items.length / SWATCHES_PER_PAGE) - 1;
  const page = Math.min(requestedPage, lastPage);
  const start = page * SWATCHES_PER_PAGE;
  const end = Math.min(start + SWATCHES_PER_PAGE, items.length);
  const number = new Intl.NumberFormat(locale === "kh" ? "km-KH" : "en");

  return (
    <section className="min-w-0 space-y-2" aria-label={t("colorTools.views.swatches")}>
      <h3 className="text-xs font-medium text-muted-foreground">{t("colorTools.views.swatches")}</h3>
      <ul className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,7rem),1fr))] gap-2">
        {items.slice(start, end).map(({ hex, label }, index) => (
          <li key={start + index} className="min-w-0">
            <AppButton
              bare
              onClick={() => void copyText(hex, { announce: true })}
              aria-label={`${t("colorTools.actions.copy")} ${hex}${label ? ` (${label})` : ""}`}
              className="flex h-full w-full min-w-0 flex-col overflow-hidden rounded-lg border border-border bg-card text-left hover:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <span className="block h-16 w-full" style={{ backgroundColor: hex }} aria-hidden="true" />
              <span className="w-full space-y-1 px-2 py-1.5 text-xs [overflow-wrap:anywhere]">
                <span className="block font-mono font-medium text-foreground">{hex}</span>
                {label && <span className="block text-muted-foreground">{label}</span>}
              </span>
            </AppButton>
          </li>
        ))}
      </ul>
      {lastPage > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs tabular-nums text-muted-foreground" role="status">
            {t("table.showing", { from: number.format(start + 1), to: number.format(end), total: number.format(items.length) })}
          </p>
          <div className="flex flex-wrap gap-2">
            <AppButton variant="outline" size="sm" disabled={page === 0} onClick={() => setPage(page - 1)}>
              {t("common.previous")}
            </AppButton>
            <AppButton variant="outline" size="sm" disabled={page === lastPage} onClick={() => setPage(page + 1)}>
              {t("common.next")}
            </AppButton>
          </div>
        </div>
      )}
    </section>
  );
}

export function ColorOutput(props: LayoutProps) {
  const { t } = useOptionalI18n();

  return (
    <ResultPane
      {...props}
      renderReport={({ swatches, previewCss, ...rest }) => {
        const items = isSwatchList(swatches) ? swatches : null;
        const gradient = typeof previewCss === "string" && previewCss.trim() ? previewCss : null;

        return (
          <div className="min-w-0 space-y-4 [overflow-wrap:anywhere]" data-testid="color-report">
            {gradient && (
              <section className="space-y-2">
                <h3 className="text-xs font-medium text-muted-foreground">{t("colorTools.views.preview")}</h3>
                <div
                  className="h-28 w-full rounded-lg border border-border shadow-inner"
                  style={{ backgroundImage: gradient }}
                  role="img"
                  aria-label={t("colorTools.views.preview")}
                />
              </section>
            )}
            {items && <SwatchBar items={items} />}
            <KeyValueReport data={rest} />
          </div>
        );
      }}
    />
  );
}
