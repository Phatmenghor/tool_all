/* Admin profile page (admin console only). Customers have their own profile on the public site. */
"use client";

import { ProfileForms } from "@/components/profile/profile-forms";
import { ProfileHero } from "@/components/profile/profile-hero";
import { useAuthState } from "@/features/auth/store/state/auth-state";

/** The admin profile screen (rendered by its route). */
export function AdminProfileScreen() {
  const { currentUser } = useAuthState();
  if (!currentUser) return null;

  return (
    <div className="flex flex-1 flex-col gap-6 px-2">
      <ProfileHero rounded="all" />
      <ProfileForms />
    </div>
  );
}
