/* Checked above the loading skeleton, so a missing or moved category answers 404 / 308 instead of 200. */
import type { ReactNode } from "react";
import { loadNode, redirectOldSlug } from "./load";

export default async function CategoryLayout({ children, params }: { children: ReactNode; params: Promise<{ path: string[] }> }) {
  const { path } = await params;
  if (!(await loadNode(path))) await redirectOldSlug(path);
  return children;
}
