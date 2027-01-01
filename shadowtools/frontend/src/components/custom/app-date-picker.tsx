/* AppDatePicker: custom date picker (no native <input type="date">).
 * Value is a plain "YYYY-MM-DD" string (no timezone shifts). Day, month and year views, Today and Clear actions. */
"use client";

import { useOptionalI18n } from "@/context/i18n-provider";
import { useEffect, useMemo, useState } from "react";
import { CalendarDays, ChevronLeft, ChevronRight, X } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";

const pad = (n: number) => String(n).padStart(2, "0");
const toKey = (y: number, m: number, d: number) => `${y}-${pad(m + 1)}-${pad(d)}`;
function parse(v?: string | null): { y: number; m: number; d: number } | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v ?? "");
  return match ? { y: +match[1], m: +match[2] - 1, d: +match[3] } : null;
}
const daysIn = (y: number, m: number) => new Date(y, m + 1, 0).getDate();

export interface AppDatePickerProps {
  value?: string | null;
  onChange: (value: string) => void;
  placeholder?: string;
  /** Inclusive bounds as YYYY-MM-DD. */
  min?: string;
  max?: string;
  disabled?: boolean;
  clearable?: boolean;
  invalid?: boolean;
  id?: string;
  className?: string;
}

type View = "days" | "months" | "years";

