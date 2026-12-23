"use client";

import type { ComponentType } from "react";
import type { ToolDetail } from "@/features/catalogs";

export interface ToolUiComponentProps {
  detail: ToolDetail;
  previewMode?: boolean;
}

/**
 * Hybrid Architecture Registry: maps a tool slug/engineCode to its dedicated, code-split
 * client UI component. Heavy libraries (e.g. pdf-lib, pdfjs-dist, jszip) are lazy-loaded only on the
 * route that uses them; all backend tools automatically fall back to ToolWorkspace.
 */
export const CUSTOM_TOOL_UI_REGISTRY: Record<string, ComponentType<ToolUiComponentProps>> = {};

export function getCustomToolUi(key?: string | null): ComponentType<ToolUiComponentProps> | null {
  if (!key) return null;
  return CUSTOM_TOOL_UI_REGISTRY[key] ?? null;
}
