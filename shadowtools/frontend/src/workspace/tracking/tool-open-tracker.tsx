"use client";

/* Component that counts tool opens and updates the recent list. */
import { useToolOpenTracking } from "./use-tool-open-tracking";
import { useRecentTools } from "../hooks/use-recent-tools";

/** Renders nothing. Place it once on every tool page: it counts the open and adds the tool to the visitor's recent list. */
export function ToolOpenTracker({ slug, name, enabled = true }: { slug: string; name: string; enabled?: boolean }) {
  useToolOpenTracking(slug, enabled);
  useRecentTools(slug, name, enabled);
  return null;
}
