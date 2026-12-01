/* Small labelled field helpers so every admin edit modal looks like the Users / Roles ones. */
"use client";

import type { ReactNode } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";

const labelCls = "text-xs font-medium text-muted-foreground";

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

export function TextInput({ id, label, value, onChange, disabled, placeholder, required, className }: { id: string; label: string; value: string; onChange: (v: string) => void; disabled?: boolean; placeholder?: string; required?: boolean; className?: string }) {
  return (
    <FieldShell id={id} label={label} required={required} className={className}>
      <Input id={id} value={value} onChange={(e) => onChange(e.target.value)} disabled={disabled} placeholder={placeholder ?? `Enter ${label.toLowerCase()}`} autoComplete="off" />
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

export function CheckInput({ label, hint, checked, onChange, disabled }: { label: string; hint?: string; checked: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  return (
    <label className="flex cursor-pointer items-center gap-3 rounded-2xl border border-border p-3">
      <Checkbox checked={checked} onCheckedChange={(c) => onChange(c === true)} disabled={disabled} />
      <span>
        <span className="block text-sm font-medium">{label}</span>
        {hint && <span className="block text-xs text-muted-foreground">{hint}</span>}
      </span>
    </label>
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
