"use client";

/** Options form component (tools area). */
import { HeaderSelect } from "./header-presets";
import { useState } from "react";
import { z } from "zod";
import {
  AppAlert,
  AppButton,
  AppCheckboxField,
  AppColorInput,
  AppInput,
  AppSelect,
  AppSwitch,
  AppTextarea,
  AppTimezoneSelect,
} from "@/components/custom";
import { AppLabel } from "@/components/custom/app-label";
import { useOptionalI18n } from "@/context/i18n-provider";
import { OptionField } from "@/features/categories";
import { OptionAssist, useOptionInput } from "./option-assist";
import { OptionMultiSelect } from "./option-multi-select";
import { assistKind } from "@/lib/option-assist";
import { fillDefaults, numberPlaceholder } from "@/lib/option-defaults";
import { fallbackPlaceholder, helpTopic } from "@/lib/option-help";
import { cn } from "@/lib/utils";

export type OptionValues = Record<string, string | number | boolean | undefined>;

/** Starting values: number fields start empty (their placeholder shows the default), everything else gets its default. */
export function defaultsFor(fields: OptionField[]): OptionValues {
  const v: OptionValues = {};
  for (const f of fields) if (f.default !== undefined && f.type !== "number") v[f.name] = f.default;
  return v;
}

/** Values as the tool should use them: every empty field is replaced by its default. */
export function withDefaults(fields: OptionField[], values: OptionValues): OptionValues {
  const defaults: OptionValues = {};
  for (const f of fields) if (f.default !== undefined) defaults[f.name] = f.default;
  return fillDefaults(values, defaults);
}

function effectiveValue(fields: OptionField[], values: OptionValues, name: string): unknown {
  const f = fields.find((x) => x.name === name);
  if (!f) return undefined;
  const raw = values[name];
  return raw === undefined || raw === "" ? f.default : raw;
}

/** Hides fields that have no effect under the current options (e.g. solid background colour when transparent is enabled). */
export function isFieldHidden(f: OptionField, fields: OptionField[], values: OptionValues): boolean {
  // a size in MB is only asked for when the preset is "custom size" / "exact size"
  if (f.name === "target_mb") {
    const own = fields.find((x) => x.name === "preset")?.options?.find((o) => o.value === "custom" || o.value === "target")?.value;
    if (own) return String(effectiveValue(fields, values, "preset") ?? "") !== own;
  }
  if (f.name === "gain_db" && fields.some((x) => x.name === "mode")) {
    return String(effectiveValue(fields, values, "mode") ?? "") !== "gain";
  }
  // lossless formats have no quality to choose
  if (f.name === "bitrate" && fields.some((x) => x.name === "to")) {
    return ["wav", "flac"].includes(String(effectiveValue(fields, values, "to") ?? ""));
  }
  if (f.name === "background" && fields.some((x) => x.name === "transparent" && x.type === "boolean")) {
    return effectiveValue(fields, values, "transparent") === true;
  }
  if (f.name === "border_color" && fields.some((x) => x.name === "border_width")) {
    return Number(effectiveValue(fields, values, "border_width") ?? 0) <= 0;
  }
  if (f.name === "quality") {
    if (fields.some((x) => x.name === "lossless" && x.type === "boolean") && effectiveValue(fields, values, "lossless") === true) {
      return true;
    }
    if (fields.some((x) => x.name === "format") && String(effectiveValue(fields, values, "format") ?? "").toLowerCase() === "png") {
      return true;
    }
  }
  if ((f.name === "width" || f.name === "height" || f.name === "keep_aspect") && fields.some((x) => x.name === "mode")) {
    return String(effectiveValue(fields, values, "mode") ?? "") === "percent";
  }
  if (f.name === "percent" && fields.some((x) => x.name === "mode")) {
    return String(effectiveValue(fields, values, "mode") ?? "") === "pixels";
  }
  if (f.name === "size" && fields.some((x) => x.name === "all_sizes" && x.type === "boolean")) {
    return effectiveValue(fields, values, "all_sizes") === true;
  }
  if (f.name === "position" && fields.some((x) => x.name === "layout")) {
    return String(effectiveValue(fields, values, "layout") ?? "") === "tile";
  }
  if (f.name === "outline_color" && fields.some((x) => x.name === "outline" && x.type === "boolean")) {
    return effectiveValue(fields, values, "outline") === false;
  }
  if (f.name === "strength" && fields.some((x) => x.name === "style")) {
    return String(effectiveValue(fields, values, "style") ?? "") === "black";
  }
  if (f.name === "radius" && fields.some((x) => x.name === "shape")) {
    return String(effectiveValue(fields, values, "shape") ?? "") === "circle";
  }
  // only where the version choices are written "v1", "v3"…; the name-based UUID tools use "3" / "5" and always need the name
  if (
    (f.name === "namespace" || f.name === "name") &&
    fields.some((x) => x.name === "version" && x.options?.some((o) => o.value.startsWith("v")))
  ) {
    const ver = String(effectiveValue(fields, values, "version") ?? "");
    return ver !== "v3" && ver !== "v5";
  }
  if (f.name === "charset" && fields.some((x) => x.name === "output")) {
    return String(effectiveValue(fields, values, "output") ?? "") === "hex";
  }
  if (f.name === "uppercase" && fields.some((x) => x.name === "encoding")) {
    return String(effectiveValue(fields, values, "encoding") ?? "") !== "hex";
  }
  if ((f.name === "paragraphLength" || f.name === "includeHeadings") && fields.some((x) => x.name === "unit")) {
    return String(effectiveValue(fields, values, "unit") ?? "") !== "paragraphs";
  }
  if (fields.some((x) => x.name === "mode" && x.options?.some((o) => o.value === "passphrase"))) {
    const mode = String(effectiveValue(fields, values, "mode") ?? "random");
    if (f.name === "wordCount" || f.name === "separator" || f.name === "capitalize" || f.name === "includeNumber") {
      return mode !== "passphrase";
    }
    if (f.name === "length" || f.name === "noDuplicate") {
      return mode === "passphrase";
    }
    if (
      f.name === "lowercase" ||
      f.name === "uppercase" ||
      f.name === "digits" ||
      f.name === "symbols" ||
      f.name === "excludeAmbiguous" ||
      f.name === "excludeChars" ||
      f.name === "beginWithLetter"
    ) {
      return mode !== "random";
    }
    if (f.name === "customSymbols") {
      return mode !== "random" || effectiveValue(fields, values, "symbols") === false;
    }
  }
  return false;
}

