import type { Metadata } from "next";
import Link from "next/link";
import { Check, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Breadcrumbs } from "@/components/site/breadcrumbs";
import { JsonLd } from "@/components/site/json-ld";
import { ROUTES } from "@/constants/app-routes/routes";
import { serverGet } from "@/lib/api-server";
import { faqLd } from "@/lib/site";
import { Plan } from "@/types/catalog";

export const dynamic = "force-dynamic"; // rendered per request; data is cached by the fetch layer, so the build needs no backend
export const metadata: Metadata = { title: "Pricing", description: "Free, Pro and Business plans with clear file-size, page and daily limits.", alternates: { canonical: "/pricing" } };

const FAQ = [
  { q: "Is the free plan really free?", a: "Yes. The free plan has daily limits and shows ads when ad slots are enabled. No card is needed." },
  { q: "Can I pay online today?", a: "Online checkout is not enabled yet. Pro and Business access is currently granted by our team on request; use the contact page." },
  { q: "What happens to my files?", a: "Files are processed in isolation and deleted automatically shortly after your result is ready. Results are never public." },
];

const Row = ({ ok, children }: { ok: boolean; children: React.ReactNode }) => (
  <li className="flex items-start gap-2 text-sm">{ok ? <Check className="mt-0.5 h-4 w-4 text-green-600" aria-label="Included" /> : <X className="mt-0.5 h-4 w-4 text-muted-foreground" aria-label="Not included" />}<span className={ok ? "" : "text-muted-foreground"}>{children}</span></li>
);

export default async function PricingPage() {
  const plans = await serverGet<Plan[]>("/api/v1/public/plans");
  return (
    <div className="space-y-10">
      <JsonLd data={faqLd(FAQ)} />
      <Breadcrumbs items={[{ name: "Home", href: "/" }, { name: "Pricing" }]} />
      <header className="space-y-2 text-center">
        <h1 className="text-4xl font-bold tracking-tight">Simple plans, fair limits</h1>
        <p className="text-muted-foreground">Start free. Upgrade when you need larger files or more every day.</p>
      </header>
      <div className="grid gap-6 md:grid-cols-3">
        {plans.map((p) => (
          <section key={p.code} aria-label={`${p.name} plan`} className={`flex flex-col rounded-2xl border bg-card p-6 shadow-sm ${p.code === "PRO" ? "border-primary ring-1 ring-primary" : ""}`}>
            <h2 className="text-xl font-semibold">{p.name}</h2>
            <p className="mt-2 text-4xl font-extrabold">{p.priceCents === 0 ? "$0" : `$${(p.priceCents / 100).toFixed(0)}`}<span className="text-base font-normal text-muted-foreground">{p.priceCents ? " / month" : ""}</span></p>
            <p className="mt-2 text-sm text-muted-foreground">{p.description}</p>
            <ul className="mt-5 flex-1 space-y-2">
              <Row ok>Up to {p.maxFileMb} MB per file</Row>
              <Row ok>Up to {p.maxPages} pages per document</Row>
              <Row ok>{p.jobsPerDay} files per day</Row>
              <Row ok={p.premiumTools}>Premium tools</Row>
              <Row ok={p.batchEnabled}>Batch processing</Row>
              <Row ok={!p.adsEnabled}>No advertisements</Row>
            </ul>
            <Button asChild className="mt-6" variant={p.code === "PRO" ? "default" : "outline"}>
              <Link href={p.priceCents === 0 ? ROUTES.AUTH.REGISTER : ROUTES.PUBLIC.CONTACT}>{p.priceCents === 0 ? "Get started free" : "Contact us to upgrade"}</Link>
            </Button>
          </section>
        ))}
      </div>
      <p className="text-center text-xs text-muted-foreground">Prices are indicative and may change before online payments launch.</p>
      <section className="mx-auto max-w-3xl space-y-3" aria-label="Pricing FAQ">
        <h2 className="text-2xl font-semibold">Questions</h2>
        {FAQ.map((f) => <details key={f.q} className="rounded-lg border p-4"><summary className="cursor-pointer font-medium">{f.q}</summary><p className="mt-2 text-sm text-muted-foreground">{f.a}</p></details>)}
      </section>
    </div>
  );
}
