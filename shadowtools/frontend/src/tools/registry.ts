import type { ClientTool } from "@/tools/types";
import { MIGRATED_PDF_SLUGS } from "@/tools/pdf/catalog";
import { CLIENT_CATALOG_SLUGS, type ClientCatalog } from "@/tools/client/slugs";

export type ClientToolLoader = () => Promise<{ default: ClientTool }>;

const migratedLoaders: Record<string, ClientToolLoader> = Object.fromEntries(
  MIGRATED_PDF_SLUGS.map((slug) => [
    slug,
    () => import("@/tools/pdf/catalog").then((m) => ({ default: m.buildMigratedClientTool(slug) })),
  ]),
);

/** Catalog-level migrations (calculators, …): one lazily-loaded engine table per catalog. */
const catalogLoaders: Record<string, ClientToolLoader> = Object.fromEntries(
  (Object.entries(CLIENT_CATALOG_SLUGS) as [ClientCatalog, readonly string[]][]).flatMap(([catalog, slugs]) =>
    slugs.map((slug) => [
      slug,
      () => import("@/tools/client").then(async (m) => ({ default: await m.loadCatalogTool(catalog, slug) })),
    ]),
  ),
);

export const CLIENT_TOOL_REGISTRY: Record<string, ClientToolLoader> = {
  ...migratedLoaders,
  ...catalogLoaders,
};

export const CLIENT_ENGINE_CODES = Object.keys(CLIENT_TOOL_REGISTRY);

export async function loadClientTool(engineCode: string): Promise<ClientTool | null> {
  const loader = CLIENT_TOOL_REGISTRY[engineCode];
  if (!loader) return null;
  const mod = await loader();
  return mod.default;
}
