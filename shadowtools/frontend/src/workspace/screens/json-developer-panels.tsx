"use client";

/* Result views and one input panel for the JSON and developer families: a tree or table of the input JSON, a coloured change/validation report,
 * a picture or PDF preview, and a text box that can also open a binary file as Base64. */
import { reportLineText } from "@/components/tools/report-text";
import { FileUp } from "lucide-react";
import { AppButton, AppFileInput } from "@/components/custom";
import { useEffect, useRef, type ReactNode } from "react";
import { toast } from "sonner";
import { useOptionalI18n } from "@/context/i18n-provider";
import { cn } from "@/lib/utils";
import { MAX_JSON_CHARS, parseJson, tableCell, type J } from "@/tools/client/json/core";
import type { jsonTablePage } from "@/tools/client/json/table";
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
  add: "bg-success/10 text-success",
  del: "bg-destructive/10 text-destructive",
  chg: "bg-warning/10 text-warning",
  bad: "bg-destructive/10 text-destructive",
  plain: "",
};

/** Report text with the first line marked valid or invalid. */
export function ReportLines({ text }: { text: string }) {
  const { t } = useOptionalI18n();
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
                    ? "bg-success/10 font-medium text-success"
                    : "bg-destructive/10 font-medium text-destructive"),
                i === 0 && !status && lineTone(l, invalid) === "plain" && "font-medium",
              )}
            >
              {(valid || invalid ? reportLineText(t, l) : l) || " "}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function ResultTable({ table }: { table: ReturnType<typeof jsonTablePage> }) {
  const { t, locale } = useOptionalI18n();
  const { columns, rows, total, from, to, page, pages } = table;
  if (!rows.length || !columns.length)
    return <Note>{locale === "kh" ? "គ្មានជួរដេកត្រូវបង្ហាញទេ។" : "No rows to display."}</Note>;

  const data = {
    columns,
    rows: rows.map((row) => Object.fromEntries(columns.map((column) => [column, tableCell(row, column)]))),
    truncated: false,
  };
  return (
    <div className="flex h-full min-h-0 min-w-0 flex-col">
      <div className="min-h-0 min-w-0 flex-1">
        <TableView key={JSON.stringify(columns)} data={data} />
      </div>
      <p className="shrink-0 border-t border-border/60 px-3 py-1 text-xs tabular-nums text-muted-foreground" data-testid="table-rows">
        {t("studio.json.rows", { from, to, total, page, pages })}
      </p>
    </div>
  );
}

function InputTree({ text, depth }: { text: string; depth: number }) {
  const { t } = useOptionalI18n();
  let value: J;
  try {
    value = parseJson(text).value;
  } catch {
    return <Note>{t("studio.json.needObject")}</Note>;
  }
  return <TreeView value={value} openDepth={depth} />;
}

function useExtraViews(p: LayoutProps, kind: ExtraKind, label: string): ExtraView[] {
  const { t } = useOptionalI18n();
  const out = p.runner.output;
  const common = { label, first: true };
  if (kind === "tree") {
    const depth = Number(p.session.values.depth || 6);
    return [{ ...common, id: "input-tree", render: () => <InputTree text={firstInput(p)} depth={depth} /> }];
  }
  if (kind === "table") {
    const table = out?.meta?.table as ReturnType<typeof jsonTablePage> | undefined;
    return table ? [{ ...common, id: "input-table", render: () => <ResultTable table={table} /> }] : [];
  }
  if (kind === "report") {
    return [{ ...common, id: "report-lines", render: () => <ReportLines text={out?.text ?? ""} /> }];
  }
  const file = out?.file;
  return [
    {
      ...common,
      id: "file-view",
      render: () =>
        file?.content instanceof Blob ? (
          <FilePreview blob={file.content} name={file.name} mime={file.mime} />
        ) : (
          <Note>{t("studio.empty.manual")}</Note>
        ),
    },
  ];
}

function ExtraOutput(p: LayoutProps & { kind: ExtraKind; labelKey: string }) {
  const { t } = useOptionalI18n();
  const { kind, labelKey, ...rest } = p;
  const views = useExtraViews(rest, kind, t(labelKey));
  return <ResultPane {...rest} extraViews={views} defaultView={views[0]?.id} />;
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
  const upload = useRef(0);
  const value = spec ? p.session.inputText(spec.id) : "";
  const resetCount = p.session.resetCount;
  useEffect(() => () => { upload.current += 1; }, [value, resetCount]);
  if (!spec) return null;
  const kh = locale === "kh";
  const field = spec.kind === "field" ? spec.field : null;
  const format = p.detail.tool.slug === "bson-to-json" ? "BSON" : "MessagePack";
  const label = kh ? `${format} ជា Base64 ឬ hex` : `${format} as Base64 or hex`;
  const prefix = "data:application/octet-stream;base64,";
  const maxBytes = Math.floor((MAX_JSON_CHARS - prefix.length) / 4) * 3;
  const size = new Intl.NumberFormat(kh ? "km" : "en").format(maxBytes);
  const hint = kh ? `ឯកសារអតិបរមា ${size} បៃ។` : `Maximum file size ${size} bytes.`;
  const placeholder = field ? (kh && field.placeholderKh?.trim() ? field.placeholderKh : field.placeholder) : undefined;
  const accept = (p.detail.definition.files?.accept ?? []).join(",");

  const open = async (f: File | undefined) => {
    if (!f) return;
    const request = ++upload.current;
    if (f.size > maxBytes) {
      toast.error(hint);
      return;
    }
    try {
      const bytes = new Uint8Array(await f.arrayBuffer());
      if (request === upload.current) p.session.setInputText(spec.id, prefix + toBase64(bytes));
    } catch {
      if (request === upload.current) toast.error(t("studio.fileUnreadable"));
    }
  };

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="min-h-0 flex-1">
        <InputEditor
          id={spec.id.replace(/[^a-z0-9-]/gi, "-")}
          label={label}
          value={value}
          onChange={(v) => {
            upload.current += 1;
            p.session.setInputText(spec.id, v);
          }}
          language="text"
          hideUpload
          placeholder={placeholder}
          onSample={p.onSample ?? undefined}
          maxChars={MAX_JSON_CHARS}
        />
      </div>
      <div className="flex shrink-0 flex-wrap items-center gap-2 border-t border-border/60 px-3 py-1.5 text-xs text-muted-foreground">
        <AppFileInput
          ref={fileRef}
          className="hidden"
          accept={accept}
          data-testid="binary-file-input"
          onFiles={(files) => void open(files[0])}
        />
        <AppButton type="button" variant="outline" size="sm" onClick={() => fileRef.current?.click()} data-testid="binary-file-open">
          <FileUp aria-hidden="true" />
          {t("studio.json.openBinary")}
        </AppButton>
        <span>{hint}</span>
      </div>
    </div>
  );
}
