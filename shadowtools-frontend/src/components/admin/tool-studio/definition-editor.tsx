"use client";

/* Full visual builder for ToolDefinitionJson: files rules (EN/KH), extra file (EN/KH), output, workspace & examples (EN/KH), dynamic options[] + raw JSON. */
import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import { CheckInput, FieldShell, FormSection, SelectInput, TextInput } from "@/components/admin/entity-fields";
import { ActionButton } from "@/components/button/action-button";
import { AppButton, AppCard, AppCardContent } from "@/components/custom";
import { showToast } from "@/components/shared/common/show-toast";
import { Textarea } from "@/components/ui/textarea";
import { useOptionalI18n } from "@/context/i18n-provider";
import type { OptionField, ToolDefinitionJson, ToolWorkspaceConfig } from "@/models/catalog/catalog.model";
import { moved, OPTION_TYPES, Pair } from "./studio-common";

type Example = NonNullable<ToolWorkspaceConfig["examples"]>[number];

interface Props {
  definition: ToolDefinitionJson;
  onChange?: (next: ToolDefinitionJson) => void;
  onSave?: (cleaned: ToolDefinitionJson) => Promise<void> | void;
  saving?: boolean;
}

const parseList = (s: string) => s.split(",").map((x) => x.trim()).filter(Boolean);
const numOrUndef = (v: string) => (v === "" ? undefined : Number(v));
const card = "rounded-2xl border-border/80 shadow-2xs";
const block = "grid grid-cols-1 gap-4 rounded-xl border border-border p-3 md:grid-cols-2";

const cleanDefinition = (def: ToolDefinitionJson): ToolDefinitionJson => {
  const ws = def.workspace ?? {};
  const examples = (ws.examples ?? []).filter((e) => e.text?.trim() && e.label?.trim());
  const options = (def.options ?? []).map((o, idx) => ({
    ...o,
    name: o.name.trim() || `option_${idx + 1}`,
    label: o.label.trim() || o.name.trim() || `Option ${idx + 1}`,
  }));
  return { ...def, workspace: { ...ws, examples }, options };
};

