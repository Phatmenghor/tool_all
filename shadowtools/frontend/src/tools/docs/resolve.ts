/* Picks the documentation to show: the registered doc, else the fallback built from the database content. */
import type { ToolContentPayload } from "@/features/categories/components/tool-details-section";
import type { ToolDetail } from "@/features/categories";
import { buildFallbackDoc } from "./fallback";
import { getRegisteredDoc } from "./doc-cache";
import type { DocSource, ToolDoc } from "./types";

/** The doc of a tool and where it came from. */
export function resolveToolDoc(detail: ToolDetail, content?: ToolContentPayload): { doc: ToolDoc; source: DocSource } {
  const registered = getRegisteredDoc(detail.tool.slug);
  if (registered) return { doc: registered, source: "registry" };
  return { doc: buildFallbackDoc(detail, content), source: "fallback" };
}
