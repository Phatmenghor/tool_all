"use client";

/* Dark studio controls generated from a tool's option schema: sliders for bounded numbers, segmented buttons and chips for choices, switches, colours. */
import { RotateCcw } from "lucide-react";
import { AppButton, AppInput } from "@/components/custom";
import { useId } from "react";
import { isFieldHidden, type OptionValues } from "@/components/tools/options-form";
import { useOptionalI18n } from "@/context/i18n-provider";
import type { OptionField } from "@/features/catalogs";
import { cn } from "@/lib/utils";

export type FieldVariant = "auto" | "chips" | "select" | "number";

export interface ControlsProps {
  fields: OptionField[];
  names: string[];
  values: OptionValues;
  onChange: (name: string, v: string | number | boolean | undefined) => void;
  disabled?: boolean;
  variants?: Record<string, FieldVariant>;
}

const SLIDER_SPAN = 1000;

function useLabels() {
  const { locale } = useOptionalI18n();
  const kh = locale === "kh";
  return {
    label: (f: OptionField) => (kh && f.labelKh?.trim() ? f.labelKh : f.label),
    option: (o: { label: string; labelKh?: string }) => (kh && o.labelKh?.trim() ? o.labelKh : o.label),
    help: (f: OptionField) => (kh && f.helpKh?.trim() ? f.helpKh : f.help),
    placeholder: (f: OptionField) => (kh && f.placeholderKh?.trim() ? f.placeholderKh : f.placeholder),
  };
}

/** The value used for a field: the typed one, or the default. */
export const eff = (f: OptionField, values: OptionValues) => {
  const v = values[f.name];
  return v === undefined || v === "" ? f.default : v;
};

const fieldBox =
  "w-full rounded-md border border-white/10 bg-white/[0.06] px-2 py-1.5 text-sm text-zinc-100 outline-none placeholder:text-zinc-400 focus-visible:ring-2 focus-visible:ring-primary/60 disabled:opacity-50";

/** Option controls for the image studio side panel. */
export function StudioControls({ fields, names, values, onChange, disabled, variants }: ControlsProps) {
  const L = useLabels();
  const shown = names
    .map((n) => fields.find((f) => f.name === n))
    .filter((f): f is OptionField => Boolean(f) && !isFieldHidden(f!, fields, values));
  return (
    <div className="space-y-4">
      {shown.map((f) => (
        <FieldControl
          key={f.name}
          field={f}
          values={values}
          onChange={onChange}
          disabled={disabled}
          variant={variants?.[f.name] ?? "auto"}
          L={L}
        />
      ))}
    </div>
  );
}

