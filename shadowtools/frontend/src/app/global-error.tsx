"use client";

/* Root-level fallback for errors that escape the root layout; renders its own html/body and picks the language from the cookie. */
import { latinSans, notoSansKhmer } from "@/i18n/fonts";
import { useEffect, useState } from "react";
import Link from "next/link";
import { AlertCircle, Home, RotateCcw, ServerCrash } from "lucide-react";
import { BrandLogo } from "@/components/site/brand-logo";
import { DEFAULT_LOCALE, LOCALE_COOKIE, isLocale, toHtmlLang, translator, type Locale } from "@/i18n";

/** Reads the saved language from the locale cookie (falls back to English). */
function readLocale(): Locale {
  const match = document.cookie.split("; ").find((c) => c.startsWith(`${LOCALE_COOKIE}=`));
  const value = match?.split("=")[1];
  return isLocale(value) ? value : DEFAULT_LOCALE;
}

/** Root-level fallback rendered when an error escapes the root layout itself (must render its own <html> and <body>). */
export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const [locale, setLocale] = useState<Locale>(DEFAULT_LOCALE);
  const t = translator(locale);

  useEffect(() => {
    console.warn("Root global error:", error?.digest || error?.message);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- intentional reset/sync when the inputs change (deriving it would change timing)
    setLocale(readLocale());
  }, [error]);

  return (
    <html lang={toHtmlLang(locale)} className={`${latinSans.variable} ${notoSansKhmer.variable}`}>
      <body className="flex min-h-screen items-center justify-center bg-background px-4 py-12 font-sans text-foreground antialiased">
        <div className="w-full max-w-lg rounded-2xl border border-border bg-card p-8 text-center">
          <div className="mb-6 flex justify-center">
            <BrandLogo />
          </div>
          <div className="icon-tile relative mx-auto mb-5 flex h-20 w-20 items-center justify-center rounded-2xl bg-destructive/10 text-destructive">
            <ServerCrash className="h-9 w-9" strokeWidth={1.7} aria-hidden="true" />
            <span className="absolute -bottom-1 -right-1 flex h-7 w-7 items-center justify-center rounded-lg border border-border bg-card">
              <AlertCircle className="h-4 w-4 text-destructive" aria-hidden="true" />
            </span>
          </div>
          <p className="text-xs font-medium uppercase tracking-widest text-destructive">{t("globalError.badge")}</p>
          <h1 className="title-page mt-2">{t("globalError.title")}</h1>
          <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{t("globalError.text")}</p>
          {error?.digest && (
            <p className="mt-3 font-mono text-xs text-muted-foreground">{t("globalError.reference", { id: error.digest })}</p>
          )}
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={reset}
              className="inline-flex h-10 cursor-pointer items-center justify-center gap-2 rounded-xl bg-primary px-5 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
            >
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
              {t("globalError.tryAgain")}
            </button>
            <Link
              href="/"
              className="inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-input bg-secondary px-5 text-sm font-medium text-secondary-foreground transition-colors hover:bg-secondary/80"
            >
              <Home className="h-4 w-4" aria-hidden="true" />
              {t("nav.home")}
            </Link>
          </div>
        </div>
      </body>
    </html>
  );
}
