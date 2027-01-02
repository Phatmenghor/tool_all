"use client";

/* Help for an option with a syntax or field names: one small button under the box; the modal shows
 * the data beside ready-to-run lines built from it, with their results, Copy and Use. */
import { createContext, useContext, useDeferredValue, useEffect, useMemo, useState } from "react";
import { Check, Copy } from "lucide-react";
import { AppButton, AppModal, AppModalBody, AppModalHeader } from "@/components/custom";
import { copyText } from "@/components/shared/common/copy-text";
import { useOptionalI18n } from "@/context/i18n-provider";
import {
  assistKind,
  fallbackSample,
  insertSuggestion,
  isCsvKind,
  isListKind,
  suggestCsv,
  suggestJson,
  type AssistKind,
  type Row,
  type RowGroup,
  type Suggestions,
} from "@/lib/option-assist";
import { helpTopic, type HelpTopic } from "@/lib/option-help";
import { rowResult } from "@/lib/option-result";
import type { ClientToolOutput } from "@/tools/types";
import { detectDelimiter, parseCsvPreview } from "./tool-assist";

export interface OptionInput {
  slug: string;
  /** The tool's first text input. */
  text: string;
  /** The option that input is, when it is one of the options. */
  inputName?: string;
  /** The first picked file, for tools that read CSV files. */
  file?: File;
  /** What the tool's Sample button fills in (the CSV text for CSV tools). */
  sample?: string;
  /** Puts this data into the tool's input. */
  useData?: (data: string) => void;
  /** Runs the tool's engine with some options replaced. Absent for tools that work on files. */
  run?: (options: Record<string, unknown>, text: string) => Promise<ClientToolOutput>;
}

const Context = createContext<OptionInput | null>(null);
export const OptionInputProvider = Context.Provider;
export const useOptionInput = () => useContext(Context);

const SEPARATORS: Record<string, string> = { comma: ",", semicolon: ";", tab: "\t", pipe: "|" };
const GROUP_SHOWN = 4;
const MAX_RUN_CHARS = 200_000;
const GROUPS: RowGroup[] = ["pick", "compare", "calculate", "text", "check", "combine", "sort"];
const NO_LIGATURES = "[font-feature-settings:'liga'_0,'calt'_0] [font-variant-ligatures:none]";

