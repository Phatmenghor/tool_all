import type { ClientTool } from "@/tools/types";
import { MIGRATED_PDF_SLUGS } from "@/tools/pdf/catalog";
import { CLIENT_CATEGORY_SLUGS, type ClientCategory } from "@/tools/client/slugs";

export type ClientToolLoader = () => Promise<{ default: ClientTool }>;

const migratedLoaders: Record<string, ClientToolLoader> = Object.fromEntries(
  MIGRATED_PDF_SLUGS.map((slug) => [
    slug,
    () => import("@/tools/pdf/catalog").then((m) => ({ default: m.buildMigratedClientTool(slug) })),
  ]),
);

/** Category-level migrations (calculators, …): one lazily-loaded engine table per category. */
const categoryLoaders: Record<string, ClientToolLoader> = Object.fromEntries(
  (Object.entries(CLIENT_CATEGORY_SLUGS) as [ClientCategory, readonly string[]][]).flatMap(([category, slugs]) =>
    slugs.map((slug) => [
      slug,
      () => import("@/tools/client").then(async (m) => ({ default: await m.loadCategoryTool(category, slug) })),
    ]),
  ),
);

export const CLIENT_TOOL_REGISTRY: Record<string, ClientToolLoader> = {
  "extract-pdf-tables": () => import("@/tools/engines/extract-pdf-tables").then((m) => ({ default: m.extractPdfTablesTool })),
  "n-up-pdf": () => import("@/tools/engines/n-up-pdf").then((m) => ({ default: m.nUpPdfTool })),
  "pdf-booklet-maker": () => import("@/tools/engines/pdf-booklet-maker").then((m) => ({ default: m.pdfBookletMakerTool })),
  "pdf-metadata-editor": () => import("@/tools/engines/pdf-metadata-editor").then((m) => ({ default: m.pdfMetadataEditor })),
  "pdf-reader": () => import("@/tools/engines/pdf-reader").then((m) => ({ default: m.pdfReaderTool })),
  ...migratedLoaders,
  ...categoryLoaders,
};

export const CLIENT_ENGINE_CODES = Object.keys(CLIENT_TOOL_REGISTRY);

export async function loadClientTool(engineCode: string): Promise<ClientTool | null> {
  const loader = CLIENT_TOOL_REGISTRY[engineCode];
  if (!loader) return null;
  const mod = await loader();
  return mod.default;
}
