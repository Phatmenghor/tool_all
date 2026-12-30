"use client";

/* YAML-specific result views using the shared workspace pane and UI kit. */
import { Check, CheckCircle2, Copy } from "lucide-react";
import { useState } from "react";
import { AppButton, AppDownloadMenu, AppSimpleTable } from "@/components/custom";
import { copyText } from "@/components/shared/common/copy-text";
import { useOptionalI18n } from "@/context/i18n-provider";
import type { TreeNode } from "@/tools/client/yaml/core/ast";
import type { DiffLine } from "../../lib/json-views";
import type { LayoutProps } from "../../lib/types";
import { ResultPane } from "../../panels/result-pane";
import { Line } from "../../viewers/code-view";
import { DiffView } from "../../viewers/diff-view";

const queryMatchSlugs = new Set(["yaml-path-tester", "yaml-path-generator", "yaml-value-extractor", "yaml-key-extractor"]);

type ReferenceEntry = { term: string; description: string; example?: string };

function Branch({ node, initialOpen = false }: { node: TreeNode; initialOpen?: boolean }) {
  const [open, setOpen] = useState(initialOpen);
  return (
    <li className="break-all">
      {node.children.length ? (
        <>
          <AppButton
            type="button"
            variant="ghost"
            size="sm"
            aria-expanded={open}
            onClick={() => setOpen(!open)}
            className="h-auto min-h-[var(--control-sm)] max-w-full justify-start whitespace-normal px-1 text-left font-mono [overflow-wrap:anywhere]"
          >
            <span aria-hidden="true">{open ? "▾ " : "▸ "}</span>
            <Line lang="yaml" text={node.label} tint />
          </AppButton>
          {open && (
            <ul className="ml-2 border-l border-border pl-2">
              {node.children.map((child, index) => (
                <Branch key={index} node={child} />
              ))}
            </ul>
          )}
        </>
      ) : (
        <span className="block py-0.5 pl-2">
          <Line lang="yaml" text={node.label} tint />
        </span>
      )}
    </li>
  );
}

function SplitDocumentCard({ text, index }: { text: string; index: number }) {
  const { t } = useOptionalI18n();
  const [copied, setCopied] = useState(false);
  const title = t("yamlTools.workspace.document", { number: index + 1 });

  const handleCopy = async () => {
    if (!(await copyText(text))) return;
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1500);
  };

  return (
    <li className="min-w-0 space-y-2 rounded-2xl border border-border bg-card p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-medium text-foreground tabular-nums">{title}</span>
        <div className="flex flex-wrap items-center gap-1.5">
          <AppButton
            type="button"
            size="sm"
            variant="ghost"
            leftIcon={copied ? <Check className="h-3.5 w-3.5 text-success" /> : <Copy className="h-3.5 w-3.5" />}
            onClick={() => void handleCopy()}
          >
            {copied ? t("workspace.copied") : t("workspace.copy")}
          </AppButton>
          <AppDownloadMenu filename={`document-${index + 1}.yaml`} text={text} size="sm" variant="outline" />
        </div>
      </div>
      <pre
        tabIndex={0}
        aria-label={title}
        className="max-h-48 max-w-full overflow-auto rounded-lg border border-border bg-editor p-3 font-mono text-xs text-foreground"
      >
        {text.split("\n").map((line, lineIndex) => (
          <span key={lineIndex} className="block">
            <Line lang="yaml" text={line} tint />
          </span>
        ))}
      </pre>
    </li>
  );
}