export function DefinitionEditor({ definition, onChange, onSave, saving = false }: Props) {
  const { t } = useOptionalI18n();
  const [draft, setDraft] = useState<ToolDefinitionJson>(definition);
  const [raw, setRaw] = useState(() => JSON.stringify(definition, null, 2));

  useEffect(() => {
    setDraft(definition);
    setRaw(JSON.stringify(definition, null, 2));
  }, [definition]);

  const update = (next: ToolDefinitionJson) => {
    setDraft(next);
    setRaw(JSON.stringify(next, null, 2));
    onChange?.(next);
  };

  const files = draft.files;
  const extraFile = draft.extraFile ?? null;
  const ws = draft.workspace ?? {};
  const opts = draft.options ?? [];
  const examples: Example[] = ws.examples ?? [];

  const setWsField = <K extends keyof ToolWorkspaceConfig>(k: K, v: ToolWorkspaceConfig[K]) => update({ ...draft, workspace: { ...ws, [k]: v } });
  const setExample = (i: number, patch: Partial<Example>) => setWsField("examples", examples.map((e, j) => (j === i ? { ...e, ...patch } : e)));
  const setOpt = (i: number, patch: Partial<OptionField>) => update({ ...draft, options: opts.map((o, j) => (j === i ? { ...o, ...patch } : o)) });

  const addOption = () => {
    const next: OptionField = { name: `option_${opts.length + 1}`, label: `Option ${opts.length + 1}`, type: "text" };
    update({ ...draft, options: [...opts, next] });
  };

  const applyRaw = () => {
    try {
      const parsed = JSON.parse(raw) as ToolDefinitionJson;
      if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("not-object");
      update(parsed);
      if (onSave) void onSave(parsed);
    } catch {
      showToast.error(t("admin.toolStudio.text.invalidJson"));
    }
  };

  return (
    <div className="space-y-5" data-testid="definition-editor">
      {/* Files & Output Rules */}
      <AppCard className={card}>
        <AppCardContent className="space-y-4 py-5">
          <FormSection title={t("admin.toolStudio.text.filesTitle")}>
            <TextInput id="def-output" label={t("admin.toolStudio.text.output")} value={draft.output ?? ""} placeholder={t("admin.toolStudio.text.outputPlaceholder")} onChange={(v) => update({ ...draft, output: v })} />
          </FormSection>
          <CheckInput label={t("admin.toolStudio.text.acceptsFiles")} checked={!!files}
            onChange={(c) => update({ ...draft, files: c ? { label: "Files", accept: [".pdf"], min: 1, max: 10 } : null })} />
          {files && (
            <div className={block}>
              <Pair id="def-file-label" label={t("admin.toolStudio.text.fileLabel")} en={files.label} kh={files.labelKh}
                onEn={(v) => update({ ...draft, files: { ...files, label: v } })} onKh={(v) => update({ ...draft, files: { ...files, labelKh: v } })} />
              <TextInput id="def-file-accept" label={t("admin.toolStudio.text.fileAccept")} value={(files.accept ?? []).join(", ")} onChange={(v) => update({ ...draft, files: { ...files, accept: parseList(v) } })} className="md:col-span-2" />
              <TextInput id="def-file-min" label={t("admin.toolStudio.text.fileMin")} value={String(files.min)} onChange={(v) => update({ ...draft, files: { ...files, min: Number(v) || 0 } })} />
              <TextInput id="def-file-max" label={t("admin.toolStudio.text.fileMax")} value={String(files.max)} onChange={(v) => update({ ...draft, files: { ...files, max: Number(v) || 1 } })} />
            </div>
          )}
          <CheckInput label={t("admin.toolStudio.text.hasExtraFile")} checked={!!extraFile}
            onChange={(c) => update({ ...draft, extraFile: c ? { name: "extra", label: "Watermark image", accept: [".png", ".jpg"], required: false } : null })} />
          {extraFile && (
            <div className={block}>
              <TextInput id="def-extra-name" label={t("admin.toolStudio.text.extraName")} value={extraFile.name} onChange={(v) => update({ ...draft, extraFile: { ...extraFile, name: v } })} />
              <TextInput id="def-extra-accept" label={t("admin.toolStudio.text.fileAccept")} value={(extraFile.accept ?? []).join(", ")} onChange={(v) => update({ ...draft, extraFile: { ...extraFile, accept: parseList(v) } })} />
              <Pair id="def-extra-label" label={t("admin.toolStudio.text.extraLabel")} en={extraFile.label} kh={extraFile.labelKh}
                onEn={(v) => update({ ...draft, extraFile: { ...extraFile, label: v } })} onKh={(v) => update({ ...draft, extraFile: { ...extraFile, labelKh: v } })} />
              <div className="md:col-span-2">
                <CheckInput label={t("admin.toolStudio.text.extraRequired")} checked={extraFile.required} onChange={(c) => update({ ...draft, extraFile: { ...extraFile, required: c } })} />
              </div>
            </div>
          )}
        </AppCardContent>
      </AppCard>

      {/* Workspace text & Examples */}
      <AppCard className={card}>
        <AppCardContent className="space-y-4 py-5">
          <FormSection title={t("admin.toolStudio.text.workspaceTitle")} description={t("admin.toolStudio.text.workspaceHelp")}>
            <Pair id="ws-label" label={t("admin.toolStudio.text.inputLabel")} en={ws.inputLabelEn} kh={ws.inputLabelKh} onEn={(v) => setWsField("inputLabelEn", v)} onKh={(v) => setWsField("inputLabelKh", v)} />
            <Pair id="ws-ph" area label={t("admin.toolStudio.text.inputPlaceholder")} en={ws.inputPlaceholderEn} kh={ws.inputPlaceholderKh} onEn={(v) => setWsField("inputPlaceholderEn", v)} onKh={(v) => setWsField("inputPlaceholderKh", v)} />
          </FormSection>

          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="text-sm font-semibold">{t("admin.toolStudio.text.examples")}</h4>
              <AppButton className="h-10" variant="outline" leftIcon={<Plus />} onClick={() => setWsField("examples", [...examples, { label: "", labelKh: "", text: "", textKh: "" }])}>{t("admin.toolStudio.text.addExample")}</AppButton>
            </div>
            {examples.length === 0 && <p className="text-xs text-muted-foreground">{t("admin.toolStudio.text.noExamples")}</p>}
            {examples.map((ex, i) => (
              <div key={i} className={block}>
                <Pair id={`ex-${i}`} label={t("admin.toolStudio.text.exampleLabel")} en={ex.label} kh={ex.labelKh} onEn={(v) => setExample(i, { label: v })} onKh={(v) => setExample(i, { labelKh: v })} />
                <FieldShell id={`ex-${i}-text`} label={t("admin.toolStudio.text.exampleText")}>
                  <Textarea id={`ex-${i}-text`} rows={3} className="font-mono text-xs" value={ex.text} onChange={(e) => setExample(i, { text: e.target.value })} />
                </FieldShell>
                <FieldShell id={`ex-${i}-text-kh`} label={t("admin.toolStudio.text.exampleTextKh")}>
                  <Textarea id={`ex-${i}-text-kh`} lang="km" rows={3} className="font-mono text-xs" value={ex.textKh ?? ""} onChange={(e) => setExample(i, { textKh: e.target.value })} />
                </FieldShell>
                <div className="flex justify-end md:col-span-2">
                  <ActionButton aria-label={t("admin.toolStudio.delete")} icon={<Trash2 className="h-4 w-4" />} tooltip={t("admin.toolStudio.delete")} variant="destructive" onClick={() => setWsField("examples", examples.filter((_, j) => j !== i))} />
                </div>
              </div>
            ))}
          </div>
        </AppCardContent>
      </AppCard>

      {/* Dynamic Option Fields Builder */}
      <AppCard className={card}>
        <AppCardContent className="space-y-4 py-5">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/60 pb-2">
            <h3 className="text-sm font-semibold">{t("admin.toolStudio.text.optionsTitle")}</h3>
            <AppButton className="h-10" variant="outline" leftIcon={<Plus />} onClick={addOption}>{t("admin.toolStudio.text.addOption")}</AppButton>
          </div>
          {opts.length === 0 && <p className="text-xs text-muted-foreground">{t("admin.toolStudio.text.noOptions")}</p>}
          {opts.map((o, i) => (
            <div key={`${i}-${o.name}`} className="space-y-4 rounded-xl border border-border p-3" data-testid={`option-${o.name}`}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-semibold text-muted-foreground">#{i + 1} · {o.name} · {o.type}</p>
                <div className="flex items-center gap-2">
                  <ActionButton aria-label={t("admin.toolStudio.moveUp")} icon={<ArrowUp className="h-4 w-4" />} tooltip={t("admin.toolStudio.moveUp")} disabled={i === 0} onClick={() => update({ ...draft, options: moved(opts, i, -1) })} />
                  <ActionButton aria-label={t("admin.toolStudio.moveDown")} icon={<ArrowDown className="h-4 w-4" />} tooltip={t("admin.toolStudio.moveDown")} disabled={i === opts.length - 1} onClick={() => update({ ...draft, options: moved(opts, i, 1) })} />
                  <ActionButton aria-label={t("admin.toolStudio.delete")} icon={<Trash2 className="h-4 w-4" />} tooltip={t("admin.toolStudio.delete")} variant="destructive" onClick={() => update({ ...draft, options: opts.filter((_, j) => j !== i) })} />
                </div>
              </div>
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <TextInput id={`o-${i}-name`} label={t("admin.toolStudio.text.optName")} value={o.name} onChange={(v) => setOpt(i, { name: v })} />
                <SelectInput id={`o-${i}-type`} label={t("admin.toolStudio.text.optType")} value={o.type} onChange={(v) => setOpt(i, { type: v as OptionField["type"] })} options={OPTION_TYPES.map((tp) => ({ value: tp, label: tp }))} />
                <TextInput id={`o-${i}-default`} label={t("admin.toolStudio.text.optDefault")} value={o.default === undefined ? "" : String(o.default)}
                  onChange={(v) => setOpt(i, { default: o.type === "boolean" ? v === "true" : o.type === "number" ? numOrUndef(v) : v })} />
                {(o.type === "number" || o.type === "password") && (
                  <>
                    <TextInput id={`o-${i}-min`} label={t("admin.toolStudio.text.optMin")} value={o.min === undefined ? "" : String(o.min)} onChange={(v) => setOpt(i, { min: numOrUndef(v) })} />
                    <TextInput id={`o-${i}-max`} label={t("admin.toolStudio.text.optMax")} value={o.max === undefined ? "" : String(o.max)} onChange={(v) => setOpt(i, { max: numOrUndef(v) })} />
                  </>
                )}
                {o.type === "textarea" && (
                  <TextInput id={`o-${i}-rows`} label={t("admin.toolStudio.text.optRows")} value={o.rows === undefined ? "" : String(o.rows)} onChange={(v) => setOpt(i, { rows: numOrUndef(v) })} />
                )}
                <div className="md:col-span-2">
                  <CheckInput label={t("admin.toolStudio.text.optRequired")} checked={!!o.required} onChange={(c) => setOpt(i, { required: c })} />
                </div>
                <Pair id={`o-${i}-label`} label={t("admin.toolStudio.text.optLabel")} en={o.label} kh={o.labelKh} onEn={(v) => setOpt(i, { label: v })} onKh={(v) => setOpt(i, { labelKh: v })} />
                {(o.type === "text" || o.type === "textarea" || o.type === "password" || o.type === "number") && (
                  <Pair id={`o-${i}-ph`} label={t("admin.toolStudio.text.optPlaceholder")} en={o.placeholder} kh={o.placeholderKh} onEn={(v) => setOpt(i, { placeholder: v })} onKh={(v) => setOpt(i, { placeholderKh: v })} />
                )}
                <Pair id={`o-${i}-help`} label={t("admin.toolStudio.text.optHelp")} en={o.help} kh={o.helpKh} onEn={(v) => setOpt(i, { help: v })} onKh={(v) => setOpt(i, { helpKh: v })} />
                {(o.type === "text" || o.type === "textarea") && (
                  <Pair id={`o-${i}-ex`} area label={t("admin.toolStudio.text.optExample")} en={o.example} kh={o.exampleKh} onEn={(v) => setOpt(i, { example: v })} onKh={(v) => setOpt(i, { exampleKh: v })} />
                )}
              </div>
              {o.type === "select" && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-medium">{t("admin.toolStudio.text.choices")}</p>
                    <AppButton className="h-10" variant="outline" leftIcon={<Plus />} onClick={() => setOpt(i, { options: [...(o.options ?? []), { value: `choice_${(o.options ?? []).length + 1}`, label: "Choice" }] })}>{t("admin.toolStudio.text.addChoice")}</AppButton>
                  </div>
                  {(o.options ?? []).map((c, k) => (
                    <div key={`${k}-${c.value}`} className="grid grid-cols-1 gap-4 rounded-lg border border-border/70 p-2.5 md:grid-cols-2">
                      <TextInput id={`o-${i}-cv-${k}`} label={t("admin.toolStudio.text.choiceValue")} value={c.value}
                        onChange={(v) => setOpt(i, { options: (o.options ?? []).map((x, m) => (m === k ? { ...x, value: v } : x)) })} />
                      <div className="flex items-end justify-end">
                        <ActionButton aria-label={t("admin.toolStudio.delete")} icon={<Trash2 className="h-4 w-4" />} tooltip={t("admin.toolStudio.delete")} variant="destructive" onClick={() => setOpt(i, { options: (o.options ?? []).filter((_, m) => m !== k) })} />
                      </div>
                      <Pair id={`o-${i}-c-${k}`} label={c.value} en={c.label} kh={c.labelKh}
                        onEn={(v) => setOpt(i, { options: (o.options ?? []).map((x, m) => (m === k ? { ...x, label: v } : x)) })}
                        onKh={(v) => setOpt(i, { options: (o.options ?? []).map((x, m) => (m === k ? { ...x, labelKh: v } : x)) })} />
                    </div>
                  ))}
                </div>
              )}
            </div>
          ))}
          {onSave && (
            <div className="flex justify-end">
              <AppButton className="h-10" onClick={() => void onSave(cleanDefinition(draft))} loading={saving}>{t("admin.toolStudio.save")}</AppButton>
            </div>
          )}
        </AppCardContent>
      </AppCard>

      <details className="rounded-2xl border border-border/80 p-4 shadow-2xs">
        <summary className="cursor-pointer text-sm font-semibold">{t("admin.toolStudio.text.rawJson")}</summary>
        <p className="mt-2 text-xs text-muted-foreground">{t("admin.toolStudio.text.rawJsonHelp")}</p>
        <Textarea aria-label={t("admin.toolStudio.text.rawJson")} rows={16} spellCheck={false} className="mt-3 font-mono text-xs" value={raw} onChange={(e) => setRaw(e.target.value)} />
        <div className="mt-3 flex justify-end">
          <AppButton className="h-10" variant="outline" onClick={applyRaw} loading={saving}>
            {onSave ? t("admin.toolStudio.text.applyJson") : t("admin.toolStudio.text.applyToDraft")}
          </AppButton>
        </div>
      </details>
    </div>
  );
}
