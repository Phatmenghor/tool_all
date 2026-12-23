"use client";

/* Colour tools: swatches you can copy, a palette strip, a gradient preview and a contrast matrix you can read at a glance. */
import type { CSSProperties, ReactNode } from "react";
import { AppButton, AppInput } from "@/components/custom";
import { Label } from "@/components/ui/label";
import { parseColor } from "@/lib/color";
import { cn } from "@/lib/utils";
import type { LayoutProps } from "../../lib/types";
import { compact, type ReportCtx } from "./ctx";
import { CopyButton, DataTable, HeroCard, Note, StatGrid, formatValue, useCopy, type Rec } from "./kit";
import { useMsg } from "./messages";

const HEX = /^#[0-9a-f]{6}$/i;
const HEX8 = /^#[0-9a-f]{8}$/i;
const safeHex = (v: unknown, fallback = "#808080") => (typeof v === "string" && (HEX.test(v) || HEX8.test(v)) ? v : fallback);
const rows = (v: unknown): Rec[] => (Array.isArray(v) ? (v as Rec[]).filter((r) => r && typeof r === "object") : []);

/** Readable text colour for a swatch (black or white) from its hex. */
export function textOn(hex: string): string {
  const h = hex.replace("#", "").slice(0, 6);
  const [r, g, b] = [0, 2, 4]
    .map((i) => parseInt(h.slice(i, i + 2), 16) / 255)
    .map((x) => (x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.179 ? "#111827" : "#ffffff";
}

const CHECKER: CSSProperties = { backgroundImage: "repeating-conic-gradient(#d4d4d8 0% 25%, #ffffff 0% 50%)", backgroundSize: "14px 14px" };

/** A colour field: the system picker plus a text box that takes any CSS colour (hex, rgb(), hsl(), a name). */
export function ColorTextInput(props: LayoutProps) {
  const { session, detail } = props;
  const { m, locale } = useMsg();
  const field = detail.definition.options?.find((f) => f.name === "color");
  const text = String(session.values.color ?? field?.default ?? "");
  const picked = parseColor(text) ?? "#1e90ff";
  const label = locale === "kh" && field?.labelKh?.trim() ? field.labelKh : (field?.label ?? "");
  return (
    <div className="space-y-1.5" data-testid="color-input">
      <Label htmlFor="color-text" className="block text-xs font-medium text-foreground/80">
        {label} <span className="text-destructive">*</span>
      </Label>
      <div className="flex items-stretch gap-2">
        <label
          className="shadow-2xs relative block h-12 w-14 shrink-0 cursor-pointer overflow-hidden rounded-xl border border-border focus-within:ring-2 focus-within:ring-primary/40"
          title={m("u.pickColor")}
        >
          <input
            type="color"
            value={picked}
            onChange={(e) => session.setValue("color", e.target.value.toUpperCase())}
            aria-label={m("u.pickColor")}
            className="absolute -inset-2 h-[calc(100%+1rem)] w-[calc(100%+1rem)] cursor-pointer border-0 bg-transparent p-0"
            data-testid="color-native"
          />
        </label>
        <AppInput
          id="color-text"
          value={text}
          onChange={(e) => session.setValue("color", e.target.value)}
          placeholder={field?.example ?? "#1E90FF"}
          spellCheck={false}
          autoComplete="off"
          className="h-12 font-mono text-base"
          data-testid="color-text"
        />
      </div>
      {field?.help && <p className="text-xs text-muted-foreground">{(locale === "kh" && field.helpKh?.trim()) || field.help}</p>}
    </div>
  );
}

function Swatch({ hex, title, sub, big, id }: { hex: string; title?: string; sub?: string; big?: boolean; id: string }) {
  const { m } = useMsg();
  const { copied, copy } = useCopy();
  const fg = textOn(hex);
  return (
    <AppButton
      bare
      type="button"
      onClick={() => copy(hex, id)}
      aria-label={`${m("u.copy")} ${hex}`}
      data-testid="swatch"
      data-hex={hex}
      className={cn(
        "group flex min-w-0 flex-col justify-end rounded-xl border border-black/10 p-3 text-left outline-none transition-transform focus-visible:ring-2 focus-visible:ring-primary/60 motion-reduce:transition-none dark:border-white/15",
        big ? "min-h-28" : "min-h-24",
      )}
      style={{ backgroundColor: hex, color: fg }}
    >
      {title && <span className="truncate text-[11px] font-medium uppercase tracking-wide opacity-80">{title}</span>}
      <span className="font-mono text-sm font-bold">{copied === id ? m("u.copied") : hex}</span>
      {sub && <span className="truncate text-xs opacity-80">{sub}</span>}
    </AppButton>
  );
}

const ratioText = (c: ReportCtx, n: unknown) => `${formatValue(n, "num", c.intl)}:1`;

function badge(c: ReportCtx, ratio: number) {
  const level = ratio >= 7 ? "AAA" : ratio >= 4.5 ? "AA" : ratio >= 3 ? c.m("v.AA Large") : c.m("v.Fail");
  const good = ratio >= 4.5;
  return (
    <span
      className={cn(
        "rounded-full px-2 py-0.5 text-[11px] font-semibold",
        good ? "bg-emerald-100 text-emerald-900" : ratio >= 3 ? "bg-amber-100 text-amber-900" : "bg-red-100 text-red-900",
      )}
    >
      {level}
    </span>
  );
}

/** Report for the colour picker tool. */
export function pickerReport(c: ReportCtx): ReactNode {
  const hex = safeHex(c.d.hex, "#000000");
  const hex8 = safeHex(c.d.hex8, hex);
  const best = String(c.d.bestTextColor) === "Black" ? "#111827" : "#ffffff";
  const formats: [string, string][] = compact([
    ["HEX", String(c.d.hex)],
    c.d.alphaPercent !== undefined && Number(c.d.alphaPercent) !== 100 ? (["HEX8", String(c.d.hex8)] as [string, string]) : null,
    ["RGB", String(c.d.rgb)],
    ["HSL", String(c.d.hsl)],
    ["HSV", String(c.d.hsv)],
    ["CMYK", String(c.d.cmyk)],
    ["Lab", String(c.d.lab)],
    ["OKLCH", String(c.d.oklch)],
  ]);
  [
    "hex",
    "hex8",
    "rgb",
    "hsl",
    "hsv",
    "cmyk",
    "lab",
    "oklch",
    "answer",
    "bestTextColor",
    "cssName",
    "isLight",
    "alphaPercent",
    "relativeLuminance",
    "contrastWithWhite",
    "contrastWithBlack",
  ].forEach((k) => c.used.add(k));
  const cw = Number(c.d.contrastWithWhite);
  const cb = Number(c.d.contrastWithBlack);
  return (
    <>
      <section data-testid="color-hero" className="overflow-hidden rounded-2xl border border-border/70">
        <div className="relative" style={CHECKER}>
          <div className="flex min-h-36 flex-col justify-end p-4 sm:p-5" style={{ backgroundColor: hex8, color: best }}>
            <span className="text-xs font-semibold uppercase tracking-wide opacity-80">{String(c.d.cssName ?? "")}</span>
            <span className="font-mono text-3xl font-bold tracking-tight sm:text-4xl" data-testid="hero-value">
              {hex}
            </span>
            <span className="mt-1 text-sm opacity-90">{c.m("h.sampleText")}</span>
          </div>
        </div>
      </section>
      <div className="grid grid-cols-1 gap-2 min-[420px]:grid-cols-2" data-testid="contrast-samples">
        {(
          [
            ["#ffffff", cw, c.m("v.White")],
            ["#000000", cb, c.m("v.Black")],
          ] as const
        ).map(([fg, ratio, name]) => (
          <div
            key={name}
            className="flex items-center justify-between gap-2 rounded-xl border border-border/70 px-3 py-2.5"
            style={{ backgroundColor: hex }}
          >
            <span className="text-xl font-bold" style={{ color: fg }}>
              Aa
            </span>
            <span className="flex flex-col items-end gap-0.5 text-xs" style={{ color: fg }}>
              <span>{c.m("h.textOn", { color: name })}</span>
              <span className="flex items-center gap-1.5">
                <span className="font-semibold tabular-nums">{ratioText(c, ratio)}</span>
                {badge(c, ratio)}
              </span>
            </span>
          </div>
        ))}
      </div>
      <section
        aria-label={c.m("h.formats")}
        data-testid="color-formats"
        className="divide-y divide-border/60 overflow-hidden rounded-xl border border-border/70 bg-card"
      >
        {formats.map(([name, value]) => (
          <div key={name} className="flex items-center gap-3 px-3 py-2">
            <span className="w-14 shrink-0 text-xs font-semibold text-muted-foreground">{name}</span>
            <code className="min-w-0 flex-1 break-all font-mono text-sm">{value}</code>
            <CopyButton text={value} id={`fmt-${name}`} />
          </div>
        ))}
      </section>
      <StatGrid
        items={compact([
          c.stat("cssName", "text"),
          c.stat("relativeLuminance"),
          c.d.isLight ? { label: c.m("k.isLight"), value: c.d.isLight === "Yes" ? c.m("v.yes") : c.m("v.no") } : null,
          { label: c.m("k.bestTextColor"), value: c.m.val(String(c.d.bestTextColor)) },
        ])}
      />
    </>
  );
}

/** Report for the colour harmony tool. */
export function harmonyReport(c: ReportCtx): ReactNode {
  const palette = rows(c.d.palette);
  ["palette", "answer", "base", "colors", "scheme"].forEach((k) => c.used.add(k));
  return (
    <>
      <HeroCard
        label={c.m("h.palette", { scheme: c.m.val(String(c.d.scheme)) })}
        value={c.m("h.colorCount", { count: formatValue(c.d.colors, "num", c.intl) })}
        copyText={String(c.d.answer ?? "")}
        sub={c.m("h.baseHue", { hue: formatValue(c.d.baseHue, "num", c.intl), base: String(c.d.base) })}
        testId="palette-hero"
      />
      <div className="grid grid-cols-[repeat(auto-fill,minmax(8rem,1fr))] gap-2" data-testid="palette-grid">
        {palette.map((p, i) => (
          <Swatch
            key={`${String(p.hex)}-${i}`}
            id={`pal-${i}`}
            hex={safeHex(p.hex)}
            title={numbered(c, String(p.role))}
            sub={String(p.nearestName ?? "")}
          />
        ))}
      </div>
      <DataTable
        testId="palette-table"
        rows={palette}
        columns={[
          { key: "role", label: c.m("k.role"), render: (r) => numbered(c, String(r.role)) },
          {
            key: "hex",
            label: "HEX",
            mono: true,
            render: (r) => (
              <span className="inline-flex items-center gap-2">
                <span
                  className="inline-block h-4 w-4 rounded border border-black/10"
                  style={{ backgroundColor: safeHex(r.hex) }}
                  aria-hidden="true"
                />
                {String(r.hex)}
              </span>
            ),
          },
          { key: "rgb", label: "RGB", mono: true },
          { key: "hsl", label: "HSL", mono: true },
        ]}
      />
    </>
  );
}

/** Report for the tints and shades tool. */
export function tintsReport(c: ReportCtx): ReactNode {
  const scale = rows(c.d.scale);
  ["scale", "answer", "base", "steps", "mode", "note"].forEach((k) => c.used.add(k));
  return (
    <>
      <HeroCard
        label={c.m("h.scale")}
        value={c.m("h.colorCount", { count: scale.length })}
        copyText={String(c.d.answer ?? "")}
        sub={c.m("h.tintsSub", { base: String(c.d.base) })}
        testId="scale-hero"
      >
        <div
          className="mt-3 flex h-12 overflow-hidden rounded-xl border border-black/10"
          data-testid="scale-strip"
          role="img"
          aria-label={String(c.d.answer ?? "")}
        >
          {scale.map((s, i) => (
            <div key={i} className="flex-1" style={{ backgroundColor: safeHex(s.hex) }} title={`${String(s.step)} ${String(s.hex)}`} />
          ))}
        </div>
      </HeroCard>
      <div className="grid grid-cols-[repeat(auto-fill,minmax(7.5rem,1fr))] gap-2" data-testid="scale-grid">
        {scale.map((s, i) => (
          <Swatch
            key={i}
            id={`sc-${i}`}
            hex={safeHex(s.hex)}
            title={numbered(c, String(s.step))}
            sub={`${formatValue(s.mixPercent, "num", c.intl)}%`}
          />
        ))}
      </div>
      {typeof c.d.note === "string" && <Note>{String(c.d.note)}</Note>}
    </>
  );
}

/** "Triad 2" or "Shade 3" in the visitor's language. */
function numbered(c: ReportCtx, text: string): string {
  const mt = text.match(/^(.+?)\s+(\d+%?)$/);
  return mt ? `${c.m.val(mt[1])} ${mt[2]}` : c.m.val(text);
}

const GRADIENT_CSS = /^background:\s*((?:repeating-)?(?:linear|radial|conic)-gradient\([#0-9a-zA-Z%.,()\s-]+\));$/;

/** Report for the gradient tool. */
export function gradientReport(c: ReportCtx): ReactNode {
  const css = String(c.d.cssCode ?? "");
  const match = css.match(GRADIENT_CSS);
  const stops = rows(c.d.colorStops);
  ["cssCode", "answer", "colorStops", "fallback", "type", "stops"].forEach((k) => c.used.add(k));
  return (
    <>
      <section data-testid="gradient-hero" className="overflow-hidden rounded-2xl border border-border/70">
        <div
          className="h-40 w-full sm:h-48"
          style={match ? { background: match[1] } : undefined}
          role="img"
          aria-label={css}
          data-testid="gradient-preview"
        />
        <div className="flex items-start gap-2 bg-card p-3">
          <code className="min-w-0 flex-1 break-all font-mono text-xs leading-relaxed" data-testid="gradient-css">
            {css}
          </code>
          <CopyButton text={css} id="css" label={c.m("u.copyCss")} />
        </div>
      </section>
      <StatGrid
        items={compact([
          { label: c.m("k.type"), value: c.m.val(String(c.d.type)) },
          c.stat("stops"),
          c.d.fallback
            ? {
                label: c.m("k.fallback"),
                value: <span className="font-mono text-sm">{String(c.d.fallback)}</span>,
                wide: true,
                copy: String(c.d.fallback),
              }
            : null,
        ])}
      />
      {stops.length > 0 && (
        <DataTable
          testId="gradient-stops"
          title={c.m("h.colorStops")}
          rows={stops}
          columns={[
            { key: "stop", label: "#" },
            {
              key: "hex",
              label: "HEX",
              mono: true,
              render: (r) => (
                <span className="inline-flex items-center gap-2">
                  <span
                    className="inline-block h-4 w-4 rounded border border-black/10"
                    style={{ backgroundColor: safeHex(r.hex) }}
                    aria-hidden="true"
                  />
                  {String(r.hex)}
                </span>
              ),
            },
            { key: "position", label: c.m("k.position"), align: "right" },
          ]}
        />
      )}
    </>
  );
}

/** Report for the contrast checker. */
export function contrastReport(c: ReportCtx): ReactNode {
  const matrix = rows(c.d.matrix);
  c.used.add("matrix");
  const colors = uniqueColors(matrix);
  const find = (t: string, b: string) => matrix.find((r) => r.text === t && r.background === b);
  const pass = Number(c.d.aaPairs);
  const total = Number(c.d.pairs);
  ["answer", "colors", "pairs", "aaPairs", "aaaPairs", "bestPair"].forEach((k) => c.used.add(k));
  return (
    <>
      <HeroCard
        label={c.m("h.contrastTitle")}
        value={`${formatValue(pass, "num", c.intl)} / ${formatValue(total, "num", c.intl)}`}
        sub={c.m("h.contrastSub", { aaa: formatValue(c.d.aaaPairs, "num", c.intl) })}
        tone={pass === total ? "good" : pass === 0 ? "bad" : "warn"}
        testId="contrast-hero"
      />
      {c.d.bestPair ? (
        <StatGrid items={[{ label: c.m("k.bestPair"), value: <span className="text-sm">{String(c.d.bestPair)}</span>, wide: true }]} />
      ) : null}
      <section className="space-y-1.5" data-testid="contrast-matrix">
        <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{c.m("h.matrix")}</h4>
        <p className="text-xs text-muted-foreground">{c.m("h.matrixHint")}</p>
        <div className="overflow-x-auto rounded-xl border border-border/70 bg-card">
          <table className="w-full min-w-max border-collapse text-sm">
            <thead>
              <tr>
                <th className="px-2 py-2 text-left text-[11px] font-semibold uppercase tracking-wide text-muted-foreground" scope="col">
                  <span className="sr-only">
                    {c.m("k.text")} / {c.m("k.background")}
                  </span>
                </th>
                {colors.map((col) => (
                  <th key={col} scope="col" className="px-2 py-2 text-center">
                    <span className="inline-flex items-center gap-1.5 font-mono text-xs">
                      <span
                        className="inline-block h-3.5 w-3.5 rounded border border-black/10"
                        style={{ backgroundColor: safeHex(col) }}
                        aria-hidden="true"
                      />
                      {col}
                    </span>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {colors.map((t) => (
                <tr key={t} className="border-t border-border/50">
                  <th scope="row" className="px-2 py-2 text-left">
                    <span className="inline-flex items-center gap-1.5 font-mono text-xs">
                      <span
                        className="inline-block h-3.5 w-3.5 rounded border border-black/10"
                        style={{ backgroundColor: safeHex(t) }}
                        aria-hidden="true"
                      />
                      {t}
                    </span>
                  </th>
                  {colors.map((b) => {
                    const cell = find(t, b);
                    if (!cell)
                      return (
                        <td key={b} className="px-2 py-2 text-center text-muted-foreground">
                          –
                        </td>
                      );
                    const ratio = Number(cell.ratio);
                    return (
                      <td key={b} className="p-1.5 text-center" data-testid="contrast-cell">
                        <div
                          className="flex min-w-24 flex-col items-center gap-1 rounded-lg border border-black/10 px-2 py-2"
                          style={{ backgroundColor: safeHex(b), color: safeHex(t) }}
                        >
                          <span className="text-lg font-bold leading-none">Aa</span>
                          <span className="text-[11px] font-semibold tabular-nums">{ratioText(c, ratio)}</span>
                        </div>
                        <div className="mt-1">{badge(c, ratio)}</div>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      <DataTable
        testId="contrast-table"
        title={c.m("h.allPairs")}
        rows={matrix}
        columns={[
          { key: "text", label: c.m("k.text"), mono: true },
          { key: "background", label: c.m("k.background"), mono: true },
          { key: "ratio", label: c.m("k.ratio"), align: "right", render: (r) => ratioText(c, r.ratio) },
          { key: "aaNormal", label: "AA", render: (r) => c.m.val(String(r.aaNormal)) },
          { key: "aaLarge", label: c.m("k.aaLarge"), render: (r) => c.m.val(String(r.aaLarge)) },
          { key: "aaaNormal", label: "AAA", render: (r) => c.m.val(String(r.aaaNormal)) },
          { key: "aaaLarge", label: c.m("k.aaaLarge"), render: (r) => c.m.val(String(r.aaaLarge)) },
        ]}
      />
    </>
  );
}

function uniqueColors(matrix: Rec[]): string[] {
  const seen: string[] = [];
  for (const r of matrix) for (const k of [r.text, r.background]) if (typeof k === "string" && !seen.includes(k)) seen.push(k);
  return seen;
}
