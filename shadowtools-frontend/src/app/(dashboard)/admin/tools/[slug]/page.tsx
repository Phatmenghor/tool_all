/* Admin Preview (read-only): the exact customer tool page for ANY tool, public or not. Editing lives at /admin/tools/[slug]/edit. */
"use client";

import { useState } from "react";
import { useParams } from "next/navigation";
import { ExternalLink, Pencil } from "lucide-react";
import { ToolStatusRow, useAdminTool } from "@/components/admin/tool-studio/use-admin-tool";
import { AppButton, AppCard, AppLink, AppSkeleton } from "@/components/custom";
import { AppStatusPage } from "@/components/custom/app-status-page";
import { CardHeaderSection } from "@/components/layout/card-header-section";
import { ToolContentPayload, ToolDetailsSection } from "@/components/site/tool-details-section";
import { ToolWorkspace } from "@/components/tools/tool-workspace";
import { API_ENDPOINTS } from "@/constants/api/endpoints";
import { ROUTES } from "@/constants/app-routes/routes";
import { I18nPreviewScope, useOptionalI18n } from "@/context/i18n-provider";
import type { Locale } from "@/i18n";
import { toolVisual } from "@/lib/tool-visual";

export default function AdminToolPreviewPage() {
  const { slug } = useParams<{ slug: string }>();
  const { t, locale } = useOptionalI18n();
  const { state, load } = useAdminTool(slug);
  const [lang, setLang] = useState<Locale>(locale);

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
      <AppStatusPage variant="notFound" area="admin" compact title={t("admin.toolPreview.notFoundTitle")} description={t("admin.toolPreview.notFoundDesc")}
        homeHref={ROUTES.DASHBOARD.TOOLS} actions={<AppLink href={ROUTES.DASHBOARD.TOOLS} className="text-sm font-medium text-primary hover:underline">{t("admin.toolPreview.backToList")}</AppLink>} />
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
  const displayLimitations = tr?.limitations?.trim() || detail.limitations;

  return (
    <div className="space-y-5 px-2 sm:space-y-6">
      <CardHeaderSection
        back
        title={displayName}
        customAddNewButton={
          <div className="flex flex-wrap items-center gap-2" data-testid="admin-preview-bar">
            <div role="group" aria-label={t("admin.toolStudio.previewLanguage")} className="inline-flex overflow-hidden rounded-md border border-border">
              {(["en", "kh"] as const).map((l) => (
                <AppButton key={l} type="button" size="sm" variant={lang === l ? "default" : "ghost"} aria-pressed={lang === l} className="h-10 rounded-none px-3" onClick={() => setLang(l)}>
                  {l === "en" ? "EN" : "KH"}
                </AppButton>
              ))}
            </div>
            <AppLink href={ROUTES.DASHBOARD.TOOL_EDIT(tool.slug)}>
              <AppButton variant="outline" className="h-10 gap-2" leftIcon={<Pencil />}>{t("admin.toolPreview.editTool")}</AppButton>
            </AppLink>
            {preview.publiclyVisible && (
              <AppLink href={`/${tool.slug}`} target="_blank" rel="noopener noreferrer">
                <AppButton variant="outline" className="h-10 gap-2" leftIcon={<ExternalLink />}>{t("admin.toolPreview.openPublic")}</AppButton>
              </AppLink>
            )}
          </div>
        }
      >
        <div className="space-y-1">
          <p className="text-xs text-muted-foreground">{tool.slug}</p>
          <ToolStatusRow preview={preview} />
        </div>
      </CardHeaderSection>

      <I18nPreviewScope locale={lang}>
        <div className="space-y-5 sm:space-y-6" data-testid="preview-body">
          {/* customer-identical header */}
          <AppCard className="flex items-center gap-3 rounded-2xl px-3 py-2.5 shadow-2xs sm:gap-4 sm:px-4 sm:py-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-white" style={{ background: visual.gradient, boxShadow: visual.glow }} aria-hidden="true">
              <visual.Icon className="h-5 w-5" strokeWidth={1.9} />
            </span>
            <div className="min-w-0 flex-1">
              <h2 className="text-base font-bold leading-snug tracking-tight text-foreground sm:text-xl">{displayName}</h2>
              {displayShortDesc && <p className="line-clamp-2 text-xs leading-relaxed text-muted-foreground sm:line-clamp-1 sm:text-sm">{displayShortDesc}</p>}
            </div>
            <span className="hidden shrink-0 text-xs text-muted-foreground sm:inline">{tool.categoryName}</span>
          </AppCard>

          <ToolWorkspace key={tool.slug} detail={detail} previewMode submitEndpoint={API_ENDPOINTS.ADMIN.TOOL_PREVIEW_JOBS} engineAvailable={preview.engineAvailable} />

          <ToolDetailsSection locale={lang} tool={tool} limitations={displayLimitations} definition={detail.definition} content={preview.content as unknown as ToolContentPayload} />
        </div>
      </I18nPreviewScope>
    </div>
  );
}
