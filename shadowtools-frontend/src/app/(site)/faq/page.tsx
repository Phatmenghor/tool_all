import type { Metadata } from "next";
import { StaticPage, EmptyState } from "@/components/custom";
import { JsonLd } from "@/components/site/json-ld";
import { catalogServerService } from "@/services/catalog.service";
import { faqLd } from "@/lib/site";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "FAQ", description: "Answers about ShadowTools file handling, limits, accounts and supported tools.", alternates: { canonical: "/faq" } };

export default async function Page() {
  const items = await catalogServerService.getPublicFaqs("general");
  const faq = items.map((f) => ({ q: f.question, a: f.answer }));

  return (
    <StaticPage title="Frequently asked questions">
      {faq.length > 0 && <JsonLd data={faqLd(faq)} />}
      {faq.length === 0 ? (
        <EmptyState title="No FAQs available right now." />
      ) : (
        <div className="divide-y rounded-xl border">
          {faq.map((f) => (
            <details key={f.q} className="p-4">
              <summary className="cursor-pointer font-medium">{f.q}</summary>
              <p className="mt-2 text-sm text-muted-foreground">{f.a}</p>
            </details>
          ))}
        </div>
      )}
    </StaticPage>
  );
}
