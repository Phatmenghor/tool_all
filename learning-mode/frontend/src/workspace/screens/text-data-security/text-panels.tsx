"use client";

/* Result panels for the text tools: a summary row for the cleaners, extractors and list comparer, and a ranked bar chart for the word counter. */
import { BarChart3, FileText } from "lucide-react";
import { useState } from "react";
import type { WordFrequencyRow } from "@/tools/client/text";
import { useOptionalI18n } from "@/context/i18n-provider";
import type { LayoutProps } from "../../lib/types";
import { outputLabelOf } from "../../lib/labels";
import { PaneButton, PaneFrame } from "../../panels/pane-frame";
import { ResultPane } from "../../panels/result-pane";
import { useTds } from "./i18n";
import { CopyButton, StatChips, StatsOutput, numberLocale, type ChipSpec } from "./shared";

const num = (m: Record<string, unknown>, k: string) => (typeof m[k] === "number" ? (m[k] as number) : null);

export const CHIPS = {
  removeExtraSpaces: [{ key: "charsRemoved", label: "statCharsRemoved" }],
  removeLineBreaks: [{ key: "lineBreaksRemoved", label: "statBreaksRemoved" }],
  removeEmptyLines: [{ key: "linesRemoved", label: "statLinesRemoved" }],
  findReplace: [{ key: "replacements", label: "statReplacements" }],
  compareLists: [
    { key: "onlyA", label: "statOnlyA" },
    { key: "onlyB", label: "statOnlyB" },
    { key: "common", label: "statCommon" },
    { key: "union", label: "statUnion" },
  ],
  extract: [
    { key: "found", label: "statFound" },
    { key: "listed", label: "statListed" },
    {
      key: "duplicates",
      label: "statDuplicates",
      derive: (m) => (num(m, "found") !== null && num(m, "listed") !== null ? Math.max(0, num(m, "found")! - num(m, "listed")!) : null),
    },
  ],
} satisfies Record<string, ChipSpec[]>;

/** Returns an output panel that shows the given stat chips. */
export function statsPanel(chips: ChipSpec[]) {
  function StatsPanel(p: LayoutProps) {
    return <StatsOutput {...p} chips={chips} />;
  }
  return StatsPanel;
}

/** Chart and raw text both use the last completed run. */
export function WordFrequencyOutput(props: LayoutProps) {
  const { engine, runner } = props;
  const tds = useTds();
  const { t, locale } = useOptionalI18n();
  const [view, setView] = useState<"chart" | "raw">("chart");
  const output = runner.output;
  const data = output?.meta?.words;
  const words = Array.isArray(data) ? (data as WordFrequencyRow[]) : null;
  const max = words?.[0]?.count ?? 1;
  const fmt = (n: number) => n.toLocaleString(numberLocale(locale));

  if (!output || runner.error || view === "raw" || !words) {
    return (
      <div className="flex h-full min-h-0 flex-col">
        {output && !runner.error && words && (
          <div className="flex shrink-0 justify-end border-b border-border/60 px-2 py-1">
            <PaneButton icon={<BarChart3 />} onClick={() => setView("chart")} testId="wf-show-chart">
              {tds("viewChart")}
            </PaneButton>
          </div>
        )}
        <div className="min-h-0 flex-1">
          <ResultPane {...props} />
        </div>
      </div>
    );
  }

  return (
    <PaneFrame
      label={outputLabelOf(engine, locale, t)}
      testId="result-pane"
      actions={
        <>
          <PaneButton icon={<FileText />} onClick={() => setView("raw")} testId="wf-show-raw">
            {tds("viewRaw")}
          </PaneButton>
          <CopyButton text={output.text ?? ""} testId="result-copy" />
        </>
      }
    >
      <div className="flex h-full min-h-0 flex-col" data-testid="word-chart">
        {runner.stale && !runner.running && (
          <p role="status" className="shrink-0 border-b border-warning/30 bg-warning/10 px-3 py-1 text-xs text-warning">
            {t("workspace.settingsChanged")}
          </p>
        )}
        <StatChips
          chips={[
            { key: "totalWords", label: "statTotalWords" },
            { key: "uniqueWords", label: "statUniqueWords" },
          ]}
          meta={output.meta}
        />
        {words.length === 0 ? (
          <p className="p-6 text-center text-sm text-muted-foreground">{tds("noWords")}</p>
        ) : (
          <ol className="min-h-0 flex-1 divide-y divide-border/40 overflow-auto" data-testid="word-rows">
            {words.map((w) => (
              <li
                key={w.word}
                className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-2 gap-y-1 px-3 py-2 text-sm sm:grid-cols-[2.5rem_minmax(0,12rem)_minmax(0,1fr)_auto]"
              >
                <span className="text-xs tabular-nums text-muted-foreground">{fmt(w.rank)}</span>
                <span className="min-w-0 font-medium [overflow-wrap:anywhere]">{w.word}</span>
                <span
                  className="col-span-2 col-start-2 row-start-2 h-2 overflow-hidden rounded-full bg-muted sm:col-span-1 sm:col-start-auto sm:row-start-auto"
                  aria-hidden="true"
                >
                  <span className="block h-full rounded-full bg-primary/70" style={{ width: `${Math.max(2, (w.count / max) * 100)}%` }} />
                </span>
                <span className="col-start-3 row-start-1 text-right text-xs tabular-nums text-muted-foreground sm:col-start-auto sm:row-start-auto">
                  <span className="font-medium text-foreground">{fmt(w.count)}</span> ·{" "}
                  {w.percent.toLocaleString(numberLocale(locale), { maximumFractionDigits: 2 })}%
                </span>
              </li>
            ))}
          </ol>
        )}
      </div>
    </PaneFrame>
  );
}
