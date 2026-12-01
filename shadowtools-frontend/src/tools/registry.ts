import type { ClientTool } from "@/tools/types";

export type ClientToolLoader = () => Promise<{ default: ClientTool }>;

export const CLIENT_TOOL_REGISTRY: Record<string, ClientToolLoader> = {
  "json-formatter": () => import("@/tools/engines/json-formatter"),
  "case-converter": () => import("@/tools/engines/case-converter"),
  "percentage-calculator": () => import("@/tools/engines/percentage-calculator"),
};

export const CLIENT_ENGINE_CODES = Object.keys(CLIENT_TOOL_REGISTRY);

export async function loadClientTool(engineCode: string): Promise<ClientTool | null> {
  const loader = CLIENT_TOOL_REGISTRY[engineCode];
  if (!loader) return null;
  const mod = await loader();
  return mod.default;
}
