"use client";

/** Entry point of a tool page: the "coming soon / unavailable" notices, then the shared full-screen workspace. */
import { useCallback, useMemo, useState, type ReactNode } from "react";
import { Sparkles } from "lucide-react";
import { useOptionalI18n } from "@/context/i18n-provider";
import { AppCard, AppTabs, type AppTabItem } from "@/components/custom";
import { useToolTab } from "@/components/tools/use-tool-tab";
import { guideCoverage } from "@/tools/docs/guide-coverage";
import { ExamplesPanel } from "@/tools/docs/examples-panel";
import { resolveToolDoc } from "@/tools/docs/resolve";
import { ToolDocumentation } from "@/tools/docs/tool-documentation";
import type { ToolTab } from "@/tools/docs/types";
import type { ToolContentPayload } from "@/features/categories/components/tool-details-section";
import { ToolWorkspaceHost } from "@/workspace";
import type { ToolDetail } from "@/features/categories";
import { localizeToolDetail } from "@/workspace/lib/localize-detail";
import type { ToolExample } from "@/workspace/lib/examples";

export interface ToolWorkspaceProps {
  detail: ToolDetail;
  /** Admin preview: always render the real workspace, even when the tool is not public / not usable. */
  previewMode?: boolean;
  /** Guide sections and FAQs from the database; feed the fallback documentation. */
  content?: ToolContentPayload;
  /** The database guide, rendered by the page (server side) and shown on the Documentation tab. */
  guide?: ReactNode;
  /** The database questions, rendered the same way. */
  faq?: ReactNode;
}

/** Every tool runs in the browser, so a usable tool always opens the shared workspace (src/workspace). */
export function ToolWorkspace({ detail: rawDetail, previewMode = false, content, guide, faq }: ToolWorkspaceProps) {
  const { t, locale } = useOptionalI18n();
  const detail = useMemo(() => localizeToolDetail(t, rawDetail, locale === "kh"), [t, rawDetail, locale]);
  const { tool } = detail;
  const [tab, selectTab] = useToolTab();
  const resolved = useMemo(() => resolveToolDoc(rawDetail, content), [rawDetail, content]);
  // The database guide stays until the hand-written documentation replaces it; the server HTML keeps both.
  const [written, setWritten] = useState(false);
  const showsWritten = useCallback(() => setWritten(true), []);
  const covered = useMemo(() => guideCoverage(content), [content]);
  // Said elsewhere on the page: the examples tab, the row of related tools and the database questions.
  const omit = useMemo(() => ["basic", "advanced", "related", ...(faq && covered.faq ? ["faq"] : [])], [faq, covered]);
  const guideSections = useMemo(() => (guide ? covered.guide : []), [guide, covered]);
  const [request, setRequest] = useState<{ example: ToolExample } | null>(null);

  if (!tool.usable && !previewMode) {
    const planned = tool.status === "PLANNED" || tool.status === "DESIGNED" || tool.status === "IN_PROGRESS";
    const title = planned ? t("toolAssist.comingSoon") : t("toolAssist.unavailable");
    return (
      <>
        <AppCard className="border-dashed p-6 text-center" role="status">
          <Sparkles className="mx-auto mb-3 h-8 w-8 text-primary" aria-hidden="true" />
          <h2 title={title} className="title-section truncate">
            {title}
          </h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-muted-foreground">
            {planned
              ? t("toolAssist.comingSoonBody")
              : tool.status === "BLOCKED"
                ? t("toolAssist.blockedBody")
                : t("toolAssist.unavailableBody")}
          </p>
        </AppCard>
        {guide}
        {faq}
      </>
    );
  }

  const host = <ToolWorkspaceHost detail={detail} previewMode={previewMode} request={request} />;

  const items: AppTabItem<ToolTab>[] = [
    { value: "tool", label: t("toolDocs.tabTool"), id: "tool-tab-tool", controls: "tool-panel-tool", "data-testid": "tab-tool" },
    { value: "docs", label: t("toolDocs.tabDocs"), id: "tool-tab-docs", controls: "tool-panel-docs", "data-testid": "tab-docs" },
    {
      value: "examples",
      label: t("toolDocs.tabExamples"),
      id: "tool-tab-examples",
      controls: "tool-panel-examples",
      "data-testid": "tab-examples",
    },
  ];
  return (
    <div className="space-y-2">
      <AppTabs
        look="underline"
        aria-label={t("toolDocs.tabsLabel")}
        items={items}
        value={tab}
        onValueChange={selectTab}
        className="grid grid-cols-3 gap-0 bg-transparent px-0 sm:flex sm:gap-2"
        tabClassName="h-auto min-h-[var(--control-md)] min-w-0 justify-center whitespace-normal break-words px-1.5 text-sm coarse:min-h-12 sm:px-4"
      />
      {/* The workspace stays mounted while another tab is open, so its input and result are not lost. */}
      <div id="tool-panel-tool" role="tabpanel" aria-labelledby="tool-tab-tool" hidden={tab !== "tool"}>
        {host}
      </div>
      {/* Always in the page (hidden), so the server-rendered guide stays readable by search engines. */}
      <div id="tool-panel-docs" role="tabpanel" aria-labelledby="tool-tab-docs" hidden={tab !== "docs"}>
        <div hidden={written}>{guide}</div>
        {tab === "docs" && (
          <ToolDocumentation doc={resolved.doc} source={resolved.source} omit={omit} covered={guideSections} onWritten={showsWritten} />
        )}
        {faq}
      </div>
      {tab === "examples" && (
        <div id="tool-panel-examples" role="tabpanel" aria-labelledby="tool-tab-examples">
          <ExamplesPanel
            doc={resolved.doc}
            source={resolved.source}
            detail={detail}
            onUse={(example) => {
              setRequest({ example });
              selectTab("tool");
            }}
          />
        </div>
      )}
    </div>
  );
}
