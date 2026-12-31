/* Fallback documentation for tools without a hand-written ToolDoc: built from the content already in the database
 * (short description, how-to steps, options, examples, FAQs, limits and related tools). */
import type { ToolContentPayload } from "@/features/categories/components/tool-details-section";
import type { ToolDetail } from "@/features/categories";
import type { DocExample, DocField, DocText, ToolDoc } from "./types";

const SECURITY_BROWSER: DocText = {
  en: "This tool runs in your browser: the content you enter is processed on your device and is not uploaded.",
  kh: "ឧបករណ៍នេះដំណើរការក្នុងកម្មវិធីរុករករបស់អ្នក៖ ខ្លឹមសារដែលអ្នកបញ្ចូលត្រូវបានដំណើរការលើឧបករណ៍របស់អ្នក ហើយមិនត្រូវបានផ្ទុកឡើងទេ។",
};

const stripTags = (html: string) =>
  html
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/\s+/g, " ")
    .trim();

/** Items of the first <ol>/<ul> of an HTML body, as plain text. */
function listItems(html?: string | null): string[] {
  if (!html) return [];
  return [...html.matchAll(/<li[^>]*>([\s\S]*?)<\/li>/gi)].map((m) => stripTags(m[1])).filter(Boolean);
}

const text = (en: string, kh?: string | null): DocText => ({ en, kh: kh && kh.trim() ? kh : en });

/** Steps: the database how-to section (EN + KH) when present, else the definition's `howTo` list. */
function steps(detail: ToolDetail, content?: ToolContentPayload): DocText[] {
  const section = content?.sections.find((s) => /how/i.test(s.sectionKey) && s.visible !== false);
  const en = listItems(section?.bodyHtmlEn);
  if (en.length > 0) {
    const kh = listItems(section?.bodyHtmlKh);
    return en.map((s, i) => text(s, kh[i]));
  }
  return (detail.definition.howTo ?? []).map((s) => text(stripTags(s)));
}

function fields(detail: ToolDetail): DocField[] {
  return (detail.definition.options ?? []).map((o) => ({
    name: o.label || o.name,
    description: text(o.help ?? o.label ?? o.name, o.helpKh ?? o.labelKh),
    default: o.default === undefined ? undefined : String(o.default),
    allowed: o.options?.map((x) => x.label || x.value),
  }));
}

function examples(detail: ToolDetail): DocExample[] {
  return (detail.definition.workspace?.examples ?? []).map((e) => ({ title: text(e.label, e.labelKh), code: e.text, language: "text" }));
}

/** A doc made only from database content; arrays may be empty (the viewer hides empty sections). */
export function buildFallbackDoc(detail: ToolDetail, content?: ToolContentPayload): ToolDoc {
  const { tool, definition } = detail;
  const overview = text(tool.shortDescription ?? tool.name);
  const faqs = (content?.faqs ?? [])
    .filter((f) => f.active !== false)
    .map((f) => ({
      question: text(stripTags(f.questionEn), f.questionKh && stripTags(f.questionKh)),
      answer: text(stripTags(f.answerHtmlEn), f.answerHtmlKh && stripTags(f.answerHtmlKh)),
    }));
  const limitations: DocText[] = [];
  if (definition.requires) limitations.push(text(definition.requires));
  if (definition.files) {
    const accept = definition.files.accept.join(", ");
    limitations.push({
      en: `Accepted files: ${accept} (${definition.files.min}-${definition.files.max} files).`,
      kh: `ឯកសារដែលទទួលយក៖ ${accept} (${definition.files.min}-${definition.files.max} ឯកសារ)។`,
    });
  }
  return {
    slug: tool.slug,
    overview,
    purpose: text(detail.seoDescription ?? tool.shortDescription ?? tool.name),
    whenToUse: overview,
    steps: steps(detail, content),
    fields: fields(detail),
    examples: { basic: examples(detail), advanced: [] },
    useCases: [],
    bestPractices: [],
    errors: [],
    security: tool.strategy === "CLIENT_SIDE" ? [SECURITY_BROWSER] : [],
    compatibility: [],
    verify: [],
    links: [],
    related: detail.related.map((r) => r.slug),
    faq: faqs,
    limitations,
  };
}
