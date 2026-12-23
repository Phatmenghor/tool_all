"use client";

/** Entry point of a tool page: the "coming soon / unavailable" notices, then the shared full-screen workspace. */
import { Sparkles } from "lucide-react";
import { AppCard } from "@/components/custom";
import { ToolWorkspaceHost } from "@/workspace";
import type { ToolDetail } from "@/features/catalogs";

export interface ToolWorkspaceProps {
  detail: ToolDetail;
  /** Admin preview: always render the real workspace, even when the tool is not public / not usable. */
  previewMode?: boolean;
}

/** Every tool runs in the browser, so a usable tool always opens the shared workspace (src/workspace). */
export function ToolWorkspace({ detail, previewMode = false }: ToolWorkspaceProps) {
  const { tool } = detail;

  if (!tool.usable && !previewMode) {
    const planned = tool.status === "PLANNED" || tool.status === "DESIGNED" || tool.status === "IN_PROGRESS";
    return (
      <AppCard className="border-dashed p-8 text-center" role="status">
        <Sparkles className="mx-auto mb-3 h-8 w-8 text-primary" aria-hidden="true" />
        <h2 className="text-lg font-semibold">{planned ? "This tool is coming soon" : "This tool is temporarily unavailable"}</h2>
        <p className="mx-auto mt-2 max-w-md text-sm text-muted-foreground">
          {planned
            ? "We are building it. Nothing here processes files yet, so we do not show a fake upload box."
            : tool.status === "BLOCKED"
              ? "It needs a component that is not enabled yet. Please try another tool in the meantime."
              : "This tool is not available right now. Please try again in a few minutes."}
        </p>
      </AppCard>
    );
  }

  return <ToolWorkspaceHost detail={detail} previewMode={previewMode} />;
}
