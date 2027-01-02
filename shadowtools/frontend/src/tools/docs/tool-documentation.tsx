/* ToolDocumentation: the Documentation tab of a tool page. Sections with anchors, copy buttons, EN/KH, syntax-highlighted blocks. */
"use client";

import { useToolDoc } from "./use-tool-doc";

import { useEffect, useMemo } from "react";
import { Link as LinkIcon } from "lucide-react";
import { AppAlert } from "@/components/custom/app-alert";
import { AppBadge } from "@/components/custom/app-badge";
import { AppLink } from "@/components/custom/app-link";
import { AppSimpleTable } from "@/components/custom/app-table";
import { EmptyState } from "@/components/site/empty-state";
import { ROUTES } from "@/constants/app-routes/routes";
import { useOptionalI18n } from "@/context/i18n-provider";
import { DocCodeBlock } from "./doc-code-block";
import type { DocExample, DocLocale, DocSource, DocText, ToolDoc } from "./types";

export interface ToolDocumentationProps {
  doc: ToolDoc;
  source?: DocSource;
  /** Section ids left out because the page already shows that content elsewhere. */
  omit?: readonly string[];
  /** Also left out while the doc is the built-in one: the database guide above says it. */
  covered?: readonly string[];
  /** Called when the hand-written documentation is what is shown. */
  onWritten?: () => void;
}

type Pick = (t: DocText) => string;

/** Heading with a copyable anchor link. */
function Heading({ id, children }: { id: string; children: string }) {
  const { t } = useOptionalI18n();
  return (
    <h2 id={id} className="title-section group flex scroll-mt-24 items-center gap-2">
      {children}
      <a
        href={`#${id}`}
        aria-label={t("toolDocs.anchor", { section: children })}
        className="text-muted-foreground opacity-0 transition-opacity focus:opacity-100 group-hover:opacity-100"
      >
        <LinkIcon className="h-4 w-4" aria-hidden="true" />
      </a>
    </h2>
  );
}

/** Example list shared by the Documentation and Examples tabs. */
export function DocExamples({ examples, pick, idPrefix }: { examples: readonly DocExample[]; pick: Pick; idPrefix: string }) {
  return (
    <div className="space-y-5">
      {examples.map((e, i) => (
        <div key={`${idPrefix}-${i}`} className="space-y-2" data-testid="doc-example">
          <h3 className="text-sm font-semibold">{pick(e.title)}</h3>
          {e.description && <p className="text-sm text-muted-foreground">{pick(e.description)}</p>}
          <DocCodeBlock code={e.code} language={e.language} label={pick(e.title)} />
          {e.output && <DocCodeBlock code={e.output} language="text" label={pick(e.title)} />}
        </div>
      ))}
    </div>
  );
}

/** Paragraph list. */
function Bullets({ items, pick }: { items: readonly DocText[]; pick: Pick }) {
  return (
    <ul className="list-disc space-y-1.5 pl-5 text-sm leading-relaxed text-foreground/90">
      {items.map((x, i) => (
        <li key={i}>{pick(x)}</li>
      ))}
    </ul>
  );
}

