import type { ClientTool } from "@/tools/types";

export type ClientToolLoader = () => Promise<{ default: ClientTool }>;

export const CLIENT_TOOL_REGISTRY: Record<string, ClientToolLoader> = {
  "pdf-password-strength-checker": () => import("@/tools/engines/pdf-password-strength-checker"),
  "pdf-reader": () => import("@/tools/engines/pdf-local-viewers").then((m) => ({ default: m.pdfReader })),
  "pdf-reading-mode": () => import("@/tools/engines/pdf-local-viewers").then((m) => ({ default: m.pdfReadingMode })),
  "pdf-presentation-mode": () => import("@/tools/engines/pdf-local-viewers").then((m) => ({ default: m.pdfPresentationMode })),
  "pdf-page-thumbnail-viewer": () => import("@/tools/engines/pdf-local-viewers").then((m) => ({ default: m.pdfPageThumbnailViewer })),
};

export const CLIENT_ENGINE_CODES = Object.keys(CLIENT_TOOL_REGISTRY);

export async function loadClientTool(engineCode: string): Promise<ClientTool | null> {
  const loader = CLIENT_TOOL_REGISTRY[engineCode];
  if (!loader) return null;
  const mod = await loader();
  return mod.default;
}
