"use client";

/* Shared loader + status row for the admin Preview and Full Edit tool pages. */
import { useCallback, useEffect, useState } from "react";
import { useOptionalI18n } from "@/context/i18n-provider";
import { API_ENDPOINTS } from "@/constants/api/endpoints";
import type { AdminToolPreview } from "@/features/catalogs/catalogs.model";
import { axiosClientWithAuth } from "@/utils/axios";

export type LoadState = { kind: "loading" } | { kind: "ok"; data: AdminToolPreview } | { kind: "notFound" } | { kind: "error" };

/** Text-colour-only status styling (no coloured pill backgrounds), high contrast in light (-700) and dark (-400). */
export const GOOD = "text-emerald-700 dark:text-emerald-400";
export const WARN = "text-amber-700 dark:text-amber-400";
export const BAD = "text-red-700 dark:text-red-400";
export const statusTone = (s: string) => (["IMPLEMENTED", "TESTED", "READY"].includes(s) ? GOOD : s === "BLOCKED" ? BAD : WARN);

export function useAdminTool(slug: string) {
  const { locale } = useOptionalI18n();
  const [state, setState] = useState<LoadState>({ kind: "loading" });

  const load = useCallback(async () => {
    setState((s) => (s.kind === "ok" ? s : { kind: "loading" }));
    try {
      const res = await axiosClientWithAuth.get<{ data: AdminToolPreview }>(API_ENDPOINTS.ADMIN.TOOL_PREVIEW(slug), {
        headers: { "Accept-Language": locale },
      });
      setState({ kind: "ok", data: res.data.data });
    } catch (e) {
      const status = (e as { response?: { status?: number } })?.response?.status;
      setState({ kind: status === 404 ? "notFound" : "error" });
    }
  }, [slug, locale]);

  useEffect(() => {
    void load();
  }, [load]);
  return { state, load };
}

/** Slim inline Status / Visibility / Engine row (text colour only). */
export function ToolStatusRow({ preview }: { preview: AdminToolPreview }) {
  const { t } = useOptionalI18n();
  const { tool } = preview.detail;
  return (
    <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-medium" data-testid="tool-status-row">
      <span className={statusTone(tool.status)}>
        {t("admin.toolPreview.statusLabel")}: {tool.status}
      </span>
      <span className={preview.publiclyVisible ? GOOD : WARN}>
        {preview.publiclyVisible ? t("admin.toolPreview.livePublic") : t("admin.toolPreview.hiddenPublic")}
      </span>
      <span className={preview.engineAvailable ? GOOD : BAD}>
        {preview.engineAvailable
          ? t("admin.toolPreview.engineReady", { strategy: preview.effectiveStrategy })
          : t("admin.toolPreview.engineMissing", { engine: preview.effectiveEngineCode })}
      </span>
    </p>
  );
}
