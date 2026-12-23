"use client";

/* Small building blocks shared by the text, CSV and security screens. */
import { Check, Copy, Eye, EyeOff, Send } from "lucide-react";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Label } from "@/components/ui/label";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { useOptionalI18n } from "@/context/i18n-provider";
import type { OptionField } from "@/features/catalogs";
import { cn } from "@/lib/utils";
import type { ClientToolOutput } from "@/tools/types";
import { HANDOFF_MAX_CHARS, stashHandoff } from "../../lib/send-to";
import type { LayoutProps } from "../../lib/types";
import { PaneButton } from "../../panels/pane-frame";
import { ResultPane } from "../../panels/result-pane";
import { useTds, type TdsKey } from "./i18n";

export interface ChipSpec {
  /** Key in the result's `meta`. */
  key: string;
  label: TdsKey;
  /** Work the number out from the whole meta instead (for example found minus listed). */
  derive?: (meta: Record<string, unknown>) => number | null;
}

export const numberLocale = (locale: string) => (locale === "kh" ? "km-KH" : "en-US");

/** A row of small figures: the headline numbers of a result. */
export function StatChips({
  chips,
  meta,
  testId = "stat-chips",
}: {
  chips: ChipSpec[];
  meta: Record<string, unknown> | undefined;
  testId?: string;
}) {
  const tds = useTds();
  const { locale } = useOptionalI18n();
  const items = chips
    .map((c) => {
      const v = c.derive ? c.derive(meta ?? {}) : meta?.[c.key];
      return typeof v === "number" ? { label: tds(c.label), value: v, key: c.key } : null;
    })
    .filter((x): x is { label: string; value: number; key: string } => x !== null);
  if (items.length === 0) return null;
  return (
    <ul className="flex shrink-0 flex-wrap gap-x-4 gap-y-1 border-b border-border/60 bg-muted/10 px-3 py-2" data-testid={testId}>
      {items.map((i) => (
        <li key={i.key} className="flex items-baseline gap-1.5 text-xs text-muted-foreground" data-testid={`stat-${i.key}`}>
          <span className="text-base font-semibold tabular-nums text-foreground">{i.value.toLocaleString(numberLocale(locale))}</span>
          {i.label}
        </li>
      ))}
    </ul>
  );
}

/** The normal result pane with a summary row above it. */
export function StatsOutput(props: LayoutProps & { chips: ChipSpec[] }) {
  const { chips, ...rest } = props;
  return (
    <div className="flex h-full min-h-0 flex-col">
      {rest.runner.output && !rest.runner.error ? <StatChips chips={chips} meta={rest.runner.output.meta} /> : null}
      <div className="min-h-0 flex-1">
        <ResultPane {...rest} />
      </div>
    </div>
  );
}

