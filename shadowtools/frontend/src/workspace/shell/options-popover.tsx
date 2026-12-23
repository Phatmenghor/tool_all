"use client";

/* Options live behind one button. Desktop: a popover. Phone: a bottom sheet. The form is generated from the tool's option schema. */
import { RotateCcw, SlidersHorizontal } from "lucide-react";
import { useMemo, useState, type ReactNode } from "react";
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
} from "@/components/custom";
import { OptionsForm, isFieldHidden, type OptionValues } from "@/components/tools/options-form";
import { useOptionalI18n } from "@/context/i18n-provider";
import type { OptionField } from "@/features/categories";
import { cn } from "@/lib/utils";
import { useMediaQuery, MOBILE_QUERY } from "../hooks/use-media-query";

interface Props {
  fields: OptionField[];
  basicNames: string[];
  values: OptionValues;
  onChange: (v: OptionValues) => void;
  onReset: () => void;
  changedCount: number;
  disabled?: boolean;
  /** Extra content under the form (for example "remember my options"). */
  footer?: ReactNode;
}

/** Popover that holds a tool's option fields. */
export function OptionsPopover({ fields, basicNames, values, onChange, onReset, changedCount, disabled, footer }: Props) {
  const { t } = useOptionalI18n();
  const mobile = useMediaQuery(MOBILE_QUERY);
  const [open, setOpen] = useState(false);

  const visible = useMemo(() => fields.filter((f) => !isFieldHidden(f, fields, values)), [fields, values]);
  const basic = visible.filter((f) => basicNames.includes(f.name));
  const more = visible.filter((f) => !basicNames.includes(f.name));
  // Keep the form's own field order inside each group.
  const body = (
    <div className="space-y-4" data-testid="options-body">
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
          leftIcon={<RotateCcw className="h-3.5 w-3.5" />}
          onClick={onReset}
          disabled={changedCount === 0}
          data-testid="options-reset"
        >
          {t("studio.reset")}
        </AppButton>
        <AppButton type="button" size="sm" onClick={() => setOpen(false)} data-testid="options-done">
          {t("studio.done")}
        </AppButton>
      </div>
      {footer}
    </div>
  );

  const trigger = (
    <AppButton
      type="button"
      variant={open ? "soft" : "ghost"}
      size="sm"
      aria-expanded={open}
      aria-haspopup="dialog"
      data-testid="options-button"
      leftIcon={<SlidersHorizontal className="h-3.5 w-3.5" />}
      onClick={mobile ? () => setOpen(true) : undefined}
      className="relative"
    >
      {t("studio.options")}
      {changedCount > 0 && (
        <span
          aria-label={t("studio.optionsCount", { count: changedCount })}
          data-testid="options-badge"
          className="ml-1 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-semibold leading-none text-primary-foreground"
        >
          {changedCount}
        </span>
      )}
    </AppButton>
  );

  if (mobile) {
    return (
      <>
        {trigger}
        <Sheet open={open} onOpenChange={setOpen}>
          <SheetContent side="bottom" className="max-h-[85dvh] overflow-y-auto rounded-t-2xl">
            <SheetHeader>
              <SheetTitle>{t("studio.options")}</SheetTitle>
              <SheetDescription className="sr-only">{t("studio.optionsHelp")}</SheetDescription>
            </SheetHeader>
            <div className="pt-3">{body}</div>
          </SheetContent>
        </Sheet>
      </>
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
        data-testid="options-popover"
      >
        {body}
      </PopoverContent>
    </Popover>
  );
}
