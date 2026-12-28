/* The screen registry. Every tool gets a workspace automatically (see lib/infer.ts); register a screen only to change how one tool, or a whole category, looks. */
import { CLIENT_CATEGORY_SLUGS } from "@/tools/client/slugs";
import type { ToolScreen } from "./lib/types";

/** Screens are registered per tool family ("calculator-tools"). The catalogue's categories were reorganised
    (docs/CATEGORY_MIGRATION.md), so the category slug a page passes no longer names the family. */
const FAMILY = new Map<string, string>(
  Object.entries(CLIENT_CATEGORY_SLUGS).flatMap(([family, slugs]) => (slugs as readonly string[]).map((slug) => [slug, family] as const)),
);

const TOOL_SCREENS = new Map<string, ToolScreen>();
const CATEGORY_SCREENS = new Map<string, ToolScreen>();

/** Override one tool (matched by slug). */
export function registerToolScreen(slug: string, screen: ToolScreen): void {
  TOOL_SCREENS.set(slug, screen);
}

/** Defaults for every tool in a category (matched by category slug). A tool's own screen is merged on top. */
export function registerCategoryScreen(categorySlug: string, screen: ToolScreen): void {
  CATEGORY_SCREENS.set(categorySlug, screen);
}

/** The screen for a tool: category defaults, then the tool's own overrides (panels are merged one by one). */
export function getToolScreen(slug: string, categorySlug?: string | null): ToolScreen | undefined {
  const base = (categorySlug ? CATEGORY_SCREENS.get(categorySlug) : undefined) ?? CATEGORY_SCREENS.get(FAMILY.get(slug) ?? "");
  const own = TOOL_SCREENS.get(slug);
  if (!base && !own) return undefined;
  return { ...base, ...own, panels: { ...base?.panels, ...own?.panels } };
}

/** True when the new workspace should render this tool. */
export function usesWorkspace(slug: string, categorySlug?: string | null): boolean {
  return getToolScreen(slug, categorySlug)?.legacy !== true;
}

/** Test helper. */
export function clearScreensForTests(): void {
  TOOL_SCREENS.clear();
  CATEGORY_SCREENS.clear();
}