function YamlReferenceCards({ matches, kh }: { matches: ReferenceEntry[]; kh: boolean }) {
  if (matches.length === 0) {
    return (
      <p className="p-2 text-sm text-muted-foreground" role="status">
        {kh ? "រកមិនឃើញលទ្ធផលសម្រាប់ពាក្យស្វែងរកនេះទេ។" : "No reference entries match your search."}
      </p>
    );
  }
  return (
    <div className="min-w-0 space-y-3">
      <p className="text-xs text-muted-foreground tabular-nums">
        {kh ? `ធាតុដែលត្រូវគ្នា៖ ${matches.length}` : `Matching entries: ${matches.length}`}
      </p>
      <ul className="min-w-0 divide-y divide-border rounded-xl border border-border bg-card">
        {matches.map(({ term, description, example }) => (
          <li key={term} className="min-w-0 space-y-2 p-3 [overflow-wrap:anywhere]">
            <h3 className="text-sm font-medium text-foreground">{term}</h3>
            <p className="text-sm text-muted-foreground">{description}</p>
            {example && (
              <pre
                tabIndex={0}
                aria-label={term}
                className="max-w-full overflow-auto rounded-lg border border-border bg-editor p-3 font-mono text-xs text-foreground"
              >
                {example.split("\n").map((line, index) => (
                  <span key={index} className="block">
                    <Line lang="yaml" text={line} tint />
                  </span>
                ))}
              </pre>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Specialized YAML output views (tree, diff, table preview, split documents, path matches, reference cards and notes). */
export function YamlResult(props: LayoutProps) {
  const { t, locale } = useOptionalI18n();
  const kh = locale === "kh";
  const { output } = props.runner;
  const slug = props.detail.tool.slug;
  const notes = output?.meta?.notes ?? output?.json?.notes;
  const tree = output?.json?.tree;
  const rows = output?.meta?.rows ?? output?.json?.rows;
  const split = output?.meta?.split;
  const extraViews: NonNullable<Parameters<typeof ResultPane>[0]["extraViews"]> = [];
  let defaultView: string | undefined;
  const emptyState = (message: string) => (
    <p className="p-4 text-sm text-muted-foreground" role="status">
      {message}
    </p>
  );

  if (slug === "yaml-diff-checker" && output?.meta?.changes === 0) {
    return (
      <ResultPane
        {...props}
        runner={{ ...props.runner, output: { ...output, json: { changes: 0 } } }}
        renderReport={() => (
          <div className="p-2" role="status">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-success/30 bg-success-50 px-3 py-1 text-sm font-medium text-success">
              <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
              {kh ? "ឯកសារ YAML មានទិន្នន័យដូចគ្នា។" : "The YAML inputs contain the same data."}
            </span>
          </div>
        )}
      />
    );
  }

  if (slug === "yaml-tree-viewer" && Array.isArray(tree)) {
    const roots = tree as TreeNode[];
    defaultView = "yaml-tree";
    extraViews.push({
      id: "yaml-tree",
      label: t("yamlTools.workspace.tree"),
      render: () => (
        <div className="h-full min-w-0 overflow-auto p-4">
          {roots.length > 1 && (
            <p className="mb-3 text-xs text-muted-foreground tabular-nums">
              {kh ? `ឯកសារសរុប៖ ${roots.length}` : `Documents: ${roots.length}`}
            </p>
          )}
          <ul className="font-mono text-sm">
            {roots.map((node, index) => (
              <Branch key={index} node={node} initialOpen />
            ))}
          </ul>
        </div>
      ),
    });
  }

  if (slug === "yaml-diff-checker" && output?.text) {
    const lines: DiffLine[] = output.text
      .trimEnd()
      .split("\n")
      .map((line) => ({
        type: line.startsWith("+ ") ? "add" : line.startsWith("- ") ? "del" : "same",
        text: line.startsWith("@@") ? line : line.slice(2),
      }));
    const changeCount = typeof output.meta?.changes === "number" ? output.meta.changes : null;
    const truncated = output.meta?.truncated === true;
    defaultView = "yaml-diff";
    extraViews.push({
      id: "yaml-diff",
      label: t("studio.view.diff"),
      render: () => (
        <div className="flex h-full min-h-0 min-w-0 flex-col">
          {changeCount !== null && (
            <div className="flex shrink-0 flex-wrap items-center gap-2 border-b border-border px-3 py-2 text-xs text-muted-foreground tabular-nums">
              <span>{kh ? `ការផ្លាស់ប្ដូរ៖ ${changeCount}` : `Changes: ${changeCount}`}</span>
              {truncated && (
                <span className="text-warning">
                  {kh ? "(បង្ហាញតែ 200 ការផ្លាស់ប្ដូរដំបូង)" : "(showing first 200 changes)"}
                </span>
              )}
            </div>
          )}
          <div className="min-h-0 flex-1">
            <DiffView lines={lines} />
          </div>
        </div>
      ),
    });
  }

  if (Array.isArray(rows) && rows.length && Array.isArray(rows[0])) {
    const allRows = rows as string[][];
    const hasHeader = slug !== "yaml-to-csv" || props.session.values.header !== false;
    const headers = hasHeader
      ? allRows[0]
      : allRows[0].map((_, index) => (kh ? `ជួរឈរ ${index + 1}` : `Column ${index + 1}`));
    const body = hasHeader ? allRows.slice(1) : allRows;
    const label = t("yamlTools.workspace.table");
    extraViews.push({
      id: "yaml-table",
      label,
      render: () => (
        <div className="h-full min-w-0 overflow-auto">
          <AppSimpleTable
            compact
            stickyHeader
            headClassName="bg-muted"
            bodyClassName="divide-y divide-border"
            ariaLabel={label}
            columns={headers.map((name, index) => ({
              key: String(index),
              header: name,
              render: (row: string[]) => row[index],
            }))}
            rows={body.slice(0, 200)}
            footer={
              body.length > 200 && (
                <p className="sticky left-0 p-3 text-xs text-muted-foreground tabular-nums">
                  {kh
                    ? `បង្ហាញតែ 200 ជួរដេកដំបូងក្នុងចំណោម ${body.length} ជួរដេក។ ទាញយកឯកសារដើម្បីមើលទិន្នន័យទាំងអស់។`
                    : `Showing the first 200 of ${body.length} rows. Download the file for all rows.`}
                </p>
              )
            }
          />
        </div>
      ),
    });
    if (slug === "yaml-to-excel" || slug === "yaml-to-csv") defaultView = "yaml-table";
  }

  if (Array.isArray(notes) && notes.length) {
    extraViews.push({
      id: "yaml-notes",
      label: t("yamlTools.workspace.notes"),
      render: () => (
        <div className="h-full min-w-0 overflow-auto p-4">
          <ul className="list-disc space-y-2 pl-5 text-sm">
            {notes
              .filter((note): note is string => typeof note === "string")
              .map((note) => (
                <li className="[overflow-wrap:anywhere]" key={note}>
                  {note}
                </li>
              ))}
          </ul>
        </div>
      ),
    });
  }

  if (Array.isArray(split) && split.length) {
    const documents = split as string[];
    defaultView = "yaml-documents";
    extraViews.push({
      id: "yaml-documents",
      label: t("yamlTools.workspace.documents"),
      render: () => (
        <div className="h-full min-w-0 overflow-auto p-3 sm:p-4">
          <p className="mb-3 text-xs text-muted-foreground tabular-nums">
            {kh ? `ឯកសារសរុប៖ ${documents.length}` : `Total documents: ${documents.length}`}
          </p>
          <ul className="space-y-3">
            {documents.map((text, index) => (
              <SplitDocumentCard key={index} text={text} index={index} />
            ))}
          </ul>
        </div>
      ),
    });
  }

  const recovery = output?.meta?.recovery;
  if (slug === "yaml-sensitive-data-masking" && typeof recovery === "string") {
    const label = t("yamlTools.workspace.recovery");
    extraViews.push({
      id: "yaml-recovery",
      label,
      render: () => (
        <div className="h-full min-w-0 overflow-auto p-4">
          <AppDownloadMenu formats={["original"]} label={label} filename="original.yaml" text={recovery} />
        </div>
      ),
    });
  }

  if (queryMatchSlugs.has(slug) && Array.isArray(output?.json?.documents)) {
    const documents = output.json.documents as { matches: (string | { path: string; value: string })[] }[];
    const matches = documents.flatMap((doc) => (Array.isArray(doc.matches) ? doc.matches : []));
    defaultView = "yaml-matches";
    extraViews.push({
      id: "yaml-matches",
      label: t("yamlTools.workspace.matches"),
      render: () =>
        matches.length === 0 ? (
          emptyState(kh ? "រកមិនឃើញថ្នាំង YAML តាមផ្លូវនេះទេ។" : "No YAML nodes match this path.")
        ) : (
          <div className="h-full min-w-0 overflow-auto p-4">
            <p className="mb-3 text-xs text-muted-foreground tabular-nums">
              {kh ? `លទ្ធផលត្រូវគ្នា៖ ${matches.length}` : `Matches: ${matches.length}`}
            </p>
            <ol className="list-decimal space-y-2 pl-6 font-mono text-sm">
              {matches.map((item, index) => {
                const line = typeof item === "string" ? item : `${item.path}: ${item.value}`;
                return (
                  <li key={index} className="break-all">
                    <Line lang="yaml" text={line} tint />
                  </li>
                );
              })}
            </ol>
          </div>
        ),
    });
  }

  const isReference = slug.endsWith("-reference") || slug === "yaml-1-1-and-1-2-comparison";
  const referenceMatches = isReference && Array.isArray(output?.json?.matches) ? (output.json.matches as ReferenceEntry[]) : null;
  const outputLanguage =
    output?.file?.mime === "application/json" ? "json" : output?.file?.name.endsWith(".properties") ? "text" : props.shape.outputLanguage;
  return (
    <ResultPane
      {...props}
      shape={{ ...props.shape, outputLanguage }}
      extraViews={extraViews}
      defaultView={defaultView}
      renderReport={referenceMatches ? () => <YamlReferenceCards matches={referenceMatches} kh={kh} /> : undefined}
    />
  );
}
