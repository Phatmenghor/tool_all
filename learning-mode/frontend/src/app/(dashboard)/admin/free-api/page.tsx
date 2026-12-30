/** Page for the admin/free api route. */
import { FreeApiScreen as FreeApi } from "@/features/free-api";
import { getT } from "@/i18n/server";
export default async function Page() {
  const { locale } = await getT();
  return <FreeApi tab="admin" kh={locale === "kh"} />;
}
