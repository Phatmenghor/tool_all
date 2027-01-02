/* Tool guide: one readable column on the Documentation tab, rendered 100% from the backend database (content.sections + content.faqs, EN / KH).
 * How to use + supported formats are always visible; every other section starts open and each FAQ starts closed; all are collapsible
 * (rendered in the HTML either way, so SEO / JSON-LD are unaffected). Nothing is generated on the frontend: a tool with no content renders nothing.
 * Server Component; only the disclosure widget (GuideCollapsible) is a client component. */
import { ArrowRight, ShieldCheck } from "lucide-react";
import { GuideCollapsible } from "@/components/site/guide-collapsible";
import { translator, type Locale } from "@/i18n";
import { guideLabelPairs, localizeGuideHtml } from "@/i18n/guide-text";
import { ToolDefinitionJson } from "@/features/categories";

/** One guide section of a tool. */
export interface ToolSectionItem {
  id: string;
  sectionKey: string;
  sectionType: string;
  titleEn: string;
  titleKh?: string | null;
  bodyHtmlEn?: string | null;
  bodyHtmlKh?: string | null;
  sortOrder?: number;
  /** Admin preview payloads also carry hidden sections; the customer view never shows them. */
  visible?: boolean;
}

/** One FAQ of a tool. */
interface ToolFaqDbItem {
  id: string;
  questionEn: string;
  questionKh?: string | null;
  answerHtmlEn: string;
  answerHtmlKh?: string | null;
  sortOrder?: number;
  active?: boolean;
}

/** Guide sections and FAQs of a tool. */
export interface ToolContentPayload {
  sections: ToolSectionItem[];
  faqs: ToolFaqDbItem[];
}

interface ToolDetailsSectionProps {
  locale: Locale;
  definition: ToolDefinitionJson;
  content: ToolContentPayload;
  /** Render only the questions, or everything but them; both when not set. */
  part?: "guide" | "faq";
}

/** KH when it is non-blank, otherwise EN. */
export const pick = (isKh: boolean, kh?: string | null, en?: string | null) => (isKh && kh && kh.trim() ? kh : en) || "";

const bySort = <T extends { sortOrder?: number }>(a: T, b: T) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0);
const dotted = (ext: string) => (/^[a-z0-9.]+$/i.test(ext) ? `.${ext.toUpperCase()}` : ext.toUpperCase());

/** Format pills come straight from the tool definition (accepted files -> output). */
function formatPills(definition: ToolDefinitionJson) {
  const input = (definition.files?.accept ?? []).filter((a) => a !== "*").map((a) => a.toUpperCase());
  const output = (definition.output ?? "")
    .split("|")
    .map((o) => o.trim().toLowerCase())
    .filter((o) => o && o !== "text" && o !== "file")
    .map(dotted);
  return { input, output };
}

const isHowTo = (s: ToolSectionItem) => s.sectionKey === "how_to_use" || s.sectionType === "STEPS";
const isPrivacy = (s: ToolSectionItem) => s.sectionKey === "privacy" || s.sectionType === "PRIVACY";

