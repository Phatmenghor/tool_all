"use client";

/* Unit converters: a value with a From and a To unit and a swap button, a big answer, and a live table of the value in every unit. */
import { ArrowLeftRight, Search } from "lucide-react";
import { useId, useState, type ReactNode } from "react";
import { AppButton, AppIconButton, AppInput, AppSelect, AppLabel as Label } from "@/components/custom";
import { OptionsForm, withDefaults, type OptionValues } from "@/components/tools/options-form";
import { engineText } from "@/components/tools/report-text";
import { UNIT_ENGINES } from "@/tools/client/units";
import type { OptionField } from "@/features/categories";
import type { LayoutProps } from "../../lib/types";
import { compact, type ReportCtx } from "./ctx";
import { CopyButton, DataTable, HeroCard, Note, StatGrid, formatValue, type Rec } from "./kit";
import { useMsg } from "./messages";

// The engine can return up to 30 significant digits. Keep those exact strings for display.
function formatConversion(value: unknown, intl: string) {
  const raw = String(value ?? "");
  return raw.replace(/[^0-9]/g, "").replace(/^0+/, "").length > 15 ? raw : formatValue(raw, "num", intl);
}

const rows = (v: unknown): Rec[] => (Array.isArray(v) ? (v as Rec[]).filter((r) => r && typeof r === "object") : []);

/** Input pane: the value, the two units side by side with a swap button, then whatever else this converter needs (CSS sizes). */
export function UnitInput(props: LayoutProps) {
  const { detail, shape, session } = props;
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
  const helpId = useId();
  const help = (kh && value?.helpKh?.trim()) || value?.help;
  const swap = () => {
    const next: OptionValues = { ...session.values, from_unit: toV, to_unit: fromV };
    try {
      const options = { ...withDefaults(fields, session.values), all_units: false };
      const result = UNIT_ENGINES[detail.tool.slug]({ text: "", options });
      if (typeof result.converted === "string") next.value = result.converted;
    } catch {
      // Keep incomplete or invalid input available for correction after changing units.
    }
    session.setValues(next);
  };

  return (
    <div className="space-y-4" data-testid="unit-input">
      {value && (
        <div className="space-y-1.5">
          <Label htmlFor="unit-value" className="block text-xs font-medium text-foreground/80">
            {label(value)} {value.required && <span className="text-destructive">*</span>}
          </Label>
          <AppInput
            id="unit-value"
            aria-required={value.required}
            aria-describedby={help ? helpId : undefined}
            inputMode="decimal"
            autoComplete="off"
            spellCheck={false}
            value={String(session.values.value ?? "")}
            onChange={(e) => session.setValue("value", e.target.value)}
            placeholder={value.example ?? value.placeholder ?? "1"}
            className="h-12 text-lg font-medium tabular-nums"
            data-testid="unit-value"
          />
          {help && (
            <p id={helpId} className="text-xs text-muted-foreground">
              {help}
            </p>
          )}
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
        <AppIconButton
          bare
          onClick={swap}
          label={m("u.swapUnits")}
          disabled={!fromV || !toV || fromV === toV}
          data-testid="unit-swap"
          className="mx-auto inline-flex h-10 w-10 items-center justify-center rounded-full border border-border bg-card text-muted-foreground outline-none transition-colors hover:border-primary/50 hover:text-primary focus-visible:ring-2 focus-visible:ring-primary/40 motion-reduce:transition-none max-[459px]:rotate-90"
        >
          <ArrowLeftRight className="h-4 w-4" aria-hidden="true" />
        </AppIconButton>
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
        <div className="space-y-2 rounded-2xl border border-border/70 bg-muted/20 p-3">
          <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{m("u.cssContext")}</p>
          <OptionsForm fields={extra} values={session.values} onChange={session.setValues} hideFieldExamples />
        </div>
      )}
    </div>
  );
}