const HEX_COLOR_RE = /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/;

type Translate = (key: string, vars?: Record<string, string | number>) => string;

/** English message unless a translator is given (the workspace passes one so Khmer users get Khmer messages). */
export interface ValidationI18n {
  t: Translate;
  /** True when the UI is Khmer, so field labels use their Khmer name. */
  kh: boolean;
}

function msg(i18n: ValidationI18n | undefined, key: string, en: string, vars: Record<string, string | number>): string {
  // Outside a language provider `t` echoes the key; the English sentence is better than that.
  for (const full of [`tool.${key}`, `workspace.${key}`]) {
    const text = i18n?.t(full, vars);
    if (text && text !== full) return text;
  }
  return en;
}

function buildFieldSchema(f: OptionField, raw: unknown, i18n?: ValidationI18n): { schema: z.ZodTypeAny; resolved: unknown } {
  const label = (i18n?.kh && f.labelKh) || f.label;
  if (f.type === "boolean") {
    const val = Boolean(raw);
    const schema = f.required
      ? z.boolean().refine((v) => v === true, { message: msg(i18n, "confirmField", `Please confirm: ${label}`, { label }) })
      : z.boolean().optional();
    return { schema, resolved: val };
  }

  const empty = raw === undefined || raw === "" || raw === null;
  if (empty) {
    if (f.required) {
      return {
        schema: z.any().refine(() => false, { message: msg(i18n, "requiredField", `${label} is required`, { label }) }),
        resolved: raw,
      };
    }
    return { schema: z.any().optional(), resolved: raw };
  }

  if (f.type === "number") {
    const num = typeof raw === "boolean" ? Number.NaN : Number(raw);
    const notNum = msg(i18n, "mustBeNumber", `${label} must be a number`, { label });
    let numSchema = z.number({ message: notNum }).finite(notNum);
    // The value the box starts with is always accepted: some defaults sit outside the range and mean "none" (0 minutes).
    if (f.default !== undefined && f.default !== "" && num === Number(f.default)) return { schema: numSchema, resolved: num };
    if (f.min !== undefined)
      numSchema = numSchema.min(f.min, msg(i18n, "mustBeMin", `${label} must be at least ${f.min}`, { label, min: f.min }));
    if (f.max !== undefined)
      numSchema = numSchema.max(f.max, msg(i18n, "mustBeMax", `${label} must be at most ${f.max}`, { label, max: f.max }));
    return { schema: numSchema, resolved: num };
  }

  const str = String(raw);
  if (f.type === "password" && f.min) {
    return {
      schema: z.string().min(f.min, msg(i18n, "minChars", `${label} must be at least ${f.min} characters`, { label, min: f.min })),
      resolved: str,
    };
  }

  if (f.type === "color") {
    return {
      schema: z.string().regex(HEX_COLOR_RE, msg(i18n, "invalidHex", `${label} must be a valid HEX colour (e.g. #ffffff)`, { label })),
      resolved: str.trim(),
    };
  }

  if (f.type === "select" && f.options?.length) {
    const allowed = new Set(f.options.map((o) => o.value));
    return {
      schema: z
        .string()
        .refine((v) => allowed.has(v), { message: msg(i18n, "invalidOption", `${label} has an invalid option`, { label }) }),
      resolved: str,
    };
  }

  return { schema: z.string(), resolved: str };
}

