/* Database-driven tool guide: How to use first, overview/formats/FAQ next, privacy notice at bottom. */
import { ShieldCheck } from "lucide-react";
import { Locale } from "@/i18n";
import { ToolDefinitionJson } from "@/types/catalog";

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
  limitations?: string | null;
  definition: ToolDefinitionJson;
  content: ToolContentPayload;
  labels: {
    howTo: string;
    formats: string;
    limitations: string;
    faq: string;
  };
}

export function ToolDetailsSection({
  locale,
  limitations,
  definition,
  content,
  labels,
}: ToolDetailsSectionProps) {
  const isKh = locale === "kh";
  const accepted = definition.files?.accept ?? [];
  const howTo = definition.howTo ?? [];
  const dbFaqs = content.faqs ?? [];
  const fallbackFaqs = definition.faq ?? [];
  const mainSections = content.sections.filter((s) => s.sectionKey !== "privacy");
  const privacySections = content.sections.filter((s) => s.sectionKey === "privacy");

  const renderSection = (section: ToolSectionItem) => {
    const title = (isKh ? section.titleKh : null) || section.titleEn;
    const subtitle = (isKh ? section.subtitleKh : null) || section.subtitleEn;
    const bodyHtml = (isKh ? section.bodyHtmlKh : null) || section.bodyHtmlEn;
    if (!title && !bodyHtml) return null;

    return (
      <section key={section.id} className="space-y-2">
        {title && <h2 className="text-xl font-semibold text-foreground">{title}</h2>}
        {subtitle && <p className="text-sm text-muted-foreground">{subtitle}</p>}
        {bodyHtml && (
          <div
            className="prose prose-sm max-w-none leading-relaxed text-muted-foreground dark:prose-invert"
            dangerouslySetInnerHTML={{ __html: bodyHtml }}
          />
        )}
      </section>
    );
  };

  return (
    <div className="max-w-3xl space-y-8">
      {/* 1. How to use (first) */}
      {howTo.length > 0 && (
        <section aria-labelledby="howto" className="space-y-3">
          <h2 id="howto" className="text-xl font-semibold text-foreground">
            {labels.howTo}
          </h2>
          <ol className="list-decimal space-y-2 pl-5 text-sm leading-relaxed text-muted-foreground">
            {howTo.map((step) => (
              <li key={step}>{step}</li>
            ))}
          </ol>
        </section>
      )}

      {/* 2. Per-tool overview & use-case sections from database */}
      {mainSections.map(renderSection)}

      {/* 3. Supported formats */}
      {accepted.length > 0 && (
        <section aria-labelledby="specs" className="space-y-1.5">
          <h2 id="specs" className="text-xl font-semibold text-foreground">
            {labels.formats}
          </h2>
          <p className="text-sm text-muted-foreground">
            {accepted.join(", ")}
            {definition.output ? ` → ${definition.output.replace(/\|/g, " or ").toUpperCase()}` : ""}
          </p>
        </section>
      )}

      {/* 4. Limitations */}
      {(limitations || definition.requires) && (
        <section aria-labelledby="limits" className="space-y-1.5">
          <h2 id="limits" className="text-xl font-semibold text-foreground">
            {labels.limitations}
          </h2>
          {limitations && <p className="text-sm leading-relaxed text-muted-foreground">{limitations}</p>}
        </section>
      )}

      {/* 5. FAQs */}
      {(dbFaqs.length > 0 || fallbackFaqs.length > 0) && (
        <section aria-labelledby="faq" className="space-y-3">
          <h2 id="faq" className="text-xl font-semibold text-foreground">
            {labels.faq}
          </h2>
          <div className="divide-y divide-border rounded-xl border border-border bg-card">
            {dbFaqs.length > 0
              ? dbFaqs.map((f) => {
                  const q = (isKh ? f.questionKh : null) || f.questionEn;
                  const a = (isKh ? f.answerHtmlKh : null) || f.answerHtmlEn;
                  return (
                    <details key={f.id} className="group p-4">
                      <summary className="cursor-pointer list-none text-sm font-medium text-foreground marker:hidden focus:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                        {q}
                      </summary>
                      <div
                        className="prose prose-sm mt-2 max-w-none text-muted-foreground dark:prose-invert"
                        dangerouslySetInnerHTML={{ __html: a }}
                      />
                    </details>
                  );
                })
              : fallbackFaqs.map((f) => (
                  <details key={f.q} className="group p-4">
                    <summary className="cursor-pointer list-none text-sm font-medium text-foreground marker:hidden focus:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                      {f.q}
                    </summary>
                    <p className="mt-2 text-sm text-muted-foreground">{f.a}</p>
                  </details>
                ))}
          </div>
        </section>
      )}

      {/* 6. Privacy & Zero-Storage mention at the bottom */}
      <div className="space-y-4 border-t border-border/60 pt-6">
        {privacySections.map(renderSection)}
        <p className="flex items-center gap-2 text-xs text-muted-foreground sm:text-sm">
          <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-500" />
          <span>
            {isKh
              ? "ឯកសាររបស់អ្នកត្រូវបានដំណើរការដោយឯកជនភាព និងលុបចោលដោយស្វ័យប្រវត្តិ — មិនត្រូវបានរក្សាទុកជាអចិន្ត្រៃយ៍ឡើយ។"
              : "Your files are secret, processed in isolation, and deleted automatically — never stored permanently."}
          </span>
        </p>
      </div>
    </div>
  );
}
