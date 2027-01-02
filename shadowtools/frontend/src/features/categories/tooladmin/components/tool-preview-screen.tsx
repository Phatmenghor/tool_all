/* Admin Preview (read-only): the exact customer tool page for ANY tool, public or not. Editing lives at /admin/tools/[slug]/edit. */
"use client";

import { useEffect, useMemo, useState } from "react";
import { useParams } from "next/navigation";
import { ExternalLink, Pencil } from "lucide-react";
import { ToolStatusRow, useAdminTool } from "@/components/admin/tool-studio/use-admin-tool";
import { AppButton, AppCard, AppLink, AppSkeleton } from "@/components/custom";
import { AppStatusPage } from "@/components/custom/app-status-page";
import { CardHeaderSection } from "@/components/layout/card-header-section";
import { LocaleSwitcher } from "@/components/site/locale-switcher";
import { ToolContentPayload, ToolDetailsSection } from "@/features/categories/components/tool-details-section";
import { ToolWorkspace } from "@/components/tools/tool-workspace";
import { FreeApiScreen } from "@/features/free-api";
import { ROUTES } from "@/constants/app-routes/routes";
import { I18nPreviewScope, useOptionalI18n } from "@/context/i18n-provider";
import { useEncryptedRouteState } from "@/hooks/use-encrypted-route-state";
import type { Locale } from "@/i18n";
import { toolVisual } from "@/lib/tool-visual";
import { ToolIconBadge } from "@/components/site/tool-icon-badge";

/** The tool preview screen (rendered by its route). */
export function ToolPreviewScreen() {
  const { slug } = useParams<{ slug: string }>();
  const { t, locale } = useOptionalI18n();
  const { state, load } = useAdminTool(slug);
  const defaults = useMemo(() => ({ lang: locale }), [locale]);
  const [lang, setLang] = useState<Locale>(locale);
  // read once, before the language is written back into the address
  const [entry] = useState(() => new URLSearchParams(typeof window === "undefined" ? "" : window.location.search));
  const { initial, write } = useEncryptedRouteState(defaults, (next) => setLang(next.lang === "kh" ? "kh" : "en"));

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- intentional reset/sync when the inputs change (deriving it would change timing)
    if (initial?.lang === "en" || initial?.lang === "kh") setLang(initial.lang);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the language from the URL is applied once on mount
  }, []);

  useEffect(() => {
    write({ lang });
  }, [lang, write]);

  if (state.kind === "loading") {
    return (
      <div className="space-y-4 px-2" data-testid="preview-skeleton" aria-busy="true">
        <AppSkeleton className="h-24 w-full rounded-2xl" />
        <AppSkeleton className="h-16 w-full rounded-2xl" />
        <AppSkeleton className="h-72 w-full rounded-3xl" />
      </div>
    );
  }
  if (state.kind === "notFound") {
    return (
      <AppStatusPage
        variant="notFound"
        area="admin"
        compact
        title={t("admin.toolPreview.notFoundTitle")}
        description={t("admin.toolPreview.notFoundDesc")}
        homeHref={ROUTES.DASHBOARD.TOOLS}
        actions={
          <AppLink href={ROUTES.DASHBOARD.TOOLS} className="text-sm font-medium text-primary hover:underline">
            {t("admin.toolPreview.backToList")}
          </AppLink>
        }
      />
    );
  }
  if (state.kind === "error") {
    return <AppStatusPage variant="error" area="admin" compact title={t("admin.toolPreview.errorTitle")} onRetry={() => void load()} />;
  }

  const preview = state.data;
  const { detail } = preview;
  const { tool } = detail;
  const visual = toolVisual(tool.slug);
  const tr = preview.translations?.[lang];
  const displayName = tr?.name?.trim() || tool.name;
  const displayShortDesc = tr?.shortDescription?.trim() || tool.shortDescription;
  const content = preview.content as unknown as ToolContentPayload;
  const part = (name: "guide" | "faq") => <ToolDetailsSection locale={lang} definition={detail.definition} content={content} part={name} />;

  return (
    <div className="space-y-5 px-2 sm:space-y-6">
      <CardHeaderSection
        back
        title={displayName}
        customAddNewButton={
          <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center" data-testid="admin-preview-bar">
            <div className="col-span-2 sm:col-auto">
              <LocaleSwitcher
                value={lang}
                onChange={setLang}
                variant="outline"
                showLabel
                ariaLabel={t("admin.toolStudio.previewLanguage")}
              />
            </div>
            <AppLink href={ROUTES.DASHBOARD.TOOL_EDIT(tool.slug)} className="min-w-0">
              <AppButton variant="outline" className="h-10 w-full gap-2 sm:w-auto" leftIcon={<Pencil />}>
                {t("admin.toolPreview.editTool")}
              </AppButton>
            </AppLink>
            {preview.publiclyVisible && (
              <AppLink href={`/${tool.slug}`} target="_blank" rel="noopener noreferrer" className="min-w-0">
                <AppButton variant="outline" className="h-10 w-full gap-2 sm:w-auto" leftIcon={<ExternalLink />}>
                  {t("admin.toolPreview.openPublic")}
                </AppButton>
              </AppLink>
            )}
          </div>
        }
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <ToolStatusRow preview={preview} />
          <span className="font-mono text-xs text-muted-foreground">/{tool.slug}</span>
        </div>
      </CardHeaderSection>

      <I18nPreviewScope locale={lang}>
        <div className="space-y-5 sm:space-y-6" data-testid="preview-body">
          {/* customer-identical header */}
          <AppCard className="flex items-center gap-3 rounded-2xl px-3 py-2.5 sm:gap-4 sm:px-4 sm:py-3">
            <ToolIconBadge icon={visual.Icon} family={tool.slug} />
            <div className="min-w-0 flex-1">
              <h2 className="title-section text-foreground">{displayName}</h2>
              {displayShortDesc && (
                <p className="line-clamp-2 text-xs leading-relaxed text-muted-foreground sm:line-clamp-1 sm:text-sm">{displayShortDesc}</p>
              )}
            </div>
            <span className="hidden shrink-0 text-xs text-muted-foreground sm:inline">{tool.categoryName}</span>
          </AppCard>

          {tool.slug === "free-api" || tool.slug === "free-movie-api" ? (
            <FreeApiScreen
              key={tool.slug}
              tab={entry.get("tab") ?? (tool.slug === "free-movie-api" ? "movie" : "")}
              initialOp={entry.get("op") ?? undefined}
              embedded
            >
              <ToolDetailsSection locale={lang} definition={detail.definition} content={content} />
            </FreeApiScreen>
          ) : (
            <ToolWorkspace key={tool.slug} detail={detail} content={content} guide={part("guide")} faq={part("faq")} previewMode />
          )}
        </div>
      </I18nPreviewScope>
    </div>
  );
}
