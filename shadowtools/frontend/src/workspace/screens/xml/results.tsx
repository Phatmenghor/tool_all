"use client";

/* XML-specific result views (tree, matches, diff, split documents, reference cards, SOAP tester and security indicators). */
import { AlertTriangle, Check, CheckCircle2, Copy } from "lucide-react";
import { useState } from "react";
import { AppBadge, AppButton, AppDownloadMenu } from "@/components/custom";
import { copyText } from "@/components/shared/common/copy-text";
import { useOptionalI18n } from "@/context/i18n-provider";
import { cn } from "@/lib/utils";
import { lineDiff } from "../../lib/json-views";
import type { LayoutProps } from "../../lib/types";
import { Line } from "../../viewers/code-view";
import { DiffView } from "../../viewers/diff-view";
import { XmlResultPane } from "./panels";

type XmlNode =
  | { name: string; namespace: string | null; attributes: Record<string, string>; children: XmlNode[] }
  | { type: string; value: string };

function XmlBranch({ node, initialOpen = false }: { node: XmlNode; initialOpen?: boolean }) {
  const [open, setOpen] = useState(initialOpen);
  if (!("name" in node)) {
    return (
      <li className="whitespace-pre-wrap break-all text-muted-foreground">
        {node.type} {node.value}
      </li>
    );
  }
  const label = `<${node.name}${Object.entries(node.attributes)
    .map(([name, value]) => ` ${name}=${JSON.stringify(value)}`)
    .join("")}>`;
  const nsBadge = node.namespace ? (
    <span className="ml-1.5 inline-block break-all text-xs font-normal text-muted-foreground">{`{${node.namespace}}`}</span>
  ) : null;

  return (
    <li>
      {node.children.length ? (
        <AppButton
          bare
          aria-expanded={open}
          onClick={() => setOpen(!open)}
          className="max-w-full break-all rounded text-left hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring"
        >
          <span aria-hidden="true">{open ? "▾ " : "▸ "}</span>
          <Line lang="html" text={label} tint />
          {nsBadge}
        </AppButton>
      ) : (
        <span className="break-all">
          <Line lang="html" text={label} tint />
          {nsBadge}
        </span>
      )}
      {open && node.children.length > 0 && (
        <ul className="ml-3 border-l border-border pl-3">
          {node.children.map((child, index) => (
            <XmlBranch key={index} node={child} />
          ))}
        </ul>
      )}
    </li>
  );
}

/** Interactive expandable XML tree view with expanded namespace URI display. */
export function XmlTreeOutput(props: LayoutProps) {
  const { t } = useOptionalI18n();
  const value = props.runner.output?.json;
  const tree = value && typeof value.name === "string" && Array.isArray(value.children) ? (value as XmlNode) : null;
  return (
    <XmlResultPane
      {...props}
      defaultView="xml-tree"
      extraViews={
        tree
          ? [
              {
                id: "xml-tree",
                label: t("xmlTools.tree"),
                render: () => (
                  <div className="h-full min-w-0 overflow-auto p-4">
                    <ul className="font-mono text-sm">
                      <XmlBranch node={tree} initialOpen />
                    </ul>
                  </div>
                ),
              },
            ]
          : []
      }
    />
  );
}

/** Syntax-highlighted match list for XPath Tester, XQuery Tester and XML Element Extractor. */
export function XPathOutput(props: LayoutProps) {
  const { t, locale } = useOptionalI18n();
  const kh = locale === "kh";
  const json = props.runner.output?.json;
  const raw = json?.matches ?? json?.results;
  const list = Array.isArray(raw) && raw.every((item): item is string => typeof item === "string") ? raw : null;

  return (
    <XmlResultPane
      {...props}
      defaultView={list ? "matches" : undefined}
      extraViews={
        list
          ? [
              {
                id: "matches",
                label: t("xmlTools.matches"),
                render: () =>
                  list.length === 0 ? (
                    <p className="p-4 text-sm text-muted-foreground" data-testid="xml-matches-empty">
                      {kh ? "គ្មាន node ដែលត្រូវគ្នាទេ។" : "No matching nodes."}
                    </p>
                  ) : (
                    <div className="h-full min-w-0 overflow-auto p-4">
                      <p className="mb-3 text-xs text-muted-foreground tabular-nums">
                        {kh ? `លទ្ធផលត្រូវគ្នា៖ ${list.length}` : `Matches: ${list.length}`}
                      </p>
                      <ol className="ml-6 list-decimal space-y-3">
                        {list.map((value, index) => (
                          <li key={index} className="whitespace-pre-wrap break-all font-mono text-sm">
                            {value.split("\n").map((line, i) => (
                              <span key={i} className="block">
                                <Line lang="html" text={line} tint />
                              </span>
                            ))}
                          </li>
                        ))}
                      </ol>
                    </div>
                  ),
              },
            ]
          : []
      }
    />
  );
}

