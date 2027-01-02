"use client";

/* The workspace host: loads the engine, works out the layout for the tool, and renders it. Every browser-only tool goes through here. */
import { AlertTriangle } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { AppAlert, AppAlertTitle, AppSkeleton } from "@/components/custom";
import { OptionInputProvider } from "@/components/tools/option-assist";
import { withDefaults } from "@/components/tools/options-form";
import { useOptionalI18n } from "@/context/i18n-provider";
import type { ToolDetail } from "@/features/categories";
import type { ClientTool } from "@/tools/types";
import { useClientEngine } from "./hooks/use-engine";
import { useHistoryRecorder } from "./hooks/use-history-recorder";
import { useToolRunner } from "./hooks/use-tool-runner";
import { useToolSession } from "./hooks/use-tool-session";
import { formatJsonText, keepsLayout } from "./lib/auto-format";
import { inferShape } from "./lib/infer";
import { isSensitiveTool } from "./lib/sensitive";
import { exampleState, starterValues, storedExamples, type ToolExample } from "./lib/examples";
import { loadFamilySamples, type FamilyExample } from "./lib/family-samples";
import type { LayoutProps } from "./lib/types";
import { EditorOutputLayout } from "./layouts/editor-output";
import { FileBatchLayout } from "./layouts/file-batch";
import { FormResultLayout } from "./layouts/form-result";
import { getToolScreen } from "./registry";
import "./screens";
import { CSV_SAMPLES } from "./screens/text-data-security/csv-panels";

export interface ToolWorkspaceHostProps {
  detail: ToolDetail;
  previewMode?: boolean;
  /** An example chosen on the Examples tab; a new object fills the inputs again. */
  request?: { example: ToolExample } | null;
}

/** Loads a tool's screen and renders it inside the workspace shell. */
export function ToolWorkspaceHost({ detail, previewMode = false, request }: ToolWorkspaceHostProps) {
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
  return <LoadedWorkspace key={detail.tool.slug} detail={detail} engine={engine} previewMode={previewMode} request={request} />;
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

function LoadedWorkspace({
  detail,
  engine: loaded,
  previewMode,
  request,
}: {
  detail: ToolDetail;
  engine: ClientTool;
  previewMode: boolean;
  request?: ToolWorkspaceHostProps["request"];
}) {
  const { locale, t } = useOptionalI18n();
  const kh = locale === "kh";
  const { tool } = detail;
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

  const [familySamples, setFamilySamples] = useState<FamilyExample[]>([]);
  useEffect(() => {
    let live = true;
    void loadFamilySamples(detail.tool.slug, kh).then((found) => live && setFamilySamples(found));
    return () => {
      live = false;
    };
  }, [detail.tool.slug, kh]);
  const examples = useMemo(() => storedExamples(detail, engine, familySamples, kh), [detail, engine, familySamples, kh]);
  const examplePatch = useMemo(() => starterValues(detail, kh), [detail, kh]);

  const { setText, setValues, values } = session;
  // A sample's JSON is shown indented, wherever the tool takes it: the editor or a field of its own.
  const format = shape.inputLanguage === "json" && !keepsLayout(tool.slug);
  const tidy = useCallback(
    <T,>(filled: Record<string, T>): Record<string, T> =>
      format
        ? (Object.fromEntries(Object.entries(filled).map(([k, v]) => [k, typeof v === "string" ? formatJsonText(v) : v])) as Record<
            string,
            T
          >)
        : filled,
    [format],
  );
  const fill = useCallback(
    (example: ToolExample) => {
      const next = exampleState(detail, example);
      setText(format ? formatJsonText(next.text) : next.text);
      setValues(tidy(next.values));
    },
    [detail, format, tidy, setText, setValues],
  );
  const applyExample = useCallback(
    (i: number) => {
      const ex = examples[i];
      if (!ex) return;
      fill(ex);
    },
    [examples, fill],
  );
  // "Use in tool" on the Examples tab: fill the inputs once per request.
  useEffect(() => {
    if (!request) return;
    fill(request.example);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only a new request fills the inputs
  }, [request]);
  const onSample = useMemo(() => {
    if (examples.length > 0) return () => applyExample(0);
    if (Object.keys(examplePatch).length > 0) return () => setValues({ ...values, ...tidy(examplePatch) });
    return null;
  }, [applyExample, examplePatch, examples.length, setValues, tidy, values]);

  useHistoryRecorder({
    slug: tool.slug,
    name: tool.name,
    output: runner.output,
    firstInput: shape.inputs[0] ? session.inputText(shape.inputs[0].id) : "",
    enabled: !previewMode && !isSensitiveTool(tool.slug, tool.categorySlug, tool.subcategorySlug),
  });

  // What "Try an example" would put in the first input.
  const sampleText = () => {
    const spec = shape.inputs[0];
    if (!spec) return undefined;
    const name = spec.kind === "field" ? spec.field.name : "";
    const example = examples[0] && exampleState(detail, examples[0]);
    const raw = example ? (name ? example.values[name] : example.text) : examplePatch[name];
    return typeof raw === "string" ? (format ? formatJsonText(raw) : raw) : "";
  };

  const props: LayoutProps = { detail, engine, shape, session, runner, examples, onSample, applyExample, screen, previewMode };
  const layout = screen?.Layout ? (
    screen.Layout(props)
  ) : shape.layout === "file-batch" ? (
    <FileBatchLayout {...props} />
  ) : shape.layout === "form-result" ? (
    <FormResultLayout {...props} />
  ) : (
    <EditorOutputLayout {...props} />
  );
  const first = shape.inputs[0];
  const csvSample = CSV_SAMPLES[tool.slug]?.csv;
  const optionInput = {
    slug: tool.slug,
    text: first ? session.inputText(first.id) : "",
    inputName: first?.kind === "field" ? first.field.name : undefined,
    file: session.files[0],
    sample: csvSample ?? sampleText(),
    useData: csvSample
      ? (data: string) => session.setFiles([new File([data], "sample.csv", { type: "text/csv" })])
      : first
        ? (data: string) => session.setInputText(first.id, data)
        : undefined,
    run: shape.files
      ? undefined
      : async (options: Record<string, unknown>, text: string) =>
          loaded.run({ text, options: { ...withDefaults(detail.definition.options ?? [], session.values), ...options }, files: [] }),
  };
  return <OptionInputProvider value={optionInput}>{layout}</OptionInputProvider>;
}
