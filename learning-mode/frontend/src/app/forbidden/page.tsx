/** Page for the forbidden route. */
import type { Metadata } from "next";
import { ErrorState } from "@/components/site/error-state";
import { getT } from "@/i18n/server";

/** Translated title for the forbidden page (not indexed). */
export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t("meta.forbiddenTitle"), robots: { index: false, follow: false } };
}

/** Route component: forbidden page. */
export default function ForbiddenPage() {
  return <ErrorState variant="forbidden" />;
}
