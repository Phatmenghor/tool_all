/* Tool guide: ONE card under the workspace. How to use + supported formats are always visible; About and Good to know start
 * open, and each FAQ answer starts closed; all of them are collapsible (rendered in the HTML either way, so SEO / JSON-LD are unaffected). Server Component; only the
 * disclosure widget (GuideCollapsible) is a client component. */
import { ArrowRight, BookOpen, CircleHelp, Info, Lightbulb, ShieldCheck } from "lucide-react";
import { AppBadge, AppCard } from "@/components/custom";
import { GuideCollapsible } from "@/components/site/guide-collapsible";
import { translator, type Locale } from "@/i18n";
import { buildToolGuide } from "@/lib/tool-guide";
import { ToolDefinitionJson, ToolSummary } from "@/types/catalog";

export interface ToolSectionItem {
  id: string;
  sectionKey: string;
  sectionType: string;
  titleEn: string;
  titleKh?: string | null;
  subtitleEn?: string | null;
  subtitleKh?: string | null;
  bodyHtmlEn?: string | null;
  bodyHtmlKh?: string | null;
}

export interface ToolFaqDbItem {
  id: string;
  questionEn: string;
  questionKh?: string | null;
  answerHtmlEn: string;
  answerHtmlKh?: string | null;
}

export interface ToolContentPayload {
  sections: ToolSectionItem[];
  faqs: ToolFaqDbItem[];
}

interface ToolDetailsSectionProps {
  locale: Locale;
  tool: Pick<ToolSummary, "name" | "slug" | "strategy">;
  limitations?: string | null;
  definition: ToolDefinitionJson;
  content: ToolContentPayload;
}

/* CatalogSyncService.seedDefaultToolContent() writes the same boilerplate for every tool. It is replaced here by the friendlier
 * generated copy; anything an editor wrote by hand (i.e. does not match the boilerplate) is still shown. */
const LEGACY_OVERVIEW = /files and get clean .+ results in seconds, with no software installation required\.<\/p>$/;
const LEGACY_PRIVACY = /^<p>(Your documents are secret and private\.|ឯកសាររបស់អ្នកត្រូវបានរក្សាជាការសម្ងាត់)/;
const LEGACY_FAQ_Q = /^(Are my files kept private when using |What input and output formats does )/;

const pick = (isKh: boolean, kh?: string | null, en?: string | null) => (isKh && kh ? kh : en) || "";

