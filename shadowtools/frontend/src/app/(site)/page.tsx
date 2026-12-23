/** Page for the home route. */
import type { Metadata } from "next";
import { HomeScreen } from "@/features/categories/components/home-screen";
import { getT } from "@/i18n/server";
import { SITE_NAME } from "@/lib/site";

/** Render on every request (data is not cached). */
export const dynamic = "force-dynamic";

/** Translated title and description for the home page. */
export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return {
    title: { absolute: t("meta.homeTitle", { site: SITE_NAME }) },
    description: t("meta.homeDescription"),
    alternates: { canonical: "/" },
  };
}

/** Route component: home page. */
export default function HomePage() {
  return <HomeScreen />;
}
