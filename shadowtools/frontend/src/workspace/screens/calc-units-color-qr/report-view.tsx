"use client";

/* Draws the structured result of a tool in this family: the tool's own cards, then any value they did not show. */
import { toIntlLocale } from "@/i18n";
import { ResultPane } from "../../panels/result-pane";
import type { LayoutProps } from "../../lib/types";
import { CALC_DATETIME_RENDERERS } from "./calc-datetime";
import { contrastReport, gradientReport, harmonyReport, pickerReport, tintsReport } from "./color";
import { makeCtx, type ReportCtx } from "./ctx";
import { MoreDetails, type Rec } from "./kit";
import { useMsg } from "./messages";
import { UNIT_SLUGS, unitReport } from "./units";

type Render = (c: ReportCtx, p: LayoutProps) => React.ReactNode;

const RENDERERS: Record<string, Render> = {
  ...CALC_DATETIME_RENDERERS,
  ...Object.fromEntries(UNIT_SLUGS.map((s) => [s, unitReport])),
  "color-picker-inspector": pickerReport,
  "color-harmony-generator": harmonyReport,
  "tints-and-shades-generator": tintsReport,
  "css-gradient-generator": gradientReport,
  "color-contrast-matrix-checker": contrastReport,
};

/** True when a tool has a custom report view. */
export const hasReportView = (slug: string) => slug in RENDERERS;

function ReportBody({ props, data }: { props: LayoutProps; data: Rec }) {
  const { m, locale } = useMsg();
  const slug = props.detail.tool.slug;
  const render = RENDERERS[slug];
  const ctx = makeCtx(slug, data, m, locale, toIntlLocale(locale), props.session.values);
  const body = render(ctx, props);
  return (
    <div className="space-y-3" data-testid="family-report">
      {body}
      <MoreDetails data={data} skip={ctx.used} m={m} intl={ctx.intl} />
    </div>
  );
}

/** Output pane with the shared chrome (tabs, copy, download, send-to) and this family's cards as the report view. */
export function ReportOutput(props: LayoutProps) {
  return (
    <ResultPane
      {...props}
      renderReport={(data) => (
        <div className="min-h-0">
          <ReportBody props={props} data={data} />
        </div>
      )}
    />
  );
}