/** Unified formatted diff view for XML Diff Checker using formatted before/after documents. */
export function XmlDiffOutput(props: LayoutProps) {
  const { t, locale } = useOptionalI18n();
  const kh = locale === "kh";
  const output = props.runner.output;
  const before = typeof output?.meta?.before === "string" ? output.meta.before : null;
  const after = typeof output?.text === "string" ? output.text : null;
  const lines = before !== null && after !== null ? lineDiff(before, after) : null;
  const changedCount = lines ? lines.filter((line) => line.type !== "same").length : 0;

  return (
    <XmlResultPane
      {...props}
      shape={{ ...props.shape, inputLanguage: "text" }}
      defaultView={lines ? "xml-diff" : undefined}
      extraViews={
        lines
          ? [
              {
                id: "xml-diff",
                label: t("studio.view.diff"),
                render: () => (
                  <div className="flex h-full min-h-0 min-w-0 flex-col">
                    <div className="shrink-0 border-b border-border px-3 py-2 text-xs">
                      {changedCount === 0 ? (
                        <span
                          data-testid="xml-diff-identical"
                          className="inline-flex items-center gap-1.5 rounded-full border border-success/30 bg-success-50 px-2.5 py-0.5 font-medium text-success"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                          {kh ? "ឯកសារ XML ទាំងពីរដូចគ្នា។" : "Both XML documents match."}
                        </span>
                      ) : (
                        <span className="text-muted-foreground tabular-nums">
                          {kh ? `បន្ទាត់ខុសគ្នា៖ ${changedCount}` : `Changed lines: ${changedCount}`}
                        </span>
                      )}
                    </div>
                    <div className="min-h-0 flex-1">
                      <DiffView lines={lines} />
                    </div>
                  </div>
                ),
              },
            ]
          : []
      }
    />
  );
}

function SplitDocumentCard({ text, index }: { text: string; index: number }) {
  const { t, locale } = useOptionalI18n();
  const kh = locale === "kh";
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    if (!(await copyText(text))) return;
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1500);
  };

  return (
    <li className="min-w-0 space-y-2 rounded-2xl border border-border bg-card p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-medium text-foreground tabular-nums">
          {kh ? `ឯកសារ #${index + 1}` : `Document #${index + 1}`}
        </span>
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
          <AppDownloadMenu filename={`document-${index + 1}.xml`} text={text} size="sm" variant="outline" />
        </div>
      </div>
      <pre
        tabIndex={0}
        aria-label={kh ? `ឯកសារ #${index + 1}` : `Document #${index + 1}`}
        className="max-h-48 max-w-full overflow-auto rounded-lg border border-border bg-editor p-3 font-mono text-xs"
      >
        {text.split("\n").map((line, lineIndex) => (
          <span key={lineIndex} className="block">
            <Line lang="html" text={line} tint />
          </span>
        ))}
      </pre>
    </li>
  );
}

/** Per-document preview, copy and download list for XML Splitter. */
export function XmlSplitterOutput(props: LayoutProps) {
  const { locale } = useOptionalI18n();
  const kh = locale === "kh";
  const raw = props.runner.output?.json?.documents;
  const documents = Array.isArray(raw) && raw.every((item): item is string => typeof item === "string") ? raw : null;
  const label = kh ? "ឯកសារដែលបានបំបែក" : "Documents";

  return (
    <XmlResultPane
      {...props}
      defaultView={documents ? "xml-documents" : undefined}
      extraViews={
        documents
          ? [
              {
                id: "xml-documents",
                label,
                render: () =>
                  documents.length === 0 ? (
                    <p className="p-4 text-sm text-muted-foreground">
                      {kh ? "គ្មានធាតុកូនដើម្បីបំបែកទេ។" : "No child elements to split."}
                    </p>
                  ) : (
                    <div className="h-full min-w-0 overflow-auto p-3 sm:p-4">
                      <p className="mb-3 text-xs text-muted-foreground tabular-nums">
                        {kh ? `ឯកសារសរុប៖ ${documents.length}` : `Total documents: ${documents.length}`}
                      </p>
                      <ul className="space-y-3">
                        {documents.map((doc, index) => (
                          <SplitDocumentCard key={index} text={doc} index={index} />
                        ))}
                      </ul>
                    </div>
                  ),
              },
            ]
          : []
      }
    />
  );
}

