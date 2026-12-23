/** Page for the privacy route. */
import type { Metadata } from "next";
import { PrivacyPolicy } from "@/features/legal";
import { getT } from "@/i18n/server";

/** Translated title and description for the privacy page. */
export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t("legal.privacy.title"), description: t("legal.privacy.description"), alternates: { canonical: "/privacy" } };
}

/** Route component: page. */
export default function Page() {
  return <PrivacyPolicy />;
}