/** Validates all visible fields with Zod and returns a map of fieldName -> first error message. */
export function validateOptionsMap(fields: OptionField[], values: OptionValues, i18n?: ValidationI18n): Record<string, string> {
  const shape: Record<string, z.ZodTypeAny> = {};
  const input: Record<string, unknown> = {};

  for (const f of fields) {
    if (isFieldHidden(f, fields, values)) continue;
    const own = values[f.name];
    // Boxes start filled with their default, so an empty one was cleared by the visitor: answering with the hidden
    // default would look like a result for nothing.
    const cleared = f.required && f.type !== "select" && typeof own === "string" && own.trim() === "";
    const raw = cleared ? "" : own === "" || own === undefined ? f.default : own;
    const { schema, resolved } = buildFieldSchema(f, raw, i18n);
    shape[f.name] = schema;
    input[f.name] = resolved;
  }

  const parsed = z.object(shape).safeParse(input);
  if (parsed.success) return {};

  const errors: Record<string, string> = {};
  for (const issue of parsed.error.issues) {
    const key = issue.path[0] !== undefined ? String(issue.path[0]) : "";
    if (key && !(key in errors)) errors[key] = issue.message;
  }
  return errors;
}

/** Returns a user-facing reason why the options are not valid yet, or null when they are. Mirrors (never replaces) server validation. */
export function validateOptions(fields: OptionField[], values: OptionValues, i18n?: ValidationI18n): string | null {
  const errors = validateOptionsMap(fields, values, i18n);
  for (const f of fields) {
    if (errors[f.name]) return errors[f.name];
  }
  return null;
}

export function serializeOptions(fields: OptionField[], values: OptionValues): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  const filled = withDefaults(fields, values);
  for (const f of fields) {
    if (isFieldHidden(f, fields, filled)) continue;
    const v = filled[f.name];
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
  hideFieldExamples?: boolean;
}