/** Table of the value in every unit, with filterable destination buttons. */
function AllUnits({ c, p }: { c: ReportCtx; p: LayoutProps }) {
  const { m, locale } = useMsg();
  const [q, setQ] = useState("");
  const all = rows(c.d.allUnits);
  const toField = (p.detail.definition.options ?? []).find((f) => f.name === "to_unit");
  const choices = toField?.options ?? [];
  const fromField = (p.detail.definition.options ?? []).find((f) => f.name === "from_unit");
  const toValue = String(p.session.values.to_unit ?? toField?.default ?? "");
  const fromValue = String(p.session.values.from_unit ?? fromField?.default ?? "");
  const choiceOf = (r: Rec) => {
    const label = `${String(r.unit)} (${String(r.symbol)})`;
    return choices.find((o) => o.label === label || o.labelKh === label);
  };
  const needle = q.trim().toLowerCase();
  const shown = needle
    ? all.filter((r) => {
        const choice = choiceOf(r);
        return [r.unit, r.symbol, choice?.label, choice?.labelKh].some((value) =>
          String(value ?? "")
            .toLowerCase()
            .includes(needle),
        );
      })
    : all;
  return (
    <section className="space-y-2" data-testid="all-units">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{m("h.allUnits", { count: all.length })}</h4>
        {all.length > 8 && (
          <label className="block w-full min-[420px]:w-52">
            <span className="sr-only">{m("u.filterUnits")}</span>
            <AppInput
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder={m("u.filterUnits")}
              leftIcon={<Search className="h-3.5 w-3.5" aria-hidden="true" />}
              className="h-8 rounded-lg text-sm"
              data-testid="unit-filter"
            />
          </label>
        )}
      </div>
      <p className="text-xs text-muted-foreground">
        {locale === "kh" ? "ជ្រើសឈ្មោះឯកតាដើម្បីបម្លែងទៅឯកតានោះ។" : "Select a unit name to convert to that unit."}
      </p>
      {shown.length === 0 ? (
        <p role="status" className="text-sm text-muted-foreground">
          {locale === "kh" ? "រកមិនឃើញឯកតាដែលត្រូវនឹងការស្វែងរកទេ។" : "No units match your search."}
        </p>
      ) : (
        <DataTable
          testId="all-units-table"
          caption={m("h.allUnits", { count: shown.length })}
          rows={shown}
          max={60}
          rowClass={(r) => {
            const v = choiceOf(r)?.value;
            return v && v === toValue ? "bg-primary/10 font-medium" : v && v === fromValue ? "bg-info/10" : undefined;
          }}
          columns={[
            {
              key: "unit",
              label: m("k.unit"),
              render: (r) => {
                const choice = choiceOf(r);
                if (!choice) return String(r.unit);
                return (
                  <AppButton
                    variant="ghost"
                    size="sm"
                    aria-pressed={choice.value === toValue}
                    onClick={() => p.session.setValue("to_unit", choice.value)}
                    className="-mx-2 h-auto min-h-[var(--control-sm)] whitespace-normal px-2 text-left"
                  >
                    {String(r.unit)}
                  </AppButton>
                );
              },
            },
            { key: "symbol", label: m("k.symbol") },
            {
              key: "value",
              label: m("k.value"),
              align: "right",
              mono: true,
              render: (r) => (
                <span className="inline-flex items-center gap-1">
                  {formatConversion(r.value, c.intl)}
                  <CopyButton text={String(r.value)} id={`unit-${String(r.symbol)}`} className="h-6 w-6" />
                </span>
              ),
            },
          ]}
        />
      )}
    </section>
  );
}

/** Report for a unit converter. */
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
        label={c.m("h.unitResult", { quantity: engineText(c.t, String(c.d.quantity ?? "")) })}
        value={
          <>
            {formatConversion(converted, c.intl)} <span className="text-2xl font-medium text-primary sm:text-3xl">{unitText}</span>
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
          {
            label: c.m("k.factor"),
            value: <span className="text-sm font-medium">{engineText(c.t, String(c.d.factor ?? ""))}</span>,
            wide: true,
          },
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
      {typeof c.d.note === "string" && <Note>{engineText(c.t, String(c.d.note))}</Note>}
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
