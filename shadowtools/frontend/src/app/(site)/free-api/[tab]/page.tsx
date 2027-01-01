/** Page for the free api/[tab] route. */
import { FreeApiScreen as FreeApi } from "@/features/free-api";
import { getT } from "@/i18n/server";
import { notFound } from "next/navigation";
export default async function Page({ params }: { params: Promise<{ tab: string }> }) {
  const { tab } = await params;
  if (!["ecommerce", "movie", "docs", "playground", "my-keys", "dashboard"].includes(tab)) notFound();
  const { locale } = await getT();
  return <FreeApi tab={tab} kh={locale === "kh"} />;
}
