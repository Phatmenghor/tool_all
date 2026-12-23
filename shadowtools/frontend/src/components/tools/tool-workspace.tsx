"use client";

/** Entry point of a tool page: the "coming soon / unavailable" notices, then the shared full-screen workspace. */
import { useMemo } from "react";
import { Sparkles } from "lucide-react";
import { useOptionalI18n } from "@/context/i18n-provider";
import { AppCard } from "@/components/custom";
import { ToolWorkspaceHost } from "@/workspace";
import type { ToolDetail } from "@/features/catalogs";
import { localizeToolDetail } from "@/workspace/lib/localize-detail";

export interface ToolWorkspaceProps {
  detail: ToolDetail;
  /** Admin preview: always render the real workspace, even when the tool is not public / not usable. */
  previewMode?: boolean;
}

/** Every tool runs in the browser, so a usable tool always opens the shared workspace (src/workspace). */
export function ToolWorkspace({ detail: rawDetail, previewMode = false }: ToolWorkspaceProps) {
  const { t } = useOptionalI18n();
  const detail = useMemo(() => localizeToolDetail(t, rawDetail), [t, rawDetail]);
  const { tool } = detail;

  if (!tool.usable && !previewMode) {
    const planned = tool.status === "PLANNED" || tool.status === "DESIGNED" || tool.status === "IN_PROGRESS";
    return (
      <AppCard className="border-dashed p-8 text-center" role="status">
        <Sparkles className="mx-auto mb-3 h-8 w-8 text-primary" aria-hidden="true" />
        <h2 className="text-lg font-semibold">{planned ? t("toolAssist.comingSoon") : t("toolAssist.unavailable")}</h2>
        <p className="mx-auto mt-2 max-w-md text-sm text-muted-foreground">
          {planned
            ? t("toolAssist.comingSoonBody")
            : tool.status === "BLOCKED"
              ? t("toolAssist.blockedBody")
              : t("toolAssist.unavailableBody")}
        </p>
      </AppCard>
    );
  }

  return <ToolWorkspaceHost detail={detail} previewMode={previewMode} />;
}