/** The full documentation view of one tool. */
export function ToolDocumentation({ doc: initial, source: origin = "registry", omit, covered, onWritten }: ToolDocumentationProps) {
  const doc = useToolDoc(initial);
  const source = doc === initial ? origin : "registry";
  const { t, locale } = useOptionalI18n();
  const lang: DocLocale = locale === "kh" ? "kh" : "en";
  const pick: Pick = (x) => (x[lang] && x[lang].trim() ? x[lang] : x.en);

  const sections = useMemo(() => {
    const list: { id: string; title: string; show: boolean }[] = [
      { id: "overview", title: t("toolDocs.overview"), show: Boolean(doc.overview.en) },
      { id: "purpose", title: t("toolDocs.purpose"), show: Boolean(doc.purpose.en) && doc.purpose.en !== doc.overview.en },
      { id: "when", title: t("toolDocs.whenToUse"), show: Boolean(doc.whenToUse.en) && doc.whenToUse.en !== doc.overview.en },
      { id: "steps", title: t("toolDocs.steps"), show: doc.steps.length > 0 },
      { id: "fields", title: t("toolDocs.fields"), show: doc.fields.length > 0 },
      { id: "basic", title: t("toolDocs.basicExamples"), show: doc.examples.basic.length > 0 },
      { id: "advanced", title: t("toolDocs.advancedExamples"), show: doc.examples.advanced.length > 0 },
      { id: "use-cases", title: t("toolDocs.useCases"), show: doc.useCases.length > 0 },
      { id: "best-practices", title: t("toolDocs.bestPractices"), show: doc.bestPractices.length > 0 },
      { id: "errors", title: t("toolDocs.errors"), show: doc.errors.length > 0 },
      { id: "security", title: t("toolDocs.security"), show: doc.security.length > 0 },
      { id: "compatibility", title: t("toolDocs.compatibility"), show: doc.compatibility.length > 0 },
      { id: "verify", title: t("toolDocs.verify"), show: doc.verify.length > 0 },
      { id: "limitations", title: t("toolDocs.limitations"), show: (doc.limitations?.length ?? 0) > 0 },
      { id: "faq", title: t("toolDocs.faq"), show: (doc.faq?.length ?? 0) > 0 },
      { id: "links", title: t("toolDocs.links"), show: doc.links.length > 0 },
      { id: "related", title: t("toolDocs.related"), show: doc.related.length > 0 },
    ];
    const hidden = [...(omit ?? []), ...(source === "fallback" ? (covered ?? []) : [])];
    return list.filter((s) => s.show && !hidden.includes(s.id));
  }, [doc, t, omit, covered, source]);
  useEffect(() => {
    if (source === "registry") onWritten?.();
  }, [source, onWritten]);
  const title = (id: string) => sections.find((s) => s.id === id)?.title ?? id;
  const has = (id: string) => sections.some((s) => s.id === id);

  // deep link to a section (/tool?tab=docs#errors): the content renders after hydration, so scroll once it is there
  useEffect(() => {
    const hash = window.location.hash.slice(1);
    if (hash) document.getElementById(hash)?.scrollIntoView({ block: "start" });
  }, []);

  // With sections left out the page already has a guide above: only add what is left, in the same column.
  const addendum = Boolean(covered?.length) && source === "fallback";
  if (sections.length === 0) return addendum ? null : <EmptyState title={t("toolDocs.empty")} description={t("toolDocs.emptyHint")} />;

  return (
    <div
      className={addendum ? "mx-auto w-full max-w-3xl pt-8" : "lg:grid lg:grid-cols-[14rem_minmax(0,1fr)] lg:gap-8"}
      data-testid="tool-documentation"
      data-source={source}
    >
      <nav aria-label={t("toolDocs.onThisPage")} className={addendum ? "hidden" : "hidden lg:block"}>
        <ul className="sticky top-20 space-y-1 text-sm">
          {sections.map((s) => (
            <li key={s.id}>
              <a href={`#${s.id}`} className="block rounded-md px-2 py-1 text-muted-foreground hover:bg-accent hover:text-foreground">
                {s.title}
              </a>
            </li>
          ))}
        </ul>
      </nav>

      <div className="min-w-0 space-y-10">
        {source === "fallback" && !addendum && <AppAlert look="soft">{t("toolDocs.fallbackNote")}</AppAlert>}

        {has("overview") && (
          <section className="space-y-2">
            <Heading id="overview">{title("overview")}</Heading>
            <p className="text-sm leading-relaxed sm:text-base">{pick(doc.overview)}</p>
          </section>
        )}
        {has("purpose") && (
          <section className="space-y-2">
            <Heading id="purpose">{title("purpose")}</Heading>
            <p className="text-sm leading-relaxed sm:text-base">{pick(doc.purpose)}</p>
          </section>
        )}
        {has("when") && (
          <section className="space-y-2">
            <Heading id="when">{title("when")}</Heading>
            <p className="text-sm leading-relaxed sm:text-base">{pick(doc.whenToUse)}</p>
          </section>
        )}
        {has("steps") && (
          <section className="space-y-2">
            <Heading id="steps">{title("steps")}</Heading>
            <ol className="list-decimal space-y-1.5 pl-5 text-sm leading-relaxed">
              {doc.steps.map((s, i) => (
                <li key={i}>{pick(s)}</li>
              ))}
            </ol>
          </section>
        )}
        {has("fields") && (
          <section className="space-y-3">
            <Heading id="fields">{title("fields")}</Heading>
            <AppSimpleTable
              compact
              ariaLabel={title("fields")}
              rows={doc.fields}
              columns={[
                { key: "name", header: t("toolDocs.fieldName"), render: (f) => <code className="text-xs font-semibold">{f.name}</code> },
                { key: "description", header: t("toolDocs.fieldDescription"), render: (f) => pick(f.description) },
                {
                  key: "default",
                  header: t("toolDocs.fieldDefault"),
                  render: (f) => (f.default ? <code className="text-xs">{f.default}</code> : "-"),
                },
                {
                  key: "allowed",
                  header: t("toolDocs.fieldAllowed"),
                  render: (f) =>
                    f.allowed?.length ? (
                      <span className="flex flex-wrap gap-1">
                        {f.allowed.map((a) => (
                          <AppBadge key={a} variant="outline" className="font-mono text-xs">
                            {a}
                          </AppBadge>
                        ))}
                      </span>
                    ) : (
                      "-"
                    ),
                },
              ]}
            />
          </section>
        )}
        {has("basic") && (
          <section className="space-y-3">
            <Heading id="basic">{title("basic")}</Heading>
            <DocExamples examples={doc.examples.basic} pick={pick} idPrefix="basic" />
          </section>
        )}
        {has("advanced") && (
          <section className="space-y-3">
            <Heading id="advanced">{title("advanced")}</Heading>
            <DocExamples examples={doc.examples.advanced} pick={pick} idPrefix="advanced" />
          </section>
        )}
        {has("use-cases") && (
          <section className="space-y-2">
            <Heading id="use-cases">{title("use-cases")}</Heading>
            <Bullets items={doc.useCases} pick={pick} />
          </section>
        )}
        {has("best-practices") && (
          <section className="space-y-2">
            <Heading id="best-practices">{title("best-practices")}</Heading>
            <Bullets items={doc.bestPractices} pick={pick} />
          </section>
        )}
        {has("errors") && (
          <section className="space-y-3">
            <Heading id="errors">{title("errors")}</Heading>
            <div className="space-y-3">
              {doc.errors.map((e, i) => (
                <div key={i} className="rounded-xl border border-border/70 bg-card p-4 text-sm">
                  <p className="font-semibold">{pick(e.problem)}</p>
                  <p className="mt-1 text-muted-foreground">
                    <span className="font-medium text-foreground">{t("toolDocs.cause")}: </span>
                    {pick(e.cause)}
                  </p>
                  <p className="mt-1 text-muted-foreground">
                    <span className="font-medium text-foreground">{t("toolDocs.fix")}: </span>
                    {pick(e.fix)}
                  </p>
                </div>
              ))}
            </div>
          </section>
        )}
        {has("security") && (
          <section className="space-y-2">
            <Heading id="security">{title("security")}</Heading>
            <Bullets items={doc.security} pick={pick} />
          </section>
        )}
        {has("compatibility") && (
          <section className="space-y-3">
            <Heading id="compatibility">{title("compatibility")}</Heading>
            <AppSimpleTable
              compact
              ariaLabel={title("compatibility")}
              rows={doc.compatibility}
              columns={[
                { key: "name", header: t("toolDocs.compatName"), render: (c) => <span className="font-medium">{c.name}</span> },
                { key: "support", header: t("toolDocs.compatSupport"), render: (c) => pick(c.support) },
                { key: "note", header: t("toolDocs.compatNote"), render: (c) => (c.note ? pick(c.note) : "-") },
              ]}
            />
          </section>
        )}
        {has("verify") && (
          <section className="space-y-3">
            <Heading id="verify">{title("verify")}</Heading>
            <div className="space-y-4">
              {doc.verify.map((v, i) => (
                <div key={i} className="space-y-2">
                  <h3 className="text-sm font-semibold">{pick(v.label)}</h3>
                  <DocCodeBlock code={v.command} language={v.language ?? "bash"} label={pick(v.label)} />
                </div>
              ))}
            </div>
          </section>
        )}
        {has("limitations") && doc.limitations && (
          <section className="space-y-2">
            <Heading id="limitations">{title("limitations")}</Heading>
            <Bullets items={doc.limitations} pick={pick} />
          </section>
        )}
        {has("faq") && doc.faq && (
          <section className="space-y-3">
            <Heading id="faq">{title("faq")}</Heading>
            <dl className="space-y-3">
              {doc.faq.map((f, i) => (
                <div key={i} className="rounded-xl border border-border/70 bg-card p-4 text-sm">
                  <dt className="font-semibold">{pick(f.question)}</dt>
                  <dd className="mt-1 text-muted-foreground">{pick(f.answer)}</dd>
                </div>
              ))}
            </dl>
          </section>
        )}
        {has("links") && (
          <section className="space-y-2">
            <Heading id="links">{title("links")}</Heading>
            <ul className="space-y-1.5 text-sm">
              {doc.links.map((l) => (
                <li key={l.url}>
                  <AppLink href={l.url} external className="text-primary hover:underline">
                    {pick(l.label)}
                  </AppLink>
                </li>
              ))}
            </ul>
          </section>
        )}
        {has("related") && (
          <section className="space-y-2">
            <Heading id="related">{title("related")}</Heading>
            <ul className="flex flex-wrap gap-2">
              {doc.related.map((slug) => (
                <li key={slug}>
                  <AppLink
                    href={ROUTES.PUBLIC.TOOL(slug)}
                    className="inline-flex rounded-full border border-border px-3 py-1 text-sm hover:bg-accent"
                  >
                    {slug.replace(/-/g, " ")}
                  </AppLink>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </div>
  );
}
