/* Language and appearance controls for guests on the auth screens (the shared site switchers). */
"use client";

import { LocaleSwitcher } from "@/components/site/locale-switcher";
import { ThemeToggle } from "@/components/site/theme-toggle";

export function AuthPreferences() {
  return (
    <div className="flex shrink-0 items-center gap-1">
      <LocaleSwitcher responsiveLabel />
      <ThemeToggle />
    </div>
  );
}
