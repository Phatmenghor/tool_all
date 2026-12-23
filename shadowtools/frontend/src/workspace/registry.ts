/* The screen registry. Every tool gets a workspace automatically (see lib/infer.ts); register a screen only to change how one tool, or a whole catalog, looks. */
import type { ToolScreen } from "./lib/types";

const TOOL_SCREENS = new Map<string, ToolScreen>();
const CATALOG_SCREENS = new Map<string, ToolScreen>();

/** Override one tool (matched by slug). */
export function registerToolScreen(slug: string, screen: ToolScreen): void {
  TOOL_SCREENS.set(slug, screen);
}

/** Defaults for every tool in a catalog (matched by catalog slug). A tool's own screen is merged on top. */
export function registerCatalogScreen(catalogSlug: string, screen: ToolScreen): void {
  CATALOG_SCREENS.set(catalogSlug, screen);
}

/** The screen for a tool: catalog defaults, then the tool's own overrides (panels are merged one by one). */
export function getToolScreen(slug: string, catalogSlug?: string | null): ToolScreen | undefined {
  const base = catalogSlug ? CATALOG_SCREENS.get(catalogSlug) : undefined;
  const own = TOOL_SCREENS.get(slug);
  if (!base && !own) return undefined;
  return { ...base, ...own, panels: { ...base?.panels, ...own?.panels } };
}

/** True when the new workspace should render this tool. */
export function usesWorkspace(slug: string, catalogSlug?: string | null): boolean {
  return getToolScreen(slug, catalogSlug)?.legacy !== true;
}

/** Test helper. */
export function clearScreensForTests(): void {
  TOOL_SCREENS.clear();
  CATALOG_SCREENS.clear();
}
