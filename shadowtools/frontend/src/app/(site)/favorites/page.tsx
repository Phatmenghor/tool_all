/** Page for the favorites route. */
import type { Metadata } from "next";
import { FavoritesView } from "@/features/auth/account/components/favorites-view";
import { getT } from "@/i18n/server";

/** Translated title and description for the favorites page. */
export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t("favorites.title"), description: t("meta.favoritesDescription"), alternates: { canonical: "/favorites" } };
}

/** Route component: public favorites page. */
export default function PublicFavoritesPage() {
  return <FavoritesView mode="public" />;
}
