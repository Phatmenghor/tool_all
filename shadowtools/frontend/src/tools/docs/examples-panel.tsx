/* ExamplesPanel: the Examples tab, every basic and advanced example of the tool's documentation in one list. */
"use client";

import { useToolDoc } from "./use-tool-doc";

import { EmptyState } from "@/components/site/empty-state";
import { useOptionalI18n } from "@/context/i18n-provider";
import { DocExamples } from "./tool-documentation";
import type { DocText, ToolDoc } from "./types";

/** All examples of a doc; an empty state when the tool has none. */
export function ExamplesPanel({ doc: initial }: { doc: ToolDoc }) {
  const doc = useToolDoc(initial);
  const { t, locale } = useOptionalI18n();
  const pick = (x: DocText) => (locale === "kh" && x.kh.trim() ? x.kh : x.en);
  const { basic, advanced } = doc.examples;
  if (basic.length === 0 && advanced.length === 0)
    return <EmptyState title={t("toolDocs.noExamples")} description={t("toolDocs.noExamplesHint")} />;
  return (
    <div className="space-y-8" data-testid="tool-examples">
      {basic.length > 0 && (
        <section className="space-y-3" aria-label={t("toolDocs.basicExamples")}>
          <h2 className="title-section">{t("toolDocs.basicExamples")}</h2>
          <DocExamples examples={basic} pick={pick} idPrefix="ex-basic" />
        </section>
      )}
      {advanced.length > 0 && (
        <section className="space-y-3" aria-label={t("toolDocs.advancedExamples")}>
          <h2 className="title-section">{t("toolDocs.advancedExamples")}</h2>
          <DocExamples examples={advanced} pick={pick} idPrefix="ex-advanced" />
        </section>
      )}
    </div>
  );
}
