"use client";

/* The workspace host: loads the engine, works out the layout for the tool, and renders it. Every browser-only tool goes through here. */
import { AlertTriangle } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { AppAlert, AppAlertTitle, AppSkeleton } from "@/components/custom";
import type { OptionValues } from "@/components/tools/options-form";
import { useOptionalI18n } from "@/context/i18n-provider";
import type { ToolDetail } from "@/features/categories";
import type { ClientTool } from "@/tools/types";
import { useClientEngine } from "./hooks/use-engine";
import { useHistoryRecorder } from "./hooks/use-history-recorder";
import { useToolRunner } from "./hooks/use-tool-runner";
import { useToolSession } from "./hooks/use-tool-session";
import { inferShape } from "./lib/infer";
import { isSensitiveTool } from "./lib/sensitive";
import { exampleOptions } from "./lib/example-values";
import { loadFamilySamples, type FamilyExample } from "./lib/family-samples";
import { SAMPLES } from "./screens/calc-units-color-qr/family-input";
import { mergeDefaults } from "./lib/options";
import type { LayoutProps } from "./lib/types";
import { EditorOutputLayout } from "./layouts/editor-output";
import { FileBatchLayout } from "./layouts/file-batch";
import { FormResultLayout } from "./layouts/form-result";
import { getToolScreen } from "./registry";
import "./screens";

export interface ToolWorkspaceHostProps {
  detail: ToolDetail;
  previewMode?: boolean;
}

/** Loads a tool's screen and renders it inside the workspace shell. */
export function ToolWorkspaceHost({ detail, previewMode = false }: ToolWorkspaceHostProps) {
  const { engine, error } = useClientEngine(detail.tool.engineCode || detail.tool.slug);
  if (error) {
    return (
      <AppAlert variant="destructive" role="alert">
        <AlertTriangle className="h-4 w-4" />
        <AppAlertTitle>{error}</AppAlertTitle>
      </AppAlert>
    );
  }
  if (!engine) return <WorkspaceSkeleton />;
  return <LoadedWorkspace key={detail.tool.slug} detail={detail} engine={engine} previewMode={previewMode} />;
}

/** Placeholder shown while the workspace loads. */
function WorkspaceSkeleton() {
  return (
    <div
      className="flex min-h-64 flex-col overflow-hidden rounded-2xl border border-border bg-card md:min-h-96"
      aria-busy="true"
      data-testid="workspace-skeleton"
    >
      <AppSkeleton className="h-10 w-full rounded-none" />
      <div className="mx-3 mt-2 grid grid-cols-2 gap-2 md:hidden" aria-hidden="true">
        <AppSkeleton className="h-8" />
        <AppSkeleton className="h-8" />
      </div>
      <div className="grid flex-1 grid-cols-1 gap-3 p-3 md:grid-cols-2">
        <AppSkeleton className="min-h-32 rounded-xl" />
        <AppSkeleton className="hidden min-h-32 rounded-xl md:block" />
      </div>
    </div>
  );
}

function LoadedWorkspace({ detail, engine: loaded, previewMode }: { detail: ToolDetail; engine: ClientTool; previewMode: boolean }) {
  const { locale, t } = useOptionalI18n();
  const kh = locale === "kh";
  const { tool, definition, presetOptions } = detail;
  const fields = useMemo(() => definition.options ?? [], [definition.options]);
  const screen = useMemo(() => getToolScreen(tool.slug, tool.categorySlug), [tool.slug, tool.categorySlug]);
  const shape = useMemo(() => inferShape(detail, loaded, screen), [detail, loaded, screen]);
  const engine = useMemo(() => (shape.live && !loaded.liveRun ? { ...loaded, liveRun: true } : loaded), [loaded, shape.live]);

  const session = useToolSession(detail, shape, previewMode);

  const missingFiles = useMemo(() => {
    if (!shape.files || shape.files.min <= 0 || session.files.length >= shape.files.min) return null;
    const { min, label } = shape.files;
    const what = min > 1 ? t("workspace.selectMinFiles", { min }) : t("workspace.selectAFile");
    return label ? `${what} (${label}).` : `${what}.`;
  }, [session.files.length, shape.files, t]);
  const runner = useToolRunner(detail, engine, shape, session, missingFiles);

  const ws = definition.workspace;
  const [familySamples, setFamilySamples] = useState<FamilyExample[]>([]);
  useEffect(() => {
    let live = true;
    void loadFamilySamples(detail.tool.slug, kh).then((found) => live && setFamilySamples(found));
    return () => {
      live = false;
    };
  }, [detail.tool.slug, kh]);
  const examples = useMemo(() => {
    const db = (ws?.examples ?? []).filter((e) => e && (e.text || e.options));
    if (db.length > 0)
      return db.map((e) => ({
        label: (kh && e.labelKh?.trim() ? e.labelKh : e.label) || e.label,
        text: e.text,
        options: e.options as Record<string, unknown> | undefined,
      }));
    const own = (engine.examples ?? []) as { label: string; text: string; options?: Record<string, unknown> }[];
    return own.length > 0 ? own : familySamples;
  }, [ws, kh, engine, familySamples]);

  const examplePatch = useMemo(() => {
    // Starter values for generators whose fields have no example of their own (vCard, Wi-Fi, barcode).
    const patch: OptionValues = { ...SAMPLES[detail.tool.slug] };
    for (const f of fields) {
      const ex = kh && f.exampleKh?.trim() ? f.exampleKh : f.example;
      if (ex !== undefined && (f.type === "textarea" || f.type === "text" || f.type === "password")) patch[f.name] = ex;
    }
    return patch;
  }, [detail.tool.slug, fields, kh]);

  const { setText, setValues, values } = session;
  const applyExample = useCallback(
    (i: number) => {
      const ex = examples[i];
      if (!ex) return;
      setText(ex.text);
      setValues(mergeDefaults(fields, exampleOptions(fields, presetOptions, ex)));
    },
    [examples, fields, presetOptions, setText, setValues],
  );
  const onSample = useMemo(() => {
    if (examples.length > 0) return () => applyExample(0);
    if (Object.keys(examplePatch).length > 0) return () => setValues({ ...values, ...examplePatch });
    return null;
  }, [applyExample, examplePatch, examples.length, setValues, values]);

  useHistoryRecorder({
    slug: tool.slug,
    name: tool.name,
    output: runner.output,
    firstInput: shape.inputs[0] ? session.inputText(shape.inputs[0].id) : "",
    enabled: !previewMode && !isSensitiveTool(tool.slug, tool.categorySlug, tool.subcategorySlug),
  });

  const props: LayoutProps = { detail, engine, shape, session, runner, examples, onSample, applyExample, screen, previewMode };
  if (screen?.Layout) return <>{screen.Layout(props)}</>;
  if (shape.layout === "file-batch") return <FileBatchLayout {...props} />;
  if (shape.layout === "form-result") return <FormResultLayout {...props} />;
  return <EditorOutputLayout {...props} />;
}
