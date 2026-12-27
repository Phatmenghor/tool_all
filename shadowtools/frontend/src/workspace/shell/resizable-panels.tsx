"use client";

/* Two panes with a draggable divider. Mouse, touch and keyboard (arrows, Home, End, Enter resets). Own build: no extra dependency. */
import { PanelsLeftRight, PanelsTopBottom } from "lucide-react";
import { useId, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import { AppButton, AppIconButton, AppPopover, AppPopoverContent, AppPopoverTrigger } from "@/components/custom";
import { useOptionalI18n } from "@/context/i18n-provider";
import { cn } from "@/lib/utils";
import { MAX_SPLIT, MIN_SPLIT } from "../state/workspace-slice";

interface Props {
  first: ReactNode;
  second: ReactNode;
  /** Percent of the container the first pane takes. */
  split: number;
  onSplit: (percent: number) => void;
  /** true = first above second. */
  stacked: boolean;
  label: string;
  className?: string;
}

const STEP = 2;
const BIG_STEP = 10;
const DIVIDER_SIZE = 24;

/** Two panels split by a draggable divider. */
export function ResizablePanels({ first, second, split, onSplit, stacked, label, className }: Props) {
  const { t, locale } = useOptionalI18n();
  const paneId = useId();
  const [presetsOpen, setPresetsOpen] = useState(false);
  const presetLabel = t("studio.resizePresets");
  const PresetIcon = stacked ? PanelsTopBottom : PanelsLeftRight;
  const box = useRef<HTMLDivElement>(null);
  const drag = useRef<{ position: number; split: number } | null>(null);
  const clamp = (n: number) => Math.min(MAX_SPLIT, Math.max(MIN_SPLIT, n));

  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (!e.isPrimary || e.button !== 0) return;
    e.preventDefault();
    e.currentTarget.focus();
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { position: stacked ? e.clientY : e.clientX, split };
  };

  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (!drag.current || !e.currentTarget.hasPointerCapture(e.pointerId) || !box.current) return;
    const rect = box.current.getBoundingClientRect();
    const available = (stacked ? rect.height : rect.width) - DIVIDER_SIZE;
    if (available <= 0) return;
    const position = stacked ? e.clientY : e.clientX;
    onSplit(clamp(drag.current.split + ((position - drag.current.position) / available) * 100));
  };

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const dec = stacked ? "ArrowUp" : "ArrowLeft";
    const inc = stacked ? "ArrowDown" : "ArrowRight";
    const step = e.shiftKey ? BIG_STEP : STEP;
    if (e.key === dec) onSplit(clamp(split - step));
    else if (e.key === inc) onSplit(clamp(split + step));
    else if (e.key === "Home") onSplit(MIN_SPLIT);
    else if (e.key === "End") onSplit(MAX_SPLIT);
    else if (e.key === "Enter") onSplit(50);
    else return;
    e.preventDefault();
  };

  return (
    <div
      ref={box}
      className={cn("flex min-h-0 min-w-0 flex-1", stacked ? "flex-col" : "flex-row", className)}
      data-testid="resizable-panels"
    >
      <div
        id={paneId}
        className="relative min-h-0 min-w-0 overflow-hidden"
        style={{ flexBasis: `calc(${split}% - ${(DIVIDER_SIZE * split) / 100}px)`, flexGrow: 0, flexShrink: 0 }}
      >
        {first}
      </div>
      <div className={cn("relative z-[2] shrink-0", stacked ? "h-6" : "w-6")}>
        <div
          role="separator"
          tabIndex={0}
          aria-label={label}
          aria-controls={paneId}
          aria-orientation={stacked ? "horizontal" : "vertical"}
          aria-valuemin={MIN_SPLIT}
          aria-valuemax={MAX_SPLIT}
          aria-valuenow={Math.round(split)}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onLostPointerCapture={() => {
            drag.current = null;
          }}
          onDoubleClick={() => onSplit(50)}
          onKeyDown={onKeyDown}
          data-testid="panel-divider"
          className={cn(
            "group absolute inset-0 touch-none outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
            stacked ? "cursor-row-resize" : "cursor-col-resize",
          )}
        >
          <span
            aria-hidden="true"
            className={cn(
              "pointer-events-none absolute bg-border group-hover:bg-primary group-focus-visible:bg-primary",
              stacked ? "inset-x-0 top-1/2 h-px" : "inset-y-0 left-1/2 w-px",
            )}
          />
          <span
            aria-hidden="true"
            className={cn(
              "absolute rounded-full bg-muted-foreground/40 group-hover:bg-primary",
              stacked
                ? "left-1/2 top-1/2 h-0.5 w-8 -translate-x-1/2 -translate-y-1/2"
                : "left-1/2 top-1/2 h-8 w-0.5 -translate-x-1/2 -translate-y-1/2",
            )}
          />
        </div>
        <AppPopover open={presetsOpen} onOpenChange={setPresetsOpen}>
          <AppPopoverTrigger asChild>
            <AppIconButton
              bare
              label={presetLabel}
              title={presetLabel}
              className={cn(
                "absolute z-[1] grid size-6 place-items-center rounded bg-muted text-muted-foreground hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring",
                stacked ? "right-1 top-1/2 -translate-y-1/2" : "bottom-1 left-1/2 -translate-x-1/2",
              )}
            >
              <PresetIcon className="size-3.5" aria-hidden="true" />
            </AppIconButton>
          </AppPopoverTrigger>
          <AppPopoverContent aria-label={presetLabel} className="z-[10000] flex w-auto max-w-[90vw] flex-wrap gap-1 p-2">
            {[MIN_SPLIT, 50, MAX_SPLIT].map((percent) => (
              <AppButton
                key={percent}
                type="button"
                size="sm"
                variant="ghost"
                aria-pressed={split === percent}
                onClick={() => {
                  onSplit(percent);
                  setPresetsOpen(false);
                }}
              >
                {t("studio.resizePreset", { percent: percent.toLocaleString(locale === "kh" ? "km-KH" : "en-US") })}
              </AppButton>
            ))}
          </AppPopoverContent>
        </AppPopover>
      </div>
      <div className="relative min-h-0 min-w-0 flex-1 overflow-hidden">{second}</div>
    </div>
  );
}
