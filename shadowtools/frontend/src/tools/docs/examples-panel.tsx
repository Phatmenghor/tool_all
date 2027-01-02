/* ExamplesPanel: the Examples tab. Worked examples run through the tool's own engine (input, settings, real output),
 * then any further hand-written examples of the tool's documentation. The engine loads only when the tab is opened. */
"use client";

import { useEffect, useMemo, useState } from "react";
import { Play, Wand2 } from "lucide-react";
import { AppAlert } from "@/components/custom/app-alert";
import { AppButton } from "@/components/custom/app-button";
import { AppSkeleton } from "@/components/custom/app-skeleton";
import { EmptyState } from "@/components/site/empty-state";
import { useOptionalI18n } from "@/context/i18n-provider";
import type { ToolDetail } from "@/features/categories";
import type { ClientTool, ClientToolOutput } from "@/tools/types";
import { useClientEngine } from "@/workspace/hooks/use-engine";
import type { ToolExample } from "@/workspace/lib/examples";
import { loadFamilySamples, type FamilyExample } from "@/workspace/lib/family-samples";
import { inferShape } from "@/workspace/lib/infer";
import { showJson, showResultJson } from "@/workspace/lib/auto-format";
import { getToolScreen } from "@/workspace/registry";
import { DocCodeBlock } from "./doc-code-block";
import { ExampleOutput } from "./example-output";
import { planExamples, runExample, type ExampleCase, type RunMode } from "./run-example";
import { DocExamples } from "./tool-documentation";
import type { DocExample, DocSource, DocText, ToolDoc } from "./types";
import { useToolDoc } from "./use-tool-doc";

interface ExamplesPanelProps {
  doc: ToolDoc;
  source?: DocSource;
  /** The localized tool; without it only the documentation's own examples are listed. */
  detail?: ToolDetail;
  /** Fill the Tool tab with an example. */
  onUse?: (example: ToolExample) => void;
}

type Result = { output: ClientToolOutput } | { failed: true } | null;

function CaseCard({
  item,
  detail,
  engine,
  mode,
  onUse,
}: {
  item: ExampleCase;
  detail: ToolDetail;
  engine: ClientTool;
  mode: RunMode;
  onUse?: (example: ToolExample) => void;
}) {
  const { t } = useOptionalI18n();
  const [asked, setAsked] = useState(false);
  const [result, setResult] = useState<Result>(null);
  const run = mode === "auto" || asked;
  const shape = useMemo(() => inferShape(detail, engine, getToolScreen(detail.tool.slug, detail.tool.categorySlug)), [detail, engine]);

  const slug = detail.tool.slug;
  const inputs = item.inputs.map((input) => ({ label: input.label, code: showJson(slug, input.code) }));

  // Input and output stand the same height, both as tall as the longer of the two.
  const inputLines = inputs.length === 1 ? inputs[0].code.split("\n").length : undefined;
  const outputText = result && "output" in result ? (result.output.text ?? result.output.html) : undefined;
  const pairLines = inputLines && outputText ? Math.max(inputLines, showResultJson(slug, outputText).split("\n").length) : undefined;

  useEffect(() => {
    if (!run) return;
    let live = true;
    const aborter = new AbortController();
    runExample(detail, engine, item.example, aborter.signal).then(
      (output) => live && setResult({ output }),
      () => live && setResult({ failed: true }),
    );
    return () => {
      live = false;
      aborter.abort();
    };
  }, [run, detail, engine, item.example]);

  return (
    <article className="min-w-0 space-y-4 rounded-2xl border border-border bg-card p-4 sm:p-5" data-testid="example-case">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="min-w-0 break-words text-base font-semibold">{item.title}</h3>
        {onUse && (
          <AppButton size="sm" variant="outline" leftIcon={<Wand2 />} onClick={() => onUse(item.example)} data-testid="example-use">
            {t("toolDocs.useInTool")}
          </AppButton>
        )}
      </div>
      <div className="grid min-w-0 gap-4 lg:grid-cols-2">
        <div className="min-w-0 space-y-3">
          {inputs.map((input) => (
            <div key={input.label} className="space-y-1.5">
              <h4 className="text-sm font-medium text-muted-foreground">{input.label}</h4>
              <DocCodeBlock code={input.code} language={shape.inputLanguage} label={input.label} minLines={pairLines} />
            </div>
          ))}
          {item.settings.length > 0 && (
            <div className="space-y-1.5">
              <h4 className="text-sm font-medium text-muted-foreground">{t("toolDocs.settingsLabel")}</h4>
              <dl className="space-y-1 text-sm">
                {item.settings.map((s) => (
                  <div key={s.label} className="break-words">
                    <dt className="inline text-muted-foreground">{s.label}: </dt>
                    <dd className="inline font-medium">{s.value}</dd>
                  </div>
                ))}
              </dl>
            </div>
          )}
        </div>
        {mode !== "file" && (
          <div className="min-w-0 space-y-1.5">
            <h4 className="text-sm font-medium text-muted-foreground">{t("toolDocs.outputLabel")}</h4>
            {!run ? (
              <div className="space-y-2">
                <p className="text-sm text-muted-foreground">{t("toolDocs.sendsData")}</p>
                <AppButton size="sm" leftIcon={<Play />} onClick={() => setAsked(true)}>
                  {t("toolDocs.runExample")}
                </AppButton>
              </div>
            ) : !result ? (
              <div aria-busy="true" aria-label={t("toolDocs.running")}>
                <AppSkeleton className="h-24 w-full rounded-xl" />
              </div>
            ) : "failed" in result ? (
              <AppAlert look="soft">{t("toolDocs.runFailed")}</AppAlert>
            ) : (
              <ExampleOutput output={result.output} slug={detail.tool.slug} language={shape.outputLanguage} minLines={pairLines} />
            )}
          </div>
        )}
      </div>
    </article>
  );
}

