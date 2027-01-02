"use client";

/** Entry point of a tool page: the "coming soon / unavailable" notices, then the shared full-screen workspace. */
import { useCallback, useMemo, useRef, useState, type ReactNode } from "react";
import { Sparkles } from "lucide-react";
import { useOptionalI18n } from "@/context/i18n-provider";
import { AppCard } from "@/components/custom";
import { sectionId, TOOL_SECTIONS, useNearView, useToolSection } from "@/components/tools/use-tool-tab";
import { cn } from "@/lib/utils";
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
  /** Shown on both sides of the reading column on wide screens. */
  sideAd?: ReactNode;
}

/** Every tool runs in the browser, so a usable tool always opens the shared workspace (src/workspace). */
export function ToolWorkspace({ detail: rawDetail, previewMode = false, content, guide, faq, sideAd }: ToolWorkspaceProps) {
  const { t, locale } = useOptionalI18n();
  const detail = useMemo(() => localizeToolDetail(t, rawDetail, locale === "kh"), [t, rawDetail, locale]);
  const { tool } = detail;
  const [section, jump] = useToolSection();
  const examples = useRef<HTMLElement>(null);
  const showExamples = useNearView(examples) || section === "examples";
  const resolved = useMemo(() => resolveToolDoc(rawDetail, content), [rawDetail, content]);
  // The database guide stays until the hand-written documentation replaces it; the server HTML keeps both.
  const [written, setWritten] = useState(false);
  const showsWritten = useCallback(() => setWritten(true), []);
  const covered = useMemo(() => guideCoverage(content), [content]);
  // Said elsewhere on the page: the examples section, the row of related tools and the database questions.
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

  const labels: Record<ToolTab, string> = {
    tool: t("toolDocs.tabTool"),
    docs: t("toolDocs.tabDocs"),
    examples: t("toolDocs.tabExamples"),
  };
  // clear of the sticky site header and of the jump links
  const anchor = previewMode ? "scroll-mt-16" : "scroll-mt-[calc(var(--header-height)+3.5rem)]";
  const side = (
    <div className="hidden xl:block">
      <div className="sticky top-[calc(var(--header-height)+4rem)] pt-8">{sideAd}</div>
    </div>
  );
  return (
    <div className="space-y-2">
      <nav
        aria-label={t("toolDocs.tabsLabel")}
        className={cn(
          "sticky z-30 flex justify-center gap-1 border-b border-border bg-background/95 backdrop-blur-md",
          previewMode ? "top-0" : "top-[var(--header-height)]",
        )}
      >
        {TOOL_SECTIONS.map((value) => (
          <a
            key={value}
            href={value === "tool" ? "?" : `?tab=${value}`}
            aria-current={section === value ? "location" : undefined}
            data-testid={`tab-${value}`}
            onClick={(event) => {
              if (event.metaKey || event.ctrlKey || event.shiftKey) return;
              event.preventDefault();
              jump(value);
            }}
            className={cn(
              "-mb-px flex min-h-[var(--control-md)] min-w-0 items-center justify-center break-words border-b-2 px-3 text-center text-sm font-medium coarse:min-h-12 sm:px-4",
              section === value ? "border-primary text-foreground" : "border-transparent text-muted-foreground hover:text-foreground",
            )}
          >
            {labels[value]}
          </a>
        ))}
      </nav>
      <section id={sectionId("tool")} data-section="tool" aria-label={labels.tool} className={anchor}>
        {host}
      </section>
      <div className="xl:grid xl:grid-cols-[minmax(0,1fr)_minmax(0,48rem)_minmax(0,1fr)] xl:gap-6">
        {side}
        <div className="min-w-0">
          <section id={sectionId("docs")} data-section="docs" aria-labelledby="tool-docs-title" className={cn(anchor, "pt-8 lg:pt-10")}>
            <h2 id="tool-docs-title" className="title-section mx-auto w-full max-w-3xl">
              {labels.docs}
            </h2>
            <div hidden={written}>{guide}</div>
            <ToolDocumentation doc={resolved.doc} source={resolved.source} omit={omit} covered={guideSections} onWritten={showsWritten} />
            {faq}
          </section>
          <section
            ref={examples}
            id={sectionId("examples")}
            data-section="examples"
            aria-labelledby="tool-examples-title"
            className={cn(anchor, "mx-auto w-full max-w-3xl space-y-5 pt-10 lg:pt-12")}
          >
            <h2 id="tool-examples-title" className="title-section">
              {labels.examples}
            </h2>
            {showExamples && (
              <ExamplesPanel
                doc={resolved.doc}
                source={resolved.source}
                detail={detail}
                onUse={(example) => {
                  setRequest({ example });
                  jump("tool");
                }}
              />
            )}
          </section>
        </div>
        {side}
      </div>
    </div>
  );
}
