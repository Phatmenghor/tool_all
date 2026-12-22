/** Page for the favorites route. */
import type { Metadata } from "next";
import { FavoritesView } from "@/components/site/favorites-view";

export const metadata: Metadata = {
  title: "Favorite tools",
  description: "Quickly access your saved ShadowTools tools in one place.",
  alternates: { canonical: "/favorites" },
};

export default function PublicFavoritesPage() {
  return <FavoritesView mode="public" />;
}
