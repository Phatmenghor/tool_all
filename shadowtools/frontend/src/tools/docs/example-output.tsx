/* The result of one example run: text, report, page source, file or figures, whatever the engine returned. */
"use client";

import { useEffect, useState } from "react";
import { Copy } from "lucide-react";
import { KeyValueReport, reportStyleFor } from "@/components/tools/key-value-report";
import { AppButton } from "@/components/custom/app-button";
import { showToast } from "@/components/shared/common/show-toast";
import { useOptionalI18n } from "@/context/i18n-provider";
import type { ClientToolOutput } from "@/tools/types";
import { showResultJson } from "@/workspace/lib/auto-format";
import type { CodeLanguage } from "@/workspace/lib/types";
import { DocCodeBlock } from "./doc-code-block";

const MAX_SHOWN = 20_000;

/** Object URL of a generated image, released when it changes. */
function useImageUrl(file: ClientToolOutput["file"]) {
  const [url, setUrl] = useState<string>();
  useEffect(() => {
    if (!file?.mime.startsWith("image/") || typeof URL.createObjectURL !== "function") return;
    const next = URL.createObjectURL(typeof file.content === "string" ? new Blob([file.content], { type: file.mime }) : file.content);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the URL exists only after the blob is made
    setUrl(next);
    return () => URL.revokeObjectURL(next);
  }, [file]);
  return url;
}

export function ExampleOutput({
  output,
  slug,
  language,
  minLines,
}: {
  output: ClientToolOutput;
  slug: string;
  language: CodeLanguage;
  /** Lines of the input beside it. */
  minLines?: number;
}) {
  const { t } = useOptionalI18n();
  const image = useImageUrl(output.file);
  const label = t("toolDocs.outputLabel");
  const raw = showResultJson(slug, output.text ?? output.html ?? (typeof output.file?.content === "string" ? output.file.content : ""));
  const report = !output.text && output.json ? output.json : null;
  const style = reportStyleFor(slug);

  const copyReport = async () => {
    try {
      await navigator.clipboard.writeText(JSON.stringify(report, null, 2));
    } catch {
      showToast.error(t("toolDocs.copyFailed"));
    }
  };

  if (!raw && !report && !output.file && !output.stats?.length)
    return <p className="text-sm text-muted-foreground">{t("toolDocs.noOutput")}</p>;
  return (
    <div className="min-w-0 space-y-2" data-testid="example-output">
      {report ? (
        <>
          <KeyValueReport data={report} friendly={style.friendly} swatches={style.swatches} />
          <AppButton variant="outline" size="sm" leftIcon={<Copy />} onClick={copyReport}>
            {t("toolDocs.copy")}
          </AppButton>
        </>
      ) : (
        raw && (
          <>
            <DocCodeBlock
              code={raw.slice(0, MAX_SHOWN)}
              language={output.html && !output.text ? "html" : language}
              label={label}
              minLines={minLines}
            />
            {raw.length > MAX_SHOWN && <p className="text-xs text-muted-foreground">{t("toolDocs.truncated")}</p>}
          </>
        )
      )}
      {image && (
        // eslint-disable-next-line @next/next/no-img-element -- a blob the engine just made
        <img src={image} alt={label} className="max-h-64 max-w-full rounded-xl border border-border bg-white p-2" />
      )}
      {output.file && <p className="break-all font-mono text-xs text-muted-foreground">{output.file.name}</p>}
      {!report && output.stats && output.stats.length > 0 && (
        <dl className="flex flex-wrap gap-x-5 gap-y-1 text-xs text-muted-foreground">
          {output.stats.map((s) => (
            <div key={s.label}>
              <dt className="inline font-medium">{s.label}: </dt>
              <dd className="inline">{s.value}</dd>
            </div>
          ))}
        </dl>
      )}
    </div>
  );
}
