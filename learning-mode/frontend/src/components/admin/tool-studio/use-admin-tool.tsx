"use client";

/* Shared loader + status row for the admin Preview and Full Edit tool pages. */
import { useCallback, useEffect, useState } from "react";
import { useOptionalI18n } from "@/context/i18n-provider";
import type { AdminToolPreview } from "@/features/categories/categories.model";
import { fetchToolPreview } from "@/features/categories/tooladmin/services/tool-studio.service";

export type LoadState = { kind: "loading" } | { kind: "ok"; data: AdminToolPreview } | { kind: "notFound" } | { kind: "error" };

/** Text-colour-only status styling (no coloured pill backgrounds), high contrast in light (-700) and dark (-400). */
const GOOD = "text-success";
const WARN = "text-warning";
const BAD = "text-error";
const statusTone = (s: string) => (["IMPLEMENTED", "TESTED", "READY"].includes(s) ? GOOD : s === "BLOCKED" ? BAD : WARN);

export function useAdminTool(slug: string) {
  const { locale } = useOptionalI18n();
  const [state, setState] = useState<LoadState>({ kind: "loading" });

  const load = useCallback(async () => {
    setState((s) => (s.kind === "ok" ? s : { kind: "loading" }));
    try {
      setState({ kind: "ok", data: await fetchToolPreview(slug, locale) });
    } catch (e) {
      const status = (e as { response?: { status?: number } })?.response?.status;
      setState({ kind: status === 404 ? "notFound" : "error" });
    }
  }, [slug, locale]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- intentional reset/sync when the inputs change (deriving it would change timing)
    void load();
  }, [load]);
  /** Applies a section / FAQ write to the loaded content, without asking for the tool again. */
  const patchContent = useCallback((change: (content: AdminToolPreview["content"]) => AdminToolPreview["content"]) => {
    setState((s) => (s.kind === "ok" ? { kind: "ok", data: { ...s.data, content: change(s.data.content) } } : s));
  }, []);
  return { state, load, patchContent };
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
