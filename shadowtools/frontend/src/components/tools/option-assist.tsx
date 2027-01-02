"use client";

/* Help under an option that wants an expression, path or field name: fields found in the input, examples, syntax. */
import { createContext, useContext, useDeferredValue, useEffect, useMemo, useState } from "react";
import { useOptionalI18n } from "@/context/i18n-provider";
import {
  SYNTAX,
  assistKind,
  insertSuggestion,
  isCsvKind,
  isListKind,
  suggestCsv,
  suggestJson,
  type AssistKind,
  type Suggestions,
} from "@/lib/option-assist";
import { detectDelimiter, parseCsvPreview } from "./tool-assist";

export interface OptionInput {
  slug: string;
  /** The tool's first text input. */
  text: string;
  /** The first picked file, for tools that read CSV files. */
  file?: File;
}

const Context = createContext<OptionInput | null>(null);
export const OptionInputProvider = Context.Provider;
export const useOptionInput = () => useContext(Context);

const SEPARATORS: Record<string, string> = { comma: ",", semicolon: ";", tab: "\t", pipe: "|" };
const SHOWN = 8;

function useCsvHeader(file: File | undefined, delimiter: string): string[] | null {
  const [read, setRead] = useState<{ file: File; delimiter: string; header: string[] } | null>(null);
  useEffect(() => {
    if (!file) return;
    let live = true;
    void file
      .slice(0, 65536)
      .text()
      .then((raw) => {
        const text = raw.replace(/^\ufeff/, "");
        const rows = parseCsvPreview(text, SEPARATORS[delimiter] ?? detectDelimiter(text), 1);
        if (live) setRead({ file, delimiter, header: rows[0] ?? [] });
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [file, delimiter]);
  return read && read.file === file && read.delimiter === delimiter ? read.header : null;
}

interface Props {
  name: string;
  values: Record<string, unknown>;
  value: string;
  onPick: (next: string) => void;
  disabled?: boolean;
}

export function OptionAssist(props: Props) {
  const input = useOptionInput();
  const kind = input ? assistKind(input.slug, props.name, props.values) : null;
  return input && kind ? <Assist {...props} input={input} kind={kind} /> : null;
}

function Assist({ name, values, value, onPick, disabled, input, kind }: Props & { input: OptionInput; kind: AssistKind }) {
  const { t } = useOptionalI18n();
  const [all, setAll] = useState(false);
  const csv = isCsvKind(kind);
  const text = useDeferredValue(input.text);
  const header = useCsvHeader(csv ? input.file : undefined, String(values.delimiter ?? "auto"));
  const hasHeader = values.header !== false;
  const found = useMemo<Suggestions | null>(() => {
    if (csv) return header ? suggestCsv(header, hasHeader) : null;
    return text.trim() ? suggestJson(kind, text) : null;
  }, [csv, header, hasHeader, kind, text]);
  const empty = csv ? !input.file : !text.trim();
  const syntax = SYNTAX[kind];
  const group = csv ? "column" : kind === "expression" || kind === "condition" ? kind : syntax ? kind : isListKind(kind) ? "list" : "name";

  const pick = (item: string) => {
    const box = document.getElementById(`opt-${name}`) as HTMLInputElement | null;
    onPick(insertSuggestion(kind, value, item, found!, box?.selectionStart ?? value.length));
  };
  const chip = (item: string) => (
    <button
      key={item}
      type="button"
      disabled={disabled}
      onClick={() => pick(item)}
      className="max-w-full break-all rounded-md border border-border bg-muted/40 px-1.5 py-0.5 text-left font-mono text-xs text-foreground hover:bg-accent hover:text-accent-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50 coarse:min-h-[var(--touch-target)] coarse:px-2.5"
    >
      {item}
    </button>
  );
  const fields = found?.fields ?? [];
  const shown = all ? fields : fields.slice(0, SHOWN);

  return (
    <div className="min-w-0 space-y-1.5 text-xs" data-testid={`opt-assist-${name}`}>
      <p className="text-muted-foreground">{t(`optionAssist.explain.${group}`)}</p>
      {empty ? (
        <p className="text-muted-foreground">{t(csv ? "optionAssist.addFile" : "optionAssist.addInput")}</p>
      ) : !found ? (
        !csv && <p className="text-muted-foreground">{t("optionAssist.notJson")}</p>
      ) : !fields.length ? (
        <p className="text-muted-foreground">{t("optionAssist.noFields")}</p>
      ) : (
        <>
          <div role="group" aria-label={t("optionAssist.fields")} className="flex flex-wrap items-center gap-1">
            <span className="text-muted-foreground">{t("optionAssist.fields")}</span>
            {shown.map(chip)}
            {fields.length > SHOWN && (
              <button
                type="button"
                aria-expanded={all}
                onClick={() => setAll(!all)}
                className="rounded-md px-1.5 py-0.5 text-primary underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring coarse:min-h-[var(--touch-target)]"
              >
                {all ? t("optionAssist.less") : t("optionAssist.more", { count: fields.length - SHOWN })}
              </button>
            )}
          </div>
          {found.examples.length > 0 && (
            <div role="group" aria-label={t("optionAssist.examples")} className="flex flex-wrap items-center gap-1">
              <span className="text-muted-foreground">{t("optionAssist.examples")}</span>
              {found.examples.map((example) => (
                // An example replaces the whole box, so one click always leaves something that runs.
                <button
                  key={example}
                  type="button"
                  disabled={disabled}
                  onClick={() => onPick(example)}
                  className="max-w-full break-all rounded-md border border-primary/40 bg-primary/5 px-1.5 py-0.5 text-left font-mono text-xs text-foreground hover:bg-primary/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50 coarse:min-h-[var(--touch-target)] coarse:px-2.5"
                >
                  {example}
                </button>
              ))}
            </div>
          )}
        </>
      )}
      {syntax && (
        <details className="rounded-md">
          <summary className="cursor-pointer rounded-md text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring coarse:min-h-[var(--touch-target)]">
            {t("optionAssist.help")}
          </summary>
          <ul className="mt-1 space-y-1">
            {syntax.map(([code, key]) => (
              <li key={code} className="break-words">
                <code className="font-mono text-foreground">{code}</code>
                <span className="text-muted-foreground"> - {t(`optionAssist.syntax.${key}`)}</span>
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}
