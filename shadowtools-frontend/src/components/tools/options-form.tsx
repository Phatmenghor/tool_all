"use client";

import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useOptionalI18n } from "@/context/i18n-provider";
import { OptionField } from "@/types/catalog";

export type OptionValues = Record<string, string | number | boolean | undefined>;

export function defaultsFor(fields: OptionField[]): OptionValues {
  const v: OptionValues = {};
  for (const f of fields) if (f.default !== undefined) v[f.name] = f.default;
  return v;
}

/** Returns a user-facing reason why the options are not valid yet, or null when they are. Mirrors (never replaces) server validation. */
export function validateOptions(fields: OptionField[], values: OptionValues, locale: "en" | "kh" = "en"): string | null {
  for (const f of fields) {
    const lbl = locale === "kh" && f.labelKh && f.labelKh.trim() ? f.labelKh : f.label;
    const v = values[f.name];
    const empty = v === undefined || v === "" || v === null;
    if (f.type === "boolean") {
      if (f.required && v !== true) return `Please confirm: ${lbl}`;
      continue;
    }
    if (f.required && empty) return `${lbl} is required`;
    if (!empty && f.type === "number") {
      const n = Number(v);
      if (Number.isNaN(n)) return `${lbl} must be a number`;
      if (f.min !== undefined && n < f.min) return `${lbl} must be at least ${f.min}`;
      if (f.max !== undefined && n > f.max) return `${lbl} must be at most ${f.max}`;
    }
    if (!empty && f.type === "password" && f.min && String(v).length < f.min) return `${lbl} must be at least ${f.min} characters`;
  }
  return null;
}

export function serializeOptions(fields: OptionField[], values: OptionValues): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const f of fields) {
    const v = values[f.name];
    if (v === undefined || v === "") continue;
    out[f.name] = f.type === "number" ? Number(v) : v;
  }
  return out;
}

interface Props {
  fields: OptionField[];
  values: OptionValues;
  onChange: (values: OptionValues) => void;
  disabled?: boolean;
}

export function OptionsForm({ fields, values, onChange, disabled }: Props) {
  const { t, locale } = useOptionalI18n();
  const kh = locale === "kh";
  const L = (kh_: string | undefined, en: string | undefined) => (kh && kh_ && kh_.trim() ? kh_ : en);
  const set = (name: string, v: string | number | boolean | undefined) => onChange({ ...values, [name]: v });
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      {fields.map((f) => {
        const id = `opt-${f.name}`;
        const label = L(f.labelKh, f.label) ?? f.label;
        const placeholder = L(f.placeholderKh, f.placeholder);
        const help = L(f.helpKh, f.help);
        const example = L(f.exampleKh, f.example);
        const wide = f.type === "textarea" || f.type === "boolean" || f.type === "pageRange" && false;
        return (
          <div key={f.name} className={wide ? "space-y-2 sm:col-span-2" : "space-y-2"}>
            {f.type === "boolean" ? (
              <div className="flex items-start gap-2">
                <Checkbox id={id} checked={values[f.name] === true} onCheckedChange={(c) => set(f.name, c === true)} disabled={disabled} />
                <Label htmlFor={id} className="text-sm font-normal leading-snug">{label}{f.required && <span className="text-destructive"> *</span>}</Label>
              </div>
            ) : (
              <>
                <div className="flex items-center justify-between gap-2">
                  <Label htmlFor={id} className="text-sm">{label}{f.required && <span className="text-destructive"> *</span>}</Label>
                  {example !== undefined && (f.type === "textarea" || f.type === "text" || f.type === "password") && !disabled && (
                    <button type="button" onClick={() => set(f.name, example)} className="text-xs font-medium text-primary underline-offset-2 hover:underline">
                      {t("workspace.tryExample")}
                    </button>
                  )}
                </div>
                {f.type === "select" ? (
                  <Select value={String(values[f.name] ?? "")} onValueChange={(v) => set(f.name, v)} disabled={disabled}>
                    <SelectTrigger id={id}><SelectValue /></SelectTrigger>
                    <SelectContent>{f.options?.map((o) => <SelectItem key={o.value} value={o.value}>{L(o.labelKh, o.label)}</SelectItem>)}</SelectContent>
                  </Select>
                ) : f.type === "textarea" ? (
                  <Textarea id={id} rows={f.rows ?? 8} placeholder={placeholder ?? `Enter ${label.toLowerCase()}`} value={String(values[f.name] ?? "")} onChange={(e) => set(f.name, e.target.value)} disabled={disabled}
                    spellCheck={false} autoCapitalize="off" autoCorrect="off" aria-describedby={help ? `${id}-help` : undefined} className="max-h-[480px] min-h-[140px] font-mono text-sm leading-relaxed" />
                ) : f.type === "color" ? (
                  <Input id={id} type="color" value={String(values[f.name] ?? "#000000")} onChange={(e) => set(f.name, e.target.value)} disabled={disabled} className="h-10 w-20 p-1" />
                ) : (
                  <Input
                    id={id}
                    type={f.type === "number" ? "number" : f.type === "password" ? "password" : "text"}
                    placeholder={placeholder ?? `Enter ${label.toLowerCase()}`}
                    spellCheck={f.type === "password" || f.name !== "input" ? false : undefined}
                    value={String(values[f.name] ?? "")}
                    min={f.min}
                    max={f.max}
                    autoComplete={f.type === "password" ? "off" : undefined}
                    onChange={(e) => set(f.name, e.target.value)}
                    disabled={disabled}
                    aria-describedby={help ? `${id}-help` : undefined}
                  />
                )}
                {help && <p id={`${id}-help`} className="text-xs text-muted-foreground">{help}</p>}
              </>
            )}
          </div>
        );
      })}
    </div>
  );
}
