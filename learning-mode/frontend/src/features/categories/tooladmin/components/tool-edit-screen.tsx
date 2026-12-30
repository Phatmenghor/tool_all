/* Admin Full Edit (single page): EN/KH Header & SEO, Guide Sections (modal), FAQs (modal). All filters & modal state live in ?q=. */
"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { ExternalLink, Play } from "lucide-react";
import { FaqTab, type FaqStatusFilter } from "@/components/admin/tool-studio/faq-tab";
import { GuideTab, type SectionVisibilityFilter } from "@/components/admin/tool-studio/guide-tab";
import { TextTab, type ToolHeaderGeneral } from "@/components/admin/tool-studio/text-tab";
import { useAdminTool } from "@/components/admin/tool-studio/use-admin-tool";
import { AppButton, AppLink, AppSkeleton, AppTabs } from "@/components/custom";
import { AppStatusPage } from "@/components/custom/app-status-page";
import { CardHeaderSection } from "@/components/layout/card-header-section";
import { ROUTES } from "@/constants/app-routes/routes";
import { useOptionalI18n } from "@/context/i18n-provider";
import { useEncryptedRouteState } from "@/hooks/use-encrypted-route-state";
import { useRouter } from "@/hooks/use-router";
import { applyListChange } from "@/lib/list-patch";
import { fetchAdminCategoryTreeService } from "@/features/categories/admin/store/thunks/admin-thunks";
import { updateAdminToolService } from "@/features/categories/tooladmin/store/thunks/tooladmin-thunks";
import { moveToolPlacement } from "@/features/categories/admin/services/categories-admin.service";
import { useAppDispatch, useAppSelector } from "@/redux/store";

type TabKey = "general" | "guide" | "faqs";
const TABS: TabKey[] = ["general", "guide", "faqs"];
type EditModalKind = "" | "create-section" | "edit-section" | "create-faq" | "edit-faq";

type EditRouteState = {
  tab: TabKey;
  secQ: string;
  secVis: SectionVisibilityFilter;
  faqQ: string;
  faqSt: FaqStatusFilter;
  modal: EditModalKind;
  modalId: string;
};

const DEFAULTS: EditRouteState = {
  tab: "general",
  secQ: "",
  secVis: "ALL",
  faqQ: "",
  faqSt: "ALL",
  modal: "",
  modalId: "",
};

function effectiveTab(st: EditRouteState): TabKey {
  if (st.modal === "create-section" || st.modal === "edit-section") return "guide";
  if (st.modal === "create-faq" || st.modal === "edit-faq") return "faqs";
  return TABS.includes(st.tab) ? st.tab : "general";
}

