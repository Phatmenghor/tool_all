/* Completeness checks for ToolDocs. The Nginx docs test uses `docCoverage(slugs)`; every registered doc is checked by tools/docs/__tests__. */
import { getRegisteredDoc } from "./registry";
import type { DocText, ToolDoc } from "./types";

const filled = (t: DocText | undefined, lang: "en" | "kh") => Boolean(t && t[lang] && t[lang].trim().length > 0);

/** Problems of one doc; an empty list means complete in both languages. */
export function docIssues(doc: ToolDoc): string[] {
  const issues: string[] = [];
  const text = (label: string, t: DocText | undefined) => {
    for (const lang of ["en", "kh"] as const) if (!filled(t, lang)) issues.push(`${doc.slug}: ${label} (${lang}) is empty`);
  };
  const list = (label: string, items: readonly unknown[], each: (item: never, i: number) => void) => {
    if (items.length === 0) issues.push(`${doc.slug}: ${label} has no entries`);
    items.forEach((item, i) => each(item as never, i));
  };
  text("overview", doc.overview);
  text("purpose", doc.purpose);
  text("whenToUse", doc.whenToUse);
  list("steps", doc.steps, (s: DocText, i) => text(`steps[${i}]`, s));
  list("fields", doc.fields, (f: ToolDoc["fields"][number], i) => {
    if (!f.name.trim()) issues.push(`${doc.slug}: fields[${i}] has no name`);
    text(`fields[${i}].description`, f.description);
  });
  list("examples.basic", doc.examples.basic, (e: ToolDoc["examples"]["basic"][number], i) => {
    text(`examples.basic[${i}].title`, e.title);
    if (!e.code.trim()) issues.push(`${doc.slug}: examples.basic[${i}] has no code`);
  });
  list("examples.advanced", doc.examples.advanced, (e: ToolDoc["examples"]["advanced"][number], i) => {
    text(`examples.advanced[${i}].title`, e.title);
    if (!e.code.trim()) issues.push(`${doc.slug}: examples.advanced[${i}] has no code`);
  });
  list("useCases", doc.useCases, (s: DocText, i) => text(`useCases[${i}]`, s));
  list("bestPractices", doc.bestPractices, (s: DocText, i) => text(`bestPractices[${i}]`, s));
  list("errors", doc.errors, (e: ToolDoc["errors"][number], i) => {
    text(`errors[${i}].problem`, e.problem);
    text(`errors[${i}].cause`, e.cause);
    text(`errors[${i}].fix`, e.fix);
  });
  list("security", doc.security, (s: DocText, i) => text(`security[${i}]`, s));
  list("compatibility", doc.compatibility, (c: ToolDoc["compatibility"][number], i) => text(`compatibility[${i}].support`, c.support));
  list("verify", doc.verify, (c: ToolDoc["verify"][number], i) => {
    text(`verify[${i}].label`, c.label);
    if (!c.command.trim()) issues.push(`${doc.slug}: verify[${i}] has no command`);
  });
  list("links", doc.links, (l: ToolDoc["links"][number], i) => {
    text(`links[${i}].label`, l.label);
    if (!/^https?:\/\//.test(l.url)) issues.push(`${doc.slug}: links[${i}].url must be http(s)`);
  });
  if (doc.related.length === 0) issues.push(`${doc.slug}: related has no entries`);
  return issues;
}

export interface DocCoverage {
  /** Slugs without a registered doc. */
  missing: string[];
  /** Per-slug problems of docs that exist but are incomplete. */
  incomplete: Record<string, string[]>;
  /** True when every slug has a complete doc. */
  ok: boolean;
}

/** Checks that every slug has a registered, complete (EN + KH) doc: `expect(docCoverage(slugs).ok).toBe(true)`. */
export function docCoverage(slugs: readonly string[], lookup: (slug: string) => ToolDoc | undefined = getRegisteredDoc): DocCoverage {
  const missing: string[] = [];
  const incomplete: Record<string, string[]> = {};
  for (const slug of slugs) {
    const doc = lookup(slug);
    if (!doc) {
      missing.push(slug);
      continue;
    }
    const issues = docIssues(doc);
    if (issues.length) incomplete[slug] = issues;
  }
  return { missing, incomplete, ok: missing.length === 0 && Object.keys(incomplete).length === 0 };
}