function useCsvHeader(source: File | string | undefined, delimiter: string): string[] | null {
  const [read, setRead] = useState<{ source: File | string; delimiter: string; header: string[] } | null>(null);
  useEffect(() => {
    if (!source) return;
    let live = true;
    void Promise.resolve(typeof source === "string" ? source : source.slice(0, 65536).text())
      .then((raw) => {
        const text = raw.replace(/^\ufeff/, "");
        const rows = parseCsvPreview(text, SEPARATORS[delimiter] ?? detectDelimiter(text), 1);
        if (live) setRead({ source, delimiter, header: rows[0] ?? [] });
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [source, delimiter]);
  return read && read.source === source && read.delimiter === delimiter ? read.header : null;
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

interface AssistProps extends Props {
  input: OptionInput;
  kind: AssistKind | null;
  help: HelpTopic | null;
}

function Assist(props: AssistProps) {
  const { t } = useOptionalI18n();
  const [open, setOpen] = useState(false);

  return (
    <div className="flex min-w-0 text-xs" data-testid={`opt-assist-${props.name}`}>
      <AppButton
        type="button"
        variant="link"
        size="sm"
        aria-haspopup="dialog"
        onClick={() => setOpen(true)}
        className="h-auto px-0.5 py-0.5 text-xs coarse:min-h-[var(--touch-target)]"
      >
        {t("optionAssist.howTo")}
      </AppButton>
      {open && <HelpModal {...props} onClose={() => setOpen(false)} />}
    </div>
  );
}

function HelpModal({ name, label, values, value, onPick, disabled, input, kind, help, onClose }: AssistProps & { onClose: () => void }) {
  const { t } = useOptionalI18n();
  const csv = kind !== null && isCsvKind(kind);
  const text = useDeferredValue(input.text);
  const header = useCsvHeader(csv ? input.file : undefined, String(values.delimiter ?? "auto"));
  const hasHeader = values.header !== false;
  const own = useMemo<Suggestions | null>(() => {
    if (!kind) return null;
    if (csv) return header ? suggestCsv(header, hasHeader) : null;
    return text.trim() ? suggestJson(kind, text) : null;
  }, [csv, header, hasHeader, kind, text]);
  // The option that is itself the input (a cron line, a list of colours) has no separate data to show.
  const hasData = input.inputName !== name && (input.sample !== undefined || kind !== null);

  const mine = csv ? Boolean(own?.fields.length) : Boolean(input.text.trim()) && (!kind || Boolean(own?.rows.length));
  const backup = kind && !csv ? fallbackSample(kind) : "";
  const toolSample = input.sample?.trim() ? input.sample : "";
  const sample = useMemo(
    () => (kind && !csv && !(toolSample && suggestJson(kind, toolSample)?.rows.length) ? backup : toolSample),
    [backup, csv, kind, toolSample],
  );
  const data = !hasData ? "" : mine ? (csv ? "" : input.text) : sample;

  const sampleHeader = useCsvHeader(csv && !mine ? sample : undefined, String(values.delimiter ?? "auto"));
  const found = useMemo<Suggestions | null>(() => {
    if (!kind) return null;
    if (mine) return own;
    if (csv) return sampleHeader ? suggestCsv(sampleHeader, values.header !== false) : null;
    return suggestJson(kind, data);
  }, [csv, data, kind, mine, own, sampleHeader, values.header]);

  const rows: Row[] = useMemo(
    () => (help ? help.rows.map(([code, desc]) => ({ code, desc, group: "pick" as const })) : (found?.rows ?? [])),
    [found, help],
  );

  const codes = useMemo(() => [...rows.map((r) => r.code), value].filter(Boolean), [rows, value]);
  const results = useResults(codes, input, name, data, csv);
  const group = help
    ? help.explain
    : kind === "expression" || kind === "condition" || kind === "jsonpath" || kind === "jmespath" || kind === "pointer"
      ? kind
      : csv || kind === "column"
        ? "column"
        : isListKind(kind!)
          ? "list"
          : "name";
  const current = value ? results.get(value) : undefined;
  const someRun = rows.some((r) => results.get(r.code)?.failed === false);
  const apply = (code: string) => onPick(kind && isListKind(kind) && found ? insertSuggestion(kind, value, code, found) : code);

  return (
    <AppModal
      open
      onClose={onClose}
      size={hasData && data ? "3xl" : "lg"}
      className="max-sm:h-[100dvh] max-sm:max-h-[100dvh] max-sm:rounded-t-none"
    >
      <AppModalHeader title={label} description={t(`optionAssist.explain.${group}`)} />
      <div className="shrink-0 border-b border-border/80 px-4 py-2 text-sm sm:px-6">
        <p className="text-xs text-muted-foreground">{t("optionAssist.current")}</p>
        <output
          data-testid="opt-assist-value"
          className={`block max-h-20 overflow-auto whitespace-pre-wrap break-all font-mono ${NO_LIGATURES}`}
        >
          {value || t("optionAssist.emptyValue")}
        </output>
        {current && <Result text={current.text} failed={current.failed} />}
      </div>
      <AppModalBody className="px-4 text-sm sm:px-6">
        <div className={data ? "grid min-w-0 gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]" : "min-w-0"}>
          {data && (
            <section aria-label={t("optionAssist.yourData")} className="min-w-0 space-y-2 self-start lg:sticky lg:top-0">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-xs font-semibold text-muted-foreground">
                  {t(mine ? "optionAssist.yourData" : "optionAssist.sampleData")}
                </h3>
                {!mine && input.useData && (
                  <AppButton type="button" variant="outline" size="sm" disabled={disabled} onClick={() => input.useData!(sample)}>
                    {t("optionAssist.useData")}
                  </AppButton>
                )}
              </div>
              <pre
                tabIndex={0}
                className={`max-h-40 overflow-auto rounded-lg border border-border bg-muted/30 p-2 font-mono text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring lg:max-h-[50vh] ${NO_LIGATURES}`}
              >
                {data.slice(0, 5000)}
              </pre>
            </section>
          )}
          <div className="min-w-0 space-y-4">
            {GROUPS.map((g) => ({
              g,
              // A line the engine refuses on this data is not worth offering.
              lines: rows.filter((r) => r.group === g && !(someRun && results.get(r.code)?.failed)),
            }))
              .filter(({ lines }) => lines.length > 0)
              .map(({ g, lines }, i) => (
                <Group
                  key={g}
                  heading={help ? t("optionAssist.group.examples") : t(`optionAssist.group.${g}`)}
                  rows={lines}
                  // The first group is the one people start with, so all of it shows.
                  startOpen={i === 0}
                  results={results}
                  onUse={apply}
                  disabled={disabled}
                />
              ))}
            {!rows.length && <p className="text-muted-foreground">{t("optionAssist.noFields")}</p>}
          </div>
        </div>
      </AppModalBody>
    </AppModal>
  );
}

type Results = Map<string, { text: string; failed: boolean }>;

/** The engine's answer for every line, worked out one after another while the modal is open. */
function useResults(codes: string[], input: OptionInput, name: string, data: string, csv: boolean): Results {
  const { t } = useOptionalI18n();
  const [results, setResults] = useState<{ data: string; map: Results }>({ data: "", map: new Map() });
  const { run, slug, inputName } = input;
  const key = JSON.stringify(codes);
  useEffect(() => {
    if (!run || csv || data.length > MAX_RUN_CHARS) return;
    let live = true;
    void (async () => {
      const map: Results = new Map();
      for (const code of (JSON.parse(key) as string[]).slice(0, 60)) {
        const options: Record<string, unknown> = { [name]: code };
        if (inputName && inputName !== name) options[inputName] = data;
        try {
          const out = rowResult(slug, name, await run(options, name === inputName ? code : data));
          if (out !== null) map.set(code, { text: out || t("optionAssist.noMatch"), failed: false });
        } catch (e) {
          map.set(code, { text: e instanceof Error ? e.message : String(e), failed: true });
        }
        if (!live) return;
      }
      setResults({ data, map });
    })();
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `run` and `t` change on every render; the lines and data decide
  }, [key, data, slug, name, inputName, csv]);
  return results.data === data ? results.map : new Map();
}

function Result({ text, failed }: { text: string; failed: boolean }) {
  return (
    <p className={`truncate font-mono text-xs ${NO_LIGATURES} ${failed ? "text-destructive" : "text-muted-foreground"}`} title={text}>
      → {text}
    </p>
  );
}

function Group({
  heading,
  rows,
  results,
  onUse,
  disabled,
  startOpen,
}: {
  heading: string;
  rows: Row[];
  startOpen?: boolean;
  results: Results;
  onUse: (code: string) => void;
  disabled?: boolean;
}) {
  const { t } = useOptionalI18n();
  const [all, setAll] = useState(Boolean(startOpen));
  const [copied, setCopied] = useState("");
  if (!rows.length) return null;
  return (
    <section aria-label={heading} className="min-w-0 space-y-1.5">
      <h3 className="text-xs font-semibold text-muted-foreground">{heading}</h3>
      <ul className="divide-y divide-border/60 rounded-lg border border-border">
        {(all ? rows : rows.slice(0, GROUP_SHOWN)).map((r) => {
          const result = results.get(r.code);
          return (
            <li key={r.code} className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1.5 px-3 py-2">
              <div className="min-w-0 flex-1 basis-48 space-y-0.5">
                <code
                  className={`inline-block max-w-full whitespace-pre-wrap break-all rounded-md bg-muted px-1.5 py-0.5 font-mono text-xs text-foreground ${NO_LIGATURES}`}
                >
                  {r.code}
                </code>
                <p className="text-xs text-muted-foreground">{t(`optionAssist.row.${r.desc}`)}</p>
                {result && <Result text={result.text} failed={result.failed} />}
              </div>
              <div className="ml-auto flex shrink-0 gap-1.5">
                <AppButton
                  type="button"
                  variant="ghost"
                  size="sm"
                  aria-label={`${t("optionAssist.copy")} ${r.code}`}
                  onClick={() => void copyText(r.code).then((ok) => ok && setCopied(r.code))}
                  leftIcon={copied === r.code ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                >
                  {t(copied === r.code ? "optionAssist.copied" : "optionAssist.copy")}
                </AppButton>
                <AppButton
                  type="button"
                  variant="outline"
                  size="sm"
                  aria-label={`${t("optionAssist.use")} ${r.code}`}
                  disabled={disabled}
                  onClick={() => onUse(r.code)}
                >
                  {t("optionAssist.use")}
                </AppButton>
              </div>
            </li>
          );
        })}
      </ul>
      {!startOpen && rows.length > GROUP_SHOWN && (
        <AppButton type="button" variant="link" size="sm" aria-expanded={all} onClick={() => setAll(!all)} className="h-auto p-0 text-xs">
          {all ? t("optionAssist.less") : t("optionAssist.more", { count: rows.length - GROUP_SHOWN })}
        </AppButton>
      )}
    </section>
  );
}