/** The tool edit screen (rendered by its route). */
export function ToolEditScreen() {
  const { slug } = useParams<{ slug: string }>();
  const { t } = useOptionalI18n();
  const router = useRouter();
  const dispatch = useAppDispatch();
  const tree = useAppSelector((s) => s.admin.tree);
  const { state, load, patchContent } = useAdminTool(slug);

  const [routeState, setRouteState] = useState<EditRouteState>(DEFAULTS);
  const { initial, write } = useEncryptedRouteState<EditRouteState>(DEFAULTS, (next) => setRouteState(next));

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- intentional reset/sync when the inputs change (deriving it would change timing)
    if (initial) setRouteState(initial);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the state from the URL is applied once on mount
  }, []);

  useEffect(() => {
    write(routeState);
  }, [routeState, write]);

  useEffect(() => {
    void dispatch(fetchAdminCategoryTreeService());
  }, [dispatch]);

  // Drop stale edit modal ids from ?q= once preview content finishes loading
  useEffect(() => {
    if (state.kind !== "ok") return;
    if (routeState.modal === "edit-section") {
      const exists = state.data.content.sections.some((s) => (s.id ?? s.sectionKey) === routeState.modalId);
      // eslint-disable-next-line react-hooks/set-state-in-effect -- intentional reset/sync when the inputs change (deriving it would change timing)
      if (!exists) setRouteState((p) => ({ ...p, modal: "", modalId: "" }));
    } else if (routeState.modal === "edit-faq") {
      const exists = state.data.content.faqs.some((f) => f.id === routeState.modalId);
      if (!exists) setRouteState((p) => ({ ...p, modal: "", modalId: "" }));
    }
  }, [state, routeState.modal, routeState.modalId]);

  if (state.kind === "loading") {
    return (
      <div className="space-y-4 px-2" data-testid="edit-skeleton" aria-busy="true">
        <AppSkeleton className="h-24 w-full rounded-2xl" />
        <AppSkeleton className="h-72 w-full rounded-2xl" />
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
  const placedSub = tree.flatMap((c) => c.children).find((s) => s.slug === tool.subcategorySlug);
  const placedGroup = placedSub?.children.find((g) => g.slug === tool.groupSlug);
  const generalDraft: ToolHeaderGeneral = {
    subcategoryId: placedSub?.id ?? "",
    groupId: placedGroup?.id ?? "",
    slug: tool.slug,
    status: tool.status,
  };

  const patchRoute = (patch: Partial<EditRouteState>) => setRouteState((prev) => ({ ...prev, ...patch }));
  const tab = effectiveTab(routeState);
  const secModalMode = routeState.modal === "create-section" ? "create" : routeState.modal === "edit-section" ? "edit" : null;
  const faqModalMode = routeState.modal === "create-faq" ? "create" : routeState.modal === "edit-faq" ? "edit" : null;

  return (
    <div className="space-y-5 px-2 sm:space-y-6">
      <CardHeaderSection
        back
        title={t("admin.toolStudio.editTitle", { name: tool.name })}
        customAddNewButton={
          <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center" data-testid="admin-edit-bar">
            <AppLink href={ROUTES.DASHBOARD.TOOL_PREVIEW(tool.slug)} className="min-w-0">
              <AppButton variant="outline" className="h-10 w-full gap-2 sm:w-auto" leftIcon={<Play />}>
                {t("admin.toolStudio.previewTool")}
              </AppButton>
            </AppLink>
            {preview.publiclyVisible && (
              <AppLink href={`/${tool.slug}`} target="_blank" rel="noopener noreferrer">
                <AppButton variant="outline" className="h-10 w-full gap-2 sm:w-auto" leftIcon={<ExternalLink />}>
                  {t("admin.toolPreview.openPublic")}
                </AppButton>
              </AppLink>
            )}
          </div>
        }
        tabs={
          <AppTabs
            look="underline"
            aria-label={t("admin.toolStudio.title")}
            className="-mb-px flex-wrap gap-1 border-b-0 bg-transparent px-0"
            tabClassName="h-auto min-h-0 px-4 py-3 text-sm"
            value={tab}
            onValueChange={(k) => patchRoute({ tab: k })}
            items={TABS.map((k) => ({
              value: k,
              label: t(`admin.toolStudio.tabs.${k}`),
              id: `edit-tab-${k}`,
              controls: `edit-panel-${k}`,
            }))}
          />
        }
      />

      {tab === "general" && (
        <div role="tabpanel" id="edit-panel-general" aria-labelledby="edit-tab-general">
          <TextTab
            toolId={tool.id}
            translations={preview.translations ?? {}}
            general={generalDraft}
            tree={tree}
            links={detail.links ?? []}
            onChanged={load}
            onSaveGeneral={async (next) => {
              if (next.subcategoryId !== generalDraft.subcategoryId || next.groupId !== generalDraft.groupId) {
                await moveToolPlacement({ toolId: tool.id, subcategoryId: next.subcategoryId, groupId: next.groupId || null });
              }
              await dispatch(updateAdminToolService({ id: tool.id, update: { slug: next.slug.trim(), status: next.status } })).unwrap();
              if (next.slug.trim() !== tool.slug) router.replace(ROUTES.DASHBOARD.TOOL_EDIT(next.slug.trim()));
              else await load();
            }}
          />
        </div>
      )}

      {tab === "guide" && (
        <div role="tabpanel" id="edit-panel-guide" aria-labelledby="edit-tab-guide">
          <GuideTab
            toolId={tool.id}
            sections={preview.content.sections}
            onChanged={(change) => patchContent((c) => ({ ...c, sections: applyListChange(c.sections, change, (s) => s.sectionKey) }))}
            search={routeState.secQ}
            onSearchChange={(secQ) => patchRoute({ secQ })}
            visibility={routeState.secVis}
            onVisibilityChange={(secVis) => patchRoute({ secVis })}
            modalMode={secModalMode}
            editingId={secModalMode === "edit" ? routeState.modalId : undefined}
            onOpenCreate={() => patchRoute({ tab: "guide", modal: "create-section", modalId: "" })}
            onOpenEdit={(s) => patchRoute({ tab: "guide", modal: "edit-section", modalId: s.id ?? s.sectionKey })}
            onCloseModal={() => patchRoute({ modal: "", modalId: "" })}
          />
        </div>
      )}

      {tab === "faqs" && (
        <div role="tabpanel" id="edit-panel-faqs" aria-labelledby="edit-tab-faqs">
          <FaqTab
            toolId={tool.id}
            faqs={preview.content.faqs}
            onChanged={(change) => patchContent((c) => ({ ...c, faqs: applyListChange(c.faqs, change, (f) => String(f.id)) }))}
            search={routeState.faqQ}
            onSearchChange={(faqQ) => patchRoute({ faqQ })}
            status={routeState.faqSt}
            onStatusChange={(faqSt) => patchRoute({ faqSt })}
            modalMode={faqModalMode}
            editingId={faqModalMode === "edit" ? routeState.modalId : undefined}
            onOpenCreate={() => patchRoute({ tab: "faqs", modal: "create-faq", modalId: "" })}
            onOpenEdit={(f) => patchRoute({ tab: "faqs", modal: "edit-faq", modalId: f.id ?? "" })}
            onCloseModal={() => patchRoute({ modal: "", modalId: "" })}
          />
        </div>
      )}
    </div>
  );
}
