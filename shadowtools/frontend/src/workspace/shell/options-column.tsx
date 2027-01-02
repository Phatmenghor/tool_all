"use client";

/* On a wide screen a tool's options sit in their own column beside input and result, so neither is pushed down by them. */
import { HeaderSelect } from "@/components/tools/header-presets";
import { OptionsForm } from "@/components/tools/options-form";
import { useOptionalI18n } from "@/context/i18n-provider";
import { useMediaQuery } from "../hooks/use-media-query";
import type { LayoutProps } from "../lib/types";
import { OptionsPanel } from "./options-popover";

/** Narrower than this, the options stay above the input and behind the Options button. */
const OPTIONS_BESIDE_QUERY = "(min-width: 1024px)";
/** The admin preview shares the window with the admin navigation, so it needs a wider one. */
const PREVIEW_OPTIONS_BESIDE_QUERY = "(min-width: 1280px)";

/** Whether this tool's options get the column, and what goes in it. */
export function useOptionsColumn({ shape, session, runner, previewMode }: LayoutProps) {
  const { t } = useOptionalI18n();
  const wide = useMediaQuery(previewMode ? PREVIEW_OPTIONS_BESIDE_QUERY : OPTIONS_BESIDE_QUERY);
  const disabled = runner.running && !shape.live;
  const headers = shape.inputs.find((i) => i.kind === "field" && i.field.name === "headers");
  if (!wide || !(shape.inlineFields.length + shape.optionFields.length || headers)) return null;
  return (
    <div className="space-y-4 p-3 [container-type:inline-size]" data-testid="options-column">
      <h2 className="text-sm font-semibold">{t("studio.options")}</h2>
      {shape.inlineFields.length > 0 && (
        <OptionsForm
          fields={shape.inlineFields}
          values={session.values}
          onChange={session.setValues}
          disabled={disabled}
          hideFieldExamples
        />
      )}
      {headers && (
        <HeaderSelect value={session.inputText(headers.id)} onChange={(v) => session.setInputText(headers.id, v)} disabled={disabled} />
      )}
      <OptionsPanel
        fields={shape.optionFields}
        basicNames={shape.basicNames}
        values={session.values}
        onChange={session.setValues}
        onReset={session.resetOptions}
        changedCount={session.changedCount}
        disabled={disabled}
      />
    </div>
  );
}