export function AppDatePicker({
  value,
  onChange,
  placeholder,
  min,
  max,
  disabled,
  clearable = true,
  invalid,
  id,
  className,
}: AppDatePickerProps) {
  const { t } = useOptionalI18n();
  const months = t("sharedUi.months").split(",");
  const weekdays = t("sharedUi.weekdays").split(",");
  const selected = parse(value);
  const today = new Date();
  const [open, setOpen] = useState(false);
  const [view, setView] = useState<View>("days");
  const [cursor, setCursor] = useState({ y: selected?.y ?? today.getFullYear(), m: selected?.m ?? today.getMonth() });
  const [yearPage, setYearPage] = useState(Math.floor((selected?.y ?? today.getFullYear()) / 12) * 12);

  useEffect(() => {
    if (open) {
      const s = parse(value);
      // eslint-disable-next-line react-hooks/set-state-in-effect -- intentional reset/sync when the inputs change (deriving it would change timing)
      setCursor({ y: s?.y ?? today.getFullYear(), m: s?.m ?? today.getMonth() });
      setYearPage(Math.floor((s?.y ?? today.getFullYear()) / 12) * 12);
      setView("days");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the calendar jumps to the value only when the picker opens
  }, [open]);

  const isDisabledDay = (key: string) => (!!min && key < min) || (!!max && key > max);

  const cells = useMemo(() => {
    const first = new Date(cursor.y, cursor.m, 1).getDay();
    const total = daysIn(cursor.y, cursor.m);
    const out: (number | null)[] = Array(first).fill(null);
    for (let d = 1; d <= total; d++) out.push(d);
    while (out.length % 7) out.push(null);
    return out;
  }, [cursor]);

  const label = selected
    ? new Date(selected.y, selected.m, selected.d).toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" })
    : null;
  const todayKey = toKey(today.getFullYear(), today.getMonth(), today.getDate());

  const shiftMonth = (delta: number) => {
    const d = new Date(cursor.y, cursor.m + delta, 1);
    setCursor({ y: d.getFullYear(), m: d.getMonth() });
  };

  const pick = (key: string) => {
    onChange(key);
    setOpen(false);
  };

  const navBtn =
    "flex h-[var(--control-sm)] w-[var(--control-sm)] coarse:min-h-[var(--touch-target)] coarse:min-w-[var(--touch-target)] items-center justify-center rounded-full text-muted-foreground transition hover:bg-muted hover:text-foreground";

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          id={id}
          disabled={disabled}
          aria-label={label ? `Date: ${label}` : placeholder}
          className={cn(
            "flex h-[var(--control-md)] w-full items-center gap-3 rounded-xl border bg-card px-3 text-left text-sm transition-colors coarse:min-h-[var(--touch-target)]",
            "hover:bg-muted disabled:cursor-not-allowed disabled:opacity-50",
            invalid ? "border-destructive" : "border-input",
            className,
          )}
        >
          <span className={cn("flex-1 truncate", !label && "text-muted-foreground")}>
            {label ?? placeholder ?? t("sharedUi.selectDate")}
          </span>
          <span className="icon-tile flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <CalendarDays className="h-4 w-4" aria-hidden="true" />
          </span>
        </button>
      </PopoverTrigger>

      <PopoverContent align="start" className="w-[19.5rem] max-w-[calc(100vw-1rem)] rounded-2xl p-3 shadow-lg coarse:p-2">
        {/* header */}
        <div className="mb-2 flex items-center justify-between">
          <button
            type="button"
            aria-label={t("sharedUi.previous")}
            className={navBtn}
            onClick={() =>
              view === "days" ? shiftMonth(-1) : view === "years" ? setYearPage((p) => p - 12) : setCursor((c) => ({ ...c, y: c.y - 1 }))
            }
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <button
            type="button"
            className="h-[var(--control-sm)] rounded-full px-3 text-sm font-medium hover:bg-muted coarse:min-h-[var(--touch-target)]"
            onClick={() => setView(view === "days" ? "months" : view === "months" ? "years" : "days")}
          >
            {view === "days" && `${months[cursor.m]} ${cursor.y}`}
            {view === "months" && cursor.y}
            {view === "years" && `${yearPage} – ${yearPage + 11}`}
          </button>
          <button
            type="button"
            aria-label={t("sharedUi.next")}
            className={navBtn}
            onClick={() =>
              view === "days" ? shiftMonth(1) : view === "years" ? setYearPage((p) => p + 12) : setCursor((c) => ({ ...c, y: c.y + 1 }))
            }
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>

        {view === "days" && (
          <div className="coarse:overflow-x-auto">
            <div className="grid grid-cols-7 text-center text-xs font-medium text-muted-foreground coarse:min-w-[calc(7*var(--touch-target))]">
              {weekdays.map((d) => (
                <span key={d} className="py-1">
                  {d}
                </span>
              ))}
            </div>
            <div className="grid grid-cols-7 gap-y-0.5 coarse:min-w-[calc(7*var(--touch-target))]">
              {cells.map((d, i) => {
                if (d === null) return <span key={i} />;
                const key = toKey(cursor.y, cursor.m, d);
                const isSel = value === key;
                const off = isDisabledDay(key);
                return (
                  <button
                    key={i}
                    type="button"
                    disabled={off}
                    onClick={() => pick(key)}
                    aria-pressed={isSel}
                    className={cn(
                      "mx-auto flex h-[var(--control-sm)] w-[var(--control-sm)] items-center justify-center rounded-full text-sm transition coarse:min-h-[var(--touch-target)] coarse:min-w-[var(--touch-target)]",
                      isSel ? "bg-primary font-medium text-primary-foreground" : "hover:bg-muted",
                      !isSel && key === todayKey && "font-medium text-primary ring-1 ring-primary",
                      off && "cursor-not-allowed opacity-30 hover:bg-transparent",
                    )}
                  >
                    {d}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {view === "months" && (
          <div className="grid grid-cols-3 gap-2 py-1">
            {months.map((m, i) => (
              <button
                key={m}
                type="button"
                onClick={() => {
                  setCursor((c) => ({ ...c, m: i }));
                  setView("days");
                }}
                className={cn(
                  "h-[var(--control-md)] rounded-lg text-sm transition hover:bg-muted coarse:min-h-[var(--touch-target)]",
                  cursor.m === i && "bg-primary/10 font-medium text-primary",
                )}
              >
                {/[\u1780-\u17ff]/.test(m) ? m : m.slice(0, 3)}
              </button>
            ))}
          </div>
        )}

        {view === "years" && (
          <div className="grid grid-cols-3 gap-2 py-1">
            {Array.from({ length: 12 }, (_, i) => yearPage + i).map((y) => (
              <button
                key={y}
                type="button"
                onClick={() => {
                  setCursor((c) => ({ ...c, y }));
                  setView("months");
                }}
                className={cn(
                  "h-[var(--control-md)] rounded-lg text-sm transition hover:bg-muted coarse:min-h-[var(--touch-target)]",
                  cursor.y === y && "bg-primary/10 font-medium text-primary",
                )}
              >
                {y}
              </button>
            ))}
          </div>
        )}

        {/* footer */}
        <div className="mt-2 flex items-center justify-between border-t border-border pt-2">
          <button
            type="button"
            className="h-[var(--control-sm)] rounded-full px-3 text-sm font-medium text-primary hover:bg-primary/10 coarse:min-h-[var(--touch-target)]"
            onClick={() => !isDisabledDay(todayKey) && pick(todayKey)}
          >
            {t("sharedUi.today")}
          </button>
          {clearable && value ? (
            <button
              type="button"
              className="flex h-[var(--control-sm)] items-center gap-1 rounded-full px-3 text-sm text-muted-foreground hover:bg-muted coarse:min-h-[var(--touch-target)]"
              onClick={() => {
                onChange("");
                setOpen(false);
              }}
            >
              <X className="h-3.5 w-3.5" /> {t("sharedUi.clear")}
            </button>
          ) : null}
        </div>
      </PopoverContent>
    </Popover>
  );
}