export function OptionsForm({ fields, values, onChange, disabled, hideFieldExamples = false }: Props) {
  const { t, locale } = useOptionalI18n();
  const kh = locale === "kh";
  const L = (kh_: string | undefined, en: string | undefined) => (kh && kh_ && kh_.trim() ? kh_ : en);
  const toolInput = useOptionInput();
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const markTouched = (name: string) => setTouched((prev) => (prev[name] ? prev : { ...prev, [name]: true }));
  const set = (name: string, v: string | number | boolean | undefined) => {
    markTouched(name);
    onChange({ ...values, [name]: v });
  };

  const errorMap = validateOptionsMap(fields, values, { t, kh });
  const visibleFields = fields.filter((f) => !isFieldHidden(f, fields, values));
  const pairedTextareaNames = new Set<string>();
  const pairStarts = new Set<string>();
  for (let i = 0; i < visibleFields.length - 1; i++) {
    if (visibleFields[i].type === "textarea" && visibleFields[i + 1].type === "textarea") {
      pairStarts.add(visibleFields[i].name);
      pairedTextareaNames.add(visibleFields[i].name);
      pairedTextareaNames.add(visibleFields[i + 1].name);
      i++;
    }
  }

  // On/off options become one multi-select instead of a tall list of boxes
  const toggleFields = visibleFields.filter((f) => f.type === "boolean" && !f.required);
  const useMulti = toggleFields.length >= 2;
  const toggleSet = new Set(useMulti ? toggleFields.map((f) => f.name) : []);
  const firstToggle = useMulti ? toggleFields[0].name : "";

  const longFields = new Set([
    "pattern",
    "image",
    "containerImage",
    "container_image",
    "command",
    "profile",
    "exclude",
    "excludeChars",
    "timestamp",
    "currentTime",
    "current_time",
  ]);
  const fullWidth = new Set<string>();
  let pending: string | undefined;
  for (const field of visibleFields) {
    if (toggleSet.has(field.name) && field.name !== firstToggle) continue;
    // Two text boxes sit side by side; a small control before them must not take one as its row partner.
    if (pairStarts.has(field.name) && pending) {
      fullWidth.add(pending);
      pending = undefined;
    }
    const wide =
      field.name === firstToggle || longFields.has(field.name) || (field.type === "textarea" && !pairedTextareaNames.has(field.name));
    if (wide) {
      fullWidth.add(field.name);
      if (pending) fullWidth.add(pending);
      pending = undefined;
    } else {
      pending = pending ? undefined : field.name;
    }
  }
  if (pending) fullWidth.add(pending);

  return (
    <div className="grid min-w-0 grid-cols-1 gap-x-4 gap-y-4 [@container(min-width:480px)]:grid-cols-2">
      {visibleFields.map((f) => {
        if (toggleSet.has(f.name)) {
          return f.name === firstToggle ? (
            <OptionMultiSelect
              key="__toggles"
              fields={toggleFields}
              values={values}
              disabled={disabled}
              onToggle={markTouched}
              onChange={onChange}
            />
          ) : null;
        }
        const id = `opt-${f.name}`;
        const label = L(f.labelKh, f.label) ?? f.label;
        const ownPlaceholder = L(f.placeholderKh, f.placeholder);
        const help = L(f.helpKh, f.help);
        const example = L(f.exampleKh, f.example);
        const placeholder = fallbackPlaceholder(
          {
            label,
            placeholder: ownPlaceholder,
            example,
            defaultValue: f.default,
            secret: f.type === "password",
            help: toolInput && helpTopic(toolInput.slug, f.name),
            kind: toolInput && assistKind(toolInput.slug, f.name, values),
          },
          (value) => t("optionAssist.eg", { value }),
        );
        const err = errorMap[f.name];
        const hasValue = values[f.name] !== undefined && values[f.name] !== "";
        const showErr = Boolean(err) && (touched[f.name] || hasValue);
        const describedBy = [help ? `${id}-help` : null, showErr ? `${id}-error` : null].filter(Boolean).join(" ") || undefined;

        return (
          <div
            key={f.name}
            data-testid={`opt-field-${f.name}`}
            className={cn("flex min-w-0 flex-col gap-2", fullWidth.has(f.name) && "[@container(min-width:480px)]:col-span-2")}
          >
            {f.type === "boolean" ? (
              <>
                {f.required ? (
                  <AppCheckboxField
                    id={id}
                    label={label}
                    required
                    checked={values[f.name] === true}
                    onChange={(c) => set(f.name, c)}
                    disabled={disabled}
                  />
                ) : (
                  <div className="flex min-h-[var(--control-md)] items-center justify-between gap-2">
                    <AppLabel htmlFor={id} className="break-words text-xs font-medium">
                      {label}
                    </AppLabel>
                    <AppSwitch
                      id={id}
                      checked={(values[f.name] ?? f.default) === true}
                      onCheckedChange={(checked) => set(f.name, checked)}
                      disabled={disabled}
                      aria-describedby={describedBy}
                      className="focus-visible:ring-2 focus-visible:ring-ring coarse:min-h-[var(--touch-target)] coarse:min-w-[var(--touch-target)]"
                    />
                  </div>
                )}
                {help && (
                  <p id={`${id}-help`} className="text-xs text-muted-foreground">
                    {help}
                  </p>
                )}
                {showErr && (
                  <AppAlert look="compact" id={`${id}-error`} data-testid={`opt-error-${f.name}`}>
                    {err}
                  </AppAlert>
                )}
              </>
            ) : (
              <>
                <div className="flex flex-1 items-end justify-between gap-2">
                  <AppLabel htmlFor={id} className="block text-xs font-medium text-foreground/80">
                    {label}
                    {f.required && <span className="text-destructive"> *</span>}
                  </AppLabel>
                  {!hideFieldExamples &&
                    example !== undefined &&
                    (f.type === "textarea" || f.type === "text" || f.type === "password") &&
                    !disabled && (
                      <AppButton type="button" variant="link" size="sm" onClick={() => set(f.name, example)} className="h-auto p-0 text-xs">
                        {t("workspace.tryExample")}
                      </AppButton>
                    )}
                </div>
                {f.type === "timezone" || f.type === "utcOffset" ? (
                  <AppTimezoneSelect
                    id={id}
                    mode={f.type === "utcOffset" ? "offset" : "iana"}
                    value={String(values[f.name] ?? f.default ?? "UTC")}
                    onChange={(v) => set(f.name, v)}
                    placeholder={placeholder}
                    disabled={disabled}
                    aria-label={label}
                    aria-invalid={showErr || undefined}
                    aria-describedby={describedBy}
                  />
                ) : f.type === "select" ? (
                  <AppSelect
                    id={id}
                    value={String(values[f.name] ?? "")}
                    onValueChange={(v) => set(f.name, v)}
                    disabled={disabled}
                    options={(f.options ?? []).map((o) => ({ value: o.value, label: L(o.labelKh, o.label) ?? o.label }))}
                    aria-invalid={showErr || undefined}
                    aria-describedby={describedBy}
                    className={cn("w-full max-w-none", showErr && "border-destructive focus:ring-destructive/30")}
                  />
                ) : f.type === "textarea" ? (
                  <>
                    {f.name === "headers" && (
                      <HeaderSelect value={String(values[f.name] ?? "")} onChange={(v) => set(f.name, v)} disabled={disabled} />
                    )}
                    <AppTextarea
                      id={id}
                      rows={f.rows ?? 8}
                      placeholder={placeholder ?? t("common.enter", { label: label.toLowerCase() })}
                      value={String(values[f.name] ?? "")}
                      onChange={(e) => set(f.name, e.target.value)}
                      onBlur={() => markTouched(f.name)}
                      disabled={disabled}
                      spellCheck={false}
                      autoCapitalize="off"
                      autoCorrect="off"
                      aria-invalid={showErr || undefined}
                      aria-describedby={describedBy}
                      className="max-h-[480px] min-h-[140px] font-mono text-sm leading-relaxed"
                    />
                  </>
                ) : f.type === "color" ? (
                  <AppColorInput
                    id={id}
                    value={String(values[f.name] ?? "#000000")}
                    onChange={(hex) => set(f.name, hex)}
                    disabled={disabled}
                    aria-label={label}
                    aria-describedby={describedBy}
                  />
                ) : (
                  <AppInput
                    id={id}
                    type={f.type === "number" ? "number" : f.type === "password" ? "password" : "text"}
                    step={f.type === "number" ? "any" : undefined}
                    placeholder={
                      f.type === "number"
                        ? numberPlaceholder(
                            f.default,
                            placeholder ?? t("common.enter", { label: label.toLowerCase() }),
                            t("workspace.defaultValue"),
                          )
                        : (placeholder ?? t("common.enter", { label: label.toLowerCase() }))
                    }
                    spellCheck={f.type === "password" || f.name !== "input" ? false : undefined}
                    value={String(values[f.name] ?? "")}
                    autoComplete={f.type === "password" ? "off" : undefined}
                    onChange={(e) => set(f.name, e.target.value)}
                    onBlur={() => markTouched(f.name)}
                    disabled={disabled}
                    aria-invalid={showErr || undefined}
                    aria-describedby={describedBy}
                    className={cn(showErr && "border-destructive focus-visible:ring-destructive/30")}
                  />
                )}
                {help && (
                  <p id={`${id}-help`} className="text-xs text-muted-foreground">
                    {help}
                  </p>
                )}
                {showErr && (
                  <AppAlert look="compact" id={`${id}-error`} data-testid={`opt-error-${f.name}`}>
                    {err}
                  </AppAlert>
                )}
                <OptionAssist
                  name={f.name}
                  label={label}
                  values={values}
                  value={String(values[f.name] ?? "")}
                  onPick={(v) => set(f.name, v)}
                  disabled={disabled}
                />
              </>
            )}
          </div>
        );
      })}
    </div>
  );
}
