import type { Metadata } from "next";
import { StaticPage } from "@/components/site/static-page";
import { JsonLd } from "@/components/site/json-ld";
import { faqLd } from "@/lib/site";

export const metadata: Metadata = { title: "FAQ", description: "Answers about ShadowTools file handling, limits, accounts and supported tools.", alternates: { canonical: "/faq" } };

const FAQ = [
  { q: "Do I need an account?", a: "No. You can process files without signing in, within the daily limit for anonymous visitors. An account adds history, saved tools and a usage dashboard." },
  { q: "Are my files safe?", a: "Files are validated, processed in isolation and deleted automatically shortly after your result is ready. Results can only be downloaded with a secret one-time link." },
  { q: "Which file types are supported?", a: "Each tool page lists its formats. PDF tools accept PDF, JPG, PNG, WebP and, where available, Word, Excel and PowerPoint files." },
  { q: "Why is a tool marked Coming soon or Unavailable?", a: "Coming soon means the tool is planned and does not process files yet. Unavailable means it needs a component that is not enabled on this server right now." },
  { q: "Can you recover a lost PDF password?", a: "No. Unlock PDF only removes protection when you supply the correct password." },
  { q: "How accurate is PDF to Word?", a: "Simple, text-based documents convert well. Complex layouts, custom fonts and scanned pages may not. Always review the result." },
];

export default function Page() {
  return (
    <StaticPage title="Frequently asked questions">
      <JsonLd data={faqLd(FAQ)} />
      <div className="divide-y rounded-xl border">{FAQ.map((f) => <details key={f.q} className="p-4"><summary className="cursor-pointer font-medium">{f.q}</summary><p className="mt-2 text-sm text-muted-foreground">{f.a}</p></details>)}</div>
    </StaticPage>
  );
}
