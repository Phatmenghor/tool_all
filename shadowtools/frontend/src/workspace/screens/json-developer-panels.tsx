"use client";

/* Result views and one input panel for the JSON and developer families: a tree or table of the input JSON, a coloured change/validation report,
 * a picture or PDF preview, and a text box that can also open a binary file as Base64. */
import { FileUp } from "lucide-react";
import { useMemo, useRef, type ReactNode } from "react";
import { toast } from "sonner";
import { useOptionalI18n } from "@/context/i18n-provider";
import { cn } from "@/lib/utils";
import { MAX_TEXT } from "../hooks/use-tool-runner";
import { tryParseJson, type TableData } from "../lib/json-views";
import type { LayoutProps } from "../lib/types";
import { InputEditor } from "../panels/input-editor";
import { ResultPane, type ExtraView } from "../panels/result-pane";
import { FilePreview } from "../viewers/file-preview";
import { TableView } from "../viewers/table-view";
import { TreeView } from "../viewers/tree-view";

export type ExtraKind = "tree" | "table" | "report" | "file";

const firstInput = (p: LayoutProps) => (p.shape.inputs[0] ? p.session.inputText(p.shape.inputs[0].id) : "");

function Note({ children }: { children: ReactNode }) {
  return (
    <p className="p-4 text-sm text-muted-foreground" role="status">
      {children}
    </p>
  );
}

/** One status or change line is coloured by its first marker: + added, - removed, ~ changed, ! attention. */
export function lineTone(line: string, invalid: boolean): "add" | "del" | "chg" | "bad" | "plain" {
  if (/^\+ /.test(line)) return "add";
  if (/^- /.test(line)) return "del";
  if (/^[~!] /.test(line)) return "chg";
  if (invalid && /^\$/.test(line)) return "bad";
  return "plain";
}

const TONE: Record<ReturnType<typeof lineTone>, string> = {
  add: "bg-emerald-500/10 text-emerald-800 dark:text-emerald-300",
  del: "bg-destructive/10 text-destructive",
  chg: "bg-amber-500/10 text-amber-800 dark:text-amber-300",
  bad: "bg-destructive/10 text-destructive",
  plain: "",
};

export function ReportLines({ text }: { text: string }) {
  const lines = text.replace(/\n+$/, "").split("\n");
  const head = lines[0] ?? "";
  const valid = /^valid\b/i.test(head);
  const invalid = /^invalid\b/i.test(head);
  return (
    <div className="h-full overflow-auto bg-background py-1 font-mono text-[13px]" data-testid="report-lines">
      <div style={{ minWidth: "max-content" }}>
        {lines.map((l, i) => {
          const status = i === 0 && (valid || invalid);
          return (
            <div
              key={i}
              data-tone={status ? (valid ? "ok" : "bad") : lineTone(l, invalid)}
              className={cn(
                "whitespace-pre px-3 leading-6",
                TONE[lineTone(l, invalid)],
                status &&
                  (valid
                    ? "bg-emerald-500/10 font-semibold text-emerald-800 dark:text-emerald-300"
                    : "bg-destructive/10 font-semibold text-destructive"),
                i === 0 && !status && lineTone(l, invalid) === "plain" && "font-semibold",
              )}
            >
              {l || " "}
            </div>
          );
        })}
      </div>
    </div>
  );
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

function flat(v: Record<string, unknown>, prefix = "", out: Record<string, unknown> = {}): Record<string, unknown> {
  for (const [k, x] of Object.entries(v)) {
    if (isObj(x) && Object.keys(x).length) flat(x, `${prefix}${k}.`, out);
    else out[`${prefix}${k}`] = x;
  }
  return out;
}
const cell = (v: unknown): string => (v === undefined || v === null ? "" : typeof v === "object" ? JSON.stringify(v) : String(v));

/** The table of a JSON list the way the tool's own options describe it: nested keys as dotted columns, then search, sort and page. */
export function buildTable(value: unknown, o: { search?: unknown; sortBy?: unknown; order?: unknown; pageSize?: unknown; page?: unknown }) {
  const items: unknown[] = Array.isArray(value)
    ? value
    : isObj(value)
      ? Object.entries(value).map(([key, v]) => ({ key, value: v }))
      : [value];
  const columns: string[] = [];
  const rows = items.map((it) => {
    const f = isObj(it) ? flat(it) : { value: it };
    for (const k of Object.keys(f)) if (!columns.includes(k)) columns.push(k);
    return f;
  });
  const q = String(o.search ?? "").toLowerCase();
  let list = rows.filter((r) => !q || Object.values(r).some((v) => cell(v).toLowerCase().includes(q)));
  const by = String(o.sortBy ?? "").trim();
  if (by && columns.includes(by)) {
    const dir = o.order === "desc" ? -1 : 1;
    list = [...list].sort((a, b) => {
      const x = a[by] ?? null;
      const y = b[by] ?? null;
      return (typeof x === "number" && typeof y === "number" ? x - y : cell(x).localeCompare(cell(y))) * dir;
    });
  }
  const size = Math.min(1000, Math.max(1, Math.floor(Number(o.pageSize)) || 20));
  const pages = Math.max(1, Math.ceil(list.length / size));
  const page = Math.min(pages, Math.max(1, Math.floor(Number(o.page)) || 1));
  const slice = list.slice((page - 1) * size, page * size);
  const data: TableData = { columns, rows: slice.map((r) => Object.fromEntries(columns.map((c) => [c, cell(r[c])]))), truncated: false };
  return { data, total: list.length, from: list.length ? (page - 1) * size + 1 : 0, to: (page - 1) * size + slice.length, page, pages };
}

function InputTable({ text, values }: { text: string; values: Record<string, unknown> }) {
  const { t } = useOptionalI18n();
  const parsed = useMemo(() => tryParseJson(text), [text]);
  const built = useMemo(() => (parsed.ok ? buildTable(parsed.value, values) : null), [parsed, values]);
  if (!built || built.data.columns.length === 0) return <Note>{t("studio.json.needList")}</Note>;
  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="min-h-0 flex-1">
        <TableView data={built.data} />
      </div>
      <p className="shrink-0 border-t border-border/60 px-3 py-1 text-xs tabular-nums text-muted-foreground" data-testid="table-rows">
        {t("studio.json.rows", { from: built.from, to: built.to, total: built.total, page: built.page, pages: built.pages })}
      </p>
    </div>
  );
}

