import type { ToolDoc } from "./types";

const docs = new Map<string, ToolDoc>();

export function getRegisteredDoc(slug: string): ToolDoc | undefined {
  return docs.get(slug);
}

export function registeredDocSlugs(): string[] {
  return [...docs.keys()];
}

export function registerDocs(source: readonly ToolDoc[]): void {
  for (const doc of source) docs.set(doc.slug, doc);
}

export function clearDocs(): void {
  docs.clear();
}