type ReferenceEntry = { term: string; description: string; example?: string };

/** Readable bilingual reference cards with scrollable code examples for all 10 XML reference tools. */
export function XmlReferenceOutput(props: LayoutProps) {
  const { locale } = useOptionalI18n();
  const kh = locale === "kh";
  const raw = props.runner.output?.json?.matches;
  const matches = Array.isArray(raw) ? (raw as ReferenceEntry[]) : null;
  const label = kh ? "ឯកសារយោង" : "Reference";

  return (
    <XmlResultPane
      {...props}
      defaultView={matches ? "xml-reference" : undefined}
      extraViews={
        matches
          ? [
              {
                id: "xml-reference",
                label,
                render: () =>
                  matches.length === 0 ? (
                    <p className="p-4 text-sm text-muted-foreground" data-testid="xml-reference-empty">
                      {kh ? "រកមិនឃើញធាតុដែលត្រូវនឹងពាក្យស្វែងរក។" : "No matching reference entries."}
                    </p>
                  ) : (
                    <div className="h-full min-w-0 overflow-auto">
                      <p className="border-b border-border px-3 py-2 text-xs text-muted-foreground tabular-nums">
                        {kh ? `ធាតុដែលត្រូវគ្នា៖ ${matches.length}` : `Matching entries: ${matches.length}`}
                      </p>
                      <ul className="min-w-0 divide-y divide-border">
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
                                {example}
                              </pre>
                            )}
                          </li>
                        ))}
                      </ul>
                    </div>
                  ),
              },
            ]
          : []
      }
    />
  );
}

function SoapTesterReport({ data }: { data: Record<string, unknown> }) {
  const { t, locale } = useOptionalI18n();
  const kh = locale === "kh";
  const [copied, setCopied] = useState(false);
  const version = typeof data.version === "string" ? data.version : "";
  const fault = data.fault === true;
  const command = typeof data.command === "string" ? data.command : null;
  const note = typeof data.note === "string" ? data.note : null;
  const fields = Array.isArray(data.fields) ? (data.fields as { name?: string; value?: string }[]) : [];

  const handleCopy = async () => {
    if (!command) return;
    if (!(await copyText(command))) return;
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1500);
  };

  return (
    <div className="min-w-0 space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        {version && <AppBadge soft>{`SOAP ${version}`}</AppBadge>}
        <span
          className={cn(
            "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium",
            fault
              ? "border-warning/30 bg-warning-50 text-warning"
              : "border-success/30 bg-success-50 text-success",
          )}
        >
          {fault ? <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" /> : <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />}
          {fault ? (kh ? "រកឃើញកំហុស SOAP" : "SOAP fault detected") : kh ? "គ្មានកំហុស SOAP" : "No SOAP fault"}
        </span>
      </div>
      {fields.length > 0 && (
        <dl className="divide-y divide-border rounded-xl border border-border bg-card">
          {fields.map((field, index) => (
            <div key={index} className="flex flex-wrap justify-between gap-2 px-3 py-2 text-sm">
              <dt className="font-medium text-muted-foreground">{field.name ?? ""}</dt>
              <dd className="min-w-0 break-words font-mono text-xs text-foreground">{field.value ?? ""}</dd>
            </div>
          ))}
        </dl>
      )}
      {command && (
        <div className="min-w-0 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-medium text-muted-foreground">
              {kh ? "ពាក្យបញ្ជា curl សម្រាប់ដំណើរការក្នុងស្ថានីយ" : "Local curl command"}
            </span>
            <AppButton
              type="button"
              size="sm"
              variant="outline"
              leftIcon={copied ? <Check className="h-3.5 w-3.5 text-success" /> : <Copy className="h-3.5 w-3.5" />}
              onClick={() => void handleCopy()}
              data-testid="soap-copy-curl"
            >
              {copied ? t("workspace.copied") : t("workspace.copy")}
            </AppButton>
          </div>
          <pre
            tabIndex={0}
            aria-label="curl"
            className="max-w-full overflow-auto rounded-lg border border-border bg-editor p-3 font-mono text-xs text-foreground"
          >
            {command}
          </pre>
        </div>
      )}
      {note && <p className="text-xs leading-relaxed text-muted-foreground">{note}</p>}
    </div>
  );
}

