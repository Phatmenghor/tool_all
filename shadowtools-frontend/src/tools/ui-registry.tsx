"use client";

import dynamic from "next/dynamic";
import type { ComponentType } from "react";
import { AppSkeleton } from "@/components/custom";
import { MIGRATED_PDF_SLUGS } from "@/tools/pdf/catalog";
import type { ToolDetail } from "@/types/catalog";

export interface ToolUiComponentProps {
  detail: ToolDetail;
  previewMode?: boolean;
}

const Loading = () => (
  <div className="space-y-4" aria-busy="true">
    <AppSkeleton className="h-44 w-full rounded-3xl" />
    <AppSkeleton className="h-56 w-full rounded-3xl" />
  </div>
);

const LazyBatchPdfTool = dynamic(
  () => import("@/components/tools/pdf").then((m) => m.BatchPdfTool),
  { loading: Loading, ssr: false },
);

const migratedCustomUis: Record<string, ComponentType<ToolUiComponentProps>> = Object.fromEntries(
  MIGRATED_PDF_SLUGS.map((slug) => [slug, LazyBatchPdfTool]),
);

/**
 * Hybrid Architecture Registry: maps a tool slug/engineCode to its dedicated, code-split
 * client UI component. Heavy libraries (e.g. pdf-lib, pdfjs-dist, jszip) are lazy-loaded only on the
 * route that uses them; all backend tools automatically fall back to ToolWorkspace.
 */
export const CUSTOM_TOOL_UI_REGISTRY: Record<string, ComponentType<ToolUiComponentProps>> = {
  "extract-pdf-tables": dynamic(
    () => import("@/components/tools/custom/extract-pdf-tables-tool").then((m) => m.ExtractPdfTablesTool),
    { loading: Loading, ssr: false },
  ),
  "n-up-pdf": dynamic(
    () => import("@/components/tools/custom/n-up-pdf-tool").then((m) => m.NUpPdfTool),
    { loading: Loading, ssr: false },
  ),
  "pdf-booklet-maker": dynamic(
    () => import("@/components/tools/custom/pdf-booklet-maker-tool").then((m) => m.PdfBookletMakerTool),
    { loading: Loading, ssr: false },
  ),
  "pdf-metadata-editor": dynamic(
    () => import("@/components/tools/custom/pdf-metadata-editor-tool").then((m) => m.PdfMetadataEditorTool),
    { loading: Loading, ssr: false },
  ),
  "pdf-reader": dynamic(
    () => import("@/components/tools/custom/pdf-reader-tool").then((m) => m.PdfReaderTool),
    { loading: Loading, ssr: false },
  ),
  ...migratedCustomUis,
};

export function getCustomToolUi(key?: string | null): ComponentType<ToolUiComponentProps> | null {
  if (!key) return null;
  return CUSTOM_TOOL_UI_REGISTRY[key] ?? null;
}
