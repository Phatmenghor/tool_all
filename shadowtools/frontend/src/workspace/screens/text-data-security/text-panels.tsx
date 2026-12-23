"use client";

/* Result panels for the text tools: a summary row for the cleaners, extractors and list comparer, and a ranked bar chart for the word counter. */
import { BarChart3, FileText } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { withDefaults } from "@/components/tools/options-form";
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

interface WordRow {
  rank: number;
  word: string;
  count: number;
  percent: number;
}
interface WordReport {
  totalWords: number;
  uniqueWords: number;
  words: WordRow[];
}

/** The ranked words as bars. The engine is asked for its JSON form so the numbers are exactly the ones the Raw view shows. */
export function WordFrequencyOutput(props: LayoutProps) {
  const { detail, engine, runner, session } = props;
  const tds = useTds();
  const { t, locale } = useOptionalI18n();
  const [view, setView] = useState<"chart" | "raw">("chart");
  const [report, setReport] = useState<WordReport | null>(null);
  const output = runner.output;
  const fields = useMemo(() => detail.definition.options ?? [], [detail.definition.options]);
  const chartable = String(session.values.format ?? "table") === "table";
  const values = session.values;

  useEffect(() => {
    let off = false;
    if (!output || !chartable) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- intentional reset/sync when the inputs change (deriving it would change timing)
      setReport(null);
      return;
    }
    const options = { ...withDefaults(fields, values), format: "json" };
    Promise.resolve(engine.run({ text: "", options }))
      .then((o) => {
        if (off) return;
        try {
          setReport(o.text ? (JSON.parse(o.text) as WordReport) : null);
        } catch {
          setReport(null);
        }
      })
      .catch(() => !off && setReport(null));
    return () => {
      off = true;
    };
  }, [output, chartable, engine, fields, values]);

  const max = useMemo(() => Math.max(1, ...(report?.words.map((w) => w.count) ?? [1])), [report]);
  const fmt = (n: number) => n.toLocaleString(numberLocale(locale));

  if (!output || runner.error || !chartable || view === "raw" || !report) {
    return (
      <div className="flex h-full min-h-0 flex-col">
        {output && chartable && !runner.error && report && (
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
        <StatChips
          chips={[
            { key: "totalWords", label: "statTotalWords" },
            { key: "uniqueWords", label: "statUniqueWords" },
          ]}
          meta={{ totalWords: report.totalWords, uniqueWords: report.uniqueWords }}
        />
        {report.words.length === 0 ? (
          <p className="p-6 text-center text-sm text-muted-foreground">{tds("noWords")}</p>
        ) : (
          <ol className="min-h-0 flex-1 divide-y divide-border/40 overflow-auto" data-testid="word-rows">
            {report.words.map((w) => (
              <li
                key={w.word}
                className="grid grid-cols-[2rem_minmax(5rem,10rem)_1fr_auto] items-center gap-2 px-3 py-1.5 text-sm sm:grid-cols-[2.5rem_minmax(6rem,12rem)_1fr_auto]"
              >
                <span className="text-xs tabular-nums text-muted-foreground">{w.rank}</span>
                <span className="truncate font-medium" title={w.word}>
                  {w.word}
                </span>
                <span className="h-2 overflow-hidden rounded-full bg-muted" aria-hidden="true">
                  <span className="block h-full rounded-full bg-primary/70" style={{ width: `${Math.max(2, (w.count / max) * 100)}%` }} />
                </span>
                <span className="text-right text-xs tabular-nums text-muted-foreground">
                  <span className="font-semibold text-foreground">{fmt(w.count)}</span> ·{" "}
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
