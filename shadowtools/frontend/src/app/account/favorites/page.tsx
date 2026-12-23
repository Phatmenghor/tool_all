"use client";

/** Page for the account/favorites route. */
import { FavoritesView } from "@/features/auth/account/components/favorites-view";

export default function AccountFavoritesPage() {
  return <FavoritesView mode="account" />;
}
