/* Small labelled field helpers so every admin edit modal looks like the Users / Roles ones. */
"use client";

import type { ReactNode } from "react";
import { AppInput } from "@/components/custom";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";

const labelCls = "text-xs font-medium text-foreground/80";

export function FieldShell({ id, label, required, hint, className, children }: { id?: string; label: string; required?: boolean; hint?: ReactNode; className?: string; children: ReactNode }) {
  return (
    <div className={`space-y-2 ${className ?? ""}`}>
      <Label htmlFor={id} className={labelCls}>
        {label} {required && <span className="ml-1 text-destructive">*</span>}
      </Label>
      {children}
      {hint}
    </div>
  );
}

export function TextInput({ id, label, value, onChange, disabled, placeholder, required, className, type = "text", min, max, step, lang }: { id: string; label: string; value: string; onChange: (v: string) => void; disabled?: boolean; placeholder?: string; required?: boolean; className?: string; type?: string; min?: number; max?: number; step?: number; lang?: string }) {
  return (
    <FieldShell id={id} label={label} required={required} className={className}>
      <AppInput id={id} type={type} min={min} max={max} step={step} lang={lang} value={value} onChange={(e) => onChange(e.target.value)} disabled={disabled} placeholder={placeholder ?? `Enter ${label.toLowerCase()}`} autoComplete="off" className="h-10" />
    </FieldShell>
  );
}

export function TextArea({ id, label, value, onChange, disabled, rows = 3, max = 1000, className }: { id: string; label: string; value: string; onChange: (v: string) => void; disabled?: boolean; rows?: number; max?: number; className?: string }) {
  return (
    <FieldShell id={id} label={label} className={className} hint={<p className="text-right text-xs text-muted-foreground">{value.length}/{max}</p>}>
      <Textarea id={id} rows={rows} maxLength={max} value={value} onChange={(e) => onChange(e.target.value)} disabled={disabled} placeholder={`Enter ${label.toLowerCase()}`} />
    </FieldShell>
  );
}

export function SelectInput({ id, label, value, onChange, options, disabled, placeholder, className }: { id: string; label: string; value: string; onChange: (v: string) => void; options: { value: string; label: string }[]; disabled?: boolean; placeholder?: string; className?: string }) {
  return (
    <FieldShell id={id} label={label} className={className}>
      <Select value={value} onValueChange={onChange} disabled={disabled}>
        <SelectTrigger id={id}><SelectValue placeholder={placeholder ?? `Select ${label.toLowerCase()}`} /></SelectTrigger>
        <SelectContent>
          {options.map((o) => (
            <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>
          ))}
        </SelectContent>
      </Select>
    </FieldShell>
  );
}

export function CheckInput({ label, hint, checked, onChange, disabled, className }: { label: string; hint?: string; checked: boolean; onChange: (v: boolean) => void; disabled?: boolean; className?: string }) {
  return (
    <label className={`flex cursor-pointer items-center gap-3 rounded-2xl border border-border p-3 ${className ?? ""}`}>
      <Checkbox checked={checked} onCheckedChange={(c) => onChange(c === true)} disabled={disabled} />
      <span>
        <span className="block text-sm font-medium">{label}</span>
        {hint && <span className="block text-xs text-muted-foreground">{hint}</span>}
      </span>
    </label>
  );
}

/** Titled group of fields inside a form modal (General, SEO & Content ...). */
export function FormSection({ title, description, aside, children, className }: { title: string; description?: string; aside?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`space-y-5 ${className ?? ""}`} aria-label={title}>
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-border/50 pb-3">
        <div className="min-w-0 space-y-0.5">
          <h3 className="text-[15px] font-semibold tracking-tight text-foreground">{title}</h3>
          {description && <p className="text-xs text-muted-foreground">{description}</p>}
        </div>
        {aside && <div className="shrink-0">{aside}</div>}
      </div>
      <div className="grid grid-cols-1 gap-x-5 gap-y-4 md:grid-cols-2">{children}</div>
    </section>
  );
}

/** Read-only summary of the record being edited (shown at the top of an Edit form). */
export function SummaryCard({ items, className }: { items: { label: string; value?: ReactNode }[]; className?: string }) {
  return (
    <dl data-testid="edit-summary" className={`grid grid-cols-1 gap-x-6 gap-y-2 rounded-xl border border-border/70 bg-muted/30 p-3.5 text-sm sm:grid-cols-2 ${className ?? ""}`}>
      {items.map((i) => (
        <div key={i.label} className="min-w-0">
          <dt className="text-xs text-muted-foreground">{i.label}</dt>
          <dd className="truncate font-medium">{i.value || "—"}</dd>
        </div>
      ))}
    </dl>
  );
}

/** "Image Tools" -> "image-tools" */
export const slugify = (v: string) =>
  v
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
