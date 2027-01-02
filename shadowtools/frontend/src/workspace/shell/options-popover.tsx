"use client";

/* Options live behind one button. Desktop: a popover. Phone: a bottom sheet. The form is generated from the tool's option schema. */
import { RotateCcw, SlidersHorizontal } from "lucide-react";
import { useId, useMemo, useState, type ReactNode } from "react";
import {
  AppButton,
  AppPopover as Popover,
  AppPopoverContent as PopoverContent,
  AppPopoverTrigger as PopoverTrigger,
  AppSheet as Sheet,
  AppSheetContent as SheetContent,
  AppSheetDescription as SheetDescription,
  AppSheetHeader as SheetHeader,
  AppSheetTitle as SheetTitle,
  AppSheetTrigger as SheetTrigger,
} from "@/components/custom";
import { OptionsForm, isFieldHidden, type OptionValues } from "@/components/tools/options-form";
import { useOptionalI18n } from "@/context/i18n-provider";
import type { OptionField } from "@/features/categories";
import { cn } from "@/lib/utils";
import { useMediaQuery, MOBILE_QUERY } from "../hooks/use-media-query";

interface Props {
  fields: OptionField[];
  summary?: string;
  basicNames: string[];
  values: OptionValues;
  onChange: (v: OptionValues) => void;
  onReset: () => void;
  changedCount: number;
  disabled?: boolean;
  /** Extra content under the form (for example "remember my options"). */
  footer?: ReactNode;
}

/** The option fields with "more options", reset and any extra content: the popover's body, and the column beside the panes. */
export function OptionsPanel({ fields, summary, basicNames, values, onChange, onReset, changedCount, disabled, footer, onDone }: Props & { onDone?: () => void }) {
  const { t } = useOptionalI18n();

  const visible = useMemo(() => fields.filter((f) => !isFieldHidden(f, fields, values)), [fields, values]);
  const basic = visible.filter((f) => basicNames.includes(f.name));
  const more = visible.filter((f) => !basicNames.includes(f.name));
  // Keep the form's own field order inside each group.
  return (
    <div className="space-y-4" data-testid="options-body">
      {summary && <p className="break-words text-xs text-muted-foreground">{summary}</p>}
      <div className="[&>div]:!grid-cols-1">
        <OptionsForm fields={basic.length ? basic : visible} values={values} onChange={onChange} disabled={disabled} hideFieldExamples />
      </div>
      {basic.length > 0 && more.length > 0 && (
        <details className="group rounded-lg border border-border/70 bg-muted/20 px-3 py-2" data-testid="more-options">
          <summary className="cursor-pointer select-none text-sm font-medium text-foreground/80 outline-none focus-visible:ring-2 focus-visible:ring-primary/40">
            {t("studio.moreOptions")} <span className="text-muted-foreground">({more.length})</span>
          </summary>
          <div className="pt-3">
            <div className="[&>div]:!grid-cols-1">
              <OptionsForm fields={more} values={values} onChange={onChange} disabled={disabled} hideFieldExamples />
            </div>
          </div>
        </details>
      )}
      <div className="flex items-center justify-between gap-2 border-t border-border/60 pt-3">
        <AppButton
          type="button"
          variant="ghost"
          size="sm"
          leftIcon={<RotateCcw className="h-4 w-4" />}
          onClick={onReset}
          disabled={changedCount === 0}
          data-testid="options-reset"
        >
          {t("studio.reset")}
        </AppButton>
        {onDone && (
          <AppButton type="button" size="sm" onClick={onDone} data-testid="options-done">
            {t("studio.done")}
          </AppButton>
        )}
      </div>
      {footer}
    </div>
  );
}

/** Popover that holds a tool's option fields. */
export function OptionsPopover(props: Props) {
  const { summary, changedCount } = props;
  const { t } = useOptionalI18n();
  const mobile = useMediaQuery(MOBILE_QUERY);
  const [open, setOpen] = useState(false);
  const titleId = useId();
  const body = <OptionsPanel {...props} onDone={() => setOpen(false)} />;

  const trigger = (
    <AppButton
      type="button"
      variant={open ? "soft" : "outline"}
      size="sm"
      aria-haspopup="dialog"
      data-testid="options-button"
      leftIcon={<SlidersHorizontal className="h-4 w-4" />}
      title={summary ? `${t("studio.options")} · ${summary}` : t("studio.options")}
      className="relative"
    >
      <span className="sr-only">{t("studio.options")}</span>
      {summary && (
        <span aria-hidden="true" className="hidden max-w-40 truncate xl:block">
          {summary}
        </span>
      )}
      {changedCount > 0 && (
        <span
          aria-label={t("studio.optionsCount", { count: changedCount })}
          data-testid="options-badge"
          className="ml-1 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 text-xs font-medium leading-none text-primary-foreground"
        >
          {changedCount}
        </span>
      )}
    </AppButton>
  );

  if (mobile) {
    return (
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetTrigger asChild>{trigger}</SheetTrigger>
        <SheetContent side="bottom" className="max-h-[85dvh] overflow-y-auto">
          <SheetHeader>
            <SheetTitle>{t("studio.options")}</SheetTitle>
            <SheetDescription className="sr-only">{t("studio.optionsHelp")}</SheetDescription>
          </SheetHeader>
          <div className="pt-3">{body}</div>
        </SheetContent>
      </Sheet>
    );
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>{trigger}</PopoverTrigger>
      <PopoverContent
        align="end"
        sideOffset={8}
        collisionPadding={12}
        className={cn("max-h-[min(70dvh,560px)] w-[min(92vw,420px)] overflow-y-auto p-4")}
        aria-labelledby={titleId}
        data-testid="options-popover"
      >
        <h2 id={titleId} className="mb-3 text-sm font-semibold">
          {t("studio.options")}
        </h2>
        {body}
      </PopoverContent>
    </Popover>
  );
}
