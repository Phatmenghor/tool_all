"use client";

import { useEffect } from "react";
import { ErrorState } from "@/components/site/error-state";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.warn("Unhandled route error:", error?.digest || error?.message);
  }, [error]);

  return <ErrorState onRetry={reset} />;
}
