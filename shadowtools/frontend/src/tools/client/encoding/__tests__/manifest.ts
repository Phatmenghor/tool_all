/* Test helper: reads docs/encoding-tools-manifest.json at run time (a static import would break the Docker build, which has no docs/ folder). */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

export interface EncodingManifestTool {
  order: number;
  group: string;
  groupSlug: string;
  name: string;
  slug: string;
  reuse?: string;
  existingSlug?: string;
}

export const manifest = JSON.parse(
  readFileSync(resolve(import.meta.dirname, "../../../../../../../docs/encoding-tools-manifest.json"), "utf8"),
) as { category: string; subcategory: string; tools: EncodingManifestTool[] };
