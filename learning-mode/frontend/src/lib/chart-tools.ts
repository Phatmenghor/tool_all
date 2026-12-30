/* The 20 Data Visualization & Chart Tools, grouped the way people use them. Used for icons/colours (tool-visual) and for the friendly guide copy (tool-guide).
 * The category itself lives in the backend (category/data-visualization-tools.json); this file only classifies slugs. */

export type ChartGroup = "compare" | "distribution" | "special";

const CHART_GROUPS: Record<ChartGroup, readonly string[]> = {
  compare: [
    "bar-chart-generator",
    "line-area-chart-generator",
    "pie-donut-chart-generator",
    "radar-spider-chart-generator",
    "waterfall-chart-generator",
    "stacked-area-100-chart-generator",
    "dot-plot-lollipop-chart-generator",
  ],
  distribution: [
    "scatter-bubble-plot-generator",
    "histogram-distribution-chart",
    "box-whisker-plot-generator",
    "heatmap-matrix-chart-generator",
    "treemap-chart-generator",
  ],
  special: [
    "funnel-chart-generator",
    "gauge-kpi-meter-generator",
    "gantt-timeline-chart-generator",
    "sparkline-svg-generator",
    "kpi-summary-card-generator",
    "csv-quick-chart-recommender",
    "candlestick-ohlc-chart-generator",
    "word-cloud-frequency-svg-generator",
  ],
};

const GROUP_BY_SLUG = new Map<string, ChartGroup>(
  (Object.entries(CHART_GROUPS) as [ChartGroup, readonly string[]][]).flatMap(([g, slugs]) => slugs.map((s) => [s, g] as const)),
);

export function chartGroupOf(slug: string): ChartGroup | null {
  return GROUP_BY_SLUG.get(slug) ?? null;
}
