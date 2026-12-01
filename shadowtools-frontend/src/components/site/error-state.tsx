"use client";

import Link from "next/link";
import { useRouter } from "@/hooks/use-router";
import { ArrowLeft, Compass, Home, RotateCcw, SearchX, ServerCrash, ShieldAlert } from "lucide-react";
import { AppButton } from "@/components/custom/app-button";
import { useI18n } from "@/context/i18n-provider";
import { ROUTES } from "@/constants/app-routes/routes";
import { cn } from "@/lib/utils";

export type ErrorVariant = "notFound" | "error" | "forbidden";

export interface ErrorStateProps {
  variant?: ErrorVariant;
  /** Overrides the friendly default title / description of the variant. */
  title?: string;
  description?: string;
  onRetry?: () => void;
  homeHref?: string;
}

const STYLE: Record<ErrorVariant, { code: string; icon: typeof SearchX; tint: string }> = {
  notFound: { code: "404", icon: SearchX, tint: "from-primary/20 to-primary/5 text-primary" },
  error: { code: "500", icon: ServerCrash, tint: "from-destructive/20 to-destructive/5 text-destructive" },
  forbidden: { code: "403", icon: ShieldAlert, tint: "from-warning/25 to-warning/5 text-warning" },
};

/** Friendly full-page message for "not found", "something went wrong" and "no access". */
export function ErrorState({ variant = "error", title, description, onRetry, homeHref = ROUTES.PUBLIC.HOME }: ErrorStateProps) {
  const { t } = useI18n();
  const router = useRouter();
  const { code, icon: Icon, tint } = STYLE[variant];

  const copy = {
    notFound: { title: t("errors.notFoundTitle"), description: t("errors.notFound") },
    error: { title: t("errors.unexpectedTitle"), description: t("errors.unexpected") },
    forbidden: { title: t("errors.forbiddenTitle"), description: t("errors.forbidden") },
  }[variant];

  return (
    <div className="flex min-h-[70vh] items-center justify-center px-4 py-12">
      <div className="w-full max-w-lg text-center">
        <div className="relative mx-auto mb-6 flex h-28 w-28 items-center justify-center">
          <span className={cn("absolute inset-0 rounded-[2rem] bg-gradient-to-br", tint)} aria-hidden="true" />
          <Icon className={cn("relative h-12 w-12", tint.split(" ").pop())} strokeWidth={1.6} aria-hidden="true" />
        </div>

        <p className="bg-gradient-to-b from-foreground to-foreground/40 bg-clip-text text-7xl font-extrabold tracking-tighter text-transparent sm:text-8xl">{code}</p>
        <h1 className="mt-3 text-2xl font-bold tracking-tight sm:text-3xl">{title ?? copy.title}</h1>
        <p className="mx-auto mt-2 max-w-md text-balance text-sm leading-relaxed text-muted-foreground sm:text-base">{description ?? copy.description}</p>

        <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
          {onRetry ? (
            <AppButton type="button" size="lg" onClick={onRetry} leftIcon={<RotateCcw />}>
              {t("common.retry")}
            </AppButton>
          ) : (
            <AppButton asChild size="lg">
              <Link href={homeHref}>
                <Home />
                {t("nav.home")}
              </Link>
            </AppButton>
          )}
          {onRetry && (
            <AppButton asChild size="lg" variant="secondary">
              <Link href={homeHref}>
                <Home />
                {t("nav.home")}
              </Link>
            </AppButton>
          )}
          {variant === "notFound" && (
            <AppButton asChild size="lg" variant="secondary">
              <Link href={ROUTES.PUBLIC.TOOLS}>
                <Compass />
                {t("errors.browseTools")}
              </Link>
            </AppButton>
          )}
          <AppButton type="button" size="lg" variant="ghost" onClick={() => router.back()} leftIcon={<ArrowLeft />}>
            {t("errors.goBack")}
          </AppButton>
        </div>

        {variant === "error" && <p className="mt-6 text-xs text-muted-foreground">{t("errors.stillStuck")}</p>}
      </div>
    </div>
  );
}
