"use client";

/** Auth card component (site area). */
import type { ReactNode } from "react";
import Link from "next/link";
import { ArrowLeft, Zap } from "lucide-react";
import { AppCard, AppCardContent, AppCardHeader } from "@/components/custom/app-card";
import { FadeIn } from "@/components/site/motion-primitives";
import { useOptionalI18n } from "@/context/i18n-provider";

/** Props of AuthCard. */
export interface AuthCardProps {
  title: string;
  description?: string;
  children: ReactNode;
  footer?: ReactNode;
}

/** Shared authentication card shell with brand icon, title, subtitle, and footer links. */
export function AuthCard({ title, description, children, footer }: AuthCardProps) {
  const { t } = useOptionalI18n();
  return (
    <FadeIn className="w-full max-w-md">
      <AppCard className="w-full rounded-2xl border-border bg-card shadow-sm">
        <AppCardHeader className="space-y-2.5 text-center">
          <Link
            href="/"
            title={t("nav.home")}
            className="mx-auto inline-flex min-h-11 items-center justify-center gap-2 rounded-lg px-2 font-semibold text-primary transition hover:bg-primary/10"
          >
            <ArrowLeft className="size-4" aria-hidden="true" />
            <Zap className="size-5" aria-hidden="true" />
            ShadowTools
          </Link>
          <h1 title={title} className="truncate text-xl font-bold tracking-tight text-foreground sm:text-2xl">
            {title}
          </h1>
          {description && <p className="text-sm text-muted-foreground">{description}</p>}
        </AppCardHeader>
        <AppCardContent className="space-y-4">
          {children}
          {footer && <div className="space-y-2 pt-1 text-center text-sm">{footer}</div>}
        </AppCardContent>
      </AppCard>
    </FadeIn>
  );
}
