"use client";

/* The settings side of the studio: live-preview controls, the tool's own option form, and the Run / progress area. */
import { AlertTriangle, FlipHorizontal2, FlipVertical2, RotateCcw, RotateCw, Sparkles, X } from "lucide-react";
import { useMemo } from "react";
import { AppButton, AppToggleButton, AppSlider } from "@/components/custom";
import { ActivityProgress } from "@/components/tools/activity-progress";
import { OptionsForm, withDefaults, type OptionValues } from "@/components/tools/options-form";
import { useOptionalI18n } from "@/context/i18n-provider";
import { cn } from "@/lib/utils";
import type { LayoutProps } from "../lib/types";
import type { MediaConfig } from "./media-config";
import { fadeOf, rotateStep } from "./media-effects";
import type { MediaT } from "./media-i18n";
import { clamp } from "./media-utils";

const SPEED_CHIPS_AUDIO = [0.5, 0.75, 1, 1.25, 1.5, 2];
const SPEED_CHIPS_VIDEO = [0.25, 0.5, 1, 1.5, 2, 4];

function Section({ title, children, testId }: { title: string; children: React.ReactNode; testId?: string }) {
  return (
    <section className="space-y-2.5 rounded-xl border border-border/70 bg-muted/20 p-3" data-testid={testId}>
      <h4 className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">{title}</h4>
      {children}
    </section>
  );
}

function Slider({
  label,
  value,
  min,
  max,
  step,
  onChange,
  display,
  disabled,
  testId,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (v: number) => void;
  display: string;
  disabled?: boolean;
  testId?: string;
}) {
  return (
    <label className="block space-y-1">
      <span className="flex items-center justify-between text-xs">
        <span className="text-foreground/80">{label}</span>
        <span className="font-medium tabular-nums text-foreground">{display}</span>
      </span>
      <AppSlider
        fullWidth
        aria-label={label}
        min={min}
        max={max}
        step={step}
        value={value}
        disabled={disabled}
        onValueChange={onChange}
        inputClassName="h-1.5 accent-violet-500"
        data-testid={testId}
      />
    </label>
  );
}

interface QuickProps {
  t: MediaT;
  cfg: MediaConfig;
  values: OptionValues;
  onChange: (v: OptionValues) => void;
  disabled?: boolean;
  /** Length of the part to keep, so fades cannot be longer than it. */
  keepLength: number;
}

/** Controls that change the player at once: speed, volume, rotation, fades. */
export function QuickControls({ t, cfg, values, onChange, disabled, keepLength }: QuickProps) {
  const set = (patch: OptionValues) => onChange({ ...values, ...patch });
  const quick = cfg.quick ?? [];
  const showFades = Boolean(cfg.trim?.fades);
  if (quick.length === 0 && !showFades) return null;

  const speedRange = cfg.speedRange ?? [0.5, 2];
  const speed = clamp(Number(values.speed) || 1, speedRange[0], speedRange[1]);
  const chips = (cfg.kind === "video" ? SPEED_CHIPS_VIDEO : SPEED_CHIPS_AUDIO).filter((c) => c >= speedRange[0] && c <= speedRange[1]);
  const gain = clamp(Number(values.gain_db) || 0, -20, 20);
  const loud = String(values.mode ?? "gain") === "loudnorm";
  const fade = fadeOf(values);
  const fadeMax = Math.max(0, Math.min(10, Math.round((keepLength / 2) * 10) / 10));

  return (
    <Section title={t("quick")} testId="quick-controls">
      {quick.includes("speed") && (
        <div className="space-y-2">
          <div className="flex flex-wrap gap-1.5" role="group" aria-label={t("speed")}>
            {chips.map((c) => (
              <AppToggleButton
                key={c}
                type="button"
                disabled={disabled}
                onClick={() => set({ speed: c })}
                active={speed === c}
                className={cn(
                  "rounded-full border px-2.5 py-1 text-xs tabular-nums transition",
                  speed === c
                    ? "border-violet-500 bg-violet-500/15 font-semibold text-foreground"
                    : "border-border/70 text-muted-foreground hover:text-foreground",
                )}
                data-testid={`speed-chip-${c}`}
              >
                {c}x
              </AppToggleButton>
            ))}
          </div>
          <Slider
            label={t("speed")}
            value={speed}
            min={speedRange[0]}
            max={speedRange[1]}
            step={0.05}
            onChange={(v) => set({ speed: Math.round(v * 100) / 100 })}
            display={`${speed}x`}
            disabled={disabled}
            testId="speed-slider"
          />
        </div>
      )}
      {quick.includes("gain") && (
        <div className="space-y-1">
          <Slider
            label={t("gain")}
            value={gain}
            min={-20}
            max={20}
            step={0.5}
            onChange={(v) => set({ gain_db: v })}
            display={`${gain > 0 ? "+" : ""}${gain} dB`}
            disabled={disabled || loud}
            testId="gain-slider"
          />
          {loud && <p className="text-[11px] text-muted-foreground">{t("gainOff")}</p>}
        </div>
      )}
      {quick.includes("rotate") && (
        <div className="grid grid-cols-2 gap-2" role="group">
          <AppButton
            type="button"
            size="sm"
            variant="outline"
            disabled={disabled}
            leftIcon={<RotateCcw className="h-3.5 w-3.5" />}
            onClick={() => set({ rotate: rotateStep(values.rotate, -1) })}
            data-testid="rotate-left"
          >
            {t("rotateLeft")}
          </AppButton>
          <AppButton
            type="button"
            size="sm"
            variant="outline"
            disabled={disabled}
            leftIcon={<RotateCw className="h-3.5 w-3.5" />}
            onClick={() => set({ rotate: rotateStep(values.rotate, 1) })}
            data-testid="rotate-right"
          >
            {t("rotateRight")}
          </AppButton>
          <AppButton
            type="button"
            size="sm"
            variant="outline"
            disabled={disabled}
            leftIcon={<FlipHorizontal2 className="h-3.5 w-3.5" />}
            onClick={() => set({ flip: flipToggle(values.flip, "h") })}
            aria-pressed={["h", "both"].includes(String(values.flip))}
            data-testid="flip-h"
          >
            {t("flipH")}
          </AppButton>
          <AppButton
            type="button"
            size="sm"
            variant="outline"
            disabled={disabled}
            leftIcon={<FlipVertical2 className="h-3.5 w-3.5" />}
            onClick={() => set({ flip: flipToggle(values.flip, "v") })}
            aria-pressed={["v", "both"].includes(String(values.flip))}
            data-testid="flip-v"
          >
            {t("flipV")}
          </AppButton>
        </div>
      )}
      {showFades && (
        <div className="space-y-2">
          <Slider
            label={t("fadeIn")}
            value={Math.min(fade.inSec, fadeMax)}
            min={0}
            max={fadeMax || 0.1}
            step={0.1}
            onChange={(v) => set({ fade_in: Math.round(v * 10) / 10, fade_out: Math.min(fade.outSec, Math.max(0, keepLength - v)) })}
            display={`${fade.inSec.toFixed(1)} s`}
            disabled={disabled || !keepLength}
            testId="fade-in-slider"
          />
          <Slider
            label={t("fadeOut")}
            value={Math.min(fade.outSec, fadeMax)}
            min={0}
            max={fadeMax || 0.1}
            step={0.1}
            onChange={(v) => set({ fade_out: Math.round(v * 10) / 10, fade_in: Math.min(fade.inSec, Math.max(0, keepLength - v)) })}
            display={`${fade.outSec.toFixed(1)} s`}
            disabled={disabled || !keepLength}
            testId="fade-out-slider"
          />
        </div>
      )}
      <p className="text-[11px] text-muted-foreground">{t("previewNote")}</p>
    </Section>
  );
}

