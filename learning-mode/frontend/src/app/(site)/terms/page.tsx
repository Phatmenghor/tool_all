/** Page for the terms route. */
import type { Metadata } from "next";
import { TermsOfService } from "@/features/legal";
import { getT } from "@/i18n/server";

/** Translated title and description for the terms page. */
export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t("legal.terms.title"), description: t("legal.terms.description"), alternates: { canonical: "/terms" } };
}

/** Route component: page. */
export default function Page() {
  return <TermsOfService />;
}