export function ToolDetailsSection({ locale, tool, limitations, definition, content }: ToolDetailsSectionProps) {
  const t = translator(locale);
  const isKh = locale === "kh";
  const guide = buildToolGuide({ tool, definition, limitations, locale });

  const sections = content.sections ?? [];
  const editedOverview = sections.filter((s) => s.sectionKey === "overview" && !LEGACY_OVERVIEW.test(s.bodyHtmlEn ?? ""));
  const editedPrivacy = sections.filter((s) => s.sectionKey === "privacy" && !LEGACY_PRIVACY.test(s.bodyHtmlEn ?? s.bodyHtmlKh ?? ""));
  const extraSections = sections.filter((s) => s.sectionKey !== "overview" && s.sectionKey !== "privacy");
  const dbFaqs = (content.faqs ?? []).filter((f) => !LEGACY_FAQ_Q.test(f.questionEn));

  const renderHtmlSection = (s: ToolSectionItem) => {
    const title = pick(isKh, s.titleKh, s.titleEn);
    const subtitle = pick(isKh, s.subtitleKh, s.subtitleEn);
    const html = pick(isKh, s.bodyHtmlKh, s.bodyHtmlEn);
    if (!title && !html) return null;
    return (
      <GuideCollapsible key={s.id} defaultOpen title={title || t("guide.aboutTitle")} icon={<Info className="h-4 w-4 text-primary" aria-hidden="true" />}>
        {subtitle && <p>{subtitle}</p>}
        {html && <div className="prose prose-sm max-w-none leading-relaxed text-muted-foreground dark:prose-invert" dangerouslySetInnerHTML={{ __html: html }} />}
      </GuideCollapsible>
    );
  };

  const faqCount = guide.faqs.length + dbFaqs.length;

  return (
    <AppCard className="overflow-hidden rounded-3xl p-0" aria-label={t("guide.title")}>
      {/* Always visible: steps + formats */}
      <div className="space-y-5 p-5 sm:p-6">
        <section aria-labelledby="guide-howto" className="space-y-3">
          <h2 id="guide-howto" className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            <BookOpen className="h-4 w-4 text-primary" aria-hidden="true" /> {t("guide.howToTitle")}
          </h2>
          <ol className="space-y-3">
            {guide.steps.map((step, i) => (
              <li key={i} className="flex items-start gap-3">
                <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-semibold text-primary" aria-hidden="true">
                  {i + 1}
                </span>
                <p className="text-sm leading-relaxed text-foreground/90">{step}</p>
              </li>
            ))}
          </ol>
        </section>

        {guide.inputFormats.length + guide.outputFormats.length > 0 && (
          <section aria-labelledby="guide-formats" className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-2xl bg-muted/50 px-4 py-3">
            <h2 id="guide-formats" className="sr-only">{t("guide.formatsTitle")}</h2>
            {guide.inputFormats.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="mr-1 text-xs text-muted-foreground">{t("guide.formatsIn")}</span>
                {guide.inputFormats.map((f) => <AppBadge key={f} variant="secondary">{f}</AppBadge>)}
              </div>
            )}
            {guide.inputFormats.length > 0 && guide.outputFormats.length > 0 && <ArrowRight className="h-4 w-4 text-muted-foreground rtl:rotate-180" aria-hidden="true" />}
            {guide.outputFormats.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="mr-1 text-xs text-muted-foreground">{t("guide.formatsOut")}</span>
                {guide.outputFormats.map((f) => <AppBadge key={f} variant="outline" className="border-primary/40 text-primary">{f}</AppBadge>)}
              </div>
            )}
          </section>
        )}
      </div>

      {/* Collapsible details */}
      <div className="divide-y divide-border border-t border-border px-5 sm:px-6">
        <GuideCollapsible defaultOpen title={t("guide.aboutTitle")} icon={<Info className="h-4 w-4 text-primary" aria-hidden="true" />}>
          <p>{guide.about}</p>
          {editedOverview.map((s) => {
            const html = pick(isKh, s.bodyHtmlKh, s.bodyHtmlEn);
            return html ? <div key={s.id} className="prose prose-sm max-w-none leading-relaxed text-muted-foreground dark:prose-invert" dangerouslySetInnerHTML={{ __html: html }} /> : null;
          })}
        </GuideCollapsible>

        {guide.limits.length > 0 && (
          <GuideCollapsible defaultOpen title={t("guide.limitsTitle")} icon={<Lightbulb className="h-4 w-4 text-amber-500" aria-hidden="true" />}>
            <ul className="list-disc space-y-2 pl-5 marker:text-muted-foreground/60">
              {guide.limits.map((l, i) => <li key={i}>{l}</li>)}
            </ul>
          </GuideCollapsible>
        )}

        {extraSections.map(renderHtmlSection)}
        {editedPrivacy.map(renderHtmlSection)}

        {faqCount > 0 && (
          <section aria-labelledby="guide-faq" className="py-3">
            <h2 id="guide-faq" className="mb-1 flex items-center gap-2 text-sm font-semibold text-foreground">
              <CircleHelp className="h-4 w-4 text-primary" aria-hidden="true" /> {t("guide.faqTitle")}
            </h2>
            <div className="divide-y divide-border/60">
              {guide.faqs.map((f, i) => (
                <GuideCollapsible key={`g${i}`} variant="item" title={f.q}>
                  <p>{f.a}</p>
                </GuideCollapsible>
              ))}
              {dbFaqs.map((f) => (
                <GuideCollapsible key={f.id} variant="item" title={pick(isKh, f.questionKh, f.questionEn)}>
                  <div className="prose prose-sm max-w-none text-muted-foreground dark:prose-invert" dangerouslySetInnerHTML={{ __html: pick(isKh, f.answerHtmlKh, f.answerHtmlEn) }} />
                </GuideCollapsible>
              ))}
            </div>
          </section>
        )}
      </div>

      <p className="flex items-start gap-2 border-t border-border bg-muted/30 px-5 py-3 text-xs leading-relaxed text-muted-foreground sm:px-6 sm:text-sm">
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" aria-hidden="true" />
        <span>{guide.privacy}</span>
      </p>
    </AppCard>
  );
}