/** The engine-run examples of one tool. Calls `onPlan` with the inputs shown, so they are not listed twice. */
function RunnableExamples({
  detail,
  onUse,
  onShown,
}: {
  detail: ToolDetail;
  onUse?: (example: ToolExample) => void;
  onShown: (inputs: Set<string>) => void;
}) {
  const { t, locale } = useOptionalI18n();
  const kh = locale === "kh";
  const slug = detail.tool.slug;
  const { engine, error } = useClientEngine(detail.tool.engineCode || slug);
  const [family, setFamily] = useState<FamilyExample[]>();
  useEffect(() => {
    let live = true;
    void loadFamilySamples(slug, kh).then((found) => live && setFamily(found));
    return () => {
      live = false;
    };
  }, [slug, kh]);

  const plan = useMemo(
    () =>
      engine && family
        ? planExamples(
            detail,
            engine,
            family,
            kh,
            { sample: t("toolDocs.exampleSample"), defaults: t("toolDocs.exampleDefaults"), input: t("toolDocs.inputLabel") },
            getToolScreen(slug, detail.tool.categorySlug),
          )
        : null,
    [detail, engine, family, kh, slug, t],
  );

  useEffect(() => {
    // A file tool without a sample already says why, so it does not also need the "no examples" message.
    if (plan)
      onShown(new Set([...plan.cases.flatMap((c) => c.inputs.map((i) => i.code.trim())), ...(plan.mode === "file" ? ["file"] : [])]));
    else if (error) onShown(new Set());
  }, [plan, error, onShown]);

  if (error) return null;
  if (!plan || !engine) return <AppSkeleton className="h-48 w-full rounded-2xl" />;
  if (plan.cases.length === 0 && plan.mode !== "file") return null;
  return (
    <div className="space-y-4">
      {plan.mode === "file" && <AppAlert look="soft">{t("toolDocs.needsFile")}</AppAlert>}
      {plan.cases.map((item, i) => (
        <CaseCard key={`${locale}-${i}`} item={item} detail={detail} engine={engine} mode={plan.mode} onUse={onUse} />
      ))}
    </div>
  );
}

/** All examples of a tool; an empty state when it has none. */
export function ExamplesPanel({ doc: initial, source = "registry", detail, onUse }: ExamplesPanelProps) {
  const doc = useToolDoc(initial);
  const { t, locale } = useOptionalI18n();
  const pick = (x: DocText) => (locale === "kh" && x.kh.trim() ? x.kh : x.en);
  // null until the runnable examples are known
  const [shown, setShown] = useState<Set<string> | null>(detail ? null : new Set());
  // A database-built doc only repeats the tool's stored examples, which are run above.
  const written = source === "fallback" && detail && doc === initial ? { basic: [], advanced: [] } : doc.examples;
  const fresh = (list: DocExample[]) => (shown ? list.filter((e) => !shown.has(e.code.trim())) : []);
  const basic = fresh(written.basic);
  const advanced = fresh(written.advanced);
  const slug = detail?.tool.slug ?? doc.slug;
  const empty = shown !== null && shown.size === 0 && basic.length === 0 && advanced.length === 0;

  return (
    <div className="space-y-8" data-testid="tool-examples">
      {detail && <RunnableExamples detail={detail} onUse={onUse} onShown={setShown} />}
      {basic.length > 0 && (
        <section className="space-y-3" aria-label={detail ? t("toolDocs.moreExamples") : t("toolDocs.basicExamples")}>
          <h2 className="title-section">{detail ? t("toolDocs.moreExamples") : t("toolDocs.basicExamples")}</h2>
          <DocExamples examples={basic} slug={slug} pick={pick} idPrefix="ex-basic" />
        </section>
      )}
      {advanced.length > 0 && (
        <section className="space-y-3" aria-label={t("toolDocs.advancedExamples")}>
          <h2 className="title-section">{t("toolDocs.advancedExamples")}</h2>
          <DocExamples examples={advanced} slug={slug} pick={pick} idPrefix="ex-advanced" />
        </section>
      )}
      {empty && <EmptyState title={t("toolDocs.noExamples")} description={t("toolDocs.noExamplesHint")} />}
    </div>
  );
}
