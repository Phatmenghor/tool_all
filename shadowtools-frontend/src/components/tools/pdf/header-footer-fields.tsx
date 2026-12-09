"use client";

/* The six header / footer texts as one field: a Header row and a Footer row, each with Left / Center / Right.
 * Every text has its own size + colour (empty = the default style), and one "Default style" control sets the rest. */
import type React from "react";
import { PanelBottom, PanelTop } from "lucide-react";
import { AppFontStyleInput, type FontStyleValue } from "@/components/custom/app-font-style-input";
import { Input } from "@/components/ui/input";
import { FieldShell } from "@/components/admin/entity-fields";
import type { HeaderFooterSlot } from "@/tools/pdf/annotate-engines";

type Values = Record<string, unknown>;

interface Props {
  values: Values;
  defaults: { size: number; color: string };
  /** Placeholder per text field. */
  placeholders?: Partial<Record<HeaderFooterSlot, string>>;
  disabled?: boolean;
  onChange: (patch: Values) => void;
  idPrefix?: string;
  /** Rendered next to the default style (e.g. the Pages field). */
  pagesField?: React.ReactNode;
}

const ROWS: { title: string; icon: typeof PanelTop; slots: [HeaderFooterSlot, string][] }[] = [
  { title: "Header", icon: PanelTop, slots: [["headerLeft", "Left"], ["headerCenter", "Center"], ["headerRight", "Right"]] },
  { title: "Footer", icon: PanelBottom, slots: [["footerLeft", "Left"], ["footerCenter", "Center"], ["footerRight", "Right"]] },
];

export function HeaderFooterFields({ values, defaults, placeholders = {}, disabled, onChange, idPrefix = "opt-", pagesField }: Props) {
  const str = (k: string) => (values[k] == null ? "" : String(values[k]));
  const size = (k: string): number | "" => (values[k] === "" || values[k] == null ? "" : Number(values[k]));

  return (
    <div className="space-y-5 md:col-span-2" data-testid="header-footer-fields">
      {/* top row: the default style for every text + which pages get them */}
      <div className="grid gap-3 sm:grid-cols-2 sm:items-start">
        <FieldShell id={`${idPrefix}defaultSize`} label="Default style" className="min-w-0" hint={<p className="text-[11px] text-muted-foreground">Changes every text below that has no style of its own.</p>}>
          <div data-testid="hf-default-style">
          <AppFontStyleInput
            id={`${idPrefix}default`}
            label="Default"
            showHex
            value={{ size: size("fontSize"), color: str("colorHex") || defaults.color, bold: values.bold === true }}
            defaults={defaults}
            disabled={disabled}
            max={32}
            onChange={(v) => onChange({ fontSize: v.size, colorHex: v.color, bold: v.bold === true })}
          />
          </div>
        </FieldShell>
        {pagesField}
      </div>

      {ROWS.map(({ title, icon: Icon, slots }) => (
        <fieldset key={title} className="space-y-2" disabled={disabled}>
          <legend className="mb-2 flex items-center gap-1.5 text-sm font-medium">
            <Icon className="h-4 w-4 text-muted-foreground" aria-hidden="true" /> {title}
          </legend>
          <div className="grid gap-3 sm:grid-cols-3">
            {slots.map(([key, pos]) => {
              const ownBold = values[`${key}Bold`];
              const style: FontStyleValue = { size: size(`${key}Size`), color: str(`${key}Color`), bold: typeof ownBold === "boolean" ? ownBold : "" };
              return (
                <div key={key} className="space-y-1.5 rounded-xl border border-[var(--border-subtle-hex)] bg-muted/15 p-2.5">
                  <label htmlFor={`${idPrefix}${key}`} className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">{pos}</label>
                  <Input
                    id={`${idPrefix}${key}`}
                    value={str(key)}
                    placeholder={placeholders[key] ?? "Empty"}
                    onChange={(e) => onChange({ [key]: e.target.value })}
                    autoComplete="off"
                    className="h-9"
                  />
                  <AppFontStyleInput
                    id={`${idPrefix}${key}`}
                    label={`${title} ${pos.toLowerCase()}`}
                    value={style}
                    defaults={{ ...defaults, bold: values.bold === true }}
                    disabled={disabled}
                    onChange={(v) => onChange({ [`${key}Size`]: v.size, [`${key}Color`]: v.color, [`${key}Bold`]: v.bold ?? "" })}
                  />
                </div>
              );
            })}
          </div>
        </fieldset>
      ))}

      <p className="text-[11px] text-muted-foreground">Use {"{page}"}, {"{pages}"} and {"{filename}"} in any text.</p>
    </div>
  );
}