function useExtraViews(p: LayoutProps, kind: ExtraKind, label: string): ExtraView[] {
  const { t } = useOptionalI18n();
  const text = firstInput(p);
  const out = p.runner.output;
  // The tool's own "open levels" option, when it has one, sets how much of the tree starts open.
  const asked = Number(p.session.values.depth);
  const depth = Number.isFinite(asked) && asked > 0 ? asked : 2;
  const values = p.session.values;
  return useMemo(() => {
    if (kind === "tree") {
      return [
        {
          id: "input-tree",
          label,
          first: true,
          render: () => {
            const parsed = tryParseJson(text);
            return parsed.ok && typeof parsed.value === "object" && parsed.value !== null ? (
              <TreeView value={parsed.value} openDepth={depth} />
            ) : (
              <Note>{t("studio.json.needObject")}</Note>
            );
          },
        },
      ];
    }
    if (kind === "table") {
      return [
        {
          id: "input-table",
          label,
          first: true,
          render: () => <InputTable text={text} values={values} />,
        },
      ];
    }
    if (kind === "report") {
      return [{ id: "report-lines", label, first: true, render: () => <ReportLines text={out?.text ?? ""} /> }];
    }
    return [
      {
        id: "file-view",
        label,
        first: true,
        render: () =>
          out?.file && out.file.content instanceof Blob ? (
            <FilePreview blob={out.file.content} name={out.file.name} mime={out.file.mime} />
          ) : (
            <Note>{t("studio.empty.manual")}</Note>
          ),
      },
    ];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kind, label, text, out, depth, values]);
}

function ExtraOutput(p: LayoutProps & { kind: ExtraKind; labelKey: string }) {
  const { t } = useOptionalI18n();
  const { kind, labelKey, ...rest } = p;
  const views = useExtraViews(rest, kind, t(labelKey));
  return <ResultPane {...rest} extraViews={views} defaultView={views[0].id} />;
}

/** An output panel with one extra first tab. */
export const extraOutput = (kind: ExtraKind, labelKey: string) =>
  function Output(p: LayoutProps) {
    return <ExtraOutput {...p} kind={kind} labelKey={labelKey} />;
  };

/** Base64 of a binary file, so formats that are not text (BSON, MessagePack) can be opened from disk. */
export function toBase64(bytes: Uint8Array): string {
  let bin = "";
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}

/** The usual text box plus a button that opens a binary file and writes it into the box as Base64. */
export function BinaryTextInput(p: LayoutProps) {
  const { t, locale } = useOptionalI18n();
  const spec = p.shape.inputs[0];
  const fileRef = useRef<HTMLInputElement>(null);
  if (!spec) return null;
  const kh = locale === "kh";
  const field = spec.kind === "field" ? spec.field : null;
  const label = (field && (kh && field.labelKh?.trim() ? field.labelKh : field.label)) || t("studio.input");
  const placeholder = field ? (kh && field.placeholderKh?.trim() ? field.placeholderKh : field.placeholder) : undefined;
  const accept = (p.detail.definition.files?.accept ?? []).join(",");

  const open = async (f: File | undefined) => {
    if (!f) return;
    if (f.size > 5 * 1024 * 1024) {
      toast.error(t("studio.fileTooBig", { mb: 5 }));
      return;
    }
    try {
      p.session.setInputText(spec.id, toBase64(new Uint8Array(await f.arrayBuffer())));
    } catch {
      toast.error(t("studio.fileUnreadable"));
    }
  };

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="min-h-0 flex-1">
        <InputEditor
          id={spec.id.replace(/[^a-z0-9-]/gi, "-")}
          label={label}
          value={p.session.inputText(spec.id)}
          onChange={(v) => p.session.setInputText(spec.id, v)}
          language="text"
          hideUpload
          placeholder={placeholder}
          onSample={p.onSample ?? undefined}
          maxChars={MAX_TEXT}
        />
      </div>
      <div className="flex shrink-0 items-center gap-2 border-t border-border/60 px-3 py-1.5 text-xs text-muted-foreground">
        <input
          ref={fileRef}
          type="file"
          hidden
          accept={accept}
          data-testid="binary-file-input"
          onChange={(e) => {
            void open(e.target.files?.[0]);
            e.target.value = "";
          }}
        />
        <button
          type="button"
          onClick={() => fileRef.current?.click()}
          data-testid="binary-file-open"
          className="inline-flex h-7 items-center gap-1.5 rounded-md border border-border bg-background px-2.5 font-medium text-foreground outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-primary/40"
        >
          <FileUp className="h-3.5 w-3.5" aria-hidden="true" />
          {t("studio.json.openBinary")}
        </button>
        <span>{t("studio.json.openBinaryHint")}</span>
      </div>
    </div>
  );
}
