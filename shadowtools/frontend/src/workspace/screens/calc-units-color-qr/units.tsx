"use client";

/* Unit converters: a value with a From and a To unit and a swap button, a big answer, and a live table of the value in every unit. */
import { ArrowLeftRight, Search } from "lucide-react";
import { useMemo, useState, type ReactNode } from "react";
import { AppInput, AppSelect } from "@/components/custom";
import { OptionsForm } from "@/components/tools/options-form";
import { Label } from "@/components/ui/label";
import type { OptionField } from "@/features/catalogs";
import type { LayoutProps } from "../../lib/types";
import { compact, type ReportCtx } from "./ctx";
import { CopyButton, DataTable, HeroCard, Note, StatGrid, formatValue, type Rec } from "./kit";
import { useMsg } from "./messages";

const rows = (v: unknown): Rec[] => (Array.isArray(v) ? (v as Rec[]).filter((r) => r && typeof r === "object") : []);

/** Input pane: the value, the two units side by side with a swap button, then whatever else this converter needs (CSS sizes). */
export function UnitInput(props: LayoutProps) {
  const { detail, shape, session, runner } = props;
  const { m, locale } = useMsg();
  const kh = locale === "kh";
  const fields = detail.definition.options ?? [];
  const byName = (n: string) => fields.find((f) => f.name === n);
  const value = byName("value");
  const from = byName("from_unit");
  const to = byName("to_unit");
  const extra = shape.formFields.filter((f) => !["value", "from_unit", "to_unit"].includes(f.name));
  const label = (f: OptionField | undefined) => (f ? (kh && f.labelKh?.trim() ? f.labelKh : f.label) : "");
  const options = (f: OptionField | undefined) =>
    (f?.options ?? []).map((o) => ({ value: o.value, label: kh && o.labelKh?.trim() ? o.labelKh : o.label }));

  const fromV = String(session.values.from_unit ?? from?.default ?? "");
  const toV = String(session.values.to_unit ?? to?.default ?? "");
  const converted = typeof runner.output?.json?.converted === "string" ? (runner.output.json.converted as string) : null;

  const swap = () => {
    session.setValues({ ...session.values, from_unit: toV, to_unit: fromV, ...(converted ? { value: converted } : {}) });
  };

  return (
    <div className="space-y-4" data-testid="unit-input">
      {value && (
        <div className="space-y-1.5">
          <Label htmlFor="unit-value" className="block text-xs font-medium text-foreground/80">
            {label(value)} <span className="text-destructive">*</span>
          </Label>
          <AppInput
            id="unit-value"
            inputMode="decimal"
            autoComplete="off"
            spellCheck={false}
            value={String(session.values.value ?? "")}
            onChange={(e) => session.setValue("value", e.target.value)}
            placeholder={value.example ?? value.placeholder ?? "1"}
            className="h-12 text-lg font-semibold tabular-nums"
            data-testid="unit-value"
          />
          {value.help && <p className="text-xs text-muted-foreground">{(kh && value.helpKh?.trim()) || value.help}</p>}
        </div>
      )}
      <div className="grid grid-cols-1 items-end gap-3 min-[460px]:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]">
        <div className="space-y-1.5">
          <Label htmlFor="unit-from" className="block text-xs font-medium text-foreground/80">
            {label(from)}
          </Label>
          <AppSelect
            id="unit-from"
            value={fromV}
            onValueChange={(v) => session.setValue("from_unit", v)}
            options={options(from)}
            className="w-full max-w-none"
            data-testid="unit-from"
          />
        </div>
        <button
          type="button"
          onClick={swap}
          aria-label={m("u.swapUnits")}
          title={m("u.swapUnits")}
          data-testid="unit-swap"
          className="mx-auto inline-flex h-10 w-10 items-center justify-center rounded-full border border-border bg-card text-muted-foreground outline-none transition-colors hover:border-primary/50 hover:text-primary focus-visible:ring-2 focus-visible:ring-primary/40 motion-reduce:transition-none max-[459px]:rotate-90"
        >
          <ArrowLeftRight className="h-4 w-4" aria-hidden="true" />
        </button>
        <div className="space-y-1.5">
          <Label htmlFor="unit-to" className="block text-xs font-medium text-foreground/80">
            {label(to)}
          </Label>
          <AppSelect
            id="unit-to"
            value={toV}
            onValueChange={(v) => session.setValue("to_unit", v)}
            options={options(to)}
            className="w-full max-w-none"
            data-testid="unit-to"
          />
        </div>
      </div>
      {extra.length > 0 && (
        <div className="space-y-2 rounded-xl border border-border/70 bg-muted/20 p-3">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{m("u.cssContext")}</p>
          <OptionsForm fields={extra} values={session.values} onChange={session.setValues} hideFieldExamples />
        </div>
      )}
    </div>
  );
}

