/* Admin Full Edit: general settings, EN/KH texts + definition, rich-text guide sections and FAQs. */
"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { ExternalLink, Play } from "lucide-react";
import { type GeneralDraft } from "@/components/admin/tool-studio/general-settings-card";
import { FaqTab } from "@/components/admin/tool-studio/faq-tab";
import { GuideTab } from "@/components/admin/tool-studio/guide-tab";
import { TextTab } from "@/components/admin/tool-studio/text-tab";
import { ToolStatusRow, useAdminTool } from "@/components/admin/tool-studio/use-admin-tool";
import { AppButton, AppLink, AppSkeleton } from "@/components/custom";
import { AppStatusPage } from "@/components/custom/app-status-page";
import { CardHeaderSection } from "@/components/layout/card-header-section";
import { ROUTES } from "@/constants/app-routes/routes";
import { useOptionalI18n } from "@/context/i18n-provider";
import { useRouter } from "@/hooks/use-router";
import { fetchAdminCategoriesService } from "@/redux/features/admin/store/thunks/admin-thunks";
import { updateAdminToolService } from "@/redux/features/tooladmin/store/thunks/tooladmin-thunks";
import { useAppDispatch, useAppSelector } from "@/redux/store";

type TabKey = "general" | "guide" | "faqs";
const TABS: TabKey[] = ["general", "guide", "faqs"];

export default function AdminToolEditPage() {
  const { slug } = useParams<{ slug: string }>();
  const { t } = useOptionalI18n();
  const router = useRouter();
  const dispatch = useAppDispatch();
  const categories = useAppSelector((s) => s.admin.categories);
  const { state, load } = useAdminTool(slug);
  const [tab, setTab] = useState<TabKey>("general");

  useEffect(() => { if (categories.length === 0) void dispatch(fetchAdminCategoriesService()); }, [categories.length, dispatch]);

  if (state.kind === "loading") {
    return (
      <div className="space-y-4 px-2" data-testid="edit-skeleton" aria-busy="true">
        <AppSkeleton className="h-28 w-full rounded-2xl" />
        <AppSkeleton className="h-72 w-full rounded-2xl" />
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
  const matchedCatId = categories.find((c) => c.slug === tool.categorySlug)?.id ?? "";
  const generalDraft: GeneralDraft = {
    name: preview.translations?.en?.name?.trim() || tool.name,
    slug: tool.slug,
    categoryId: matchedCatId,
    status: tool.status,
    strategy: preview.effectiveStrategy || tool.strategy || "SERVER_PYTHON",
    engineCode: tool.engineCode ?? preview.effectiveEngineCode ?? "",
    versionLabel: detail.version || "1.0.0",
    published: preview.published ?? preview.publiclyVisible,
    enabled: preview.enabled ?? true,
    active: preview.active ?? true,
  };

  return (
    <div className="space-y-5 px-2 sm:space-y-6">
      <CardHeaderSection
        back
        title={t("admin.toolStudio.editTitle", { name: tool.name })}
        customAddNewButton={
          <div className="flex flex-wrap items-center gap-2" data-testid="admin-edit-bar">
            <AppLink href={ROUTES.DASHBOARD.TOOL_PREVIEW(tool.slug)}>
              <AppButton variant="outline" className="h-10 gap-2" leftIcon={<Play />}>{t("admin.toolStudio.previewTool")}</AppButton>
            </AppLink>
            {preview.publiclyVisible && (
              <AppLink href={`/${tool.slug}`} target="_blank" rel="noopener noreferrer">
                <AppButton variant="outline" className="h-10 gap-2" leftIcon={<ExternalLink />}>{t("admin.toolPreview.openPublic")}</AppButton>
              </AppLink>
            )}
          </div>
        }
        tabs={
          <div role="tablist" aria-label={t("admin.toolStudio.title")} className="-mb-px flex flex-wrap gap-1">
            {TABS.map((k) => (
              <button
                key={k}
                role="tab"
                type="button"
                id={`edit-tab-${k}`}
                aria-selected={tab === k}
                aria-controls={`edit-panel-${k}`}
                data-state={tab === k ? "active" : "inactive"}
                onClick={() => setTab(k)}
                className="min-h-0 border-b-2 border-transparent px-4 py-3 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground data-[state=active]:border-primary data-[state=active]:text-primary"
              >
                {t(`admin.toolStudio.tabs.${k}`)}
              </button>
            ))}
          </div>
        }
      >
        <div className="space-y-1">
          <p className="text-xs text-muted-foreground">{tool.slug}</p>
          <ToolStatusRow preview={preview} />
        </div>
      </CardHeaderSection>

      {tab === "general" && (
        <div role="tabpanel" id="edit-panel-general" aria-labelledby="edit-tab-general">
          <TextTab
            toolId={tool.id}
            translations={preview.translations ?? {}}
            definition={detail.definition}
            general={generalDraft}
            categories={categories}
            onChanged={load}
            onSaveGeneral={async (next) => {
              await dispatch(updateAdminToolService({
                id: tool.id,
                update: {
                  categoryId: next.categoryId,
                  name: next.name.trim(),
                  slug: next.slug.trim(),
                  status: next.status,
                  strategy: next.strategy,
                  engineCode: next.engineCode,
                  versionLabel: next.versionLabel.trim(),
                  published: next.published,
                  enabled: next.enabled,
                  active: next.active,
                },
              })).unwrap();
              if (next.slug.trim() !== tool.slug) router.replace(ROUTES.DASHBOARD.TOOL_EDIT(next.slug.trim()));
              else await load();
            }}
          />
        </div>
      )}
      {tab === "guide" && (
        <div role="tabpanel" id="edit-panel-guide" aria-labelledby="edit-tab-guide">
          <GuideTab toolId={tool.id} sections={preview.content.sections} onChanged={load} />
        </div>
      )}
      {tab === "faqs" && (
        <div role="tabpanel" id="edit-panel-faqs" aria-labelledby="edit-tab-faqs">
          <FaqTab toolId={tool.id} faqs={preview.content.faqs} onChanged={load} />
        </div>
      )}
    </div>
  );
}