/** One of a field's choices as a button group (for two or three choices that decide what the tool does). */
export function ChoiceToggle({
  field,
  value,
  onChange,
  disabled,
}: {
  field: OptionField;
  value: string;
  onChange: (v: string) => void;
  disabled?: boolean;
}) {
  const { locale } = useOptionalI18n();
  const kh = locale === "kh";
  const label = (kh && field.labelKh?.trim() ? field.labelKh : field.label) || field.name;
  return (
    <div className="space-y-1.5" data-testid={`choice-${field.name}`}>
      <Label className="block text-xs font-medium text-foreground/80">{label}</Label>
      <div role="radiogroup" aria-label={label} className="inline-flex flex-wrap gap-1 rounded-lg bg-muted p-1">
        {(field.options ?? []).map((o) => {
          const on = value === o.value;
          return (
            <button
              key={o.value}
              type="button"
              role="radio"
              aria-checked={on}
              disabled={disabled}
              onClick={() => onChange(o.value)}
              data-testid={`choice-${field.name}-${o.value}`}
              className={cn(
                "h-8 rounded-md px-3 text-xs font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-primary/40 disabled:opacity-50 motion-reduce:transition-none",
                on ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground",
              )}
            >
              {(kh && o.labelKh?.trim() ? o.labelKh : o.label) || o.value}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** A masked text box with a show/hide button. Never autofilled or spell-checked. */
export function SecretInput({
  id,
  label,
  value,
  onChange,
  placeholder,
  disabled,
  testId,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  disabled?: boolean;
  testId?: string;
}) {
  const tds = useTds();
  const [visible, setVisible] = useState(false);
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id} className="block text-xs font-medium text-foreground/80">
        {label}
      </Label>
      <div className="relative">
        <input
          id={id}
          data-testid={testId ?? id}
          type={visible ? "text" : "password"}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          disabled={disabled}
          autoComplete="new-password"
          autoCorrect="off"
          autoCapitalize="off"
          spellCheck={false}
          data-lpignore="true"
          data-1p-ignore="true"
          className="h-10 w-full rounded-lg border border-input bg-background px-3 pr-11 font-mono text-sm outline-none transition-colors placeholder:text-muted-foreground focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/30 disabled:opacity-50 motion-reduce:transition-none"
        />
        <button
          type="button"
          onClick={() => setVisible((v) => !v)}
          aria-label={visible ? tds("hide") : tds("show")}
          aria-pressed={visible}
          title={visible ? tds("hide") : tds("show")}
          data-testid={`${testId ?? id}-toggle`}
          className="absolute right-1 top-1 inline-flex h-8 w-8 items-center justify-center rounded-md text-muted-foreground outline-none hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-primary/40"
        >
          {visible ? <EyeOff className="h-4 w-4" aria-hidden="true" /> : <Eye className="h-4 w-4" aria-hidden="true" />}
        </button>
      </div>
    </div>
  );
}

/** Same pool rule as the entropy calculator, so the small meters agree with the full report. */
export function passwordBits(pw: string): number {
  if (!pw) return 0;
  let pool = 0;
  if (/[a-z]/.test(pw)) pool += 26;
  if (/[A-Z]/.test(pw)) pool += 26;
  if (/[0-9]/.test(pw)) pool += 10;
  if (/[\x20-\x2f\x3a-\x40\x5b-\x60\x7b-\x7e]/.test(pw)) pool += 32;
  pool += new Set([...pw].filter((c) => c.charCodeAt(0) > 127)).size;
  return pool < 2 ? 0 : [...pw].length * Math.log2(pool);
}

export type Strength = "none" | "veryWeak" | "weak" | "fair" | "strong" | "veryStrong";

export function strengthOf(bits: number): Strength {
  if (bits <= 0) return "none";
  if (bits < 28) return "veryWeak";
  if (bits < 36) return "weak";
  if (bits < 60) return "fair";
  if (bits < 80) return "strong";
  return "veryStrong";
}

const STRENGTH_LEVEL: Record<Strength, number> = { none: 0, veryWeak: 1, weak: 2, fair: 3, strong: 4, veryStrong: 5 };
const STRENGTH_COLOR: Record<Strength, string> = {
  none: "bg-muted",
  veryWeak: "bg-red-500",
  weak: "bg-orange-500",
  fair: "bg-amber-500",
  strong: "bg-lime-600",
  veryStrong: "bg-emerald-600",
};
const STRENGTH_KEY: Record<Strength, TdsKey> = {
  none: "strengthNone",
  veryWeak: "strengthVeryWeak",
  weak: "strengthWeak",
  fair: "strengthFair",
  strong: "strengthStrong",
  veryStrong: "strengthVeryStrong",
};

/** Five segments that fill as the password gets stronger. */
export function StrengthMeter({
  strength,
  bits,
  testId = "strength-meter",
  large,
}: {
  strength: Strength;
  bits?: number;
  testId?: string;
  large?: boolean;
}) {
  const tds = useTds();
  const { locale } = useOptionalI18n();
  const level = STRENGTH_LEVEL[strength];
  return (
    <div className="space-y-1.5" data-testid={testId} data-strength={strength}>
      <div className="flex gap-1" role="img" aria-label={`${tds(STRENGTH_KEY[strength])}`}>
        {[1, 2, 3, 4, 5].map((i) => (
          <span
            key={i}
            className={cn(
              "rounded-full transition-colors motion-reduce:transition-none",
              large ? "h-2.5" : "h-1.5",
              "flex-1",
              i <= level ? STRENGTH_COLOR[strength] : "bg-muted",
            )}
          />
        ))}
      </div>
      <p className="flex items-baseline justify-between gap-2 text-xs">
        <span className="font-medium">{tds(STRENGTH_KEY[strength])}</span>
        {bits !== undefined && bits > 0 && (
          <span className="tabular-nums text-muted-foreground">
            {bits.toLocaleString(numberLocale(locale), { maximumFractionDigits: 1 })} {tds("bitsOfEntropy")}
          </span>
        )}
      </p>
    </div>
  );
}

/** Copy button for a pane header. */
export function CopyButton({ text, testId = "tds-copy", label }: { text: string; testId?: string; label?: string }) {
  const { t } = useOptionalI18n();
  const [done, setDone] = useState(false);
  return (
    <PaneButton
      icon={done ? <Check /> : <Copy />}
      testId={testId}
      disabled={!text}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          setDone(true);
          window.setTimeout(() => setDone(false), 1500);
        } catch {
          /* clipboard blocked */
        }
      }}
    >
      {done ? t("workspace.copied") : (label ?? t("workspace.copy"))}
    </PaneButton>
  );
}

export interface SendChoice {
  slug: string;
  label: string;
}

/** A "Send to" menu with this screen's own targets (the shared menu only knows json and plain text). */
export function SendToMenu({ text, targets }: { text: string; targets: SendChoice[] }) {
  const tds = useTds();
  const { t } = useOptionalI18n();
  const router = useRouter();
  if (!text || targets.length === 0) return null;
  const tooBig = text.length > HANDOFF_MAX_CHARS;
  const go = (slug: string) => {
    if (!stashHandoff(slug, text)) {
      toast.error(t("studio.sendTooBig"));
      return;
    }
    router.push(`/${slug}`);
  };
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <PaneButton icon={<Send />} disabled={tooBig} title={tooBig ? t("studio.sendTooBig") : undefined} testId="tds-send">
          {tds("sendTo")}
        </PaneButton>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-52">
        <DropdownMenuLabel className="text-xs text-muted-foreground">{tds("sendTo")}</DropdownMenuLabel>
        {targets.map((x) => (
          <DropdownMenuItem key={x.slug} onSelect={() => go(x.slug)} data-testid={`send-${x.slug}`}>
            {x.label}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export type { ClientToolOutput };
