"use client";

/* Single-series line + soft area over days, with a crosshair and tooltip that follow the pointer. */
import { MouseEvent, useId, useState } from "react";
import { compact, niceScale, shortDate, useElementWidth } from "./chart-utils";
import { useOptionalI18n } from "@/context/i18n-provider";

/** Props of AreaChart. */
export interface AreaChartProps {
  data: { date: string; count: number }[];
  label: string;
  color?: string;
  height?: number;
  emptyText?: string;
}

const M = { top: 10, right: 8, bottom: 22, left: 30 };

/** Area chart of one series over time. */
export function AreaChart({ data, label, color = "var(--viz-1)", height = 180, emptyText }: AreaChartProps) {
  const { t } = useOptionalI18n();
  const emptyLabel = emptyText ?? t("admin.usage.stats.noData");
  const [ref, width] = useElementWidth<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);
  const gid = useId().replace(/:/g, "");
  const { max, step } = niceScale(Math.max(0, ...data.map((d) => d.count)));
  const innerW = Math.max(0, width - M.left - M.right);
  const innerH = height - M.top - M.bottom;
  const x = (i: number) => M.left + (data.length > 1 ? (i / (data.length - 1)) * innerW : innerW / 2);
  const y = (v: number) => M.top + innerH - (v / max) * innerH;
  const ticks = Array.from({ length: Math.round(max / step) + 1 }, (_, i) => i * step);
  const line = data.map((d, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(d.count).toFixed(1)}`).join("");
  const area = data.length ? `${line}L${x(data.length - 1)},${y(0)}L${x(0)},${y(0)}Z` : "";
  const labelEvery = Math.max(1, Math.ceil(data.length / Math.max(1, Math.floor(innerW / 56))));
  const empty = data.every((d) => d.count === 0);

  const onMove = (e: MouseEvent<SVGRectElement>) => {
    const rect = (e.currentTarget.ownerSVGElement as SVGSVGElement).getBoundingClientRect();
    const px = e.clientX - rect.left - M.left;
    const i = Math.round((px / Math.max(1, innerW)) * (data.length - 1));
    setHover(Math.min(data.length - 1, Math.max(0, i)));
  };

  const tip = hover !== null ? data[hover] : null;

  return (
    <div ref={ref} className="relative w-full" style={{ height }}>
      {width > 0 && (
        <svg width={width} height={height} role="img" aria-label={`${label} per day, last ${data.length} days`}>
          <defs>
            <linearGradient id={`g${gid}`} x1="0" x2="0" y1="0" y2="1">
              <stop offset="0%" stopColor={color} stopOpacity={0.22} />
              <stop offset="100%" stopColor={color} stopOpacity={0.02} />
            </linearGradient>
          </defs>
          {ticks.map((t) => (
            <g key={t}>
              <line
                x1={M.left}
                x2={width - M.right}
                y1={y(t)}
                y2={y(t)}
                stroke="hsl(var(--border))"
                strokeDasharray={t === 0 ? undefined : "2 3"}
              />
              <text x={M.left - 6} y={y(t)} dy="0.32em" textAnchor="end" className="fill-muted-foreground text-[10px] tabular-nums">
                {compact(t)}
              </text>
            </g>
          ))}
          {data.map(
            (d, i) =>
              i % labelEvery === 0 && (
                <text key={d.date} x={x(i)} y={height - 6} textAnchor="middle" className="fill-muted-foreground text-[10px]">
                  {shortDate(d.date)}
                </text>
              ),
          )}
          {!empty && <path d={area} fill={`url(#g${gid})`} />}
          <path
            d={line}
            fill="none"
            stroke={color}
            strokeWidth={2}
            strokeLinejoin="round"
            strokeLinecap="round"
            opacity={empty ? 0.35 : 1}
          />
          {hover !== null && tip && (
            <g>
              <line
                x1={x(hover)}
                x2={x(hover)}
                y1={M.top}
                y2={M.top + innerH}
                stroke="hsl(var(--muted-foreground))"
                strokeWidth={1}
                strokeDasharray="3 3"
              />
              <circle cx={x(hover)} cy={y(tip.count)} r={4.5} fill={color} stroke="hsl(var(--card))" strokeWidth={2} />
            </g>
          )}
          <rect
            x={M.left}
            y={M.top}
            width={innerW}
            height={innerH}
            fill="transparent"
            onMouseMove={onMove}
            onMouseLeave={() => setHover(null)}
          />
        </svg>
      )}
      {empty && width > 0 && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center text-sm text-muted-foreground">
          {emptyLabel}
        </div>
      )}
      {tip && hover !== null && (
        <div
          className="pointer-events-none absolute z-10 whitespace-nowrap rounded-lg border border-border bg-popover px-3 py-1.5 text-xs shadow-lg"
          style={{ left: Math.min(Math.max(x(hover), 60), width - 60), top: 0, transform: "translateX(-50%)" }}
          role="status"
        >
          <span className="text-muted-foreground">{shortDate(tip.date)} · </span>
          <span className="font-medium tabular-nums text-foreground">{tip.count}</span>
          <span className="text-muted-foreground"> {label.toLowerCase()}</span>
        </div>
      )}
    </div>
  );
}
