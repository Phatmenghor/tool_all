"use client";

import { useEffect } from "react";
import Link from "next/link";
import { AlertCircle, Home, RotateCcw, ServerCrash } from "lucide-react";

/** Root-level fallback rendered when an error escapes the root layout itself (must render its own <html> and <body>). */
export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.warn("Root global error:", error?.digest || error?.message);
  }, [error]);

  return (
    <html lang="en">
      <body className="flex min-h-screen items-center justify-center bg-background px-4 py-12 font-sans text-foreground antialiased">
        <div className="w-full max-w-lg rounded-3xl border border-border bg-card p-8 text-center shadow-sm">
          <div className="relative mx-auto mb-5 flex h-20 w-20 items-center justify-center rounded-2xl bg-destructive/10 text-destructive">
            <ServerCrash className="h-9 w-9" strokeWidth={1.7} aria-hidden="true" />
            <span className="absolute -bottom-1 -right-1 flex h-7 w-7 items-center justify-center rounded-lg border border-border bg-card">
              <AlertCircle className="h-4 w-4 text-destructive" aria-hidden="true" />
            </span>
          </div>
          <p className="text-xs font-bold uppercase tracking-widest text-destructive">500 · Server Error</p>
          <h1 className="mt-2 text-2xl font-bold tracking-tight">Oops, something went wrong</h1>
          <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
            We hit an unexpected problem loading the application. Please try reloading the page.
          </p>
          {error?.digest && (
            <p className="mt-3 font-mono text-xs text-muted-foreground">Reference ID: {error.digest}</p>
          )}
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={reset}
              className="inline-flex h-10 cursor-pointer items-center justify-center gap-2 rounded-xl bg-primary px-5 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
            >
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
              Try again
            </button>
            <Link
              href="/"
              className="inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-input bg-secondary px-5 text-sm font-medium text-secondary-foreground transition-colors hover:bg-secondary/80"
            >
              <Home className="h-4 w-4" aria-hidden="true" />
              Home
            </Link>
          </div>
        </div>
      </body>
    </html>
  );
}