/** Guide, formats, limits and FAQ block of a tool page. */
export function ToolDetailsSection({ locale, definition, content, part }: ToolDetailsSectionProps) {
  const t = translator(locale);
  const isKh = locale === "kh";

  const sections = part === "faq" ? [] : [...(content.sections ?? [])].filter((s) => s.visible !== false).sort(bySort);
  const faqs = part === "guide" ? [] : [...(content.faqs ?? [])].filter((f) => f.active !== false).sort(bySort);
  const howTo = sections.find(isHowTo);
  const privacy = sections.find(isPrivacy);
  const extra = sections.filter((s) => s !== howTo && s !== privacy);
  const pills = part === "faq" ? { input: [], output: [] } : formatPills(definition);
  /** Guide text in the page language; the Khmer text has its English option names swapped for the Khmer labels. */
  const pairs = isKh ? guideLabelPairs(t, definition) : null;
  const guideHtml = (kh?: string | null, en?: string | null) => {
    const html = pick(isKh, kh, en);
    return pairs && kh?.trim() ? localizeGuideHtml(html, pairs) : html;
  };
  const howToHtml = howTo ? guideHtml(howTo.bodyHtmlKh, howTo.bodyHtmlEn) : "";
  const privacyHtml = privacy ? guideHtml(privacy.bodyHtmlKh, privacy.bodyHtmlEn) : "";
  const hasPills = pills.input.length + pills.output.length > 0;

  const renderSection = (s: ToolSectionItem) => {
    const title = pick(isKh, s.titleKh, s.titleEn);
    const html = guideHtml(s.bodyHtmlKh, s.bodyHtmlEn);
    if (!title && !html) return null;
    return (
      <GuideCollapsible key={s.id} defaultOpen title={title || t("guide.aboutTitle")}>
        {html && (
          <div
            className="rt-content prose prose-sm dark:prose-invert max-w-none leading-relaxed text-muted-foreground"
            dangerouslySetInnerHTML={{ __html: html }}
          />
        )}
      </GuideCollapsible>
    );
  };

  if (!howToHtml && !hasPills && extra.length === 0 && faqs.length === 0 && !privacyHtml) return null;

  /** Format names as plain text: "Input .PDF -> Output .DOCX". */
  const formatList = (label: string, list: string[]) =>
    list.length > 0 && (
      <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
        <span className="text-muted-foreground">{label}</span>
        {list.map((f) => (
          <span key={f} className="font-medium text-foreground">
            {f}
          </span>
        ))}
      </div>
    );

  return (
    <section className="mx-auto w-full max-w-3xl space-y-12 pt-8 lg:space-y-14 lg:pt-10" aria-label={t("guide.title")}>
      {(howToHtml || hasPills) && (
        <div className="space-y-5">
          {howToHtml && (
            <section aria-labelledby="guide-howto" className="space-y-4">
              <h2 id="guide-howto" className="title-section break-words">
                {pick(isKh, howTo?.titleKh, howTo?.titleEn) || t("guide.howToTitle")}
              </h2>
              <div
                className="rt-content rt-steps text-base leading-relaxed text-foreground"
                dangerouslySetInnerHTML={{ __html: howToHtml }}
              />
            </section>
          )}

          {hasPills && (
            <section aria-labelledby="guide-formats" className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
              <h2 id="guide-formats" className="sr-only">
                {t("guide.formatsTitle")}
              </h2>
              {formatList(t("guide.formatsIn"), pills.input)}
              {pills.input.length > 0 && pills.output.length > 0 && (
                <ArrowRight className="h-4 w-4 text-muted-foreground rtl:rotate-180" aria-hidden="true" />
              )}
              {formatList(t("guide.formatsOut"), pills.output)}
            </section>
          )}
        </div>
      )}

      {extra.length > 0 && <div className="divide-y divide-border border-y border-border">{extra.map(renderSection)}</div>}

      {faqs.length > 0 && (
        <section aria-labelledby="guide-faq" className="space-y-4">
          <h2 id="guide-faq" className="title-section break-words">
            {t("guide.faqTitle")}
          </h2>
          <div className="divide-y divide-border border-y border-border">
            {faqs.map((f) => (
              <GuideCollapsible key={f.id} variant="item" title={pick(isKh, f.questionKh, f.questionEn)}>
                <div
                  className="rt-content prose prose-sm dark:prose-invert max-w-none text-muted-foreground"
                  dangerouslySetInnerHTML={{ __html: guideHtml(f.answerHtmlKh, f.answerHtmlEn) }}
                />
              </GuideCollapsible>
            ))}
          </div>
        </section>
      )}

      {privacyHtml && (
        <div className="flex items-start gap-2 text-sm leading-relaxed text-muted-foreground">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-success" aria-hidden="true" />
          <div className="rt-content min-w-0" dangerouslySetInnerHTML={{ __html: privacyHtml }} />
        </div>
      )}
    </section>
  );
}