function flipToggle(current: unknown, axis: "h" | "v"): string {
  const c = String(current ?? "none");
  const h = c === "h" || c === "both";
  const v = c === "v" || c === "both";
  const nh = axis === "h" ? !h : h;
  const nv = axis === "v" ? !v : v;
  return nh && nv ? "both" : nh ? "h" : nv ? "v" : "none";
}

/** The tool's own option form, in one narrow column. */
export function OptionsPanel({
  props,
  values,
  onChange,
}: {
  props: LayoutProps;
  values: OptionValues;
  onChange: (v: OptionValues) => void;
}) {
  const { t } = useOptionalI18n();
  const { detail, runner, session } = props;
  const fields = useMemo(() => detail.definition.options ?? [], [detail.definition.options]);
  if (fields.length === 0) return null;
  return (
    <div className="space-y-2" data-testid="options-panel">
      <div className="flex items-center justify-between">
        <h4 className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">{t("studio.options")}</h4>
        <ResetButton onReset={session.resetOptions} count={session.changedCount} />
      </div>
      <div className="[&>div]:!grid-cols-1">
        <OptionsForm fields={fields} values={values} onChange={onChange} disabled={runner.running} hideFieldExamples />
      </div>
    </div>
  );
}

function ResetButton({ onReset, count }: { onReset: () => void; count: number }) {
  const { t } = useOptionalI18n();
  return (
    <AppButton
      type="button"
      variant="ghost"
      size="sm"
      leftIcon={<RotateCcw className="h-3.5 w-3.5" />}
      onClick={onReset}
      disabled={count === 0}
      data-testid="options-reset"
    >
      {t("studio.reset")}
    </AppButton>
  );
}

/** Run / Cancel with progress and the reason a run cannot start yet. */
export function RunArea({ props, runLabelCount }: { props: LayoutProps; runLabelCount: number }) {
  const { t } = useOptionalI18n();
  const { runner } = props;
  return (
    <div className="shrink-0 space-y-2 border-t border-border/70 bg-background p-3" data-testid="run-area">
      {runner.running && (
        <ActivityProgress label={t("workspace.processing")} detail={runner.detail ?? undefined} percent={runner.progress} />
      )}
      {runner.error && !runner.running && (
        <div
          className="flex items-start gap-2 rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive"
          role="alert"
          data-testid="run-error"
        >
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
          <span className="min-w-0 break-words">{runner.error}</span>
        </div>
      )}
      {!runner.running && runner.reason && (
        <p className="text-xs text-muted-foreground" data-testid="submit-hint">
          {runner.reason}
        </p>
      )}
      {runner.running ? (
        <AppButton
          type="button"
          variant="outline"
          className="w-full"
          leftIcon={<X className="h-4 w-4" />}
          onClick={runner.cancel}
          data-testid="workspace-cancel"
        >
          {t("studio.cancel")}
        </AppButton>
      ) : (
        <AppButton
          type="button"
          className="w-full"
          disabled={Boolean(runner.reason) || runner.tooLong}
          leftIcon={<Sparkles className="h-4 w-4" />}
          onClick={runner.run}
          data-testid="workspace-run"
        >
          {runLabelCount > 1 ? `${t("workspace.run")} (${runLabelCount})` : t("workspace.run")}
        </AppButton>
      )}
    </div>
  );
}

export { withDefaults };
