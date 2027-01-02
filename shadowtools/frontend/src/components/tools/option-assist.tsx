"use client";

/* Help for an option with a syntax or field names: one small button (and a few field chips) under the box, the rest in a modal. */
import { createContext, useContext, useDeferredValue, useEffect, useMemo, useState } from "react";
import { AppButton, AppModal, AppModalBody, AppModalHeader } from "@/components/custom";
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
import { helpTopic, type HelpTopic } from "@/lib/option-help";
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
const INLINE = 3;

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
  label: string;
  values: Record<string, unknown>;
  value: string;
  onPick: (next: string) => void;
  disabled?: boolean;
}

export function OptionAssist(props: Props) {
  const input = useOptionInput();
  const kind = input ? assistKind(input.slug, props.name, props.values) : null;
  const help = input ? helpTopic(input.slug, props.name) : null;
  return input && (kind || help) ? <Assist {...props} input={input} kind={kind} help={help} /> : null;
}

const CHIP =
  "max-w-full rounded-md border px-1.5 py-0.5 text-left font-mono text-xs text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50 coarse:min-h-[var(--touch-target)] coarse:px-2.5";
const FIELD_CHIP = `${CHIP} border-border bg-muted/40 hover:bg-accent hover:text-accent-foreground`;
const EXAMPLE_CHIP = `${CHIP} whitespace-pre-wrap break-all border-primary/40 bg-primary/5 hover:bg-primary/15`;

function Assist({
  name,
  label,
  values,
  value,
  onPick,
  disabled,
  input,
  kind,
  help,
}: Props & { input: OptionInput; kind: AssistKind | null; help: HelpTopic | null }) {
  const { t } = useOptionalI18n();
  const [open, setOpen] = useState(false);
  const csv = kind !== null && isCsvKind(kind);
  const text = useDeferredValue(input.text);
  const header = useCsvHeader(csv ? input.file : undefined, String(values.delimiter ?? "auto"));
  const hasHeader = values.header !== false;
  const found = useMemo<Suggestions | null>(() => {
    if (!kind) return null;
    if (csv) return header ? suggestCsv(header, hasHeader) : null;
    return text.trim() ? suggestJson(kind, text) : null;
  }, [csv, header, hasHeader, kind, text]);
  const empty = csv ? !input.file : !text.trim();
  const syntax = help?.syntax ?? (kind ? SYNTAX[kind] : undefined);
  const group = help
    ? help.explain
    : csv
      ? "column"
      : kind === "expression" || kind === "condition"
        ? kind
        : syntax
          ? kind!
          : isListKind(kind!)
            ? "list"
            : "name";
  const fields = found?.fields ?? [];
  const examples = help?.examples ?? found?.examples ?? [];

  const chip = (item: string, short = false) => (
    <button
      key={item}
      type="button"
      disabled={disabled}
      onClick={() => {
        const box = document.getElementById(`opt-${name}`) as HTMLInputElement | null;
        onPick(insertSuggestion(kind!, value, item, found!, box?.selectionStart ?? value.length));
      }}
      className={`${FIELD_CHIP} ${short ? "shrink-0 whitespace-nowrap" : "break-all"}`}
    >
      {item}
    </button>
  );

  return (
    <div className="flex min-w-0 items-center gap-1 overflow-x-auto py-0.5 text-xs" data-testid={`opt-assist-${name}`}>
      <AppButton
        type="button"
        variant="link"
        size="sm"
        aria-haspopup="dialog"
        onClick={() => setOpen(true)}
        className="h-auto shrink-0 px-0.5 py-0.5 text-xs coarse:min-h-[var(--touch-target)]"
      >
        {t("optionAssist.howTo")}
      </AppButton>
      {fields.slice(0, INLINE).map((item) => chip(item, true))}
      <AppModal open={open} onClose={() => setOpen(false)} size="lg">
        <AppModalHeader title={label} description={t(`optionAssist.explain.${group}`)} />
        <AppModalBody className="space-y-4 text-sm">
          <div>
            <p className="text-xs text-muted-foreground">{t("optionAssist.current")}</p>
            <output
              data-testid="opt-assist-value"
              className="block max-h-32 overflow-auto whitespace-pre-wrap break-all rounded-md border border-border bg-muted/30 px-2 py-1.5 font-mono"
            >
              {value || t("optionAssist.emptyValue")}
            </output>
          </div>
          {examples.length > 0 && (
            <div role="group" aria-label={t("optionAssist.examples")} className="space-y-1">
              <p className="text-xs text-muted-foreground">{t("optionAssist.examples")}</p>
              <div className="flex flex-wrap gap-1.5">
                {examples.map((example) => (
                  // An example replaces the whole box, so one click always leaves something that runs.
                  <button key={example} type="button" disabled={disabled} onClick={() => onPick(example)} className={EXAMPLE_CHIP}>
                    {example}
                  </button>
                ))}
              </div>
            </div>
          )}
          {kind &&
            (empty ? (
              <p className="text-muted-foreground">{t(csv ? "optionAssist.addFile" : "optionAssist.addInput")}</p>
            ) : !found ? (
              !csv && <p className="text-muted-foreground">{t("optionAssist.notJson")}</p>
            ) : !fields.length ? (
              <p className="text-muted-foreground">{t("optionAssist.noFields")}</p>
            ) : (
              <div role="group" aria-label={t("optionAssist.fields")} className="space-y-1">
                <p className="text-xs text-muted-foreground">{t("optionAssist.fields")}</p>
                <div className="flex flex-wrap gap-1.5">{fields.map((item) => chip(item))}</div>
              </div>
            ))}
          {syntax && (
            <div className="space-y-1">
              <p className="text-xs text-muted-foreground">{t("optionAssist.help")}</p>
              <ul className="space-y-1">
                {syntax.map(([code, key]) => (
                  <li key={code} className="break-words">
                    <code className="break-all font-mono text-foreground">{code}</code>
                    <span className="text-muted-foreground"> - {t(`optionAssist.syntax.${key}`)}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </AppModalBody>
      </AppModal>
    </div>
  );
}