/** Table of the value in every unit: filter it, click a row to convert to that unit. */
function AllUnits({ c, p }: { c: ReportCtx; p: LayoutProps }) {
  const { m } = useMsg();
  const [q, setQ] = useState("");
  const all = rows(c.d.allUnits);
  const toField = (p.detail.definition.options ?? []).find((f) => f.name === "to_unit");
  const optByLabel = useMemo(() => new Map((toField?.options ?? []).map((o) => [o.label, o.value])), [toField]);
  const toValue = String(p.session.values.to_unit ?? toField?.default ?? "");
  const fromValue = String(p.session.values.from_unit ?? "");
  const valueOf = (r: Rec) => optByLabel.get(`${String(r.unit)} (${String(r.symbol)})`);
  const needle = q.trim().toLowerCase();
  const shown = needle ? all.filter((r) => `${String(r.unit)} ${String(r.symbol)}`.toLowerCase().includes(needle)) : all;
  return (
    <section className="space-y-2" data-testid="all-units">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{m("h.allUnits", { count: all.length })}</h4>
        {all.length > 8 && (
          <label className="relative block w-full min-[420px]:w-52">
            <Search
              className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <span className="sr-only">{m("u.filterUnits")}</span>
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder={m("u.filterUnits")}
              className="h-8 w-full rounded-lg border border-input bg-background pl-8 pr-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
              data-testid="unit-filter"
            />
          </label>
        )}
      </div>
      <p className="text-xs text-muted-foreground">{m("u.clickRowHint")}</p>
      <DataTable
        testId="all-units-table"
        rows={shown}
        max={60}
        onRowClick={(r) => {
          const v = valueOf(r);
          if (v) p.session.setValue("to_unit", v);
        }}
        rowClass={(r) => {
          const v = valueOf(r);
          return v && v === toValue ? "bg-primary/10 font-semibold" : v && v === fromValue ? "bg-sky-500/10" : undefined;
        }}
        columns={[
          { key: "unit", label: m("k.unit") },
          { key: "symbol", label: m("k.symbol") },
          {
            key: "value",
            label: m("k.value"),
            align: "right",
            mono: true,
            render: (r) => (
              <span className="inline-flex items-center gap-1">
                {formatValue(r.value, "num", c.intl)}
                <CopyButton text={String(r.value)} id={`unit-${String(r.symbol)}`} className="h-6 w-6" />
              </span>
            ),
          },
        ]}
      />
    </section>
  );
}

export function unitReport(c: ReportCtx, p: LayoutProps): ReactNode {
  const answer = String(c.d.answer ?? "");
  const converted = String(c.d.converted ?? "");
  const unitText = converted && answer.startsWith(converted) ? answer.slice(converted.length).trim() : "";
  const landmarks = rows(c.d.landmarks);
  [
    "answer",
    "converted",
    "summary",
    "allUnits",
    "landmarks",
    "from",
    "to",
    "value",
    "formula",
    "factor",
    "quantity",
    "baseUnit",
    "inBaseUnit",
    "note",
    "context",
  ].forEach((k) => c.used.add(k));
  return (
    <>
      <HeroCard
        label={c.m("h.unitResult", { quantity: String(c.d.quantity ?? "") })}
        value={
          <>
            {formatValue(converted, "num", c.intl)} <span className="text-2xl font-semibold text-primary sm:text-3xl">{unitText}</span>
          </>
        }
        sub={<span data-testid="unit-summary">{String(c.d.summary ?? "")}</span>}
        copyText={answer}
        testId="unit-hero"
      />
      <StatGrid
        cols={2}
        items={compact([
          {
            label: c.m("k.formula"),
            value: <span className="font-mono text-sm font-medium">{String(c.d.formula ?? "")}</span>,
            wide: true,
            copy: String(c.d.formula ?? ""),
          },
          { label: c.m("k.factor"), value: <span className="text-sm font-medium">{String(c.d.factor ?? "")}</span>, wide: true },
          c.d.inBaseUnit
            ? { label: c.m("k.inBaseUnit"), value: <span className="text-sm font-medium">{String(c.d.inBaseUnit)}</span> }
            : null,
          c.d.context
            ? { label: c.m("k.context"), value: <span className="text-sm font-medium">{String(c.d.context)}</span>, wide: true }
            : null,
          c.d.bits ? { label: c.m("k.bits"), value: formatValue(c.d.bits, "num", c.intl) } : null,
          c.d.fromStandard
            ? { label: c.m("k.fromStandard"), value: <span className="text-sm font-medium">{String(c.d.fromStandard)}</span> }
            : null,
          c.d.toStandard
            ? { label: c.m("k.toStandard"), value: <span className="text-sm font-medium">{String(c.d.toStandard)}</span> }
            : null,
        ])}
      />
      {c.used.add("bits") && null}
      {c.used.add("fromStandard") && null}
      {c.used.add("toStandard") && null}
      {rows(c.d.allUnits).length > 0 && <AllUnits c={c} p={p} />}
      {landmarks.length > 0 && (
        <DataTable
          testId="landmarks"
          title={c.m("h.landmarks")}
          rows={landmarks}
          columns={[
            { key: "point", label: c.m("k.point"), render: (r) => c.m.val(String(r.point)) },
            { key: "celsius", label: "°C", align: "right", render: (r) => formatValue(r.celsius, "num", c.intl) },
            { key: "fahrenheit", label: "°F", align: "right", render: (r) => formatValue(r.fahrenheit, "num", c.intl) },
            { key: "kelvin", label: "K", align: "right", render: (r) => formatValue(r.kelvin, "num", c.intl) },
          ]}
        />
      )}
      {typeof c.d.note === "string" && <Note>{String(c.d.note)}</Note>}
    </>
  );
}

export const UNIT_SLUGS = [
  "length-distance-converter",
  "weight-mass-converter",
  "temperature-converter",
  "area-converter",
  "volume-capacity-converter",
  "speed-velocity-converter",
  "data-storage-converter",
  "css-typography-unit-converter",
];