function FieldControl({
  field: f,
  values,
  onChange,
  disabled,
  variant,
  L,
}: {
  field: OptionField;
  values: OptionValues;
  onChange: ControlsProps["onChange"];
  disabled?: boolean;
  variant: FieldVariant;
  L: ReturnType<typeof useLabels>;
}) {
  const id = useId();
  const { t } = useOptionalI18n();
  const value = eff(f, values);
  const changed = values[f.name] !== undefined && values[f.name] !== "" && values[f.name] !== f.default;
  const help = L.help(f);

  const head = (right?: React.ReactNode) => (
    <div className="mb-1.5 flex items-center justify-between gap-2">
      <label htmlFor={id} className="min-w-0 flex-1 text-xs font-medium leading-snug text-zinc-300">
        {L.label(f)}
      </label>
      {right}
      {changed && (
        <AppButton
          type="button"
          variant="ghost"
          size="icon"
          onClick={() => onChange(f.name, undefined)}
          className="h-6 w-6 shrink-0 rounded text-zinc-400 hover:bg-white/10 hover:text-zinc-100"
          title={t("imageStudio.resetField")}
          aria-label={`${t("imageStudio.resetField")}: ${L.label(f)}`}
        >
          <RotateCcw className="h-3 w-3" aria-hidden="true" />
        </AppButton>
      )}
    </div>
  );

  let body: React.ReactNode = null;

  if (f.type === "boolean") {
    const on = Boolean(value);
    body = (
      <div className="flex items-center justify-between gap-3">
        <label htmlFor={id} className="min-w-0 flex-1 text-xs font-medium leading-snug text-zinc-300">
          {L.label(f)}
        </label>
        <button
          id={id}
          type="button"
          role="switch"
          aria-checked={on}
          disabled={disabled}
          data-testid={`opt-${f.name}`}
          onClick={() => onChange(f.name, !on)}
          className={cn(
            "relative h-6 w-11 shrink-0 rounded-full border border-white/10 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60 disabled:opacity-50 motion-reduce:transition-none",
            on ? "bg-primary" : "bg-white/15",
          )}
        >
          <span
            className={cn(
              "absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all motion-reduce:transition-none",
              on ? "left-[22px]" : "left-0.5",
            )}
          />
        </button>
      </div>
    );
  } else if (f.type === "number") {
    const hasRange = f.min !== undefined && f.max !== undefined && f.max - f.min <= SLIDER_SPAN;
    const slider = hasRange && variant !== "number";
    const num = Number(value ?? f.min ?? 0);
    const step = f.max !== undefined && f.min !== undefined && f.max - f.min <= 10 ? 0.05 : f.name === "gamma" ? 0.05 : 1;
    const input = (
      <AppInput
        id={id}
        type="number"
        inputMode="decimal"
        min={f.min}
        max={f.max}
        step={step}
        disabled={disabled}
        data-testid={`opt-${f.name}`}
        value={values[f.name] === undefined ? "" : String(values[f.name])}
        placeholder={f.default !== undefined ? String(f.default) : undefined}
        onChange={(e) => onChange(f.name, e.target.value === "" ? undefined : Number(e.target.value))}
        className={cn(fieldBox, slider ? "w-[4.5rem] px-1.5 py-1 text-right text-xs tabular-nums" : "")}
      />
    );
    body = slider ? (
      <>
        {head(null)}
        <div className="flex items-center gap-3">
          <input
            type="range"
            aria-label={L.label(f)}
            min={f.min}
            max={f.max}
            step={step}
            disabled={disabled}
            value={Number.isFinite(num) ? Math.min(f.max!, Math.max(f.min!, num)) : f.min}
            data-testid={`slider-${f.name}`}
            onChange={(e) => onChange(f.name, Number(e.target.value))}
            className="h-6 min-w-0 flex-1 cursor-pointer accent-primary disabled:cursor-not-allowed"
          />
          {input}
        </div>
      </>
    ) : (
      <>
        {head(null)}
        {input}
        {f.presets && f.presets.length > 0 && (
          <div className="mt-1.5 flex flex-wrap gap-1">
            {f.presets.map((p) => (
              <Chip key={p.value} active={Number(value) === p.value} onClick={() => onChange(f.name, p.value)} disabled={disabled}>
                {p.label ?? p.value}
              </Chip>
            ))}
          </div>
        )}
      </>
    );
  } else if (f.type === "select") {
    const opts = f.options ?? [];
    const asChips = variant === "chips" || (variant === "auto" && opts.length <= 4 && opts.every((o) => L.option(o).length <= 22));
    body = (
      <>
        {head(null)}
        {variant !== "select" && asChips ? (
          <div role="radiogroup" aria-label={L.label(f)} className="flex flex-wrap gap-1.5" data-testid={`opt-${f.name}`}>
            {opts.map((o) => (
              <Chip
                key={o.value}
                active={String(value) === o.value}
                onClick={() => onChange(f.name, o.value)}
                disabled={disabled}
                role="radio"
              >
                {L.option(o)}
              </Chip>
            ))}
          </div>
        ) : (
          <select
            id={id}
            disabled={disabled}
            value={String(value ?? "")}
            data-testid={`opt-${f.name}`}
            onChange={(e) => onChange(f.name, e.target.value)}
            className={fieldBox}
          >
            {opts.map((o) => (
              <option key={o.value} value={o.value} className="bg-zinc-900">
                {L.option(o)}
              </option>
            ))}
          </select>
        )}
      </>
    );
  } else if (f.type === "color") {
    const hex = String(value ?? "#ffffff");
    const six = /^#[0-9a-fA-F]{6}$/.test(hex) ? hex : "#ffffff";
    body = (
      <>
        {head(null)}
        <div className="flex items-center gap-2">
          <input
            type="color"
            aria-label={L.label(f)}
            disabled={disabled}
            value={six}
            data-testid={`opt-${f.name}`}
            onChange={(e) => onChange(f.name, e.target.value)}
            className="h-9 w-12 shrink-0 cursor-pointer rounded-md border border-white/10 bg-transparent p-0.5"
          />
          <AppInput
            id={id}
            type="text"
            disabled={disabled}
            value={String(values[f.name] ?? "")}
            placeholder={String(f.default ?? "#ffffff")}
            onChange={(e) => onChange(f.name, e.target.value)}
            className={cn(fieldBox, "font-mono text-xs")}
            spellCheck={false}
          />
        </div>
      </>
    );
  } else {
    body = (
      <>
        {head(null)}
        <AppInput
          id={id}
          type="text"
          disabled={disabled}
          data-testid={`opt-${f.name}`}
          value={String(values[f.name] ?? "")}
          placeholder={L.placeholder(f) ?? (f.default !== undefined ? String(f.default) : undefined)}
          onChange={(e) => onChange(f.name, e.target.value)}
          className={fieldBox}
        />
      </>
    );
  }

  return (
    <div data-field={f.name}>
      {body}
      {help && <p className="mt-1 text-[11px] leading-snug text-zinc-400">{help}</p>}
    </div>
  );
}

/** Small toggle button used for option choices in the studio. */
export function Chip({
  active,
  onClick,
  children,
  disabled,
  role,
  className,
  title,
}: {
  active?: boolean;
  onClick: () => void;
  children: React.ReactNode;
  disabled?: boolean;
  role?: string;
  className?: string;
  title?: string;
}) {
  return (
    <button
      type="button"
      role={role}
      aria-checked={role === "radio" ? Boolean(active) : undefined}
      aria-pressed={role ? undefined : Boolean(active)}
      disabled={disabled}
      title={title}
      onClick={onClick}
      className={cn(
        "min-h-8 rounded-md border px-2.5 py-1 text-xs font-medium leading-snug transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60 disabled:opacity-50 motion-reduce:transition-none",
        active ? "border-primary bg-primary/20 text-white" : "border-white/10 bg-white/[0.05] text-zinc-300 hover:bg-white/10",
        className,
      )}
    >
      {children}
    </button>
  );
}
