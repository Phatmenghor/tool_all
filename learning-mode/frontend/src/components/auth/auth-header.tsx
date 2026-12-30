/* Header row of the auth screens: brand link home on the left, language and appearance on the right. */
"use client";

import Link from "next/link";
import { AuthPreferences } from "@/components/auth/auth-preferences";
import { BrandLogo } from "@/components/site/brand-logo";
import { useOptionalI18n } from "@/context/i18n-provider";

export function AuthHeader() {
  const { t } = useOptionalI18n();
  return (
    <header className="auth-header mx-auto flex w-full max-w-[93.75rem] items-center justify-between gap-2">
      <Link href="/" title={t("nav.home")} className="inline-flex min-h-11 min-w-0 items-center rounded-lg">
        <BrandLogo
          className="gap-2 min-[360px]:gap-2.5 md:gap-3"
          markClassName="size-10 md:size-11"
          wordmarkClassName="text-lg font-bold min-[360px]:text-[1.375rem] md:text-[1.625rem]"
        />
      </Link>
      <AuthPreferences />
    </header>
  );
}
