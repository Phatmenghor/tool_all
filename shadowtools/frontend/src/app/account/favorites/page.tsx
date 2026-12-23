"use client";

/** Page for the account/favorites route. */
import { FavoritesView } from "@/features/auth/account/components/favorites-view";

/** Route component: account favorites page. */
export default function AccountFavoritesPage() {
  return <FavoritesView mode="account" />;
}
