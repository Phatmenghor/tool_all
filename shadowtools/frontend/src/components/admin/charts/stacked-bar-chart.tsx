"use client";

/* Daily stacked bars (one bar per day, segments per series) with a per-day hover tooltip. */
import { useState } from "react";
import { compact, niceScale, shortDate, topRoundedBar, useElementWidth } from "./chart-utils";
import { useOptionalI18n } from "@/context/i18n-provider";

/** One stacked series (key, label, colour). */
interface StackSeries {
  key: string;
  label: string;
  color: string;
}

/** Props of StackedBarChart. */
export interface StackedBarChartProps {
  data: { date: string; values: Record<string, number> }[];
  series: StackSeries[];
  height?: number;
  emptyText?: string;
}

const M = { top: 8, right: 4, bottom: 22, left: 34 };
const GAP = 2;

/** Stacked bar chart with a hover tooltip. */
export function StackedBarChart({ data, series, height = 220, emptyText }: StackedBarChartProps) {
  const { t, locale } = useOptionalI18n();
  const emptyLabel = emptyText ?? t("admin.chart.nothingYet");
  const [ref, width] = useElementWidth<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);
  const totals = data.map((d) => series.reduce((a, s) => a + (d.values[s.key] ?? 0), 0));
  const { max, step } = niceScale(Math.max(0, ...totals));
  const innerW = Math.max(0, width - M.left - M.right);
  const innerH = height - M.top - M.bottom;
  const band = data.length ? innerW / data.length : 0;
  const barW = Math.max(2, Math.min(28, band * 0.62));
  const y = (v: number) => M.top + innerH - (v / max) * innerH;
  const ticks = Array.from({ length: Math.round(max / step) + 1 }, (_, i) => i * step);
  const labelEvery = Math.max(1, Math.ceil(data.length / Math.max(1, Math.floor(innerW / 52))));
  const empty = totals.every((t) => t === 0);

  const tip = hover !== null ? data[hover] : null;
  const tipLeft = hover !== null ? M.left + band * hover + band / 2 : 0;

  return (
    <div ref={ref} className="relative w-full" style={{ height }} onMouseLeave={() => setHover(null)}>
      {width > 0 && (
        <svg width={width} height={height} role="img" aria-label={t("admin.chart.stackedAria", { n: data.length })}>
          {ticks.map((t) => (
            <g key={t}>
              <line
                x1={M.left}
                x2={width - M.right}
                y1={y(t)}
                y2={y(t)}
                stroke="hsl(var(--border))"
                strokeWidth={1}
                strokeDasharray={t === 0 ? undefined : "2 3"}
              />
              <text x={M.left - 6} y={y(t)} dy="0.32em" textAnchor="end" className="fill-muted-foreground text-xs tabular-nums">
                {compact(t)}
              </text>
            </g>
          ))}
          {data.map((d, i) => {
            const x = M.left + band * i + (band - barW) / 2;
            let base = 0;
            const visible = series.filter((s) => (d.values[s.key] ?? 0) > 0);
            return (
              <g key={d.date}>
                {hover === i && <rect x={M.left + band * i} y={M.top} width={band} height={innerH} className="fill-muted" opacity={0.6} />}
                {visible.map((s, si) => {
                  const v = d.values[s.key] ?? 0;
                  const y0 = y(base);
                  const y1 = y(base + v);
                  base += v;
                  const h = Math.max(1, y0 - y1 - (si > 0 ? GAP : 0));
                  const top = y0 - (si > 0 ? GAP : 0) - h;
                  const isTop = si === visible.length - 1;
                  return isTop ? (
                    <path key={s.key} d={topRoundedBar(x, top, barW, h)} fill={s.color} />
                  ) : (
                    <rect key={s.key} x={x} y={top} width={barW} height={h} fill={s.color} />
                  );
                })}
                {i % labelEvery === 0 && (
                  <text x={M.left + band * i + band / 2} y={height - 6} textAnchor="middle" className="fill-muted-foreground text-xs">
                    {shortDate(d.date, locale)}
                  </text>
                )}
                <rect
                  x={M.left + band * i}
                  y={M.top}
                  width={band}
                  height={innerH}
                  fill="transparent"
                  onMouseEnter={() => setHover(i)}
                  onFocus={() => setHover(i)}
                  tabIndex={0}
                  aria-label={`${shortDate(d.date, locale)}: ${series.map((s) => `${s.label} ${d.values[s.key] ?? 0}`).join(", ")}`}
                />
              </g>
            );
          })}
        </svg>
      )}
      {empty && width > 0 && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center text-sm text-muted-foreground">
          {emptyLabel}
        </div>
      )}
      {tip && !empty && (
        <div
          className="pointer-events-none absolute z-10 min-w-36 rounded-lg border border-border bg-popover px-3 py-2 text-xs shadow-lg"
          style={{ left: Math.min(Math.max(tipLeft, 80), width - 80), top: 0, transform: "translateX(-50%)" }}
          role="status"
        >
          <div className="mb-1 font-medium text-foreground">{shortDate(tip.date, locale)}</div>
          {series.map((s) => (
            <div key={s.key} className="flex items-center justify-between gap-4">
              <span className="inline-flex items-center gap-1.5 text-muted-foreground">
                <span className="h-2 w-2 rounded-sm" style={{ background: s.color }} aria-hidden="true" />
                {s.label}
              </span>
              <span className="tabular-nums text-foreground">{tip.values[s.key] ?? 0}</span>
            </div>
          ))}
          <div className="mt-1 flex justify-between border-t border-border pt-1 font-medium text-foreground">
            <span>{t("common.total")}</span>
            <span className="tabular-nums">{totals[hover!]}</span>
          </div>
        </div>
      )}
    </div>
  );
}