/** Structured report with copyable curl block and fault summary for SOAP API Tester. */
export function SoapTesterOutput(props: LayoutProps) {
  return <XmlResultPane {...props} renderReport={(data) => <SoapTesterReport data={data} />} />;
}

const INDICATOR_LABELS: Record<string, readonly [string, string]> = {
  doctype: ["DOCTYPE declaration", "ការប្រកាស DOCTYPE"],
  entityDeclarations: ["ENTITY declarations", "ការប្រកាស ENTITY"],
  externalResources: ["External SYSTEM / PUBLIC references", "សេចក្ដីយោងខាងក្រៅ SYSTEM / PUBLIC"],
  parameterEntities: ["Parameter entities", "Parameter entities"],
  nestedEntities: ["Nested entity expansion", "Entity ជាន់គ្នា"],
  xinclude: ["XInclude namespace", "XInclude namespace"],
  xsltDocumentFunction: ["XSLT document() calls", "ការហៅ document() ក្នុង XSLT"],
  stylesheetInstruction: ["xml-stylesheet instruction", "សេចក្ដីបញ្ជា xml-stylesheet"],
  activeMarkup: ["Active markup or event handlers", "ស្លាកសកម្ម ឬព្រឹត្តិការណ៍"],
};

function SecurityIndicatorReport({ data }: { data: Record<string, unknown> }) {
  const { locale } = useOptionalI18n();
  const kh = locale === "kh";
  const indicators = (data.indicators && typeof data.indicators === "object" ? data.indicators : {}) as Record<string, unknown>;
  const entries: [string, boolean][] = [
    ...Object.entries(indicators).map(([key, value]): [string, boolean] => [key, value === true]),
    ...(typeof data.activeMarkup === "boolean" ? ([["activeMarkup", data.activeMarkup]] as [string, boolean][]) : []),
  ];
  const flaggedCount = entries.filter(([, flagged]) => flagged).length;

  return (
    <div className="min-w-0 space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <span
          className={cn(
            "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium tabular-nums",
            flaggedCount > 0
              ? "border-warning/30 bg-warning-50 text-warning"
              : "border-success/30 bg-success-50 text-success",
          )}
        >
          {flaggedCount > 0 ? (
            <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
          ) : (
            <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
          )}
          {flaggedCount > 0
            ? kh
              ? `រកឃើញសញ្ញាហានិភ័យ ${flaggedCount}`
              : `${flaggedCount} indicator${flaggedCount === 1 ? "" : "s"} flagged`
            : kh
              ? "មិនរកឃើញសញ្ញាហានិភ័យ"
              : "No lexical indicators flagged"}
        </span>
      </div>
      <ul className="divide-y divide-border rounded-xl border border-border bg-card">
        {entries.map(([key, flagged]) => {
          const pair = INDICATOR_LABELS[key];
          const label = pair ? (kh ? pair[1] : pair[0]) : key;
          return (
            <li key={key} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-sm">
              <span className="min-w-0 break-words text-foreground">{label}</span>
              <span
                className={cn(
                  "inline-flex shrink-0 items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-medium",
                  flagged
                    ? "border-warning/30 bg-warning-50 text-warning"
                    : "border-border bg-muted/50 text-muted-foreground",
                )}
              >
                {flagged ? (kh ? "រកឃើញ" : "Flagged") : kh ? "មិនរកឃើញ" : "Not detected"}
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** Semantic lexical risk indicator report for XML Security Analyzer and XML XXE Risk Analyzer. */
export function XmlSecurityOutput(props: LayoutProps) {
  return <XmlResultPane {...props} renderReport={(data) => <SecurityIndicatorReport data={data} />} />;
}
