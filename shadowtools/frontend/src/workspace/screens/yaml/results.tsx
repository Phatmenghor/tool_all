"use client";

/* YAML-specific result views using the shared workspace pane and UI kit. */
import { useState } from "react";
import { AppButton, AppDownloadMenu, AppSimpleTable } from "@/components/custom";
import { useOptionalI18n } from "@/context/i18n-provider";
import type { TreeNode } from "@/tools/client/yaml/core/ast";
import type { LayoutProps } from "../../lib/types";
import type { DiffLine } from "../../lib/json-views";
import { ResultPane } from "../../panels/result-pane";
import { Line } from "../../viewers/code-view";
import { DiffView } from "../../viewers/diff-view";

function Branch({ node, initialOpen = false }: { node: TreeNode; initialOpen?: boolean }) {
  const [open, setOpen] = useState(initialOpen);
  return (
    <li className="break-all">
      {node.children.length ? (
        <>
          <AppButton
            bare
            aria-expanded={open}
            onClick={() => setOpen(!open)}
            className="rounded text-left hover:bg-muted focus-visible:ring-2"
          >
            <span aria-hidden="true">{open ? "▾ " : "▸ "}</span>
            <Line lang="yaml" text={node.label} tint />
          </AppButton>
          {open && (
            <ul className="ml-3 border-l pl-3">
              {node.children.map((child, index) => (
                <Branch key={index} node={child} />
              ))}
            </ul>
          )}
        </>
      ) : (
        <Line lang="yaml" text={node.label} tint />
      )}
    </li>
  );
}

export function YamlResult(props: LayoutProps) {
  const { t } = useOptionalI18n();
  const { output } = props.runner;
  const slug = props.detail.tool.slug;
  const notes = output?.meta?.notes ?? output?.json?.notes;
  const tree = output?.json?.tree;
  const rows = output?.meta?.rows ?? output?.json?.rows;
  const split = output?.meta?.split;
  const extraViews: NonNullable<Parameters<typeof ResultPane>[0]["extraViews"]> = [];
  let defaultView: string | undefined;

  if (slug === "yaml-tree-viewer" && Array.isArray(tree)) {
    defaultView = "yaml-tree";
    extraViews.push({
      id: "yaml-tree",
      label: t("yamlTools.workspace.tree"),
      render: () => (
        <ul className="p-4 font-mono text-sm">
          {(tree as TreeNode[]).map((node, index) => (
            <Branch key={index} node={node} initialOpen />
          ))}
        </ul>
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
    defaultView = "yaml-diff";
    extraViews.push({ id: "yaml-diff", label: t("studio.view.diff"), render: () => <DiffView lines={lines} /> });
  }

  if (Array.isArray(rows) && rows.length && Array.isArray(rows[0])) {
    const [headers, ...body] = rows as string[][];
    const label = t("yamlTools.workspace.table");
    extraViews.push({
      id: "yaml-table",
      label,
      render: () => (
        <AppSimpleTable
          compact
          ariaLabel={label}
          columns={headers.map((name, index) => ({
            key: String(index),
            header: name,
            render: (row: string[]) => row[index],
          }))}
          rows={body.slice(0, 200)}
        />
      ),
    });
    if (slug === "yaml-to-excel" || slug === "yaml-to-csv") defaultView = "yaml-table";
  }

  if (Array.isArray(notes) && notes.length) {
    extraViews.push({
      id: "yaml-notes",
      label: t("yamlTools.workspace.notes"),
      render: () => (
        <ul className="list-disc space-y-2 p-4 pl-8 text-sm">
          {notes
            .filter((note): note is string => typeof note === "string")
            .map((note) => (
              <li key={note}>{note}</li>
            ))}
        </ul>
      ),
    });
  }

  if (Array.isArray(split) && split.length) {
    defaultView = "yaml-documents";
    extraViews.push({
      id: "yaml-documents",
      label: t("yamlTools.workspace.documents"),
      render: () => (
        <ul className="space-y-2 p-4">
          {(split as string[]).map((text, index) => (
            <li key={index} className="flex items-center justify-between gap-2">
              <span>{t("yamlTools.workspace.document", { number: index + 1 })}</span>
              <AppDownloadMenu filename={`document-${index + 1}.yaml`} text={text} />
            </li>
          ))}
        </ul>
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
        <div className="p-4">
          <AppDownloadMenu formats={["original"]} label={label} filename="original.yaml" text={recovery} />
        </div>
      ),
    });
  }

  if (slug === "yaml-path-tester" && Array.isArray(output?.json?.documents)) {
    const documents = output.json.documents as { matches: { path: string; value: string }[] }[];
    const matches = documents.flatMap(({ matches }) => matches);
    defaultView = "yaml-matches";
    extraViews.push({
      id: "yaml-matches",
      label: t("yamlTools.workspace.matches"),
      render: () => (
        <ol className="list-decimal space-y-2 p-4 pl-8 font-mono text-sm">
          {matches.map(({ path, value }, index) => (
            <li key={index} className="break-all">
              <Line lang="yaml" text={`${path}: ${value}`} tint />
            </li>
          ))}
        </ol>
      ),
    });
  }

  return <ResultPane {...props} extraViews={extraViews} defaultView={defaultView} />;
}
