/* Which documentation sections the database guide already says, so the built-in doc does not say them again. */
import type { ToolContentPayload } from "@/features/categories/components/tool-details-section";

export function guideCoverage(content?: ToolContentPayload): { guide: string[]; faq: boolean } {
  const sections = (content?.sections ?? []).filter((s) => s.visible !== false && (s.bodyHtmlEn?.trim() || s.bodyHtmlKh?.trim()));
  const isHowTo = (s: (typeof sections)[number]) => s.sectionKey === "how_to_use" || s.sectionType === "STEPS";
  const isPrivacy = (s: (typeof sections)[number]) => s.sectionKey === "privacy" || s.sectionType === "PRIVACY";
  const guide: string[] = [];
  if (sections.some(isHowTo)) guide.push("steps");
  if (sections.some(isPrivacy)) guide.push("security");
  if (sections.some((s) => !isHowTo(s) && !isPrivacy(s))) guide.push("overview", "purpose", "when");
  return { guide, faq: (content?.faqs ?? []).some((f) => f.active !== false) };
}
