"use client";

import { useEffect } from "react";
import { ErrorState } from "@/components/site/error-state";

export default function SiteError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.warn("Site route error:", error?.digest || error?.message);
  }, [error]);

  return <ErrorState onRetry={reset} />;
}
